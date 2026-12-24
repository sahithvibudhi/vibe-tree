import { app } from 'electron';
import path from 'path';
import fs from 'fs';

/** Settings persisted as a JSON file in the app's userData directory. */
export class SettingsStore<T extends object> {
  private settings: T;
  private storageFile: string | null = null;

  constructor(
    private readonly fileName: string,
    private readonly defaults: T
  ) {
    this.settings = { ...defaults };
  }

  /** Must run after app is ready, because userData can be redirected before then */
  initialize(): void {
    if (this.storageFile) return;
    this.storageFile = path.join(app.getPath('userData'), this.fileName);
    this.load(this.storageFile);
  }

  getSettings(): T {
    return { ...this.settings };
  }

  updateSettings(updates: Partial<T>): T {
    this.settings = { ...this.settings, ...updates };
    this.save();
    return this.getSettings();
  }

  resetToDefaults(): void {
    this.settings = { ...this.defaults };
    this.save();
  }

  private load(storageFile: string): void {
    try {
      if (fs.existsSync(storageFile)) {
        this.settings = { ...this.defaults, ...JSON.parse(fs.readFileSync(storageFile, 'utf8')) };
      }
    } catch (error) {
      console.error(`Failed to load ${this.fileName}:`, error);
    }
  }

  private save(): void {
    if (!this.storageFile) {
      console.error(`Failed to save ${this.fileName}: store is not initialized`);
      return;
    }
    try {
      fs.mkdirSync(path.dirname(this.storageFile), { recursive: true });
      fs.writeFileSync(this.storageFile, JSON.stringify(this.settings, null, 2));
    } catch (error) {
      console.error(`Failed to save ${this.fileName}:`, error);
    }
  }
}
