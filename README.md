<div align="center">
  <img src="public/developer-kundan.jpg" width="112" height="112" style="border-radius:50%" alt="P. Kundan Choudhary" />
  <h1>🎵 Muzic — Music Should Be Free For Everyone</h1>
  <p><strong>An open-source, zero-account, ad-free Spotify alternative built to give listeners an upgraded Spotify Premium experience — unlocked for everyone.</strong></p>

  <p>
    <a href="https://github.com/kundhanchowdary-ui/Muzic/releases/latest/download/Muzic-universal.apk"><img src="https://img.shields.io/badge/Android%20APK-Direct%20Download-84EE00?style=for-the-badge&logo=android&logoColor=071A06" alt="Download Android APK" /></a>
    <a href="https://github.com/kundhanchowdary-ui/Muzic/actions/workflows/build-apk.yml"><img src="https://img.shields.io/badge/GitHub%20Actions-Auto%20APK%20Build-CBE9FF?style=for-the-badge&logo=githubactions&logoColor=0A2540" alt="GitHub Actions APK Build" /></a>
    <img src="https://img.shields.io/badge/License-GNU%20GPL%20v3.0-0A2540?style=for-the-badge" alt="GPL v3.0" />
    <img src="https://img.shields.io/badge/Account-None%20Required-84EE00?style=for-the-badge" alt="Zero Account Required" />
  </p>
</div>

---

## 💡 Why Muzic Exists

> *"Music isn't a luxury tier — it fuels our focus, our workouts, our late-night study sessions, and our best days. Great music belongs to everyone, without paywalls, unskippable ads, or forced sign-ups."*

**Muzic** is created and maintained by **P. Kundan Choudhary** — an **AI Developer** and **Fitness Enthusiast** (creator of **FAH** and **Study Buddy**). Built with a clear philosophy of clean engineering and accessible AI personalization, Muzic delivers **everything users love in Spotify Premium — and goes even further** — inside a luminous **Light Sky Blue & Electric Lime Green** mobile interface:

- **Zero Mandatory Account:** Open the app and press Play immediately. No sign-up walls, no subscriptions, no intrusive ads.
- **No Manual Uploads — Always Live:** Trending playlists, global top albums, artist catalogs, new releases, and synced lyrics update automatically from live upstream music catalogs.
- **Old-School Rotating Turntable Player + Spotify Premium Flow:** When you open a track, a classic circular vinyl turntable spins with a pivoting tonearm needle — and right below the controls you get **Live Synced Lyrics**, **More by the Same Artist**, and **Similar Songs You Might Like**.

---

## 📱 Visual Preview of Muzic (`Light Sky Blue × Electric Lime`)

<div align="center">
  <table>
    <tr>
      <td align="center"><img src="docs/screenshots/home-daylist.svg" width="190" alt="Muzic Home & Daylist UI" /><br/><sub><b>Personalized Daylist & Charts</b></sub></td>
      <td align="center"><img src="docs/screenshots/turntable-player.svg" width="190" alt="Circular Vinyl Turntable Player & Inline Lyrics" /><br/><sub><b>Rotating Turntable & Inline Lyrics</b></sub></td>
      <td align="center"><img src="docs/screenshots/equalizer-studio.svg" width="190" alt="Interactive 5-Band Equalizer & Spatial DSP" /><br/><sub><b>5-Band EQ & Spatial DSP</b></sub></td>
      <td align="center"><img src="docs/screenshots/about-developer.svg" width="190" alt="Developer Bio & Legal Protections" /><br/><sub><b>Developer Profile & Legal Safety</b></sub></td>
    </tr>
  </table>
</div>

---

## 🚀 Muzic vs. Spotify Premium

| Feature | Spotify Free | Spotify Premium | **Muzic (Open Source)** |
|---|---|---|---|
| **Account Required** | Mandatory | Mandatory | **None — Instant Play** |
| **Ad-Free Streaming & Unlimited Skips** | ❌ Ads + Skip Cap | ✅ Paid | **✅ 100% Free** |
| **Smart Daylist & Non-Overlapping Daily Mixes** | Basic | ✅ | **✅ Learns skips, completions, languages & genres** |
| **New-User Onboarding Quiz** | ✅ | ✅ | **✅ Picks languages, genres & artists on first open** |
| **Spotify / Apple / YouTube Account Import** | — | — | **✅ `sp_dc` cookie, OAuth, URL, & Exportify CSV** |
| **Now Playing + Inline Lyrics + Same Artist + Similar Songs** | ✅ Limited Lyrics | ✅ | **✅ Spinning Vinyl Turntable + All Below Controls** |
| **Offline Track Downloads** | ❌ | ✅ Encrypted | **✅ Offline Cache + Audio Download** |
| **Real-Time 5-Band EQ, Slowed+Vibe, Nightcore & 8D** | Basic EQ | Basic EQ | **✅ Built-in Web Audio & Native Android DSP** |
| **50,000+ Live Global Radio Stations** | ❌ | ❌ | **✅ Included** |

