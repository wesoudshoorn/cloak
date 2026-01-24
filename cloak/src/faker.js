// Cloak Faker - Generates realistic fake data replacements with persistent mapping

const CloakFaker = (function() {
  // ============================================
  // DATA POOLS
  // ============================================

  // Diverse first names (international)
  const firstNames = [
    // English
    'Emma', 'Liam', 'Olivia', 'Noah', 'Ava', 'James', 'Sophia', 'William',
    'Isabella', 'Benjamin', 'Mia', 'Lucas', 'Charlotte', 'Henry', 'Amelia',
    'Alexander', 'Harper', 'Daniel', 'Evelyn', 'Michael', 'Aria', 'Ethan',
    'Luna', 'Sebastian', 'Chloe', 'Jack', 'Penelope', 'Owen', 'Layla', 'Ryan',
    'Emily', 'David', 'Sarah', 'Matthew', 'Jessica', 'Andrew', 'Ashley', 'Joshua',
    // Asian
    'Yuki', 'Hiroshi', 'Mei', 'Wei', 'Priya', 'Raj', 'Aisha', 'Jin',
    'Sakura', 'Kenji', 'Hana', 'Takeshi', 'Yuna', 'Ryu', 'Akiko', 'Taro',
    'Lin', 'Chen', 'Xiao', 'Ming', 'Arjun', 'Devi', 'Ananya', 'Vikram',
    // Hispanic
    'Carlos', 'Maria', 'Jose', 'Ana', 'Miguel', 'Elena', 'Diego', 'Sofia',
    'Alejandro', 'Isabella', 'Luis', 'Gabriela', 'Fernando', 'Valentina', 'Pablo',
    // European
    'Sven', 'Ingrid', 'Lars', 'Freya', 'Erik', 'Astrid', 'Hans', 'Greta',
    'Pierre', 'Marie', 'Jean', 'Claire', 'Marco', 'Giulia', 'Luca', 'Francesca',
    // Middle Eastern / African
    'Omar', 'Fatima', 'Ahmed', 'Leila', 'Hassan', 'Amira', 'Youssef', 'Nadia',
    'Kwame', 'Ama', 'Chidi', 'Ngozi', 'Kofi', 'Adaeze', 'Tendai', 'Zuri',
    // Slavic
    'Olga', 'Dmitri', 'Natasha', 'Ivan', 'Katya', 'Alexei', 'Anya', 'Boris'
  ];

  // Diverse last names (international)
  const lastNames = [
    // English
    'Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Miller', 'Davis',
    'Wilson', 'Anderson', 'Taylor', 'Thomas', 'Moore', 'Jackson', 'Martin',
    'Lee', 'Thompson', 'White', 'Harris', 'Clark', 'Lewis', 'Walker', 'Hall',
    // Asian
    'Chen', 'Wang', 'Li', 'Zhang', 'Liu', 'Yang', 'Huang', 'Wu', 'Zhou',
    'Kim', 'Park', 'Choi', 'Lee', 'Jung', 'Kang',
    'Tanaka', 'Yamamoto', 'Suzuki', 'Sato', 'Watanabe', 'Ito', 'Takahashi',
    'Patel', 'Singh', 'Kumar', 'Shah', 'Sharma', 'Gupta', 'Reddy',
    // Hispanic
    'Garcia', 'Rodriguez', 'Martinez', 'Hernandez', 'Lopez', 'Gonzalez',
    'Perez', 'Sanchez', 'Ramirez', 'Torres', 'Flores', 'Rivera', 'Gomez',
    // European
    'Müller', 'Schmidt', 'Schneider', 'Fischer', 'Weber', 'Meyer', 'Wagner',
    'Rossi', 'Ferrari', 'Colombo', 'Bianchi', 'Romano', 'Ricci',
    'Dubois', 'Laurent', 'Bernard', 'Moreau', 'Petit', 'Durand',
    // Other
    'Silva', 'Santos', 'Ferreira', 'Oliveira', 'Costa', 'Sousa',
    'Khan', 'Ali', 'Hassan', 'Ibrahim', 'Mohamed', 'Ahmed'
  ];

  // Fake company names (realistic sounding)
  const companyPrefixes = [
    'Acme', 'Apex', 'Atlas', 'Aurora', 'Azure', 'Beacon', 'Blue', 'Bright',
    'Cascade', 'Cedar', 'Citrus', 'Clarity', 'Cloud', 'Cobalt', 'Coral', 'Cosmos',
    'Crest', 'Crystal', 'Cypress', 'Dawn', 'Delta', 'Echo', 'Edge', 'Ember',
    'Evergreen', 'Falcon', 'Fern', 'Flux', 'Forge', 'Frontier', 'Fusion', 'Galaxy',
    'Genesis', 'Global', 'Golden', 'Granite', 'Green', 'Grove', 'Harbor', 'Harmony',
    'Helix', 'Horizon', 'Indigo', 'Infinity', 'Iris', 'Ivory', 'Jade', 'Keystone',
    'Kindle', 'Lakeview', 'Lattice', 'Lunar', 'Maple', 'Meadow', 'Mercury', 'Metro',
    'Midnight', 'Monarch', 'Mosaic', 'Nebula', 'Nexus', 'Noble', 'Nordic', 'Nova',
    'Oak', 'Oasis', 'Omega', 'Onyx', 'Orbit', 'Pacific', 'Palisade', 'Peak',
    'Phoenix', 'Pine', 'Pioneer', 'Pixel', 'Polar', 'Prism', 'Pulse', 'Quantum',
    'Quartz', 'Quest', 'Radiant', 'Rapid', 'Raven', 'Redwood', 'Relay', 'Ridge',
    'River', 'Sage', 'Sapphire', 'Sequoia', 'Sierra', 'Silver', 'Skyline', 'Solar',
    'Spark', 'Spectrum', 'Spring', 'Stellar', 'Sterling', 'Stone', 'Summit', 'Sunrise',
    'Swift', 'Synergy', 'Terra', 'Timber', 'Titan', 'Trident', 'True', 'Unity',
    'Urban', 'Valley', 'Vector', 'Velocity', 'Venture', 'Verde', 'Vertex', 'Vibe',
    'Vital', 'Vivid', 'Volt', 'Wave', 'Willow', 'Wind', 'Zen', 'Zenith', 'Zephyr'
  ];

  const companySuffixes = [
    'Labs', 'Tech', 'Systems', 'Solutions', 'Industries', 'Group', 'Co',
    'Inc', 'Corp', 'LLC', 'Partners', 'Ventures', 'Capital', 'Holdings',
    'Digital', 'Software', 'Services', 'Consulting', 'Analytics', 'Dynamics',
    'Networks', 'Media', 'Creative', 'Studio', 'Works', 'Hub', 'Logic'
  ];

  // Email domains (fake but realistic)
  const emailDomains = [
    'mailbox.net', 'inbox.co', 'mymail.com', 'quickmail.io', 'fastmail.net',
    'webmail.org', 'easymail.com', 'safemail.co', 'cloudmail.io', 'promail.net',
    'mailhub.com', 'postbox.io', 'letterbox.co', 'mailzone.net', 'msgbox.org'
  ];

  // Street names for addresses
  const streetNames = [
    'Oak', 'Maple', 'Cedar', 'Pine', 'Elm', 'Birch', 'Walnut', 'Cherry',
    'Willow', 'Ash', 'Main', 'Park', 'Lake', 'Hill', 'River', 'Spring',
    'Meadow', 'Forest', 'Garden', 'Valley', 'Summit', 'Ridge', 'Brook',
    'Sunset', 'Highland', 'Fairview', 'Washington', 'Lincoln', 'Jefferson'
  ];

  const streetTypes = ['St', 'Ave', 'Blvd', 'Dr', 'Ln', 'Way', 'Rd', 'Ct', 'Pl', 'Cir'];

  const cityNames = [
    'Springfield', 'Riverside', 'Fairview', 'Madison', 'Georgetown',
    'Clinton', 'Franklin', 'Greenville', 'Bristol', 'Oakland',
    'Burlington', 'Manchester', 'Salem', 'Milton', 'Clayton',
    'Ashland', 'Centerville', 'Kingston', 'Lakewood', 'Newport'
  ];

  const states = [
    'CA', 'TX', 'NY', 'FL', 'IL', 'PA', 'OH', 'GA', 'NC', 'MI',
    'WA', 'AZ', 'MA', 'CO', 'VA', 'OR', 'NV', 'UT', 'TN', 'MO'
  ];

  // ============================================
  // HASH & UTILITY FUNCTIONS
  // ============================================

  function hash(str) {
    let h = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      h = ((h << 5) - h) + char;
      h = h & h;
    }
    return Math.abs(h);
  }

  function pick(arr, h) {
    return arr[h % arr.length];
  }

  // ============================================
  // PERSISTENT MAPPING
  // ============================================

  let mappingCache = {};
  let mappingLoaded = false;

  async function loadMapping() {
    if (mappingLoaded) return;
    try {
      if (typeof chrome !== 'undefined' && chrome.storage) {
        const result = await chrome.storage.local.get('cloakMapping');
        if (result.cloakMapping) {
          mappingCache = result.cloakMapping;
        }
      }
    } catch (e) {
      console.warn('Cloak: Could not load mapping', e);
    }
    mappingLoaded = true;
  }

  let saveTimeout = null;
  function saveMapping() {
    if (saveTimeout) clearTimeout(saveTimeout);
    saveTimeout = setTimeout(async () => {
      try {
        if (typeof chrome !== 'undefined' && chrome.storage) {
          await chrome.storage.local.set({ cloakMapping: mappingCache });
        }
      } catch (e) {}
    }, 1000);
  }

  function getOrCreate(type, original, generator) {
    const key = `${type}:${original}`;
    if (mappingCache[key]) return mappingCache[key];
    const fake = generator(original);
    mappingCache[key] = fake;
    saveMapping();
    return fake;
  }

  // ============================================
  // PUBLIC API
  // ============================================

  return {
    async init() {
      await loadMapping();
    },

    // Fake full name
    fakeName(original) {
      return getOrCreate('name', original, (o) => {
        const h = hash(o);
        return `${pick(firstNames, h)} ${pick(lastNames, h >> 8)}`;
      });
    },

    // Fake first name
    fakeFirstName(original) {
      return getOrCreate('firstName', original, (o) => pick(firstNames, hash(o)));
    },

    // Fake company name
    fakeCompany(original) {
      return getOrCreate('company', original, (o) => {
        const h = hash(o);
        return `${pick(companyPrefixes, h)} ${pick(companySuffixes, h >> 8)}`;
      });
    },

    // Fake email
    fakeEmail(original) {
      return getOrCreate('email', original, (o) => {
        const h = hash(o);
        const first = pick(firstNames, h).toLowerCase();
        const last = pick(lastNames, h >> 8).toLowerCase();
        const domain = pick(emailDomains, h >> 16);
        return `${first}.${last}@${domain}`;
      });
    },

    // Fake phone (preserves format)
    fakePhone(original) {
      return getOrCreate('phone', original, (o) => {
        const h = hash(o);
        const area = 200 + (h % 700);
        const prefix = 200 + ((h >> 10) % 700);
        const line = 1000 + ((h >> 20) % 8999);
        if (o.includes('(')) return `(${area}) ${prefix}-${line}`;
        if (o.includes('-')) return `${area}-${prefix}-${line}`;
        if (o.includes('.')) return `${area}.${prefix}.${line}`;
        if (o.includes(' ')) return `${area} ${prefix} ${line}`;
        return `${area}${prefix}${line}`;
      });
    },

    // Fake address
    fakeAddress(original) {
      return getOrCreate('address', original, (o) => {
        const h = hash(o);
        const num = 100 + (h % 9900);
        const street = pick(streetNames, h >> 8);
        const type = pick(streetTypes, h >> 12);
        const city = pick(cityNames, h >> 16);
        const state = pick(states, h >> 20);
        const zip = 10000 + (h % 89999);
        return `${num} ${street} ${type}, ${city}, ${state} ${zip}`;
      });
    },

    // Fake place name
    fakePlace(original) {
      return getOrCreate('place', original, (o) => {
        const h = hash(o);
        return `${pick(cityNames, h)}, ${pick(states, h >> 8)}`;
      });
    },

    // Fake SSN
    fakeSSN(original) {
      return getOrCreate('ssn', original, (o) => {
        const h = hash(o);
        return `${100 + (h % 799)}-${10 + ((h >> 10) % 89)}-${1000 + ((h >> 16) % 8999)}`;
      });
    },

    // Fake credit card
    fakeCreditCard(original) {
      return getOrCreate('cc', original, (o) => {
        const h = hash(o);
        const parts = [];
        for (let i = 0; i < 4; i++) {
          parts.push(String(1000 + ((h >> (i * 8)) % 8999)).padStart(4, '0'));
        }
        return parts.join('-');
      });
    },

    // Fake IP
    fakeIP(original) {
      return getOrCreate('ip', original, (o) => {
        const h = hash(o);
        return `${10 + (h % 200)}.${(h >> 8) % 256}.${(h >> 16) % 256}.${(h >> 24) % 256}`;
      });
    },

    // Fake username (preserves @ prefix if present)
    fakeUsername(original) {
      return getOrCreate('username', original, (o) => {
        const h = hash(o);
        const hasAt = o.startsWith('@');
        const first = pick(firstNames, h).toLowerCase();
        const num = (h % 999);
        const suffix = num > 500 ? `${num}` : '';
        const username = `${first}${suffix}`;
        return hasAt ? `@${username}` : username;
      });
    },

    // ============================================
    // TEXT TRANSFORMATIONS (non-fake modes)
    // ============================================

    toInitials(text) {
      return text.trim().split(/\s+/).map(w => w[0]?.toUpperCase() || '').join('.') + '.';
    },

    toBlocks(text) {
      return text.replace(/[a-zA-Z0-9]/g, '█');
    },

    toMask(text) {
      return text.replace(/[a-zA-Z0-9]/g, '*');
    },

    toDots(text) {
      return text.replace(/[a-zA-Z0-9]/g, '•');
    },

    toScramble(text) {
      const chars = 'abcdefghijklmnopqrstuvwxyz';
      let result = '';
      for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (/[a-z]/.test(c)) result += chars[hash(text + i) % 26];
        else if (/[A-Z]/.test(c)) result += chars[hash(text + i) % 26].toUpperCase();
        else if (/[0-9]/.test(c)) result += (hash(text + i) % 10).toString();
        else result += c;
      }
      return result;
    },

    // ============================================
    // UTILITY
    // ============================================

    async clearMapping() {
      mappingCache = {};
      if (typeof chrome !== 'undefined' && chrome.storage) {
        await chrome.storage.local.remove('cloakMapping');
      }
    },

    getMappingCount() {
      return Object.keys(mappingCache).length;
    },

    getMapping() {
      return { ...mappingCache };
    }
  };
})();

// Auto-init
if (typeof chrome !== 'undefined' && chrome.storage) {
  CloakFaker.init();
}
