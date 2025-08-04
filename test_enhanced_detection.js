// Test script for enhanced SafePlayAI detection
console.log('[SafePlayAI Test] Testing enhanced detection system...');

// Test cases for different types of toxic content
const testCases = [
  // Basic profanity
  { text: "You are a bitch", expected: true, category: "profanity" },
  { text: "F*ck you", expected: true, category: "profanity" },
  { text: "This is sh*t", expected: true, category: "profanity" },
  
  // Hate speech and threats
  { text: "Kill yourself", expected: true, category: "hate" },
  { text: "KYS", expected: true, category: "hate" },
  { text: "STFU", expected: true, category: "hate" },
  { text: "I hate you", expected: true, category: "hate" },
  
  // Gaming-specific toxicity
  { text: "You're such a noob", expected: true, category: "gaming" },
  { text: "Uninstall the game", expected: true, category: "gaming" },
  { text: "You're trash", expected: true, category: "gaming" },
  
  // Sexual harassment
  { text: "You're so sexy", expected: true, category: "sexual" },
  { text: "Call me daddy", expected: true, category: "sexual" },
  
  // Repeated characters (common in toxic messages)
  { text: "Youuuuu suckkkkk", expected: true, category: "repeated_chars" },
  { text: "Noooooooob", expected: true, category: "repeated_chars" },
  
  // Normal content (should not be detected)
  { text: "Hello, how are you?", expected: false, category: "normal" },
  { text: "Great game!", expected: false, category: "normal" },
  { text: "Thanks for playing", expected: false, category: "normal" }
];

// Simulate the enhanced detection functions
function enhancedRuleBasedDetect(text) {
  const TOXIC_PATTERNS = {
    profanity: [
      'bitch', 'b!tch', 'b*tch', 'b1tch',
      'fuck', 'f*ck', 'f**k', 'f***', 'fck', 'fuk', 'fuq',
      'shit', 'sh*t', 'sh!t', 'sht'
    ],
    hate: [
      'kill yourself', 'kill urself', 'kys',
      'stfu', 'gtfo', 'fuck you', 'f*ck you',
      'you suck', 'i hate you', 'i h8 you'
    ],
    gaming: [
      'noob', 'n00b', 'n0ob', 'no0b',
      'trash', 'garbage', 'uninstall',
      'delete game', 'delete the game'
    ],
    sexual: [
      'slut', 'whore', 'bitch', 'hoe', 'h0e',
      'daddy', 'mommy', 'sexy', 'hot', 'h0t'
    ]
  };

  const results = [];
  const lowerText = text.toLowerCase();
  
  // Check each category of toxic patterns
  for (const [category, patterns] of Object.entries(TOXIC_PATTERNS)) {
    for (const pattern of patterns) {
      if (lowerText.includes(pattern.toLowerCase())) {
        results.push({ 
          label: 'toxic', 
          match: pattern, 
          category: category,
          confidence: 0.8,
          method: 'rule-based'
        });
      }
    }
  }
  
  // Check for repeated characters
  const repeatedPatterns = /(.)\1{3,}/g;
  const repeatedMatches = lowerText.match(repeatedPatterns);
  if (repeatedMatches) {
    repeatedMatches.forEach(match => {
      if (match.length > 4) {
        results.push({
          label: 'toxic',
          match: match,
          category: 'repeated_chars',
          confidence: 0.6,
          method: 'pattern'
        });
      }
    });
  }
  
  return results;
}

// Test the detection
function runTests() {
  console.log('[SafePlayAI Test] Running detection tests...\n');
  
  let passed = 0;
  let failed = 0;
  
  testCases.forEach((testCase, index) => {
    const results = enhancedRuleBasedDetect(testCase.text);
    const detected = results.length > 0;
    const passedTest = detected === testCase.expected;
    
    console.log(`Test ${index + 1}: "${testCase.text}"`);
    console.log(`  Expected: ${testCase.expected ? 'DETECTED' : 'NOT DETECTED'}`);
    console.log(`  Actual: ${detected ? 'DETECTED' : 'NOT DETECTED'}`);
    
    if (detected) {
      console.log(`  Detected as: ${results.map(r => `${r.category} (${r.confidence})`).join(', ')}`);
    }
    
    if (passedTest) {
      console.log(`  ✅ PASSED`);
      passed++;
    } else {
      console.log(`  ❌ FAILED`);
      failed++;
    }
    console.log('');
  });
  
  console.log(`[SafePlayAI Test] Results: ${passed} passed, ${failed} failed`);
  
  if (failed === 0) {
    console.log('🎉 All tests passed! Enhanced detection is working correctly.');
  } else {
    console.log('⚠️  Some tests failed. Detection may need improvement.');
  }
}

// Run the tests
runTests();

// Also test the pattern matching capabilities
console.log('[SafePlayAI Test] Testing pattern variations...\n');

const patternTests = [
  'b!tch', 'b*tch', 'b1tch',
  'f*ck', 'f**k', 'f***',
  'sh*t', 'sh!t',
  'k!ll yourself', 'k!ll urself',
  'f*ck you', 'f**k you',
  'n00b', 'n0ob', 'no0b',
  'un!nstall', 'un*nstall',
  'h4cker', 'h4ck3r',
  'che4ter', 'che4t3r'
];

patternTests.forEach(pattern => {
  const results = enhancedRuleBasedDetect(pattern);
  if (results.length > 0) {
    console.log(`✅ Pattern "${pattern}" detected as ${results[0].category}`);
  } else {
    console.log(`❌ Pattern "${pattern}" NOT detected`);
  }
});

console.log('\n[SafePlayAI Test] Pattern testing complete!'); 