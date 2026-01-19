// Firebase configuration
const firebaseConfig = {
    apiKey: "AIzaSyD9799mtoRUy7FyXwbGJRlYfeZ3nl5ZwVU",
    authDomain: "health-portal-project-c3-3fb89.firebaseapp.com",
    projectId: "health-portal-project-c3-3fb89",
    storageBucket: "health-portal-project-c3-3fb89.firebasestorage.app",
    messagingSenderId: "905565258630",
    appId: "1:905565258630:web:a73fb01d99851c3385e207",
    measurementId: "G-M3VZL5C5YH"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();
const storage = firebase.storage();
let currentUser = null;

// Store Google OAuth access token
let googleAccessToken = null;

// Check authentication state
auth.onAuthStateChanged((user) => {
    if (user) {
        console.log('user:', user);
        currentUser = user;
        showMainContent();
    } else {
        showLoginForm();
    }
});

// Helper function to calculate age from date of birth
function calculateAge(birthDate) {
    if (!birthDate) return null;
    const today = new Date();
    const birth = new Date(birthDate);
    let age = today.getFullYear() - birth.getFullYear();
    const monthDiff = today.getMonth() - birth.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
        age--;
    }
    return age;
}

// Google Sign In
async function signInWithGoogle() {
    const outElement = document.getElementById('out');
    try {
        outElement.textContent = '⏳ Signing in...';
        outElement.className = '';
        const provider = new firebase.auth.GoogleAuthProvider();
        // Request additional scopes for birthday
        provider.addScope('profile');
        provider.addScope('https://www.googleapis.com/auth/user.birthday.read');
        const result = await auth.signInWithPopup(provider);

        // Get Google OAuth access token from credential
        console.log('Sign in result:', result);
        console.log('Credential:', result.credential);

        // Try to get access token - Firebase Auth compat stores it in credential
        if (result.credential) {
            // In Firebase Auth compat, OAuthCredential has accessToken property
            const credential = result.credential;
            console.log('Credential type:', typeof credential);
            console.log('Credential keys:', Object.keys(credential));

            // Try accessing accessToken directly
            if (credential.accessToken) {
                googleAccessToken = credential.accessToken;
                console.log('✅ Got access token from credential.accessToken');
            } else {
                // Try to get from the credential object's internal properties
                console.log('Accessing credential properties...');
                for (let key in credential) {
                    console.log(`credential.${key}:`, credential[key]);
                    if (key.includes('token') || key.includes('Token')) {
                        console.log(`Found token-like property: ${key}`);
                    }
                }
            }
        }

        console.log('Final access token:', googleAccessToken ? '✅ Found' : '❌ Not found');
    } catch (error) {
        console.error('Sign in error:', error);
        let errorMsg = '❌ Error: ' + error.message;

        if (error.code === 'auth/unauthorized-domain') {
            errorMsg = '❌ This domain is not authorized.<br><br>' +
                'Please make sure:<br>' +
                '1. Go to Firebase Console → Authentication → Settings → Authorized domains<br>' +
                '2. Add this domain: <strong>' + window.location.hostname + '</strong><br>' +
                '3. Wait 5 minutes and try again';
        } else if (error.code === 'auth/popup-blocked') {
            errorMsg = '❌ Popup was blocked.<br><br>Please allow popups for this site and try again.';
        } else if (error.code === 'auth/popup-closed-by-user') {
            errorMsg = '⚠️ Sign in was cancelled. Please try again.';
            outElement.className = '';
        } else if (error.code === 'auth/invalid-continue-uri') {
            errorMsg = '❌ Configuration error.<br><br>' +
                'Please check Authorized redirect URIs in Google Cloud Console.<br>' +
                'Should be: <code>' + window.location.origin + '/__/auth/handler</code>';
        }

        outElement.innerHTML = errorMsg;
        if (outElement.className !== '') {
            outElement.className = 'error';
        }
    }
}