---

## 📥 Download & Install Instructions

### 1. Android APK (Direct Download from GitHub)
Every push to `main` automatically builds and publishes an installable universal APK via [`.github/workflows/build-apk.yml`](.github/workflows/build-apk.yml) (`-PuniversalOnly=true :app:assembleDebug`):
1. **Direct 1-Tap Download (Recommended on Phone):** Tap [**Download Muzic-universal.apk**](https://github.com/kundhanchowdary-ui/Muzic/releases/latest/download/Muzic-universal.apk) to download the full app directly onto your Android phone (or open [**Latest Release (`v1.0.0`)**](https://github.com/kundhanchowdary-ui/Muzic/releases/latest)).
2. **Backup CI Artifacts:** You can also open [**Actions → Build Muzic Android APK**](https://github.com/kundhanchowdary-ui/Muzic/actions/workflows/build-apk.yml), click the latest green run, and download the **`Muzic-Android-APKs`** bundle.
3. Tap the `.apk` file on your Android phone and allow **Install unknown apps** if prompted.

### 2. iPhone / iPad (`mobile/ios/`)
- **Sideload Native IPA:** Use [SideStore](https://sidestore.io/) or [AltStore](https://altstore.io/) with the SwiftUI sources in [`mobile/ios/`](mobile/ios/).
- **Instant Web App:** Open Muzic in Safari and tap **Share → Add to Home Screen** for a full-screen mobile app experience.

### 3. Run Locally (`localhost:4173`)
```bash
npm install
npm run dev
```
Open **`http://localhost:4173`** in your mobile or desktop browser.

```bash
# Verify unit, integration, e2e tests & TypeScript build
npm test
npm run build
```

---

## 🎧 How to Use & How to Sync Your Spotify Account

1. **First-Launch Personalization:** On first open, pick your favorite **Languages**, **Genres**, and **Artists** so your Daylist, Genre Mixes, Language Radar, and Quick Picks start tailored to you with zero duplicate tracks across mixes.
2. **Optional Spotify Account Sync (Keep Zero API Keys):**
   - Tap **Sync Spotify** on Home (or **Library → Sign In / Sync**).
   - **Option A (`sp_dc` Session Cookie — No API Key Required):** Sign in at `open.spotify.com`, open browser DevTools (`F12`) → **Application → Cookies → open.spotify.com**, copy the `sp_dc` value, and paste it into Muzic to import your Liked Songs and Playlists locally.
   - **Option B (Official Spotify OAuth):** Add `SPOTIFY_CLIENT_ID` & `SPOTIFY_CLIENT_SECRET` in `.env` (see `.env.example`) for one-tap redirect sync.
   - **Option C (Links or Exportify CSV):** Paste any Spotify, Apple Music, Deezer, or YouTube Music playlist/track URL, or upload an Exportify `.csv` backup.
3. **Enjoy the Old-School Turntable Player:** Tap any track to open the circular rotating vinyl disc player, scroll right below controls for synced tap-to-seek lyrics, more songs by the artist, and similar song recommendations, or tune **Settings** for 5-band EQ, Slowed+Vibe, Nightcore, and 8D Spatial mode.

---

## 🛡️ Legal Safety, Copyright & Disclaimer

- **Zero Media Hosting:** Muzic hosts **zero** copyrighted audio files on developer servers. It functions strictly as a client-side organizer and passthrough player referencing public upstream catalogs.
- **No DRM Circumvention:** Muzic never bypasses encrypted commercial DRM. Optional user tokens (`sp_dc`, playlists, CSVs) remain strictly in your local browser/device.
- **Independent & Non-Affiliated (GPL-3.0 "AS IS"):** Maintained independently by **P. Kundan Choudhary** and **not** affiliated with Spotify AB, Apple Inc., Google LLC / YouTube, Deezer, or JioSaavn. Provided "AS IS" under **GNU GPL v3.0** without warranty; upstream media notices should be directed to the respective upstream hosting platform. See [`docs/04-legal/legal-and-licensing.md`](docs/04-legal/legal-and-licensing.md).

---

<p align="center">
  <sub>Licensed under GNU GPL v3.0 · Maintained by <b>P. Kundan Choudhary</b> · Legal &amp; Third-Party Attributions (<a href="THIRD_PARTY_NOTICES.md">THIRD_PARTY_NOTICES.md</a>): built with open-source contributions from OpenTune/NepTune (GPL-3.0), Spotifusion (GPL-3.0), Freyr-JS (Apache-2.0), LRCLIB (MIT), NewPipeExtractor (GPL-3.0), BitChord, and Radio Browser.</sub>
</p>
