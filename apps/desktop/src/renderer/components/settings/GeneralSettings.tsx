import type { ThemePreference } from '@vibetree/core';
import { SegmentedControl, SettingGroup, SettingRow, Switch } from '@vibetree/ui';
import { TELEMETRY_DOCS, useTelemetry } from '../../hooks/useTelemetry';

const THEMES: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' }
];

interface GeneralSettingsProps {
  theme: ThemePreference;
  onThemeChange: (theme: ThemePreference) => void;
}

export function GeneralSettings({ theme, onThemeChange }: GeneralSettingsProps) {
  const { available, consent } = useTelemetry();
  const sharing = available && consent === 'granted';

  return (
    <>
      <SettingGroup title="Appearance">
        <SettingRow label="Theme" detail="System follows your computer">
          <SegmentedControl
            aria-label="Theme"
            options={THEMES}
            value={theme}
            onChange={onThemeChange}
          />
        </SettingRow>
      </SettingGroup>
      <SettingGroup title="Privacy">
        <SettingRow
          label="Share anonymous usage"
          detail={
            <>
              {available
                ? 'Time in VibeTree, terminals open, app version and system. Never your code or prompts. '
                : 'Turned off by this build or by an environment variable. '}
              <button
                type="button"
                onClick={() => void window.electronAPI.shell.openExternal(TELEMETRY_DOCS)}
                className="underline underline-offset-2 hover:text-foreground"
              >
                See exactly what is sent
              </button>
              {sharing && (
                <span className="block">
                  Turning this off tells us once that you did, then nothing more is sent
                </span>
              )}
            </>
          }
        >
          <Switch
            aria-label="Share anonymous usage"
            on={sharing}
            disabled={!available}
            onChange={(granted) => void window.electronAPI.telemetry.setConsent(granted)}
          />
        </SettingRow>
      </SettingGroup>
    </>
  );
}
