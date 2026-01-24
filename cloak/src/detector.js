// Cloak Detector - Finds PII using Compromise.js and regex patterns

const CloakDetector = (function() {
  // Check if we're on a known platform
  const currentUrl = window.location.href;
  const isGitHub = currentUrl.includes('github.com');
  const isGitLab = currentUrl.includes('gitlab.com');
  const isLinkedIn = currentUrl.includes('linkedin.com');
  const isTwitter = currentUrl.includes('twitter.com') || currentUrl.includes('x.com');

  // Extract username/org from GitHub/GitLab URL
  function extractUrlIdentifiers() {
    const identifiers = [];

    // GitHub user/org from URL path
    const pathMatch = currentUrl.match(/(?:github\.com|gitlab\.com)\/([a-zA-Z0-9](?:[a-zA-Z0-9_-]){0,38})(?:\/|$|\?)/);
    if (pathMatch) {
      identifiers.push({ text: pathMatch[1], type: 'username' });
    }

    // GitHub repo format: github.com/user/repo - extract user
    const repoMatch = currentUrl.match(/(?:github\.com|gitlab\.com)\/([a-zA-Z0-9][a-zA-Z0-9_-]{0,38})\/([a-zA-Z0-9][a-zA-Z0-9_.-]{0,99})/);
    if (repoMatch) {
      identifiers.push({ text: repoMatch[1], type: 'username' });
    }

    return identifiers;
  }

  const urlIdentifiers = extractUrlIdentifiers();
  const urlUsername = urlIdentifiers.length > 0 ? urlIdentifiers[0].text : null;

  // Regex patterns for structured PII
  const patterns = {
    email: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g,
    phone: /(?:\+?1[-.\s]?)?(?:\(?[0-9]{3}\)?[-.\s]?)?[0-9]{3}[-.\s]?[0-9]{4}\b/g,
    ssn: /\b\d{3}[-.\s]?\d{2}[-.\s]?\d{4}\b/g,
    creditCard: /\b(?:\d{4}[-.\s]?){3}\d{4}\b/g,
    ipAddress: /\b(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\b/g,
    // Usernames - @mentions
    username: /@[a-zA-Z][a-zA-Z0-9_-]{2,38}\b/g,
    // Additional patterns
    dateOfBirth: /\b(?:0[1-9]|1[0-2])[-/](?:0[1-9]|[12]\d|3[01])[-/](?:19|20)\d{2}\b/g,
    zipCode: /\b\d{5}(?:-\d{4})?\b/g
  };

  // Context patterns for username detection (the word before/after gives context)
  const usernameContextPatterns = [
    /(?:^|[\s@])([a-zA-Z][a-zA-Z0-9_-]{2,38})(?:\s+authored|'s\s+commit|\s+committed|\s+merged|\s+opened|\s+closed|\s+commented)/gi,
    /(?:by|from|author:|owner:|user:|@)\s*([a-zA-Z][a-zA-Z0-9_-]{2,38})\b/gi,
    /(?:Owned by|Created by|Authored by|Maintained by|Assigned to)\s+([a-zA-Z][a-zA-Z0-9_-]{2,38})\b/gi,
  ];

  // Company detection patterns (suffix-based)
  const companySuffixes = /\b([A-Z][a-zA-Z0-9]+(?:\s+[A-Z][a-zA-Z0-9]+)*)\s+(?:Inc\.?|LLC|Ltd\.?|Corp\.?|Company|GmbH|BV|AG|SA|SRL|Pty|PLC)\b/gi;

  // Common words to exclude from name detection (false positives)
  const commonWords = new Set([
    'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'can', 'her',
    'was', 'one', 'our', 'out', 'day', 'get', 'has', 'him', 'his', 'how',
    'its', 'let', 'may', 'new', 'now', 'old', 'see', 'way', 'who', 'boy',
    'did', 'man', 'men', 'say', 'she', 'two', 'use', 'ask', 'big', 'end',
    'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday',
    'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
    'September', 'October', 'November', 'December', 'Today', 'Tomorrow', 'Yesterday',
    'New', 'View', 'Edit', 'Delete', 'Save', 'Cancel', 'Submit', 'Search', 'Home',
    'About', 'Contact', 'Help', 'Settings', 'Profile', 'Login', 'Logout', 'Sign'
  ]);

  // Find all occurrences of a string in text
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

  // Detect all PII in text, returns array of { type, text, start, end }
  function detect(text, options = {}) {
    const findings = [];
    const seen = new Set(); // Avoid duplicates

    // Get enabled types from options (default all enabled)
    const enabledTypes = options.enabledTypes || {
      name: true,
      firstName: true,
      company: true,
      email: true,
      phone: true,
      ssn: true,
      creditCard: true,
      ipAddress: true,
      dateOfBirth: true,
      username: true,
      gitUsername: true
    };

    // 1. Use Compromise.js for names and organizations
    if (typeof nlp !== 'undefined') {
      try {
        const doc = nlp(text);

        // Find people's names
        if (enabledTypes.name || enabledTypes.firstName) {
          const people = doc.people();
          people.forEach(p => {
            const match = p.text();
            if (match && match.length > 1 && !seen.has(match) && !commonWords.has(match)) {
              // Find all occurrences in original text
              const indices = findAllOccurrences(text, match);
              indices.forEach(start => {
                const key = `${match}-${start}`;
                if (!seen.has(key)) {
                  findings.push({
                    type: 'name',
                    text: match,
                    start: start,
                    end: start + match.length
                  });
                  seen.add(key);
                }
              });
              seen.add(match);
            }
          });
        }

        // Find organizations/companies
        if (enabledTypes.company) {
          const orgs = doc.organizations();
          orgs.forEach(o => {
            const match = o.text();
            if (match && match.length > 1 && !seen.has(match) && !commonWords.has(match)) {
              const indices = findAllOccurrences(text, match);
              indices.forEach(start => {
                const key = `company-${match}-${start}`;
                if (!seen.has(key)) {
                  findings.push({
                    type: 'company',
                    text: match,
                    start: start,
                    end: start + match.length
                  });
                  seen.add(key);
                }
              });
              seen.add(match);
            }
          });
        }

        // Find places (addresses often include place names)
        if (enabledTypes.place) {
          const places = doc.places();
          places.forEach(p => {
            const match = p.text();
            if (match && match.length > 2 && !seen.has(match) && !commonWords.has(match)) {
              const indices = findAllOccurrences(text, match);
              indices.forEach(start => {
                const key = `place-${match}-${start}`;
                if (!seen.has(key)) {
                  findings.push({
                    type: 'place',
                    text: match,
                    start: start,
                    end: start + match.length
                  });
                  seen.add(key);
                }
              });
              seen.add(match);
            }
          });
        }

      } catch (e) {
        console.warn('Cloak: Compromise.js error:', e);
      }
    }

    // 2. Use regex for structured data
    for (const [type, pattern] of Object.entries(patterns)) {
      if (!enabledTypes[type]) continue;

      let match;
      // Reset regex state
      pattern.lastIndex = 0;

      while ((match = pattern.exec(text)) !== null) {
        const matchText = match[0];
        const key = `${type}-${matchText}-${match.index}`;
        if (!seen.has(key)) {
          findings.push({
            type: type,
            text: matchText,
            start: match.index,
            end: match.index + matchText.length
          });
          seen.add(key);
        }
      }
    }

    // 3. Context-aware username detection (for GitHub, GitLab, etc.)
    if (enabledTypes.username || enabledTypes.gitUsername) {
      // If we extracted a username from the URL, look for it in the text (case-insensitive)
      if (urlUsername) {
        // Find all occurrences case-insensitively
        const lowerText = text.toLowerCase();
        const lowerUsername = urlUsername.toLowerCase();
        let searchStart = 0;
        let index;

        while ((index = lowerText.indexOf(lowerUsername, searchStart)) !== -1) {
          // Get the actual text from the original (preserves case)
          const actualText = text.substring(index, index + urlUsername.length);
          // Check word boundaries
          const charBefore = index > 0 ? text[index - 1] : ' ';
          const charAfter = index + urlUsername.length < text.length ? text[index + urlUsername.length] : ' ';
          const isWordBoundary = /[\s\W]/.test(charBefore) && /[\s\W]/.test(charAfter);

          if (isWordBoundary || index === 0 || index + urlUsername.length === text.length) {
            const key = `username-${actualText}-${index}`;
            if (!seen.has(key)) {
              findings.push({
                type: 'username',
                text: actualText,
                start: index,
                end: index + actualText.length
              });
              seen.add(key);
            }
          }
          searchStart = index + 1;
        }
      }

      // Context-based username patterns
      for (const contextPattern of usernameContextPatterns) {
        contextPattern.lastIndex = 0;
        let match;
        while ((match = contextPattern.exec(text)) !== null) {
          const username = match[1];
          if (username && username.length >= 3 && !commonWords.has(username) && !commonWords.has(username.toLowerCase())) {
            const fullMatch = match[0];
            const usernameStart = match.index + fullMatch.indexOf(username);
            const key = `username-${username}-${usernameStart}`;
            if (!seen.has(key)) {
              findings.push({
                type: 'username',
                text: username,
                start: usernameStart,
                end: usernameStart + username.length
              });
              seen.add(key);
            }
          }
        }
      }
    }

    // 4. Enhanced company detection with suffix patterns
    if (enabledTypes.company) {
      companySuffixes.lastIndex = 0;
      let match;
      while ((match = companySuffixes.exec(text)) !== null) {
        const companyName = match[0]; // Full match including suffix
        const key = `company-${companyName}-${match.index}`;
        if (!seen.has(key) && !commonWords.has(companyName)) {
          findings.push({
            type: 'company',
            text: companyName,
            start: match.index,
            end: match.index + companyName.length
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

    const result = [];
    let current = findings[0];

    for (let i = 1; i < findings.length; i++) {
      const next = findings[i];

      // Check for overlap
      if (next.start < current.end) {
        // Keep the longer one, or prefer more specific types
        const currentLen = current.end - current.start;
        const nextLen = next.end - next.start;

        // Prefer longer matches, or specific types over generic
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

  return {
    // Main detection function
    detectPII(text, options = {}) {
      const raw = detect(text, options);
      return deduplicateOverlaps(raw);
    },

    // Check if text likely contains PII (quick check)
    hasPII(text) {
      // Check for URL-based username first (for GitHub, GitLab, etc.)
      if (urlUsername && text.toLowerCase().includes(urlUsername.toLowerCase())) {
        return true;
      }

      // Quick regex check first
      for (const pattern of Object.values(patterns)) {
        pattern.lastIndex = 0;
        if (pattern.test(text)) return true;
      }

      // Check for names with Compromise
      if (typeof nlp !== 'undefined') {
        try {
          const doc = nlp(text);
          if (doc.people().length > 0) return true;
          if (doc.organizations().length > 0) return true;
        } catch (e) {
          // Ignore errors in quick check
        }
      }

      return false;
    },

    // Get available pattern types
    getPatternTypes() {
      return ['name', 'firstName', 'company', 'place', ...Object.keys(patterns)];
    }
  };
})();
