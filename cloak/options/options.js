// Cloak Options Script

document.addEventListener('DOMContentLoaded', async () => {
  // API Key elements
  const apiKeyInput = document.getElementById('api-key');
  const toggleKeyBtn = document.getElementById('toggle-key');
  const apiStatus = document.getElementById('api-status');

  // Other elements
  const defaultMode = document.getElementById('default-mode');
  const defaultScope = document.getElementById('default-scope');
  const detectNames = document.getElementById('detect-names');
  const detectEmails = document.getElementById('detect-emails');
  const detectPhones = document.getElementById('detect-phones');
  const detectSSN = document.getElementById('detect-ssn');
  const detectCC = document.getElementById('detect-cc');
  const detectIP = document.getElementById('detect-ip');
  const showIndicator = document.getElementById('show-indicator');
  const saveStatus = document.getElementById('save-status');

  // Load saved options
  const options = await chrome.storage.sync.get({
    geminiApiKey: '',
    mode: 'fake',
    scope: 'viewport',
    detectNames: true,
    detectEmails: true,
    detectPhones: true,
    detectSSN: true,
    detectCC: true,
    detectIP: true,
    showIndicator: true
  });

  // Set API key
  apiKeyInput.value = options.geminiApiKey || '';
  updateApiStatus(options.geminiApiKey);

  defaultMode.value = options.mode;
  defaultScope.value = options.scope;
  detectNames.checked = options.detectNames;
  detectEmails.checked = options.detectEmails;
  detectPhones.checked = options.detectPhones;
  detectSSN.checked = options.detectSSN;
  detectCC.checked = options.detectCC;
  detectIP.checked = options.detectIP;
  showIndicator.checked = options.showIndicator;

  // Toggle API key visibility
  toggleKeyBtn.addEventListener('click', () => {
    if (apiKeyInput.type === 'password') {
      apiKeyInput.type = 'text';
      toggleKeyBtn.textContent = 'Hide';
    } else {
      apiKeyInput.type = 'password';
      toggleKeyBtn.textContent = 'Show';
    }
  });

  // Save API key on blur/enter
  apiKeyInput.addEventListener('blur', saveApiKey);
  apiKeyInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') saveApiKey();
  });

  async function saveApiKey() {
    const key = apiKeyInput.value.trim();
    await chrome.storage.sync.set({ geminiApiKey: key });
    updateApiStatus(key);

    if (key) {
      // Test the API key
      testApiKey(key);
    }
  }

  function updateApiStatus(key) {
    const dot = apiStatus.querySelector('.status-dot');
    const text = apiStatus.querySelector('.status-text');

    if (!key) {
      dot.className = 'status-dot';
      text.textContent = 'No API key configured (using basic regex)';
    } else {
      dot.className = 'status-dot checking';
      text.textContent = 'API key saved';
    }
  }

  async function testApiKey(key) {
    const dot = apiStatus.querySelector('.status-dot');
    const text = apiStatus.querySelector('.status-text');

    dot.className = 'status-dot checking';
    text.textContent = 'Testing API key...';

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${key}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: 'Say "ok"' }] }],
            generationConfig: { maxOutputTokens: 10 }
          })
        }
      );

      if (response.ok) {
        dot.className = 'status-dot active';
        text.textContent = 'API key valid - AI detection enabled';
      } else {
        const error = await response.json();
        dot.className = 'status-dot error';
        text.textContent = `Invalid API key: ${error.error?.message || 'Unknown error'}`;
      }
    } catch (e) {
      dot.className = 'status-dot error';
      text.textContent = `Connection error: ${e.message}`;
    }
  }

  // Save on change
  const inputs = [
    defaultMode, defaultScope,
    detectNames, detectEmails, detectPhones, detectSSN, detectCC, detectIP,
    showIndicator
  ];

  inputs.forEach(input => {
    input.addEventListener('change', saveOptions);
  });

  async function saveOptions() {
    await chrome.storage.sync.set({
      mode: defaultMode.value,
      scope: defaultScope.value,
      detectNames: detectNames.checked,
      detectEmails: detectEmails.checked,
      detectPhones: detectPhones.checked,
      detectSSN: detectSSN.checked,
      detectCC: detectCC.checked,
      detectIP: detectIP.checked,
      showIndicator: showIndicator.checked
    });

    // Show saved message
    showSaveStatus('Options saved');
  }

  function showSaveStatus(message) {
    saveStatus.textContent = message;
    setTimeout(() => {
      saveStatus.textContent = '';
    }, 2000);
  }

  // ============================================
  // CUSTOM RULES MANAGEMENT
  // ============================================

  const noApiWarning = document.getElementById('no-api-warning');
  const ruleDomainSelect = document.getElementById('rule-domain');
  const customDomainInput = document.getElementById('custom-domain');
  const newRuleInput = document.getElementById('new-rule-input');
  const addRuleBtn = document.getElementById('add-rule-btn');
  const rulesList = document.getElementById('rules-list');

  // Show/hide API warning based on API key
  function updateApiWarning() {
    if (!options.geminiApiKey) {
      noApiWarning.classList.add('visible');
    } else {
      noApiWarning.classList.remove('visible');
    }
  }
  updateApiWarning();

  // Domain selector logic
  ruleDomainSelect.addEventListener('change', () => {
    if (ruleDomainSelect.value === 'custom') {
      customDomainInput.classList.remove('hidden');
      customDomainInput.focus();
    } else {
      customDomainInput.classList.add('hidden');
    }
  });

  // Get current selected domain pattern
  function getSelectedDomain() {
    if (ruleDomainSelect.value === 'global') return '*';
    if (ruleDomainSelect.value === 'custom') {
      const domain = customDomainInput.value.trim().toLowerCase();
      return domain || null;
    }
    return '*';
  }

  // Generate unique rule ID
  function generateRuleId() {
    return 'rule-' + Date.now() + '-' + Math.random().toString(36).substr(2, 9);
  }

  // Load and render rules
  async function loadRules() {
    const { customSiteRules = {} } = await chrome.storage.sync.get(['customSiteRules']);
    renderRules(customSiteRules);
  }

  function renderRules(customSiteRules) {
    const allRules = [];
    for (const [domain, data] of Object.entries(customSiteRules)) {
      for (const rule of data.rules) {
        allRules.push({ ...rule, domain });
      }
    }

    if (allRules.length === 0) {
      rulesList.innerHTML = '<div class="empty-rules">No custom rules yet</div>';
      return;
    }

    let html = '';
    for (const rule of allRules) {
      html += `
        <div class="rule-item ${rule.enabled ? '' : 'disabled'}" data-rule-id="${rule.id}" data-domain="${rule.domain}">
          <input type="checkbox" class="rule-toggle" ${rule.enabled ? 'checked' : ''}>
          <span class="rule-text">${escapeHtml(rule.description)}</span>
          <span class="rule-domain-badge">${rule.domain === '*' ? 'All sites' : rule.domain}</span>
          <button class="rule-delete" title="Delete rule">&times;</button>
        </div>
      `;
    }
    rulesList.innerHTML = html;

    // Attach event listeners
    rulesList.querySelectorAll('.rule-toggle').forEach(toggle => {
      toggle.addEventListener('change', handleRuleToggle);
    });
    rulesList.querySelectorAll('.rule-delete').forEach(btn => {
      btn.addEventListener('click', handleRuleDelete);
    });
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  // Add new rule
  addRuleBtn.addEventListener('click', addRule);
  newRuleInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') addRule();
  });

  async function addRule() {
    const description = newRuleInput.value.trim();
    if (!description) return;

    const domain = getSelectedDomain();
    if (!domain) {
      alert('Please enter a valid domain pattern');
      return;
    }

    const { customSiteRules = {} } = await chrome.storage.sync.get(['customSiteRules']);

    if (!customSiteRules[domain]) {
      customSiteRules[domain] = { rules: [] };
    }

    customSiteRules[domain].rules.push({
      id: generateRuleId(),
      description: description,
      enabled: true,
      createdAt: Date.now()
    });

    await chrome.storage.sync.set({ customSiteRules });
    newRuleInput.value = '';
    renderRules(customSiteRules);
    showSaveStatus('Rule added');
  }

  // Toggle rule enabled state
  async function handleRuleToggle(e) {
    const ruleItem = e.target.closest('.rule-item');
    const ruleId = ruleItem.dataset.ruleId;
    const domain = ruleItem.dataset.domain;
    const enabled = e.target.checked;

    const { customSiteRules = {} } = await chrome.storage.sync.get(['customSiteRules']);

    if (customSiteRules[domain]) {
      const rule = customSiteRules[domain].rules.find(r => r.id === ruleId);
      if (rule) {
        rule.enabled = enabled;
        await chrome.storage.sync.set({ customSiteRules });
        ruleItem.classList.toggle('disabled', !enabled);
        showSaveStatus('Rule updated');
      }
    }
  }

  // Delete rule
  async function handleRuleDelete(e) {
    const ruleItem = e.target.closest('.rule-item');
    const ruleId = ruleItem.dataset.ruleId;
    const domain = ruleItem.dataset.domain;

    if (!confirm('Delete this rule?')) return;

    const { customSiteRules = {} } = await chrome.storage.sync.get(['customSiteRules']);

    if (customSiteRules[domain]) {
      customSiteRules[domain].rules = customSiteRules[domain].rules.filter(r => r.id !== ruleId);

      // Remove domain entry if no rules left
      if (customSiteRules[domain].rules.length === 0) {
        delete customSiteRules[domain];
      }

      await chrome.storage.sync.set({ customSiteRules });
      renderRules(customSiteRules);
      showSaveStatus('Rule deleted');
    }
  }

  // Update API warning when API key changes
  apiKeyInput.addEventListener('blur', () => {
    options.geminiApiKey = apiKeyInput.value.trim();
    updateApiWarning();
  });

  // Initial load
  loadRules();
});
