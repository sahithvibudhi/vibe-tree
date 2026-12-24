import fs from 'fs/promises';
import type { AgentConnection, AgentKind } from '@vibetree/core';
import { readConfigFile, writeConfigFile } from './config-file';
import type { AgentConnector } from './connector';

/** Connects an agent that loads every file in a folder, by adding one of our own */
export class PluginConnection implements AgentConnector {
  constructor(
    private readonly agent: AgentKind,
    private readonly configPath: string,
    private readonly source: string
  ) {}

  async status(): Promise<AgentConnection> {
    const connected = (await readConfigFile(this.configPath)) !== null;
    return { agent: this.agent, connected, configPath: this.configPath };
  }

  async connect(): Promise<AgentConnection> {
    await writeConfigFile(this.configPath, this.source);
    return this.status();
  }

  async disconnect(): Promise<AgentConnection> {
    await fs.rm(this.configPath, { force: true });
    return this.status();
  }

  async refresh(): Promise<void> {
    if ((await this.status()).connected) await this.connect();
  }
}
