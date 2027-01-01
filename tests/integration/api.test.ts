import http from 'node:http';
import { describe, expect, it } from 'vitest';
import { importFromCsv } from '../../src/services/server/importerService';
import { probeAddonManifest } from '../../src/services/server/extrasService';
import { createApp } from '../../src/services/server/index';

describe('Muzic Backend Services Integration Checks', () => {
  it('parses Exportify CSV playlists and extracts genres, languages, and artists', async () => {
    const csv = [
      'Track Name,Artist Name(s),Album Name,Genres',
      'Blinding Lights,The Weeknd,After Hours,Synthpop',
      'Kesariya,Arijit Singh,Brahmastra,Bollywood',
    ].join('\n');

    const col = await importFromCsv(csv, 'My Spotify Backup');
    expect(col.title).toBe('My Spotify Backup');
    expect(col.tracks.length).toBe(2);
    expect(col.detectedLanguages).toContain('Hindi');
    expect(col.detectedLanguages).toContain('English');
  }, 15_000);

  it('rejects private/non-HTTPS add-on URLs to block SSRF', async () => {
    await expect(probeAddonManifest('http://127.0.0.1:8080/manifest.json')).rejects.toThrow();
    await expect(probeAddonManifest('https://localhost/manifest.json')).rejects.toThrow();
    await expect(probeAddonManifest('https://192.168.1.5/manifest.json')).rejects.toThrow();
  });

  it('exposes health and OAuth status endpoints on Express app', async () => {
    const server = http.createServer(createApp());
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const { port } = server.address() as { port: number };
      const health = await (await fetch(`http://127.0.0.1:${port}/api/health`)).json() as { ok: boolean; developer: string };
      expect(health.ok).toBe(true);
      expect(health.developer).toBe('P. Kundan Choudhary');
      const auth = await (await fetch(`http://127.0.0.1:${port}/api/auth/spotify/status`)).json() as { oauthConfigured: boolean };
      expect(typeof auth.oauthConfigured).toBe('boolean');
    } finally {
      server.close();
    }
  });
});
