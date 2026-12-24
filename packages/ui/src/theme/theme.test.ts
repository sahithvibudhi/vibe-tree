import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { terminalThemes } from './terminalThemes';

const css = fs.readFileSync(path.join(__dirname, 'theme.css'), 'utf8');

function readTokens(selector: string): Record<string, string> {
  const block = css.split(`${selector} {`)[1].split('}')[0];
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+): ([\d.]+) ([\d.]+)% ([\d.]+)%;/g)].map(([, name, h, s, l]) => [
      name,
      hslToHex(Number(h), Number(s) / 100, Number(l) / 100)
    ])
  );
}

function hslToHex(h: number, s: number, l: number): string {
  const channel = (n: number) => {
    const k = (n + h / 30) % 12;
    const value = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(value * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const value = parseInt(hex.slice(i, i + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

describe.each([
  ['light', ':root'],
  ['dark', '.dark']
] as const)('%s theme', (name, selector) => {
  const tokens = readTokens(selector);

  it.each(['foreground', 'muted-foreground', 'attention', 'working', 'destructive'])(
    'keeps %s readable on every surface',
    (text) => {
      for (const surface of ['background', 'sidebar', 'chrome', 'card', 'accent']) {
        expect(contrast(tokens[text], tokens[surface]), surface).toBeGreaterThanOrEqual(4.5);
      }
    }
  );

  it('gives the terminal the window background', () => {
    const distance = [1, 3, 5].map((i) =>
      Math.abs(
        parseInt(terminalThemes[name].background.slice(i, i + 2), 16) -
          parseInt(tokens.background.slice(i, i + 2), 16)
      )
    );
    expect(Math.max(...distance)).toBeLessThanOrEqual(1);
  });
});
