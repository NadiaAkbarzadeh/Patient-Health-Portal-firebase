from firebase_functions import https_fn
from firebase_functions.options import set_global_options
from firebase_admin import initialize_app, firestore
import joblib
import os
import json
import requests
import tempfile
from PyPDF2 import PdfReader
from docx import Document
from PIL import Image

# Set global options for Firebase Functions
set_global_options(
    max_instances=10,
    memory=512,  # 512MB memory
    timeout_sec=60  # 60 seconds timeout
)

# Initialize Firebase Admin
initialize_app()

# Lazy loading for Firestore client and model
_db = None
model = None

def get_db():
    """Get Firestore client (lazy loading)"""
    global _db
    if _db is None:
        _db = firestore.client()
    return _db

def load_model():
    """Load the ML model (lazy loading)"""
    global model
    if model is None:
        try:
            model_path = os.path.join(os.path.dirname(__file__), 'model.pkl')
            print(f"🔍 Looking for model at: {model_path}")
            if os.path.exists(model_path):
                print("✅ Model file found! Loading ML model...")
                model = joblib.load(model_path)
                print("✅ ML Model loaded successfully!")
            else:
                # If model doesn't exist, use a simple rule-based prediction
                print("⚠️ Model file not found at:", model_path)
                print("📋 Will use rule-based prediction instead")
                model = None
        except Exception as e:
            print(f"❌ Error loading model: {e}")
            model = None
    else:
        print("✅ Using cached ML model")
    return model

@https_fn.on_request(
    memory=512,  # 512MB memory
    timeout_sec=60,  # 60 seconds timeout
    max_instances=10
)
def predict_health(req):
    """Cloud Function to predict health risk based on patient metrics"""
    
    # Handle CORS preflight
    if req.method == 'OPTIONS':
        return https_fn.Response('', status=204, headers={
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type'
        })
    
    try:
        # Get request data
        if req.method == 'POST':
            data = req.get_json(silent=True) or {}
        else:
            data = req.args.to_dict()
        
        # Extract patient information
        fname = data.get('first_name', 'N/A')
        lname = data.get('last_name', '')
        email = data.get('email', '')
        dob = data.get('dob', '')
        
        try:
            age = float(data.get('age', 0))
            heart_rate = float(data.get('heart_rate', 0))
        except (ValueError, TypeError):
            return https_fn.Response(
                json.dumps({"error": "Invalid age or heart_rate"}),
                status=400,
                headers={'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*'}
            )
        
        # Validate inputs
        if age <= 0 or age > 150:
            return https_fn.Response(
                json.dumps({"error": "Invalid age range"}),
                status=400,
                headers={'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*'}
            )
        
        if heart_rate <= 0 or heart_rate > 300:
            return https_fn.Response(
                json.dumps({"error": "Invalid heart rate range"}),
                status=400,
                headers={'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*'}
            )
        
        # Load model and make prediction
        print(f"📊 Making prediction for: age={age}, heart_rate={heart_rate}")
        ml_model = load_model()
        
        prediction_method = "rule-based"  # default
        if ml_model is not None:
            # Use ML model for prediction
            print("🤖 Using ML Model for prediction...")
            prediction = ml_model.predict([[age, heart_rate]])
            risk = "High Risk" if prediction[0] == 1 else "Low Risk"
            prediction_method = "ml-model"
            print(f"🤖 ML Prediction result: {prediction[0]} -> {risk}")
        else:
            # Fallback: Simple rule-based prediction
            print("📋 Using rule-based prediction...")
            # High risk if: age > 60 and heart_rate > 100, or heart_rate > 120
            if (age > 60 and heart_rate > 100) or heart_rate > 120:
                risk = "High Risk"
            else:
                risk = "Low Risk"
            print(f"📋 Rule-based prediction result: {risk}")
        
        # Get file URL if provided
        file_url = data.get('file_url', '')
        
        # Save to Firestore
        record_data = {
            "name": f"{fname} {lname}".strip(),
            "email": email,
            "dob": dob,
            "age": age,
            "heart_rate": heart_rate,
            "prediction": risk,
            "timestamp": firestore.SERVER_TIMESTAMP
        }
        
        if file_url:
            record_data["file_url"] = file_url
        
        get_db().collection("health_records").add(record_data)
        
        # Return response
        response_data = {
            "success": True,
            "name": fname,
            "prediction": risk,
            "age": age,
            "heart_rate": heart_rate,
            "prediction_method": prediction_method,
            "ml_used": prediction_method == "ml-model"
        }
        print(f"✅ Response: {response_data}")
        
        return https_fn.Response(
            json.dumps(response_data),
            status=200,
            headers={'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*'}
        )
        
    except Exception as e:
        error_msg = f"Error: {str(e)}"
        print(error_msg)
        return https_fn.Response(
            json.dumps({"error": error_msg}),
            status=500,
            headers={'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*'}
        )

