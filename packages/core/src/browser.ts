// Browser-safe exports only (no Node.js dependencies)

// Export all types (types are safe for browser)
export * from './types';
export * from './types/diff';

// Export adapter interfaces (these are just interfaces/classes with no Node.js deps)
export { CommunicationAdapter, BaseAdapter } from './adapters/CommunicationAdapter';
export { WebSocketAdapter } from './adapters/WebSocketAdapter';

// Export the IPty interface type only (no node-pty implementation)
export type { IPty } from './utils/shell';

// Export shell escape utility (no Node.js dependencies)
export { escapeShellPath } from './utils/shell-escape';

// Agent activity detection (pure string processing, browser-safe)
export * from './utils/agent-activity';
export * from './utils/agent-states';

export * from './utils/worktree-list';
export * from './utils/tasks';

// Version info
export const VERSION = '0.0.1';
