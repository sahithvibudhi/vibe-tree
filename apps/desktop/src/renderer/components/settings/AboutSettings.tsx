import { useEffect, useState } from 'react';
import { plainButton, SettingGroup, SettingRow } from '@vibetree/ui';

const REPOSITORY = 'https://github.com/sahithvibudhi/vibe-tree';

const LINKS = [
  { label: 'Release notes', detail: 'What changed in each version', path: '/releases' },
  { label: 'Report a problem', detail: 'Opens a new issue on GitHub', path: '/issues/new' }
];

export function AboutSettings() {
  const [version, setVersion] = useState('');

  useEffect(() => {
    void window.electronAPI.app.getInfo().then((info) => setVersion(info.version));
  }, []);

  return (
    <SettingGroup title="VibeTree">
      <SettingRow label="Version">
        <span className="select-text text-sm text-muted-foreground">{version}</span>
      </SettingRow>
      {LINKS.map(({ label, detail, path }) => (
        <SettingRow key={path} label={label} detail={detail}>
          <button
            type="button"
            aria-label={label}
            onClick={() => void window.electronAPI.shell.openExternal(REPOSITORY + path)}
            className={plainButton}
          >
            Open
          </button>
        </SettingRow>
      ))}
    </SettingGroup>
  );
}
