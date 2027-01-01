import { Check, Search, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api } from '../services/api';
import type { Track } from '../types/music';
import type { OnboardingPrefs } from '../utils/daylist';

interface OnboardingModalProps {
  initial: OnboardingPrefs;
  onComplete: (prefs: OnboardingPrefs, tracks: Track[]) => void;
  onSkip: () => void;
}

const LANGUAGES = [
  'English', 'Hindi', 'Telugu', 'Tamil', 'Punjabi', 'Kannada', 'Malayalam',
  'Marathi', 'Bengali', 'Gujarati', 'Bhojpuri', 'Haryanvi', 'Urdu',
  'Spanish', 'Korean', 'Japanese', 'French', 'Portuguese', 'Arabic',
  'German', 'Italian', 'Turkish', 'Indonesian', 'Russian', 'Mandarin', 'Swahili',
];

const GENRES = [
  'Pop', 'Hip-Hop / Rap', 'R&B', 'Bollywood', 'Tollywood', 'Kollywood',
  'Punjabi Pop', 'Indie', 'Lo-Fi', 'Rock', 'Electronic / EDM', 'House',
  'Phonk', 'Workout / Gym', 'Romantic', 'Chill', 'Sad Vibes', 'Party',
  'Reggaeton', 'Afrobeats', 'K-Pop', 'J-Pop', 'Country', 'Jazz',
  'Classical', 'Metal', 'Acoustic', 'Devotional',
];

const ARTISTS = [
  'The Weeknd', 'Taylor Swift', 'Drake', 'Kendrick Lamar', 'Billie Eilish',
  'Dua Lipa', 'Bruno Mars', 'Ariana Grande', 'Ed Sheeran', 'Sabrina Carpenter',
  'SZA', 'Travis Scott', 'Future', 'Post Malone', 'Coldplay', 'Imagine Dragons',
  'Olivia Rodrigo', 'Eminem', 'Kanye West', 'Justin Bieber', 'Doja Cat', 'Lana Del Rey',
  'Frank Ocean', 'Metro Boomin', 'Fred again..', 'Calvin Harris', 'Martin Garrix',
  'Bad Bunny', 'Karol G', 'Peso Pluma', 'Shakira', 'J Balvin',
  'BTS', 'BLACKPINK', 'NewJeans', 'Stray Kids', 'Jungkook', 'Fujii Kaze', 'YOASOBI',
  'Burna Boy', 'Rema', 'Wizkid', 'Tems',
  'Anirudh Ravichander', 'A.R. Rahman', 'Sid Sriram', 'Devi Sri Prasad', 'Thaman S',
  'Yuvan Shankar Raja', 'G.V. Prakash', 'Sushin Shyam', 'Harris Jayaraj',
  'Arijit Singh', 'Shreya Ghoshal', 'Pritam', 'Atif Aslam', 'KK', 'Sonu Nigam',
  'Sunidhi Chauhan', 'Armaan Malik', 'Darshan Raval', 'Jubin Nautiyal',
  'Diljit Dosanjh', 'Karan Aujla', 'AP Dhillon', 'Sidhu Moose Wala', 'Shubh', 'Honey Singh',
  'Badshah', 'Divine', 'Seedhe Maut', 'Krsna', 'Prateek Kuhad', 'Anuv Jain',
];

