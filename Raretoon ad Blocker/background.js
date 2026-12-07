/**
 * AegisStream Ad & Redirect Shield
 * Background Service Worker (Manifest V3)
 *
 * Responsibilities:
 * - Declarative Net Request (DNR) network-level ad script & redirect blocking
 * - Dynamic declarative content script registration via chrome.scripting.registerContentScripts
 * - Wildcard TLD auto-discovery & protection (e.g. rareanimes.* across .com/.fans/.foo/.fan/.mov)
 * - Multi-frame protection covering streaming player iframes (e.g. animetoonhindi, razorshell, codedew)
 * - Persistent configuration & rule storage using chrome.storage.sync / local
 * - Runtime messaging for popup UI (domain management, stats telemetry, badge updates)
 */

const DEFAULT_TARGET_DOMAINS = [
  '*://*.rareanimes.*/*',
  '*://*.raretoons.*/*',
  '*://*.animetoonhindi.*/*',
  '*://*.codedew.*/*',
  '*://*.razorshell.*/*',
  '*://*.groovy.monster/*',
  '*://*.streamtape.com/*',
  '*://*.mp4upload.com/*',
  '*://*.filemoon.sx/*',
  '*://*.streamwish.to/*',
  '*://*.vidmoly.to/*',
  '*://*.dood.to/*',
  '*://*.dood.so/*',
  '*://*.doodstream.com/*'
];

// Legacy exact-TLD defaults migrated automatically to wildcard-TLD patterns
const LEGACY_DOMAIN_MIGRATIONS = {
  '*://*.rareanimes.mov/*': '*://*.rareanimes.*/*',
  '*://*.rareanimes.foo/*': '*://*.rareanimes.*/*',
  '*://*.rareanimes.fans/*': '*://*.rareanimes.*/*',
  '*://*.rareanimes.fan/*': '*://*.rareanimes.*/*',
  '*://*.rareanimes.com/*': '*://*.rareanimes.*/*',
  '*://*.codedew.com/*': '*://*.codedew.*/*',
  '*://*.razorshell.space/*': '*://*.razorshell.*/*',
  '*://*.animetoonhindi.com/*': '*://*.animetoonhindi.*/*'
};

const SEED_INITIATOR_HOSTS = [
  'rareanimes.foo',
  'rareanimes.fan',
  'rareanimes.fans',
  'rareanimes.com',
  'rareanimes.mov',
  'animetoonhindi.com',
  'codedew.com',
  'razorshell.space',
  'argon.razorshell.space'
];

const DEFAULT_STATS = {
  popupsBlocked: 0,
  overlaysNeutralized: 0,
  bannersPurged: 0,
  totalNeutralized: 0
};

const DEFAULT_SETTINGS = {
  enabled: true,
  aggressiveMode: true,
  blockPopups: true,
  zapOverlays: true,
  purgeBanners: true
};

const SCRIPT_IDS = {
  MAIN_WORLD: 'aegis-main-world',
  ISOLATED_WORLD: 'aegis-isolated-world',
  WILDCARD_MAIN: 'aegis-wildcard-main',
  WILDCARD_ISOLATED: 'aegis-wildcard-isolated'
};

// High-confidence ad network domains and URL filters blocked at the network level
const NETWORK_BLOCK_FILTERS = [
  '*apotomecoria*',
  '*betimemithra*',
  '*cozieswarned*',
  '*ferthhagboat*',
  '*sidhebreaths*',
  '*llvpn*',
  '*teartfifteen*',
  '*reTsCc8oevnxo*',
  '*rFKy8H7X09bVyexrx*',
  '*r3NN2VFLTzKi*',
  '*r7e2TJvMTuMoHtrN2*',
  '*135799*',
  '*134893*',
  '*10853366*',
  '*adsterra*',
  '*popcash*',
  '*popads*',
  '*propellerads*',
  '*monetag*',
  '*clickadu*',
  '*highperformancegate*',
  '*alwingulla*',
  '*exoclick*',
  '*trafficjunky*',
  '*hilltopads*',
  '*servenobid*',
  '*deloton*',
  '*adkeeper*',
  '*aniview*',
  '*adtelligent*',
  '*bidvertiser*',
  '*onclickads*',
  '*fastclick*',
  '*clksite*',
  '*ad-maven*',
  '*syndication*',
  '*trafficstars*',
  '*traffichunt*',
  '*adbull*',
  '*shrinkearn*',
  '*droplink*',
  '*hrefli*',
  '*adlock*'
];