// Sign Out
function signOut() {
    auth.signOut().then(() => {
        currentUser = null;
        googleAccessToken = null; // Clear access token on sign out
        showLoginForm();
    }).catch((error) => {
        console.error('Sign out error:', error);
    });
}

// Show login form
function showLoginForm() {
    document.getElementById('main').innerHTML = `
        <h2>Health Portal</h2>
        <p style="text-align: center; color: #666; margin-bottom: 30px;">
            Welcome to Patient Health Portal<br>
            Please sign in with your Google account to continue
        </p>
        <button onclick="signInWithGoogle()" id="google-signin-btn" style="margin-top: 20px;">
            <svg width="18" height="18" xmlns="http://www.w3.org/2000/svg">
                <g fill="#000" fill-rule="evenodd">
                    <path d="M9 3.48c1.69 0 2.83.73 3.48 1.34l2.54-2.48C13.46.89 11.43 0 9 0 5.48 0 2.44 2.02.96 4.96l2.91 2.26C4.6 5.05 6.62 3.48 9 3.48z" fill="#EA4335"/>
                    <path d="M17.64 9.2c0-.74-.06-1.28-.19-1.84H9v3.34h4.96c-.21 1.18-.84 2.18-1.79 2.85l2.75 2.13c1.66-1.52 2.72-3.76 2.72-6.48z" fill="#4285F4"/>
                    <path d="M3.88 10.78A5.54 5.54 0 0 1 3.58 9c0-.62.11-1.22.29-1.78L.96 4.96A9.008 9.008 0 0 0 0 9c0 1.45.35 2.82.96 4.04l2.92-2.26z" fill="#FBBC05"/>
                    <path d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.75-2.13c-.76.53-1.78.9-3.21.9-2.38 0-4.4-1.57-5.12-3.74L.96 13.04C2.45 15.98 5.48 18 9 18z" fill="#34A853"/>
                </g>
            </svg>
            <span>Sign in with Google</span>
        </button>
        <p id="out"></p>
    `;
}

