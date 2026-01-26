// Cloak LLM Detector - Uses Gemini API for semantic PII detection

const CloakDetector = (function() {
  let apiKey = null;
  let useLocalFallback = true;

  // Track usage stats
  let sessionStats = {
    totalCalls: 0,
    totalInputTokens: 0,
    totalOutputTokens: 0,
    totalDurationMs: 0
  };

  // Gemini 2.0 Flash pricing (per 1M tokens)
  const PRICING = {
    inputPer1M: 0.10,   // $0.10 per 1M input tokens
    outputPer1M: 0.40   // $0.40 per 1M output tokens
  };

  // PII types we detect
  const PII_TYPES = [
    'name',           // Full names (John Smith)
    'firstName',      // First names only
    'email',          // Email addresses
    'phone',          // Phone numbers
    'address',        // Physical addresses
    'ssn',            // Social security numbers
    'creditCard',     // Credit card numbers
    'ipAddress',      // IP addresses
    'username',       // Usernames, handles, screen names
    'company',        // Company/organization names
    'dateOfBirth'     // Dates that appear to be birthdates
  ];

  // Anonymization modes to explain to LLM
  const ANONYMIZATION_MODES = {
    fake: 'Replace with realistic fake data (John Smith -> Emma Chen)',
    initials: 'Replace with initials (John Smith -> J.S.)',
    redact: 'Black out completely',
    blur: 'Apply visual blur effect',
    mask: 'Replace with asterisks (John Smith -> **** *****)',
    blocks: 'Replace with block characters (John Smith -> ████ █████)'
  };

  // The base system prompt for PII detection
  const BASE_SYSTEM_PROMPT = `You are a PII detector. Find ACTUAL personal data values, not labels or field names.

IMPORTANT - Only match ACTUAL VALUES, never labels:
- "Email: john@test.com" → match "john@test.com", NOT "Email" or "Email:"
- "Phone number: 555-1234" → match "555-1234", NOT "Phone number"
- "Name: John Smith" → match "John Smith", NOT "Name"
- DO NOT match generic labels like "email address", "phone number", "your name", etc.

FIND THESE TYPES:
- name: Actual people's names (e.g., "John Smith", "Maria Garcia")
- firstName: Actual first names (e.g., "John", "Sarah")
- email: Actual email addresses (must contain @)
- phone: Actual phone numbers (digits with formatting)
- address: Actual street addresses
- ssn: Actual SSN numbers (XXX-XX-XXXX format)
- creditCard: Actual card numbers (16 digits)
- ipAddress: Actual IP addresses (X.X.X.X format)
- username: Usernames/handles in ANY context:
  - GitHub-style: "coreyhaines31", "wesoudshoorn", "ngozi671"
  - With @ prefix: "@johndoe"
  - In paths: "username/repo-name" → detect "username"
  - In commit messages: "coreyhaines31 and evelyn" → both are usernames
  - Repository contributors, authors, mentions
  - Look for patterns like lowercase with numbers (john123, user42)
- company: Actual company names (e.g., "Acme Corp", "Google")
- dateOfBirth: Actual birth dates`;

  // Build dynamic system prompt with custom rules, site context, and user-selected examples
  function buildSystemPrompt(customRules = [], siteHostname = null, selectedExamples = []) {
    let prompt = BASE_SYSTEM_PROMPT;

    // Add site context to exclude the site's own name
    if (siteHostname) {
      const siteName = siteHostname.replace(/^www\./, '').split('.')[0]; // "github" from "github.com"
      prompt += `\n\nDO NOT DETECT AS PII:
- The current website name: "${siteName}", "${siteHostname}"
- Common site-related terms like "${siteName}" appearing as part of the site UI
- These are NOT personal data, they are the website we're on`;
    }

    // Add user-selected examples
    if (selectedExamples && selectedExamples.length > 0) {
      prompt += `\n\nUSER-SELECTED EXAMPLES (the user clicked on these items to mark them for hiding - detect ALL similar content):`;
      selectedExamples.forEach((example, i) => {
        prompt += `\n${i + 1}. "${example}"`;
      });
      prompt += `\n
IMPORTANT: The user selected these specific items because they want them hidden.
- Find the EXACT text they selected
- Also find ANY SIMILAR content (same type/pattern)
- For example, if they selected a username "john123", also detect other usernames
- Use type "selected" for exact matches and appropriate type (username, name, etc.) for similar content`;
    }

    if (customRules.length > 0) {
      prompt += `\n\nCUSTOM USER RULES (also detect these - use type "custom"):`;
      customRules.forEach((rule, i) => {
        prompt += `\n${i + 1}. ${rule.description} [ruleId: "${rule.id}"]`;
      });
      prompt += `\n\nFor custom rule matches, include "ruleId" in the result to identify which rule matched.`;
    }

    prompt += `\n\nRETURN JSON ARRAY:
[{"type": "...", "text": "EXACT_VALUE_FROM_INPUT", "confidence": "high|medium|low"${customRules.length > 0 ? ', "ruleId": "..." (only for custom type)' : ''}}]

Return [] if nothing found.

Example: "Contact John Smith at john@test.com"
[
  {"type": "name", "text": "John Smith", "confidence": "high"},
  {"type": "email", "text": "john@test.com", "confidence": "high"}
]`;

    return prompt;
  }

  // Legacy alias for backwards compatibility
  const SYSTEM_PROMPT = buildSystemPrompt([]);

  // Load API key from storage
  async function loadApiKey() {
    try {
      const result = await chrome.storage.sync.get(['geminiApiKey']);
      apiKey = result.geminiApiKey || null;
      return apiKey;
    } catch (e) {
      console.warn('Cloak: Could not load API key', e);
      return null;
    }
  }

  // Call Gemini API
  async function callGemini(text, customRules = [], siteHostname = null, selectedExamples = []) {
    if (!apiKey) {
      await loadApiKey();
    }

    if (!apiKey) {
      console.warn('Cloak: No API key configured, using local fallback');
      return null;
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`;

    // Build prompt with custom rules, site context, and selected examples
    const systemPrompt = buildSystemPrompt(customRules, siteHostname, selectedExamples);

    const requestBody = {
      contents: [{
        parts: [{
          text: `${systemPrompt}\n\n---\n\nTEXT TO ANALYZE:\n"""\n${text}\n"""`
        }]
      }],
      generationConfig: {
        temperature: 0.1,
        maxOutputTokens: 2048,
        responseMimeType: "application/json"
      },
      safetySettings: [
        { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_NONE" },
        { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_NONE" },
        { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_NONE" },
        { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_NONE" }
      ]
    };

    try {
      const startTime = performance.now();
      console.log('Cloak: Calling Gemini API with text length:', text.length);
      console.log('Cloak: API URL:', url.replace(apiKey, 'API_KEY_HIDDEN'));
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody)
      });

      console.log('Cloak: Fetch response status:', response.status);
      if (!response.ok) {
        const error = await response.json();
        console.error('Cloak: Gemini API error', response.status, error);
        return null;
      }

      const data = await response.json();
      const duration = Math.round(performance.now() - startTime);
      console.log('Cloak: Raw API response:', JSON.stringify(data).substring(0, 500));
      const responseText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      console.log('Cloak: Extracted response text:', responseText?.substring(0, 200));

      // Extract usage metadata
      const usage = data.usageMetadata || {};
      const inputTokens = usage.promptTokenCount || 0;
      const outputTokens = usage.candidatesTokenCount || 0;

      // Update session stats
      sessionStats.totalCalls++;
      sessionStats.totalInputTokens += inputTokens;
      sessionStats.totalOutputTokens += outputTokens;
      sessionStats.totalDurationMs += duration;

      // Calculate cost for this call
      const inputCost = (inputTokens / 1000000) * PRICING.inputPer1M;
      const outputCost = (outputTokens / 1000000) * PRICING.outputPer1M;
      const totalCost = inputCost + outputCost;

      console.log(`Cloak: API response in ${duration}ms | ${inputTokens} in + ${outputTokens} out tokens | $${totalCost.toFixed(6)}`);

      if (!responseText) {
        console.warn('Cloak: Empty response from Gemini');
        return null;
      }

      // Parse JSON response
      try {
        const parsed = JSON.parse(responseText);
        console.log('Cloak: Parsed findings:', parsed);
        return Array.isArray(parsed) ? parsed : [];
      } catch (e) {
        // Try to extract JSON from response
        const jsonMatch = responseText.match(/\[[\s\S]*\]/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          console.log('Cloak: Extracted findings:', parsed);
          return parsed;
        }
        console.warn('Cloak: Could not parse Gemini response', responseText);
        return null;
      }
    } catch (e) {
      console.error('Cloak: Gemini API call failed', e);
      return null;
    }
  }

  // Find all occurrences of a string in text (case-sensitive)
  function findAllOccurrences(text, searchStr) {
    const indices = [];
    let startIndex = 0;
    let index;
    while ((index = text.indexOf(searchStr, startIndex)) !== -1) {
      indices.push(index);
      startIndex = index + 1;
    }
    return indices;
  }

  // Local fallback patterns (simplified)
  const localPatterns = {
    email: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g,
    phone: /(?:\+?1[-.\s]?)?(?:\(?[0-9]{3}\)?[-.\s]?)?[0-9]{3}[-.\s]?[0-9]{4}\b/g,
    ssn: /\b\d{3}[-.\s]?\d{2}[-.\s]?\d{4}\b/g,
    creditCard: /\b(?:\d{4}[-.\s]?){3}\d{4}\b/g,
    ipAddress: /\b(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\b/g
  };

  // Local fallback detection
  function detectLocal(text) {
    const findings = [];
    const seen = new Set();

    for (const [type, pattern] of Object.entries(localPatterns)) {
      pattern.lastIndex = 0;
      let match;
      while ((match = pattern.exec(text)) !== null) {
        const key = `${type}-${match[0]}-${match.index}`;
        if (!seen.has(key)) {
          findings.push({
            type,
            text: match[0],
            start: match.index,
            end: match.index + match[0].length,
            confidence: 'high'
          });
          seen.add(key);
        }
      }
    }

    return findings;
  }

  // Convert LLM findings to positioned findings
  function positionFindings(text, llmFindings) {
    const findings = [];
    const seen = new Set();

    for (const finding of llmFindings) {
      if (!finding.text || !finding.type) continue;

      // Find all occurrences of this text
      const indices = findAllOccurrences(text, finding.text);

      for (const start of indices) {
        const key = `${finding.type}-${finding.text}-${start}`;
        if (!seen.has(key)) {
          findings.push({
            type: finding.type,
            text: finding.text,
            start: start,
            end: start + finding.text.length,
            confidence: finding.confidence || 'medium'
          });
          seen.add(key);
        }
      }
    }

    // Sort by position
    findings.sort((a, b) => a.start - b.start);

    return findings;
  }

  // Remove overlapping detections (prefer longer matches)
  function deduplicateOverlaps(findings) {
    if (findings.length <= 1) return findings;

    // First pass: remove exact position duplicates (same start, keep first)
    const seenPositions = new Set();
    const uniqueFindings = [];
    for (const f of findings) {
      const key = `${f.start}-${f.end}`;
      if (!seenPositions.has(key)) {
        seenPositions.add(key);
        uniqueFindings.push(f);
      }
    }

    if (uniqueFindings.length <= 1) return uniqueFindings;

    // Second pass: remove overlapping (prefer longer)
    const result = [];
    let current = uniqueFindings[0];

    for (let i = 1; i < uniqueFindings.length; i++) {
      const next = uniqueFindings[i];

      if (next.start < current.end) {
        // Overlap - keep longer or higher confidence
        const currentLen = current.end - current.start;
        const nextLen = next.end - next.start;
        if (nextLen > currentLen) {
          current = next;
        }
      } else {
        result.push(current);
        current = next;
      }
    }
    result.push(current);

    return result;
  }

  // Cache for LLM results (avoid duplicate API calls)
  const resultCache = new Map();
  const CACHE_TTL = 60000; // 1 minute

  function getCacheKey(text) {
    // Simple hash for cache key
    let hash = 0;
    for (let i = 0; i < text.length; i++) {
      const char = text.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return `cache-${hash}`;
  }

  // Common UI words to skip (no PII)
  const UI_WORDS = new Set([
    'submit', 'cancel', 'ok', 'close', 'open', 'save', 'delete', 'edit', 'copy',
    'home', 'about', 'contact', 'help', 'settings', 'menu', 'search', 'filter',
    'login', 'logout', 'sign in', 'sign up', 'register', 'subscribe', 'unsubscribe',
    'next', 'previous', 'back', 'continue', 'skip', 'done', 'finish', 'start',
    'yes', 'no', 'maybe', 'true', 'false', 'on', 'off', 'enabled', 'disabled',
    'loading', 'error', 'success', 'warning', 'info', 'pending', 'processing',
    'read more', 'learn more', 'see more', 'show more', 'view all', 'show less',
    'download', 'upload', 'share', 'print', 'export', 'import', 'refresh',
    'create', 'update', 'remove', 'add', 'new', 'view', 'details', 'more',
    'all', 'none', 'select', 'selected', 'options', 'actions', 'tools',
    'or', 'and', 'the', 'a', 'an', 'to', 'from', 'with', 'for', 'by', 'of', 'in'
  ]);

  // Quick pre-filter: check if text MIGHT contain PII worth sending to LLM
  function mightContainPII(text) {
    // Too short - skip
    if (!text || text.length < 2) {
      return false;
    }

    // Skip if only whitespace/punctuation/numbers
    if (!/[a-zA-Z]/.test(text)) {
      return false;
    }

    // Skip common UI words (case-insensitive, exact match only)
    const lowerText = text.toLowerCase().trim();
    if (UI_WORDS.has(lowerText)) {
      return false;
    }

    // If it has 2+ letters, it might contain PII - send to LLM
    // The LLM will figure out what's actually PII
    if (/[a-zA-Z]{2,}/.test(text)) {
      return true;
    }

    return false;
  }

  return {
    // Initialize with API key
    async init() {
      await loadApiKey();
      console.log('Cloak: LLM Detector initialized', apiKey ? '(API key loaded)' : '(no API key)');
    },

    // Set API key
    setApiKey(key) {
      apiKey = key;
    },

    // Check if LLM is available
    isLLMAvailable() {
      return !!apiKey;
    },

    // Main detection function (async for LLM)
    async detectPII(text, options = {}) {
      // Quick pre-filter
      if (!mightContainPII(text)) {
        return [];
      }

      // Check cache first
      const cacheKey = getCacheKey(text);
      const cached = resultCache.get(cacheKey);
      if (cached && (Date.now() - cached.time) < CACHE_TTL) {
        return cached.findings;
      }

      // Try LLM detection first
      if (apiKey && !options.localOnly) {
        const llmFindings = await callGemini(text);
        if (llmFindings) {
          const positioned = positionFindings(text, llmFindings);
          const deduped = deduplicateOverlaps(positioned);

          // Cache result
          resultCache.set(cacheKey, { findings: deduped, time: Date.now() });

          return deduped;
        }
      }

      // Fallback to local detection
      const localFindings = detectLocal(text);
      const deduped = deduplicateOverlaps(localFindings);

      // Cache result
      resultCache.set(cacheKey, { findings: deduped, time: Date.now() });

      return deduped;
    },

    // Batch detection - process multiple texts efficiently
    // options.onBatchComplete: callback for progress updates
    // options.customRules: array of custom rules for this site
    // options.siteHostname: hostname to exclude from detection
    // options.selectedExamples: user-selected text examples to detect
    async detectPIIBatch(texts, options = {}) {
      const { onBatchComplete, customRules = [], siteHostname = null, selectedExamples = [] } = options;
      console.log(`Cloak: detectPIIBatch called with ${texts.length} texts, ${customRules.length} custom rules, ${selectedExamples.length} selected examples`);
      if (selectedExamples.length > 0) {
        console.log('Cloak: Selected examples to match:', selectedExamples);
      }
      await loadApiKey();

      if (!apiKey) {
        console.log('Cloak: No API key, using local detection');
        const localResults = texts.map(t => deduplicateOverlaps(detectLocal(t)));

        // Direct match selected examples even without API key
        if (selectedExamples && selectedExamples.length > 0) {
          console.log(`Cloak: Direct matching ${selectedExamples.length} selected examples (no API)`);
          for (let i = 0; i < texts.length; i++) {
            const text = texts[i];
            for (const example of selectedExamples) {
              const searchText = example.trim();
              if (!searchText) continue;

              const lowerText = text.toLowerCase();
              const lowerSearch = searchText.toLowerCase();
              let startPos = 0;
              let idx;

              while ((idx = lowerText.indexOf(lowerSearch, startPos)) !== -1) {
                const actualText = text.substring(idx, idx + searchText.length);
                const alreadyCovered = localResults[i].some(f =>
                  (idx >= f.start && idx < f.end) || (idx + actualText.length > f.start && idx + actualText.length <= f.end)
                );

                if (!alreadyCovered) {
                  localResults[i].push({
                    type: 'selected',
                    text: actualText,
                    start: idx,
                    end: idx + actualText.length,
                    confidence: 'high'
                  });
                  console.log(`Cloak: Direct matched selected "${actualText}" at position ${idx}`);
                }
                startPos = idx + 1;
              }
            }
            // Re-dedupe after adding selected
            localResults[i] = deduplicateOverlaps(localResults[i].sort((a, b) => a.start - b.start));
          }
        }

        if (onBatchComplete) {
          const batchResults = {};
          for (let i = 0; i < texts.length; i++) {
            batchResults[i] = localResults[i];
          }
          onBatchComplete({ currentBatch: 1, totalBatches: 1, processed: texts.length, total: texts.length, batchResults });
        }
        return localResults;
      }
      console.log('Cloak: API key loaded, proceeding with LLM detection');

      const results = new Array(texts.length).fill(null).map(() => []);

      // Group texts that might contain PII
      const textsToProcess = [];
      let skippedCount = 0;
      let cachedCount = 0;
      for (let i = 0; i < texts.length; i++) {
        // Check cache first
        const cacheKey = getCacheKey(texts[i]);
        const cached = resultCache.get(cacheKey);
        if (cached && (Date.now() - cached.time) < CACHE_TTL) {
          results[i] = cached.findings;
          cachedCount++;
          continue;
        }

        if (mightContainPII(texts[i])) {
          textsToProcess.push({ text: texts[i], index: i });
        } else {
          skippedCount++;
        }
      }

      console.log(`Cloak: Pre-filter results: ${textsToProcess.length} to process, ${skippedCount} skipped, ${cachedCount} cached`);

      if (textsToProcess.length === 0) {
        console.log('Cloak: No texts passed pre-filter. Sample skipped texts:', texts.slice(0, 5));
        if (onBatchComplete) {
          onBatchComplete({ currentBatch: 1, totalBatches: 1, processed: 0, total: 0, batchResults: {} });
        }
        return results;
      }

      console.log(`Cloak: Processing ${textsToProcess.length} text nodes with LLM`);
      console.log('Cloak: Sample texts:', textsToProcess.slice(0, 5).map(t => t.text.substring(0, 50)));

      // Process in batches - combine into single text blob
      const BATCH_SIZE = 20;
      const batches = [];
      for (let i = 0; i < textsToProcess.length; i += BATCH_SIZE) {
        batches.push(textsToProcess.slice(i, i + BATCH_SIZE));
      }

      const totalBatches = batches.length;
      console.log(`Cloak: Split into ${totalBatches} batch(es)`);

      for (let batchIndex = 0; batchIndex < batches.length; batchIndex++) {
        const batch = batches[batchIndex];
        const batchResults = {};

        try {
          // Combine texts into one blob separated by newlines
          const combinedText = batch.map(item => item.text).join('\n');

          const llmFindings = await callGemini(combinedText, customRules, siteHostname, selectedExamples);

          if (llmFindings && llmFindings.length > 0) {
            console.log(`Cloak: LLM found ${llmFindings.length} PII items:`, llmFindings.map(f => `${f.type}: "${f.text}"`));

            // Map findings back to original texts
            for (const finding of llmFindings) {
              if (!finding.text || !finding.type) {
                console.log('Cloak: Skipping invalid finding:', finding);
                continue;
              }

              const searchText = finding.text.trim();
              let matched = false;

              // Find which text(s) contain this finding
              for (const item of batch) {
                const text = item.text;

                // Try exact match first
                let idx = text.indexOf(searchText);

                // If no exact match, try case-insensitive
                if (idx === -1) {
                  const lowerText = text.toLowerCase();
                  const lowerSearch = searchText.toLowerCase();
                  idx = lowerText.indexOf(lowerSearch);
                }

                if (idx !== -1) {
                  // Use the actual text from the source (preserve original case)
                  const actualText = text.substring(idx, idx + searchText.length);

                  const positionedFinding = {
                    type: finding.type,
                    text: actualText,
                    start: idx,
                    end: idx + actualText.length,
                    confidence: finding.confidence || 'medium'
                  };

                  results[item.index].push(positionedFinding);

                  // Track for batch callback
                  if (!batchResults[item.index]) {
                    batchResults[item.index] = [];
                  }
                  batchResults[item.index].push(positionedFinding);

                  matched = true;
                  console.log(`Cloak: Matched "${searchText}" in text "${text.substring(0, 30)}..." at position ${idx}`);
                }
              }

              if (!matched) {
                console.log(`Cloak: Could not match finding "${searchText}" to any text`);
              }
            }
          } else {
            console.log('Cloak: LLM returned no findings for batch');
          }

          // DIRECT STRING MATCHING for selected examples (don't rely on LLM)
          // This ensures user-selected items are ALWAYS cloaked
          if (selectedExamples && selectedExamples.length > 0) {
            console.log(`Cloak: Direct matching ${selectedExamples.length} selected examples`);
            for (const example of selectedExamples) {
              const searchText = example.trim();
              if (!searchText) continue;

              for (const item of batch) {
                const text = item.text;

                // Find all occurrences (case-insensitive)
                const lowerText = text.toLowerCase();
                const lowerSearch = searchText.toLowerCase();
                let startPos = 0;
                let idx;

                while ((idx = lowerText.indexOf(lowerSearch, startPos)) !== -1) {
                  const actualText = text.substring(idx, idx + searchText.length);

                  // Check if this position is already covered by another finding
                  const alreadyCovered = results[item.index].some(f =>
                    (idx >= f.start && idx < f.end) || (idx + actualText.length > f.start && idx + actualText.length <= f.end)
                  );

                  if (!alreadyCovered) {
                    const positionedFinding = {
                      type: 'selected',
                      text: actualText,
                      start: idx,
                      end: idx + actualText.length,
                      confidence: 'high'
                    };

                    results[item.index].push(positionedFinding);

                    if (!batchResults[item.index]) {
                      batchResults[item.index] = [];
                    }
                    batchResults[item.index].push(positionedFinding);

                    console.log(`Cloak: Direct matched selected "${actualText}" in text at position ${idx}`);
                  }

                  startPos = idx + 1;
                }
              }
            }
          }
        } catch (e) {
          console.error('Cloak: Batch processing error', e);
        }

        // Report progress after each batch
        if (onBatchComplete) {
          onBatchComplete({
            currentBatch: batchIndex + 1,
            totalBatches: totalBatches,
            processed: Math.min((batchIndex + 1) * BATCH_SIZE, textsToProcess.length),
            total: textsToProcess.length,
            batchResults
          });
        }
      }

      // Final pass: check ALL texts for selected examples (including skipped ones)
      // This ensures selected items are always found even if the text was skipped by pre-filter
      if (selectedExamples && selectedExamples.length > 0) {
        console.log('Cloak: Final pass - checking all texts for selected examples');
        for (let i = 0; i < texts.length; i++) {
          const text = texts[i];
          for (const example of selectedExamples) {
            const searchText = example.trim();
            if (!searchText) continue;

            const lowerText = text.toLowerCase();
            const lowerSearch = searchText.toLowerCase();
            let startPos = 0;
            let idx;

            while ((idx = lowerText.indexOf(lowerSearch, startPos)) !== -1) {
              const actualText = text.substring(idx, idx + searchText.length);

              // Check if this position is already covered
              const alreadyCovered = results[i].some(f =>
                (idx >= f.start && idx < f.end) || (idx + actualText.length > f.start && idx + actualText.length <= f.end)
              );

              if (!alreadyCovered) {
                results[i].push({
                  type: 'selected',
                  text: actualText,
                  start: idx,
                  end: idx + actualText.length,
                  confidence: 'high'
                });
                console.log(`Cloak: Final pass matched selected "${actualText}" in text ${i}`);
              }
              startPos = idx + 1;
            }
          }
        }
      }

      // Dedupe and cache results
      for (let i = 0; i < texts.length; i++) {
        if (results[i].length > 0) {
          results[i] = deduplicateOverlaps(results[i].sort((a, b) => a.start - b.start));
          const cacheKey = getCacheKey(texts[i]);
          resultCache.set(cacheKey, { findings: results[i], time: Date.now() });
        }
      }

      const totalFound = results.reduce((sum, r) => sum + r.length, 0);
      console.log(`Cloak: Total PII found and matched: ${totalFound}`);

      return results;
    },

    // Synchronous version for quick checks (local only)
    detectPIISync(text) {
      return deduplicateOverlaps(detectLocal(text));
    },

    // Quick check for PII presence
    async hasPII(text) {
      // Quick local check first
      for (const pattern of Object.values(localPatterns)) {
        pattern.lastIndex = 0;
        if (pattern.test(text)) return true;
      }

      // Check for potential names
      if (/[A-Z][a-z]{2,}\s+[A-Z][a-z]{2,}/.test(text)) return true;

      return false;
    },

    // Get available PII types
    getPIITypes() {
      return [...PII_TYPES];
    },

    // Get anonymization modes
    getAnonymizationModes() {
      return { ...ANONYMIZATION_MODES };
    },

    // Clear cache
    clearCache() {
      resultCache.clear();
    },

    // Get usage stats for this session
    getUsageStats() {
      const inputCost = (sessionStats.totalInputTokens / 1000000) * PRICING.inputPer1M;
      const outputCost = (sessionStats.totalOutputTokens / 1000000) * PRICING.outputPer1M;
      const totalCost = inputCost + outputCost;

      return {
        calls: sessionStats.totalCalls,
        inputTokens: sessionStats.totalInputTokens,
        outputTokens: sessionStats.totalOutputTokens,
        totalTokens: sessionStats.totalInputTokens + sessionStats.totalOutputTokens,
        durationMs: sessionStats.totalDurationMs,
        avgDurationMs: sessionStats.totalCalls > 0 ? Math.round(sessionStats.totalDurationMs / sessionStats.totalCalls) : 0,
        cost: {
          input: inputCost,
          output: outputCost,
          total: totalCost,
          formatted: totalCost < 0.001 ? `<$0.001` : `$${totalCost.toFixed(4)}`
        }
      };
    },

    // Reset usage stats
    resetUsageStats() {
      sessionStats = {
        totalCalls: 0,
        totalInputTokens: 0,
        totalOutputTokens: 0,
        totalDurationMs: 0
      };
    }
  };
})();

// Auto-initialize
if (typeof chrome !== 'undefined' && chrome.storage) {
  CloakDetector.init();
}
