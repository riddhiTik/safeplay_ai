chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log('Received message:', message); // Debug log
  if (message.type === 'TOXICITY_ALERT') {
    chrome.notifications.create({
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icon128.png'),
      title: 'Toxicity Detected',
      message: message.text || 'Toxic content detected on this page.'
    });
  }
}); 