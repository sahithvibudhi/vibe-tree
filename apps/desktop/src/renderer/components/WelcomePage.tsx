import { Welcome } from '@vibetree/ui';
import { useProjects } from '../contexts/ProjectContext';
import { useTasks } from '../contexts/TasksContext';

interface WelcomePageProps {
  firstRun: boolean;
  onDone: () => void;
}

export function WelcomePage({ firstRun, onDone }: WelcomePageProps) {
  const { data, actions, recentProjects, forgetProject } = useTasks();
  const { openProject, getActiveProject, showTasks } = useProjects();

  return (
    <Welcome
      firstRun={firstRun}
      data={data}
      actions={actions}
      projectPath={getActiveProject()?.path}
      recentProjects={recentProjects}
      pickFolder={() => window.electronAPI.dialog.selectDirectory()}
      openProject={openProject}
      forgetProject={forgetProject}
      onDone={() => {
        showTasks();
        onDone();
      }}
    />
  );
}