// In-memory per-tab blocked threat count for the action badge
const tabThreatCounts = new Map();

function extractHostPattern(pattern) {
  if (!pattern || typeof pattern !== 'string') return '';
  return pattern
    .trim()
    .toLowerCase()
    .replace(/^[a-z*]+:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/^\*\./, '')
    .replace(/^www\./, '');
}

function isChromeMatchPattern(pattern) {
  if (!pattern || typeof pattern !== 'string') return false;
  const trimmed = pattern.trim();
  if (!trimmed) return false;
  const match = trimmed.match(/^(\*|https?|file):\/\/([^/]+)(\/.*)$/i);
  if (!match) return false;
  const host = match[2];
  if (host === '*') return true;
  const stripped = host.startsWith('*.') ? host.slice(2) : host;
  return !stripped.includes('*') && stripped.length > 0;
}

function matchesTargetPattern(hostname, pattern) {
  const cleanHost = String(hostname || '').replace(/^www\./i, '').toLowerCase().trim();
  const hostPattern = extractHostPattern(pattern);
  if (!cleanHost || !hostPattern) return false;
  if (hostPattern === '*') return true;

  const escaped = hostPattern
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\\\*/g, '[a-z0-9-]+');
  const rx = new RegExp(`^(?:[a-z0-9-]+\\.)*${escaped}$`, 'i');
  return rx.test(cleanHost);
}

async function getDiscoveredHosts() {
  try {
    const local = await chrome.storage.local.get(['discoveredHosts']);
    return Array.isArray(local.discoveredHosts) ? local.discoveredHosts : [];
  } catch (e) {
    return [];
  }
}

async function recordDiscoveredHost(hostname) {
  const rootHost = String(hostname || '').replace(/^www\./i, '').toLowerCase().trim();
  if (!rootHost) return false;

  const existing = await getDiscoveredHosts();
  if (existing.includes(rootHost)) return false;

  const updated = Array.from(new Set([...existing, rootHost]));
  await chrome.storage.local.set({ discoveredHosts: updated });
  return true;
}

/**
 * Installs Declarative Net Request rules to block ad scripts & redirects at the network layer
 */
async function setupDeclarativeNetRequest(extraInitiatorHosts = []) {
  if (!chrome.declarativeNetRequest || !chrome.declarativeNetRequest.updateDynamicRules) {
    console.warn('[AegisStream BG] declarativeNetRequest is not supported.');
    return;
  }

  try {
    const existingRules = await chrome.declarativeNetRequest.getDynamicRules();
    const existingIds = existingRules.map(r => r.id);

    const newRules = NETWORK_BLOCK_FILTERS.map((filter, index) => ({
      id: index + 1001,
      priority: 1,
      action: { type: 'block' },
      condition: {
        urlFilter: filter,
        resourceTypes: ['script', 'sub_frame', 'xmlhttprequest', 'main_frame', 'other']
      }
    }));

    const discovered = await getDiscoveredHosts();
    const initiatorDomains = Array.from(
      new Set([...SEED_INITIATOR_HOSTS, ...discovered, ...extraInitiatorHosts])
    ).filter(Boolean);

    if (initiatorDomains.length > 0) {
      // Blocks rotating Monetag/Adcash script paths like //xx.randomdomain.com/rToken12345/Token
      // strictly when initiated by supported streaming sites.
      newRules.push({
        id: 2001,
        priority: 2,
        action: { type: 'block' },
        condition: {
          regexFilter: '^https?://[a-z]{2,3}\\.[a-z0-9-]+\\.[a-z]{2,}/[A-Za-z0-9]{8,}/[A-Za-z0-9]{4,}$',
          initiatorDomains: initiatorDomains,
          resourceTypes: ['script']
        }
      });
    }

    await chrome.declarativeNetRequest.updateDynamicRules({
      removeRuleIds: existingIds,
      addRules: newRules
    });
    console.log(`[AegisStream BG] Active DeclarativeNetRequest rules armed (${newRules.length} rules).`);
  } catch (err) {
    console.error('[AegisStream BG] Failed to update declarativeNetRequest rules:', err);
  }
}

