# Cloak Chrome Extension

A Chrome extension for obfuscating PII (Personally Identifiable Information) on web pages using AI-powered detection.

## Architecture Overview

```
cloak/
├── manifest.json          # Chrome extension manifest (v3)
├── background.js          # Service worker - handles on-demand script injection
├── popup/                 # Extension popup UI
│   ├── popup.html         # Main popup interface
│   ├── popup.js           # Popup logic, sends messages to background worker
│   └── popup.css          # Popup styles
├── options/               # Settings page
│   ├── options.html       # Settings interface
│   ├── options.js         # Settings logic, API key management, custom rules CRUD
│   └── options.css        # Settings styles
├── src/                   # Core detection and replacement logic (injected on-demand)
│   ├── content.js         # Main orchestrator, loads custom rules, handles messages
│   ├── llm-detector.js    # Gemini API integration for AI detection
│   ├── detector.js        # Local regex-based fallback detection
│   ├── replacer.js        # DOM manipulation, applies obfuscation modes
│   └── faker.js           # Generates realistic fake data replacements
├── styles/
│   └── cloak.css          # CSS for obfuscation effects (blur, redact, etc.)
└── lib/
    └── compromise.js      # NLP library for name detection
```

## Performance Note

Content scripts are **NOT** injected on every page load. Instead:
- Scripts are injected **on-demand** when user clicks "Cloak"
- The `background.js` service worker handles programmatic injection via `chrome.scripting`
- This makes extension reloads fast and reduces memory usage

## Key Components

### Detection Pipeline

1. **content.js** - Entry point, receives "cloak" message from popup
2. **loadCustomRulesForSite()** - Loads per-site custom rules from storage
3. **CloakReplacer.replaceAll()** - Walks DOM, collects text nodes
4. **CloakDetector.detectPIIBatch()** - Sends text to Gemini API with custom rules
5. **applyCSSMode() / replaceTextInNode()** - Applies obfuscation to DOM

### Storage Structure

```javascript
// chrome.storage.sync
{
  geminiApiKey: "...",           // Gemini API key
  mode: "fake",                   // Default obfuscation mode
  scope: "viewport",              // Default scope
  cloakNames: true,               // Default: ON
  cloakEmails: true,              // Default: ON
  cloakPhones: true,              // Default: ON
  cloakCompanies: false,          // Default: OFF (opt-in)
  cloakUsernames: false,          // Default: OFF (opt-in)
  cloakAddresses: false,          // Default: OFF (opt-in)
  cloakFinancial: false,          // Default: OFF (opt-in)
  cloakIds: false,                // Default: OFF (opt-in)
  cloakDates: false,              // Default: OFF (opt-in)
  customSiteRules: {
    "github.com": {
      rules: [{ id, description, enabled, createdAt }]
    },
    "*.example.com": { rules: [...] },  // Wildcard subdomain
    "*": { rules: [...] }               // Global rules
  }
}
```

### Custom Rules System

Custom rules use natural language descriptions that the LLM interprets:
- Rules are stored per-domain with wildcard support
- Domain matching order: exact → wildcard subdomains → global (`*`)
- Rules are appended to the LLM system prompt
- Matches use type `"custom"` and are always obfuscated with blocks (`███`)

**Two ways to add custom rules:**

1. **Quick rules from popup** - "Also hide" section in main popup
   - Session-only rules: Apply only for current cloaking session
   - Persistent rules: Check "Always for this site" to save to storage

2. **Options page** - Full CRUD with domain selector
   - Global rules apply to all sites
   - Domain-specific rules with wildcard support

**Adding custom rules in code:**
```javascript
// In llm-detector.js, buildSystemPrompt() appends:
CUSTOM USER RULES (also detect these - use type "custom"):
1. hide any stack traces or error messages [ruleId: "rule-123"]
```

### Obfuscation Modes

**Text Replacement:**
- `fake` - Realistic fake data (John Smith → Emma Chen)
- `initials` - J.S.
- `blocks` - ████ █████
- `mask` - *** *****
- `dots` - ••• •••••
- `scramble` - Random characters

**CSS-based (preserves original text):**
- `blur` - Gaussian blur
- `redact` - Black box
- `pixelate` - Mosaic effect
- `skeleton` - Loading shimmer
- `glitch` - Color shift animation
- `noise` - Static overlay
- `invisible` - Transparent
- `highlight` - Yellow highlight (review mode)

## Message Flow

```
popup.js          background.js              content.js              llm-detector.js
    |                   |                         |                        |
    |-- injectAndCloak->|                         |                        |
    |                   |-- scripting.executeScript() (if not injected)    |
    |                   |-- cloak message ------->|                        |
    |                   |                         |-- loadCustomRules()    |
    |                   |                         |-- replaceAll()         |
    |                   |                         |       |                |
    |                   |                         |       |-- detectBatch--|
    |                   |                         |       |                |-- callGemini()
    |                   |                         |       |<-- findings ---|
    |                   |                         |       |-- apply to DOM |
    |<-- result --------|<-- result --------------|                        |
```

## Development

1. Load unpacked extension: `chrome://extensions` → Load unpacked → select `cloak/`
2. Make changes to files
3. Click refresh on the extension card
4. Reload the target page to test

## Key Files for Common Changes

| Change | Files |
|--------|-------|
| Add new PII type | `llm-detector.js` (BASE_SYSTEM_PROMPT), `replacer.js` (stats, typeMapping), `faker.js` |
| Add obfuscation mode | `replacer.js` (MODES, CSS_MODES), `styles/cloak.css` |
| Change defaults | `popup/popup.js` (lines ~118-127) |
| Modify custom rules | `options/options.js`, `src/llm-detector.js` (buildSystemPrompt) |
| Change LLM prompt | `src/llm-detector.js` (BASE_SYSTEM_PROMPT, buildSystemPrompt) |
| Change injection logic | `background.js` (injectAndCloak) |

## API Usage

Uses Google Gemini 2.0 Flash API:
- Endpoint: `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent`
- Pricing: $0.10/1M input tokens, $0.40/1M output tokens
- Batch processing: Up to 20 text nodes per API call
- Cache TTL: 1 minute

## Privacy & Data Retention

**Gemini API (AI Studio) data handling:**
- Data retained for **55 days** for abuse monitoring only
- **NOT** used for AI model training
- No programmatic way to force immediate deletion

**Zero Data Retention (ZDR):**
- Only available through Vertex AI (not AI Studio)
- Requires opting out of abuse monitoring via form request
- See: https://cloud.google.com/vertex-ai/generative-ai/docs/vertex-ai-zero-data-retention

**For maximum privacy:**
- Use without API key (local regex-only detection)
- Or migrate to Vertex AI with ZDR enabled
