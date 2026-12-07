<p align="center">
  <img src="assets/banner.jpg" alt="AegisStream Banner" width="100%">
</p>

# AegisStream — Streaming Ad & Redirect Shield

A lightweight **Manifest V3** Chrome extension built to stop aggressive pop-ups, click-anywhere tab redirects, invisible click overlays, and floating ad banners on ad-heavy anime streaming sites—while keeping video players and download links working smoothly.

---

## ✨ What It Does

- **Stops Click-Anywhere Redirects**: Blocks sneaky `window.open`, hidden `about:blank` iframe bypasses, dynamic `<form target="_blank">` traps, and unauthorized same-tab redirects.
- **Zaps Invisible Overlays & Floating Ads**: Automatically detects and removes full-screen transparent click traps and floating corner banners.
- **Auto-Handles Changing Domains**: Supports wildcard domain patterns (like `*://*.rareanimes.*/*` and `*://*.animetoonhindi.*/*`), so protection keeps working even when a site changes its domain extension (`.com`, `.fans`, `.foo`, `.mov`, etc.).
- **Protects Video Controls & Downloads**: Keeps Play, Pause, Mute, Volume, and direct download buttons working without triggering pop-ups.
- **Live Counter & Custom Sites**: Shows blocked threats in the extension badge and lets you add any custom site or wildcard domain from the popup.

---

## 🛠️ How to Install & Use

1. **Download this repository**
   - Click **Code → Download ZIP** on GitHub and extract the folder (or clone it with `git clone`).
2. **Open Chrome Extensions**
   - Go to `chrome://extensions/` in Chrome (works on Brave, Edge, and Vivaldi too).
3. **Enable Developer Mode**
   - Turn on the **Developer mode** toggle in the top-right corner.
4. **Load the Extension**
   - Click **Load unpacked** and select the extracted project folder.
5. **Browse Normally**
   - Protection is active immediately on supported streaming sites (`rareanimes.*`, `animetoonhindi.*`, `razorshell.*`, etc.).
   - To protect a new site, open that site, click the **AegisStream** icon in your toolbar, and click **Add Current Domain** (or type a pattern like `mysite.*` in the custom input).

---

## 📁 Project Structure

- `manifest.json` — Extension configuration (Manifest V3)
- `background.js` — Network-level ad blocking (DNR) & dynamic domain registration
- `scripts/` — Page protection scripts (`inject-main.js`, `content-isolated.js`, `helper-rules.js`)
- `styles/zap.css` — CSS rules to hide overlays and ad iframes
- `popup/` — Extension popup UI & domain manager<p align="center">
  <img src="assets/banner.jpg" alt="AegisStream Banner" width="100%">
</p>

# AegisStream — Streaming Ad & Redirect Shield

A lightweight **Manifest V3** Chrome extension built to stop aggressive pop-ups, click-anywhere tab redirects, invisible click overlays, and floating ad banners on ad-heavy anime streaming sites—while keeping video players and download links working smoothly.

---

## ✨ What It Does

- **Stops Click-Anywhere Redirects**: Blocks sneaky `window.open`, hidden `about:blank` iframe bypasses, dynamic `<form target="_blank">` traps, and unauthorized same-tab redirects.
- **Zaps Invisible Overlays & Floating Ads**: Automatically detects and removes full-screen transparent click traps and floating corner banners.
- **Auto-Handles Changing Domains**: Supports wildcard domain patterns (like `*://*.rareanimes.*/*` and `*://*.animetoonhindi.*/*`), so protection keeps working even when a site changes its domain extension (`.com`, `.fans`, `.foo`, `.mov`, etc.).
- **Protects Video Controls & Downloads**: Keeps Play, Pause, Mute, Volume, and direct download buttons working without triggering pop-ups.
- **Live Counter & Custom Sites**: Shows blocked threats in the extension badge and lets you add any custom site or wildcard domain from the popup.

---

## 🛠️ How to Install & Use

1. **Download this repository**
   - Click **Code → Download ZIP** on GitHub and extract the folder (or clone it with `git clone`).
2. **Open Chrome Extensions**
   - Go to `chrome://extensions/` in Chrome (works on Brave, Edge, and Vivaldi too).
3. **Enable Developer Mode**
   - Turn on the **Developer mode** toggle in the top-right corner.
4. **Load the Extension**
   - Click **Load unpacked** and select the extracted project folder.
5. **Browse Normally**
   - Protection is active immediately on supported streaming sites (`rareanimes.*`, `animetoonhindi.*`, `razorshell.*`, etc.).
   - To protect a new site, open that site, click the **AegisStream** icon in your toolbar, and click **Add Current Domain** (or type a pattern like `mysite.*` in the custom input).

---

## 📁 Project Structure

- `manifest.json` — Extension configuration (Manifest V3)
- `background.js` — Network-level ad blocking (DNR) & dynamic domain registration
- `scripts/` — Page protection scripts (`inject-main.js`, `content-isolated.js`, `helper-rules.js`)
- `styles/zap.css` — CSS rules to hide overlays and ad iframes
- `popup/` — Extension popup UI & domain manager
