import { Check, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api } from '../services/api';
import type { Track } from '../types/music';
import type { OnboardingPrefs } from '../utils/daylist';

interface OnboardingModalProps {
  initial: OnboardingPrefs;
  onComplete: (prefs: OnboardingPrefs, tracks: Track[]) => void;
  onSkip: () => void;
}

const LANGUAGES = ['English', 'Hindi', 'Punjabi', 'Tamil', 'Telugu', 'Korean', 'Japanese', 'Spanish', 'Arabic', 'French'];
const GENRES = ['Pop', 'Bollywood', 'Hip-Hop', 'Punjabi Pop', 'Indie', 'Lo-Fi', 'Rock', 'Electronic', 'R&B', 'Devotional'];
const ARTISTS = [
  'Arijit Singh',
  'The Weeknd',
  'Diljit Dosanjh',
  'Anirudh Ravichander',
  'Pritam',
  'Taylor Swift',
  'Karan Aujla',
  'Drake',
  'BTS',
  'Shreya Ghoshal',
  'AP Dhillon',
  'Billie Eilish',
  'A.R. Rahman',
  'Bad Bunny',
];

export function OnboardingModal({ initial, onComplete, onSkip }: OnboardingModalProps) {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [languages, setLanguages] = useState<string[]>(initial.languages);
  const [genres, setGenres] = useState<string[]>(initial.genres);
  const [artists, setArtists] = useState<string[]>(initial.artists);
  const [customArtist, setCustomArtist] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    sheetRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onSkip(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onSkip]);

  const toggle = (list: string[], setList: (v: string[]) => void, item: string) => {
    setList(list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  };

  const finish = async () => {
    setLoading(true);
    const chosenLangs = languages.length ? languages : ['English', 'Hindi'];
    const chosenGenres = genres.length ? genres : ['Pop', 'Indie'];
    const chosenArtists = artists.length ? artists : ['The Weeknd', 'Arijit Singh'];
    try {
      const res = await api.personalizedFeed(chosenLangs, chosenGenres, chosenArtists);
      onComplete({ languages: chosenLangs, genres: chosenGenres, artists: chosenArtists }, res.tracks);
    } catch {
      onComplete({ languages: chosenLangs, genres: chosenGenres, artists: chosenArtists }, []);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      ref={sheetRef}
      role="dialog"
      aria-modal="true"
      aria-label="Personalize Muzic"
      tabIndex={-1}
      className="mz-sheet"
      style={{ padding: 20, justifyContent: 'space-between', gap: 18 }}
    >
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--accent-ink)' }}>
            <Sparkles size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
            PERSONALIZE YOUR MUZIC ({step}/3)
          </span>
          <button className="mz-ghost-btn" onClick={onSkip}>Skip</button>
        </div>

        {/* 3-Segment Electric Lime Progress Bar */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, marginBottom: 16 }}>
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              style={{
                height: 5,
                borderRadius: 99,
                background: step >= idx ? 'linear-gradient(90deg, var(--accent-ink-soft), var(--accent))' : 'rgba(10, 37, 64, 0.14)',
                boxShadow: step >= idx ? '0 2px 8px var(--accent-glow)' : 'none',
                transition: 'background 220ms ease',
              }}
            />
          ))}
        </div>

        <div key={step} className="mz-page-enter">
          {step === 1 && (
            <>
              <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800 }}>Which languages do you listen to?</h1>
              <p style={{ margin: '6px 0 16px', fontSize: 13, color: 'var(--text-muted)' }}>
                Your Daylist & Quick Picks are customized from the languages you pick — never generic.
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 9 }}>
                {LANGUAGES.map((l) => (
                  <button
                    key={l}
                    className="mz-ghost-btn"
                    data-active={languages.includes(l)}
                    style={{ padding: '10px 15px', fontSize: 13 }}
                    onClick={() => toggle(languages, setLanguages, l)}
                  >
                    {languages.includes(l) && <Check size={13} />} {l}
                  </button>
                ))}
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800 }}>Pick your favorite genres</h1>
              <p style={{ margin: '6px 0 16px', fontSize: 13, color: 'var(--text-muted)' }}>
                Muzic generates separate Genre Mixes and a rotating Daylist around your moods.
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 9 }}>
                {GENRES.map((g) => (
                  <button
                    key={g}
                    className="mz-ghost-btn"
                    data-active={genres.includes(g)}
                    style={{ padding: '10px 15px', fontSize: 13 }}
                    onClick={() => toggle(genres, setGenres, g)}
                  >
                    {genres.includes(g) && <Check size={13} />} {g}
                  </button>
                ))}
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800 }}>Choose favorite artists</h1>
              <p style={{ margin: '6px 0 12px', fontSize: 13, color: 'var(--text-muted)' }}>
                Pick a few artists or type your own so your first Daylist starts ready for you.
              </p>
              <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
                <input
                  className="mz-input"
                  aria-label="Custom artist name"
                  placeholder="Add any artist name…"
                  value={customArtist}
                  onChange={(e) => setCustomArtist(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && customArtist.trim()) {
                      setArtists((a) => [...new Set([...a, customArtist.trim()])]);
                      setCustomArtist('');
                    }
                  }}
                />
                <button
                  className="mz-ghost-btn"
                  onClick={() => {
                    if (!customArtist.trim()) return;
                    setArtists((a) => [...new Set([...a, customArtist.trim()])]);
                    setCustomArtist('');
                  }}
                >
                  Add
                </button>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {[...new Set([...ARTISTS, ...artists])].map((a) => (
                  <button
                    key={a}
                    className="mz-ghost-btn"
                    data-active={artists.includes(a)}
                    style={{ padding: '9px 14px', fontSize: 12.5 }}
                    onClick={() => toggle(artists, setArtists, a)}
                  >
                    {artists.includes(a) && <Check size={12} />} {a}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      <div style={{ display: 'flex', gap: 10 }}>
        {step > 1 && (
          <button className="mz-ghost-btn" style={{ flex: 1, padding: 13 }} onClick={() => setStep((s) => (s === 3 ? 2 : 1))}>
            Back
          </button>
        )}
        {step < 3 ? (
          <button className="mz-pill-btn" style={{ flex: 2, padding: 13 }} onClick={() => setStep((s) => (s === 1 ? 2 : 3))}>
            Continue
          </button>
        ) : (
          <button className="mz-pill-btn" style={{ flex: 2, padding: 13 }} disabled={loading} onClick={finish}>
            {loading ? 'Building Your Custom Mixes…' : 'Build My Muzic Feed'}
          </button>
        )}
      </div>
    </div>
  );
}
