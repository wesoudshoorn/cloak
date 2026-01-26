// Cloak Background Service Worker
// Handles programmatic script injection on demand

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'injectAndCloak') {
    injectAndCloak(request.tabId, request.mode, request.viewportOnly, request.typesToCloak)
      .then(result => sendResponse(result))
      .catch(error => sendResponse({ success: false, message: error.message }));
    return true; // Keep channel open for async
  }

  if (request.action === 'checkInjected') {
    checkIfInjected(request.tabId)
      .then(injected => sendResponse({ injected }))
      .catch(() => sendResponse({ injected: false }));
    return true;
  }
});

// Inject scripts and then trigger cloaking
async function injectAndCloak(tabId, mode, viewportOnly, typesToCloak) {
  try {
    // Check if already injected
    const injected = await checkIfInjected(tabId);

    if (!injected) {
      // Inject CSS first
      await chrome.scripting.insertCSS({
        target: { tabId },
        files: ['styles/cloak.css']
      });

      // Inject scripts in order
      await chrome.scripting.executeScript({
        target: { tabId },
        files: ['src/faker.js', 'src/llm-detector.js', 'src/replacer.js', 'src/content.js']
      });

      // Small delay to ensure scripts are ready
      await new Promise(resolve => setTimeout(resolve, 50));
    }

    // Now send the cloak message
    const response = await chrome.tabs.sendMessage(tabId, {
      action: 'cloak',
      mode,
      viewportOnly,
      typesToCloak
    });

    return response;
  } catch (error) {
    console.error('Cloak injection error:', error);
    return { success: false, message: error.message };
  }
}

// Check if content script is already injected
async function checkIfInjected(tabId) {
  try {
    const response = await chrome.tabs.sendMessage(tabId, { action: 'ping' });
    return response?.pong === true;
  } catch {
    return false;
  }
}
