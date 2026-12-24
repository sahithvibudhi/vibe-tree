export interface DirectoryEntry {
  name: string;
  path: string;
  isGitRepo: boolean;
}

export interface DirectoryListing {
  path: string;
  parent: string | null;
  isGitRepo: boolean;
  entries: DirectoryEntry[];
  truncated: boolean;
}

export interface DiscoveredRepo {
  name: string;
  path: string;
}
