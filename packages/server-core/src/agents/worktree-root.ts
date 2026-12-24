import fs from 'fs/promises';
import path from 'path';

/** The nearest folder at or above `directory` that holds a .git entry */
export async function findWorktreeRoot(directory: string): Promise<string | null> {
  for (let current = path.resolve(directory); ; current = path.dirname(current)) {
    const isRoot = await fs.stat(path.join(current, '.git')).then(
      () => true,
      () => false
    );
    if (isRoot) return current;
    if (current === path.dirname(current)) return null;
  }
}

export async function isSameFolder(a: string, b: string): Promise<boolean> {
  if (a === b) return true;
  try {
    return (await fs.realpath(a)) === (await fs.realpath(b));
  } catch {
    return false;
  }
}
