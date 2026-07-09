// popup.js - Enhanced with Test Scan functionality
const startBtn = document.getElementById('startBtn');
const stopBtn = document.getElementById('stopBtn');
const testBtn = document.getElementById('testBtn');
const refreshBtn = document.getElementById('refreshBtn');
const stateSpan = document.getElementById('state');
const statusIndicator = document.getElementById('statusIndicator');
const debugInfo = document.getElementById('debugInfo');
const debugContent = document.getElementById('debugContent');

let currentTab = null;
let isInitialized = false;
let isTesting = false;
let testOverlay = null;

// Get current active tab with error handling
async function getCurrentTab() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    return tab;
  } catch (error) {
    console.error('Error getting current tab:', error);
    return null;
  }
}

// Enhanced message sending with content script injection fallback
async function sendMessageToContentScript(message) {
  try {
    const tab = await getCurrentTab();
    if (!tab) {
      return { error: 'No active tab found', isRunning: false };
    }

    currentTab = tab;

    // Try to send message to content script
    let response;
    try {
      response = await chrome.tabs.sendMessage(tab.id, message);
    } catch (error) {
      console.log('Content script not ready, attempting to inject...', error);
      
      // If content script isn't ready, try to execute it
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ['content.js']
        });
        
        // Wait a bit for content script to initialize
        await new Promise(resolve => setTimeout(resolve, 800));
        
        // Retry sending message
        response = await chrome.tabs.sendMessage(tab.id, message);
      } catch (injectError) {
        console.error('Failed to inject content script:', injectError);
        return { 
          error: 'Content script failed to load. Refresh the page and try again.', 
          isRunning: false,
          debugData: { 
            lastCheck: 'Script injection failed',
            regularButtonsFound: 0,
            popupButtonsFound: 0
          }
        };
      }
    }

    return response;
  } catch (error) {
    console.error('Communication failed:', error);
    return { 
      error: 'Communication error: ' + error.message, 
      isRunning: false,
      debugData: { 
        lastCheck: 'Communication error',
        regularButtonsFound: 0,
        popupButtonsFound: 0
      }
    };
  }
}

// Update UI based on state
function updateUI(isRunning, debugData = null, error = null) {
  if (error) {
    stateSpan.textContent = `Error: ${error}`;
    stateSpan.style.color = '#dc2626';
    statusIndicator.className = 'status-indicator status-stopped';
    
    // Update buttons based on testing state
    if (isTesting) {
      startBtn.disabled = true;
      stopBtn.disabled = true;
      testBtn.disabled = true;
    } else {
      startBtn.disabled = isRunning;
      stopBtn.disabled = !isRunning;
      testBtn.disabled = isRunning; // Disable test when running
    }
    
    debugInfo.style.display = 'block';
    debugContent.innerHTML = `
      <div style="color: #dc2626; margin-bottom: 8px;">
        <strong>Error:</strong> ${error}
      </div>
      <div style="font-size: 10px; color: #6b7280;">
        <strong>Solution:</strong> Refresh the page and try again, or check the console for details.
      </div>
    `;
    return;
  }

  // Reset error state
  stateSpan.style.color = '';
  
  // Update status text and indicator based on testing state
  if (isTesting) {
    stateSpan.textContent = 'Testing...';
    statusIndicator.className = 'status-indicator status-testing';
  } else {
    stateSpan.textContent = isRunning ? 'Running' : 'Stopped';
    statusIndicator.className = 'status-indicator ' + 
      (isRunning ? 'status-running' : 'status-stopped');
  }
  
  // Update buttons
  if (isTesting) {
    // During test, disable all action buttons except refresh
    startBtn.disabled = true;
    stopBtn.disabled = true;
    testBtn.disabled = true;
  } else {
    // Normal state
    startBtn.disabled = isRunning;
    stopBtn.disabled = !isRunning;
    testBtn.disabled = isRunning; // Test button only enabled when stopped
  }

  // Show debug info if available
  if (debugData) {
    debugInfo.style.display = 'block';
    const regularCount = debugData.regularButtonsFound || 0;
    const popupCount = debugData.popupButtonsFound || 0;
    
    debugContent.innerHTML = `
      <div style="margin-bottom: 6px;">
        <strong>Last Check:</strong> ${debugData.lastCheck || 'Never'}
        ${isTesting ? '<span style="color: #f59e0b; margin-left: 8px;">🔍 TESTING</span>' : ''}
      </div>
      <div class="button-counts">
        <span class="regular-count">
          <strong>Regular Buttons:</strong> ${regularCount}
        </span>
        <span class="popup-count">
          <strong>Popup Buttons:</strong> ${popupCount}
        </span>
      </div>
      <div style="margin: 4px 0;">
        <strong>Last Click:</strong> ${debugData.lastClick || 'Never'}
      </div>
      <div style="font-size: 10px; color: #6b7280; margin-top: 4px;">
        <strong>Last Type:</strong> ${debugData.lastButtonType || 'none'} |
        <strong>Errors:</strong> ${debugData.errors || 0}
      </div>
    `;
  } else {
    debugInfo.style.display = 'none';
  }
}