// Show main content
async function showMainContent() {
    // Extract name from user display name
    const displayName = currentUser.displayName || '';
    const nameParts = displayName.split(' ');
    const firstName = nameParts[0] || '';
    const lastName = nameParts.slice(1).join(' ') || '';

    // Get profile photo URL from Firebase Auth
    const photoURL = currentUser.photoURL || '';

    // Try to get birthday from Google account
    let birthday = '';
    let age = '';

    // Only try to get birthday if we have Google access token
    if (googleAccessToken) {
        try {
            const response = await fetch('https://people.googleapis.com/v1/people/me?personFields=birthdays', {
                headers: {
                    'Authorization': `Bearer ${googleAccessToken}`
                }
            });

            if (response.ok) {
                const data = await response.json();
                if (data.birthdays && data.birthdays.length > 0) {
                    const birthdayData = data.birthdays[0].date;
                    // Format as YYYY-MM-DD for input[type="date"]
                    const year = birthdayData.year || new Date().getFullYear();
                    const month = String(birthdayData.month || 1).padStart(2, '0');
                    const day = String(birthdayData.day || 1).padStart(2, '0');
                    birthday = `${year}-${month}-${day}`;
                    age = calculateAge(birthday);
                }
            } else {
                console.log('People API response not OK:', response.status, response.statusText);
            }
        } catch (apiError) {
            console.log('People API error:', apiError);
            // Continue without birthday - it's optional
        }
    } else {
        console.log('No Google access token available');
    }

    document.getElementById('main').innerHTML = `
        <div style="position: absolute; top: 15px; right: 15px; display: flex; gap: 10px;">
            <button onclick="showUserRecords()" style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 8px; font-size: 16px; margin: 0; border-radius: 50%; cursor: pointer; border: none; display: flex; align-items: center; justify-content: center; width: 36px; height: 36px; box-shadow: 0 2px 8px rgba(102, 126, 234, 0.3); transition: transform 0.2s;" onmouseover="this.style.transform='scale(1.1)'" onmouseout="this.style.transform='scale(1)'" title="View Records">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-5 14H7v-2h7v2zm3-4H7v-2h10v2zm0-4H7V7h10v2z" fill="white"/>
                </svg>
            </button>
            <button onclick="signOut()" style="background: linear-gradient(135deg, #f5576c 0%, #f093fb 100%); padding: 8px; font-size: 16px; margin: 0; border-radius: 50%; cursor: pointer; border: none; display: flex; align-items: center; justify-content: center; width: 36px; height: 36px; box-shadow: 0 2px 8px rgba(245, 87, 108, 0.3); transition: transform 0.2s;" onmouseover="this.style.transform='scale(1.1)'" onmouseout="this.style.transform='scale(1)'" title="Sign Out">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M17 7l-1.41 1.41L18.17 11H8v2h10.17l-2.58 2.58L17 17l5-5zM4 5h8V3H4c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h8v-2H4V5z" fill="white"/>
                </svg>
            </button>
        </div>
        <h2 style="margin-top: 0; margin-bottom: 30px;">Patient Health Portal</h2>
        <div style="text-align: center; margin-bottom: 20px;">
            ${photoURL ? `<img src="${photoURL}" alt="Profile" style="width: 80px; height: 80px; border-radius: 50%; object-fit: cover; border: 3px solid #f7b32b; margin-bottom: 15px; box-shadow: 0 4px 15px rgba(0, 0, 0, 0.2);" />` : ''}
            <p style="color: #666; margin: 0;">
                Welcome, <strong>${currentUser.email}</strong>
            </p>
        </div>
        <div id="form">
            <input type="text" id="fname" placeholder="First Name *" value="${firstName}" required />
            <input type="text" id="lname" placeholder="Last Name *" value="${lastName}" required />
            <input type="email" id="email" placeholder="Email" value="${currentUser.email}" readonly style="background-color: #f5f5f5; cursor: not-allowed;" />
            <input type="date" id="dob" title="Date of Birth" value="${birthday}" onchange="updateAgeFromDob()" />
            <input type="number" id="a" placeholder="Age *" min="1" max="150" value="${age || ''}" required />
            <input type="number" id="h" placeholder="Heart Rate (bpm) *" min="30" max="300" required />
            <input type="file" id="healthFile" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx" style="margin: 10px 0; padding: 8px; border: 2px dashed #ccc; border-radius: 5px; width: calc(100% - 20px); cursor: pointer;" />
            <small style="color: #666; display: block; margin-bottom: 10px;">📎 Optional: Upload health documents (PDF, Images, Docs)</small>
            <button onclick="go()">🔮 Predict & Save</button>
        </div>
        <p id="out"></p>
    `;
}

// Update age when date of birth changes
function updateAgeFromDob() {
    const dobInput = document.getElementById('dob');
    const ageInput = document.getElementById('a');
    if (dobInput && dobInput.value) {
        const calculatedAge = calculateAge(dobInput.value);
        if (ageInput && calculatedAge !== null) {
            ageInput.value = calculatedAge;
        }
    }
}

