/**
 * AegisStream Ad & Redirect Shield
 * MAIN-World Execution Context Script (Runs at document_start)
 *
 * Responsibilities:
 * - Activates only on explicit target domains or built-in rotating wildcard brands (e.g. rareanimes.*, animetoonhindi.*)
 * - Blocks dynamic third-party ad script injection (including rotating domains like apotomecoria, betimemithra)
 * - Neutralizes deceptive window.open calls while preserving legitimate download button actions
 * - Protects iframe.contentWindow & iframe.contentDocument against dynamic about:blank bypasses
 * - Neutralizes form.submit / requestSubmit & programmatic anchor click / dispatchEvent traps
 * - Guards against same-tab location hijacking via location.assign/replace and Navigation API
 * - Filters click-jacking addEventListener registrations on window/document/body/anchors
 */

(function () {
  'use strict';

  if (window.__AEGIS_MAIN_INITIALIZED__) {
    return;
  }

  const rules = window.__AEGIS_RULES__;
  const isExplicit = window.__AEGIS_EXPLICIT_MATCH__ === true;
  const isWildcardMatch = !!(rules && rules.isBuiltinWildcardHost(window.location.hostname));

  if (!isExplicit && !isWildcardMatch) {
    return;
  }

  window.__AEGIS_MAIN_INITIALIZED__ = true;

  const LOG_PREFIX = '%c[AegisStream MAIN]%c';
  const LOG_STYLE_TAG = 'background: #0f172a; color: #10b981; font-weight: bold; padding: 2px 6px; border-radius: 3px;';
  const LOG_STYLE_TXT = 'color: #94a3b8; font-weight: normal;';

  function aegisLog(msg, details) {
    if (details !== undefined) {
      console.log(`${LOG_PREFIX} ${msg}`, LOG_STYLE_TAG, LOG_STYLE_TXT, details);
    } else {
      console.log(`${LOG_PREFIX} ${msg}`, LOG_STYLE_TAG, LOG_STYLE_TXT);
    }
  }

  function notifyIsolated(type, payload = {}) {
    try {
      window.postMessage({
        source: 'AEGIS_MAIN_WORLD',
        type: type,
        payload: payload,
        timestamp: Date.now()
      }, '*');
    } catch (e) {}
  }

  // Fallback minimal helpers in case helper-rules.js wasn't loaded first
  const isAdUrl = (url) => rules ? rules.isAdUrl(url) : false;
  const isBlockedScriptUrl = (url, el) => rules ? rules.isBlockedScriptUrl(url, el) : isAdUrl(url);
  const isLegitimateDestination = (url) => rules ? rules.isLegitimateDestination(url) : true;
  const isVideoControlElement = (el) => rules ? rules.isVideoPlayerControl(el) : false;
  const isDownloadTarget = (el, url) => rules ? rules.isDownloadLink(el, url) : false;
  const SUSPICIOUS_CODE_KEYWORDS = rules ? rules.SUSPICIOUS_SCRIPT_PATTERNS : [
    'popunder', '_pop', 'pu_', 'punder', 'openWindow', 'createPopup',
    'adsterra', 'clickadu', 'monetag', 'apotomecoria', 'betimemithra', '_ui_pref_st'
  ];

  function isAdScript(fn) {
    if (typeof fn !== 'function') return false;
    try {
      const src = Function.prototype.toString.call(fn);
      if (!src) return false;
      for (const kw of SUSPICIOUS_CODE_KEYWORDS) {
        if (src.includes(kw)) return true;
      }
      if (src.includes('window.open') && (src.includes('toolbar=0') || src.includes('menubar=0') || src.includes('location=0'))) {
        return true;
      }
      // Obfuscated popunder/form/iframe bypass patterns
      if (
        (src.includes("['contentWindow']") && src.includes("['open']")) ||
        (src.includes("['createElement']") && src.includes("['submit']")) ||
        (src.includes('String.fromCharCode') && src.includes('createElement') && src.includes('appendChild'))
      ) {
        return true;
      }
    } catch (e) {}
    return false;
  }

  // --- 0. Defuse Dynamic & Static Ad Script Injections ---
  function neutralizeScriptElement(scriptEl, srcVal) {
    try {
      scriptEl.type = 'text/plain';
      scriptEl.removeAttribute('src');
    } catch (e) {}
    aegisLog('Blocked third-party/ad script injection:', srcVal);
    notifyIsolated('POPUP_NEUTRALIZED', { reason: 'script_blocked', url: srcVal });
  }

  try {
    const scriptSrcDescriptor = Object.getOwnPropertyDescriptor(HTMLScriptElement.prototype, 'src');
    if (scriptSrcDescriptor && scriptSrcDescriptor.set) {
      const originalSrcSet = scriptSrcDescriptor.set;
      Object.defineProperty(HTMLScriptElement.prototype, 'src', {
        configurable: true,
        enumerable: true,
        get: scriptSrcDescriptor.get,
        set: function (val) {
          if (isBlockedScriptUrl(val, this)) {
            neutralizeScriptElement(this, val);
            return;
          }
          return originalSrcSet.call(this, val);
        }
      });
    }

    // Intercept DOM insertion of dynamically created <script> nodes
    function interceptInsertedNode(node) {
      if (node && node.tagName === 'SCRIPT') {
        const src = node.getAttribute?.('src') || node.src || '';
        if (src && isBlockedScriptUrl(src, node)) {
          neutralizeScriptElement(node, src);
          return true;
        }
      }
      return false;
    }

    const origAppendChild = Node.prototype.appendChild;
    Node.prototype.appendChild = function (node) {
      if (interceptInsertedNode(node)) return node;
      return origAppendChild.apply(this, arguments);
    };

    const origInsertBefore = Node.prototype.insertBefore;
    Node.prototype.insertBefore = function (node, ref) {
      if (interceptInsertedNode(node)) return node;
      return origInsertBefore.apply(this, arguments);
    };

    const origElementAppend = Element.prototype.append;
    if (origElementAppend) {
      Element.prototype.append = function (...nodes) {
        const filtered = nodes.filter(n => !interceptInsertedNode(n));
        if (filtered.length > 0) {
          return origElementAppend.apply(this, filtered);
        }
      };
    }

    const origElementPrepend = Element.prototype.prepend;
    if (origElementPrepend) {
      Element.prototype.prepend = function (...nodes) {
        const filtered = nodes.filter(n => !interceptInsertedNode(n));
        if (filtered.length > 0) {
          return origElementPrepend.apply(this, filtered);
        }
      };
    }

    function purgeAdScripts() {
      const scripts = document.querySelectorAll('script[src]');
      for (const s of scripts) {
        const src = s.getAttribute('src') || '';
        if (isBlockedScriptUrl(src, s)) {
          neutralizeScriptElement(s, src);
          try { s.remove(); } catch (e) {}
        }
      }
    }

    purgeAdScripts();
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', purgeAdScripts);
    }
  } catch (e) {}

  // --- User Interaction & Video Control Tracking ---
  let activeClickTarget = null;
  let activeClickTime = 0;
  let activeClickAnchorHref = '';
  let isVideoActionRecent = false;
  let videoActionTimeout = null;

  function recordInteraction(e) {
    if (!e.isTrusted) return;
    activeClickTarget = e.target;
    activeClickTime = Date.now();

    const anchor = e.target?.closest?.('a');
    if (anchor) {
      try {
        const rawHref = anchor.getAttribute('href') || anchor.href || '';
        activeClickAnchorHref = rawHref ? new URL(rawHref, window.location.href).href : '';
      } catch (err) {
        activeClickAnchorHref = '';
      }
    } else {
      activeClickAnchorHref = '';
    }

    if (isVideoControlElement(e.target)) {
      isVideoActionRecent = true;
      if (videoActionTimeout) clearTimeout(videoActionTimeout);
      videoActionTimeout = setTimeout(() => {
        isVideoActionRecent = false;
      }, 1500);
    }
  }

  window.addEventListener('pointerdown', recordInteraction, true);
  window.addEventListener('mousedown', recordInteraction, true);
  window.addEventListener('pointerup', recordInteraction, true);
  window.addEventListener('touchend', recordInteraction, true);
  window.addEventListener('click', recordInteraction, true);

  // --- 1. Hook window.open ---
  const originalWindowOpen = window.open;

  function createDummyWindow(targetUrl) {
    return {
      closed: false,
      name: '',
      opener: window,
      focus() {},
      blur() {},
      close() { this.closed = true; },
      postMessage() {},
      document: {
        write() {},
        writeln() {},
        open() {},
        close() {},
        createElement() { return {}; }
      },
      location: {
        _href: targetUrl || 'about:blank',
        get href() { return this._href; },
        set href(val) {
          if (isAdUrl(val) || !isLegitimateDestination(val)) {
            aegisLog('Blocked dummy window location redirect:', val);
            notifyIsolated('POPUP_NEUTRALIZED', { reason: 'dummy_window_location_set', url: val });
            return;
          }
          this._href = val;
        },
        replace(val) { this.href = val; },
        assign(val) { this.href = val; }
      }
    };
  }

  function guardedWindowOpen(url, target, features) {
    const urlStr = (url || '').toString();
    const stack = (new Error()).stack || '';

    const now = Date.now();
    const isRecentClick = (now - activeClickTime < 1200);
    const anchorClicked = isRecentClick && activeClickTarget?.closest?.('a');
    const buttonClicked = isRecentClick && activeClickTarget?.closest?.('button, input[type="submit"], .btn, #goBtn, [data-href], [data-dl-url]');
    const isLegitDownloadClick = isRecentClick && isDownloadTarget(activeClickTarget, urlStr);

    // Video controls must never open popups
    if (isVideoActionRecent) {
      aegisLog('Neutralized window.open during video player interaction:', { url: urlStr });
      notifyIsolated('POPUP_NEUTRALIZED', { reason: 'video_control_window_open', url: urlStr });
      return createDummyWindow(urlStr);
    }

    const isKnownAd = isAdUrl(urlStr);
    const isFromAdScript = SUSPICIOUS_CODE_KEYWORDS.some(kw => stack.includes(kw));
    const isBlankPopup = !urlStr || urlStr === 'about:blank';
    const isUnauthorizedExternal = !isLegitimateDestination(urlStr);

    if (isKnownAd || isFromAdScript || isBlankPopup || isUnauthorizedExternal) {
      aegisLog('Neutralized unauthorized window.open popup:', { url: urlStr, target, features });
      notifyIsolated('POPUP_NEUTRALIZED', { reason: 'unauthorized_window_open', url: urlStr });
      return createDummyWindow(urlStr);
    }

    // Link & step button clicks normally navigate in-tab, EXCEPT explicit download buttons (e.g. animetoonhindi sbHandleDownloadClick)
    if ((anchorClicked || buttonClicked) && !isLegitDownloadClick) {
      aegisLog('Neutralized window.open called during link/button click:', { url: urlStr, target });
      notifyIsolated('POPUP_NEUTRALIZED', { reason: 'link_click_popunder', url: urlStr });
      return createDummyWindow(urlStr);
    }

    if (typeof features === 'string') {
      const lowerFeatures = features.toLowerCase();
      if (
        lowerFeatures.includes('width=1') ||
        lowerFeatures.includes('height=1') ||
        lowerFeatures.includes('left=9999') ||
        lowerFeatures.includes('top=9999') ||
        lowerFeatures.includes('toolbar=0')
      ) {
        aegisLog('Neutralized stealth popunder dimensions:', features);
        notifyIsolated('POPUP_NEUTRALIZED', { reason: 'stealth_dimensions', features });
        return createDummyWindow(urlStr);
      }
    }

    try {
      return originalWindowOpen.call(window, url, target, features);
    } catch (err) {
      return createDummyWindow(urlStr);
    }
  }

  try {
    Object.defineProperty(window, 'open', {
      writable: true,
      configurable: true,
      value: guardedWindowOpen
    });

    // Spoof native code representation to defeat Monetag/Adcash anti-adblock detection
    try {
      guardedWindowOpen.toString = function () { return 'function open() { [native code] }'; };
      const origFnToString = Function.prototype.toString;
      Function.prototype.toString = function () {
        if (this === guardedWindowOpen) {
          return 'function open() { [native code] }';
        }
        return origFnToString.apply(this, arguments);
      };
    } catch (e) {}

    aegisLog('window.open hook armed with video control & download protection.');
  } catch (err) {
    console.warn('[AegisStream] Could not hook window.open:', err);
  }

  // --- 2. Neutralize Anchor Href Tampering & target="_blank" Abuse ---
  try {
    const targetDescriptor = Object.getOwnPropertyDescriptor(HTMLAnchorElement.prototype, 'target');
    if (targetDescriptor && targetDescriptor.set) {
      const originalTargetSet = targetDescriptor.set;
      Object.defineProperty(HTMLAnchorElement.prototype, 'target', {
        configurable: true,
        enumerable: true,
        get: targetDescriptor.get,
        set: function (val) {
          const href = this.getAttribute('href') || this.href;
          if (val === '_blank' && isLegitimateDestination(href) && !isDownloadTarget(this, href)) {
            return originalTargetSet.call(this, '_self');
          }
          return originalTargetSet.call(this, val);
        }
      });
    }

    const originalSetAttribute = Element.prototype.setAttribute;
    Element.prototype.setAttribute = function (name, value) {
      const lowerName = (name || '').toLowerCase();
      if (this instanceof HTMLScriptElement && lowerName === 'src' && isBlockedScriptUrl(value, this)) {
        neutralizeScriptElement(this, value);
        return;
      }
      if (this instanceof HTMLAnchorElement) {
        if (lowerName === 'target' && value === '_blank') {
          const href = this.getAttribute('href') || this.href;
          if (isLegitimateDestination(href) && !isDownloadTarget(this, href)) {
            return originalSetAttribute.call(this, name, '_self');
          }
        }
        if (lowerName === 'href' && isAdUrl(value)) {
          aegisLog('Blocked ad URL href assignment on anchor:', value);
          notifyIsolated('POPUP_NEUTRALIZED', { reason: 'anchor_href_tamper', url: value });
          return;
        }
      }
      return originalSetAttribute.apply(this, arguments);
    };
  } catch (e) {}

  // --- 3. Neutralize Programmatic Anchor Click & Synthetic Dispatch Hijacking ---
  const originalAnchorClick = HTMLAnchorElement.prototype.click;
  function guardedAnchorClick() {
    const href = (this.getAttribute('href') || this.href || '').toString();
    const target = this.getAttribute('target') || this.target;

    const isDetached = !document.body || !document.body.contains(this);
    const isAd = isAdUrl(href);
    const isExternalTrap = !isLegitimateDestination(href);

    if (isAd || isExternalTrap || (isDetached && target === '_blank')) {
      aegisLog('Neutralized deceptive programmatic anchor click:', { href, target, isDetached });
      notifyIsolated('POPUP_NEUTRALIZED', { reason: 'programmatic_anchor_click', href });
      return;
    }

    if (target === '_blank' && isLegitimateDestination(href) && !isDownloadTarget(this, href)) {
      this.target = '_self';
    }

    return originalAnchorClick.apply(this, arguments);
  }
  HTMLAnchorElement.prototype.click = guardedAnchorClick;

  try {
    const origDispatchEvent = EventTarget.prototype.dispatchEvent;
    EventTarget.prototype.dispatchEvent = function (event) {
      if (this instanceof HTMLAnchorElement && event && event.type === 'click') {
        const href = (this.getAttribute('href') || this.href || '').toString();
        const isDetached = !document.body || !document.body.contains(this);
        if (isAdUrl(href) || (!isLegitimateDestination(href) && isDetached)) {
          aegisLog('Neutralized synthetic anchor click dispatchEvent:', href);
          notifyIsolated('POPUP_NEUTRALIZED', { reason: 'synthetic_anchor_dispatch', href });
          return false;
        }
      }
      return origDispatchEvent.apply(this, arguments);
    };
  } catch (e) {}

  // --- 4. Neutralize Form Submit & requestSubmit Traps ---
  function handleFormSubmitAttempt(formEl, origFn, args) {
    const action = (formEl.getAttribute('action') || formEl.action || '').toString();
    const target = (formEl.getAttribute('target') || formEl.target || '').toString();

    if (isAdUrl(action) || !isLegitimateDestination(action)) {
      aegisLog('Neutralized deceptive form submit:', { action, target });
      notifyIsolated('POPUP_NEUTRALIZED', { reason: 'form_submit', url: action });
      return;
    }

    if (target === '_blank') {
      formEl.target = '_self';
    }

    return origFn.apply(formEl, args);
  }

  let guardedFormSubmit = null;
  let guardedFormRequestSubmit = null;

  try {
    const originalFormSubmit = HTMLFormElement.prototype.submit;
    guardedFormSubmit = function () {
      return handleFormSubmitAttempt(this, originalFormSubmit, arguments);
    };
    HTMLFormElement.prototype.submit = guardedFormSubmit;

    if (typeof HTMLFormElement.prototype.requestSubmit === 'function') {
      const originalRequestSubmit = HTMLFormElement.prototype.requestSubmit;
      guardedFormRequestSubmit = function () {
        return handleFormSubmitAttempt(this, originalRequestSubmit, arguments);
      };
      HTMLFormElement.prototype.requestSubmit = guardedFormRequestSubmit;
    }
  } catch (e) {}

  // --- 4b. Harden Same-Origin Dynamic Iframes (about:blank bypass protection) ---
  function hardenIframeWindow(win) {
    if (!win) return;
    try {
      if (win.__aegis_iframe_hardened__) return;
      win.__aegis_iframe_hardened__ = true;
      win.open = guardedWindowOpen;
      if (win.HTMLFormElement && win.HTMLFormElement.prototype) {
        if (guardedFormSubmit) win.HTMLFormElement.prototype.submit = guardedFormSubmit;
        if (guardedFormRequestSubmit) win.HTMLFormElement.prototype.requestSubmit = guardedFormRequestSubmit;
      }
      if (win.HTMLAnchorElement && win.HTMLAnchorElement.prototype) {
        win.HTMLAnchorElement.prototype.click = guardedAnchorClick;
      }
    } catch (e) {}
  }

  try {
    const iframeCwDesc = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow');
    if (iframeCwDesc && iframeCwDesc.get) {
      const origCwGet = iframeCwDesc.get;
      Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', {
        configurable: true,
        enumerable: true,
        get: function () {
          const win = origCwGet.call(this);
          hardenIframeWindow(win);
          return win;
        }
      });
    }

    const iframeCdDesc = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentDocument');
    if (iframeCdDesc && iframeCdDesc.get) {
      const origCdGet = iframeCdDesc.get;
      Object.defineProperty(HTMLIFrameElement.prototype, 'contentDocument', {
        configurable: true,
        enumerable: true,
        get: function () {
          const doc = origCdGet.call(this);
          try {
            if (doc && doc.defaultView) hardenIframeWindow(doc.defaultView);
          } catch (e) {}
          return doc;
        }
      });
    }
  } catch (e) {}

  // --- 5. Wrap EventTarget.prototype.addEventListener to Filter Click-Jacking ---
  const originalAddEventListener = EventTarget.prototype.addEventListener;
  const CLICK_EVENTS = ['click', 'mousedown', 'pointerdown', 'mouseup', 'pointerup', 'touchstart', 'touchend', 'gotpointercapture'];

  EventTarget.prototype.addEventListener = function (type, listener, options) {
    if (typeof listener !== 'function') {
      try {
        return originalAddEventListener.apply(this, arguments);
      } catch (err) {
        return;
      }
    }

    const eventName = (type || '').toLowerCase();

    if (eventName === 'unload') {
      return;
    }

    const isClickEvent = CLICK_EVENTS.includes(eventName);
    const isGlobalOrAnchorTarget = (
      this === window ||
      this === document ||
      this === document.documentElement ||
      this === document.body ||
      this instanceof HTMLAnchorElement
    );

    if (isClickEvent && isGlobalOrAnchorTarget) {
      if (isAdScript(listener)) {
        aegisLog('Dropped malicious click-jacking event listener:', { event: type });
        notifyIsolated('LISTENER_BLOCKED', { event: type });
        return;
      }

      const wrappedListener = function (e) {
        try {
          return listener.apply(this, arguments);
        } catch (err) {
          aegisLog('Suppressed error in click listener:', err.message);
        }
      };

      try {
        return originalAddEventListener.call(this, type, wrappedListener, options);
      } catch (err) {
        return;
      }
    }

    try {
      return originalAddEventListener.apply(this, arguments);
    } catch (err) {
      return;
    }
  };

  try {
    const originalRemoveEventListener = EventTarget.prototype.removeEventListener;
    EventTarget.prototype.removeEventListener = function (type, listener, options) {
      const eventName = (type || '').toLowerCase();
      if (eventName === 'unload') {
        return;
      }
      try {
        return originalRemoveEventListener.apply(this, arguments);
      } catch (err) {
        return;
      }
    };
  } catch (e) {}

  // --- 6. Prevent Same-Tab Location Hijacking (assign/replace + Navigation API) ---
  try {
    const originalLocationAssign = window.location.assign;
    if (typeof originalLocationAssign === 'function') {
      window.location.assign = function (url) {
        if (isAdUrl(url) || !isLegitimateDestination(url) || isVideoActionRecent) {
          aegisLog('Neutralized location.assign ad redirect:', url);
          notifyIsolated('POPUP_NEUTRALIZED', { reason: 'location_assign', url });
          return;
        }
        return originalLocationAssign.apply(window.location, arguments);
      };
    }

    const originalLocationReplace = window.location.replace;
    if (typeof originalLocationReplace === 'function') {
      window.location.replace = function (url) {
        if (isAdUrl(url) || !isLegitimateDestination(url) || isVideoActionRecent) {
          aegisLog('Neutralized location.replace ad redirect:', url);
          notifyIsolated('POPUP_NEUTRALIZED', { reason: 'location_replace', url });
          return;
        }
        return originalLocationReplace.apply(window.location, arguments);
      };
    }

    if (window.navigation && typeof window.navigation.addEventListener === 'function') {
      window.navigation.addEventListener('navigate', function (event) {
        try {
          if (!event.cancelable || !event.destination || !event.destination.url) return;
          const destUrl = event.destination.url;

          if (isAdUrl(destUrl) || isVideoActionRecent) {
            aegisLog('Navigation API blocked ad/video redirect:', destUrl);
            event.preventDefault();
            notifyIsolated('POPUP_NEUTRALIZED', { reason: 'navigation_api_ad', url: destUrl });
            return;
          }

          if (!isLegitimateDestination(destUrl)) {
            const recentMatch = (Date.now() - activeClickTime < 1500) && activeClickAnchorHref === destUrl;
            if (!recentMatch) {
              aegisLog('Navigation API blocked unauthorized redirect:', destUrl);
              event.preventDefault();
              notifyIsolated('POPUP_NEUTRALIZED', { reason: 'navigation_api_redirect', url: destUrl });
            }
          }
        } catch (err) {}
      });
    }
  } catch (e) {}

  // Suppress abusive unload & onbeforeunload traps
  try {
    let beforeUnloadHandler = null;
    Object.defineProperty(window, 'onbeforeunload', {
      configurable: true,
      get() { return beforeUnloadHandler; },
      set(fn) {
        if (typeof fn === 'function' && isAdScript(fn)) {
          return;
        }
        beforeUnloadHandler = fn;
      }
    });

    Object.defineProperty(window, 'onunload', {
      configurable: true,
      get() { return null; },
      set() {}
    });
  } catch (e) {}

  aegisLog('AegisStream MAIN-world shield armed.');
})();
