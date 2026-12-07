/**
 * AegisStream Ad & Redirect Shield
 * Core Detection Heuristics, Signatures, Wildcard Domain Matchers, and Safeguards
 * Shared across MAIN world, ISOLATED world, and tests.
 */

(function (global) {
  'use strict';

  const BUILTIN_WILDCARD_BRANDS = [
    'rareanimes',
    'raretoons',
    'raretoonsindia',
    'animetoonhindi',
    'codedew',
    'razorshell'
  ];

  const BUILTIN_WILDCARD_REGEXES = BUILTIN_WILDCARD_BRANDS.map(
    brand => new RegExp(`^(?:[a-z0-9-]+\\.)*${brand}\\.[a-z0-9-]+$`, 'i')
  );

  // High-confidence ad network domains, gateway tokens, and tracker signatures
  const AD_HOST_PATTERNS = [
    'apotomecoria', 'betimemithra',
    'cozieswarned', 'ferthhagboat', 'sidhebreaths', 'llvpn', 'teartfifteen',
    'reTsCc8oevnxo', 'rFKy8H7X09bVyexrx', 'r3NN2VFLTzKi', 'r7e2TJvMTuMoHtrN2',
    '135799', '134893', '10853366',
    'monetag', 'propellerads', 'adsterra', 'popcash', 'popads', 'clickadu',
    'exoclick', 'ad-maven', 'trafficjunky', 'hilltopads', 'highperformancegate',
    'alwingulla', 'servenobid', 'doubleclick', 'googleads', 'googlesyndication',
    'pemsrv', 'deloton', 'adkeeper', 'aniview', 'adtelligent', 'bidvertiser',
    'adnxs', 'zergnet', 'revcontent', 'mgid', 'taboola', 'outbrain',
    'bet365', '1xbet', 'vavada', 'stake.com', 'mostbet', 'parimatch',
    'onclick', 'direct-link', 'zoneid', 'shortener', 'linkvertise',
    'delivery.php', 'deliver.php', 'adx.js', 'syndication', 'creative.js',
    'popunder', 'popover', 'fastclick', 'clk.tradedoubler', 'clksite',
    'onclickads', 'rotator', 'trafficstars', 'traffichunt', 'adbull',
    'shrinkearn', 'droplink', 'hrefli', 'adlock', 'clk.', 'trk.'
  ];

  const SUSPICIOUS_SCRIPT_PATTERNS = [
    'popunder', '_pop', 'pu_', 'punder', 'openWindow', 'createPopup',
    'adsterra', 'clickadu', 'monetag', 'adcash', 'exoclick', 'propeller',
    'highperformancegate', 'ferthhagboat', 'cozieswarned', 'sidhebreaths',
    'apotomecoria', 'betimemithra', '_ui_pref_st', '@@other-clicks',
    'btoa(', 'atob(', '_0x', '_001', 'eval(function(p,a,c,k,e,d)'
  ];

  const LEGITIMATE_PLAYER_HOSTS = [
    'razorshell.space', 'groovy.monster', 'monster', 'streamtape.com',
    'doodstream.com', 'dood.to', 'dood.so', 'dood.la', 'mp4upload.com',
    'filemoon.sx', 'streamwish.to', 'vidmoly.to', 'mega.nz',
    'drive.google.com', 'mediafire.com', 'youtube.com', 'vimeo.com',
    'dailymotion.com', 'streamable.com', 'rareanimes.mov', 'rareanimes.foo',
    'codedew.com', 'animetoonhindi.com', 'telega.one', 't.me', 'discord.gg'
  ];

  // Script CDNs legitimately used by supported streaming sites
  const SAFE_SCRIPT_HOST_SUFFIXES = [
    'cloudflareinsights.com',
    'challenges.cloudflare.com',
    'cdn.vidstack.io',
    'cdn.jsdelivr.net',
    'cdnjs.cloudflare.com',
    'unpkg.com',
    'ajax.googleapis.com',
    'fonts.googleapis.com',
    'code.jquery.com',
    'jwplayer.com',
    'jwpcdn.com',
    's.w.org',
    'wp.com',
    'wordpress.org',
    'gravatar.com',
    'gstatic.com',
    'google.com',
    'recaptcha.net',
    'hcaptcha.com'
  ];

  const SAFE_SELECTOR_LIST = [
    'video',
    'audio',
    'track',
    '.jwplayer',
    '.jw-controls',
    '.jw-controlbar',
    '.jw-icon-playback',
    '.jw-icon-volume',
    '.jw-slider-volume',
    '.jw-slider-time',
    '.jw-display-icon-container',
    '.jw-display-icon-rewind',
    '.jw-media',
    '.vjs-control-bar',
    '.vjs-play-control',
    '.vjs-volume-bar',
    '.vjs-volume-control',
    '.vjs-mute-control',
    '.video-js',
    '.plyr',
    '.plyr__controls',
    '.plyr__control',
    '.plyr__volume',
    'media-player',
    'media-controller',
    '#player',
    '#vplayer',
    '#playerWrapper',
    '#jc-player',
    '.player-container',
    '.player-wrap',
    '#download',
    '.download-btn',
    '.btn-download',
    '.download-button',
    '.btn-success',
    '.dl-btn',
    '.dl-card',
    '.dl-card-mq',
    '.download-options',
    '[download]',
    '[data-dl-url]',
    '[data-dl-engine]',
    'a[href*="/download/"]',
    'a[href*="groovy.monster"]',
    '#goBtn',
    '.btn',
    '[data-href]',
    '#landing',
    'form#landing',
    'form[action*="codedew"]',
    'form[action*="animetoonhindi"]',
    'form[action*="liptron"]',
    'form[action*="ziptron"]',
    'input[type="submit"]',
    'button[type="submit"]',
    'input[type="range"]',
    'a[href*="t.co/"]'
  ];

  const VIDEO_CONTROL_SELECTORS = [
    '.jw-icon-playback', '.jw-icon-volume', '.jw-slider-volume',
    '.jw-slider-time', '.jw-controls', '.jw-controlbar',
    '.jw-display-icon-container', '.jw-display-icon-rewind',
    '.vjs-play-control', '.vjs-volume-bar', '.vjs-volume-control',
    '.vjs-progress-control', '.vjs-control-bar', '.vjs-mute-control',
    '.plyr__control', '.plyr__volume', '.plyr__progress',
    'media-player', 'media-controller', 'media-play-button',
    'media-mute-button', 'media-volume-slider', 'media-time-slider',
    'media-fullscreen-button', 'input[type="range"]',
    '.player-wrap', '#jc-player', '.video-js'
  ];

  const DOWNLOAD_SELECTOR = [
    '.dl-btn',
    '.dl-card',
    '.dl-card-mq',
    '[download]',
    '[data-dl-url]',
    '[data-dl-engine]',
    '#download',
    '.btn-download',
    '.download-button',
    '.download-btn',
    '.download-options',
    'a[href*="/download/"]',
    'a[href*="groovy.monster"]'
  ].join(', ');

  function normalizeHostname(hostname) {
    return String(hostname || '').replace(/^www\./i, '').toLowerCase().trim();
  }

  function isBuiltinWildcardHost(hostname) {
    const host = String(hostname || '').toLowerCase().trim();
    if (!host) return false;
    return BUILTIN_WILDCARD_REGEXES.some(rx => rx.test(host));
  }

  function isSafeSameOrBrandHost(host, currentHostname) {
    const h = normalizeHostname(host);
    const cur = normalizeHostname(currentHostname || (typeof window !== 'undefined' ? window.location.hostname : ''));
    if (!h) return false;
    if (cur && (h === cur || h.endsWith('.' + cur) || cur.endsWith('.' + h))) {
      return true;
    }
    if (isBuiltinWildcardHost(h)) return true;
    return LEGITIMATE_PLAYER_HOSTS.some(safe => h === safe || h.endsWith('.' + safe));
  }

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
    const cleanHost = normalizeHostname(hostname);
    const hostPattern = extractHostPattern(pattern);
    if (!cleanHost || !hostPattern) return false;
    if (hostPattern === '*') return true;

    const escaped = hostPattern
      .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
      .replace(/\\\*/g, '[a-z0-9-]+');
    const rx = new RegExp(`^(?:[a-z0-9-]+\\.)*${escaped}$`, 'i');
    return rx.test(cleanHost);
  }

  function isDownloadLink(el, url) {
    if (typeof url === 'string') {
      const lower = url.toLowerCase();
      if (
        lower.includes('/download/') ||
        lower.includes('groovy.monster') ||
        lower.endsWith('.mp4') ||
        lower.includes('.mp4?') ||
        lower.endsWith('.mkv') ||
        lower.includes('.mkv?') ||
        lower.endsWith('.zip') ||
        lower.includes('.zip?')
      ) {
        return true;
      }
    }
    if (el && typeof Element !== 'undefined' && el instanceof Element) {
      try {
        if (el.matches(DOWNLOAD_SELECTOR) || el.closest(DOWNLOAD_SELECTOR)) {
          return true;
        }
      } catch (e) {}
    }
    return false;
  }

  function isAdUrl(url) {
    if (!url || typeof url !== 'string') return false;
    let lower = url.toLowerCase().trim();

    if (lower.startsWith('//')) {
      lower = 'https:' + lower;
    }

    // Download links and media files are NEVER ad URLs
    if (
      lower.includes('/download/') ||
      lower.includes('groovy.monster') ||
      lower.includes('.mp4') ||
      lower.includes('.mkv') ||
      lower.includes('.zip')
    ) {
      return false;
    }

    // Legitimate in-page action links - MUST NOT be treated as ad URLs
    if (
      lower === 'javascript:void(0)' ||
      lower === 'javascript:void(0);' ||
      lower === 'javascript:;' ||
      lower === 'javascript:' ||
      lower === '#' ||
      lower === ''
    ) {
      return false;
    }

    if (lower === 'about:blank' || lower === 'about:blank#blocked') {
      return true;
    }

    for (const pattern of AD_HOST_PATTERNS) {
      if (lower.includes(pattern.toLowerCase())) {
        return true;
      }
    }

    if (lower.startsWith('http') && (
      lower.includes('?utm_') ||
      lower.includes('&utm_') ||
      lower.includes('zoneid=') ||
      lower.includes('&aid=') ||
      lower.includes('feed=') ||
      lower.includes('clickid=') ||
      lower.includes('&token=') ||
      lower.includes('direct-link')
    )) {
      if (!isSafeSameOrBrandHost(safeHostFromUrl(lower))) {
        return true;
      }
    }

    return false;
  }

  function safeHostFromUrl(url) {
    try {
      const base = (typeof window !== 'undefined' && window.location) ? window.location.href : 'https://localhost/';
      const trimmed = String(url || '').trim();
      const normalized = trimmed.startsWith('//') ? 'https:' + trimmed : trimmed;
      return new URL(normalized, base).hostname.toLowerCase();
    } catch (e) {
      return '';
    }
  }

  function isBlockedScriptUrl(url, scriptEl, currentHostname) {
    if (!url || typeof url !== 'string') return false;
    const trimmed = url.trim();
    if (!trimmed || trimmed.startsWith('blob:') || trimmed.startsWith('data:')) return false;

    if (isAdUrl(trimmed)) return true;

    // Relative script paths (e.g. "assets/js/player.js", "/wp-content/...") are always same-origin
    if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://') && !trimmed.startsWith('//')) {
      return false;
    }

    // Only enforce strict third-party script allowlist on our built-in rotating streaming sites
    const curHost = normalizeHostname(currentHostname || (typeof window !== 'undefined' ? window.location.hostname : ''));
    if (!isBuiltinWildcardHost(curHost)) {
      return false;
    }

    const host = safeHostFromUrl(trimmed);
    if (!host) return false;

    if (isSafeSameOrBrandHost(host, curHost)) {
      return false;
    }

    if (SAFE_SCRIPT_HOST_SUFFIXES.some(suffix => host === suffix || host.endsWith('.' + suffix))) {
      return false;
    }

    // Any unknown external script injected with data-cfasync="false" or 2-letter rotating subdomain on protected streaming sites
    const hasCfAsync = !!(scriptEl && typeof scriptEl.getAttribute === 'function' && scriptEl.getAttribute('data-cfasync') === 'false');
    if (hasCfAsync || /^[a-z]{2,3}\.[a-z0-9-]+\.[a-z]{2,}$/i.test(host)) {
      return true;
    }

    // Unknown third-party script on strict streaming domains
    return true;
  }

  function isLegitimateDestination(url, currentHostname) {
    if (!url || typeof url !== 'string') return true;
    let trimmed = url.trim();

    if (trimmed.startsWith('//')) {
      trimmed = 'https:' + trimmed;
    }

    if (trimmed.startsWith('/') || trimmed.startsWith('#') || trimmed.startsWith('?')) {
      return true;
    }

    const lower = trimmed.toLowerCase();
    if (
      lower.startsWith('javascript:') ||
      lower.startsWith('blob:') ||
      lower.startsWith('mailto:') ||
      lower.startsWith('tel:')
    ) {
      return true;
    }

    if (
      lower.includes('/download/') ||
      lower.includes('groovy.monster') ||
      lower.endsWith('.mp4') ||
      lower.includes('.mp4?') ||
      lower.endsWith('.mkv') ||
      lower.includes('.mkv?') ||
      lower.endsWith('.zip') ||
      lower.includes('.zip?')
    ) {
      return true;
    }

    try {
      const base = (typeof window !== 'undefined' && window.location) ? window.location.href : 'https://localhost/';
      const parsed = new URL(trimmed, base);
      const host = normalizeHostname(parsed.hostname);
      const curHost = normalizeHostname(currentHostname || (typeof window !== 'undefined' ? window.location.hostname : ''));

      if (isSafeSameOrBrandHost(host, curHost)) {
        return true;
      }

      // Allow official/shortened navigational gateways used by rareanimes (e.g. t.co/... on rareanimes.*)
      if (host === 't.co' && curHost.includes('rareanimes')) {
        return true;
      }

      return false;
    } catch (e) {
      return true;
    }
  }

  function isProtectedElement(el) {
    if (!el || typeof Element === 'undefined' || !(el instanceof Element)) return false;

    const tag = el.tagName.toLowerCase();
    if (tag === 'video' || tag === 'audio' || tag === 'track') return true;

    if (el.querySelector('video') || el.closest('video')) return true;

    for (const selector of SAFE_SELECTOR_LIST) {
      try {
        if (el.matches(selector) || el.closest(selector)) {
          return true;
        }
      } catch (e) {}
    }

    if (tag === 'iframe') {
      const src = (el.getAttribute('src') || '').toLowerCase();
      if (isBuiltinWildcardHost(safeHostFromUrl(src)) || LEGITIMATE_PLAYER_HOSTS.some(h => src.includes(h))) {
        return true;
      }
    }

    return false;
  }

  function isVideoPlayerControl(el) {
    if (!el || typeof Element === 'undefined' || !(el instanceof Element)) return false;
    const tag = el.tagName.toLowerCase();
    if (tag === 'video' || tag === 'audio') return true;

    for (const sel of VIDEO_CONTROL_SELECTORS) {
      try {
        if (el.matches(sel) || el.closest(sel)) {
          return true;
        }
      } catch (e) {}
    }

    return false;
  }

  function isClickOverlay(el) {
    if (!el || typeof Element === 'undefined' || !(el instanceof Element)) return false;
    if (isProtectedElement(el)) return false;

    const tag = el.tagName.toLowerCase();
    const style = window.getComputedStyle(el);
    const pos = style.position;
    if (pos !== 'fixed' && pos !== 'absolute') return false;

    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth || document.documentElement.clientWidth;
    const vh = window.innerHeight || document.documentElement.clientHeight;

    const coversLargeArea = (rect.width >= vw * 0.7 && rect.height >= vh * 0.7);
    const coversViewportExact = (Math.abs(rect.width - vw) < 20 && Math.abs(rect.height - vh) < 20);
    if (!coversLargeArea && !coversViewportExact) return false;

    const zIndex = parseInt(style.zIndex, 10);
    const isHighZ = !isNaN(zIndex) && zIndex >= 100;
    const isMaxZ = style.zIndex === '2147483647' || zIndex >= 9999;

    const opacity = parseFloat(style.opacity);
    const bg = style.backgroundColor;
    const isTransparentBg =
      bg === 'transparent' ||
      bg === 'rgba(0, 0, 0, 0)' ||
      opacity <= 0.2;

    const textContent = (el.textContent || '').trim();
    const hasMinimalText = textContent.length < 25;

    if (tag === 'a') {
      const href = (el.getAttribute('href') || '').toLowerCase();
      const isBlankOrAd = (
        href === '#' ||
        href.startsWith('javascript:') ||
        isAdUrl(href) ||
        el.getAttribute('target') === '_blank'
      );
      if (isBlankOrAd && (isHighZ || isMaxZ)) {
        return true;
      }
    }

    return (isHighZ || isMaxZ) && isTransparentBg && hasMinimalText;
  }

  const AegisRules = {
    BUILTIN_WILDCARD_BRANDS,
    AD_HOST_PATTERNS,
    SUSPICIOUS_SCRIPT_PATTERNS,
    LEGITIMATE_PLAYER_HOSTS,
    SAFE_SCRIPT_HOST_SUFFIXES,
    SAFE_SELECTOR_LIST,
    normalizeHostname,
    isBuiltinWildcardHost,
    extractHostPattern,
    matchesTargetPattern,
    isDownloadLink,
    isAdUrl,
    isBlockedScriptUrl,
    isLegitimateDestination,
    isProtectedElement,
    isVideoPlayerControl,
    isClickOverlay
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = AegisRules;
  } else {
    global.__AEGIS_RULES__ = AegisRules;
  }
})(typeof window !== 'undefined' ? window : this);
