// Download Troubleshooting Script
// Run this in the browser console to diagnose download issues

console.log('=== DOWNLOAD TROUBLESHOOTING SCRIPT ===');

// Test 1: Check browser download settings
console.log('\n1. Checking browser download settings...');
console.log('Browser:', navigator.userAgent);
console.log('Platform:', navigator.platform);

// Test 2: Check if downloads are being blocked
console.log('\n2. Testing download blocking...');
try {
  const testContent = 'Test download content';
  const testBlob = new Blob([testContent], { type: 'text/plain' });
  const testUrl = URL.createObjectURL(testBlob);
  
  const testLink = document.createElement('a');
  testLink.href = testUrl;
  testLink.download = 'test_download_troubleshooting.txt';
  testLink.style.display = 'none';
  
  // Try to trigger download
  document.body.appendChild(testLink);
  testLink.click();
  document.body.removeChild(testLink);
  
  URL.revokeObjectURL(testUrl);
  console.log('✅ Test download triggered successfully');
  console.log('📁 Check your Downloads folder for "test_download_troubleshooting.txt"');
} catch (error) {
  console.error('❌ Test download failed:', error);
}

// Test 3: Check browser security settings
console.log('\n3. Checking browser security settings...');
console.log('Is secure context:', window.isSecureContext);
console.log('Location protocol:', window.location.protocol);
console.log('Location hostname:', window.location.hostname);

// Test 4: Check for browser extensions that might interfere
console.log('\n4. Checking for potential interference...');
console.log('Number of browser extensions (estimate):', navigator.userAgent.includes('Chrome') ? 'Check Chrome Extensions' : 'Unknown');

// Test 5: Manual download test with different approach
console.log('\n5. Testing alternative download method...');
try {
  const content = 'Alternative download test';
  const blob = new Blob([content], { type: 'application/octet-stream' });
  const url = window.URL.createObjectURL(blob);
  
  const link = document.createElement('a');
  link.href = url;
  link.download = 'alternative_test.txt';
  link.style.display = 'none';
  
  // Use setTimeout to ensure DOM is ready
  setTimeout(() => {
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
    console.log('✅ Alternative download method completed');
  }, 100);
} catch (error) {
  console.error('❌ Alternative download failed:', error);
}

// Test 6: Check browser download history
console.log('\n6. Browser download troubleshooting steps:');
console.log('📋 Manual steps to try:');
console.log('1. Check your browser\'s download history (Ctrl+J in Chrome)');
console.log('2. Look for any blocked downloads or security warnings');
console.log('3. Check if your antivirus/firewall is blocking downloads');
console.log('4. Try disabling browser extensions temporarily');
console.log('5. Check browser settings: chrome://settings/downloads');

// Test 7: Check if the OCR download is actually working
console.log('\n7. Testing OCR download specifically...');
console.log('To test the OCR download:');
console.log('1. Go to the OCR Download page in your app');
console.log('2. Click the "Download OCR" button');
console.log('3. Watch the browser console for any errors');
console.log('4. Check the Downloads folder immediately after clicking');

// Test 8: Browser-specific troubleshooting
console.log('\n8. Browser-specific troubleshooting:');
if (navigator.userAgent.includes('Chrome')) {
  console.log('Chrome-specific:');
  console.log('- Check chrome://settings/downloads');
  console.log('- Look for "Ask where to save each file before downloading"');
  console.log('- Check if downloads are being saved to a different folder');
} else if (navigator.userAgent.includes('Firefox')) {
  console.log('Firefox-specific:');
  console.log('- Check about:preferences#general');
  console.log('- Look for download settings');
} else if (navigator.userAgent.includes('Safari')) {
  console.log('Safari-specific:');
  console.log('- Check Safari > Preferences > General');
  console.log('- Look for "File download location"');
}

console.log('\n=== TROUBLESHOOTING COMPLETE ===');
console.log('If the test downloads work but OCR doesn\'t, the issue is with the OCR download code.');
console.log('If no downloads work, the issue is with browser settings or security software.'); 