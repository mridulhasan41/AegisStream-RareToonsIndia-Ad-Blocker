# AegisStream - Streaming Ad & Redirect Shield (Manifest V3)

An advanced Manifest V3 Chrome extension engineered to neutralize aggressive redirects, invisible click overlays, and roaming floating banners on ad-heavy anime streaming and link-shortener sites.

---

## 🚀 Key Architectural Capabilities

### 1. Dynamic Declarative Script Registration
- **Default Targets**: Pre-configured out of the box for `*://*.rareanimes.mov/*`, `*://*.codedew.com/*`, and embedded player domains (`*://*.razorshell.space/*`, `*://*.streamtape.com/*`, `*://*.mp4upload.com/*`, `*://*.filemoon.sx/*`, `*://*.streamwish.to/*`, `*://*.vidmoly.to/*`, `*://*.doodstream.com/*`).
- **Dynamic Registration**: Powered by `chrome.scripting.registerContentScripts` and synchronized with `chrome.storage.sync`.
- **Custom Targets**: Add any new streaming site or link protector dynamically with one click from the popup or via custom match patterns without reloading the extension.

### 2. Multi-Step Link Generator Protection (`codedew.com/zipper/`)
- **Safe Step Progression**: Protects `Continue to Link Generation →` (`#goBtn`) action buttons using `href="javascript:void(0);"` and `data-href` attributes, allowing the page's 3-step generation timer and navigation to proceed without interruption.
- **Monetag Dynamic Iframe Neutralizer**: Closes Monetag's `BD()` evasion technique by intercepting `HTMLIFrameElement.prototype.contentWindow`, preventing ad networks from spawning hidden iframes to obtain unhooked `open` calls.
- **Form Submit Hijack Shield**: Neutralizes Monetag's `Mk()` dynamic `<form target="_blank">` submissions while allowing legitimate internal POST forms (`#landing` on `ziptron.php`).
- **Declarative Net Request (DNR) Ad Blocker**: Blocks known rotating ad network domains (`sidhebreaths.com`, `cozieswarned.com`, `ferthhagboat.com`, `llvpn.com`, etc.) at the network level before any ad code can execute.

### 3. MAIN-World Context Execution (`scripts/inject-main.js`)
- Runs at `document_start` directly inside the page's execution environment (`world: "MAIN"`).
- **`window.open` Neutralizer & Native Code Spoofing**: Intercepts unrequested popups, tabunder traps, and popunder calls. Returns a non-crashing dummy Window proxy. Spoofs `Function.prototype.toString` to return native code signatures, defeating Monetag anti-adblock detection.
- **Anchor Click Filter**: Hooks `HTMLAnchorElement.prototype.click` to block in-memory detached or dynamically appended anchor tags designed to trigger stealth popups.
- **`EventTarget.prototype.addEventListener` Shield**: Inspects and filters blanket click-jacking listeners attached to `window`, `document`, and `body` by known obfuscated ad networks.
- **Unload Modal Lock Suppression**: Suppresses deceptive `onbeforeunload` alerts that attempt to trap users on the page.

### 4. Isolated Content Script & Capture-Phase Interceptor (`scripts/content-isolated.js`)
- Runs at `document_start` in `world: "ISOLATED"`.
- **Capture-Phase Click Neutralizer (`window.addEventListener('click', ..., true)`)**:
  - Traps `click`, `mousedown`, and `pointerdown` events in the capture phase before page handlers can receive them.
  - Automatically identifies full-viewport transparent overlay `<div>` and `<a>` elements designed to hijack first-click interactions.
  - Instantly invokes `e.stopPropagation()`, `e.stopImmediatePropagation()`, `e.preventDefault()`, and purges the overlay from the DOM.
  - If an overlay was obscuring the video player, forwards the user interaction directly to the underlying video element so video playback starts smoothly on the first click.

