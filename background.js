// Background service worker for Mod-uli

chrome.runtime.onInstalled.addListener(function() {
  console.log('Mod-uli installed');
});

// Listen for messages from content script
chrome.runtime.onMessage.addListener(function(request, sender, sendResponse) {
  if (request.action === 'updateStyles') {
    // Styles are automatically updated via storage.onChanged listener in content script
    sendResponse({success: true});
  }
  return true;
});
