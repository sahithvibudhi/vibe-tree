import React from 'react';
import type { RecentProject } from '@vibetree/core';
import { FolderOpen, X } from 'lucide-react';
import { Spinner } from '../controls/Spinner';
import { iconButton, primaryButton } from '../controls/styles';
import { formatAge, shortenHome } from '../tasks/describe';
import { useAction } from '../controls/useAction';
import { StepHeading } from './StepHeading';
import { row } from './styles';

interface ProjectStepProps {
  recentProjects: RecentProject[];
  pickFolder: () => Promise<string | undefined>;
  /** Rejects with the reason when the folder cannot be opened */
  openProject: (path: string) => Promise<unknown>;
  forgetProject: (path: string) => void;
}

export const ProjectStep: React.FC<ProjectStepProps> = ({
  recentProjects,
  pickFolder,
  openProject,
  forgetProject
}) => {
  const { busy, error, run } = useAction();

  const chooseFolder = () =>
    run(async () => {
      const path = await pickFolder();
      if (path) await openProject(path);
    });

  return (
    <>
      <StepHeading title="Open a project">
        Choose a git repository. Each task you start gets its own branch and folder, so your own
        checkout stays as it is.
      </StepHeading>
      <button
        type="button"
        autoFocus
        disabled={busy}
        onClick={() => void chooseFolder()}
        className={`${primaryButton} self-start`}
      >
        {busy ? <Spinner /> : <FolderOpen className="h-4 w-4" />}
        Open Project Folder
      </button>
      {error && (
        <p role="alert" className="pt-3 text-sm text-destructive">
          {error}
        </p>
      )}
      {recentProjects.length > 0 && (
        <section aria-labelledby="recent-projects" className="flex min-h-0 flex-col pt-7">
          <h3 id="recent-projects" className="pb-1 text-xs font-medium text-muted-foreground">
            Recent projects
          </h3>
          <ul className="-mx-2.5 min-h-0 overflow-y-auto">
            {recentProjects.map(({ path, name, lastOpened }) => (
              <li key={path} className="group relative">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void run(() => openProject(path))}
                  className={row}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{name}</span>
                    <span className="block truncate font-mono text-[11px] text-muted-foreground">
                      {shortenHome(path)}
                    </span>
                  </span>
                  <span className="flex-none text-xs text-muted-foreground group-focus-within:invisible group-hover:invisible">
                    {formatAge(lastOpened, Date.now())}
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={`Remove ${name} from recent projects`}
                  title="Remove from recent projects"
                  onClick={() => forgetProject(path)}
                  className={`${iconButton} absolute right-1.5 top-1/2 -translate-y-1/2 opacity-0 focus-visible:opacity-100 group-focus-within:opacity-100 group-hover:opacity-100`}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
};
