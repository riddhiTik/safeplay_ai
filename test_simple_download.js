// Simple Download Test
// Run this in the browser console to test basic file download functionality

console.log('=== SIMPLE DOWNLOAD TEST ===');

// Test 1: Basic Blob creation and download
console.log('1. Testing basic file download...');

try {
  // Create a simple text file
  const testContent = `SafePlayAI OCR Test File
Generated: ${new Date().toISOString()}
Device: Test Device
License: TEST-LICENSE-123

This is a test file to verify download functionality.
If you can see this file, the download system is working.`;

  // Create blob
  const blob = new Blob([testContent], { type: 'text/plain' });
  console.log('✅ Blob created successfully');
  console.log('Blob size:', blob.size, 'bytes');

  // Create download URL
  const url = URL.createObjectURL(blob);
  console.log('✅ Download URL created:', url);

  // Create download link
  const downloadLink = document.createElement('a');
  downloadLink.href = url;
  downloadLink.download = 'safeplayai_test_download.txt';
  downloadLink.style.display = 'none';
  
  console.log('✅ Download link created');
  console.log('Download filename:', downloadLink.download);

  // Add to DOM and trigger download
  document.body.appendChild(downloadLink);
  downloadLink.click();
  document.body.removeChild(downloadLink);
  
  console.log('✅ Download triggered');
  
  // Clean up
  URL.revokeObjectURL(url);
  console.log('✅ URL cleaned up');
  
  console.log('🎉 Basic download test completed successfully!');
  console.log('Check your Downloads folder for "safeplayai_test_download.txt"');
  
} catch (error) {
  console.error('❌ Basic download test failed:', error);
  console.error('Error details:', error.message);
}

// Test 2: Check if OCRInstallerGenerator is available
console.log('\n2. Checking OCRInstallerGenerator...');
if (typeof window.OCRInstallerGenerator !== 'undefined') {
  console.log('✅ OCRInstallerGenerator is available');
  
  // Test license key generation
  try {
    const licenseKey = window.OCRInstallerGenerator.generateLicenseKey('test_device', 'test@example.com');
    console.log('✅ License key generated:', licenseKey);
  } catch (error) {
    console.error('❌ License key generation failed:', error);
  }
} else {
  console.log('❌ OCRInstallerGenerator is NOT available');
  console.log('Available global objects:', Object.keys(window).filter(key => key.includes('OCR')));
}

console.log('\n=== TEST COMPLETE ===');
console.log('If you see ✅ marks, the download system should work.');
console.log('If you see ❌ marks, there are issues that need to be fixed.'); 