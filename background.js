// background.js - Service worker for content script management
chrome.runtime.onInstalled.addListener(() => {
  console.log('Next Clicker extension installed');
});

// Listen for tab updates to ensure content script is ready
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url) {
    // Content script should already be injected via manifest
    console.log('Tab updated, content script should be ready');
  }
});