### 5. Persistent MutationObserver & Automated CSS Element Zapping (`styles/zap.css`)
- Continuous DOM observer actively scans `document.documentElement` for rogue DOM additions and attribute modifications.
- Eradicates floating, bouncing, and drifting rectangular ad boxes across screen corners (e.g., high z-index, corner coordinates, deceptive close `[X]` buttons, or embedded ad iframes).
- Applies automated CSS zapping:
  ```css
  display: none !important;
  pointer-events: none !important;
  opacity: 0 !important;
  visibility: hidden !important;
  width: 0 !important;
  height: 0 !important;
  ```
- **Strict Video & Download Safeguards**:
  - Explicit whitelist preserves native HTML5 video controls, video player wrappers (`.jwplayer`, `.video-js`, `.plyr`, `#player`), embedded streaming players (Streamtape, DoodStream, MP4Upload, Filemoon, Mega), and legitimate download buttons (`#download`, `.btn-download`, `.btn-success`) on `codedew.com` and `rareanimes.mov`.

### 6. Modern Minimalist Cyber-Shield Popup UI (`popup/`)
- Dark glassmorphic aesthetic built with curated typography (Outfit & JetBrains Mono).
- **Real-Time Threat Metrics**: Counters for Overlays Zapped, Popups Trapped, and Banners Purged.
- **"Add Current Domain" Button**: Auto-detects the active tab domain and adds it to the protected list with one click.
- **Custom Pattern Input**: Supports entering plain domains (e.g. `animepahe.ru`) which are automatically converted to Chrome match patterns (`*://*.animepahe.ru/*`).
- **Active Targets List**: Live view of registered target domains with individual delete controls and "Restore Defaults" option.
- **Live Tab Badge**: Extension icon displays a real-time count of threats blocked on the active tab.

---

## 📁 File Structure

```
d:\Downloads\Raretoon ad Blocker/
├── manifest.json              # Chrome Manifest V3 configuration
├── background.js              # Service worker managing dynamic content scripts & stats
├── scripts/
│   ├── inject-main.js         # MAIN-world script hooking window.open & addEventListener
│   ├── content-isolated.js    # ISOLATED-world script with capture interceptor & MutationObserver
│   └── helper-rules.js        # Shared signatures, ad networks, and safeguard whitelists
├── styles/
│   └── zap.css                # Automated declarative high-priority CSS zapping rules
├── popup/
│   ├── popup.html             # Cyber-shield glassmorphic popup markup
│   ├── popup.css              # Styling, animations, and micro-interactions
│   └── popup.js               # Dynamic target manager and stats controller
├── icons/
│   ├── icon16.png
│   ├── icon32.png
│   ├── icon48.png
│   └── icon128.png
├── test/
│   └── test-harness.html      # Interactive test suite simulating streaming traps & video players
└── README.md                  # Documentation and verification guide
```

---

## 🛠️ Installation Instructions

1. Open **Google Chrome** (or any Chromium browser such as Brave, Edge, or Vivaldi).
2. Navigate to `chrome://extensions/`.
3. In the top right corner, enable **Developer mode** toggle.
4. Click **Load unpacked** in the top left.
5. Select the project directory:
   ```
   D:\Downloads\Raretoon ad Blocker
   ```
6. The **AegisStream** extension is now active and protecting `*://*.rareanimes.mov/*` and `*://*.codedew.com/*` by default!

---

## 🧪 Verification & Testing

To test the extension's behavior in a safe, controlled environment:
1. Open `test/test-harness.html` in Chrome:
   ```
   file:///D:/Downloads/Raretoon%20ad%20Blocker/test/test-harness.html
   ```
2. Click the extension icon in the toolbar, select **Add Current Domain** (or add `file:///*` if testing local files).
3. Test each interactive simulation:
   - **Spawn Invisible Overlay Trap**: Verifies that transparent full-viewport overlays are intercepted and zapped.
   - **Trigger window.open Popunder**: Verifies that arbitrary ad popups are trapped.
   - **Attach Malicious Global Listener**: Verifies that click-jacking handlers are dropped.
   - **Spawn Drifting Corner Ad Box**: Verifies that floating banners with fake close buttons are eliminated.
   - **Video Player & Download Safeguards**: Verifies that native video playback controls and download buttons remain completely functional.
