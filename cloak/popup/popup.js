// Cloak Popup - Compact UI with tabs and mode switching

document.addEventListener('DOMContentLoaded', async () => {
  // Loading overlay
  const loadingOverlay = document.getElementById('loading-overlay');

  // Elements
  const cloakBtn = document.getElementById('cloak-btn');
  const uncloakBtn = document.getElementById('uncloak-btn');
  const settingsBtn = document.getElementById('settings-btn');
  const highlightToggle = document.getElementById('highlight-toggle');
  const aiBadge = document.getElementById('ai-badge');
  const statusEl = document.getElementById('status');
  const mainView = document.getElementById('main-view');
  const resultsView = document.getElementById('results-view');
  const progressView = document.getElementById('progress-view');
  const progressBar = document.getElementById('progress-bar');
  const progressTimer = document.getElementById('progress-timer');
  const progressDetail = document.getElementById('progress-detail');
  const totalCount = document.getElementById('total-count');
  const durationText = document.getElementById('duration-text');
  const costText = document.getElementById('cost-text');
  const changesLog = document.getElementById('changes-log');
  const categoryChips = document.getElementById('category-chips');

  // Checkboxes
  const cloakNames = document.getElementById('cloak-names');
  const cloakCompanies = document.getElementById('cloak-companies');
  const cloakEmails = document.getElementById('cloak-emails');
  const cloakPhones = document.getElementById('cloak-phones');
  const cloakUsernames = document.getElementById('cloak-usernames');
  const cloakAddresses = document.getElementById('cloak-addresses');
  const cloakFinancial = document.getElementById('cloak-financial');
  const cloakIds = document.getElementById('cloak-ids');
  const cloakDates = document.getElementById('cloak-dates');

  // Quick rule elements
  const quickRuleInput = document.getElementById('quick-rule-input');
  const addQuickRuleBtn = document.getElementById('add-quick-rule');
  const saveRuleCheckbox = document.getElementById('save-rule-checkbox');
  const sessionRulesList = document.getElementById('session-rules-list');

  // Click-to-select elements
  const selectModeBtn = document.getElementById('select-mode-btn');
  const selectedItemsList = document.getElementById('selected-items-list');

  let scope = 'viewport';
  let currentMode = 'fake';
  let currentLog = [];
  let cloakStartTime = 0;
  let timerInterval = null;
  let sessionRules = []; // Rules added for this session only
  let selectedExamples = []; // Items user clicked to select
  let isSelectMode = false;

  // Listen for messages from content script
  chrome.runtime.onMessage.addListener(async (message) => {
    if (message.action === 'cloakProgress') {
      updateProgress(message);
    }
    if (message.action === 'itemSelected') {
      // Add to selected examples if not already there
      const text = message.text.trim();
      if (text && !selectedExamples.includes(text)) {
        selectedExamples.push(text);
        renderSelectedItems();
        // Persist to session storage
        const selectedKey = `selectedItems_${tab.id}`;
        chrome.storage.session.set({ [selectedKey]: selectedExamples });
      }
    }
    if (message.action === 'selectModeDisabled') {
      // Content script disabled selection mode (via Done or Escape)
      isSelectMode = false;
      selectModeBtn.classList.remove('active');
      selectModeBtn.innerHTML = '<span class="select-icon">&#9758;</span> Click to select items';
    }
    if (message.action === 'itemsCleared') {
      // Content script cleared all items
      selectedExamples = [];
      renderSelectedItems();
      // Also clear from session storage
      const selectedKey = `selectedItems_${tab.id}`;
      chrome.storage.session.remove([selectedKey]);
    }
  });

  function showProgress() {
    mainView.classList.add('hidden');
    resultsView.classList.add('hidden');
    progressView.classList.remove('hidden');
    progressBar.style.width = '0%';
    progressDetail.textContent = 'Analyzing text...';
    cloakStartTime = performance.now();

    // Start timer
    timerInterval = setInterval(() => {
      const elapsed = (performance.now() - cloakStartTime) / 1000;
      progressTimer.textContent = `${elapsed.toFixed(1)}s`;
    }, 100);
  }

  function hideProgress() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
    progressView.classList.add('hidden');
  }

  function updateProgress({ currentBatch, totalBatches, processed, total }) {
    const percent = totalBatches > 0 ? (currentBatch / totalBatches) * 100 : 0;
    progressBar.style.width = `${percent}%`;
    progressDetail.textContent = `Batch ${currentBatch}/${totalBatches} (${processed}/${total} texts)`;
  }

  // Check if AI is enabled
  const { geminiApiKey } = await chrome.storage.sync.get(['geminiApiKey']);
  if (geminiApiKey) {
    aiBadge.classList.add('active');
  }

  // Get current tab
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  if (!tab.url || tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://')) {
    showStatus('Cannot run on browser pages', 'error');
    cloakBtn.disabled = true;
    return;
  }

  const tabKey = `cloakState_${tab.id}`;

  // Check if already cloaked
  try {
    const response = await chrome.tabs.sendMessage(tab.id, { action: 'getStatus' });
    if (response && response.isCloaked) {
      const saved = await chrome.storage.session.get([tabKey]);
      if (saved[tabKey]) {
        currentLog = saved[tabKey].log || [];
        currentMode = saved[tabKey].mode || 'fake';
        showResults(saved[tabKey].duration, saved[tabKey].usageStats || response.usageStats);
      } else {
        showResults(0, response.usageStats);
      }
    }
  } catch (e) {}

  // Sync selected items from content script (in case popup was closed during selection)
  // Also check session storage as fallback (in case page was reloaded after uncloaking)
  const selectedKey = `selectedItems_${tab.id}`;
  try {
    const response = await chrome.tabs.sendMessage(tab.id, { action: 'getSelectedItems' });
    if (response && response.items && response.items.length > 0) {
      selectedExamples = response.items;
      renderSelectedItems();
    } else {
      // Fallback: try to load from session storage (persisted across page reloads)
      const stored = await chrome.storage.session.get([selectedKey]);
      if (stored[selectedKey] && stored[selectedKey].length > 0) {
        selectedExamples = stored[selectedKey];
        renderSelectedItems();
        // Re-sync to content script so visual selection highlights work
        try {
          await chrome.tabs.sendMessage(tab.id, { action: 'setSelectedItems', items: selectedExamples });
        } catch (e) {}
      }
    }
  } catch (e) {
    // Content script not available, try session storage
    const stored = await chrome.storage.session.get([selectedKey]);
    if (stored[selectedKey] && stored[selectedKey].length > 0) {
      selectedExamples = stored[selectedKey];
      renderSelectedItems();
    }
  }

  // Load preferences
  const prefs = await chrome.storage.sync.get([
    'mode', 'scope',
    'cloakNames', 'cloakCompanies', 'cloakEmails', 'cloakPhones',
    'cloakUsernames', 'cloakAddresses', 'cloakFinancial', 'cloakIds', 'cloakDates'
  ]);

  if (prefs.mode) currentMode = prefs.mode;
  if (prefs.scope) scope = prefs.scope;

  // Apply checkbox prefs (only names, emails, phones enabled by default)
  cloakNames.checked = prefs.cloakNames !== false;
  cloakCompanies.checked = prefs.cloakCompanies === true;
  cloakEmails.checked = prefs.cloakEmails !== false;
  cloakPhones.checked = prefs.cloakPhones !== false;
  cloakUsernames.checked = prefs.cloakUsernames === true;
  cloakAddresses.checked = prefs.cloakAddresses === true;
  cloakFinancial.checked = prefs.cloakFinancial === true;
  cloakIds.checked = prefs.cloakIds === true;
  cloakDates.checked = prefs.cloakDates === true;

  // Update UI to match prefs
  updateMethodButtons(mainView);
  updateScopeButtons();

  // Hide loading overlay - initialization complete
  if (loadingOverlay) {
    loadingOverlay.classList.add('hidden');
  }

  // Load and show custom rules count for current site
  async function loadCustomRulesCount() {
    try {
      const { customSiteRules = {} } = await chrome.storage.sync.get(['customSiteRules']);
      const hostname = new URL(tab.url).hostname;

      let count = 0;

      // Count exact domain rules
      if (customSiteRules[hostname]) {
        count += customSiteRules[hostname].rules.filter(r => r.enabled).length;
      }

      // Count wildcard rules
      const parts = hostname.split('.');
      for (let i = 1; i < parts.length; i++) {
        const wildcardDomain = '*.' + parts.slice(i).join('.');
        if (customSiteRules[wildcardDomain]) {
          count += customSiteRules[wildcardDomain].rules.filter(r => r.enabled).length;
        }
      }

      // Count global rules
      if (customSiteRules['*']) {
        count += customSiteRules['*'].rules.filter(r => r.enabled).length;
      }

      const indicator = document.getElementById('custom-rules-indicator');
      const countEl = document.getElementById('custom-rules-count');
      if (count > 0 && indicator && countEl) {
        countEl.textContent = count;
        indicator.classList.remove('hidden');
      }
    } catch (e) {
      console.warn('Could not load custom rules count', e);
    }
  }
  loadCustomRulesCount();

  // Quick rule handling
  async function addQuickRule() {
    const description = quickRuleInput.value.trim();
    if (!description) return;

    const hostname = new URL(tab.url).hostname;
    const shouldSave = saveRuleCheckbox.checked;

    if (shouldSave) {
      // Save to chrome.storage for this site
      const { customSiteRules = {} } = await chrome.storage.sync.get(['customSiteRules']);
      if (!customSiteRules[hostname]) {
        customSiteRules[hostname] = { rules: [] };
      }
      customSiteRules[hostname].rules.push({
        id: 'rule-' + Date.now() + '-' + Math.random().toString(36).substr(2, 9),
        description: description,
        enabled: true,
        createdAt: Date.now()
      });
      await chrome.storage.sync.set({ customSiteRules });
      loadCustomRulesCount(); // Refresh indicator
    }

    // Always add to session rules (for immediate use)
    sessionRules.push({
      id: 'session-' + Date.now(),
      description: description,
      enabled: true,
      saved: shouldSave
    });

    quickRuleInput.value = '';
    renderSessionRules();
  }

  function renderSessionRules() {
    if (sessionRules.length === 0) {
      sessionRulesList.classList.add('hidden');
      return;
    }

    sessionRulesList.classList.remove('hidden');
    sessionRulesList.innerHTML = sessionRules.map((rule, index) => `
      <div class="session-rule-item ${rule.saved ? 'saved' : ''}">
        <span class="session-rule-text">${escapeHtml(rule.description)}</span>
        <span class="session-rule-badge">${rule.saved ? 'saved' : 'session'}</span>
        <button class="session-rule-remove" data-index="${index}" title="Remove">&times;</button>
      </div>
    `).join('');

    // Attach remove handlers
    sessionRulesList.querySelectorAll('.session-rule-remove').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        const index = parseInt(e.target.dataset.index);
        const rule = sessionRules[index];

        // If it was saved, also remove from storage
        if (rule.saved) {
          const hostname = new URL(tab.url).hostname;
          const { customSiteRules = {} } = await chrome.storage.sync.get(['customSiteRules']);
          if (customSiteRules[hostname]) {
            // Find and remove the matching rule by description (since we don't track IDs)
            customSiteRules[hostname].rules = customSiteRules[hostname].rules.filter(
              r => r.description !== rule.description
            );
            if (customSiteRules[hostname].rules.length === 0) {
              delete customSiteRules[hostname];
            }
            await chrome.storage.sync.set({ customSiteRules });
            loadCustomRulesCount();
          }
        }

        sessionRules.splice(index, 1);
        renderSessionRules();
      });
    });
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  addQuickRuleBtn.addEventListener('click', addQuickRule);
  quickRuleInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') addQuickRule();
  });

  // Click-to-select mode
  selectModeBtn.addEventListener('click', async () => {
    isSelectMode = !isSelectMode;
    selectModeBtn.classList.toggle('active', isSelectMode);

    if (isSelectMode) {
      selectModeBtn.innerHTML = '<span class="select-icon">&#10003;</span> Done selecting';
      // Enable selection mode on page
      try {
        await chrome.tabs.sendMessage(tab.id, { action: 'enableSelectMode' });
      } catch (e) {
        console.warn('Could not enable select mode', e);
      }
    } else {
      selectModeBtn.innerHTML = '<span class="select-icon">&#9758;</span> Click to select items';
      // Disable selection mode on page
      try {
        await chrome.tabs.sendMessage(tab.id, { action: 'disableSelectMode' });
      } catch (e) {
        console.warn('Could not disable select mode', e);
      }
    }
  });

  function renderSelectedItems() {
    if (selectedExamples.length === 0) {
      selectedItemsList.classList.add('hidden');
      return;
    }

    selectedItemsList.classList.remove('hidden');
    selectedItemsList.innerHTML = selectedExamples.map((text, index) => `
      <div class="selected-item">
        <span class="selected-item-text" title="${escapeHtml(text)}">${escapeHtml(text.substring(0, 40))}${text.length > 40 ? '...' : ''}</span>
        <button class="selected-item-remove" data-index="${index}" title="Remove">&times;</button>
      </div>
    `).join('');

    // Attach remove handlers
    selectedItemsList.querySelectorAll('.selected-item-remove').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        const index = parseInt(e.target.dataset.index);
        const removedText = selectedExamples[index];
        selectedExamples.splice(index, 1);
        renderSelectedItems();
        // Sync with content script
        try {
          await chrome.tabs.sendMessage(tab.id, {
            action: 'removeSelectedItem',
            text: removedText
          });
        } catch (e) {}
        // Update session storage
        const selectedKey = `selectedItems_${tab.id}`;
        chrome.storage.session.set({ [selectedKey]: selectedExamples });
      });
    });
  }

  // Method button handlers (main view)
  mainView.querySelectorAll('.method-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      currentMode = btn.dataset.mode;
      updateMethodButtons(mainView);
    });
  });

  // Method button handlers (results view)
  document.getElementById('tab-controls').querySelectorAll('.method-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const newMode = btn.dataset.mode;
      if (newMode !== currentMode) {
        currentMode = newMode;
        updateMethodButtons(document.getElementById('tab-controls'));
        // Re-apply with new mode
        await reapplyMode(newMode);
      }
    });
  });

  function updateMethodButtons(container) {
    container.querySelectorAll('.method-btn').forEach(btn => {
      btn.classList.toggle('selected', btn.dataset.mode === currentMode);
    });
  }

  // Scope buttons
  document.querySelectorAll('.scope-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      scope = btn.dataset.scope;
      updateScopeButtons();
    });
  });

  function updateScopeButtons() {
    document.querySelectorAll('.scope-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.scope === scope);
    });
  }

  // Tab handlers
  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById(`tab-${tab.dataset.tab}`).classList.add('active');
    });
  });

  // Get types to cloak
  function getTypesToCloak() {
    return {
      names: cloakNames.checked,
      companies: cloakCompanies.checked,
      emails: cloakEmails.checked,
      phones: cloakPhones.checked,
      usernames: cloakUsernames.checked,
      addresses: cloakAddresses.checked,
      financial: cloakFinancial.checked,
      ids: cloakIds.checked,
      dates: cloakDates.checked
    };
  }

  // Cloak button
  cloakBtn.addEventListener('click', async () => {
    const typesToCloak = getTypesToCloak();

    await chrome.storage.sync.set({
      mode: currentMode, scope,
      cloakNames: typesToCloak.names,
      cloakCompanies: typesToCloak.companies,
      cloakEmails: typesToCloak.emails,
      cloakPhones: typesToCloak.phones,
      cloakUsernames: typesToCloak.usernames,
      cloakAddresses: typesToCloak.addresses,
      cloakFinancial: typesToCloak.financial,
      cloakIds: typesToCloak.ids,
      cloakDates: typesToCloak.dates
    });

    cloakBtn.classList.add('loading');
    cloakBtn.textContent = '...';
    showProgress();

    try {
      // Prepare session rules to pass (these are added immediately, not from storage)
      const sessionCustomRules = sessionRules.filter(r => !r.saved).map(r => ({
        id: r.id,
        description: r.description,
        enabled: true
      }));

      // Turn off select mode if active
      if (isSelectMode) {
        isSelectMode = false;
        selectModeBtn.classList.remove('active');
        selectModeBtn.innerHTML = '<span class="select-icon">&#9758;</span> Click to select items';
        try {
          await chrome.tabs.sendMessage(tab.id, { action: 'disableSelectMode' });
        } catch (e) {}
      }

      const response = await chrome.tabs.sendMessage(tab.id, {
        action: 'cloak',
        mode: currentMode,
        viewportOnly: scope === 'viewport',
        typesToCloak: typesToCloak,
        sessionCustomRules: sessionCustomRules,
        selectedExamples: selectedExamples
      });

      const duration = Math.round(performance.now() - cloakStartTime);

      hideProgress();
      if (response.success) {
        currentLog = response.log || [];
        // Keep selected items in session storage so they persist across uncloaking
        // This allows users to cloak again with the same selections
        const selectedKey = `selectedItems_${tab.id}`;
        await chrome.storage.session.set({ [selectedKey]: selectedExamples });
        // Fetch usage stats after cloaking
        let usageStats = null;
        try {
          const statsResponse = await chrome.tabs.sendMessage(tab.id, { action: 'getUsageStats' });
          usageStats = statsResponse?.stats || null;
        } catch (e) {}
        await chrome.storage.session.set({
          [tabKey]: { log: currentLog, mode: currentMode, duration, usageStats }
        });
        showResults(duration, usageStats);
      } else {
        mainView.classList.remove('hidden');
        console.error('Cloak failed:', response);
        showStatus(response.message || 'Cloak failed - check console for details', 'error');
        resetButton();
      }
    } catch (error) {
      hideProgress();
      mainView.classList.remove('hidden');
      console.error('Cloak error:', error);
      // Show more detailed error message
      let errorMsg = error.message || 'Unknown error';
      if (errorMsg.includes('Receiving end does not exist')) {
        errorMsg = 'Content script not loaded. Reload page.';
      } else if (errorMsg.includes('Cannot access')) {
        errorMsg = 'Cannot access this page type.';
      }
      showStatus(errorMsg, 'error');
      resetButton();
    }
  });

  // Re-apply mode (for switching modes after cloaking)
  async function reapplyMode(mode) {
    try {
      await chrome.tabs.sendMessage(tab.id, {
        action: 'changeMode',
        mode: mode
      });
    } catch (e) {
      console.warn('Could not change mode', e);
    }
  }

  // Category type mapping
  function getCategoryForType(type) {
    const map = {
      name: 'names', firstName: 'names',
      company: 'companies',
      email: 'emails',
      phone: 'phones',
      username: 'usernames', gitUsername: 'usernames',
      address: 'addresses', place: 'addresses',
      ssn: 'ids', creditCard: 'financial',
      ipAddress: 'ids', dateOfBirth: 'dates',
      custom: 'custom', selected: 'selected'
    };
    return map[type] || 'other';
  }

  // Uncloak
  uncloakBtn.addEventListener('click', async () => {
    await chrome.storage.session.remove([tabKey]);
    try {
      await chrome.tabs.sendMessage(tab.id, { action: 'uncloak' });
    } catch (e) {}
    window.close();
  });

  // Settings
  settingsBtn.addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });

  // Highlight toggle
  highlightToggle.addEventListener('change', async () => {
    try {
      await chrome.tabs.sendMessage(tab.id, {
        action: 'toggleHighlight',
        enabled: highlightToggle.checked
      });
    } catch (e) {}
  });

  // Category toggle
  async function handleCategoryToggle(category, enabled) {
    try {
      await chrome.tabs.sendMessage(tab.id, {
        action: 'toggleCategory',
        category: category,
        enabled: enabled
      });
      updateVisibleCount();
    } catch (e) {}
  }

  function updateVisibleCount() {
    const chips = categoryChips.querySelectorAll('.chip');
    let count = 0;
    chips.forEach(chip => {
      if (chip.classList.contains('active')) {
        count += parseInt(chip.dataset.count) || 0;
      }
    });
    totalCount.textContent = count;
  }

  function showStatus(message, type) {
    statusEl.textContent = message;
    statusEl.className = `status ${type}`;
  }

  function resetButton() {
    cloakBtn.classList.remove('loading');
    cloakBtn.textContent = 'Cloak';
  }

  function showResults(duration, usageStats = null) {
    mainView.classList.add('hidden');
    resultsView.classList.remove('hidden');

    // Update counts
    totalCount.textContent = currentLog.length;
    if (duration > 0) {
      durationText.textContent = `${(duration / 1000).toFixed(1)}s`;
    }

    // Display cost if available
    if (usageStats && usageStats.cost) {
      costText.textContent = usageStats.cost.formatted;
      costText.title = `${usageStats.inputTokens} in + ${usageStats.outputTokens} out tokens`;
    } else {
      costText.textContent = '';
    }

    // Update method buttons in results
    updateMethodButtons(document.getElementById('tab-controls'));

    // Build category chips
    const categories = [
      { key: 'names', label: 'Names', types: ['name', 'firstName'] },
      { key: 'companies', label: 'Companies', types: ['company'] },
      { key: 'emails', label: 'Emails', types: ['email'] },
      { key: 'phones', label: 'Phones', types: ['phone'] },
      { key: 'usernames', label: 'Users', types: ['username', 'gitUsername'] },
      { key: 'addresses', label: 'Addr', types: ['address', 'place'] },
      { key: 'financial', label: 'Card', types: ['creditCard'] },
      { key: 'ids', label: 'IDs', types: ['ssn', 'ipAddress'] },
      { key: 'dates', label: 'Dates', types: ['dateOfBirth'] },
      { key: 'custom', label: 'Custom', types: ['custom'] },
      { key: 'selected', label: 'Selected', types: ['selected'] }
    ];

    const counts = {};
    for (const item of currentLog) {
      const cat = getCategoryForType(item.type);
      counts[cat] = (counts[cat] || 0) + 1;
    }

    categoryChips.innerHTML = categories
      .filter(cat => counts[cat.key] > 0)
      .map(cat => `
        <div class="chip active" data-category="${cat.key}" data-count="${counts[cat.key]}">
          ${cat.label}
          <span class="chip-count">${counts[cat.key]}</span>
        </div>
      `).join('');

    // Chip click handlers
    categoryChips.querySelectorAll('.chip').forEach(chip => {
      chip.addEventListener('click', () => {
        chip.classList.toggle('active');
        handleCategoryToggle(chip.dataset.category, chip.classList.contains('active'));
      });
    });

    // Render log
    if (currentLog.length === 0) {
      changesLog.innerHTML = '<div class="log-item" style="color: var(--text-muted)">No PII detected</div>';
    } else {
      changesLog.innerHTML = currentLog.map(item => `
        <div class="log-item">
          <span class="log-type ${item.type}">${formatType(item.type)}</span>
          <span class="log-original" title="${esc(item.original)}">${esc(item.original)}</span>
          <span class="log-arrow">→</span>
          <span class="log-replacement" title="${esc(item.replacement || '')}">${esc(item.replacement || '•••')}</span>
        </div>
      `).join('');
    }

    resetButton();
  }

  function formatType(type) {
    const map = {
      name: 'name', firstName: 'name', company: 'org', email: 'email',
      phone: 'phone', username: 'user', gitUsername: 'user',
      ssn: 'ssn', creditCard: 'card', ipAddress: 'ip', address: 'addr',
      custom: 'rule', selected: 'pick'
    };
    return map[type] || type;
  }

  function esc(str) {
    if (!str) return '';
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
});
