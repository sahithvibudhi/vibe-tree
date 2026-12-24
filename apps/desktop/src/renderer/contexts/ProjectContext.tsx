import { createContext, useContext, useState, ReactNode, useEffect, useCallback } from 'react';
import type { Project, SettingsSection, Worktree } from '@vibetree/core';
import { baseName } from '@vibetree/ui';
import { toast } from '../components/ui/use-toast';
import { backend } from '../services/backend';

interface ProjectContextType {
  projects: Project[];
  /** False until the projects from the last launch are open again */
  restored: boolean;
  activeProjectId: string | null;
  /** Whether Tasks is in front instead of a project */
  tasksOpen: boolean;
  showTasks: () => void;
  /** The settings section on screen, over whatever was in front, or null */
  settingsSection: SettingsSection | null;
  openSettings: (section?: SettingsSection) => void;
  /** Goes back to what was in front before */
  closeSettings: () => void;
  /** Opens a folder known to be a repository, and returns its project id */
  addProject: (path: string) => string;
  /** Checks a folder and opens it, or throws the reason it cannot be opened */
  openProject: (path: string) => Promise<void>;
  /** Opens a folder, and shows a message if it cannot be opened */
  tryOpenProject: (path: string) => Promise<void>;
  removeProject: (id: string) => void;
  setActiveProject: (id: string) => void;
  updateProjectWorktrees: (id: string, worktrees: Worktree[]) => void;
  setSelectedWorktree: (projectId: string, worktreePath: string | null) => void;
  getProject: (id: string) => Project | undefined;
  getActiveProject: () => Project | undefined;
}

const ProjectContext = createContext<ProjectContextType | null>(null);

export function useProjects() {
  const context = useContext(ProjectContext);
  if (!context) {
    throw new Error('useProjects must be used within ProjectProvider');
  }
  return context;
}

interface ProjectProviderProps {
  children: ReactNode;
}

const createProject = (path: string): Project => ({
  id: encodeURIComponent(path),
  path,
  name: baseName(path),
  worktrees: [],
  selectedWorktree: null
});

function mergeProjects(open: Project[], added: Project[]): Project[] {
  return [...open, ...added.filter(({ path }) => !open.some((project) => project.path === path))];
}

