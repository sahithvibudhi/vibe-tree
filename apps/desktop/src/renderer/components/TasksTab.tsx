import { taskTerminalId, type Task } from '@vibetree/core';
import { TasksScreen } from '@vibetree/ui';
import { useMemo } from 'react';
import { useAppSettings } from '../hooks/useAppSettings';
import { useProjects } from '../contexts/ProjectContext';
import { useTasks } from '../contexts/TasksContext';
import { revealTerminal } from './TerminalGrid';

/** The Tasks screen, with its terminals opening in the task's project tab */
export function TasksTab() {
  const { data, actions } = useTasks();
  const [settings] = useAppSettings();
  const { addProject, getActiveProject, setSelectedWorktree } = useProjects();

  const screenActions = useMemo(
    () => ({
      ...actions,
      openTerminal: (task: Task) => {
        if (!task.worktreePath) return;
        if (task.sessionId) revealTerminal(task.worktreePath, taskTerminalId(task));
        setSelectedWorktree(addProject(task.projectPath), task.worktreePath);
      }
    }),
    [actions, addProject, setSelectedWorktree]
  );

  return (
    <TasksScreen
      data={data}
      actions={screenActions}
      defaultProjectPath={getActiveProject()?.path}
      defaultAgent={settings?.defaultAgent ?? undefined}
    />
  );
}
