// Test script for device registration status
console.log('=== DEVICE REGISTRATION STATUS TEST ===');

// Test 1: Check localStorage for registered devices
const registeredDevices = localStorage.getItem('registeredDevices');
console.log('registeredDevices in localStorage:', registeredDevices);

if (registeredDevices) {
  try {
    const parsed = JSON.parse(registeredDevices);
    console.log('Parsed registeredDevices:', parsed);
    console.log('Number of devices:', parsed.length);
    
    if (Array.isArray(parsed)) {
      parsed.forEach((device, index) => {
        console.log(`Device ${index + 1}:`, {
          id: device.id,
          name: device.name,
          type: device.type,
          childName: device.childName,
          operatingSystem: device.operatingSystem
        });
      });
    }
  } catch (e) {
    console.error('Error parsing registeredDevices:', e);
  }
} else {
  console.log('❌ No registeredDevices found in localStorage');
}

// Test 2: Check testUserData for plan information
const testUserData = localStorage.getItem('testUserData');
console.log('testUserData in localStorage:', testUserData);

if (testUserData) {
  try {
    const parsed = JSON.parse(testUserData);
    console.log('Parsed testUserData:', parsed);
    console.log('Plan details:', {
      planId: parsed.planId,
      planName: parsed.planName,
      maxDevices: parsed.maxDevices,
      status: parsed.status,
      paymentStatus: parsed.paymentStatus
    });
  } catch (e) {
    console.error('Error parsing testUserData:', e);
  }
} else {
  console.log('❌ No testUserData found in localStorage');
}

// Test 3: Create sample devices if none exist
if (!registeredDevices) {
  console.log('Creating sample devices for testing...');
  
  const sampleDevices = [
    {
      id: 'device_1',
      name: 'Gaming PC',
      type: 'pc',
      operatingSystem: 'Windows 11',
      childName: 'Alex Johnson',
      childAge: 12,
      childGrade: '7th Grade',
      childSchool: 'Middle School',
      favoriteGames: ['Minecraft', 'Roblox'],
      monitoringEnabled: true,
      lastActivity: new Date().toISOString(),
      status: 'online',
      gamingPlatforms: ['PC'],
      totalGameTime: 0,
      weeklyGameTime: 0,
      alertsCount: 0,
      riskLevel: 'low'
    },
    {
      id: 'device_2',
      name: 'PlayStation 5',
      type: 'console',
      operatingSystem: 'PlayStation OS',
      childName: 'Alex Johnson',
      childAge: 12,
      childGrade: '7th Grade',
      childSchool: 'Middle School',
      favoriteGames: ['Fortnite', 'Call of Duty'],
      monitoringEnabled: true,
      lastActivity: new Date().toISOString(),
      status: 'online',
      gamingPlatforms: ['PlayStation'],
      totalGameTime: 0,
      weeklyGameTime: 0,
      alertsCount: 0,
      riskLevel: 'low'
    }
  ];
  
  localStorage.setItem('registeredDevices', JSON.stringify(sampleDevices));
  console.log('✅ Created sample devices:', sampleDevices);
}

// Test 4: Check if user is registered
const sessionData = localStorage.getItem('sessionData');
console.log('sessionData in localStorage:', sessionData);

if (sessionData) {
  try {
    const parsed = JSON.parse(sessionData);
    console.log('Parsed sessionData:', parsed);
  } catch (e) {
    console.error('Error parsing sessionData:', e);
  }
}

console.log('=== TEST INSTRUCTIONS ===');
console.log('1. Refresh the page to see if devices are now loaded');
console.log('2. Check if you can see the registered devices in the dashboard');
console.log('3. Try navigating to the OCR download page');
console.log('4. Verify that the device count shows correctly');

console.log('=== EXPECTED BEHAVIOR ===');
console.log('✅ Devices should be loaded from localStorage on app startup');
console.log('✅ Dashboard should show the correct number of registered devices');
console.log('✅ OCR download page should recognize registered devices');
console.log('✅ Device registration should work properly'); 