import { useEffect, useState } from 'react';
import type { TerminalSettings as Settings, TerminalSettingsUpdate } from '@vibetree/core';
import {
  field,
  NumberField,
  plainButton,
  Select,
  SettingGroup,
  SettingRow,
  Switch
} from '@vibetree/ui';
import { useLive } from '../../hooks/useLive';

const CUSTOM = 'custom';

const source = {
  load: (): Promise<Settings | null> => window.electronAPI.terminalSettings.get(),
  subscribe: (callback: (settings: Settings) => void) =>
    window.electronAPI.terminalSettings.onChange(callback)
};

const fontName = (fontFamily: string) => fontFamily.split(',')[0].replace(/"/g, '');

export function TerminalSettings() {
  const settings = useLive(source, null);
  const [fonts, setFonts] = useState<string[]>([]);
  const [customFont, setCustomFont] = useState<string | null>(null);

  useEffect(() => {
    void window.electronAPI.terminalSettings.getFonts().then(setFonts);
  }, []);

  if (!settings || fonts.length === 0) return null;

  const update = (changes: TerminalSettingsUpdate) =>
    void window.electronAPI.terminalSettings.update(changes);
  const usesCustomFont = customFont !== null || !fonts.includes(settings.fontFamily);

  const saveCustomFont = () => {
    const fontFamily = customFont?.trim();
    if (fontFamily && fontFamily !== settings.fontFamily) update({ fontFamily });
  };

  return (
    <>
      <SettingGroup title="Text">
        <SettingRow label="Font">
          <Select
            aria-label="Font"
            value={usesCustomFont ? CUSTOM : settings.fontFamily}
            onChange={({ target: { value } }) => {
              setCustomFont(value === CUSTOM ? settings.fontFamily : null);
              if (value !== CUSTOM) update({ fontFamily: value });
            }}
          >
            {fonts.map((font) => (
              <option key={font} value={font}>
                {fontName(font)}
              </option>
            ))}
            <option value={CUSTOM}>Custom</option>
          </Select>
        </SettingRow>
        {usesCustomFont && (
          <SettingRow label="Custom font" detail="Installed font names, separated by commas">
            <input
              aria-label="Custom font"
              value={customFont ?? settings.fontFamily}
              onChange={(event) => setCustomFont(event.target.value)}
              onBlur={saveCustomFont}
              onKeyDown={(event) => {
                if (event.key === 'Enter') saveCustomFont();
              }}
              className={`${field} h-7 w-64 px-2.5`}
            />
          </SettingRow>
        )}
        <SettingRow label="Font size" detail="In pixels, from 8 to 48">
          <NumberField
            aria-label="Font size"
            min={8}
            max={48}
            value={settings.fontSize}
            onChange={(fontSize) => update({ fontSize })}
          />
        </SettingRow>
        <SettingRow label="Tab width" detail="In spaces, from 1 to 8">
          <NumberField
            aria-label="Tab width"
            min={1}
            max={8}
            value={settings.tabStopWidth}
            onChange={(tabStopWidth) => update({ tabStopWidth })}
          />
        </SettingRow>
      </SettingGroup>
      <SettingGroup title="Behavior">
        <SettingRow label="Blinking cursor">
          <Switch
            aria-label="Blinking cursor"
            on={settings.cursorBlink}
            onChange={(cursorBlink) => update({ cursorBlink })}
          />
        </SettingRow>
        <SettingRow label="Scrollback" detail="Lines kept, from 100 to 50,000">
          <NumberField
            aria-label="Scrollback"
            min={100}
            max={50000}
            value={settings.scrollback}
            onChange={(scrollback) => update({ scrollback })}
          />
        </SettingRow>
        <SettingRow
          label="Set the locale"
          detail="Gives new terminals your system's locale when none is set"
        >
          <Switch
            aria-label="Set the locale"
            on={settings.setLocaleVariables}
            onChange={(setLocaleVariables) => update({ setLocaleVariables })}
          />
        </SettingRow>
      </SettingGroup>
      <button
        type="button"
        onClick={() => {
          setCustomFont(null);
          void window.electronAPI.terminalSettings.reset();
        }}
        className={`${plainButton} mt-6`}
      >
        Reset to defaults
      </button>
    </>
  );
}
