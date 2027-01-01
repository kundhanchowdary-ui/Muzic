import { AudioLines, Plus, RefreshCw, Sliders, Smartphone, Sparkles } from 'lucide-react';
import { useState, type PointerEvent } from 'react';
import { EQ_PRESETS } from '../hooks/useAudioPlayer';
import { api } from '../services/api';
import type { AddonSource, AudioRemixMode, StreamQuality } from '../types/music';
import { APK_DOWNLOAD_URL, CURRENT_APP_VERSION, checkForAppUpdate } from '../utils/updateCheck';

interface SettingsPageProps {
  playerStyle: 'classic' | 'vinyl' | 'halo';
  quality: StreamQuality;
  remix: AudioRemixMode;
  eqGains: number[];
  addons: AddonSource[];
  onSetPlayerStyle: (s: 'classic' | 'vinyl' | 'halo') => void;
  onSetQuality: (q: StreamQuality) => void;
  onSetRemix: (m: AudioRemixMode) => void;
  onSetEq: (gains: number[]) => void;
  onAddAddon: (addon: AddonSource) => void;
  onToggleAddon: (id: string) => void;
  onCustomizeTaste: () => void;
}

const BAND_LABELS = ['60Hz', '230Hz', '910Hz', '3.6kHz', '14kHz'];
const REMIX_MODES: { id: AudioRemixMode; label: string }[] = [
  { id: 'normal', label: 'Original' },
  { id: 'slowed-reverb', label: 'Slowed + Vibe' },
  { id: 'nightcore', label: 'Nightcore' },
  { id: '8d-spatial', label: '8D Spatial' },
  { id: 'bass-boost', label: 'Deep Bass' },
];

