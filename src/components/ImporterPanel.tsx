import { CheckCircle2, KeyRound, Link2, LogIn, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api } from '../services/api';
import type { ImportedCollection } from '../types/music';

interface ImporterPanelProps {
  onClose: () => void;
  onImported: (collections: ImportedCollection[], accountName?: string) => void;
}

export function ImporterPanel({ onClose, onImported }: ImporterPanelProps) {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const [mode, setMode] = useState<'spotify-account' | 'links' | 'csv'>('spotify-account');
  const [spDc, setSpDc] = useState('');
  const [oauthReady, setOauthReady] = useState(false);
  const [url, setUrl] = useState('');
  const [csvText, setCsvText] = useState('');
  const [csvName, setCsvName] = useState('Spotify Library Backup');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<string | null>(null);

  useEffect(() => {
    void api.spotifyAuthStatus().then((r) => setOauthReady(r.oauthConfigured)).catch(() => {});
  }, []);

  useEffect(() => {
    sheetRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const syncSpotifySession = async () => {
    setError(null);
    setSummary(null);
    setLoading(true);
    try {
      const res = await api.importSpotifySession(spDc);
      onImported(res.collections, res.userName);
      const count = res.collections.reduce((s, c) => s + c.tracks.length, 0);
      setSummary(`Signed in as ${res.userName}! Imported ${res.collections.length} collections (${count} tracks) into your Daylist & Library.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Spotify login import failed');
    } finally {
      setLoading(false);
    }
  };

  const runUrlImport = async () => {
    setError(null);
    setSummary(null);
    setLoading(true);
    try {
      const col = await api.importUrl(url);
      onImported([col]);
      setSummary(`Imported “${col.title}” (${col.tracks.length} tracks). Genres: ${col.detectedGenres.join(', ') || 'Auto'}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'URL import failed');
    } finally {
      setLoading(false);
    }
  };

  const runCsvImport = async () => {
    setError(null);
    setSummary(null);
    setLoading(true);
    try {
      const col = await api.importCsv(csvText, csvName);
      onImported([col]);
      setSummary(`Imported “${col.title}” (${col.tracks.length} tracks).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CSV import failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      ref={sheetRef}
      role="dialog"
      aria-modal="true"
      aria-label="Connect and Import Account"
      tabIndex={-1}
      className="mz-sheet"
      style={{ padding: 18, gap: 14 }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 19 }}>Connect & Import Account</h2>
          <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
            Import Spotify, Apple Music, YouTube Music & Deezer history to power your Daylist.
          </p>
        </div>
        <button className="mz-icon-btn" onClick={onClose} aria-label="Close">
          <X size={18} />
        </button>
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className="mz-ghost-btn" data-active={mode === 'spotify-account'} onClick={() => setMode('spotify-account')}>
          <LogIn size={13} /> Spotify Sign-In
        </button>
        <button className="mz-ghost-btn" data-active={mode === 'links'} onClick={() => setMode('links')}>
          <Link2 size={13} /> Any Service URL
        </button>
        <button className="mz-ghost-btn" data-active={mode === 'csv'} onClick={() => setMode('csv')}>
          <Upload size={13} /> Exportify CSV
        </button>
      </div>

      {mode === 'spotify-account' && (
        <div className="mz-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <strong style={{ fontSize: 14, color: 'var(--accent-ink)' }}>
              Option A: Sign in via Spotify Session (No API Key Needed)
            </strong>
            <ol style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.6 }}>
              <li>Open <strong>open.spotify.com</strong> and log into your Spotify account.</li>
              <li>Open DevTools (F12) → Application → Cookies → copy <code>sp_dc</code> value.</li>
              <li>Paste it below — Muzic imports your Liked Songs & Playlists directly.</li>
            </ol>
          </div>

          <input
            className="mz-input"
            aria-label="Spotify sp_dc session cookie"
            type="password"
            placeholder="Paste your Spotify sp_dc session cookie…"
            value={spDc}
            onChange={(e) => setSpDc(e.target.value)}
          />
          <button className="mz-pill-btn" disabled={loading || !spDc.trim()} onClick={syncSpotifySession}>
            <KeyRound size={15} /> {loading ? 'Signing in & importing…' : 'Import My Spotify Account'}
          </button>

          <hr style={{ border: 0, borderTop: '1px solid var(--border)', margin: '6px 0' }} />

          <div>
            <strong style={{ fontSize: 13 }}>Option B: Official Spotify OAuth Button</strong>
            <p style={{ margin: '4px 0 8px', fontSize: 11, color: 'var(--text-muted)' }}>
              {oauthReady
                ? 'Spotify OAuth keys detected in .env — click below to sign in with one tap and import Top Tracks & Recently Played.'
                : 'Add SPOTIFY_CLIENT_ID & SPOTIFY_CLIENT_SECRET in muzic.repo/.env to enable 1-click Spotify OAuth redirect.'}
            </p>
            {oauthReady ? (
              <a href="/api/auth/spotify/login" className="mz-ghost-btn">
                <LogIn size={14} /> Continue with Spotify OAuth
              </a>
            ) : (
              <button type="button" className="mz-ghost-btn" disabled style={{ opacity: 0.5, cursor: 'not-allowed' }}>
                <LogIn size={14} /> Continue with Spotify OAuth
              </button>
            )}
          </div>
        </div>
      )}

      {mode === 'links' && (
        <div className="mz-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label style={{ fontSize: 13, fontWeight: 600 }}>
            Paste Spotify, Apple Music, Deezer, or YouTube Music URL
          </label>
          <input
            className="mz-input"
            aria-label="Music service playlist or track URL"
            placeholder="https://open.spotify.com/playlist/... or music.apple.com/..."
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          <button className="mz-pill-btn" disabled={loading || !url.trim()} onClick={runUrlImport}>
            <Link2 size={15} /> {loading ? 'Analyzing…' : 'Analyze & Import'}
          </button>
        </div>
      )}

      {mode === 'csv' && (
        <div className="mz-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label style={{ fontSize: 13, fontWeight: 600 }}>
            Exportify / TuneMyMusic CSV (Imports Unlimited Tracks)
          </label>
          <input className="mz-input" aria-label="Imported playlist name" value={csvName} onChange={(e) => setCsvName(e.target.value)} />
          <textarea
            className="mz-input"
            aria-label="CSV playlist contents"
            rows={4}
            placeholder={'Track Name,Artist Name(s),Album Name\nBlinding Lights,The Weeknd,After Hours'}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
          />
          <input
            type="file"
            aria-label="Upload CSV playlist file"
            accept=".csv,text/csv"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              setCsvName(f.name.replace(/\.csv$/i, ''));
              void f.text().then(setCsvText);
            }}
          />
          <button className="mz-pill-btn" disabled={loading || !csvText.trim()} onClick={runCsvImport}>
            <Upload size={14} /> Import CSV
          </button>
        </div>
      )}

      {error && <div className="mz-error-box">{error}</div>}
      {summary && (
        <div className="mz-card" style={{ padding: 14, background: 'var(--accent-soft)', borderColor: 'var(--accent-ink-soft)', display: 'flex', gap: 8, alignItems: 'center', fontSize: 13 }}>
          <CheckCircle2 size={18} color="var(--accent-ink)" />
          <span>{summary}</span>
        </div>
      )}
    </div>
  );
}
