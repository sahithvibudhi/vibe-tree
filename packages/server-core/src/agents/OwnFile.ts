import fs from 'fs/promises';
import path from 'path';
import type { ConfigPart } from './AgentConnector';
import { readConfigFile, writeConfigFile } from './config-file';

/** A file that belongs to VibeTree alone, in a folder the agent loads */
export class OwnFile implements ConfigPart {
  constructor(
    private readonly file: string,
    private readonly content: string,
    /** Set when the file sits in a folder of its own */
    private readonly removeFolder = false
  ) {}

  async isInstalled(): Promise<boolean> {
    return (await readConfigFile(this.file)) !== null;
  }

  install(): Promise<void> {
    return writeConfigFile(this.file, this.content);
  }

  async remove(): Promise<void> {
    await fs.rm(this.file, { force: true });
    // Fails when the user keeps something else there
    if (this.removeFolder) await fs.rmdir(path.dirname(this.file)).catch(() => {});
  }
}
