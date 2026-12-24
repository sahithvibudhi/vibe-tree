import type { AgentConnection } from '@vibetree/core';

/** Sets one agent up to report to VibeTree by changing that agent's user configuration */
export interface AgentConnector {
  status(): Promise<AgentConnection>;
  connect(): Promise<AgentConnection>;
  disconnect(): Promise<AgentConnection>;
  /** Brings a connection made by an older VibeTree up to date. Does nothing when not connected */
  refresh(): Promise<void>;
}
