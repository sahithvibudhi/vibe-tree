import fs from 'fs/promises';
import path from 'path';
import { isDeepStrictEqual } from 'util';

/** Returns null when the file does not exist */
export async function readConfigFile(file: string): Promise<string | null> {
  try {
    return await fs.readFile(file, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

/** Replaces the file in one step, keeping its permissions and any symlink to it */
export async function writeConfigFile(file: string, content: string): Promise<void> {
  if ((await readConfigFile(file)) === content) return;
  await fs.mkdir(path.dirname(file), { recursive: true });
  const target = await fs.realpath(file).catch(() => file);
  const temporary = `${target}.vibetree-tmp`;
  const mode = await fs.stat(target).then(
    (stats) => stats.mode,
    () => 0o600
  );
  await fs.writeFile(temporary, content, { mode });
  await fs.rename(temporary, target);
}

/** An absent file reads as an empty object */
export async function readJsonConfig<T extends object>(file: string): Promise<Partial<T>> {
  const content = await readConfigFile(file);
  if (content === null) return {};
  try {
    return JSON.parse(content) as T;
  } catch {
    throw new Error(`${file} is not valid JSON, so VibeTree left it unchanged`);
  }
}

/** Leaves the file and its formatting alone when the value is unchanged */
export async function writeJsonConfig(file: string, value: object): Promise<void> {
  if (isDeepStrictEqual(await readJsonConfig(file), value)) return;
  await writeConfigFile(file, `${JSON.stringify(value, null, 2)}\n`);
}
