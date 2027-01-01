import { Cpu, Dumbbell, Lock, Scale, ShieldCheck, Smartphone, Sparkles, UserCheck } from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import { APK_DOWNLOAD_URL, CURRENT_APP_VERSION } from '../utils/updateCheck';

export function AboutPage() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Developer Hero with Cropped Portrait */}
      <section
        className="mz-card"
        style={{
          padding: 20,
          background: 'linear-gradient(145deg, rgba(255,255,255,0.92), rgba(196,235,255,0.82) 58%, rgba(182,255,104,0.36))',
          borderColor: 'rgba(63,130,0,0.32)',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', marginBottom: 12 }}>
          <img
            src="/developer-kundan.jpg"
            alt="P. Kundan Choudhary"
            style={{
              width: 72,
              height: 72,
              borderRadius: '50%',
              objectFit: 'cover',
              border: '3px solid var(--accent)',
              boxShadow: '0 6px 20px rgba(116, 224, 0, 0.35)',
              flexShrink: 0,
            }}
          />
          <div style={{ minWidth: 0, flex: '1 1 170px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--accent-ink)', fontWeight: 800, fontSize: 11 }}>
              <UserCheck size={14} /> DEVELOPER & MAINTAINER
            </div>
            <h1 style={{ margin: '4px 0 2px', fontSize: 20, fontWeight: 800, overflowWrap: 'anywhere' }}>{APP_CONFIG.developer}</h1>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-muted)' }}>
              AI Developer · Fitness Enthusiast · v{CURRENT_APP_VERSION}
            </div>
          </div>
        </div>

        <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text)', marginBottom: 12, display: 'flex', flexWrap: 'wrap', gap: 7 }}>
          <span style={{ padding: '4px 10px', borderRadius: 99, background: 'rgba(255,255,255,0.82)', border: '1px solid var(--border)' }}>
            <Cpu size={12} style={{ verticalAlign: '-2px', marginRight: 4 }} />AI Systems & Personalization
          </span>
          <span style={{ padding: '4px 10px', borderRadius: 99, background: 'rgba(255,255,255,0.82)', border: '1px solid var(--border)' }}>
            <Dumbbell size={12} style={{ verticalAlign: '-2px', marginRight: 4 }} />Fitness Mindset
          </span>
          <span style={{ padding: '4px 10px', borderRadius: 99, background: 'var(--accent-soft)', border: '1px solid var(--accent-ink-soft)', color: 'var(--accent-contrast)' }}>
            <Sparkles size={12} style={{ verticalAlign: '-2px', marginRight: 4 }} />FAH · Study Buddy · Muzic
          </span>
        </div>

        <p style={{ margin: '0 0 10px', fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.65 }}>
          Hi, I&apos;m <strong>P. Kundan Choudhary</strong> — an AI developer and fitness enthusiast driven by building purposeful, high-craft software that genuinely helps people every day. After building earlier projects including <strong>FAH</strong> and <strong>Study Buddy</strong>, I created <strong>Muzic</strong> to bring intelligent taste discovery, workout-ready energy, and clean distraction-free design together without paywalls or mandatory accounts.
        </p>
        <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.6 }}>
          Built with the discipline of daily training and the rigor of AI engineering, Muzic learns the languages, artists, and genres you genuinely enjoy — so anyone with a phone can enjoy an ad-free, open-source listening experience where music belongs to everyone.
        </p>
      </section>

      {/* About Muzic */}
      <section className="mz-card" style={{ padding: 16 }}>
        <h3 style={{ margin: '0 0 8px', fontSize: 15 }}>About Muzic</h3>
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.65 }}>
          <li><strong>Always Up to Date Automatically:</strong> New songs, top global albums, and trending playlists load live from public music catalogs — zero manual song uploads required.</li>
          <li><strong>Adaptive Personalization:</strong> Starts with your language, genre, and artist choices on day one, or imports Spotify/Apple/YouTube history to build unique non-overlapping Daylists and Mixes.</li>
          <li><strong>Classic Old-Player Feel + Modern DSP:</strong> Spinning vinyl turntable cover, offline downloads, synced lyrics, interactive 5-band Web Audio EQ, Slowed+Vibe, Nightcore, and 8D spatial sound.</li>
        </ul>
      </section>

      {/* Download Android APK via GitHub */}
      <section className="mz-card" style={{ padding: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 14, marginBottom: 8 }}>
          <Smartphone size={16} color="var(--accent-ink)" /> Android APK & Mobile Install
        </div>
        <p style={{ margin: '0 0 12px', fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.6 }}>
          Tap below to download the full installable <code>Muzic-universal.apk</code> directly to your Android phone. iPhone users can sideload via SideStore/AltStore (<code>mobile/ios/</code>) or install via Safari Add to Home Screen.
        </p>
        <a
          href={APK_DOWNLOAD_URL}
          download="Muzic-universal.apk"
          className="mz-pill-btn"
          style={{ width: '100%', textDecoration: 'none' }}
        >
          <Smartphone size={15} /> Download Android APK
        </a>
        <a
          href="https://github.com/kundhanchowdary-ui/Muzic/releases/latest"
          target="_blank"
          rel="noopener noreferrer"
          style={{ display: 'block', marginTop: 8, textAlign: 'center', fontSize: 11.5, color: 'var(--accent-ink)', fontWeight: 700 }}
        >
          View all release files on GitHub
        </a>
      </section>

      {/* Comprehensive Safety, Privacy & Legal Protection */}
      <section className="mz-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: 14 }}>
          <ShieldCheck size={16} color="var(--accent-ink)" /> Legal Safety, Copyright &amp; Disclaimer
        </div>

        <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.6, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div>
            <strong style={{ color: 'var(--text)' }}><Scale size={12} style={{ verticalAlign: '-1px', marginRight: 5 }} />Zero Media Hosting:</strong> Muzic does not host, upload, store on developer servers, or sell any copyrighted audio files. It operates solely as an open-source passthrough client referencing public third-party catalogs.
          </div>
          <div>
            <strong style={{ color: 'var(--text)' }}><Lock size={12} style={{ verticalAlign: '-1px', marginRight: 5 }} />No DRM Bypass &amp; Local Privacy:</strong> Muzic does not circumvent DRM. Optional session tokens (such as Spotify <code>sp_dc</code> cookies or playlists) remain strictly on your local device/browser and are never collected or logged by the developer.
          </div>
          <div>
            <strong style={{ color: 'var(--text)' }}>Independent Non-Affiliation &amp; &ldquo;AS IS&rdquo; Notice:</strong> Muzic is an independent project by P. Kundan Choudhary and is not affiliated with Spotify AB, Apple Inc., Google LLC / YouTube, Deezer, or JioSaavn. All trademarks and artwork belong to their respective owners. Distributed under GNU GPL v3.0 &ldquo;AS IS&rdquo; without warranty; any media rights inquiries should be directed to the respective upstream hosting platform.
          </div>
        </div>
      </section>

      {/* Quiet, small-print third-party credits at the very bottom for legal compliance */}
      <footer style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border)', fontSize: 10.5, color: 'var(--text-subtle)', lineHeight: 1.55, textAlign: 'center' }}>
        Legal &amp; Third-Party Attributions (see THIRD_PARTY_NOTICES.md): Built with open-source components including OpenTune/NepTune (GPL-3.0), Spotifusion (GPL-3.0), Freyr-JS (Apache-2.0), LRCLIB (MIT), NewPipeExtractor (GPL-3.0), BitChord, and Radio Browser.
      </footer>
    </div>
  );
}