// Create test animation overlay
function createTestOverlay() {
  if (testOverlay) return testOverlay;
  
  testOverlay = document.createElement('div');
  testOverlay.id = 'testOverlay';
  testOverlay.innerHTML = '<div class="scanning-line"></div>';
  testOverlay.style.opacity = '0';
  
  document.body.appendChild(testOverlay);
  return testOverlay;
}

// Show test animation
function showTestAnimation() {
  const overlay = createTestOverlay();
  overlay.style.opacity = '1';
  
  // Add pulse animation to test button
  testBtn.classList.add('test-pulse');
}

// Hide test animation
function hideTestAnimation() {
  if (testOverlay) {
    testOverlay.style.opacity = '0';
    setTimeout(() => {
      if (testOverlay && testOverlay.parentNode) {
        testOverlay.parentNode.removeChild(testOverlay);
        testOverlay = null;
      }
    }, 300);
  }
  
  // Remove pulse animation
  testBtn.classList.remove('test-pulse');
}

// Perform test scan
async function performTestScan() {
  if (isTesting) return;
  
  isTesting = true;
  updateUI(false, { lastCheck: 'Testing...', regularButtonsFound: 0, popupButtonsFound: 0 });
  
  // Show test animation
  showTestAnimation();
  
  try {
    // Send test message to content script
    const response = await sendMessageToContentScript({ action: 'testScan' });
    
    // Simulate scanning delay for better UX
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    if (response && response.error) {
      updateUI(false, null, response.error);
    } else {
      // Show test results
      updateUI(false, response?.debugData || {
        lastCheck: 'Test Complete',
        regularButtonsFound: response?.regularButtonsFound || 0,
        popupButtonsFound: response?.popupButtonsFound || 0,
        lastClick: 'No clicks during test'
      });
    }
  } catch (error) {
    console.error('Test scan failed:', error);
    updateUI(false, null, 'Test failed: ' + error.message);
  } finally {
    // End test state
    isTesting = false;
    hideTestAnimation();
    
    // Refresh actual state
    await refreshState();
  }
}

// Start automation
async function startAutomation() {
  if (startBtn.disabled || isTesting) return;
  
  // Update UI immediately for responsiveness
  startBtn.disabled = true;
  startBtn.textContent = 'Starting...';
  stateSpan.textContent = 'Starting...';
  
  const response = await sendMessageToContentScript({ action: 'start' });
  
  if (response && response.error) {
    updateUI(false, null, response.error);
  } else {
    updateUI(true, response?.debugData);
  }
  
  startBtn.textContent = 'Start Automation';
}

