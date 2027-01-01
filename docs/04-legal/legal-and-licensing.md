# Legal, Licensing, Safety & Copyright Notice

1. **GNU GPL v3.0 & Open-Source Attribution:**
   - **Muzic** is released under the **GNU General Public License v3.0 (GPL-3.0)**.
   - Upstream components carry their original licenses (GPL-3.0 for OpenTune/NepTune, Spotifusion, and NewPipeExtractor; Apache-2.0 for Freyr; MIT for LRCLIB). Full notices are preserved in [THIRD_PARTY_NOTICES.md](../../THIRD_PARTY_NOTICES.md).
2. **No Media Hosting & Passthrough Client Architecture:**
   - Muzic **does not host, store, upload, cache on developer servers, or redistribute copyrighted audio files**.
   - Audio playback, lyrics, and artwork are resolved on-demand by the user's device directly from public upstream endpoints or user-provided URLs/add-ons.
3. **No DRM Circumvention & Privacy-First Token Handling:**
   - Muzic does not decrypt or bypass encrypted commercial DRM streams.
   - Optional account-sync tokens (such as a user-supplied Spotify `sp_dc` cookie or OAuth session) remain strictly in the user's local session/browser and are never transmitted to or stored by the developer.
4. **Independent Non-Affiliation & Trademark Safety:**
   - Muzic is an independent, community open-source project developed by **P. Kundan Choudhary**. It is **not affiliated with, endorsed by, sponsored by, or connected to** Spotify AB, Apple Inc., Google LLC / YouTube, Deezer, JioSaavn, or any record label. All product names, trademarks, and album artwork belong to their respective owners.
5. **No Warranty / Limitation of Liability & DMCA Upstream Guidance:**
   - Per GPL-3.0 Sections 15–16, this software is provided **"AS IS"** without any express or implied warranty.
   - Because Muzic indexes no centralized audio server, copyright or takedown requests regarding any third-party media stream must be directed to the upstream hosting platform.
   - Due to platform Terms of Service restrictions, distribute the Android APK directly via GitHub Releases rather than commercial app stores, and use SideStore/AltStore or Safari PWA on iOS.
