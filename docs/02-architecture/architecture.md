# Architecture — 3-Repo Fusion

1. **Web & Local Bridge (`src/`):** Vite + React 19 UI talking to an Express fusion server (`src/services/server/`) that removes browser CORS blockers and runs without any Chrome extension.
2. **Android Native (`mobile/android/`):**
   - `opentune-base/`: Full Kotlin + Jetpack Compose app (zero-account YouTube Music, Daylist, 8D/3D Remix, 15-band EQ, AutoEq, Android TV, Wear OS, Android Auto).
   - `spotifusion-base/`: Spotify-faithful Jetpack Compose UI & BitChord offline downloader module.
3. **iOS Native (`mobile/ios/`):** SwiftUI app (`OpenTune` + `OpenTuneCore`) packaged as `.ipa` for AltStore/SideStore.
4. **Freyr Core (`engines/freyr-core/`):** Reference multi-service metadata & `.m4a` downloader modules.
