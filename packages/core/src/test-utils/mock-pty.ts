import type { IPty } from '../utils/shell';

export interface MockPty extends IPty {
  killed: boolean;
  onDataCallback?: (data: string) => void;
  onExitCallback?: (code: number) => void;
}

export function createMockPty(): MockPty {
  const mockPty: MockPty = {
    killed: false,
    // No process backs this PTY, so it must not carry a pid that could be real
    pid: 0,
    onData: (callback) => {
      mockPty.onDataCallback = callback;
      return { dispose: () => (mockPty.onDataCallback = undefined) };
    },
    onExit: (callback) => {
      mockPty.onExitCallback = (code) => callback({ exitCode: code });
      return { dispose: () => (mockPty.onExitCallback = undefined) };
    },
    write: () => {},
    resize: () => {},
    kill: () => {
      mockPty.killed = true;
      mockPty.onExitCallback?.(0);
    }
  };
  return mockPty;
}
