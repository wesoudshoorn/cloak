// Cloak Content Script - Orchestrates PII detection and replacement

(function() {
  'use strict';

  let isCloaked = false;
  let highlightEnabled = false;
  let customRulesForSite = [];
  let isSelectMode = false;
  let selectedItems = []; // Store selected items in content script
  let floatingPanel = null;

  // Load custom rules for current domain
  async function loadCustomRulesForSite() {
    try {
      const { customSiteRules = {} } = await chrome.storage.sync.get(['customSiteRules']);
      const hostname = window.location.hostname;

      const rules = [];

      // 1. Exact domain match
      if (customSiteRules[hostname]) {
        rules.push(...customSiteRules[hostname].rules.filter(r => r.enabled));
      }

      // 2. Wildcard subdomain matches (e.g., *.github.com matches sub.github.com)
      const parts = hostname.split('.');
      for (let i = 1; i < parts.length; i++) {
        const wildcardDomain = '*.' + parts.slice(i).join('.');
        if (customSiteRules[wildcardDomain]) {
          rules.push(...customSiteRules[wildcardDomain].rules.filter(r => r.enabled));
        }
      }

      // 3. Global rules
      if (customSiteRules['*']) {
        rules.push(...customSiteRules['*'].rules.filter(r => r.enabled));
      }

      customRulesForSite = rules;
      console.log(`Cloak: Loaded ${rules.length} custom rules for ${hostname}`);
      return rules;
    } catch (e) {
      console.warn('Cloak: Could not load custom rules', e);
      return [];
    }
  }

  // Initialize LLM detector
  if (typeof CloakDetector !== 'undefined' && CloakDetector.init) {
    CloakDetector.init();
  }

  // Listen for messages from popup
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    // Ping to check if script is injected
    if (request.action === 'ping') {
      sendResponse({ pong: true });
      return;
    }

    if (request.action === 'cloak') {
      // Async cloaking with LLM
      cloakPage(request.mode, request.viewportOnly, request.typesToCloak, request.sessionCustomRules, request.selectedExamples)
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
    } else if (request.action === 'enableSelectMode') {
      enableSelectMode();
      sendResponse({ success: true });
    } else if (request.action === 'disableSelectMode') {
      disableSelectMode();
      sendResponse({ success: true });
    } else if (request.action === 'getSelectedItems') {
      sendResponse({ items: selectedItems });
    } else if (request.action === 'clearSelectedItems') {
      selectedItems = [];
      document.querySelectorAll('.cloak-selected').forEach(el => el.classList.remove('cloak-selected'));
      updateFloatingPanel();
      sendResponse({ success: true });
    } else if (request.action === 'removeSelectedItem') {
      const text = request.text;
      const index = selectedItems.indexOf(text);
      if (index > -1) {
        selectedItems.splice(index, 1);
        // Remove visual highlight from matching elements
        document.querySelectorAll('.cloak-selected').forEach(el => {
          if (el.textContent?.trim() === text) {
            el.classList.remove('cloak-selected');
          }
        });
        updateFloatingPanel();
      }
      sendResponse({ success: true });
    } else if (request.action === 'setSelectedItems') {
      // Restore selected items from popup (e.g., after page reload)
      selectedItems = request.items || [];
      console.log(`Cloak: Restored ${selectedItems.length} selected items from storage`);
      sendResponse({ success: true });
    }
    return true;
  });

  // Cloak the page (async for LLM)
  async function cloakPage(mode = 'fake', viewportOnly = false, typesToCloak = null, sessionCustomRules = [], selectedExamples = []) {
    if (isCloaked) {
      return { success: false, message: 'Page already cloaked' };
    }

    try {
      // Load custom rules for this site (from storage)
      await loadCustomRulesForSite();

      // Merge with session-only rules (passed from popup, not in storage)
      const allCustomRules = [...customRulesForSite];
      if (sessionCustomRules && sessionCustomRules.length > 0) {
        allCustomRules.push(...sessionCustomRules);
        console.log(`Cloak: Added ${sessionCustomRules.length} session-only custom rules`);
      }

      // Log selected examples
      if (selectedExamples && selectedExamples.length > 0) {
        console.log(`Cloak: User selected ${selectedExamples.length} examples to hide`);
      }

      // Progress callback - sends updates to popup
      const onProgress = (progress) => {
        chrome.runtime.sendMessage({
          action: 'cloakProgress',
          ...progress
        }).catch(() => {}); // Ignore if popup closed
      };

      // Pass hostname to exclude site name from detection
      const siteHostname = window.location.hostname;
      const result = await CloakReplacer.replaceAll(mode, viewportOnly, typesToCloak, onProgress, allCustomRules, siteHostname, selectedExamples);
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
      dates: ['dateOfBirth'],
      custom: ['custom'],
      selected: ['selected']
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

  // Selection mode - click to select items for cloaking
  function enableSelectMode() {
    if (isSelectMode) return;
    isSelectMode = true;
    document.body.classList.add('cloak-select-mode');
    document.addEventListener('click', handleSelectClick, true);
    document.addEventListener('dblclick', handleSelectDoubleClick, true);
    document.addEventListener('mouseover', handleSelectHover, true);
    document.addEventListener('mouseout', handleSelectHoverOut, true);
    document.addEventListener('keydown', handleSelectKeydown);
    createFloatingPanel();
    console.log('Cloak: Selection mode enabled');
  }

  function disableSelectMode() {
    if (!isSelectMode) return;
    isSelectMode = false;
    document.body.classList.remove('cloak-select-mode');
    document.removeEventListener('click', handleSelectClick, true);
    document.removeEventListener('dblclick', handleSelectDoubleClick, true);
    document.removeEventListener('mouseover', handleSelectHover, true);
    document.removeEventListener('mouseout', handleSelectHoverOut, true);
    document.removeEventListener('keydown', handleSelectKeydown);
    // Remove any hover highlights
    document.querySelectorAll('.cloak-select-hover').forEach(el => {
      el.classList.remove('cloak-select-hover');
    });
    removeFloatingPanel();
    console.log('Cloak: Selection mode disabled');
  }

  function handleSelectKeydown(e) {
    if (e.key === 'Escape') {
      disableSelectMode();
      // Notify popup if open
      chrome.runtime.sendMessage({ action: 'selectModeDisabled' }).catch(() => {});
    }
  }

  function handleSelectClick(e) {
    if (!isSelectMode) return;
    // Ignore clicks on the floating panel
    if (e.target.closest('#cloak-select-panel')) return;

    e.preventDefault();
    e.stopPropagation();

    const target = e.target;
    addSelectedElement(target);
  }

  function handleSelectDoubleClick(e) {
    if (!isSelectMode) return;
    // Ignore clicks on the floating panel
    if (e.target.closest('#cloak-select-panel')) return;

    e.preventDefault();
    e.stopPropagation();

    const target = e.target;
    const similarElements = findSimilarElements(target);

    console.log(`Cloak: Double-click found ${similarElements.length} similar elements`);

    similarElements.forEach(el => {
      addSelectedElement(el);
    });
  }

  function addSelectedElement(element) {
    const text = element.textContent?.trim();
    if (!text || text.length === 0 || text.length >= 500) return;

    // Check if this element has direct text content
    const directText = getDirectTextContent(element);
    if (directText.length === 0) return;

    // Mark as selected
    element.classList.add('cloak-selected');

    // Add to selected items if not already there
    if (!selectedItems.includes(text)) {
      selectedItems.push(text);
      updateFloatingPanel();

      // Send to popup if it's open
      chrome.runtime.sendMessage({
        action: 'itemSelected',
        text: text
      }).catch(() => {});

      console.log('Cloak: Selected text:', text.substring(0, 50));
    }
  }

  function findSimilarElements(target) {
    const results = [];
    const tagName = target.tagName.toLowerCase();
    const classList = Array.from(target.classList).filter(c => !c.startsWith('cloak-'));

    // Get position within parent (nth-child position)
    const parent = target.parentElement;
    let childIndex = -1;
    if (parent) {
      const siblings = Array.from(parent.children);
      childIndex = siblings.indexOf(target);
    }

    // Build a selector
    let selector = tagName;
    if (classList.length > 0) {
      selector += '.' + classList.join('.');
    }

    // Try to find elements with the same selector
    try {
      const candidates = document.querySelectorAll(selector);

      // If we found a reasonable number, use them
      if (candidates.length > 0 && candidates.length < 200) {
        candidates.forEach(el => {
          // Check if element has similar text content length (within 3x)
          const targetLen = target.textContent?.trim().length || 0;
          const elLen = el.textContent?.trim().length || 0;
          if (elLen > 0 && elLen < 500 && elLen <= targetLen * 3 && elLen >= targetLen / 3) {
            results.push(el);
          }
        });
      }
    } catch (e) {
      console.warn('Cloak: Could not find similar elements', e);
    }

    // If we didn't find enough with classes, try finding elements in the same table column
    if (results.length <= 1 && tagName === 'td' && parent?.tagName?.toLowerCase() === 'tr') {
      const table = target.closest('table');
      if (table) {
        const rows = table.querySelectorAll('tr');
        rows.forEach(row => {
          const cells = row.querySelectorAll('td');
          if (cells[childIndex]) {
            results.push(cells[childIndex]);
          }
        });
      }
    }

    // If still nothing useful, try matching by parent structure for lists
    if (results.length <= 1) {
      const parentTag = parent?.tagName?.toLowerCase();
      if (parentTag === 'li' || parentTag === 'dd' || parentTag === 'dt') {
        const list = parent.parentElement;
        if (list) {
          const items = list.querySelectorAll(`:scope > ${parentTag} > ${tagName}`);
          items.forEach(el => results.push(el));
        }
      }
    }

    return results.length > 1 ? results : [target];
  }

  function handleSelectHover(e) {
    if (!isSelectMode) return;
    // Ignore hovers on the floating panel
    if (e.target.closest('#cloak-select-panel')) return;

    const target = e.target;
    // Don't highlight if no text content or is a container
    const text = target.textContent?.trim();
    if (text && text.length > 0 && text.length < 500) {
      // Check if this element has mostly direct text (not just child text)
      const directText = getDirectTextContent(target);
      if (directText.length > 0) {
        target.classList.add('cloak-select-hover');
      }
    }
  }

  function handleSelectHoverOut(e) {
    if (!isSelectMode) return;
    e.target.classList.remove('cloak-select-hover');
  }

  function getDirectTextContent(element) {
    let text = '';
    for (const node of element.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        text += node.textContent;
      }
    }
    return text.trim();
  }

  // Floating panel for selection mode
  function createFloatingPanel() {
    if (floatingPanel) return;

    floatingPanel = document.createElement('div');
    floatingPanel.id = 'cloak-select-panel';
    floatingPanel.innerHTML = `
      <div class="cloak-panel-header">
        <span class="cloak-panel-title">Select items</span>
        <span class="cloak-panel-count">0</span>
      </div>
      <div class="cloak-panel-hint">
        Click to select · Double-click for similar · Esc to exit
      </div>
      <div class="cloak-panel-actions">
        <button class="cloak-panel-btn cloak-panel-clear">Clear</button>
        <button class="cloak-panel-btn cloak-panel-done">Done</button>
      </div>
    `;

    // Add styles inline to avoid CSS conflicts
    floatingPanel.style.cssText = `
      position: fixed;
      bottom: 20px;
      right: 20px;
      background: #ffffff;
      color: #000000;
      padding: 16px 20px;
      border-radius: 12px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      font-size: 13px;
      z-index: 2147483647;
      box-shadow: 0 4px 24px rgba(0, 0, 0, 0.12);
      border: 1px solid #e5e5e5;
      min-width: 220px;
      user-select: none;
    `;

    // Style the header
    const header = floatingPanel.querySelector('.cloak-panel-header');
    header.style.cssText = 'display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;';

    const title = floatingPanel.querySelector('.cloak-panel-title');
    title.style.cssText = 'font-weight: 600; font-size: 15px; color: #000;';

    const count = floatingPanel.querySelector('.cloak-panel-count');
    count.style.cssText = 'background: #f5f5f5; color: #666; padding: 2px 10px; border-radius: 12px; font-size: 12px; font-weight: 500;';

    // Style the hint
    const hint = floatingPanel.querySelector('.cloak-panel-hint');
    hint.style.cssText = 'color: #888; font-size: 11px; margin-bottom: 14px; line-height: 1.4;';

    // Style the actions
    const actions = floatingPanel.querySelector('.cloak-panel-actions');
    actions.style.cssText = 'display: flex; gap: 8px;';

    const btns = floatingPanel.querySelectorAll('.cloak-panel-btn');
    btns.forEach(btn => {
      btn.style.cssText = `
        flex: 1;
        padding: 8px 16px;
        border: none;
        border-radius: 20px;
        font-size: 13px;
        font-weight: 500;
        cursor: pointer;
        transition: all 0.15s ease;
      `;
    });

    const clearBtn = floatingPanel.querySelector('.cloak-panel-clear');
    clearBtn.style.background = '#f5f5f5';
    clearBtn.style.color = '#333';

    const doneBtn = floatingPanel.querySelector('.cloak-panel-done');
    doneBtn.style.background = '#000';
    doneBtn.style.color = '#fff';

    // Add event listeners
    clearBtn.addEventListener('click', () => {
      selectedItems = [];
      document.querySelectorAll('.cloak-selected').forEach(el => el.classList.remove('cloak-selected'));
      updateFloatingPanel();
      chrome.runtime.sendMessage({ action: 'itemsCleared' }).catch(() => {});
    });

    doneBtn.addEventListener('click', () => {
      disableSelectMode();
      chrome.runtime.sendMessage({ action: 'selectModeDisabled' }).catch(() => {});
      // Open popup to complete cloaking
      // The popup will get the selected items via getSelectedItems
    });

    document.body.appendChild(floatingPanel);
    updateFloatingPanel();
  }

  function removeFloatingPanel() {
    if (floatingPanel) {
      floatingPanel.remove();
      floatingPanel = null;
    }
  }

  function updateFloatingPanel() {
    if (!floatingPanel) return;
    const count = floatingPanel.querySelector('.cloak-panel-count');
    if (count) {
      count.textContent = `${selectedItems.length} selected`;
    }
  }

  // Log initialization
  console.log('Cloak: Content script loaded (LLM-powered)');
})();
