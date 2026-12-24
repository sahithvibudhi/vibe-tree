import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import config from '../electron-builder.json';
import { layout } from './layout';

const desktopDir = path.join(__dirname, '..');

function pngSize(file: string) {
  const png = readFileSync(path.join(desktopDir, file));
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}

describe('installer window', () => {
  const { width, height, iconSize, app, applications } = layout;
  const { background } = config.dmg;

  it('has a picture for normal and Retina screens', () => {
    expect(pngSize(background)).toEqual({ width, height });
    expect(pngSize(background.replace('.png', '@2x.png'))).toEqual({
      width: width * 2,
      height: height * 2
    });
  });

  it('shows the app on the left and Applications on the right', () => {
    expect(app.type).toBe('file');
    expect(applications).toMatchObject({ type: 'link', path: '/Applications' });
    expect(app.y).toBe(applications.y);
    expect(app.x + applications.x).toBe(width);
    expect(app.x).toBeGreaterThan(iconSize / 2);
    expect(applications.x - app.x).toBeGreaterThan(iconSize * 2);
  });
});
