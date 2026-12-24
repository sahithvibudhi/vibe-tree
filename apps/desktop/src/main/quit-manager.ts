import { app, dialog, BrowserWindow } from 'electron';

export interface QuitManagerOptions {
  enableDialog?: boolean;
  onQuitConfirmed?: () => void | Promise<void>;
  onQuitCancelled?: () => void;
}

// Terminals are killed first and take well under a second. This only bounds
// what comes after, so a request that never ends cannot keep the app open
const CLEANUP_TIMEOUT_MS = 5000;

export class QuitManager {
  private isQuitting = false;
  private readyToQuit = false;
  public options: QuitManagerOptions;

  constructor(options: QuitManagerOptions = {}) {
    this.options = {
      enableDialog: true,
      ...options
    };
  }

  /**
   * Initialize quit handlers for the application
   */
  initialize(mainWindow: BrowserWindow | null) {
    // Handle window close event
    if (mainWindow) {
      mainWindow.on('close', (event) => this.holdQuit(event, mainWindow));
    }

    // Handle before-quit event
    app.on('before-quit', (event) => this.holdQuit(event, mainWindow));

    // Handle window-all-closed event
    app.on('window-all-closed', () => {
      if (process.platform !== 'darwin') {
        if (!this.isQuitting && this.options.enableDialog) {
          this.showQuitConfirmation(mainWindow);
        } else if (!this.options.enableDialog) {
          app.quit();
        }
      }
    });
  }

  /**
   * Keeps the app open until onQuitConfirmed settles or times out. Electron must not tear
   * down while a terminal is alive: node-pty aborts the process when a shell
   * exits after the runtime has started closing.
   */
  private holdQuit(event: { preventDefault: () => void }, mainWindow: BrowserWindow | null) {
    if (this.readyToQuit) return;
    event.preventDefault();
    if (!this.isQuitting) {
      this.showQuitConfirmation(mainWindow);
    }
  }

  /**
   * Show quit confirmation dialog
   */
  showQuitConfirmation(mainWindow: BrowserWindow | null): boolean {
    // If dialog is disabled, quit immediately
    if (!this.options.enableDialog) {
      this.confirmQuit();
      return true;
    }

    const dialogOptions = {
      type: 'question' as const,
      buttons: ['Cancel', 'OK'],
      defaultId: 0,
      cancelId: 0,
      title: 'Quit VibeTree?',
      message: 'Quit VibeTree?',
      detail: 'All sessions will be closed.'
    };

    const choice = mainWindow
      ? dialog.showMessageBoxSync(mainWindow, dialogOptions)
      : dialog.showMessageBoxSync(dialogOptions);

    if (choice === 1) {
      this.confirmQuit();
      return true;
    } else {
      this.cancelQuit();
      return false;
    }
  }

  /**
   * Confirm quit and exit the application
   */
  async confirmQuit() {
    if (this.isQuitting) return;
    this.isQuitting = true;
    let timer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        this.options.onQuitConfirmed?.(),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('timed out')), CLEANUP_TIMEOUT_MS);
        })
      ]);
    } catch (error) {
      console.error('Cleanup before quitting failed:', error);
    } finally {
      clearTimeout(timer);
    }
    this.readyToQuit = true;
    app.quit();
  }

  /**
   * Cancel quit operation
   */
  cancelQuit() {
    this.isQuitting = false;
    if (this.options.onQuitCancelled) {
      this.options.onQuitCancelled();
    }
  }

  /**
   * Force quit without confirmation
   */
  forceQuit() {
    this.isQuitting = true;
    app.exit(0);
  }

  /**
   * Get whether the app is in the process of quitting
   */
  getIsQuitting(): boolean {
    return this.isQuitting;
  }

  /**
   * Set whether dialog is enabled (useful for testing)
   */
  setDialogEnabled(enabled: boolean) {
    this.options.enableDialog = enabled;
  }
}

// Export a default instance that can be used throughout the app
export const quitManager = new QuitManager({
  enableDialog: process.env.DISABLE_QUIT_DIALOG !== 'true'
});
