import fs from 'fs/promises';
import path from 'path';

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