// Stop automation
async function stopAutomation() {
  if (stopBtn.disabled || isTesting) return;
  
  // Update UI immediately for responsiveness
  stopBtn.disabled = true;
  stopBtn.textContent = 'Stopping...';
  stateSpan.textContent = 'Stopping...';
  
  const response = await sendMessageToContentScript({ action: 'stop' });
  
  if (response && response.error) {
    updateUI(false, null, response.error);
  } else {
    updateUI(false, response?.debugData);
  }
  
  stopBtn.textContent = 'Stop Automation';
}

// Event listeners
startBtn.addEventListener('click', startAutomation);
stopBtn.addEventListener('click', stopAutomation);
testBtn.addEventListener('click', performTestScan);

// Refresh state from content script
async function refreshState() {
  try {
    const response = await sendMessageToContentScript({ action: 'getState' });
    
    if (response && typeof response.isRunning !== 'undefined') {
      updateUI(response.isRunning, response.debugData);
    } else if (response && response.error) {
      updateUI(false, null, response.error);
    } else {
      // No response but no error - might be initializing
      if (!isInitialized) {
        updateUI(false, null, 'Cannot connect to page. Make sure you are on a course page and refresh if needed.');
      }
    }
    
    isInitialized = true;
  } catch (error) {
    console.error('State refresh failed:', error);
    if (!isInitialized) {
      updateUI(false, null, 'Failed to initialize: ' + error.message);
    }
  }
}

// Refresh button handler
refreshBtn.addEventListener('click', async () => {
  if (isTesting) return;
  
  refreshBtn.disabled = true;
  refreshBtn.textContent = 'Refreshing...';
  await refreshState();
  refreshBtn.textContent = 'Refresh Status';
  refreshBtn.disabled = false;
});

// Set up periodic state refresh
function setupPeriodicRefresh() {
  // Refresh every 2 seconds when popup is open
  const refreshInterval = setInterval(() => {
    if (!isTesting) {
      refreshState();
    }
  }, 2000);
  
  // Clear interval when popup closes
  window.addEventListener('unload', () => {
    clearInterval(refreshInterval);
  });
  
  return refreshInterval;
}

// Listen for messages from content script (state updates)
chrome.runtime.onMessage.addListener((message, sender) => {
  if (message.type === 'stateUpdate') {
    // Only update if message is from our current tab and we're not testing
    if (!isTesting && (!currentTab || sender.tab?.id === currentTab.id)) {
      updateUI(message.isRunning, message.debugData);
    }
  }
});

// Initialize popup when it opens
async function initializePopup() {
  try {
    // Show loading state
    stateSpan.textContent = 'Loading...';
    startBtn.disabled = true;
    stopBtn.disabled = true;
    testBtn.disabled = true;
    refreshBtn.disabled = true;
    
    // Set up periodic refresh
    setupPeriodicRefresh();
    
    // Initial state refresh
    await refreshState();
    
    // Enable refresh button
    refreshBtn.disabled = false;
    
    console.log('Popup initialized successfully');
  } catch (error) {
    console.error('Popup initialization failed:', error);
    updateUI(false, null, 'Initialization failed: ' + error.message);
    refreshBtn.disabled = false;
  }
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', initializePopup);

// Keyboard shortcuts for better UX
document.addEventListener('keydown', (event) => {
  if (isTesting) return; // Ignore keys during test
  
  // Enter key to start/stop based on current state
  if (event.key === 'Enter') {
    if (!startBtn.disabled) {
      startAutomation();
    } else if (!stopBtn.disabled) {
      stopAutomation();
    }
  }
  
  // Escape key to stop if running
  if (event.key === 'Escape' && !stopBtn.disabled) {
    stopAutomation();
  }
  
  // T key for test when available
  if (event.key === 't' && !testBtn.disabled) {
    performTestScan();
  }
});

// Handle visibility changes
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !isTesting) {
    // Popup became visible again, refresh state
    refreshState();
  }
});

// Clean up test overlay when popup closes
window.addEventListener('beforeunload', () => {
  hideTestAnimation();
});