/**
 * Synchronizes declarative content scripts with chrome.scripting.registerContentScripts
 */
async function syncContentScripts(targetDomains, enabled = true) {
  if (!chrome.scripting || !chrome.scripting.registerContentScripts) {
    console.warn('[AegisStream BG] chrome.scripting.registerContentScripts is not supported.');
    return;
  }

  const allIds = Object.values(SCRIPT_IDS);

  try {
    const existing = await chrome.scripting.getRegisteredContentScripts();
    const existingIds = existing.map(s => s.id);
    const toRemove = allIds.filter(id => existingIds.includes(id));
    if (toRemove.length > 0) {
      await chrome.scripting.unregisterContentScripts({ ids: toRemove });
    }
  } catch (e) {}

  if (!enabled) {
    console.log('[AegisStream BG] Shield disabled; content scripts unregistered.');
    return;
  }

  const validDomains = (targetDomains || []).filter(pattern => {
    return typeof pattern === 'string' && pattern.trim().length > 0;
  });

  if (validDomains.length === 0) {
    return;
  }

  const explicitPatterns = [];
  const wildcardPatterns = [];

  for (const pattern of validDomains) {
    if (isChromeMatchPattern(pattern)) {
      explicitPatterns.push(pattern);
    } else {
      wildcardPatterns.push(pattern);
    }
  }

  if (wildcardPatterns.length > 0) {
    const discovered = await getDiscoveredHosts();
    for (const host of discovered) {
      if (wildcardPatterns.some(wp => matchesTargetPattern(host, wp))) {
        const concrete = `*://*.${host}/*`;
        if (!explicitPatterns.includes(concrete)) {
          explicitPatterns.push(concrete);
        }
      }
    }
  }

  const scriptsToRegister = [];

  if (explicitPatterns.length > 0) {
    scriptsToRegister.push(
      {
        id: SCRIPT_IDS.MAIN_WORLD,
        matches: explicitPatterns,
        js: ['scripts/mark-explicit.js', 'scripts/helper-rules.js', 'scripts/inject-main.js'],
        runAt: 'document_start',
        world: 'MAIN',
        allFrames: true
      },
      {
        id: SCRIPT_IDS.ISOLATED_WORLD,
        matches: explicitPatterns,
        js: ['scripts/mark-explicit.js', 'scripts/helper-rules.js', 'scripts/content-isolated.js'],
        css: ['styles/zap.css'],
        runAt: 'document_start',
        world: 'ISOLATED',
        allFrames: true
      }
    );
  }

  if (wildcardPatterns.length > 0) {
    scriptsToRegister.push(
      {
        id: SCRIPT_IDS.WILDCARD_MAIN,
        matches: ['*://*/*'],
        js: ['scripts/helper-rules.js', 'scripts/inject-main.js'],
        runAt: 'document_start',
        world: 'MAIN',
        allFrames: true
      },
      {
        id: SCRIPT_IDS.WILDCARD_ISOLATED,
        matches: ['*://*/*'],
        js: ['scripts/helper-rules.js', 'scripts/content-isolated.js'],
        runAt: 'document_start',
        world: 'ISOLATED',
        allFrames: true
      }
    );
  }

  if (scriptsToRegister.length === 0) return;

  try {
    await chrome.scripting.registerContentScripts(scriptsToRegister);
    console.log(
      `[AegisStream BG] Registered ${explicitPatterns.length} explicit + ${wildcardPatterns.length} wildcard patterns.`
    );
  } catch (err) {
    console.error('[AegisStream BG] Error registering dynamic content scripts:', err);
  }
}

/**
 * Initializes default settings & target domains in chrome.storage.sync
 */