export function SettingsPage(props: SettingsPageProps) {
  const [addonUrl, setAddonUrl] = useState('');
  const [addonError, setAddonError] = useState<string | null>(null);
  const [probing, setProbing] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);
  const [updateUrl, setUpdateUrl] = useState<string>(APK_DOWNLOAD_URL);

  const runUpdateCheck = async () => {
    setCheckingUpdate(true);
    setUpdateMsg(null);
    try {
      const res = await checkForAppUpdate();
      setUpdateUrl(res.downloadUrl);
      setUpdateMsg(res.hasUpdate ? `New version v${res.latestVersion} available!` : `You're up to date (v${res.currentVersion}).`);
    } catch {
      setUpdateMsg('Could not check updates right now.');
    } finally {
      setCheckingUpdate(false);
    }
  };

  const registerAddon = async () => {
    setAddonError(null);
    setProbing(true);
    try {
      const info = await api.probeAddon(addonUrl);
      props.onAddAddon({
        id: `addon-${Date.now()}`,
        name: info.name,
        url: info.url,
        description: info.description,
        enabled: true,
        status: 'ready',
      });
      setAddonUrl('');
    } catch (err) {
      setAddonError(err instanceof Error ? err.message : 'Failed to verify add-on');
    } finally {
      setProbing(false);
    }
  };

  const setBandValue = (idx: number, val: number) => {
    const clamped = Math.max(-12, Math.min(12, Math.round(val)));
    const next = [...props.eqGains];
    next[idx] = clamped;
    props.onSetEq(next);
  };

  const scrubBand = (idx: number, e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.height) return;
    const ratio = Math.min(1, Math.max(0, 1 - (e.clientY - rect.top) / rect.height));
    setBandValue(idx, -12 + ratio * 24);
  };

  // Smooth SVG curve coordinates for live 5-band visualizer
  const curvePts = BAND_LABELS.map((_, idx) => {
    const x = 18 + idx * 66;
    const gain = props.eqGains[idx] ?? 0;
    const y = 26 - (gain / 12) * 18;
    return `${x},${y.toFixed(1)}`;
  }).join(' ');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>Audio, Taste & Settings</h1>

      <section className="mz-card" style={{ padding: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <div>
          <strong style={{ fontSize: 14 }}>Personalize Taste Profile</strong>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Update favorite languages, genres & artists</div>
        </div>
        <button className="mz-pill-btn" style={{ padding: '8px 14px', minHeight: 38 }} onClick={props.onCustomizeTaste}>
          <Sparkles size={13} /> Edit
        </button>
      </section>

      <section className="mz-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div style={{ minWidth: 0, flex: '1 1 160px' }}>
            <strong style={{ fontSize: 14 }}>Android App (v{CURRENT_APP_VERSION})</strong>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Download Muzic-universal.apk or check updates</div>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button className="mz-ghost-btn" style={{ minHeight: 36 }} disabled={checkingUpdate} onClick={() => void runUpdateCheck()}>
              <RefreshCw size={13} /> {checkingUpdate ? 'Checking…' : 'Check'}
            </button>
            <a
              href={updateUrl}
              download="Muzic-universal.apk"
              className="mz-pill-btn"
              style={{ padding: '8px 14px', minHeight: 36, textDecoration: 'none', flexShrink: 0 }}
            >
              <Smartphone size={13} /> Download
            </a>
          </div>
        </div>
        {updateMsg && <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent-ink)' }}>{updateMsg}</div>}
      </section>

      <section className="mz-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <strong style={{ fontSize: 14 }}>Now-Playing Vinyl Disc Mode</strong>
        <div style={{ display: 'flex', gap: 8 }}>
          {([
            { id: 'vinyl', label: 'Turntable' },
            { id: 'halo', label: 'Turntable Halo' },
            { id: 'classic', label: 'Still Disc' },
          ] as const).map((opt) => (
            <button
              key={opt.id}
              className="mz-ghost-btn"
              data-active={props.playerStyle === opt.id}
              style={{ flex: 1 }}
              onClick={() => props.onSetPlayerStyle(opt.id)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </section>

      <section className="mz-card" style={{ padding: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 14, marginBottom: 10 }}>
          <AudioLines size={16} color="var(--accent-ink)" /> Live Remix & 8D Effects
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {REMIX_MODES.map((m) => (
            <button key={m.id} className="mz-ghost-btn" data-active={props.remix === m.id} onClick={() => props.onSetRemix(m.id)}>
              {m.label}
            </button>
          ))}
        </div>
      </section>

      <section className="mz-card" style={{ padding: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 14, marginBottom: 10 }}>
          <Sliders size={16} color="var(--accent-ink)" /> Interactive 5-Band Audio Equalizer
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
          {Object.entries(EQ_PRESETS).map(([name, gains]) => {
            const active = gains.every((g, i) => g === (props.eqGains[i] ?? 0));
            return (
              <button key={name} className="mz-ghost-btn" data-active={active} onClick={() => props.onSetEq(gains)}>
                {name}
              </button>
            );
          })}
        </div>

        {/* SVG Live Frequency Response Curve */}
        <svg viewBox="0 0 300 52" style={{ width: '100%', height: 46, marginBottom: 10, borderRadius: 12, background: 'rgba(203,233,255,0.45)', border: '1px solid var(--border)' }} aria-hidden="true">
          <defs>
            <linearGradient id="mzEqFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#84EE00" stopOpacity="0.48" />
              <stop offset="100%" stopColor="#84EE00" stopOpacity="0.04" />
            </linearGradient>
          </defs>
          <line x1="10" y1="26" x2="290" y2="26" stroke="rgba(10,37,64,0.16)" strokeDasharray="3 3" />
          <polygon points={`18,48 ${curvePts} 282,48`} fill="url(#mzEqFill)" />
          <polyline points={curvePts} fill="none" stroke="#3F8200" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>

        {/* Interactive Vertical EQ Glass Wells */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8 }}>
          {BAND_LABELS.map((label, idx) => {
            const gain = props.eqGains[idx] ?? 0;
            const fillPct = ((gain + 12) / 24) * 100;
            return (
              <div key={label} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }}>
                <span style={{ fontSize: 11, fontWeight: 800, color: gain !== 0 ? 'var(--accent-ink)' : 'var(--text)' }}>
                  {gain > 0 ? `+${gain}` : gain} dB
                </span>
                <div
                  role="slider"
                  tabIndex={0}
                  aria-label={`${label} equalizer band`}
                  aria-valuemin={-12}
                  aria-valuemax={12}
                  aria-valuenow={gain}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    scrubBand(idx, e);
                  }}
                  onPointerMove={(e) => {
                    if (e.buttons === 1 || e.pointerType === 'touch') scrubBand(idx, e);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); setBandValue(idx, gain + 1); }
                    if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); setBandValue(idx, gain - 1); }
                    if (e.key === 'Home') { e.preventDefault(); setBandValue(idx, -12); }
                    if (e.key === 'End') { e.preventDefault(); setBandValue(idx, 12); }
                  }}
                  style={{
                    width: '100%',
                    maxWidth: 42,
                    height: 116,
                    borderRadius: 99,
                    background: 'rgba(203, 233, 255, 0.56)',
                    border: '1px solid var(--border)',
                    boxShadow: 'inset 0 2px 6px rgba(10, 37, 64, 0.12)',
                    position: 'relative',
                    overflow: 'hidden',
                    cursor: 'ns-resize',
                    touchAction: 'none',
                  }}
                >
                  <div style={{ position: 'absolute', left: 4, right: 4, top: '50%', height: 1, background: 'rgba(10, 37, 64, 0.18)' }} />
                  <div
                    style={{
                      position: 'absolute',
                      left: 4,
                      right: 4,
                      bottom: 4,
                      height: `calc(${fillPct}% - 8px)`,
                      minHeight: 8,
                      borderRadius: 99,
                      background: 'linear-gradient(180deg, var(--accent-bright), var(--accent) 60%, var(--accent-pressed))',
                      boxShadow: '0 2px 10px var(--accent-glow)',
                      transition: 'height 80ms ease-out',
                    }}
                  />
                  <div
                    style={{
                      position: 'absolute',
                      left: '50%',
                      bottom: `calc(4px + ${(fillPct / 100).toFixed(4)} * (100% - 22px))`,
                      transform: 'translateX(-50%)',
                      width: 14,
                      height: 14,
                      borderRadius: '50%',
                      background: '#fff',
                      border: '2.5px solid var(--accent-contrast)',
                      boxShadow: '0 2px 6px rgba(7,26,6,0.28)',
                    }}
                  />
                </div>
                <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)' }}>{label}</span>
              </div>
            );
          })}
        </div>
      </section>

      <section className="mz-card" style={{ padding: 14 }}>
        <strong style={{ fontSize: 14 }}>Audio Sources & BitChord Add-ons</strong>
        <div style={{ display: 'flex', gap: 8, margin: '10px 0' }}>
          <input
            className="mz-input"
            aria-label="Audio add-on manifest URL"
            placeholder="https://addon.example/manifest.json"
            value={addonUrl}
            onChange={(e) => setAddonUrl(e.target.value)}
          />
          <button className="mz-pill-btn" disabled={probing || !addonUrl.trim()} onClick={registerAddon} aria-label="Add audio source">
            <Plus size={15} />
          </button>
        </div>
        {addonError && <div className="mz-error-box" style={{ marginBottom: 8 }}>{addonError}</div>}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {props.addons.map((a) => (
            <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 9, borderRadius: 12, background: 'rgba(255,255,255,0.56)', border: '1px solid var(--border)' }}>
              <div style={{ minWidth: 0, flex: 1, paddingRight: 8 }}>
                <div style={{ fontWeight: 700, fontSize: 12.5 }}>{a.name}</div>
                <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{a.description || a.url}</div>
              </div>
              <button className="mz-ghost-btn" data-active={a.enabled} onClick={() => props.onToggleAddon(a.id)}>
                {a.enabled ? 'On' : 'Off'}
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
