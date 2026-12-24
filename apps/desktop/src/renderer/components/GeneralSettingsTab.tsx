import { BarChart3 } from 'lucide-react';
import { TELEMETRY_DOCS, useTelemetry } from '../hooks/useTelemetry';

export function GeneralSettingsTab() {
  const { available, consent } = useTelemetry();
  const sharing = available && consent === 'granted';

  return (
    <div className="space-y-4">
      <h3 className="text-sm font-semibold">General Settings</h3>
      <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border p-4">
        <BarChart3
          className={`h-5 w-5 flex-none ${sharing ? 'text-primary' : 'text-muted-foreground'}`}
        />
        <span className="flex-1">
          <span className="block text-sm font-medium">Share anonymous usage</span>
          <span className="block text-xs text-muted-foreground">
            {available
              ? 'Time in VibeTree, terminals open, app version and system. Never your code or prompts'
              : 'Turned off by this build or by an environment variable'}
          </span>
          {sharing && (
            <span className="block text-xs text-muted-foreground">
              Turning this off tells us once that you did, then nothing more is sent
            </span>
          )}
        </span>
        <input
          type="checkbox"
          checked={sharing}
          disabled={!available}
          onChange={(event) => void window.electronAPI.telemetry.setConsent(event.target.checked)}
          className="h-5 w-5 cursor-pointer accent-primary"
        />
      </label>
      <button
        type="button"
        onClick={() => void window.electronAPI.shell.openExternal(TELEMETRY_DOCS)}
        className="text-xs text-muted-foreground underline underline-offset-2"
      >
        See exactly what is sent
      </button>
    </div>
  );
}
