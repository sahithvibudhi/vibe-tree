import '@testing-library/jest-dom';
import { vi } from 'vitest';

// jsdom does not implement ResizeObserver, which terminals rely on for fit
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
window.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;

// Mock matchMedia
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation((query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn()
  }))
});

// Mock window.electronAPI
Object.defineProperty(window, 'electronAPI', {
  writable: true,
  value: {
    app: {
      getInfo: vi.fn(() => Promise.resolve({ version: '1.2.3', homeDir: '/home/sam' }))
    },
    schedulerHistory: {
      get: vi.fn(() => Promise.resolve([])),
      add: vi.fn(() => Promise.resolve()),
      clear: vi.fn(() => Promise.resolve())
    },
    notification: {
      getSettings: vi.fn(() => Promise.resolve({ enabled: true, sounds: false })),
      updateSettings: vi.fn(() => Promise.resolve()),
      resetSettings: vi.fn(() => Promise.resolve()),
      getPermissionStatus: vi.fn(() =>
        Promise.resolve({
          supported: true,
          authorized: true,
          authorizationStatus: 'authorized'
        })
      ),
      openSystemSettings: vi.fn(() => Promise.resolve()),
      showTest: vi.fn(() => Promise.resolve(true)),
      onSettingsChanged: vi.fn(() => () => {})
    },
    claudeNotification: {
      enable: vi.fn(() => Promise.resolve(true)),
      disable: vi.fn(() => Promise.resolve()),
      isEnabled: vi.fn(() => Promise.resolve(false)),
      markUserInput: vi.fn(() => Promise.resolve()),
      onClicked: vi.fn(() => () => {})
    },
    recentProjects: {
      get: vi.fn(() => Promise.resolve([])),
      add: vi.fn(() => Promise.resolve()),
      remove: vi.fn(() => Promise.resolve()),
      clear: vi.fn(() => Promise.resolve()),
      onOpenProject: vi.fn(() => () => {}),
      onOpenRecentProject: vi.fn(() => () => {})
    },
    appSettings: {
      get: vi.fn(() =>
        Promise.resolve({
          hasSeenOnboarding: true,
          openProjects: [],
          frontProject: null,
          defaultAgent: null
        })
      ),
      update: vi.fn(() => Promise.resolve())
    },
    telemetry: {
      get: vi.fn(() => Promise.resolve({ available: true, consent: 'unset' })),
      setConsent: vi.fn(() => Promise.resolve({ available: true, consent: 'granted' })),
      onChanged: vi.fn(() => () => {})
    },
    theme: {
      get: vi.fn(() => Promise.resolve('light')),
      setTitleBar: vi.fn(() => Promise.resolve()),
      onChange: vi.fn(() => () => {})
    },
    terminalSettings: {
      get: vi.fn(() =>
        Promise.resolve({
          fontFamily: 'Menlo, monospace',
          fontSize: 14,
          cursorBlink: true,
          scrollback: 10000,
          tabStopWidth: 4,
          setLocaleVariables: true
        })
      ),
      update: vi.fn(() => Promise.resolve()),
      reset: vi.fn(() => Promise.resolve()),
      getFonts: vi.fn(() => Promise.resolve(['Menlo, monospace', 'monospace'])),
      onChange: vi.fn(() => () => {})
    },
    shell: {
      openExternal: vi.fn(() => Promise.resolve()),
      terminateForWorktree: vi.fn(() => Promise.resolve({ success: true, count: 0 }))
    }
  }
});
