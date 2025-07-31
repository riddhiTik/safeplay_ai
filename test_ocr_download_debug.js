// OCR Download Debug Script
// Run this in the browser console to test the download functionality

console.log('=== OCR DOWNLOAD DEBUG SCRIPT ===');

// Test 1: Check if OCRInstallerGenerator is available
console.log('1. Checking OCRInstallerGenerator availability...');
if (typeof window.OCRInstallerGenerator !== 'undefined') {
  console.log('✅ OCRInstallerGenerator is available');
} else {
  console.log('❌ OCRInstallerGenerator is NOT available');
  console.log('Available global objects:', Object.keys(window).filter(key => key.includes('OCR')));
}

// Test 2: Check localStorage data
console.log('\n2. Checking localStorage data...');
const testUserData = localStorage.getItem('testUserData');
const registeredDevices = localStorage.getItem('registeredDevices');
const currentDeviceForOCR = localStorage.getItem('currentDeviceForOCR');
const deviceLicenses = localStorage.getItem('deviceLicenses');

console.log('testUserData exists:', !!testUserData);
console.log('registeredDevices exists:', !!registeredDevices);
console.log('currentDeviceForOCR exists:', !!currentDeviceForOCR);
console.log('deviceLicenses exists:', !!deviceLicenses);

if (testUserData) {
  try {
    const parsed = JSON.parse(testUserData);
    console.log('Parsed testUserData:', parsed);
    console.log('Subscription status:', parsed.status);
    console.log('Payment status:', parsed.paymentStatus);
  } catch (e) {
    console.error('Error parsing testUserData:', e);
  }
}

if (registeredDevices) {
  try {
    const parsed = JSON.parse(registeredDevices);
    console.log('Parsed registeredDevices:', parsed);
    console.log('Number of devices:', parsed.length);
  } catch (e) {
    console.error('Error parsing registeredDevices:', e);
  }
}

// Test 3: Test basic file download functionality
console.log('\n3. Testing basic file download...');
try {
  const testContent = 'This is a test file for OCR download debugging';
  const testBlob = new Blob([testContent], { type: 'text/plain' });
  const testUrl = URL.createObjectURL(testBlob);
  
  console.log('✅ Blob creation successful');
  console.log('✅ URL.createObjectURL successful');
  
  // Test if we can create a download link
  const testLink = document.createElement('a');
  testLink.href = testUrl;
  testLink.download = 'test_ocr_debug.txt';
  testLink.style.display = 'none';
  
  console.log('✅ Download link creation successful');
  
  // Clean up
  URL.revokeObjectURL(testUrl);
  console.log('✅ URL cleanup successful');
  
} catch (error) {
  console.error('❌ Basic file download test failed:', error);
}

// Test 4: Check browser download capabilities
console.log('\n4. Checking browser download capabilities...');
console.log('User agent:', navigator.userAgent);
console.log('Platform:', navigator.platform);
console.log('Online status:', navigator.onLine);

// Test 5: Manual OCR download test
console.log('\n5. Manual OCR download test...');
console.log('To test the OCR download manually:');
console.log('1. Go to the OCR Download page');
console.log('2. Click the "Download OCR" button');
console.log('3. Check the browser console for any errors');
console.log('4. Check your Downloads folder for the file');

// Test 6: Create sample data if needed
console.log('\n6. Creating sample data if needed...');
if (!testUserData) {
  console.log('Creating sample testUserData...');
  const sampleUserData = {
    userId: 'user_123',
    email: 'test@example.com',
    planId: 'basic',
    planName: 'Basic Plan',
    maxDevices: 1,
    status: 'test_active',
    paymentStatus: 'test_paid',
    subscriptionEndDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
  };
  localStorage.setItem('testUserData', JSON.stringify(sampleUserData));
  console.log('✅ Created sample testUserData');
}

if (!registeredDevices) {
  console.log('Creating sample registeredDevices...');
  const sampleDevices = [
    {
      id: 'device_1',
      name: 'Gaming PC',
      type: 'pc',
      operatingSystem: 'Windows 11',
      childName: 'Alex',
      ocrInstalled: false
    }
  ];
  localStorage.setItem('registeredDevices', JSON.stringify(sampleDevices));
  console.log('✅ Created sample registeredDevices');
}

console.log('\n=== DEBUG SCRIPT COMPLETE ===');
console.log('Check the console above for any issues.');
console.log('If you see any ❌ errors, those indicate problems that need to be fixed.'); 