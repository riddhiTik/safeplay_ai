// Final OCR Download Test Script
// Run this in the browser console to verify everything is working

console.log('=== FINAL OCR DOWNLOAD TEST ===');

// Test 1: Check if OCRInstallerGenerator is available
console.log('1. Checking OCRInstallerGenerator availability...');
if (typeof window.OCRInstallerGenerator !== 'undefined') {
  console.log('✅ OCRInstallerGenerator is available');
  console.log('Available methods:', Object.getOwnPropertyNames(Object.getPrototypeOf(window.OCRInstallerGenerator)));
} else {
  console.log('❌ OCRInstallerGenerator is NOT available');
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
    console.log('✅ User data loaded successfully');
    console.log('Subscription status:', parsed.status);
    console.log('Payment status:', parsed.paymentStatus);
  } catch (e) {
    console.error('❌ Error parsing testUserData:', e);
  }
}

if (registeredDevices) {
  try {
    const parsed = JSON.parse(registeredDevices);
    console.log('✅ Devices data loaded successfully');
    console.log('Number of devices:', parsed.length);
    if (parsed.length > 0) {
      console.log('First device:', parsed[0]);
    }
  } catch (e) {
    console.error('❌ Error parsing registeredDevices:', e);
  }
}

// Test 3: Test basic file download functionality
console.log('\n3. Testing basic file download...');
try {
  const testContent = 'This is a test file for OCR download verification';
  const testBlob = new Blob([testContent], { type: 'text/plain' });
  const testUrl = URL.createObjectURL(testBlob);
  
  const testLink = document.createElement('a');
  testLink.href = testUrl;
  testLink.download = 'test_ocr_verification.txt';
  testLink.style.display = 'none';
  
  document.body.appendChild(testLink);
  testLink.click();
  
  setTimeout(() => {
    document.body.removeChild(testLink);
    URL.revokeObjectURL(testUrl);
  }, 100);
  
  console.log('✅ Basic file download test completed');
} catch (error) {
  console.error('❌ Basic file download test failed:', error);
}

// Test 4: Check for any console errors
console.log('\n4. Checking for console errors...');
const originalError = console.error;
const errors = [];
console.error = (...args) => {
  errors.push(args.join(' '));
  originalError.apply(console, args);
};

// Wait a moment for any errors to appear
setTimeout(() => {
  console.error = originalError;
  if (errors.length > 0) {
    console.log('❌ Found console errors:');
    errors.forEach(error => console.log('  -', error));
  } else {
    console.log('✅ No console errors detected');
  }
}, 1000);

// Test 5: Manual verification steps
console.log('\n5. Manual verification steps:');
console.log('   a) Go to the OCR Download page');
console.log('   b) Check if you see your registered devices');
console.log('   c) Click "Download OCR" for a device');
console.log('   d) Verify the file downloads successfully');
console.log('   e) Check if the license key is displayed');
console.log('   f) Verify the device shows as "OCR Installed"');

console.log('\n=== TEST COMPLETE ===');
console.log('If you see any errors above, please report them.');
console.log('If everything shows ✅, the OCR download should be working correctly.'); 