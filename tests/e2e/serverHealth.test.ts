import { describe, expect, it } from 'vitest';
import { once } from 'node:events';
import request from 'node:http';
import { createApp } from '../../src/services/server/index';

describe('Muzic API Server E2E Health & Routes', () => {
  it('exposes /api/health with P. Kundan Choudhary metadata', async () => {
    const app = createApp();
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    try {
      const data = await new Promise<{ ok: boolean; developer: string; app: string }>((resolve, reject) => {
        request.get(`http://127.0.0.1:${port}/api/health`, (res) => {
          let raw = '';
          res.on('data', (c) => (raw += c));
          res.on('end', () => resolve(JSON.parse(raw)));
        }).on('error', reject);
      });
      expect(data.ok).toBe(true);
      expect(data.app).toBe('Muzic');
      expect(data.developer).toBe('P. Kundan Choudhary');
    } finally {
      server.close();
    }
  });
});
