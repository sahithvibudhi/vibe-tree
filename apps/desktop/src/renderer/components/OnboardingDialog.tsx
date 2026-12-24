import { Onboarding } from '@vibetree/ui';
import { useProjects } from '../contexts/ProjectContext';
import { useTasks } from '../contexts/TasksContext';
import { Dialog, DialogContent, DialogTitle } from './ui/dialog';

interface OnboardingDialogProps {
  open: boolean;
  onComplete: () => void;
}

export function OnboardingDialog({ open, onComplete }: OnboardingDialogProps) {
  const { data, actions } = useTasks();
  const { addProject, showTasks } = useProjects();

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onComplete()}>
      <DialogContent
        className="max-w-[780px] overflow-hidden p-0 outline-none"
        aria-describedby={undefined}
        onInteractOutside={(event) => event.preventDefault()}
        data-testid="onboarding-dialog"
      >
        <DialogTitle className="sr-only">Set up VibeTree</DialogTitle>
        <Onboarding
          data={data}
          actions={actions}
          pickFolder={() => window.electronAPI.dialog.selectDirectory()}
          onProject={(path) => {
            addProject(path);
            showTasks();
          }}
          onDone={onComplete}
        />
      </DialogContent>
    </Dialog>
  );
}
