# Cloak

<p align="center">
  <img src="icons/logo.svg" alt="Cloak Logo" width="74" height="99">
</p>

A Chrome extension that detects and obfuscates PII (Personally Identifiable Information) on web pages using AI-powered detection. Perfect for taking clean screenshots without exposing sensitive data.

## Features

- **AI-Powered Detection** - Uses Google Gemini to intelligently detect names, emails, phone numbers, addresses, financial data, and more
- **Multiple Obfuscation Styles** - Choose between fake data replacement, blur, redact, or block characters
- **Custom Rules** - Add natural language rules like "hide error messages" or "hide project names"
- **Click to Select** - Manually select specific elements to hide
- **Per-Site Configuration** - Save custom rules for specific domains with wildcard support
- **Privacy-First** - Works without AI using local regex fallback, no data stored beyond Gemini's 55-day abuse monitoring

## Installation

1. Clone this repository
2. Open `chrome://extensions` in Chrome
3. Enable "Developer mode"
4. Click "Load unpacked" and select the `cloak` folder

## Usage

1. Click the Cloak extension icon
2. Select what types of PII to detect (names, emails, phones, etc.)
3. Choose an obfuscation style:
   - **Fake** - Replace with realistic fake data
   - **Blur** - Apply gaussian blur
   - **Redact** - Black boxes
   - **Blocks** - Unicode block characters
4. Click "Cloak" to process the page
5. Take your screenshot

## Configuration

Click the settings icon to configure:

- **Gemini API Key** - Required for AI detection (get one at [Google AI Studio](https://aistudio.google.com/))
- **Custom Rules** - Add domain-specific or global rules in natural language

## PII Types Detected

| Type | Examples |
|------|----------|
| Names | John Smith, Dr. Jane Doe |
| Emails | user@example.com |
| Phones | (555) 123-4567, +1-555-123-4567 |
| Companies | Acme Corp, Google Inc. |
| Usernames | @johndoe, /u/username |
| Addresses | 123 Main St, Suite 100 |
| Financial | Credit cards, bank accounts, SSN |
| IDs | Driver's license, passport numbers |
| Dates | Birth dates, specific dates |

## API Usage

Uses Google Gemini 2.0 Flash:
- Endpoint: `generativelanguage.googleapis.com`
- Cost: ~$0.10/1M input tokens, $0.40/1M output tokens
- Typical page: < $0.001

## Privacy

- Data sent to Gemini is retained for 55 days for abuse monitoring only
- NOT used for AI model training
- For maximum privacy, use without API key (local regex-only detection)

## License

MIT