// Main function to predict and save
async function go() {
    const fname = document.getElementById('fname').value.trim();
    const lname = document.getElementById('lname').value.trim();
    const email = document.getElementById('email').value;
    const dob = document.getElementById('dob').value;
    const age = parseFloat(document.getElementById('a').value);
    const heartRate = parseFloat(document.getElementById('h').value);
    const fileInput = document.getElementById('healthFile');
    const file = fileInput.files[0];

    const outElement = document.getElementById('out');

    // Validation
    if (!fname || !lname || !age || !heartRate) {
        outElement.textContent = '❌ Please fill all required fields!';
        outElement.className = 'error';
        return;
    }

    if (age <= 0 || age > 150) {
        outElement.textContent = '❌ Please enter a valid age (1-150)';
        outElement.className = 'error';
        return;
    }

    if (heartRate <= 0 || heartRate > 300) {
        outElement.textContent = '❌ Please enter a valid heart rate (30-300 bpm)';
        outElement.className = 'error';
        return;
    }

    // Show loading
    outElement.textContent = '⏳ Processing... Please wait';
    outElement.className = '';

    try {
        let fileUrl = null;

        // Upload file to Cloud Storage if selected
        let fileAnalysis = null;
        if (file) {
            try {
                outElement.textContent = '⏳ Uploading file...';
                const timestamp = Date.now();
                const fileName = `${currentUser.uid}/${timestamp}_${file.name}`;
                const storageRef = storage.ref(`health_documents/${fileName}`);
                const uploadTask = storageRef.put(file);
                
                await uploadTask;
                fileUrl = await storageRef.getDownloadURL();
                console.log('✅ File uploaded to Cloud Storage:', fileUrl);
                
                // Analyze the uploaded file
                try {
                    outElement.textContent = '⏳ Analyzing file...';
                    const analyzeUrl = 'https://us-central1-health-portal-project-c3-3fb89.cloudfunctions.net/analyze_health_file';
                    const analyzeResponse = await fetch(analyzeUrl, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                        },
                        body: JSON.stringify({ file_url: fileUrl })
                    });
                    
                    if (analyzeResponse.ok) {
                        fileAnalysis = await analyzeResponse.json();
                        console.log('📄 File analysis result:', fileAnalysis);
                    } else {
                        console.warn('⚠️ File analysis failed, continuing without analysis');
                    }
                } catch (analyzeError) {
                    console.error('File analysis error:', analyzeError);
                    // Continue without analysis if it fails
                }
            } catch (uploadError) {
                console.error('File upload error:', uploadError);
                // Continue without file URL if upload fails
            }
        }

        // Try to call Cloud Function for prediction
        const functionUrl = 'https://us-central1-health-portal-project-c3-3fb89.cloudfunctions.net/predict_health';
        
        console.log('🚀 Calling Cloud Function:', functionUrl);
        console.log('📤 Request data:', { fname, lname, email, age, heartRate });
        
        let result;
        try {
            // Retry logic for cold start or temporary failures
            let response;
            let retries = 2;
            let lastError = null;
            
            for (let i = 0; i <= retries; i++) {
                try {
                    if (i > 0) {
                        console.log(`⏳ Retrying request (attempt ${i + 1}/${retries + 1})...`);
                        await new Promise(resolve => setTimeout(resolve, 2000 * i)); // Exponential backoff
                    }
                    
                    // Create abort controller for timeout
                    const controller = new AbortController();
                    const timeoutId = setTimeout(() => controller.abort(), 55000); // 55 seconds timeout
                    
                    response = await fetch(functionUrl, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                        },
                        body: JSON.stringify({
                            first_name: fname,
                            last_name: lname,
                            email: email,
                            dob: dob,
                            age: age,
                            heart_rate: heartRate,
                            file_url: fileUrl || null
                        }),
                        signal: controller.signal
                    });
                    
                    clearTimeout(timeoutId);

                    console.log('📥 Response status:', response.status, response.statusText);

                    if (response.ok) {
                        result = await response.json();
                        console.log('✅ Cloud Function response:', result);
                        
                        if (result.ml_used) {
                            console.log('🤖 ✅ ML Model was used for prediction!');
                        } else {
                            console.log('📋 ⚠️ Rule-based prediction was used (ML not available)');
                        }
                        break; // Success, exit retry loop
                    } else if (response.status === 503 && i < retries) {
                        // Service Unavailable - retry
                        lastError = new Error(`Service temporarily unavailable (503)`);
                        continue;
                    } else {
                        const errorText = await response.text();
                        console.error('❌ Response error:', response.status, errorText);
                        throw new Error(`Function returned error: ${response.status}`);
                    }
                } catch (fetchErr) {
                    lastError = fetchErr;
                    const isTimeout = fetchErr.name === 'AbortError' || fetchErr.name === 'TimeoutError';
                    const is503 = fetchErr.message && fetchErr.message.includes('503');
                    
                    if (i < retries && (isTimeout || is503)) {
                        console.warn(`⚠️ Request failed (attempt ${i + 1}):`, fetchErr.message || fetchErr.name);
                        continue; // Retry
                    } else {
                        throw fetchErr; // No more retries or different error
                    }
                }
            }
            
            if (!response || !response.ok) {
                throw lastError || new Error('Function not available after retries');
            }
        } catch (fetchError) {
            // Fallback: Use rule-based prediction if Function is not available
            console.error('❌ Error calling Cloud Function:', fetchError);
            console.log('📋 Using fallback prediction (client-side rule-based)');
            
            // Rule-based prediction: High risk if age > 60 and heart_rate > 100, or heart_rate > 120
            let risk = "Low Risk";
            if ((age > 60 && heartRate > 100) || heartRate > 120) {
                risk = "High Risk";
            }
            
            result = {
                success: true,
                name: fname,
                prediction: risk,
                age: age,
                heart_rate: heartRate,
                fallback: true
            };
            
            // Save to Firestore directly
            await db.collection("health_records").add({
                name: `${fname} ${lname}`.trim(),
                email: email,
                dob: dob,
                age: age,
                heart_rate: heartRate,
                prediction: risk,
                file_url: fileUrl,
                timestamp: firebase.firestore.FieldValue.serverTimestamp()
            });
        }

        // File URL handling:
        // - If Cloud Function was called: file_url is already saved by the function (sent in request body)
        // - If fallback was used: file_url is already saved in the record above (line 389)
        // No additional update needed - this avoids the composite index requirement

        // Display result
        const riskEmoji = result.prediction === 'High Risk' ? '🔴' : '🟢';
        
        // Show prediction method
        let predictionNote = '';
        if (result.fallback) {
            predictionNote = '<br><small style="color: #ff9800;">⚠️ (Using rule-based prediction - Cloud Function not available)</small>';
        } else if (result.ml_used) {
            predictionNote = '<br><small style="color: #4caf50;">🤖 ✅ (Using ML Model prediction)</small>';
        } else if (result.prediction_method === 'rule-based') {
            predictionNote = '<br><small style="color: #ff9800;">📋 (Using rule-based prediction - ML model not loaded)</small>';
        }
        
        let fileNote = '';
        if (fileUrl) {
            fileNote = '<br>📎 Document uploaded successfully!';
            if (fileAnalysis && fileAnalysis.status === 'analyzed') {
                const findings = fileAnalysis.findings || {};
                const findingsList = Object.keys(findings);
                if (findingsList.length > 0) {
                    fileNote += `<br>🔍 File Analysis:<br>`;
                    fileNote += `<small style="color: #666;">Type: ${fileAnalysis.type}`;
                    if (fileAnalysis.page_count) fileNote += ` | Pages: ${fileAnalysis.page_count}`;
                    fileNote += `<br>Findings: ${findingsList.join(', ')}</small>`;
                } else {
                    fileNote += `<br><small style="color: #666;">File analyzed (${fileAnalysis.type})</small>`;
                }
            }
        }
        
        outElement.innerHTML = `
            <strong>${riskEmoji} Prediction Result:</strong><br>
            Patient: <strong>${fname} ${lname}</strong><br>
            Age: ${age} years | Heart Rate: ${heartRate} bpm<br>
            Risk Level: <strong style="color: ${result.prediction === 'High Risk' ? '#dc3545' : '#28a745'}">${result.prediction}</strong>${predictionNote}${fileNote}<br>
            ✅ Record saved successfully!
        `;
        outElement.className = 'success';

        // Clear form
        document.getElementById('fname').value = '';
        document.getElementById('lname').value = '';
        document.getElementById('dob').value = '';
        document.getElementById('a').value = '';
        document.getElementById('h').value = '';
        document.getElementById('healthFile').value = '';
    } catch (error) {
        console.error('Error:', error);
        
        // Check if it's an index building error
        if (error.message && error.message.includes('index is currently building')) {
            outElement.innerHTML = `
                ⏳ <strong>Index is still building...</strong><br>
                Please wait 2-3 minutes for the index to finish building.<br>
                <small style="color: #666;">The index is being created and will be ready shortly.</small><br>
                <small style="color: #666;">Refresh the page in a few minutes and try again.</small>
            `;
            outElement.className = '';
        } else {
            outElement.textContent = '❌ Error: ' + error.message;
            outElement.className = 'error';
        }
    }
}

