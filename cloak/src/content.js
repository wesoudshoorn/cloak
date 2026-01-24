// Cloak Content Script - Orchestrates PII detection and replacement

(function() {
  'use strict';

  let isCloaked = false;
  let highlightEnabled = false;

  // Initialize LLM detector
  if (typeof CloakDetector !== 'undefined' && CloakDetector.init) {
    CloakDetector.init();
  }

  // Listen for messages from popup
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'cloak') {
      // Async cloaking with LLM
      cloakPage(request.mode, request.viewportOnly, request.typesToCloak)
        .then(result => sendResponse(result))
        .catch(error => sendResponse({ success: false, message: error.message }));
      return true; // Keep channel open for async
    } else if (request.action === 'uncloak') {
      uncloakPage();
      sendResponse({ success: true });
    } else if (request.action === 'getStatus') {
      const usageStats = typeof CloakDetector !== 'undefined' ? CloakDetector.getUsageStats() : null;
      sendResponse({ isCloaked: isCloaked, highlightEnabled: highlightEnabled, usageStats: usageStats });
    } else if (request.action === 'getUsageStats') {
      const stats = typeof CloakDetector !== 'undefined' ? CloakDetector.getUsageStats() : null;
      sendResponse({ stats: stats });
    } else if (request.action === 'toggleHighlight') {
      toggleHighlight(request.enabled);
      sendResponse({ success: true });
    } else if (request.action === 'toggleCategory') {
      toggleCategory(request.category, request.enabled);
      sendResponse({ success: true });
    } else if (request.action === 'changeMode') {
      changeMode(request.mode);
      sendResponse({ success: true });
    } else if (request.action === 'preview') {
      // Quick check for PII presence
      checkForPII().then(hasPII => sendResponse({ hasPII }));
      return true; // Keep channel open for async
    }
    return true;
  });

  // Cloak the page (async for LLM)
  async function cloakPage(mode = 'fake', viewportOnly = false, typesToCloak = null) {
    if (isCloaked) {
      return { success: false, message: 'Page already cloaked' };
    }

    try {
      // Progress callback - sends updates to popup
      const onProgress = (progress) => {
        chrome.runtime.sendMessage({
          action: 'cloakProgress',
          ...progress
        }).catch(() => {}); // Ignore if popup closed
      };

      const result = await CloakReplacer.replaceAll(mode, viewportOnly, typesToCloak, onProgress);
      isCloaked = true;

      // Add indicator class to body
      document.body.classList.add('cloak-active');

      return {
        success: true,
        replacedCount: result.replacedCount,
        stats: result.stats,
        log: result.log || []
      };
    } catch (error) {
      console.error('Cloak error:', error);
      return { success: false, message: error.message };
    }
  }

  // Uncloak the page (reload)
  function uncloakPage() {
    if (!isCloaked) return;
    CloakReplacer.undoAll();
    isCloaked = false;
  }

  // Toggle highlight visibility
  function toggleHighlight(enabled) {
    highlightEnabled = enabled;
    if (enabled) {
      document.body.classList.add('cloak-show-highlights');
    } else {
      document.body.classList.remove('cloak-show-highlights');
    }
  }

  // Toggle category visibility (show/hide cloaked items by category)
  function toggleCategory(category, enabled) {
    // Map category names to PII types
    const categoryTypes = {
      names: ['name', 'firstName'],
      companies: ['company'],
      emails: ['email'],
      phones: ['phone'],
      usernames: ['username', 'gitUsername'],
      addresses: ['address', 'place'],
      financial: ['creditCard'],
      ids: ['ssn', 'ipAddress'],
      dates: ['dateOfBirth']
    };

    const types = categoryTypes[category] || [];

    // Find all cloaked elements with matching types
    for (const type of types) {
      const elements = document.querySelectorAll(`[data-cloak-type="${type}"]`);
      elements.forEach(el => {
        const original = el.dataset.cloakOriginal;
        const replacement = el.dataset.cloakReplacement || el.textContent;

        // Store the replacement if not already stored
        if (!el.dataset.cloakReplacement) {
          el.dataset.cloakReplacement = el.textContent;
        }

        if (enabled) {
          // Show cloaked (replacement) text
          el.textContent = replacement;
          el.classList.remove('cloak-hidden');
        } else {
          // Show original text
          el.textContent = original;
          el.classList.add('cloak-hidden');
        }
      });
    }
  }

  // Change cloaking mode on already-cloaked elements
  function changeMode(newMode) {
    const CSS_MODES = ['blur', 'redact', 'pixelate', 'skeleton', 'glitch', 'noise', 'invisible', 'highlight'];
    const allCloaked = document.querySelectorAll('[data-cloak-type]');

    allCloaked.forEach(el => {
      // Remove existing mode classes
      el.classList.remove('cloak-blur', 'cloak-redact', 'cloak-pixelate', 'cloak-skeleton',
                          'cloak-glitch', 'cloak-noise', 'cloak-invisible', 'cloak-highlight', 'cloak-fake');

      if (CSS_MODES.includes(newMode)) {
        // Apply CSS mode
        el.classList.add(`cloak-${newMode}`);
        // Show original text for CSS modes
        if (el.dataset.cloakOriginal) {
          el.textContent = el.dataset.cloakOriginal;
        }
      } else {
        // Apply text replacement mode
        el.classList.add('cloak-fake');
        // Show replacement text
        if (el.dataset.cloakReplacement) {
          el.textContent = el.dataset.cloakReplacement;
        }
      }
    });

    // Update body mode indicator
    document.body.dataset.cloakMode = newMode;
  }

  // Quick PII check (async for LLM)
  async function checkForPII() {
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode: function(node) {
          const parent = node.parentElement;
          if (!parent) return NodeFilter.FILTER_REJECT;
          const tagName = parent.tagName.toLowerCase();
          if (['script', 'style', 'noscript'].includes(tagName)) {
            return NodeFilter.FILTER_REJECT;
          }
          if (!node.textContent.trim()) {
            return NodeFilter.FILTER_REJECT;
          }
          return NodeFilter.FILTER_ACCEPT;
        }
      }
    );

    // Check first 50 text nodes for quick preview
    let count = 0;
    while (walker.nextNode() && count < 50) {
      const hasPII = await CloakDetector.hasPII(walker.currentNode.textContent);
      if (hasPII) {
        return true;
      }
      count++;
    }

    return false;
  }

  // Log initialization
  console.log('Cloak: Content script loaded (LLM-powered)');
})();
