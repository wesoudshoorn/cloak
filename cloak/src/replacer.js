// Cloak Replacer - Handles DOM text replacement with multiple modes

const CloakReplacer = (function() {
  const originalValues = new Map();
  let replacementCounter = 0;

  // ============================================
  // OBFUSCATION MODES
  // ============================================

  const MODES = {
    // Text replacement modes
    fake: 'Replace with realistic fake data',
    initials: 'Replace with initials (J.S.)',
    blocks: 'Replace with block characters (███)',
    mask: 'Replace with asterisks (***)',
    dots: 'Replace with dots (•••)',
    scramble: 'Replace with random-looking text',

    // CSS-based modes (wrap in span)
    blur: 'Apply blur effect',
    redact: 'Black box redaction',
    pixelate: 'Pixelated effect',
    skeleton: 'Loading skeleton placeholder',
    glitch: 'Glitch/distortion effect',
    noise: 'Static noise overlay',
    invisible: 'Make invisible (keep spacing)',
    highlight: 'Highlight only (review mode)'
  };

  // Modes that require wrapping in a span (CSS-based)
  const CSS_MODES = ['blur', 'redact', 'pixelate', 'skeleton', 'glitch', 'noise', 'invisible', 'highlight'];

  // ============================================
  // FAKE DATA REPLACEMENT
  // ============================================

  // Store changes log
  let changesLog = [];

  function getFakeReplacement(type, originalText) {
    switch (type) {
      case 'name': return CloakFaker.fakeName(originalText);
      case 'firstName': return CloakFaker.fakeFirstName(originalText);
      case 'company': return CloakFaker.fakeCompany(originalText);
      case 'email': return CloakFaker.fakeEmail(originalText);
      case 'phone': return CloakFaker.fakePhone(originalText);
      case 'ssn': return CloakFaker.fakeSSN(originalText);
      case 'creditCard': return CloakFaker.fakeCreditCard(originalText);
      case 'ipAddress': return CloakFaker.fakeIP(originalText);
      case 'place': return CloakFaker.fakePlace(originalText);
      case 'address': return CloakFaker.fakeAddress(originalText);
      case 'username': return CloakFaker.fakeUsername(originalText);
      case 'gitUsername': return CloakFaker.fakeUsername(originalText);
      default: return CloakFaker.toScramble(originalText);
    }
  }

  // ============================================
  // TEXT REPLACEMENT (non-CSS modes)
  // ============================================

  function getTextReplacement(mode, type, originalText) {
    // Custom rule matches and user-selected items always use blocks (most secure)
    if (type === 'custom' || type === 'selected') {
      return CloakFaker.toBlocks(originalText);
    }

    switch (mode) {
      case 'fake':
        return getFakeReplacement(type, originalText);
      case 'initials':
        return CloakFaker.toInitials(originalText);
      case 'blocks':
        return CloakFaker.toBlocks(originalText);
      case 'mask':
        return CloakFaker.toMask(originalText);
      case 'dots':
        return CloakFaker.toDots(originalText);
      case 'scramble':
        return CloakFaker.toScramble(originalText);
      default:
        return getFakeReplacement(type, originalText);
    }
  }

  function replaceTextInNode(textNode, findings, mode) {
    const text = textNode.textContent;
    const parent = textNode.parentNode;
    if (!parent) return false;

    // For text replacement modes, wrap each replacement in a span for highlighting
    const fragment = document.createDocumentFragment();
    let lastEnd = 0;

    // Process in order
    const sorted = [...findings].sort((a, b) => a.start - b.start);

    for (const finding of sorted) {
      // Text before finding
      if (finding.start > lastEnd) {
        fragment.appendChild(document.createTextNode(text.slice(lastEnd, finding.start)));
      }

      // Create span with replacement text
      const replacement = getTextReplacement(mode, finding.type, finding.text);
      const span = document.createElement('span');
      span.className = 'cloak-replaced';
      span.dataset.cloakType = finding.type;
      span.dataset.cloakOriginal = finding.text;
      span.dataset.cloakReplaced = 'true';
      span.textContent = replacement;

      fragment.appendChild(span);
      lastEnd = finding.end;
    }

    // Remaining text
    if (lastEnd < text.length) {
      fragment.appendChild(document.createTextNode(text.slice(lastEnd)));
    }

    if (sorted.length > 0) {
      const id = `cloak-${++replacementCounter}`;
      originalValues.set(id, { node: textNode, original: text, parent: parent });
      parent.replaceChild(fragment, textNode);
      return true;
    }
    return false;
  }

  // ============================================
  // CSS-BASED MODES (wrap in spans)
  // ============================================

  function applyCSSMode(textNode, findings, mode) {
    const text = textNode.textContent;
    const parent = textNode.parentNode;
    if (!parent) return false;

    const fragment = document.createDocumentFragment();
    let lastEnd = 0;

    const sorted = [...findings].sort((a, b) => a.start - b.start);

    for (const finding of sorted) {
      // Text before finding
      if (finding.start > lastEnd) {
        fragment.appendChild(document.createTextNode(text.slice(lastEnd, finding.start)));
      }

      // Create styled span
      const span = document.createElement('span');
      span.className = `cloak-${mode}`;
      span.dataset.cloakType = finding.type;
      span.dataset.cloakOriginal = finding.text;

      // For highlight mode, keep original text visible
      // For other modes, the CSS handles the visual effect
      span.textContent = finding.text;

      fragment.appendChild(span);
      lastEnd = finding.end;
    }

    // Remaining text
    if (lastEnd < text.length) {
      fragment.appendChild(document.createTextNode(text.slice(lastEnd)));
    }

    const id = `cloak-css-${++replacementCounter}`;
    originalValues.set(id, { node: textNode, original: text, parent: parent });

    parent.replaceChild(fragment, textNode);
    return true;
  }

  // ============================================
  // DOM WALKER
  // ============================================

  function getTextNodes(root, viewportOnly) {
    const textNodes = [];
    const walker = document.createTreeWalker(
      root,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode: function(node) {
          const parent = node.parentElement;
          if (!parent) return NodeFilter.FILTER_REJECT;

          // Skip script, style, etc.
          const tag = parent.tagName.toLowerCase();
          if (['script', 'style', 'noscript', 'template', 'textarea', 'input'].includes(tag)) {
            return NodeFilter.FILTER_REJECT;
          }

          // Skip already-cloaked elements
          if (parent.className && parent.className.includes && parent.className.includes('cloak-')) {
            return NodeFilter.FILTER_REJECT;
          }

          // Skip hidden elements
          const style = window.getComputedStyle(parent);
          if (style.display === 'none' || style.visibility === 'hidden') {
            return NodeFilter.FILTER_REJECT;
          }

          // Skip empty
          if (!node.textContent.trim()) {
            return NodeFilter.FILTER_REJECT;
          }

          // Viewport check
          if (viewportOnly) {
            const rect = parent.getBoundingClientRect();
            if (rect.bottom < 0 || rect.top > window.innerHeight) {
              return NodeFilter.FILTER_REJECT;
            }
          }

          return NodeFilter.FILTER_ACCEPT;
        }
      }
    );

    while (walker.nextNode()) {
      textNodes.push(walker.currentNode);
    }

    return textNodes;
  }

  // ============================================
  // PUBLIC API
  // ============================================

  return {
    // Available modes
    MODES: MODES,

    // Main replacement function (async for LLM)
    // onProgress: optional callback for progress updates { currentBatch, totalBatches, processed, total }
    // customRules: optional array of custom rules for this site
    // siteHostname: hostname to exclude from detection (e.g., "github.com")
    // selectedExamples: array of text strings user clicked to select for cloaking
    async replaceAll(mode = 'fake', viewportOnly = false, typesToCloak = null, onProgress = null, customRules = [], siteHostname = null, selectedExamples = []) {
      changesLog = []; // Reset log

      // Clear cache for fresh results
      if (CloakDetector.clearCache) {
        CloakDetector.clearCache();
      }

      const textNodes = getTextNodes(document.body, viewportOnly);
      console.log(`Cloak: Found ${textNodes.length} text nodes to scan`);
      let replacedCount = 0;
      const stats = {
        name: 0, firstName: 0, company: 0, place: 0,
        email: 0, phone: 0, ssn: 0, creditCard: 0, ipAddress: 0,
        username: 0, gitUsername: 0, address: 0, dateOfBirth: 0,
        custom: 0, selected: 0
      };

      const isCSSMode = CSS_MODES.includes(mode);

      // Map UI checkbox names to PII types
      const typeMapping = {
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

      // Build set of allowed types
      let allowedTypes = null;
      if (typesToCloak) {
        allowedTypes = new Set();
        for (const [key, types] of Object.entries(typeMapping)) {
          if (typesToCloak[key]) {
            types.forEach(t => allowedTypes.add(t));
          }
        }
        // Always allow custom rules and user-selected items
        allowedTypes.add('custom');
        allowedTypes.add('selected');
        console.log('Cloak: Allowed types:', [...allowedTypes]);
      }

      // Collect all texts and deduplicate for efficiency
      const texts = textNodes.map(node => node.textContent);

      // Build deduplication map: text -> [indices]
      const textToIndices = new Map();
      const uniqueTexts = [];
      for (let i = 0; i < texts.length; i++) {
        const text = texts[i];
        if (!textToIndices.has(text)) {
          textToIndices.set(text, []);
          uniqueTexts.push(text);
        }
        textToIndices.get(text).push(i);
      }

      console.log(`Cloak: Deduplicated ${texts.length} → ${uniqueTexts.length} unique texts (${Math.round((1 - uniqueTexts.length / texts.length) * 100)}% reduction)`);

      // Track which nodes we've already processed (to avoid double-processing)
      const processedNodes = new Set();

      // Helper to deduplicate overlapping findings
      const deduplicateFindings = (findings) => {
        if (!findings || findings.length <= 1) return findings;

        // Sort by position, then by length (longer first)
        const sorted = [...findings].sort((a, b) => {
          if (a.start !== b.start) return a.start - b.start;
          return (b.end - b.start) - (a.end - a.start); // Longer first
        });

        // Remove exact position duplicates and overlaps
        const result = [];
        let lastEnd = -1;
        for (const f of sorted) {
          if (f.start >= lastEnd) {
            result.push(f);
            lastEnd = f.end;
          }
        }
        return result;
      };

      // Helper to apply findings to a textNode
      const applyToNode = (nodeIndex, findings) => {
        if (processedNodes.has(nodeIndex)) return false;
        const node = textNodes[nodeIndex];
        if (!node || !node.parentNode) return false;

        // Filter by allowed types
        if (allowedTypes) {
          findings = findings.filter(f => allowedTypes.has(f.type));
        }

        if (!findings || findings.length === 0) return false;

        // Deduplicate overlapping findings before applying
        findings = deduplicateFindings(findings);

        // Update stats and log
        for (const f of findings) {
          if (stats.hasOwnProperty(f.type)) {
            stats[f.type]++;
          }
          const replacement = mode === 'fake' ? getFakeReplacement(f.type, f.text) : null;
          changesLog.push({
            type: f.type,
            original: f.text,
            replacement: replacement,
            mode: mode
          });
        }

        // Apply mode
        let success;
        if (isCSSMode) {
          success = applyCSSMode(node, findings, mode);
        } else {
          success = replaceTextInNode(node, findings, mode);
        }

        if (success) {
          processedNodes.add(nodeIndex);
          replacedCount++;
        }
        return success;
      };

      // Batch callback for progressive DOM updates
      const onBatchComplete = (progress) => {
        const { batchResults, currentBatch, totalBatches, processed, total } = progress;

        // Apply findings from this batch immediately
        for (const [uniqueIdx, findings] of Object.entries(batchResults)) {
          if (!findings || findings.length === 0) continue;
          const text = uniqueTexts[parseInt(uniqueIdx)];
          const nodeIndices = textToIndices.get(text) || [];

          for (const nodeIdx of nodeIndices) {
            // Deep copy findings for each instance
            applyToNode(nodeIdx, findings.map(f => ({ ...f })));
          }
        }

        // Report progress to caller
        if (onProgress) {
          onProgress({ currentBatch, totalBatches, processed, total });
        }
      };

      // Use batch detection with progressive callback
      if (CloakDetector.detectPIIBatch) {
        await CloakDetector.detectPIIBatch(uniqueTexts, { onBatchComplete, customRules, siteHostname, selectedExamples });
      } else {
        // Fallback: no progressive updates
        const uniqueFindings = await Promise.all(uniqueTexts.map(t => CloakDetector.detectPII(t)));
        for (let i = 0; i < uniqueTexts.length; i++) {
          const text = uniqueTexts[i];
          const findings = uniqueFindings[i] || [];
          const nodeIndices = textToIndices.get(text) || [];
          for (const nodeIdx of nodeIndices) {
            applyToNode(nodeIdx, findings.map(f => ({ ...f })));
          }
        }
        if (onProgress) {
          onProgress({ currentBatch: 1, totalBatches: 1, processed: uniqueTexts.length, total: uniqueTexts.length });
        }
      }

      // Set body attribute for mode-specific indicator
      document.body.dataset.cloakMode = mode;

      console.log(`Cloak: Detection complete. Replaced ${replacedCount} nodes.`);
      return { replacedCount, stats, log: changesLog };
    },

    // Get changes log
    getChangesLog() {
      return [...changesLog];
    },

    // Undo (reload page)
    undoAll() {
      window.location.reload();
    },

    // Get count of original values stored
    getOriginalCount() {
      return originalValues.size;
    },

    // Get list of available modes
    getModes() {
      return { ...MODES };
    },

    // Check if mode is CSS-based
    isCSSMode(mode) {
      return CSS_MODES.includes(mode);
    }
  };
})();
