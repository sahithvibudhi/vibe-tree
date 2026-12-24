import { useEffect, useRef, useState, useCallback } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebLinksAddon } from '@xterm/addon-web-links';
import { SerializeAddon } from '@xterm/addon-serialize';
import { Unicode11Addon } from '@xterm/addon-unicode11';
import { SearchAddon } from '@xterm/addon-search';
import { Button } from './ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from './ui/dropdown-menu';
import { Code2, Columns2, Rows2, X, Search, Clock, Bell, BellOff } from 'lucide-react';
import { useToast } from './ui/use-toast';
import { escapeShellPath } from '@vibetree/core';
import '@xterm/xterm/css/xterm.css';
import type { TerminalSettings } from '@vibetree/core';
import { SchedulerDialog, type SchedulerConfig } from './SchedulerDialog';
import { backend } from '../services/backend';

interface ClaudeTerminalProps {
  worktreePath: string;
  projectId?: string;
  theme?: 'light' | 'dark';
  isVisible?: boolean;
  terminalId?: string;
  onSplitVertical?: () => void;
  onSplitHorizontal?: () => void;
  onClose?: () => void;
  canClose?: boolean;
  onProcessIdChange?: (processId: string) => void;
}

// Cache for terminal states per worktree
const terminalStateCache = new Map<string, string>();

// Cache for scheduler states per process ID
interface SchedulerState {
  config: SchedulerConfig;
  isRunning: boolean;
  timeoutId: NodeJS.Timeout | null;
}
const schedulerStateCache = new Map<string, SchedulerState>();

// Export the cache for external access
export { schedulerStateCache };

// Custom event for scheduler state changes
export const SCHEDULER_STATE_CHANGED_EVENT = 'scheduler-state-changed';

// Track active schedulers by worktree path
const activeSchedulersByWorktree = new Map<string, Set<string>>();

// Export for external access
export { activeSchedulersByWorktree };

// Helper to broadcast scheduler state changes with worktree path
const broadcastSchedulerStateChange = (
  worktreePath: string,
  processId: string,
  isRunning: boolean
) => {
  // Update the worktree-based tracking
  if (isRunning) {
    if (!activeSchedulersByWorktree.has(worktreePath)) {
      activeSchedulersByWorktree.set(worktreePath, new Set());
    }
    activeSchedulersByWorktree.get(worktreePath)!.add(processId);
  } else {
    const schedulers = activeSchedulersByWorktree.get(worktreePath);
    if (schedulers) {
      schedulers.delete(processId);
      if (schedulers.size === 0) {
        activeSchedulersByWorktree.delete(worktreePath);
      }
    }
  }

  window.dispatchEvent(
    new CustomEvent(SCHEDULER_STATE_CHANGED_EVENT, {
      detail: { worktreePath, processId, isRunning }
    })
  );
};

