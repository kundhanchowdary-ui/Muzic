export const APP_CONFIG = {
  appName: 'Muzic',
  tagline: 'Ad-Free Open-Source Music — Zero Account Required',
  version: '1.0.0-fusion',
  developer: 'P. Kundan Choudhary',
  license: 'GNU GPL v3.0',
  mergedRepos: [
    {
      name: 'OpenTune (NepTune)',
      license: 'GPL-3.0',
      role: 'Zero-account YouTube Music engine, Daylist, TasteModel ML, 15-band EQ, 8D/Remix DSP, Radio Browser, Listen Together, Android/iOS/Desktop core',
    },
    {
      name: 'Spotifusion',
      license: 'GPL-3.0',
      role: '1:1 Spotify dark/emerald UX patterns, swipe-to-pin library, Queue Editor, Find-in-Playlist, TrackMatcher accuracy scoring, BitChord offline downloader architecture',
    },
    {
      name: 'Freyr (freyr-js)',
      license: 'Apache-2.0',
      role: 'Multi-service URL & metadata engine across Spotify, Apple Music, Deezer, and YouTube Music with genre/ISRC resolution',
    },
  ],
  platforms: {
    android: 'Native APK (OpenTune + Spotifusion Kotlin/Compose in mobile/android/)',
    ios: 'Native IPA via AltStore/SideStore or Safari Web App (SwiftUI in mobile/ios/)',
    webDesktop: 'Localhost Dashboard + Node/Express Fusion Bridge (src/)',
  },
} as const;
