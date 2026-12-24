/**
 * Draws the picture behind the icons in the Mac dmg from installer/Background.tsx.
 * electron-builder combines the two sizes, so that the picture is sharp on Retina screens.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const desktopDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const installerDir = path.join(desktopDir, 'installer');

const server = await createServer({
  configFile: false,
  root: installerDir,
  plugins: [react()],
  css: { postcss: { plugins: [] } },
  server: { fs: { allow: [path.join(desktopDir, '../..')] } }
});
await server.listen();
const { layout } = await server.ssrLoadModule('/layout.ts');
const { width, height, applications } = layout;
const browser = await chromium.launch();

try {
  for (const { file, scale } of [
    { file: 'background.png', scale: 1 },
    { file: 'background@2x.png', scale: 2 }
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor: scale,
      reducedMotion: 'reduce'
    });
    await page.goto(server.resolvedUrls.local[0]);
    await page.locator('.coco').waitFor();
    await page.evaluate(() => document.fonts.ready);
    // The coconut looks at the pointer
    await page.mouse.move(applications.x, applications.y);
    await page.locator('.coco[style*="--gaze-x"]').waitFor();
    await page.screenshot({ path: path.join(installerDir, file) });
    console.log(`${file}: ${width * scale}x${height * scale}`);
  }
} finally {
  await browser.close();
  await server.close();
}
