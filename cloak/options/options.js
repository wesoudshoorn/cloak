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
    saveStatus.textContent = 'Options saved';
    setTimeout(() => {
      saveStatus.textContent = '';
    }, 2000);
  }
});
