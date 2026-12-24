const MAX_LENGTH = 40;

/** Turns a task title into a short branch name that is free in the project */
export function branchNameFor(title: string, isTaken: (name: string) => boolean): string {
  const words = title
    .normalize('NFKD')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[\u0300-\u036f'’]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

  let base = '';
  for (const word of words) {
    const next = base ? `${base}-${word}` : word.slice(0, MAX_LENGTH);
    if (next.length > MAX_LENGTH) break;
    base = next;
  }
  base ||= 'task';

  let name = base;
  for (let suffix = 2; isTaken(name); suffix++) name = `${base}-${suffix}`;
  return name;
}