export function ClaudeTerminal({
  worktreePath,
  theme = 'dark',
  isVisible = true,
  terminalId,
  onSplitVertical,
  onSplitHorizontal,
  onClose,
  canClose = false,
  onProcessIdChange
}: ClaudeTerminalProps) {
  const terminalRef = useRef<HTMLDivElement>(null);
  const [terminal, setTerminal] = useState<Terminal | null>(null);
  const processIdRef = useRef<string>('');
  const fitAddonRef = useRef<FitAddon | null>(null);
  const serializeAddonRef = useRef<SerializeAddon | null>(null);
  const searchAddonRef = useRef<SearchAddon | null>(null);
  const removeListenersRef = useRef<Array<() => void>>([]);
  // Guards startShell against concurrent runs (StrictMode double-invoke,
  // fast worktree switches): a stale run must not register listeners, or
  // every keystroke gets written to the PTY once per leaked listener
  const startEpochRef = useRef(0);
  const shellExitedRef = useRef(false);
  const [shellRestarts, setShellRestarts] = useState(0);
  const [detectedIDEs, setDetectedIDEs] = useState<Array<{ name: string; command: string }>>([]);
  const [searchVisible, setSearchVisible] = useState(false);
  const searchVisibleRef = useRef(false);
  searchVisibleRef.current = searchVisible;
  const [searchQuery, setSearchQuery] = useState('');
  const [terminalSettings, setTerminalSettings] = useState<TerminalSettings | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  // Which pane owns the keyboard: with several terminals in a grid this is
  // otherwise only visible by cursor blink
  const [isFocused, setIsFocused] = useState(false);
  const { toast } = useToast();

  // Scheduler state - only UI state in component, actual scheduler state in cache
  const [schedulerDialogOpen, setSchedulerDialogOpen] = useState(false);
  // Force re-render when scheduler state changes
  const [, setSchedulerUpdateTrigger] = useState(0);
  const commandInProgressRef = useRef(false);
  // AbortController to cancel pending scheduler promises on unmount
  const schedulerAbortControllerRef = useRef<AbortController>(new AbortController());

  // Track process ID in state for proper effect dependencies
  const [currentProcessId, setCurrentProcessId] = useState<string>('');

  // Notification toggle state - always starts disabled
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);

  // Handle notification toggle - all logic is in main process now
  const handleNotificationToggle = useCallback(async () => {
    if (!currentProcessId) return;

    if (notificationsEnabled) {
      // Disable notifications
      await window.electronAPI.claudeNotification.disable(currentProcessId);
      setNotificationsEnabled(false);
    } else {
      // Check if Claude is running before enabling
      const result = await window.electronAPI.shell.getForegroundProcess(currentProcessId);
      const isClaudeRunning = result?.command?.toLowerCase().includes('claude') ?? false;

      if (isClaudeRunning) {
        // Enable notifications in main process
        await window.electronAPI.claudeNotification.enable(currentProcessId);
        setNotificationsEnabled(true);
      } else {
        toast({
          title: 'Claude not detected',
          description: 'Please run Claude in this terminal to enable notifications.',
          variant: 'destructive'
        });
      }
    }
  }, [currentProcessId, notificationsEnabled, toast]);

  // Helper functions to work with scheduler cache
  const getSchedulerState = useCallback(() => {
    if (!processIdRef.current) return null;
    return schedulerStateCache.get(processIdRef.current) || null;
  }, []);

  const updateSchedulerState = useCallback(
    (update: Partial<SchedulerState> | null) => {
      if (!processIdRef.current) return;

      const isRunning = update?.isRunning ?? false;

      if (update === null) {
        schedulerStateCache.delete(processIdRef.current);
      } else {
        const current = schedulerStateCache.get(processIdRef.current);
        schedulerStateCache.set(processIdRef.current, {
          ...current,
          ...update
        } as SchedulerState);
      }
      // Trigger re-render
      setSchedulerUpdateTrigger((prev) => prev + 1);
      // Broadcast change for external listeners (e.g., WorktreePanel)
      broadcastSchedulerStateChange(worktreePath, processIdRef.current, isRunning);
    },
    [worktreePath]
  );

  // Search functionality
  const handleSearch = useCallback((query: string, direction: 'next' | 'previous' = 'next') => {
    if (!searchAddonRef.current || !query) return;

    if (direction === 'next') {
      searchAddonRef.current.findNext(query);
    } else {
      searchAddonRef.current.findPrevious(query);
    }
  }, []);

  const handleSearchInputChange = useCallback(
    (value: string) => {
      setSearchQuery(value);
      if (value) {
        handleSearch(value);
      }
    },
    [handleSearch]
  );

  // Scheduler functionality
  const stopScheduler = useCallback(async () => {
    const schedulerState = getSchedulerState();
    if (schedulerState?.timeoutId) {
      clearTimeout(schedulerState.timeoutId);
    }

    // Wait for any in-progress command to complete naturally instead of cancelling it
    // This prevents partial commands from appearing in the terminal
    while (commandInProgressRef.current) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }

    // Additional small delay to ensure the shell has processed the ENTER key
    // and the command output has been fully rendered in the terminal
    await new Promise((resolve) => setTimeout(resolve, 100));

    // Clear from cache when explicitly stopped
    updateSchedulerState(null);
  }, [getSchedulerState, updateSchedulerState]);

  const sendScheduledCommand = useCallback(
    (command: string, delayMs: number): Promise<boolean> => {
      if (!processIdRef.current || !terminal) return Promise.resolve(false);

      // Prevent overlapping command executions by checking if one is already in progress
      if (commandInProgressRef.current) {
        console.warn('Command already in progress, skipping overlapping execution');
        return Promise.resolve(false);
      }

      commandInProgressRef.current = true;

      // Simulate typing through xterm terminal instance
      // This ensures the input goes through the same path as real user typing,
      // which is critical for interactive apps like Claude Code that process
      // input character-by-character in raw terminal mode

      return new Promise<boolean>((resolve) => {
        // Type each character with a small delay to simulate realistic typing
        let charIndex = 0;
        const typeNextChar = () => {
          if (charIndex < command.length) {
            const char = command[charIndex];
            // Send to PTY
            backend.shell.write(processIdRef.current, char);
            charIndex++;
            setTimeout(typeNextChar, 10); // 10ms between characters
          } else {
            // After all characters, wait before sending ENTER key (\r)
            // Use min(delayMs/2, 1000) to ensure we don't wait too long for short intervals
            // but also don't exceed 1 second for long intervals
            const enterKeyDelay = Math.min(delayMs / 2, 1000);
            setTimeout(() => {
              backend.shell.write(processIdRef.current, '\r');
              commandInProgressRef.current = false;
              resolve(true);
            }, enterKeyDelay);
          }
        };

        typeNextChar();
      });
    },
    [terminal]
  );

  const startScheduler = useCallback(
    async (config: SchedulerConfig) => {
      // Stop any existing scheduler
      await stopScheduler();

      if (config.repeat) {
        // For repeat mode, use chained setTimeout to ensure each command completes
        // before the next one starts. This prevents overlapping executions that
        // cause gibberish input, especially after machine sleep/wake.
        const scheduleNext = async (): Promise<void> => {
          // Check if component unmounted (abort signal)
          if (schedulerAbortControllerRef.current.signal.aborted) {
            updateSchedulerState(null);
            return;
          }

          // Wait for the delay interval
          await new Promise<void>((resolve) => {
            const timeoutId = setTimeout(resolve, config.delayMs);
            // Update cache with timeout ID
            updateSchedulerState({
              config,
              isRunning: true,
              timeoutId
            });
          });

          // Check again after delay - component may have unmounted during wait
          if (schedulerAbortControllerRef.current.signal.aborted) {
            updateSchedulerState(null);
            return;
          }

          // Check if scheduler is still running before executing the command
          // This prevents race conditions where stopScheduler() is called during the delay
          const stateBeforeCommand = getSchedulerState();
          if (!stateBeforeCommand?.isRunning) {
            // Scheduler was stopped during the delay, clean up
            updateSchedulerState(null);
            return;
          }

          // Execute the command and wait for it to complete
          await sendScheduledCommand(config.command, config.delayMs);

          // Check if scheduler is still running after command execution
          const currentState = getSchedulerState();
          if (currentState?.isRunning) {
            // Recursively schedule next execution
            // This intentionally creates a promise chain that continues until stopped
            return scheduleNext();
          } else {
            // For one-time mode or if stopped, clean up
            updateSchedulerState(null);
          }
        };

        // Start the chain and store the promise to allow proper cleanup
        void scheduleNext();
      } else {
        // For one-time mode, use setTimeout
        const timeoutId = setTimeout(async () => {
          await sendScheduledCommand(config.command, config.delayMs);
          updateSchedulerState(null);
        }, config.delayMs);

        // Update cache with new state
        updateSchedulerState({
          config,
          isRunning: true,
          timeoutId
        });
      }

      setSchedulerDialogOpen(false);
    },
    [stopScheduler, sendScheduledCommand, getSchedulerState, updateSchedulerState]
  );

  const handleSchedulerStop = useCallback(async () => {
    await stopScheduler();
  }, [stopScheduler]);

  // Reset AbortController on mount and setup window unload cleanup
  // This ensures:
  // 1. AbortController is fresh on each mount (fixes project switch persistence)
  // 2. Cleanup only happens on window close/Playwright teardown
  useEffect(() => {
    // Reset AbortController on each mount to handle project switches
    // Without this reset, the aborted state persists when remounting the same component
    schedulerAbortControllerRef.current = new AbortController();

    // Setup cleanup for window close/Playwright teardown
    const handleUnload = () => {
      schedulerAbortControllerRef.current.abort();
    };

    window.addEventListener('beforeunload', handleUnload);

    return () => {
      window.removeEventListener('beforeunload', handleUnload);
    };
  }, []);

  // Load terminal settings and listen for changes
  useEffect(() => {
    // Load initial settings
    window.electronAPI.terminalSettings.get().then(setTerminalSettings);

    // Listen for settings changes
    const unsubscribe = window.electronAPI.terminalSettings.onChange((newSettings) => {
      setTerminalSettings(newSettings);
    });

    return () => {
      unsubscribe();
    };
  }, []);

  // Create terminal with initial settings
  useEffect(() => {
    if (!terminalRef.current) return;

    // Patch window.open to handle xterm-addon-web-links default behavior
    // The default handler calls window.open() without URL, then sets location.href
    // This causes issues in Electron because setWindowOpenHandler doesn't get the URL
    const originalWindowOpen = window.open;
    const patchedWindowOpen = function (this: Window, ...args: unknown[]): Window | null {
      // If called without URL (xterm's pattern), return a fake window that captures href assignment
      if (
        args.length === 0 ||
        args[0] === '' ||
        args[0] === 'about:blank' ||
        args[0] === undefined
      ) {
        const fakeWindow = {
          opener: null,
          location: {
            set href(url: string) {
              // Open the URL in external browser
              window.electronAPI.shell.openExternal(url).catch((error: Error) => {
                console.error('Failed to open external link:', url, error);
              });
            },
            get href() {
              return '';
            }
          }
        };
        return fakeWindow as unknown as Window;
      }
      // Otherwise, use original behavior
      return originalWindowOpen.apply(this, args as Parameters<typeof originalWindowOpen>);
    };
    window.open = patchedWindowOpen.bind(window);

    // If we don't have settings yet, load defaults
    const settings = terminalSettings || {
      fontFamily: 'Menlo, Monaco, "Courier New", monospace',
      fontSize: 14,
      cursorBlink: true,
      scrollback: 10000,
      tabStopWidth: 4
    };

    // Create terminal instance with theme-aware colors
    const getTerminalTheme = (currentTheme: 'light' | 'dark') => {
      if (currentTheme === 'light') {
        return {
          background: '#ffffff',
          foreground: '#000000',
          cursor: '#000000',
          cursorAccent: '#ffffff',
          selectionBackground: '#b5b5b5',
          black: '#000000',
          red: '#cd3131',
          green: '#0dbc79',
          yellow: '#e5e510',
          blue: '#2472c8',
          magenta: '#bc3fbc',
          cyan: '#11a8cd',
          white: '#e5e5e5',
          brightBlack: '#666666',
          brightRed: '#f14c4c',
          brightGreen: '#23d18b',
          brightYellow: '#f5f543',
          brightBlue: '#3b8eea',
          brightMagenta: '#d670d6',
          brightCyan: '#29b8db',
          brightWhite: '#e5e5e5'
        };
      } else {
        return {
          background: '#000000',
          foreground: '#ffffff',
          cursor: '#ffffff',
          cursorAccent: '#000000',
          selectionBackground: '#4a4a4a',
          black: '#000000',
          red: '#cd3131',
          green: '#0dbc79',
          yellow: '#e5e510',
          blue: '#2472c8',
          magenta: '#bc3fbc',
          cyan: '#11a8cd',
          white: '#e5e5e5',
          brightBlack: '#666666',
          brightRed: '#f14c4c',
          brightGreen: '#23d18b',
          brightYellow: '#f5f543',
          brightBlue: '#3b8eea',
          brightMagenta: '#d670d6',
          brightCyan: '#29b8db',
          brightWhite: '#e5e5e5'
        };
      }
    };

    const term = new Terminal({
      theme: getTerminalTheme(theme),
      fontFamily: settings.fontFamily,
      fontSize: settings.fontSize,
      lineHeight: 1.2,
      cursorBlink: settings.cursorBlink,
      allowTransparency: false,
      scrollback: settings.scrollback,
      tabStopWidth: settings.tabStopWidth,
      // Handle screen clearing properly
      windowsMode: false,
      // Allow proposed API for Unicode11 addon
      allowProposedApi: true,
      // Enable Option key as Meta on macOS
      macOptionIsMeta: true
    });

    // Add addons
    const fitAddon = new FitAddon();
    fitAddonRef.current = fitAddon;

    // Configure WebLinksAddon with custom handler for opening links
    // We must provide a custom handler because the default behavior calls window.open()
    // without the URL, which causes Electron to open about:blank
    const webLinksAddon = new WebLinksAddon((_event, uri) => {
      // Validate that the URI is a valid URL with a recognized protocol
      // This prevents trying to open terminal output that looks like URLs but aren't
      const validProtocols = ['http:', 'https:', 'ftp:', 'ftps:', 'file:', 'mailto:', 'tel:'];
      try {
        const parsedUrl = new URL(uri);
        if (!validProtocols.includes(parsedUrl.protocol)) {
          console.warn('Ignoring link with unrecognized protocol:', uri);
          return;
        }
      } catch (error) {
        // URI is not a valid URL, ignore it
        console.warn('Ignoring invalid URL:', uri);
        return;
      }

      // Open in default system browser using Electron's shell.openExternal
      window.electronAPI.shell.openExternal(uri).catch((error) => {
        console.error('Failed to open external link:', uri, error);
      });
    });
    term.loadAddon(webLinksAddon);

    const serializeAddon = new SerializeAddon();
    serializeAddonRef.current = serializeAddon;
    term.loadAddon(serializeAddon);

    const unicode11Addon = new Unicode11Addon();
    term.loadAddon(unicode11Addon);

    const searchAddon = new SearchAddon();
    searchAddonRef.current = searchAddon;
    term.loadAddon(searchAddon);

    // Open terminal in container
    term.open(terminalRef.current);

    // Load fit addon after terminal is opened
    term.loadAddon(fitAddon);

    // Activate unicode addon
    unicode11Addon.activate(term);

    // Fit and focus after a small delay to ensure proper rendering
    setTimeout(() => {
      try {
        // Ensure the terminal container has dimensions before fitting
        if (
          terminalRef.current &&
          terminalRef.current.offsetWidth > 0 &&
          terminalRef.current.offsetHeight > 0
        ) {
          fitAddon.fit();
        }
        term.focus();
      } catch (err) {
        console.error('Error during initial fit:', err);
        // Try to focus without fit
        term.focus();
      }
    }, 100);

    setTerminal(term);

    // Handle bell character - play sound when bell is triggered
    const bellDisposable = term.onBell(() => {
      console.log('Bell triggered in ClaudeTerminal!');
      // Create an audio element and play the bell sound
      const audio = new Audio(
        'data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+DyvmwhCSuBzvLZijYIG2m98OGiUSATVqzn77FgGwc4k9n1znksBSh+zPLaizsIGWi58OKjTQ8NTqbi78BkHQU2ktXwy3YqBSh+zPDaizsIGWi58OKjTQ8NTqbi78BkHQU2ktXwy3YqBSh+zPDaizsIGWi58OKjTQ8NTqbi78BkHQU2ktXwy3YqBSh+zPDaizsIGWi58OKjTQ8NTqbi78BkHQU2ktXwy3YqBSh+zPDaizsIGWi58OKjTQ8NTqbi78BkHQU2ktXwy3YqBSh+zPDaizsIGWi58OKjTQ8NTqbi78BkHQU2ktXwy3YqBSh+zPDaizsIGWi58OKjTQ8NTqbi78BkHQU2ktXwy3YqBSh+zPDaizsIGWi58OKjTQ8NTqbi78BkHQU2ktXwy3YqBSh+zPDaizsIGWi58OKjTQ8NTqbi78BkHQU2ktXwy3YqBSh+zPDaizsIGWi58OKjTQ8NTqbi78BkHQU2ktXwy3YqBSh+zPDaizsIGWi58OKjTQ8NTqbi78BkHQU2ktXwy3YqBSh+zPDaizsIGWi58OKjTQ8NTqbi78BkHQU2ktXwy3YqBSh+zPDaizsIGWi58OKjTQ8NTqbi78BkHQU2ktXwy3YqBSh+zPDaizsIGWi58OKjTQ8NTqbi78BkHQU2ktXwy3YqBSh+zPDaizsIGWi58OKjTQ8NTqbi78BkHQU2ktXwy3YqBSh+zPDaizsIGWi58OKjTQ8NTqbi78BkHQU2ktXwy3YqBSh+zPDaizsIGWi58OKjTQ8NTqbi78BkHQU2ktXwy3YqBSh+zPDaizsIGWi58OKjTQ8NTqbi78BkHQU2ktXwy3YqBSN3yfDTgDAJInfN9NuLOgoUYrfp56ZSFApGn+DyvmwhCSuBzvLZijYIG2m98OGiUSATVqzn77FgGwc4k9n1znksBSh+zPLaizsIGWi58OKjTQ8NTqbi78BkHQU2ktXwy3YqBSh+zPDaizsIGWi58OKjTQ8NTqbi78BkHQU2ktXwy3YqBSh+zPDaizsIGWi58OKjTQ8NTqbi78BkHQU2ktXwy3YqBSh+zPDaizsIGWi58OKjTQ8NTqbi78BkHQU2ktXwy3YqBSh+zPDaizsIGWi58OKjTQ8NTqbi78BkHQU2ktXwy3YqBSh+zPDaizsIGWi58OKjTQ8NTqbi78BkHQU2ktXwy3YqBSh+zPDaizsIGWi58OKjTQ8NTqbi78BkHQU2ktXwy3YqBSh+zPDaizsIGWi58OKjTQ8NTqbi78BkHQU2ktXwy3YqBSh+zPDaizsIGWi58OKjTQ8NTqbi78BkHQU2ktXwy3YqBSh+zPDaizsIGWi58OKjTQ8NTqbi78BkHQU2ktXwy3YqBSh+zPDaizsIGWi58OKjTQ8NTqbi78BkHQ=='
      );
      audio.volume = 0.5; // Set volume to 50%
      console.log('Playing bell sound at 50% volume...');
      audio
        .play()
        .then(() => {
          console.log('Bell sound played successfully');
        })
        .catch((err) => {
          console.error('Bell sound playback failed:', err);
        });
    });

    // Handle keyboard shortcuts for search. This effect runs once, so read
    // the latest visibility through a ref instead of the stale closure value
    const keyDisposable = term.onKey((e) => {
      const { domEvent } = e;
      // Ctrl+F or Cmd+F to toggle search
      if ((domEvent.ctrlKey || domEvent.metaKey) && domEvent.key === 'f') {
        domEvent.preventDefault();
        setSearchVisible((visible) => !visible);
      }
      // Escape to close search
      if (domEvent.key === 'Escape' && searchVisibleRef.current) {
        setSearchVisible(false);
        setSearchQuery('');
        term.focus();
      }
    });

    // Refit when this terminal's container changes size. The observer sees
    // window resizes, splits, and divider drags alike, so no window-level
    // listener or synthetic resize events are needed. The debounce timer is
    // per instance: a shared timer would let terminals cancel each other's
    // pending refits, leaving all but one pane mis-sized after a split.
    let resizeDebounceTimer: ReturnType<typeof setTimeout> | undefined;
    const handleResize = () => {
      if (
        terminalRef.current &&
        terminalRef.current.offsetWidth > 0 &&
        terminalRef.current.offsetHeight > 0
      ) {
        try {
          const prevCols = term.cols;
          const prevRows = term.rows;
          fitAddon.fit();
          // Only bother the PTY when the grid actually changed
          if (processIdRef.current && (term.cols !== prevCols || term.rows !== prevRows)) {
            backend.shell.resize(processIdRef.current, term.cols, term.rows);
          }
        } catch (err) {
          console.error('Error during resize fit:', err);
        }
      }
    };

    const resizeObserver = new ResizeObserver(() => {
      clearTimeout(resizeDebounceTimer);
      resizeDebounceTimer = setTimeout(handleResize, 50);
    });

    // Observe the terminal container
    if (terminalRef.current) {
      resizeObserver.observe(terminalRef.current);
    }

    return () => {
      console.log(`[ClaudeTerminal] Cleanup for: ${worktreePath}`);
      clearTimeout(resizeDebounceTimer);
      resizeObserver.disconnect();
      // Restore original window.open
      window.open = originalWindowOpen;
      // Clean up listeners
      removeListenersRef.current.forEach((remove) => remove());
      removeListenersRef.current = [];
      bellDisposable.dispose();
      keyDisposable.dispose();
      term.dispose();
    };
  }, []); // Empty dependency array - terminal only initializes once

  // Save terminal state before unmounting or changing worktree
  useEffect(() => {
    return () => {
      if (terminal && serializeAddonRef.current && processIdRef.current) {
        // Save the current terminal state
        const serializedState = serializeAddonRef.current.serialize();
        terminalStateCache.set(processIdRef.current, serializedState);
      }
    };
  }, [terminal, worktreePath]);

  // Notify parent about process ID changes
  useEffect(() => {
    if (currentProcessId && onProcessIdChange) {
      onProcessIdChange(currentProcessId);
    }
  }, [currentProcessId, onProcessIdChange]);

  // Terminal cleanup is now handled by TerminalManager when closing
  // This component no longer handles PTY termination directly

  // Auto-start shell when worktree changes
  useEffect(() => {
    if (!terminal || !worktreePath) return;

    const epoch = ++startEpochRef.current;
    const isRestart = shellExitedRef.current;
    shellExitedRef.current = false;

    // Clean up old listeners first
    removeListenersRef.current.forEach((remove) => remove());
    removeListenersRef.current = [];

    const startShell = async () => {
      try {
        // Get current terminal dimensions
        const cols = terminal.cols;
        const rows = terminal.rows;

        const result = await backend.shell.start(worktreePath, cols, rows, false, terminalId);

        // A newer run started while we awaited: registering listeners now
        // would leak them past this run's cleanup and duplicate input
        if (epoch !== startEpochRef.current) {
          return;
        }

        if (!result.success) {
          terminal.writeln(`\r\nError: ${result.error || 'Failed to start shell'}\r\n`);
          return;
        }

        processIdRef.current = result.processId!;
        setCurrentProcessId(result.processId!);
        console.log(
          `Shell started: ${result.processId}, isNew: ${result.isNew}, worktree: ${worktreePath}`
        );

        // IMPORTANT: Sync notification state with main process
        // Renderer always starts with notifications disabled, so disable in main process too
        // This prevents stale "enabled" state from previous window sessions
        await window.electronAPI.claudeNotification.disable(result.processId!);

        // Scheduler state is already in cache and will be read when needed
        // No need to restore to component state - we read directly from cache
        const cachedScheduler = schedulerStateCache.get(result.processId!);
        if (cachedScheduler && cachedScheduler.isRunning) {
          console.log(`Scheduler already running for process ${result.processId}`);
          // Trigger a re-render to show scheduler UI
          setSchedulerUpdateTrigger((prev) => prev + 1);
        }

        // Handle terminal state
        if (result.isNew) {
          // Output from the shell that exited stays readable above the new one
          if (!isRestart) terminal.clear();
        } else {
          // Prefer the local serialized snapshot (preserves colors and cursor
          // across tab switches); fall back to the server-side scrollback
          // buffer, which survives window reloads
          const cachedState = terminalStateCache.get(result.processId!) ?? result.buffer;
          terminal.clear();

          // Deferred so the terminal has finished mounting
          setTimeout(() => {
            if (cachedState) {
              terminal.write(cachedState);
            }
          }, 50);
        }

        // Focus terminal
        terminal.focus();

        // Set initial PTY size
        if (fitAddonRef.current && terminalRef.current) {
          // Give the terminal time to render before fitting
          setTimeout(() => {
            try {
              // Ensure the terminal container has dimensions
              if (
                terminalRef.current &&
                terminalRef.current.offsetWidth > 0 &&
                terminalRef.current.offsetHeight > 0
              ) {
                fitAddonRef.current!.fit();
                backend.shell.resize(result.processId!, terminal.cols, terminal.rows);
              } else {
                // Use default dimensions if container not ready
                backend.shell.resize(result.processId!, 80, 24);
              }
            } catch (err) {
              console.error('Error during PTY resize fit:', err);
              // Still try to resize with default cols/rows
              backend.shell.resize(result.processId!, 80, 24);
            }
          }, 100);
        }

        // Handle terminal input - pass to PTY and mark user input for notifications
        const disposable = terminal.onData((data) => {
          if (processIdRef.current) {
            backend.shell.write(processIdRef.current, data);
            // Only mark user input when user presses ENTER (sends prompt to Claude)
            // This prevents resetting notification flag on every keystroke
            // which would cause duplicate notifications while typing
            if (data === '\r' || data === '\n' || data.includes('\r') || data.includes('\n')) {
              window.electronAPI.claudeNotification.markUserInput(processIdRef.current);
            }
          } else if (shellExitedRef.current && data === '\r') {
            setShellRestarts((count) => count + 1);
          }
        });

        // Set up output listener
        const removeOutputListener = backend.shell.onOutput(result.processId!, (data) => {
          terminal.write(data);
          // Note: Notification logic is now handled in main process
          // Main process receives output directly and detects Claude state
        });

        // Set up exit listener
        const removeExitListener = backend.shell.onExit(result.processId!, (code) => {
          terminal.writeln(
            `\r\n[Shell exited with code ${code}. Press Enter to start a new shell.]`
          );
          const exitedProcessId = processIdRef.current;
          processIdRef.current = '';
          shellExitedRef.current = true;
          setNotificationsEnabled(false);

          // Clean up scheduler state when PTY exits
          if (exitedProcessId) {
            const cachedScheduler = schedulerStateCache.get(exitedProcessId);
            if (cachedScheduler?.timeoutId) {
              clearTimeout(cachedScheduler.timeoutId);
            }
            schedulerStateCache.delete(exitedProcessId);
            // Broadcast the change (scheduler is no longer running)
            broadcastSchedulerStateChange(worktreePath, exitedProcessId, false);
          }
        });

        // Periodically save terminal state
        const saveInterval = setInterval(() => {
          if (serializeAddonRef.current && processIdRef.current) {
            const serializedState = serializeAddonRef.current.serialize();
            terminalStateCache.set(processIdRef.current, serializedState);
          }
        }, 5000); // Save every 5 seconds

        // Dispose anything already registered before storing the new set;
        // plain assignment here is how listeners used to leak
        removeListenersRef.current.forEach((remove) => remove());
        removeListenersRef.current = [
          () => disposable.dispose(),
          removeOutputListener,
          removeExitListener,
          () => clearInterval(saveInterval)
        ];
      } catch (error) {
        terminal.writeln(`\r\nError starting shell: ${error}\r\n`);
      }
    };

    startShell();

    return () => {
      // Save state before cleaning up
      if (serializeAddonRef.current && processIdRef.current) {
        const serializedState = serializeAddonRef.current.serialize();
        terminalStateCache.set(processIdRef.current, serializedState);
      }

      // Clean up listeners when worktree changes
      removeListenersRef.current.forEach((remove) => remove());
      removeListenersRef.current = [];
    };
  }, [terminal, worktreePath, terminalId, shellRestarts]);

  // Detect available IDEs
  useEffect(() => {
    window.electronAPI.ide.detect().then(setDetectedIDEs);
  }, []);

  // Update terminal options when settings or theme changes
  useEffect(() => {
    if (!terminal) return;

    const getTerminalTheme = (currentTheme: 'light' | 'dark') => {
      if (currentTheme === 'light') {
        return {
          background: '#ffffff',
          foreground: '#000000',
          cursor: '#000000',
          cursorAccent: '#ffffff',
          selectionBackground: '#b5b5b5'
        };
      } else {
        return {
          background: '#000000',
          foreground: '#ffffff',
          cursor: '#ffffff',
          cursorAccent: '#000000',
          selectionBackground: '#4a4a4a'
        };
      }
    };

    // Update theme
    terminal.options.theme = getTerminalTheme(theme);

    // Update font settings if available
    if (terminalSettings) {
      terminal.options.fontFamily = terminalSettings.fontFamily;
      terminal.options.fontSize = terminalSettings.fontSize;
      terminal.options.cursorBlink = terminalSettings.cursorBlink;
      terminal.options.scrollback = terminalSettings.scrollback;
      terminal.options.tabStopWidth = terminalSettings.tabStopWidth;
    }
  }, [terminal, theme, terminalSettings]);

  // Handle visibility changes - focus terminal when it becomes visible
  useEffect(() => {
    if (!terminal || !isVisible) return;

    console.log(`[ClaudeTerminal] Terminal visibility changed for ${worktreePath}: ${isVisible}`);

    // Immediate resize attempt
    if (fitAddonRef.current && terminalRef.current) {
      try {
        if (terminalRef.current.offsetWidth > 0 && terminalRef.current.offsetHeight > 0) {
          fitAddonRef.current.fit();
          // Also resize the PTY to match the new terminal dimensions
          if (processIdRef.current) {
            backend.shell.resize(processIdRef.current, terminal.cols, terminal.rows);
          }
        }
      } catch (err) {
        console.error('Error fitting terminal on visibility change (immediate):', err);
      }
    }

    // Also do it after a small delay to ensure DOM is fully ready
    const focusTimeout = setTimeout(() => {
      terminal.focus();

      // Retry resize to ensure proper rendering
      if (fitAddonRef.current && terminalRef.current) {
        try {
          if (terminalRef.current.offsetWidth > 0 && terminalRef.current.offsetHeight > 0) {
            fitAddonRef.current.fit();
            // Also resize the PTY to match the new terminal dimensions
            if (processIdRef.current) {
              backend.shell.resize(processIdRef.current, terminal.cols, terminal.rows);
            }
          }
        } catch (err) {
          console.error('Error fitting terminal on visibility change (delayed):', err);
        }
      }
    }, 100);

    return () => clearTimeout(focusTimeout);
  }, [terminal, isVisible]);

  const handleOpenInIDE = async (ideName: string) => {
    try {
      const result = await window.electronAPI.ide.open(ideName, worktreePath);
      if (!result.success) {
        toast({
          title: 'Error',
          description: result.error || 'Failed to open IDE',
          variant: 'destructive'
        });
      }
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to open IDE',
        variant: 'destructive'
      });
    }
  };

  /**
   * Handle drag enter event
   */
  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  /**
   * Handle drag over event
   */
  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'copy';
    setIsDragOver(true);
  }, []);

  /**
   * Handle drag leave event
   */
  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();

    // Check if we're actually leaving the terminal container
    const rect = terminalRef.current?.getBoundingClientRect();
    if (
      rect &&
      (e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom)
    ) {
      setIsDragOver(false);
    }
  }, []);

  /**
   * Handle drop event
   */
  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);

    if (!processIdRef.current) {
      return;
    }

    // Get the dropped files
    const files = e.dataTransfer.files;
    if (files.length === 0) {
      return;
    }

    // Build the escaped paths
    const paths: string[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];

      // In Electron 32+, we need to use webUtils.getPathForFile() to get the path
      try {
        const path = window.electronAPI.utils.getPathForFile(file);
        if (path) {
          const escapedPath = escapeShellPath(path);
          paths.push(escapedPath);
        }
      } catch (error) {
        console.error(`Error getting path for file:`, error);
      }
    }

    if (paths.length > 0) {
      // Insert the paths at current cursor position
      const pathString = paths.join(' ');
      backend.shell.write(processIdRef.current, pathString);
    }
  }, []);

  return (
    <div
      className={`claude-terminal-root flex-1 flex flex-col h-full overflow-hidden ${
        isFocused ? 'ring-1 ring-inset ring-foreground/25' : ''
      }`}
      onFocusCapture={() => setIsFocused(true)}
      onBlurCapture={(e) => {
        // Focus moving between elements inside this pane is not a blur
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setIsFocused(false);
        }
      }}
      data-focused={isFocused || undefined}
    >
      {/* Header: one compact row; the full worktree path lives in the tooltip */}
      <div className="terminal-header h-9 pl-3 pr-1.5 border-b border-border/60 flex items-center justify-between flex-shrink-0 gap-2">
        <span
          className="min-w-0 truncate font-mono text-xs text-muted-foreground"
          title={worktreePath}
        >
          {worktreePath.split('/').pop() || worktreePath}
        </span>
        <div className="flex items-center gap-0.5 text-muted-foreground">
          <Button
            size="icon"
            variant="ghost"
            onClick={handleNotificationToggle}
            title={notificationsEnabled ? 'Disable Notifications' : 'Enable Notifications'}
            className={`h-6 w-6 ${notificationsEnabled ? 'text-green-500' : ''}`}
          >
            {notificationsEnabled ? (
              <Bell className="h-3.5 w-3.5" />
            ) : (
              <BellOff className="h-3.5 w-3.5" />
            )}
          </Button>
          <Button
            size="icon"
            variant="ghost"
            onClick={() => setSchedulerDialogOpen(true)}
            title="Schedule Command"
            className={`h-6 w-6 ${getSchedulerState()?.isRunning ? 'text-blue-500' : ''}`}
          >
            <Clock
              className={`h-3.5 w-3.5 ${getSchedulerState()?.isRunning ? 'animate-pulse' : ''}`}
            />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            onClick={() => setSearchVisible(!searchVisible)}
            title="Search Terminal (Ctrl+F)"
            className="h-6 w-6"
          >
            <Search className="h-3.5 w-3.5" />
          </Button>
          {onSplitVertical && (
            <Button
              size="icon"
              variant="ghost"
              onClick={onSplitVertical}
              title="Split Terminal Vertically"
              className="h-6 w-6"
            >
              <Columns2 className="h-3.5 w-3.5" />
            </Button>
          )}
          {onSplitHorizontal && (
            <Button
              size="icon"
              variant="ghost"
              onClick={onSplitHorizontal}
              title="Split Terminal Horizontally"
              className="h-6 w-6"
            >
              <Rows2 className="h-3.5 w-3.5" />
            </Button>
          )}
          {detectedIDEs.length > 0 &&
            (detectedIDEs.length === 1 ? (
              <Button
                size="icon"
                variant="ghost"
                onClick={() => handleOpenInIDE(detectedIDEs[0].name)}
                title={`Open in ${detectedIDEs[0].name}`}
                className="h-6 w-6"
              >
                <Code2 className="h-3.5 w-3.5" />
              </Button>
            ) : (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="icon" variant="ghost" className="h-6 w-6">
                    <Code2 className="h-3.5 w-3.5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  {detectedIDEs.map((ide) => (
                    <DropdownMenuItem key={ide.name} onClick={() => handleOpenInIDE(ide.name)}>
                      Open in {ide.name}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            ))}
          {onClose && (
            <Button
              size="icon"
              variant="ghost"
              onClick={canClose ? onClose : undefined}
              title={canClose ? 'Close Terminal' : 'Cannot close last terminal'}
              disabled={!canClose}
              className={`h-6 w-6 ${!canClose ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>

      {/* Search Bar */}
      {searchVisible && (
        <div className="search-bar border-b p-2 flex items-center gap-2 bg-background">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => handleSearchInputChange(e.target.value)}
            placeholder="Search terminal..."
            className="flex-1 px-2 py-1 text-sm border rounded bg-input text-foreground border-border"
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleSearch(searchQuery, e.shiftKey ? 'previous' : 'next');
              } else if (e.key === 'Escape') {
                setSearchVisible(false);
                setSearchQuery('');
                terminal?.focus();
              }
            }}
          />
          <Button
            size="sm"
            variant="outline"
            onClick={() => handleSearch(searchQuery, 'previous')}
            disabled={!searchQuery}
            title="Previous match (Shift+Enter)"
          >
            ↑
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => handleSearch(searchQuery, 'next')}
            disabled={!searchQuery}
            title="Next match (Enter)"
          >
            ↓
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setSearchVisible(false);
              setSearchQuery('');
              terminal?.focus();
            }}
            title="Close search (Escape)"
          >
            <X className="h-3 w-3" />
          </Button>
        </div>
      )}

      {/* Terminal container. The padding matches the web terminal and the
          background matches the xterm canvas so the gutter blends in */}
      <div
        ref={terminalRef}
        className="terminal-xterm-container flex-1 h-full"
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        style={{
          minHeight: '100px',
          position: 'relative',
          padding: '8px 4px 4px 10px',
          boxSizing: 'border-box',
          overflow: 'hidden',
          backgroundColor: theme === 'light' ? '#ffffff' : '#000000',
          ...(isDragOver
            ? {
                outline: '2px dashed #007acc',
                outlineOffset: '-2px',
                backgroundColor: 'rgba(0, 122, 204, 0.05)'
              }
            : {})
        }}
      />

      {/* Scheduler Dialog */}
      <SchedulerDialog
        open={schedulerDialogOpen}
        onClose={() => setSchedulerDialogOpen(false)}
        onStart={startScheduler}
        onStop={handleSchedulerStop}
        isRunning={getSchedulerState()?.isRunning || false}
        currentConfig={getSchedulerState()?.config || null}
      />
    </div>
  );
}
