import type { SettingsSection, ThemePreference } from '@vibetree/core';
import { SettingsScreen, type SettingsPane } from '@vibetree/ui';
import { AboutSettings } from './AboutSettings';
import { ConnectionSettings } from './ConnectionSettings';
import { GeneralSettings } from './GeneralSettings';
import { NotificationSettings } from './NotificationSettings';
import { TerminalSettings } from './TerminalSettings';

interface SettingsPageProps {
  section: SettingsSection;
  onSelect: (section: SettingsSection) => void;
  onClose: () => void;
  theme: ThemePreference;
  onThemeChange: (theme: ThemePreference) => void;
}

export function SettingsPage({ section, theme, onThemeChange, ...screen }: SettingsPageProps) {
  const panes: SettingsPane<SettingsSection>[] = [
    {
      id: 'general',
      title: 'General',
      description: 'Applies to every project.',
      content: <GeneralSettings theme={theme} onThemeChange={onThemeChange} />
    },
    {
      id: 'connections',
      title: 'Connections',
      description: 'What VibeTree can work with on this computer.',
      content: <ConnectionSettings />
    },
    {
      id: 'terminal',
      title: 'Terminal',
      description: 'Applies to every terminal, including open ones.',
      content: <TerminalSettings />
    },
    {
      id: 'notifications',
      title: 'Notifications',
      description: 'How VibeTree tells you that an agent needs you.',
      content: <NotificationSettings />
    },
    {
      id: 'about',
      title: 'About',
      description: 'Run your agents side by side.',
      content: <AboutSettings />
    }
  ];

  return <SettingsScreen {...screen} panes={panes} selected={section} />;
}