export function ProjectProvider({ children }: ProjectProviderProps) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [tasksInFront, setTasksInFront] = useState(true);
  const [settingsSection, setSettingsSection] = useState<SettingsSection | null>(null);
  const [restored, setRestored] = useState(false);

  const setActiveProject = useCallback((id: string) => {
    setActiveProjectId(id);
    setTasksInFront(false);
    setSettingsSection(null);
  }, []);

  const showTasks = useCallback(() => {
    setTasksInFront(true);
    setSettingsSection(null);
  }, []);

  const openSettings = useCallback(
    (section: SettingsSection = 'general') => setSettingsSection(section),
    []
  );
  const closeSettings = useCallback(() => setSettingsSection(null), []);

  const addProject = useCallback(
    (path: string): string => {
      const project = createProject(path);
      setProjects((prev) => mergeProjects(prev, [project]));
      setActiveProject(project.id);
      window.electronAPI.recentProjects.add(path);
      return project.id;
    },
    [setActiveProject]
  );

  const openProject = useCallback(
    async (path: string) => {
      const [result] = await backend.projects.validate([path]);
      if (!result.valid) throw new Error(`Could not open ${baseName(path)}: ${result.error}`);
      addProject(path);
    },
    [addProject]
  );

  const tryOpenProject = useCallback(
    (path: string) =>
      openProject(path).catch((error) => {
        toast({
          title: error instanceof Error ? error.message : String(error),
          variant: 'destructive'
        });
      }),
    [openProject]
  );

  useEffect(() => {
    const restore = async () => {
      const { openProjects, frontProject } = await window.electronAPI.appSettings.get();
      if (openProjects.length === 0) return;
      const found = (await backend.projects.validate(openProjects))
        .filter(({ valid }) => valid)
        .map(({ path }) => createProject(path));
      const front = found.find(({ path }) => path === frontProject);

      // A project opened in the meantime stays in front
      setProjects((prev) => mergeProjects(found, prev));
      setActiveProjectId((current) => current ?? (front ?? found[0])?.id ?? null);
      if (front) setTasksInFront(false);
    };
    restore()
      .catch((error) => console.error('Could not reopen projects:', error))
      .finally(() => setRestored(true));
  }, []);

  const openPaths = JSON.stringify(projects.map(({ path }) => path));
  const frontProject =
    (!tasksInFront && projects.find(({ id }) => id === activeProjectId)?.path) || null;

  useEffect(() => {
    if (!restored) return;
    window.electronAPI.appSettings
      .update({ openProjects: JSON.parse(openPaths), frontProject })
      .catch((error) => console.error('Could not remember open projects:', error));
  }, [restored, openPaths, frontProject]);

  useEffect(() => {
    const { onOpenProject, onOpenRecentProject } = window.electronAPI.recentProjects;
    const unsubscribes = [onOpenProject(tryOpenProject), onOpenRecentProject(tryOpenProject)];
    return () => unsubscribes.forEach((unsubscribe) => unsubscribe());
  }, [tryOpenProject]);

  // Handle notification click - switch to correct project and worktree
  useEffect(() => {
    const unsubscribe = window.electronAPI.claudeNotification.onClicked(
      (_processId: string, worktreePath: string) => {
        // Find the project containing this worktree
        const project = projects.find(
          (p) => p.worktrees.some((w) => w.path === worktreePath) || p.path === worktreePath
        );

        if (project) {
          // Switch to the project
          setActiveProject(project.id);
          // Switch to the worktree
          setProjects((prev) =>
            prev.map((p) => (p.id === project.id ? { ...p, selectedWorktree: worktreePath } : p))
          );
        }
      }
    );

    return unsubscribe;
  }, [projects, setActiveProject]);

  const removeProject = (id: string) => {
    // Find the project being removed
    const project = projects.find((p) => p.id === id);

    if (project) {
      // Terminate all PTY sessions for each worktree in this project
      const worktreePaths = project.worktrees.map((w) => w.path);

      // Also include the main project path in case terminals were started there
      const pathsToTerminate = [project.path, ...worktreePaths];

      console.log(
        `Terminating PTY sessions for ${pathsToTerminate.length} paths:`,
        pathsToTerminate
      );

      // Terminate sessions for each path
      Promise.all(pathsToTerminate.map((path) => backend.shell.terminateForWorktree(path)))
        .then((results) => {
          const totalTerminated = results.reduce((sum, r) => sum + r.count, 0);
          console.log(
            `Terminated ${totalTerminated} PTY session(s) total for project: ${project.name}`
          );
        })
        .catch((error) => {
          console.error('Error terminating PTY sessions:', error);
        });
    }

    setProjects((prev) => prev.filter((p) => p.id !== id));
    if (activeProjectId === id) {
      const remaining = projects.filter((p) => p.id !== id);
      setActiveProjectId(remaining.length > 0 ? remaining[0].id : null);
    }
  };

  const updateProjectWorktrees = useCallback((id: string, worktrees: Worktree[]) => {
    setProjects((prev) => prev.map((p) => (p.id === id ? { ...p, worktrees } : p)));
  }, []);

  const setSelectedWorktree = useCallback((projectId: string, worktreePath: string | null) => {
    setProjects((prev) =>
      prev.map((p) => (p.id === projectId ? { ...p, selectedWorktree: worktreePath } : p))
    );
  }, []);

  const getProject = (id: string): Project | undefined => {
    return projects.find((p) => p.id === id);
  };

  const getActiveProject = (): Project | undefined => {
    return activeProjectId ? projects.find((p) => p.id === activeProjectId) : undefined;
  };

  const value: ProjectContextType = {
    projects,
    restored,
    activeProjectId,
    tasksOpen: tasksInFront || projects.length === 0,
    showTasks,
    settingsSection,
    openSettings,
    closeSettings,
    addProject,
    openProject,
    tryOpenProject,
    removeProject,
    setActiveProject,
    updateProjectWorktrees,
    setSelectedWorktree,
    getProject,
    getActiveProject
  };

  return <ProjectContext.Provider value={value}>{children}</ProjectContext.Provider>;
}
