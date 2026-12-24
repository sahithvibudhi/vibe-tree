import type { AgentKind, ThemePreference } from '@vibetree/core';
import { SegmentedControl, Select, SettingGroup, SettingRow, Switch } from '@vibetree/ui';
import { useTasks } from '../../contexts/TasksContext';
import { useAppSettings } from '../../hooks/useAppSettings';
import { TELEMETRY_DOCS, useTelemetry } from '../../hooks/useTelemetry';

const THEMES: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' }
];

const LAST_USED = 'last-used';

interface GeneralSettingsProps {
  theme: ThemePreference;
  onThemeChange: (theme: ThemePreference) => void;
}

export function GeneralSettings({ theme, onThemeChange }: GeneralSettingsProps) {
  const { available, consent } = useTelemetry();
  const sharing = available && consent === 'granted';
  const { agents } = useTasks().data;
  const [settings, updateSettings] = useAppSettings();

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
      <SettingGroup title="New tasks">
        <SettingRow label="Default agent" detail="Picked first when you write a new task">
          <Select
            aria-label="Default agent"
            value={settings?.defaultAgent ?? LAST_USED}
            onChange={({ target: { value } }) =>
              updateSettings({ defaultAgent: value === LAST_USED ? null : (value as AgentKind) })
            }
          >
            <option value={LAST_USED}>Last used</option>
            {agents.map(({ kind, name, installed }) => (
              <option key={kind} value={kind} disabled={!installed}>
                {installed ? name : `${name} (not installed)`}
              </option>
            ))}
          </Select>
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
