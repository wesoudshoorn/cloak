// Cloak Popup - Compact UI with tabs and mode switching

document.addEventListener('DOMContentLoaded', async () => {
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

  let scope = 'viewport';
  let currentMode = 'fake';
  let currentLog = [];
  let cloakStartTime = 0;
  let timerInterval = null;

  // Listen for progress updates from content script
  chrome.runtime.onMessage.addListener((message) => {
    if (message.action === 'cloakProgress') {
      updateProgress(message);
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

  // Load preferences
  const prefs = await chrome.storage.sync.get([
    'mode', 'scope',
    'cloakNames', 'cloakCompanies', 'cloakEmails', 'cloakPhones',
    'cloakUsernames', 'cloakAddresses', 'cloakFinancial', 'cloakIds', 'cloakDates'
  ]);

  if (prefs.mode) currentMode = prefs.mode;
  if (prefs.scope) scope = prefs.scope;

  // Apply checkbox prefs
  cloakNames.checked = prefs.cloakNames !== false;
  cloakCompanies.checked = prefs.cloakCompanies !== false;
  cloakEmails.checked = prefs.cloakEmails !== false;
  cloakPhones.checked = prefs.cloakPhones !== false;
  cloakUsernames.checked = prefs.cloakUsernames !== false;
  cloakAddresses.checked = prefs.cloakAddresses !== false;
  cloakFinancial.checked = prefs.cloakFinancial !== false;
  cloakIds.checked = prefs.cloakIds !== false;
  cloakDates.checked = prefs.cloakDates !== false;

  // Update UI to match prefs
  updateMethodButtons(mainView);
  updateScopeButtons();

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
      const response = await chrome.tabs.sendMessage(tab.id, {
        action: 'cloak',
        mode: currentMode,
        viewportOnly: scope === 'viewport',
        typesToCloak: typesToCloak
      });

      const duration = Math.round(performance.now() - cloakStartTime);

      hideProgress();
      if (response.success) {
        currentLog = response.log || [];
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
        showStatus(response.message || 'Failed', 'error');
        resetButton();
      }
    } catch (error) {
      hideProgress();
      mainView.classList.remove('hidden');
      showStatus('Reload page and try again', 'error');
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
      ipAddress: 'ids', dateOfBirth: 'dates'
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
      { key: 'dates', label: 'Dates', types: ['dateOfBirth'] }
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
      ssn: 'ssn', creditCard: 'card', ipAddress: 'ip', address: 'addr'
    };
    return map[type] || type;
  }

  function esc(str) {
    if (!str) return '';
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
});
