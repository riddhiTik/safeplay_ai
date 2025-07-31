// Test script for OCR download functionality
console.log('=== OCR Download Test ===');

// Test 1: Check if testUserData exists
const testUserData = localStorage.getItem('testUserData');
console.log('testUserData exists:', !!testUserData);
if (testUserData) {
  try {
    const parsed = JSON.parse(testUserData);
    console.log('Parsed testUserData:', parsed);
  } catch (e) {
    console.error('Error parsing testUserData:', e);
  }
}

// Test 2: Check if registeredDevices exists
const registeredDevices = localStorage.getItem('registeredDevices');
console.log('registeredDevices exists:', !!registeredDevices);
if (registeredDevices) {
  try {
    const parsed = JSON.parse(registeredDevices);
    console.log('Parsed registeredDevices:', parsed);
    console.log('Number of devices:', parsed.length);
  } catch (e) {
    console.error('Error parsing registeredDevices:', e);
  }
}

// Test 3: Check if currentDeviceForOCR exists
const currentDeviceForOCR = localStorage.getItem('currentDeviceForOCR');
console.log('currentDeviceForOCR exists:', !!currentDeviceForOCR);
if (currentDeviceForOCR) {
  try {
    const parsed = JSON.parse(currentDeviceForOCR);
    console.log('Parsed currentDeviceForOCR:', parsed);
  } catch (e) {
    console.error('Error parsing currentDeviceForOCR:', e);
  }
}

// Test 4: Create sample data if none exists
if (!testUserData) {
  console.log('Creating sample testUserData...');
  const sampleUserData = {
    userId: 'user_123',
    email: 'test@example.com',
    planId: 'basic',
    planName: 'Basic Plan',
    maxDevices: 1,
    status: 'active',
    paymentStatus: 'paid',
    subscriptionEndDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
  };
  localStorage.setItem('testUserData', JSON.stringify(sampleUserData));
  console.log('Created sample testUserData');
}

if (!registeredDevices) {
  console.log('Creating sample registeredDevices...');
  const sampleDevices = [
    {
      id: 'device_1',
      name: 'Gaming PC',
      type: 'pc',
      operatingSystem: 'Windows 11',
      childName: 'Alex Johnson',
      ocrInstalled: false
    }
  ];
  localStorage.setItem('registeredDevices', JSON.stringify(sampleDevices));
  console.log('Created sample registeredDevices');
}

if (!currentDeviceForOCR) {
  console.log('Creating sample currentDeviceForOCR...');
  const sampleCurrentDevice = {
    id: 'device_2',
    name: 'New Gaming Laptop',
    type: 'laptop',
    operatingSystem: 'Windows 10',
    childName: 'Sarah Johnson',
    ocrInstalled: false
  };
  localStorage.setItem('currentDeviceForOCR', JSON.stringify(sampleCurrentDevice));
  console.log('Created sample currentDeviceForOCR');
}

console.log('=== Test Complete ===');
console.log('You can now test the OCR download functionality in the app.'); 