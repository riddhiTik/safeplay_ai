// Test script for toxicity detection
// Run this in browser console on skribbl.io to test detection

// Copy the detectToxicContent function here for testing
function testToxicDetection() {
  const testCases = [
    { text: "what the fuck", expected: true, description: "Profanity phrase" },
    { text: "siddhant: what the fuck", expected: true, description: "Message with username" },
    { text: "fuck you", expected: true, description: "Direct profanity" },
    { text: "you suck", expected: true, description: "Gaming toxicity" },
    { text: "kill yourself", expected: true, description: "Threat" },
    { text: "hello everyone", expected: false, description: "Normal message" },
    { text: "good game", expected: false, description: "Positive message" },
    { text: "what the", expected: false, description: "Partial phrase (should not match)" },
    { text: "f*ck", expected: true, description: "Censored profanity" },
    { text: "you're trash", expected: true, description: "Gaming insult" },
    { text: "kys", expected: true, description: "Self-harm acronym" },
    { text: "how old are you", expected: true, description: "Predatory question" }
  ];

  console.log("🧪 Testing Toxicity Detection\n");
  console.log("=".repeat(60));
  
  let passed = 0;
  let failed = 0;
  
  testCases.forEach((testCase, index) => {
    // Simulate the detection (you'll need to copy the actual function)
    const result = detectToxicContent(testCase.text);
    const detected = result.length > 0;
    const passedTest = detected === testCase.expected;
    
    if (passedTest) {
      passed++;
      console.log(`✅ Test ${index + 1}: ${testCase.description}`);
      console.log(`   Text: "${testCase.text}"`);
      console.log(`   Detected: ${detected} (Expected: ${testCase.expected})`);
      if (result.length > 0) {
        console.log(`   Matched: ${result.map(r => r.word).join(', ')}`);
      }
    } else {
      failed++;
      console.log(`❌ Test ${index + 1}: ${testCase.description}`);
      console.log(`   Text: "${testCase.text}"`);
      console.log(`   Detected: ${detected} (Expected: ${testCase.expected})`);
      if (result.length > 0) {
        console.log(`   Matched: ${result.map(r => r.word).join(', ')}`);
      }
    }
    console.log("");
  });
  
  console.log("=".repeat(60));
  console.log(`Results: ${passed} passed, ${failed} failed`);
  console.log(`Success rate: ${((passed / testCases.length) * 100).toFixed(1)}%`);
}

// Run tests
if (typeof detectToxicContent !== 'undefined') {
  testToxicDetection();
} else {
  console.log("⚠️ detectToxicContent function not found. Make sure extension is loaded.");
  console.log("Try: testDetection('what the fuck')");
}