// Show user records modal
async function showUserRecords() {
    if (!currentUser) {
        alert('Please sign in first');
        return;
    }

    // Create modal overlay
    const modalOverlay = document.createElement('div');
    modalOverlay.id = 'recordsModalOverlay';
    modalOverlay.style.cssText = 'position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0, 0, 0, 0.7); z-index: 1000; display: flex; align-items: center; justify-content: center; padding: 20px;';
    modalOverlay.onclick = function(e) {
        if (e.target === modalOverlay) {
            closeRecordsModal();
        }
    };

    // Create modal content
    const modalContent = document.createElement('div');
    modalContent.id = 'recordsModal';
    modalContent.style.cssText = 'background: white; border-radius: 20px; padding: 30px; max-width: 900px; width: 100%; max-height: 90vh; overflow-y: auto; box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5); position: relative;';
    
    modalContent.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 25px; border-bottom: 2px solid #e0e0e0; padding-bottom: 15px;">
            <h2 style="margin: 0; color: #2D1E2F; font-size: 24px; background: linear-gradient(135deg, #f7b32b 0%, #f72c25 100%); -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text;">📋 Your Records</h2>
            <button onclick="closeRecordsModal()" style="background: #f5576c; color: white; border: none; border-radius: 50%; width: 35px; height: 35px; cursor: pointer; font-size: 20px; display: flex; align-items: center; justify-content: center; transition: transform 0.2s;" onmouseover="this.style.transform='scale(1.1)'" onmouseout="this.style.transform='scale(1)'" title="Close">&times;</button>
        </div>
        <div id="recordsLoading" style="text-align: center; padding: 40px; color: #666;">
            <p>⏳ Loading records...</p>
        </div>
        <div id="recordsTableContainer" style="display: none;"></div>
        <div id="recordsEmpty" style="text-align: center; padding: 40px; color: #999; display: none;">
            <p style="font-size: 18px;">📭 No records found yet</p>
        </div>
    `;

    modalOverlay.appendChild(modalContent);
    document.body.appendChild(modalOverlay);

    try {
        // Fetch user records from Firestore (without orderBy to avoid index requirement)
        const userEmail = currentUser.email;
        const recordsSnapshot = await db.collection("health_records")
            .where("email", "==", userEmail)
            .get();

        const loadingEl = document.getElementById('recordsLoading');
        const tableContainer = document.getElementById('recordsTableContainer');
        const emptyEl = document.getElementById('recordsEmpty');

        if (recordsSnapshot.empty) {
            loadingEl.style.display = 'none';
            emptyEl.style.display = 'block';
        } else {
            loadingEl.style.display = 'none';
            tableContainer.style.display = 'block';

            // Convert snapshot to array and sort by timestamp in JavaScript
            const records = [];
            recordsSnapshot.forEach((doc) => {
                const record = doc.data();
                records.push({
                    id: doc.id,
                    ...record
                });
            });

            // Sort by timestamp (newest first)
            records.sort((a, b) => {
                const timeA = a.timestamp ? a.timestamp.toDate().getTime() : 0;
                const timeB = b.timestamp ? b.timestamp.toDate().getTime() : 0;
                return timeB - timeA; // descending order
            });

            // Create table
            let tableHTML = `
                <div style="overflow-x: auto;">
                    <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
                        <thead>
                            <tr style="background: linear-gradient(135deg, #f7b32b 0%, #f72c25 100%); color: white;">
                                <th style="padding: 12px; text-align: left; border: 1px solid #ddd; border-radius: 8px 0 0 0;">#</th>
                                <th style="padding: 12px; text-align: left; border: 1px solid #ddd;">Name</th>
                                <th style="padding: 12px; text-align: left; border: 1px solid #ddd;">Age</th>
                                <th style="padding: 12px; text-align: left; border: 1px solid #ddd;">Heart Rate</th>
                                <th style="padding: 12px; text-align: left; border: 1px solid #ddd;">Date of Birth</th>
                                <th style="padding: 12px; text-align: left; border: 1px solid #ddd;">Risk Level</th>
                                <th style="padding: 12px; text-align: left; border: 1px solid #ddd;">Date</th>
                                <th style="padding: 12px; text-align: left; border: 1px solid #ddd; border-radius: 0 8px 0 0;">File</th>
                            </tr>
                        </thead>
                        <tbody>
            `;

            let rowNumber = 1;
            records.forEach((record) => {
                const timestamp = record.timestamp ? record.timestamp.toDate() : new Date();
                const dateStr = timestamp.toLocaleDateString('en-US', { 
                    year: 'numeric', 
                    month: '2-digit', 
                    day: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit'
                });

                const riskColor = record.prediction === 'High Risk' ? '#dc3545' : '#28a745';
                const riskEmoji = record.prediction === 'High Risk' ? '🔴' : '🟢';

                tableHTML += `
                    <tr style="border-bottom: 1px solid #e0e0e0; transition: background 0.2s;" onmouseover="this.style.background='#f8f9fa'" onmouseout="this.style.background='white'">
                        <td style="padding: 12px; text-align: left; border: 1px solid #e0e0e0;">${rowNumber}</td>
                        <td style="padding: 12px; text-align: left; border: 1px solid #e0e0e0; font-weight: 500;">${record.name || 'N/A'}</td>
                        <td style="padding: 12px; text-align: left; border: 1px solid #e0e0e0;">${record.age || 'N/A'}</td>
                        <td style="padding: 12px; text-align: left; border: 1px solid #e0e0e0;">${record.heart_rate || 'N/A'} bpm</td>
                        <td style="padding: 12px; text-align: left; border: 1px solid #e0e0e0;">${record.dob || 'N/A'}</td>
                        <td style="padding: 12px; text-align: left; border: 1px solid #e0e0e0;">
                            <span style="color: ${riskColor}; font-weight: 600;">${riskEmoji} ${record.prediction || 'N/A'}</span>
                        </td>
                        <td style="padding: 12px; text-align: left; border: 1px solid #e0e0e0; font-size: 12px; color: #666;">${dateStr}</td>
                        <td style="padding: 12px; text-align: center; border: 1px solid #e0e0e0;">
                            ${record.file_url ? `<a href="${record.file_url}" target="_blank" style="color: #667eea; text-decoration: none;" title="View File">📎</a>` : '—'}
                        </td>
                    </tr>
                `;
                rowNumber++;
            });

            tableHTML += `
                        </tbody>
                    </table>
                </div>
                <div style="margin-top: 20px; text-align: center; color: #666; font-size: 14px;">
                    <p>Total Records: <strong>${records.length}</strong></p>
                </div>
            `;

            tableContainer.innerHTML = tableHTML;
        }
    } catch (error) {
        console.error('Error fetching records:', error);
        const loadingEl = document.getElementById('recordsLoading');
        loadingEl.innerHTML = `<p style="color: #dc3545;">❌ Error loading records: ${error.message}</p>`;
    }
}

// Close records modal
function closeRecordsModal() {
    const modalOverlay = document.getElementById('recordsModalOverlay');
    if (modalOverlay) {
        modalOverlay.remove();
    }
}