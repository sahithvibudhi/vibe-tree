import { describe, it, expect, afterEach } from 'vitest';
import { WebSocket } from 'ws';
import { createVibeTreeServer, type VibeTreeServer } from './server';
import { loadConfigFromEnv, type ServerConfig } from './config';

const TOKEN = 'embedded-token';
const OTHER_SITE = 'https://other.example';

let server: VibeTreeServer;

async function start(overrides: Partial<ServerConfig> = {}): Promise<number> {
  server = createVibeTreeServer({
    config: { ...loadConfigFromEnv({}), host: '127.0.0.1', port: 0, ...overrides },
    spawn: () => {
      throw new Error('No terminal expected');
    }
  });
  return (await server.listen()).port;
}

function handshake(port: number, query = '', origin?: string): Promise<'open' | number> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/${query}`, { origin });
    ws.on('open', () => {
      ws.close();
      resolve('open');
    });
    ws.on('unexpected-response', (req, res) => {
      req.destroy();
      resolve(res.statusCode ?? 0);
    });
    ws.on('error', reject);
  });
}

async function status(port: number, path: string, headers: Record<string, string> = {}) {
  return (await fetch(`http://127.0.0.1:${port}${path}`, { headers })).status;
}

afterEach(() => server.close());

describe('embedded server', () => {
  it('requires the token on every API route', async () => {
    const port = await start({ staticToken: TOKEN });
    const headers = { Authorization: `Bearer ${TOKEN}` };

    for (const path of ['/api/config', '/api/shells', '/api/auth/qr', '/api/fs/list']) {
      expect(await status(port, path)).toBe(401);
      expect(await status(port, path, { Authorization: 'Bearer wrong' })).toBe(401);
      expect(await status(port, path, headers)).toBe(200);
    }
  });

  it('accepts only the token on WebSocket connections', async () => {
    const port = await start({ staticToken: TOKEN });

    expect(await handshake(port)).toBe(401);
    expect(await handshake(port, '?token=wrong')).toBe(401);
    expect(await handshake(port, '?session_token=anything')).toBe(401);
    expect(await handshake(port, `?token=${TOKEN}`, 'file://')).toBe('open');
  });
});

describe('standalone server', () => {
  it('serves its own hostname and non-browser clients', async () => {
    const port = await start();

    expect(await status(port, '/api/config')).toBe(200);
    expect(await status(port, '/api/config', { Origin: 'http://localhost:3000' })).toBe(200);
    expect(await handshake(port)).toBe('open');
    expect(await handshake(port, '', 'http://localhost:3000')).toBe('open');
  });

  it('turns away other origins', async () => {
    const port = await start();

    expect(await status(port, '/api/config', { Origin: OTHER_SITE })).toBe(403);
    expect(await handshake(port, '', OTHER_SITE)).toBe(403);
  });

  it('accepts configured origins', async () => {
    const port = await start({ allowedOrigins: [OTHER_SITE] });

    expect(await status(port, '/api/config', { Origin: OTHER_SITE })).toBe(200);
    expect(await handshake(port, '', OTHER_SITE)).toBe('open');
  });

  it('answers health checks from any origin', async () => {
    const port = await start();
    expect(await status(port, '/health', { Origin: OTHER_SITE })).toBe(200);
  });

  it('requires a login to create a pairing code', async () => {
    const port = await start({ authRequired: true });
    expect(await status(port, '/api/auth/qr')).toBe(401);
  });
});
