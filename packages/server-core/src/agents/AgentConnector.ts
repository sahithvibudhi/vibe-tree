import type { AgentConnection, AgentKind } from '@vibetree/core';

/** One change to an agent's user configuration that can be made and undone */
export interface ConfigPart {
  isInstalled(): Promise<boolean>;
  /** Also replaces what an older version installed */
  install(): Promise<void>;
  remove(): Promise<void>;
}

/** Sets one agent up to work with VibeTree by changing that agent's user configuration */
export class AgentConnector {
  constructor(
    private readonly agent: AgentKind,
    private readonly configPath: string,
    private readonly parts: ConfigPart[]
  ) {}

  async status(): Promise<AgentConnection> {
    const installed = await this.installed();
    const connected = installed.every(Boolean);
    return {
      agent: this.agent,
      connected,
      ...(!connected &&
        installed.some(Boolean) && { problem: 'Part of its VibeTree setup is missing' }),
      configPath: this.configPath
    };
  }

  async connect(): Promise<AgentConnection> {
    for (const part of this.parts) await part.install();
    return this.status();
  }

  async disconnect(): Promise<AgentConnection> {
    for (const part of this.parts) await part.remove();
    return this.status();
  }

  /** Brings a connection made by an older VibeTree up to date. Does nothing when not connected */
  async refresh(): Promise<void> {
    if ((await this.installed()).some(Boolean)) await this.connect();
  }

  private installed(): Promise<boolean[]> {
    return Promise.all(this.parts.map((part) => part.isInstalled()));
  }
}
