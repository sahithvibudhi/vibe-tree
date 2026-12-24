import { useCallback } from 'react';
import type { Worktree } from '@vibetree/core';
import { WorktreePanel } from './WorktreePanel';
import { RightPaneView } from './RightPaneView';
import { useProjects } from '../contexts/ProjectContext';

interface ProjectWorkspaceProps {
  projectId: string;
  theme?: 'light' | 'dark';
  sidebarCollapsed?: boolean;
}

export function ProjectWorkspace({ projectId, theme, sidebarCollapsed }: ProjectWorkspaceProps) {
  const { getProject, setSelectedWorktree, updateProjectWorktrees } = useProjects();
  const project = getProject(projectId);

  // Stable, because the panel reloads its worktrees when this changes
  const handleWorktreesChange = useCallback(
    (worktrees: Worktree[]) => updateProjectWorktrees(projectId, worktrees),
    [projectId, updateProjectWorktrees]
  );

  if (!project) {
    return (
      <div className="flex-1 flex items-center justify-center text-muted-foreground">
        Project not found
      </div>
    );
  }

  return (
    <div className="flex h-full overflow-hidden">
      {/* Hidden, not unmounted, so the panel keeps its state while collapsed */}
      <div className={sidebarCollapsed ? 'hidden' : 'contents'}>
        <WorktreePanel
          projectPath={project.path}
          selectedWorktree={project.selectedWorktree}
          onSelectWorktree={(worktree) => setSelectedWorktree(projectId, worktree)}
          onWorktreesChange={handleWorktreesChange}
          initialWorktrees={project.worktrees}
        />
      </div>
      {project.selectedWorktree ? (
        <RightPaneView
          worktreePath={project.selectedWorktree}
          projectId={projectId}
          theme={theme}
        />
      ) : (
        <div className="flex-1 flex items-center justify-center text-muted-foreground">
          <div className="text-center max-w-sm px-6">
            <p className="text-lg font-semibold text-foreground mb-2">
              Pick a worktree to open its terminal
            </p>
            <p className="text-sm">
              Each worktree is an isolated checkout with its own branch and terminal session. Use
              the + button in the panel to create one per task or AI agent.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
