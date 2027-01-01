import cors from 'cors';
import express from 'express';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP_CONFIG } from '../../config/appConfig.ts';
import { fetchLyrics, fetchRadioStations, probeAddonManifest } from './extrasService.ts';
import { importFromCsv, importFromUrlOrText } from './importerService.ts';
import {
  exchangeSpotifyOAuthCode,
  getSpotifyOAuthConfig,
  importSpotifyWithSession,
} from './spotifySessionService.ts';
import {
  exploreRelated,
  getCollectionTracks,
  getHomeFeed,
  getPersonalizedFeed,
  searchCatalog,
  streamTrackAudio,
} from './youtubeService.ts';

const pendingOAuthResults = new Map<string, { userName: string; collections: unknown[] }>();

export function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      app: APP_CONFIG.appName,
      developer: APP_CONFIG.developer,
      license: APP_CONFIG.license,
    });
  });

  app.get('/api/home', async (_req, res) => {
    try {
      res.json(await getHomeFeed());
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load home feed' });
    }
  });

  app.post('/api/personalized-feed', async (req, res) => {
    try {
      const languages = Array.isArray(req.body?.languages) ? req.body.languages.map(String) : [];
      const genres = Array.isArray(req.body?.genres) ? req.body.genres.map(String) : [];
      const artists = Array.isArray(req.body?.artists) ? req.body.artists.map(String) : [];
      const tracks = await getPersonalizedFeed(languages, genres, artists);
      res.json({ tracks });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Personalized feed failed' });
    }
  });

  app.get('/api/search', async (req, res) => {
    try {
      res.json(await searchCatalog(String(req.query.q || '')));
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Search failed' });
    }
  });

  app.get('/api/collection/:id', async (req, res) => {
    try {
      res.json(await getCollectionTracks(req.params.id));
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to open playlist/album' });
    }
  });

  app.get('/api/related', async (req, res) => {
    try {
      res.json(await exploreRelated(String(req.query.title || ''), String(req.query.artist || '')));
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Related discovery failed' });
    }
  });

  app.get('/api/stream/:videoId', async (req, res) => {
    try {
      await streamTrackAudio(req.params.videoId, req, res, false, 'muzic-track', {
        title: typeof req.query.title === 'string' ? req.query.title : undefined,
        artist: typeof req.query.artist === 'string' ? req.query.artist : undefined,
        duration: req.query.duration ? Number(req.query.duration) : undefined,
      });
    } catch (error) {
      if (!res.headersSent) res.status(500).json({ error: error instanceof Error ? error.message : 'Stream failed' });
    }
  });

  app.get('/api/download/:videoId', async (req, res) => {
    try {
      await streamTrackAudio(req.params.videoId, req, res, true, String(req.query.name || req.params.videoId), {
        title: typeof req.query.title === 'string' ? req.query.title : undefined,
        artist: typeof req.query.artist === 'string' ? req.query.artist : undefined,
        duration: req.query.duration ? Number(req.query.duration) : undefined,
      });
    } catch (error) {
      if (!res.headersSent) res.status(500).json({ error: error instanceof Error ? error.message : 'Download failed' });
    }
  });

  app.get('/api/lyrics', async (req, res) => {
    res.json(await fetchLyrics(String(req.query.title || ''), String(req.query.artist || ''), Number(req.query.duration || 0)));
  });

  app.get('/api/radio', async (req, res) => {
    try {
      res.json({ stations: await fetchRadioStations(String(req.query.q || ''), String(req.query.tag || '')) });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Radio load failed' });
    }
  });

  app.post('/api/import/url', async (req, res) => {
    try {
      res.json(await importFromUrlOrText(String(req.body?.url || '')));
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Import failed' });
    }
  });

  app.post('/api/import/csv', async (req, res) => {
    try {
      res.json(await importFromCsv(String(req.body?.csv || ''), String(req.body?.name || 'Imported Library')));
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'CSV import failed' });
    }
  });

  app.post('/api/import/spotify-session', async (req, res) => {
    try {
      res.json(await importSpotifyWithSession(String(req.body?.spDc || '')));
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Spotify session import failed' });
    }
  });

  app.get('/api/auth/spotify/status', (_req, res) => {
    const cfg = getSpotifyOAuthConfig();
    res.json({ oauthConfigured: cfg.configured });
  });

  app.get('/api/auth/spotify/login', (_req, res) => {
    const cfg = getSpotifyOAuthConfig();
    if (!cfg.configured) {
      res.status(400).send('SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET are not set in .env');
      return;
    }
    const scopes = 'user-read-recently-played user-top-read user-library-read playlist-read-private';
    const url =
      `https://accounts.spotify.com/authorize?response_type=code&client_id=${encodeURIComponent(cfg.clientId)}` +
      `&scope=${encodeURIComponent(scopes)}&redirect_uri=${encodeURIComponent(cfg.redirectUri)}`;
    res.redirect(url);
  });

  app.get('/api/auth/spotify/callback', async (req, res) => {
    try {
      const code = String(req.query.code || '');
      const result = await exchangeSpotifyOAuthCode(code);
      const syncId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      pendingOAuthResults.set(syncId, result);
      const frontendOrigin = `http://localhost:${process.env.PORT || 4173}`;
      res.redirect(`${frontendOrigin}/?spotifySyncId=${encodeURIComponent(syncId)}`);
    } catch (error) {
      res.status(400).send(`Spotify OAuth failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  });

  app.get('/api/auth/spotify/claim/:syncId', (req, res) => {
    const data = pendingOAuthResults.get(req.params.syncId);
    if (!data) {
      res.status(404).json({ error: 'Expired or invalid sync ID' });
      return;
    }
    pendingOAuthResults.delete(req.params.syncId);
    res.json(data);
  });

  app.post('/api/addons/probe', async (req, res) => {
    try {
      res.json(await probeAddonManifest(String(req.body?.url || '')));
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Addon probe failed' });
    }
  });

  const distDir = fileURLToPath(new URL('../../../dist', import.meta.url));
  if (existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*rest', (_req, res) => {
      res.sendFile(join(distDir, 'index.html'));
    });
  }

  return app;
}

const isEntrypoint = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isEntrypoint) {
  const port = Number(process.env.API_PORT || 4174);
  const app = createApp();
  app.listen(port, '127.0.0.1', () => {
    console.log(`[Muzic API] Running on http://127.0.0.1:${port} — Developer: ${APP_CONFIG.developer}`);
  });
}
