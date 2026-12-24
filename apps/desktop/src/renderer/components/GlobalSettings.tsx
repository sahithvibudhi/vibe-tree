import { useState, useEffect } from 'react';
import { Dialog, DialogContent } from './ui/dialog';
import { Settings, Bell } from 'lucide-react';
import { GeneralSettingsTab } from './GeneralSettingsTab';
import { NotificationSettingsTab } from './NotificationSettingsTab';

type SettingsTab = 'general' | 'notifications';

export function GlobalSettings() {
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<SettingsTab>('general');

  useEffect(() => {
    // Listen for menu command to open settings
    const unsubscribe = window.electronAPI.menu.onOpenSettings(() => {
      setOpen(true);
    });

    return unsubscribe;
  }, []);

  const tabs = [
    { id: 'general' as const, label: 'General', icon: Settings },
    { id: 'notifications' as const, label: 'Notifications', icon: Bell }
  ];

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-3xl h-[70vh] p-0 gap-0 overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center px-6 py-4 border-b flex-shrink-0">
          <h2 className="text-lg font-semibold">Settings</h2>
        </div>

        <div className="flex flex-1 min-h-0">
          {/* Sidebar */}
          <div className="w-48 border-r bg-muted/30 p-2">
            <nav className="space-y-1">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-colors ${
                      isActive
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {tab.label}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Content */}
          <div className="flex-1 p-6 overflow-y-auto">
            {activeTab === 'general' && <GeneralSettingsTab />}
            {activeTab === 'notifications' && (
              <NotificationSettingsTab isVisible={open && activeTab === 'notifications'} />
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
