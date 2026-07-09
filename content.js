// content.js - Handles both regular Next buttons AND popup buttons
(function() {
  'use strict';
  
  let isRunning = false;
  let checkInterval = null;
  let lastClickTime = 0;
  const STORAGE_KEY = 'next_clicker_running';
  const CLICK_COOLDOWN = 2000; // 2 seconds between clicks
  
  // Debug data
  const debugData = {
    lastCheck: 'Never',
    regularButtonsFound: 0,
    popupButtonsFound: 0,
    lastClick: 'Never',
    errors: 0,
    lastButtonType: 'none'
  };
  
  // Initialize
  async function init() {
    console.log('NextClicker content script loaded');
    
    // Load saved state
    const result = await chrome.storage.local.get([STORAGE_KEY]);
    isRunning = result[STORAGE_KEY] || false;
    
    if (isRunning) {
      startClicking();
    }
    
    setupMessageListener();
    updateBadge();
    
    // Set up observer for popups and dynamic content
    setupPopupObserver();
  }
  
  // Observer for popups and dynamic content
  function setupPopupObserver() {
    const observer = new MutationObserver((mutations) => {
      if (!isRunning) return;
      
      // Quick check when DOM changes
      let shouldCheck = false;
      mutations.forEach((mutation) => {
        mutation.addedNodes.forEach((node) => {
          if (node.nodeType === 1) { // Element node
            shouldCheck = true;
          }
        });
      });
      
      if (shouldCheck) {
        // Debounced check
        clearTimeout(window.quickCheckTimeout);
        window.quickCheckTimeout = setTimeout(() => {
          checkForNextButton();
        }, 300);
      }
    });
    
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: false,
      characterData: false
    });
  }
  
  // Message listener
  function setupMessageListener() {
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      console.log('Content script received message:', request);
      
      switch (request.action) {
        case 'start':
          startClicking();
          sendResponse({ 
            ok: true, 
            isRunning: true,
            debugData: debugData
          });
          break;
          
        case 'stop':
          stopClicking();
          sendResponse({ 
            ok: true, 
            isRunning: false,
            debugData: debugData
          });
          break;
          
        case 'getState':
          sendResponse({ 
            isRunning: isRunning,
            debugData: debugData
          });
          break;

          case 'testScan':
  // Perform scan without clicking
  const testResults = findAllNextButtons();
  sendResponse({ 
    ok: true, 
    isRunning: isRunning,
    regularButtonsFound: testResults.regularButtons.length,
    popupButtonsFound: testResults.popupButtons.length,
    debugData: {
      lastCheck: 'Test Scan',
      regularButtonsFound: testResults.regularButtons.length,
      popupButtonsFound: testResults.popupButtons.length,
      lastClick: debugData.lastClick,
      errors: debugData.errors,
      lastButtonType: debugData.lastButtonType
    }
  });
  break;
          
        default:
          sendResponse({ error: 'Unknown action' });
      }
      
      return true; // Keep message channel open
    });
  }
  
  // Start automation
  function startClicking() {
    if (isRunning) return;
    
    isRunning = true;
    chrome.storage.local.set({ [STORAGE_KEY]: true });
    updateBadge();
    
    // Start checking immediately
    checkForNextButton();
    
    // Set up interval
    checkInterval = setInterval(checkForNextButton, 1500);
    
    console.log('NextClicker started');
    sendStateUpdate();
  }
  
  // Stop automation
  function stopClicking() {
    isRunning = false;
    chrome.storage.local.set({ [STORAGE_KEY]: false });
    updateBadge();
    
    if (checkInterval) {
      clearInterval(checkInterval);
      checkInterval = null;
    }
    
    console.log('NextClicker stopped');
    sendStateUpdate();
  }
  
  // Find ALL types of next buttons
  function findAllNextButtons() {
    const regularButtons = [];
    const popupButtons = [];
    
    // Strategy 1: Regular Next buttons by text content
    const allButtons = document.querySelectorAll('button, [role="button"], a');
    
    for (const button of allButtons) {
      if (!isClickable(button)) continue;
      
      // Check if it's a regular Next button by text
      if (isRegularNextButton(button)) {
        regularButtons.push(button);
      }
      
      // Check if it's the specific popup button class
      if (isPopupNextButton(button)) {
        popupButtons.push(button);
      }
    }
    
    return { regularButtons, popupButtons };
  }
  
  // Check if it's a regular Next button (by text content)
  function isRegularNextButton(element) {
    if (!element) return false;
    
    const text = (element.textContent || '').toLowerCase().trim();
    const ariaLabel = (element.getAttribute('aria-label') || '').toLowerCase();
    const title = (element.getAttribute('title') || '').toLowerCase();
    
    // Check for "next" as whole word
    const hasNext = /\bnext\b/i.test(text + ' ' + ariaLabel + ' ' + title);
    
    return hasNext;
  }
  
  // Check if it's the specific popup button
  function isPopupNextButton(element) {
    if (!element) return false;
    
    // Exact class match for the popup button
    if (element.classList.contains('chakra-button') && element.classList.contains('css-eytwcu')) {
      return true;
    }
    
    // Also check if it's in a modal/popup context with next-like text
    const inModal = element.closest('[role="dialog"], .modal, .popup, [class*="modal"], [class*="popup"]');
    if (inModal && isRegularNextButton(element)) {
      return true;
    }
    
    return false;
  }
  
  // Check if element is clickable
  function isClickable(element) {
    if (!element) return false;
    
    // Check visibility
    const style = window.getComputedStyle(element);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
      return false;
    }
    
    // Check disabled state
    if (element.disabled || element.getAttribute('aria-disabled') === 'true') {
      return false;
    }
    
    // Check if element has size
    const rect = element.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      return false;
    }
    
    return true;
  }
  
  // Click a button with proper handling
  function clickButton(button, buttonType = 'regular') {
    if (!button) return false;
    
    const now = Date.now();
    if (now - lastClickTime < CLICK_COOLDOWN) {
      return false;
    }
    
    try {
      // Scroll into view for both types
      button.scrollIntoView({ behavior: 'smooth', block: 'center' });
      
      // Use a small delay then click
      setTimeout(() => {
        try {
          // Focus first
          button.focus();
          
          // Try multiple click methods for reliability
          const events = ['mousedown', 'focus', 'mouseup', 'click'];
          events.forEach(eventType => {
            const event = new Event(eventType, {
              bubbles: true,
              cancelable: true
            });
            button.dispatchEvent(event);
          });
          
          // Native click as fallback
          button.click();
          
          lastClickTime = Date.now();
          debugData.lastClick = new Date().toLocaleTimeString();
          debugData.lastButtonType = buttonType;
          console.log(`Clicked ${buttonType} button:`, button);
        } catch (error) {
          console.error('Click failed:', error);
          debugData.errors++;
        }
      }, 400);
      
      return true;
    } catch (error) {
      console.error('Error preparing click:', error);
      debugData.errors++;
      return false;
    }
  }
  
  // Main checking function - handles both button types
  function checkForNextButton() {
    if (!isRunning) return;
    
    debugData.lastCheck = new Date().toLocaleTimeString();
    const { regularButtons, popupButtons } = findAllNextButtons();
    debugData.regularButtonsFound = regularButtons.length;
    debugData.popupButtonsFound = popupButtons.length;
    
    const totalButtons = regularButtons.length + popupButtons.length;
    console.log(`Found ${totalButtons} buttons (regular: ${regularButtons.length}, popup: ${popupButtons.length})`);
    
    // Decision logic for which button to click
    let buttonToClick = null;
    let buttonType = 'none';
    
    if (popupButtons.length > 0) {
      // If there are popup buttons, click the first one
      buttonToClick = popupButtons[0];
      buttonType = 'popup';
    } else if (regularButtons.length > 0) {
      // If no popup buttons, click regular next buttons
      buttonToClick = regularButtons[0];
      buttonType = 'regular';
    }
    
    if (buttonToClick) {
      clickButton(buttonToClick, buttonType);
    }
    
    sendStateUpdate();
  }
  
  // Update visual badge with more info
  function updateBadge() {
    // Remove existing badge
    const existingBadge = document.getElementById('next-clicker-badge');
    if (existingBadge) {
      existingBadge.remove();
    }
    
    if (isRunning) {
      const badge = document.createElement('div');
      badge.id = 'next-clicker-badge';
      
      const regularCount = debugData.regularButtonsFound || 0;
      const popupCount = debugData.popupButtonsFound || 0;
      
      badge.innerHTML = `🔄 Active (R:${regularCount} P:${popupCount})`;
      badge.style.cssText = `
        position: fixed;
        top: 10px;
        right: 10px;
        background: #10b981;
        color: white;
        padding: 8px 12px;
        border-radius: 6px;
        font-family: Arial, sans-serif;
        font-size: 12px;
        font-weight: bold;
        z-index: 10000;
        box-shadow: 0 2px 10px rgba(0,0,0,0.2);
      `;
      document.body.appendChild(badge);
    }
  }
  
  // Send state update to popup
  function sendStateUpdate() {
    try {
      chrome.runtime.sendMessage({
        type: 'stateUpdate',
        isRunning: isRunning,
        debugData: debugData
      });
    } catch (error) {
      // Popup might be closed, ignore
    }
  }
  
  // Initialize when script loads
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
  
  
})();