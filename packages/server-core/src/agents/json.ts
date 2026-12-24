import fs from 'fs';
import readline from 'readline';

export type Json = Record<string, unknown>;

export function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function text(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined;
}

export function count(value: unknown): number {
  return typeof value === 'number' ? value : 0;
}

/** Yields the objects of a JSON Lines file whose line contains the marker. An unreadable file yields none */
export async function* readJsonLines(file: string, marker: string): AsyncGenerator<Json> {
  const lines = readline.createInterface({ input: fs.createReadStream(file) });
  try {
    for await (const line of lines) {
      if (!line.includes(marker)) continue;
      let entry: unknown;
      try {
        entry = JSON.parse(line);
      } catch {
        // The last line can be half written
        continue;
      }
      if (isObject(entry)) yield entry;
    }
  } catch {
    return;
  }
}