async function initializeStorage() {
  try {
    const data = await chrome.storage.sync.get(['targetDomains', 'stats', 'settings']);
    let domains = Array.isArray(data.targetDomains) ? [...data.targetDomains] : [];
    let stats = data.stats;
    let settings = data.settings;
    let needsSave = false;

    // Migrate legacy exact-TLD defaults (e.g. rareanimes.mov -> rareanimes.*)
    const migrated = domains.map(d => LEGACY_DOMAIN_MIGRATIONS[d] || d);
    if (JSON.stringify(migrated) !== JSON.stringify(domains)) {
      domains = Array.from(new Set(migrated));
      needsSave = true;
    }

    const hasAllDefaults = DEFAULT_TARGET_DOMAINS.every(d => domains.includes(d));
    if (!hasAllDefaults) {
      domains = Array.from(new Set([...DEFAULT_TARGET_DOMAINS, ...domains]));
      needsSave = true;
    }

    if (!stats || typeof stats !== 'object') {
      stats = { ...DEFAULT_STATS };
      needsSave = true;
    }

    if (!settings || typeof settings !== 'object') {
      settings = { ...DEFAULT_SETTINGS };
      needsSave = true;
    }

    if (needsSave) {
      await chrome.storage.sync.set({ targetDomains: domains, stats, settings });
    }

    await syncContentScripts(domains, settings.enabled !== false);
    await setupDeclarativeNetRequest();
  } catch (err) {
    console.error('[AegisStream BG] Failed to initialize storage:', err);
  }
}

chrome.runtime.onInstalled.addListener(async (details) => {
  console.log('[AegisStream BG] Extension installed/updated, reason:', details.reason);
  await initializeStorage();
});

chrome.runtime.onStartup.addListener(async () => {
  console.log('[AegisStream BG] Browser startup.');
  await initializeStorage();
});

chrome.tabs.onRemoved.addListener((tabId) => {
  tabThreatCounts.delete(tabId);
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status === 'loading') {
    tabThreatCounts.set(tabId, 0);
    try {
      chrome.action.setBadgeText({ tabId, text: '' });
    } catch (e) {}
  }

  const targetUrl = changeInfo.url || (changeInfo.status === 'loading' ? tab?.url : '');
  if (!targetUrl || (!targetUrl.startsWith('http://') && !targetUrl.startsWith('https://'))) {
    return;
  }

  try {
    const parsed = new URL(targetUrl);
    const hostname = parsed.hostname.toLowerCase();
    const data = await chrome.storage.sync.get(['targetDomains', 'settings']);
    if (data.settings && data.settings.enabled === false) return;

    const domains = Array.isArray(data.targetDomains) ? data.targetDomains : DEFAULT_TARGET_DOMAINS;
    const wildcardPatterns = domains.filter(p => !isChromeMatchPattern(p));
    const matchedWildcard = wildcardPatterns.some(wp => matchesTargetPattern(hostname, wp));

    if (matchedWildcard) {
      const isNewlyDiscovered = await recordDiscoveredHost(hostname);
      if (isNewlyDiscovered) {
        await syncContentScripts(domains, true);
        await setupDeclarativeNetRequest([hostname.replace(/^www\./, '')]);
        // Ensure current tab receives explicit marker + CSS immediately even on first visit
        try {
          await chrome.scripting.insertCSS({
            target: { tabId, allFrames: true },
            files: ['styles/zap.css']
          });
          await chrome.scripting.executeScript({
            target: { tabId, allFrames: true },
            files: ['scripts/mark-explicit.js', 'scripts/helper-rules.js', 'scripts/inject-main.js'],
            world: 'MAIN'
          });
          await chrome.scripting.executeScript({
            target: { tabId, allFrames: true },
            files: ['scripts/mark-explicit.js', 'scripts/helper-rules.js', 'scripts/content-isolated.js'],
            world: 'ISOLATED'
          });
        } catch (e) {}
      }
    }
  } catch (e) {}
});