def analyze_pdf(file_path):
    """Analyze PDF file and extract health-related information"""
    try:
        reader = PdfReader(file_path)
        text = ""
        for page in reader.pages:
            text += page.extract_text() + "\n"
        
        # Look for health-related keywords
        keywords = {
            'pressure': ['blood pressure', 'bp', 'mmhg'],
            'sugar': ['blood sugar', 'glucose', 'mg/dl'],
            'cholesterol': ['cholesterol', 'hdl', 'ldl'],
            'heart': ['heart rate', 'pulse', 'bpm'],
            'medication': ['medication', 'prescription', 'drug']
        }
        
        findings = {}
        text_lower = text.lower()
        
        for key, values in keywords.items():
            for value in values:
                if value in text_lower:
                    findings[key] = "Found in document"
                    break
        
        return {
            "type": "PDF",
            "page_count": len(reader.pages),
            "text_preview": text[:500] + "..." if len(text) > 500 else text,
            "findings": findings,
            "status": "analyzed"
        }
    except Exception as e:
        return {"type": "PDF", "error": str(e), "status": "error"}

def analyze_docx(file_path):
    """Analyze Word document and extract health-related information"""
    try:
        doc = Document(file_path)
        text = "\n".join([para.text for para in doc.paragraphs])
        
        keywords = {
            'pressure': ['blood pressure', 'bp', 'mmhg'],
            'sugar': ['blood sugar', 'glucose', 'mg/dl'],
            'cholesterol': ['cholesterol', 'hdl', 'ldl'],
            'heart': ['heart rate', 'pulse', 'bpm'],
            'medication': ['medication', 'prescription', 'drug']
        }
        
        findings = {}
        text_lower = text.lower()
        
        for key, values in keywords.items():
            for value in values:
                if value in text_lower:
                    findings[key] = "Found in document"
                    break
        
        return {
            "type": "Word Document",
            "paragraphs": len(doc.paragraphs),
            "text_preview": text[:500] + "..." if len(text) > 500 else text,
            "findings": findings,
            "status": "analyzed"
        }
    except Exception as e:
        return {"type": "Word Document", "error": str(e), "status": "error"}

def analyze_image(file_path):
    """Analyze image file (basic metadata extraction)"""
    try:
        img = Image.open(file_path)
        return {
            "type": "Image",
            "format": img.format,
            "size": f"{img.width}x{img.height}",
            "mode": img.mode,
            "status": "analyzed",
            "note": "Image metadata extracted. For OCR or medical image analysis, additional services are required."
        }
    except Exception as e:
        return {"type": "Image", "error": str(e), "status": "error"}

@https_fn.on_request(
    memory=512,  # 512MB memory
    timeout_sec=90,  # 90 seconds timeout for file processing
    max_instances=5
)
def analyze_health_file(req):
    """Cloud Function to analyze uploaded health documents"""
    
    # Handle CORS preflight
    if req.method == 'OPTIONS':
        return https_fn.Response('', status=204, headers={
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type'
        })
    
    try:
        # Get request data
        if req.method == 'POST':
            data = req.get_json(silent=True) or {}
        else:
            data = req.args.to_dict()
        
        file_url = data.get('file_url', '')
        
        if not file_url:
            return https_fn.Response(
                json.dumps({"error": "file_url is required"}),
                status=400,
                headers={'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*'}
            )
        
        print(f"📄 Analyzing file: {file_url}")
        
        # Download file
        try:
            response = requests.get(file_url, timeout=30)
            response.raise_for_status()
            
            # Determine file type from URL or content
            file_name = file_url.split('/')[-1].split('?')[0].lower()
            
            # Create temporary file
            with tempfile.NamedTemporaryFile(delete=False, suffix=os.path.splitext(file_name)[1]) as tmp_file:
                tmp_file.write(response.content)
                tmp_path = tmp_file.name
            
            try:
                # Analyze based on file type
                if file_name.endswith('.pdf'):
                    result = analyze_pdf(tmp_path)
                elif file_name.endswith(('.doc', '.docx')):
                    result = analyze_docx(tmp_path)
                elif file_name.endswith(('.jpg', '.jpeg', '.png', '.gif', '.bmp')):
                    result = analyze_image(tmp_path)
                else:
                    result = {
                        "type": "Unknown",
                        "error": "Unsupported file type",
                        "status": "error"
                    }
                
                result["file_url"] = file_url
                result["file_name"] = file_name
                
            finally:
                # Clean up temporary file
                if os.path.exists(tmp_path):
                    os.unlink(tmp_path)
            
            return https_fn.Response(
                json.dumps(result),
                status=200,
                headers={'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*'}
            )
            
        except requests.RequestException as e:
            return https_fn.Response(
                json.dumps({"error": f"Failed to download file: {str(e)}"}),
                status=400,
                headers={'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*'}
            )
        
    except Exception as e:
        error_msg = f"Error: {str(e)}"
        print(error_msg)
        return https_fn.Response(
            json.dumps({"error": error_msg}),
            status=500,
            headers={'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*'}
        )
