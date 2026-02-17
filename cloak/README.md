# Cloak

<p align="center">
  <img src="icons/logo.svg" alt="Cloak Logo" width="74" height="99">
</p>

A Chrome extension that detects and obfuscates PII (Personally Identifiable Information) on web pages using AI-powered detection. Built for cleaning up screenshots you want to share with customers, put on your homepage, or attach to support tickets.

> **Early stage project.** This works, but it's not polished yet. Expect rough edges.
>
> **Bring your own API key.** You'll need a Google Gemini API key. Get one for free at [Google AI Studio](https://aistudio.google.com/).
>
> **Accuracy over speed.** Cloak is slower than traditional redaction tools. That's the tradeoff — it uses AI to catch things regex can't. This is designed for preparing screenshots, not for live screen sharing.

## Why

If you've ever needed to share a screenshot of a customer dashboard, a bug report, or a support ticket, you know the problem: real user data is everywhere. Names in conversation threads, emails in sidebars, phone numbers in account details.

Manual redaction is slow and you always miss something. Regex-based tools catch the obvious stuff — email addresses, phone number patterns — but they miss names in context, project references, or anything that doesn't follow a strict pattern.

Cloak uses Google Gemini to actually read the page and understand what's sensitive. It catches things like contextual name references that a simple pattern match never would. The cost is speed — processing a page takes a few seconds instead of being instant. But when you need a truly clean screenshot, that tradeoff is worth it.

## Features

- **AI-Powered Detection** - Uses Google Gemini to intelligently detect names, emails, phone numbers, addresses, financial data, and more
- **Multiple Obfuscation Styles** - Choose between fake data replacement, blur, redact, or block characters
- **Custom Rules** - Add natural language rules like "hide error messages" or "hide project names"
- **Click to Select** - Manually select specific elements to hide
- **Per-Site Configuration** - Save custom rules for specific domains with wildcard support
- **Regex Fallback** - Works without an API key using local regex patterns (less accurate, but private and fast)

## Installation

1. Clone this repository
2. Open `chrome://extensions` in Chrome
3. Enable "Developer mode"
4. Click "Load unpacked" and select the `cloak` folder
5. Click the settings icon and enter your Gemini API key

## Usage

1. Navigate to the page you want to clean up
2. Click the Cloak extension icon
3. Select what types of PII to detect (names, emails, phones, etc.)
4. Choose an obfuscation style:
   - **Fake** - Replace with realistic fake data
   - **Blur** - Apply gaussian blur
   - **Redact** - Black boxes
   - **Blocks** - Unicode block characters
5. Click "Cloak" to process the page
6. Take your screenshot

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