export function OnboardingModal({ initial, onComplete, onSkip }: OnboardingModalProps) {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [languages, setLanguages] = useState<string[]>(initial.languages);
  const [genres, setGenres] = useState<string[]>(initial.genres);
  const [artists, setArtists] = useState<string[]>(initial.artists);
  const [artistQuery, setArtistQuery] = useState('');
  const [liveArtists, setLiveArtists] = useState<string[]>([]);
  const [searchingArtists, setSearchingArtists] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    sheetRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onSkip(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onSkip]);

  // Live catalog search so users can pick any artist from Spotify/global catalogs (millions of names)
  useEffect(() => {
    const q = artistQuery.trim();
    if (step !== 3 || q.length < 2) {
      setLiveArtists([]);
      return;
    }
    const timer = window.setTimeout(() => {
      setSearchingArtists(true);
      void api
        .search(q)
        .then((res) => {
          const found = res.artists.map((a) => a.name).filter(Boolean);
          setLiveArtists([...new Set(found)]);
        })
        .catch(() => {})
        .finally(() => setSearchingArtists(false));
    }, 350);
    return () => window.clearTimeout(timer);
  }, [artistQuery, step]);

  const toggle = (list: string[], setList: (v: string[]) => void, item: string) => {
    setList(list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  };

  const addCustomArtist = () => {
    const name = artistQuery.trim();
    if (!name) return;
    setArtists((prev) => [...new Set([...prev, name])]);
    setArtistQuery('');
    setLiveArtists([]);
  };

  const finish = async () => {
    setLoading(true);
    const chosenLangs = languages.length ? languages : ['English'];
    const chosenGenres = genres.length ? genres : ['Pop', 'Hip-Hop / Rap'];
    const chosenArtists = artists.length ? artists : ['The Weeknd', 'Taylor Swift', 'Drake'];
    try {
      const res = await api.personalizedFeed(chosenLangs, chosenGenres, chosenArtists);
      onComplete({ languages: chosenLangs, genres: chosenGenres, artists: chosenArtists }, res.tracks);
    } catch {
      onComplete({ languages: chosenLangs, genres: chosenGenres, artists: chosenArtists }, []);
    } finally {
      setLoading(false);
    }
  };

  const visibleArtists = artistQuery.trim().length >= 2
    ? [...new Set([...artists.filter((a) => a.toLowerCase().includes(artistQuery.toLowerCase())), ...liveArtists, ...ARTISTS.filter((a) => a.toLowerCase().includes(artistQuery.toLowerCase()))])]
    : [...new Set([...artists, ...ARTISTS])];

  return (
    <div
      ref={sheetRef}
      role="dialog"
      aria-modal="true"
      aria-label="Personalize Muzic"
      tabIndex={-1}
      className="mz-sheet"
      style={{ padding: 16, display: 'flex', flexDirection: 'column', overflow: 'hidden', gap: 12 }}
    >
      <div style={{ flexShrink: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10 }}>
          <span style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--accent-ink)', minWidth: 0 }}>
            <Sparkles size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
            PERSONALIZE MUZIC ({step}/3)
          </span>
          <button className="mz-ghost-btn" style={{ flexShrink: 0 }} onClick={onSkip}>Skip</button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, marginBottom: 12 }}>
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

        {step === 1 && (
          <>
            <h1 style={{ margin: 0, fontSize: 21, fontWeight: 800 }}>Which languages do you listen to?</h1>
            <p style={{ margin: '5px 0 0', fontSize: 12.5, color: 'var(--text-muted)' }}>
              Saved on your device — only asked once on first open ({languages.length} selected).
            </p>
          </>
        )}
        {step === 2 && (
          <>
            <h1 style={{ margin: 0, fontSize: 21, fontWeight: 800 }}>Pick your favorite genres</h1>
            <p style={{ margin: '5px 0 0', fontSize: 12.5, color: 'var(--text-muted)' }}>
              Builds separate Genre Mixes and a rotating Daylist ({genres.length} selected).
            </p>
          </>
        )}
        {step === 3 && (
          <>
            <h1 style={{ margin: 0, fontSize: 21, fontWeight: 800 }}>Choose favorite artists</h1>
            <p style={{ margin: '5px 0 10px', fontSize: 12.5, color: 'var(--text-muted)' }}>
              Pick below or search any artist worldwide ({artists.length} selected).
            </p>
            <div style={{ display: 'flex', gap: 8 }}>
              <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
                <Search size={14} color="var(--text-muted)" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                <input
                  className="mz-input"
                  aria-label="Search or add any artist name"
                  placeholder="Search any artist (millions live)…"
                  style={{ paddingLeft: 34 }}
                  value={artistQuery}
                  onChange={(e) => setArtistQuery(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') addCustomArtist(); }}
                />
              </div>
              <button className="mz-ghost-btn" style={{ flexShrink: 0 }} onClick={addCustomArtist}>
                Add
              </button>
            </div>
            {searchingArtists && (
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>Searching global artists…</div>
            )}
          </>
        )}
      </div>

      <div key={step} className="mz-page-enter" style={{ flex: 1, minHeight: 0, overflowY: 'auto', paddingBottom: 8 }}>
        {step === 1 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {LANGUAGES.map((l) => (
              <button
                key={l}
                className="mz-ghost-btn"
                data-active={languages.includes(l)}
                style={{ padding: '9px 13px', fontSize: 12.5 }}
                onClick={() => toggle(languages, setLanguages, l)}
              >
                {languages.includes(l) && <Check size={12} />} {l}
              </button>
            ))}
          </div>
        )}

        {step === 2 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {GENRES.map((g) => (
              <button
                key={g}
                className="mz-ghost-btn"
                data-active={genres.includes(g)}
                style={{ padding: '9px 13px', fontSize: 12.5 }}
                onClick={() => toggle(genres, setGenres, g)}
              >
                {genres.includes(g) && <Check size={12} />} {g}
              </button>
            ))}
          </div>
        )}

        {step === 3 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {visibleArtists.map((a) => (
              <button
                key={a}
                className="mz-ghost-btn"
                data-active={artists.includes(a)}
                style={{ padding: '8px 13px', fontSize: 12.5 }}
                onClick={() => toggle(artists, setArtists, a)}
              >
                {artists.includes(a) && <Check size={12} />} {a}
              </button>
            ))}
          </div>
        )}
      </div>

      <div style={{ display: 'flex', gap: 10, flexShrink: 0, paddingTop: 4 }}>
        {step > 1 && (
          <button className="mz-ghost-btn" style={{ flex: 1, padding: 12 }} onClick={() => setStep((s) => (s === 3 ? 2 : 1))}>
            Back
          </button>
        )}
        {step < 3 ? (
          <button className="mz-pill-btn" style={{ flex: 2, padding: 12 }} onClick={() => setStep((s) => (s === 1 ? 2 : 3))}>
            Continue
          </button>
        ) : (
          <button className="mz-pill-btn" style={{ flex: 2, padding: 12 }} disabled={loading} onClick={finish}>
            {loading ? 'Building Your Custom Mixes…' : 'Build My Muzic Feed'}
          </button>
        )}
      </div>
    </div>
  );
}
