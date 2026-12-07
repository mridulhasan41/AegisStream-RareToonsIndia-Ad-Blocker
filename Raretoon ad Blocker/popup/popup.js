/**
 * AegisStream Ad & Redirect Shield
 * Popup Controller & Dynamic Target Domain Manager
 */

document.addEventListener('DOMContentLoaded', async () => {
  // DOM Elements
  const valOverlays = document.getElementById('valOverlays');
  const valPopups = document.getElementById('valPopups');
  const valBanners = document.getElementById('valBanners');

  const currentDomainDisplay = document.getElementById('currentDomainDisplay');
  const currentSiteStatus = document.getElementById('currentSiteStatus');
  const btnAddCurrent = document.getElementById('btnAddCurrent');

  const domainForm = document.getElementById('domainForm');
  const domainInput = document.getElementById('domainInput');

  const targetsList = document.getElementById('targetsList');
  const targetCountPill = document.getElementById('targetCountPill');
  const btnResetDefaults = document.getElementById('btnResetDefaults');
  const btnResetStats = document.getElementById('btnResetStats');

  const toastMessage = document.getElementById('toastMessage');
  const toastText = document.getElementById('toastText');

  let currentTabDomain = null;
  let currentTabPattern = null;
  let activeTargetList = [];

  // --- Toast Helper ---
  let toastTimer = null;
  function showToast(msg) {
    if (toastTimer) clearTimeout(toastTimer);
    toastText.textContent = msg;
    toastMessage.classList.add('show');
    toastTimer = setTimeout(() => {
      toastMessage.classList.remove('show');
    }, 2400);
  }

  // --- Domain Pattern Helper ---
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

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function normalizePattern(input) {
    if (!input || typeof input !== 'string') return null;
    let trimmed = input.trim().toLowerCase();
    if (!trimmed) return null;

    // Already a Chrome match or wildcard pattern
    if (trimmed.startsWith('*://') || trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
      if (trimmed.includes('*')) {
        return trimmed;
      }
      try {
        const url = new URL(trimmed);
        const host = url.hostname.replace(/^www\./, '');
        return `*://*.${host}/*`;
      } catch (e) {
        // Fallback
      }
    }

    // Clean protocol or path slashes
    trimmed = trimmed.replace(/^[a-z]+:\/\//, '');
    trimmed = trimmed.replace(/\/.*$/, '');
    trimmed = trimmed.replace(/^\*\./, '');
    trimmed = trimmed.replace(/^www\./, '');

    // Basic domain / wildcard validation (supports rareanimes.* and site.com)
    if (!trimmed.includes('.') || trimmed.length < 3) {
      return null;
    }

    return `*://*.${trimmed}/*`;
  }

  const DEFAULT_TARGET_PATTERNS = [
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

  // --- Render Active Target Domains ---
  function renderTargetList(domains) {
    activeTargetList = domains || [];
    targetCountPill.textContent = activeTargetList.length;
    targetsList.innerHTML = '';

    if (activeTargetList.length === 0) {
      targetsList.innerHTML = `
        <div class="empty-targets">
          No active targets registered.<br>Add current site or click "Restore Defaults".
        </div>
      `;
      checkCurrentTabProtection();
      return;
    }

    activeTargetList.forEach((pattern) => {
      const isDefault = DEFAULT_TARGET_PATTERNS.includes(pattern);
      const safePattern = escapeHtml(pattern);

      const item = document.createElement('div');
      item.className = 'target-item';

      item.innerHTML = `
        <div class="target-left">
          <svg class="target-globe-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="10"></circle>
            <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path>
          </svg>
          <span class="target-pattern" title="${safePattern}">${safePattern}</span>
          ${isDefault ? '<span class="default-tag">Default</span>' : ''}
        </div>
        <button type="button" class="btn-delete-target" title="Remove target" data-pattern="${safePattern}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="3 6 5 6 21 6"></polyline>
            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
          </svg>
        </button>
      `;

      // Delete listener
      const btnDelete = item.querySelector('.btn-delete-target');
      btnDelete.addEventListener('click', () => {
        removeDomain(pattern);
      });

      targetsList.appendChild(item);
    });

    checkCurrentTabProtection();
  }

  // --- Inspect Current Browser Tab ---
  async function inspectCurrentTab() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab || !tab.url) {
        currentDomainDisplay.textContent = 'Restricted Page';
        btnAddCurrent.disabled = true;
        return;
      }

      if (tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://') || tab.url.startsWith('about:')) {
        currentDomainDisplay.textContent = 'Internal Browser Page';
        btnAddCurrent.disabled = true;
        currentSiteStatus.textContent = 'System';
        return;
      }

      const urlObj = new URL(tab.url);
      const host = urlObj.hostname.replace(/^www\./, '');
      currentTabDomain = host;
      currentTabPattern = `*://*.${host}/*`;
      currentDomainDisplay.textContent = host;

      checkCurrentTabProtection();
    } catch (err) {
      currentDomainDisplay.textContent = 'Unknown Page';
      btnAddCurrent.disabled = true;
    }
  }

  function checkCurrentTabProtection() {
    if (!currentTabDomain || !currentTabPattern) return;

    // Check if domain is matched by any pattern (including wildcard TLD patterns)
    const isProtected = activeTargetList.some(pattern => matchesTargetPattern(currentTabDomain, pattern));

    if (isProtected) {
      currentSiteStatus.textContent = 'Protected';
      currentSiteStatus.className = 'active-badge protected';
      btnAddCurrent.disabled = true;
      btnAddCurrent.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <polyline points="20 6 9 17 4 12"></polyline>
        </svg>
        Already Protected
      `;
    } else {
      currentSiteStatus.textContent = 'Unprotected';
      currentSiteStatus.className = 'active-badge';
      btnAddCurrent.disabled = false;
      btnAddCurrent.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <line x1="12" y1="5" x2="12" y2="19"></line>
          <line x1="5" y1="12" x2="19" y2="12"></line>
        </svg>
        Add Current Domain
      `;
    }
  }

  // --- Add Domain Action ---
  async function addDomain(pattern) {
    if (!pattern) return;

    chrome.runtime.sendMessage({
      action: 'ADD_DOMAIN',
      domainPattern: pattern
    }, (res) => {
      if (res && res.success) {
        renderTargetList(res.targetDomains);
        showToast(`Target added: ${pattern}`);
      } else {
        showToast('Error registering target domain');
      }
    });
  }

  // --- Remove Domain Action ---
  async function removeDomain(pattern) {
    if (!pattern) return;

    chrome.runtime.sendMessage({
      action: 'REMOVE_DOMAIN',
      domainPattern: pattern
    }, (res) => {
      if (res && res.success) {
        renderTargetList(res.targetDomains);
        showToast(`Target removed`);
      } else {
        showToast('Error removing domain');
      }
    });
  }

  // --- Form & Button Event Handlers ---
  btnAddCurrent.addEventListener('click', () => {
    if (currentTabPattern) {
      addDomain(currentTabPattern);
    }
  });

  domainForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const rawVal = domainInput.value.trim();
    if (!rawVal) return;

    const pattern = normalizePattern(rawVal);
    if (!pattern) {
      showToast('Please enter a valid domain (e.g. streaming.to)');
      return;
    }

    addDomain(pattern);
    domainInput.value = '';
  });

  btnResetDefaults.addEventListener('click', () => {
    chrome.runtime.sendMessage({ action: 'RESET_DEFAULT_DOMAINS' }, (res) => {
      if (res && res.success) {
        renderTargetList(res.targetDomains);
        showToast('Default target domains restored');
      }
    });
  });

  btnResetStats.addEventListener('click', () => {
    chrome.runtime.sendMessage({ action: 'RESET_STATS' }, (res) => {
      if (res && res.success) {
        valOverlays.textContent = '0';
        valPopups.textContent = '0';
        valBanners.textContent = '0';
        showToast('Threat counters reset to 0');
      }
    });
  });

  // --- Initial Data Load ---
  chrome.runtime.sendMessage({ action: 'GET_STATE' }, (res) => {
    if (res && res.success) {
      // Update stats
      const stats = res.stats || {};
      valOverlays.textContent = stats.overlaysNeutralized || 0;
      valPopups.textContent = stats.popupsBlocked || 0;
      valBanners.textContent = stats.bannersPurged || 0;

      // Update target list
      renderTargetList(res.targetDomains);
    }
    // Inspect active tab
    inspectCurrentTab();
  });
});