function updateTabBadge(tabId, count) {
  if (!tabId || tabId < 0) return;
  try {
    const text = count > 99 ? '99+' : (count > 0 ? `${count}` : '');
    chrome.action.setBadgeText({ tabId, text: text });
    chrome.action.setBadgeBackgroundColor({ tabId, color: '#10b981' });
    chrome.action.setBadgeTextColor?.({ tabId, color: '#ffffff' });
  } catch (e) {}
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const { action } = message;

  if (action === 'GET_STATE') {
    chrome.storage.sync.get(['targetDomains', 'stats', 'settings']).then((data) => {
      sendResponse({
        success: true,
        targetDomains: data.targetDomains || DEFAULT_TARGET_DOMAINS,
        stats: data.stats || DEFAULT_STATS,
        settings: data.settings || DEFAULT_SETTINGS
      });
    }).catch(err => {
      sendResponse({ success: false, error: err.message });
    });
    return true;
  }

  if (action === 'ADD_DOMAIN') {
    const { domainPattern } = message;
    if (!domainPattern || typeof domainPattern !== 'string') {
      sendResponse({ success: false, error: 'Invalid domain pattern' });
      return true;
    }

    const cleanPattern = domainPattern.trim();
    chrome.storage.sync.get(['targetDomains', 'settings']).then(async (data) => {
      let list = Array.isArray(data.targetDomains) ? data.targetDomains : [...DEFAULT_TARGET_DOMAINS];
      if (!list.includes(cleanPattern)) {
        list.push(cleanPattern);
        await chrome.storage.sync.set({ targetDomains: list });
        await syncContentScripts(list, data.settings?.enabled !== false);
      }
      sendResponse({ success: true, targetDomains: list });
    }).catch(err => {
      sendResponse({ success: false, error: err.message });
    });
    return true;
  }

  if (action === 'REMOVE_DOMAIN') {
    const { domainPattern } = message;
    chrome.storage.sync.get(['targetDomains', 'settings']).then(async (data) => {
      let list = Array.isArray(data.targetDomains) ? data.targetDomains : [...DEFAULT_TARGET_DOMAINS];
      list = list.filter(item => item !== domainPattern);
      await chrome.storage.sync.set({ targetDomains: list });
      await syncContentScripts(list, data.settings?.enabled !== false);
      sendResponse({ success: true, targetDomains: list });
    }).catch(err => {
      sendResponse({ success: false, error: err.message });
    });
    return true;
  }

  if (action === 'RESET_DEFAULT_DOMAINS') {
    chrome.storage.sync.get(['settings']).then(async (data) => {
      await chrome.storage.sync.set({ targetDomains: DEFAULT_TARGET_DOMAINS });
      await syncContentScripts(DEFAULT_TARGET_DOMAINS, data.settings?.enabled !== false);
      await setupDeclarativeNetRequest();
      sendResponse({ success: true, targetDomains: DEFAULT_TARGET_DOMAINS });
    }).catch(err => {
      sendResponse({ success: false, error: err.message });
    });
    return true;
  }

  if (action === 'INCREMENT_STATS') {
    const { statKey, amount = 1 } = message;
    const tabId = sender.tab?.id;

    if (tabId) {
      const current = (tabThreatCounts.get(tabId) || 0) + amount;
      tabThreatCounts.set(tabId, current);
      updateTabBadge(tabId, current);
    }

    chrome.storage.sync.get(['stats']).then(async (data) => {
      const stats = data.stats || { ...DEFAULT_STATS };
      if (Object.prototype.hasOwnProperty.call(stats, statKey)) {
        stats[statKey] = (stats[statKey] || 0) + amount;
      }
      stats.totalNeutralized = (stats.totalNeutralized || 0) + amount;
      await chrome.storage.sync.set({ stats });
    }).catch(() => {});

    sendResponse({ success: true });
    return true;
  }

  if (action === 'RESET_STATS') {
    chrome.storage.sync.set({ stats: { ...DEFAULT_STATS } }).then(() => {
      tabThreatCounts.clear();
      sendResponse({ success: true });
    }).catch(err => {
      sendResponse({ success: false, error: err.message });
    });
    return true;
  }

  if (action === 'UPDATE_SETTINGS') {
    const { settings } = message;
    chrome.storage.sync.set({ settings }).then(async () => {
      const data = await chrome.storage.sync.get(['targetDomains']);
      await syncContentScripts(data.targetDomains || DEFAULT_TARGET_DOMAINS, settings?.enabled !== false);
      sendResponse({ success: true });
    }).catch(err => {
      sendResponse({ success: false, error: err.message });
    });
    return true;
  }
});
