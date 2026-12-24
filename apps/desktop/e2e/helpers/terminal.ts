import { expect, type Page } from '@playwright/test';

async function terminalText(page: Page): Promise<string> {
  return (await page.locator('.xterm-rows').first().textContent()) ?? '';
}

/** Waits until the shell has printed its prompt and accepts input */
export async function waitForShellPrompt(page: Page): Promise<void> {
  await expect.poll(() => terminalText(page), { timeout: 15000 }).toMatch(/[$#%>]\s*$/);
}

export async function countInTerminal(page: Page, text: string): Promise<number> {
  return (await terminalText(page)).split(text).length - 1;
}

export async function waitForCountInTerminal(
  page: Page,
  text: string,
  atLeast: number
): Promise<void> {
  await expect
    .poll(() => countInTerminal(page, text), { timeout: 15000 })
    .toBeGreaterThanOrEqual(atLeast);
}
