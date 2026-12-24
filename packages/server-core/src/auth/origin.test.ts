import { describe, it, expect } from 'vitest';
import { isAllowedOrigin } from './origin';

describe('isAllowedOrigin', () => {
  it.each([
    ['a client that sends no origin', undefined, 'localhost:3002'],
    ['the page the server itself serves', 'http://192.168.1.5:3002', '192.168.1.5:3002'],
    ['the web dev server on another port', 'http://192.168.1.5:3000', '192.168.1.5:3002'],
    ['mixed loopback names', 'http://localhost:3000', '127.0.0.1:3002'],
    ['IPv6 loopback', 'http://[::1]:3000', 'localhost:3002'],
    ['a proxy that drops the port', 'https://vibetree.example', 'vibetree.example']
  ])('allows %s', (_, origin, host) => {
    expect(isAllowedOrigin(origin, host)).toBe(true);
  });

  it.each([
    ['another site', 'https://other.example', 'localhost:3002'],
    ['a hostname that only starts the same', 'http://localhost.other.example', 'localhost:3002'],
    ['an opaque origin', 'null', 'localhost:3002'],
    ['a file page', 'file://', 'localhost:3002'],
    ['a missing host', 'http://localhost:3000', undefined]
  ])('rejects %s', (_, origin, host) => {
    expect(isAllowedOrigin(origin, host)).toBe(false);
  });

  it('allows configured origins exactly', () => {
    const allowed = ['https://ui.example/'];
    expect(isAllowedOrigin('https://ui.example', 'api.example', allowed)).toBe(true);
    expect(isAllowedOrigin('https://ui.example:8443', 'api.example', allowed)).toBe(false);
    expect(isAllowedOrigin('http://ui.example', 'api.example', allowed)).toBe(false);
  });
});
