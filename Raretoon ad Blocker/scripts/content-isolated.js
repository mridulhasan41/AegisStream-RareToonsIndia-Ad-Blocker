/**
 * AegisStream Ad & Redirect Shield
 * ISOLATED-World Content Script (Runs at document_start)
 *
 * Responsibilities:
 * 1. Activates only on explicit target domains or built-in rotating wildcard brands
 * 2. Capture-phase link & video player control interceptor
 *    - Shields Play, Pause, Mute, Volume, and legitimate download buttons from popup hijacking
 *    - Uses e.stopImmediatePropagation() on legitimate links to lock out clickjackers
 *    - Dynamically redirects rareanimes "VISIT HOMEPAGE" gateway buttons to current origin /home/
 *    - Neutralizes full-viewport transparent overlays and player trap layers
 * 3. Persistent MutationObserver & CSS Element Zapping
 *    - Dynamically attaches zap.css when activated on newly rotated TLDs
 *    - Purges floating corner banners, ad iframes, and rotating ad scripts
 */

(function () {
  'use strict';

  if (window.__AEGIS_ISOLATED_INITIALIZED__) return;

  const rules = window.__AEGIS_RULES__;
  const isExplicit = window.__AEGIS_EXPLICIT_MATCH__ === true;
  const isWildcardMatch = !!(rules && rules.isBuiltinWildcardHost(window.location.hostname));

  if (!isExplicit && !isWildcardMatch) {
    return;
  }

  window.__AEGIS_ISOLATED_INITIALIZED__ = true;

  const LOG_PREFIX = '%c[AegisStream Content]%c';
  const LOG_STYLE_TAG = 'background: #0284c7; color: #ffffff; font-weight: bold; padding: 2px 6px; border-radius: 3px;';
  const LOG_STYLE_TXT = 'color: #38bdf8; font-weight: normal;';

  function aegisLog(msg, details) {
    if (details !== undefined) {
      console.log(`${LOG_PREFIX} ${msg}`, LOG_STYLE_TAG, LOG_STYLE_TXT, details);
    } else {
      console.log(`${LOG_PREFIX} ${msg}`, LOG_STYLE_TAG, LOG_STYLE_TXT);
    }
  }

  // Ensure zap.css is injected even on newly rotated TLDs before explicit CSS registration
  function ensureZapCssInjected() {
    try {
      if (isExplicit || document.getElementById('aegis-zap-css')) return;
      const link = document.createElement('link');
      link.id = 'aegis-zap-css';
      link.rel = 'stylesheet';
      link.href = chrome.runtime.getURL('styles/zap.css');
      (document.head || document.documentElement)?.appendChild(link);
    } catch (e) {}
  }
  ensureZapCssInjected();

  // Inject MAIN-world script backup if MAIN world wasn't registered for this context
  function injectMainWorldBackup() {
    try {
      const markerScript = document.createElement('script');
      markerScript.src = chrome.runtime.getURL('scripts/mark-explicit.js');
      markerScript.async = false;
      const rulesScript = document.createElement('script');
      rulesScript.src = chrome.runtime.getURL('scripts/helper-rules.js');
      rulesScript.async = false;
      const mainScript = document.createElement('script');
      mainScript.src = chrome.runtime.getURL('scripts/inject-main.js');
      mainScript.async = false;

      const root = document.head || document.documentElement;
      if (!root) return;
      root.appendChild(markerScript);
      root.appendChild(rulesScript);
      root.appendChild(mainScript);
      markerScript.onload = () => markerScript.remove();
      rulesScript.onload = () => rulesScript.remove();
      mainScript.onload = () => mainScript.remove();
    } catch (err) {}
  }
  injectMainWorldBackup();

  // Local tab threat statistics
  const tabStats = {
    overlaysNeutralized: 0,
    popupsBlocked: 0,
    bannersPurged: 0
  };

  function reportStat(statKey, count = 1) {
    if (Object.prototype.hasOwnProperty.call(tabStats, statKey)) {
      tabStats[statKey] += count;
    }
    try {
      if (chrome.runtime?.id) {
        chrome.runtime.sendMessage({
          action: 'INCREMENT_STATS',
          statKey: statKey,
          amount: count,
          url: window.location.href
        }).catch(() => {});
      }
    } catch (e) {}
  }

  // Listen for telemetry from MAIN-world script
  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    const data = event.data;
    if (data && data.source === 'AEGIS_MAIN_WORLD') {
      if (data.type === 'POPUP_NEUTRALIZED' || data.type === 'LISTENER_BLOCKED') {
        reportStat('popupsBlocked', 1);
      }
    }
  });

  // Shared rule delegates
  const isDownloadLink = (el, url) => rules ? rules.isDownloadLink(el, url) : false;
  const isAdUrl = (url) => rules ? rules.isAdUrl(url) : false;
  const isBlockedScriptUrl = (url, el) => rules ? rules.isBlockedScriptUrl(url, el) : isAdUrl(url);
  const isLegitimateDestination = (url) => rules ? rules.isLegitimateDestination(url) : true;
  const isProtectedElement = (el) => rules ? rules.isProtectedElement(el) : false;
  const isVideoPlayerControl = (el) => rules ? rules.isVideoPlayerControl(el) : false;
  const isTransparentClickOverlay = (el) => rules ? rules.isClickOverlay(el) : false;

  function zapElement(el, type = 'banner') {
    if (!el || !(el instanceof Element)) return;
    if (isProtectedElement(el)) return;

    el.setAttribute('data-aegis-zapped', type);
    el.style.setProperty('display', 'none', 'important');
    el.style.setProperty('pointer-events', 'none', 'important');
    el.style.setProperty('opacity', '0', 'important');
    el.style.setProperty('visibility', 'hidden', 'important');
    el.style.setProperty('width', '0px', 'important');
    el.style.setProperty('height', '0px', 'important');
    el.style.setProperty('max-height', '0px', 'important');
    el.style.setProperty('transform', 'scale(0)', 'important');

    try {
      el.remove();
    } catch (e) {}

    if (type === 'overlay') {
      reportStat('overlaysNeutralized', 1);
    } else {
      reportStat('bannersPurged', 1);
    }
  }

  // =========================================================================
  // 1. LINK SANITIZATION & GATEWAY DETECTION
  // =========================================================================

  function isRareanimesGatewayButton(anchor) {
    if (!anchor) return false;
    const curHost = window.location.hostname.toLowerCase();
    if (!curHost.includes('rareanimes')) return false;

    const href = (anchor.getAttribute('href') || anchor.href || '').toLowerCase();
    const text = (anchor.textContent || '').trim().toUpperCase();
    return text.includes('VISIT HOMEPAGE') || href.includes('t.co/');
  }

  function sanitizeAnchor(anchor) {
    if (!anchor || !(anchor instanceof HTMLAnchorElement)) return;

    const initialHref = anchor.getAttribute('href') || anchor.href;
    if (!anchor.hasAttribute('data-aegis-clean-href')) {
      if (initialHref && !isAdUrl(initialHref)) {
        anchor.setAttribute('data-aegis-clean-href', initialHref);
      }
    }

    // Dynamically map rareanimes gateway button to the active domain's /home/
    if (isRareanimesGatewayButton(anchor)) {
      anchor.setAttribute('data-aegis-gateway-btn', 'true');
      anchor.setAttribute('data-aegis-clean-href', `${window.location.origin}/home/`);
      anchor.setAttribute('target', '_self');
    }

    if (anchor.hasAttribute('onclick')) {
      const onclickVal = anchor.getAttribute('onclick') || '';
      if (
        onclickVal.includes('window.open') ||
        onclickVal.includes('location') ||
        onclickVal.includes('_pop') ||
        onclickVal.includes('ad')
      ) {
        anchor.removeAttribute('onclick');
        anchor.onclick = null;
      }
    }

    const href = anchor.getAttribute('href') || anchor.href;
    const target = anchor.getAttribute('target');
    if (target === '_blank' && isLegitimateDestination(href) && !isDownloadLink(anchor, href)) {
      anchor.setAttribute('target', '_self');
    }
  }

  // =========================================================================
  // 2. CAPTURE-PHASE CLICK & VIDEO CONTROL INTERCEPTOR
  // =========================================================================

  function isScriptOnlyHref(href) {
    return (
      href === 'javascript:void(0)' ||
      href === 'javascript:void(0);' ||
      href === 'javascript:;' ||
      href === '#' ||
      href === ''
    );
  }

  function handleCaptureDown(e) {
    const target = e.target;
    if (!target || !(target instanceof Element)) return;

    if (isVideoPlayerControl(target)) {
      return;
    }

    const stepBtn = target.closest('#goBtn, [data-href], button, input[type="submit"]');
    if (stepBtn) {
      return;
    }

    const dlBtnDown = target.closest('.dl-btn, .dl-card, .dl-card-mq, [download], [data-dl-url], #download, .btn-download, .download-button, a[href*="/download/"], a[href*="groovy.monster"]');
    const dlHrefDown = dlBtnDown ? (dlBtnDown.getAttribute('data-dl-url') || dlBtnDown.getAttribute('href') || dlBtnDown.href) : '';
    if (dlBtnDown || isDownloadLink(target, dlHrefDown)) {
      return;
    }

    const anchor = target.closest('a');
    if (anchor) {
      sanitizeAnchor(anchor);
      const href = anchor.getAttribute('href') || anchor.href;
      if (!isScriptOnlyHref(href) && isLegitimateDestination(href) && !isAdUrl(href)) {
        e.stopImmediatePropagation();
      }
    }
  }

  function handleCaptureClick(e) {
    const target = e.target;
    if (!target || !(target instanceof Element)) return;

    const path = e.composedPath ? e.composedPath() : [target];

    // 1. Neutralize full-viewport transparent click overlays
    for (const node of path) {
      if (!(node instanceof Element)) continue;

      if (isTransparentClickOverlay(node)) {
        aegisLog('Neutralized full-viewport transparent click overlay:', node);
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();

        zapElement(node, 'overlay');
        document.body && (document.body.style.overflow = '');
        document.documentElement && (document.documentElement.style.overflow = '');

        const underElement = document.elementFromPoint(e.clientX, e.clientY);
        if (underElement && isProtectedElement(underElement)) {
          if (typeof underElement.click === 'function') {
            setTimeout(() => underElement.click(), 20);
          }
        }
        return;
      }
    }

    // 2. Preserve Play, Pause, Mute, Volume controls
    if (isVideoPlayerControl(target)) {
      return;
    }

    // 3. Preserve link generation step buttons (e.g. #goBtn)
    const stepBtn = target.closest('#goBtn, [data-href*="zipper"], [data-href*="ziptron"]');
    if (stepBtn) {
      stepBtn.removeAttribute('target');
      return;
    }

    // 4. Preserve direct download buttons/cards (e.g. animetoonhindi, razorshell, groovy.monster, IDM)
    const dlBtn = target.closest('.dl-btn, .dl-card, .dl-card-mq, [download], [data-dl-url], #download, .btn-download, .download-button, a[href*="/download/"], a[href*="groovy.monster"]');
    const dlHref = dlBtn ? (dlBtn.getAttribute('data-dl-url') || dlBtn.getAttribute('href') || dlBtn.href) : '';
    if (dlBtn || isDownloadLink(target, dlHref)) {
      return;
    }

    // 5. Handle anchor clicks
    const anchor = target.closest('a');
    if (anchor) {
      sanitizeAnchor(anchor);

      const currentHref = anchor.getAttribute('href') || anchor.href;
      const cleanHref = anchor.getAttribute('data-aegis-clean-href') || currentHref;

      if (isScriptOnlyHref(currentHref)) {
        return;
      }

      if (anchor.hasAttribute('data-aegis-gateway-btn') || isRareanimesGatewayButton(anchor)) {
        const homeUrl = `${window.location.origin}/home/`;
        aegisLog('Directly navigating to Rareanimes homepage:', homeUrl);
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        window.location.href = homeUrl;
        return;
      }

      if (isAdUrl(currentHref) || !isLegitimateDestination(currentHref)) {
        aegisLog('Neutralized ad redirect link click:', currentHref);
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        reportStat('popupsBlocked', 1);

        if (cleanHref && isLegitimateDestination(cleanHref) && !isAdUrl(cleanHref)) {
          window.location.href = cleanHref;
        }
        return;
      }

      if (isLegitimateDestination(currentHref)) {
        anchor.target = '_self';
        e.stopImmediatePropagation();
      }
    }
  }

  for (const downEvt of ['pointerdown', 'mousedown', 'pointerup', 'touchend']) {
    window.addEventListener(downEvt, handleCaptureDown, true);
  }
  window.addEventListener('click', handleCaptureClick, true);

  // =========================================================================
  // 3. PERSISTENT MUTATIONOBSERVER & ROAMING CORNER AD PURGER
  // =========================================================================

  function inspectAndZapFloatingAd(el) {
    if (!el || !(el instanceof Element)) return;
    if (el.hasAttribute('data-aegis-zapped')) return;
    if (isProtectedElement(el)) return;

    const tag = el.tagName.toLowerCase();

    if (tag === 'a') {
      sanitizeAnchor(el);
    }

    if (tag === 'script') {
      const src = (el.getAttribute('src') || '');
      if (isBlockedScriptUrl(src, el)) {
        aegisLog('Purged ad script from DOM:', src);
        el.type = 'text/plain';
        el.removeAttribute('src');
        el.remove();
        return;
      }
    }

    if (tag === 'iframe') {
      const src = (el.getAttribute('src') || '').toLowerCase();
      if (isAdUrl(src)) {
        aegisLog('Purging embedded ad iframe:', src);
        zapElement(el, 'banner');
        return;
      }
    }

    const style = window.getComputedStyle(el);
    const pos = style.position;
    if (pos !== 'fixed' && pos !== 'absolute') return;

    const zIndex = parseInt(style.zIndex, 10);
    const isAnomalousZ = !isNaN(zIndex) && (zIndex >= 999 || zIndex === 2147483647);
    if (!isAnomalousZ) return;

    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth || document.documentElement.clientWidth;
    const vh = window.innerHeight || document.documentElement.clientHeight;

    const isBottomRight = (rect.bottom >= vh - 100 && rect.right >= vw - 100);
    const isBottomLeft = (rect.bottom >= vh - 100 && rect.left <= 100);
    const isTopRight = (rect.top <= 100 && rect.right >= vw - 100);
    const isFloatingCorner = (isBottomRight || isBottomLeft || isTopRight);

    const w = Math.round(rect.width);
    const h = Math.round(rect.height);
    const isAdDimension = (
      (w >= 280 && w <= 350 && h >= 220 && h <= 300) ||
      (w >= 700 && w <= 750 && h >= 70 && h <= 110) ||
      (w >= 300 && w <= 340 && h >= 40 && h <= 120) ||
      (w >= 140 && w <= 180 && h >= 550 && h <= 650)
    );

    const className = (el.className || '').toString().toLowerCase();
    const id = (el.id || '').toLowerCase();
    const hasAdClass = (
      className.includes('ad-') || className.includes('banner') ||
      className.includes('popup') || className.includes('floating') ||
      className.includes('corner') || className.includes('sticky-ad') ||
      id.includes('ad-') || id.includes('banner') || id.includes('floating')
    );

    const hasAdIframe = el.querySelector('iframe') && !el.querySelector('iframe[src*="razorshell"], iframe[src*="streamtape"], iframe[src*="dood"], iframe[src*="mp4upload"]');
    const hasFakeClose = el.querySelector('.close-btn, .ad-close, a[class*="close"]');

    if ((isFloatingCorner && (isAdDimension || hasAdClass || hasFakeClose)) || (isAnomalousZ && hasAdIframe)) {
      aegisLog('Purging floating corner ad box:', { el, w, h, zIndex });
      zapElement(el, 'banner');
      return;
    }

    if (isTransparentClickOverlay(el)) {
      aegisLog('Preemptively zapping transparent overlay:', el);
      zapElement(el, 'overlay');
    }
  }

  function scanDOMForTraps() {
    ensureZapCssInjected();

    const candidates = document.querySelectorAll(
      'div[style*="fixed"], div[style*="absolute"], div[style*="z-index"], ' +
      'iframe[src*="http"], a[style*="fixed"], a[style*="absolute"], ' +
      '[class*="floating"], [class*="banner"], [id*="banner"], [class*="overlay"]'
    );
    candidates.forEach(el => inspectAndZapFloatingAd(el));

    const anchors = document.querySelectorAll('a[href], a[onclick], a[target="_blank"]');
    anchors.forEach(sanitizeAnchor);

    const scripts = document.querySelectorAll('script[src]');
    scripts.forEach(s => {
      const src = s.getAttribute('src') || '';
      if (isBlockedScriptUrl(src, s)) {
        s.type = 'text/plain';
        s.removeAttribute('src');
        s.remove();
      }
    });
  }

  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.type === 'childList') {
        for (const node of mutation.addedNodes) {
          if (node instanceof Element) {
            inspectAndZapFloatingAd(node);
            const nested = node.querySelectorAll?.('div, iframe, a, script');
            nested?.forEach(inspectAndZapFloatingAd);
          }
        }
      } else if (mutation.type === 'attributes') {
        if (mutation.target instanceof Element) {
          inspectAndZapFloatingAd(mutation.target);
        }
      }
    }
  });

  let scanIntervalId = null;

  function startObserver() {
    if (!document.documentElement) {
      window.requestAnimationFrame(startObserver);
      return;
    }
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['style', 'class', 'id', 'href', 'target']
    });
    scanDOMForTraps();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scanDOMForTraps);
  }
  startObserver();
  scanIntervalId = setInterval(scanDOMForTraps, 1500);

  // Respect user settings/removals asynchronously if loaded via wildcard fallback
  try {
    chrome.storage?.sync?.get(['settings', 'targetDomains']).then((data) => {
      const disabled = data?.settings?.enabled === false;
      const domains = Array.isArray(data?.targetDomains) ? data.targetDomains : null;
      const stillTargeted = !domains || !rules || domains.some(p => rules.matchesTargetPattern(window.location.hostname, p));
      if (disabled || !stillTargeted) {
        observer.disconnect();
        if (scanIntervalId) clearInterval(scanIntervalId);
      }
    }).catch(() => {});
  } catch (e) {}

  aegisLog('AegisStream ISOLATED-world video & redirect shield active.');
})();
