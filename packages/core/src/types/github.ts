export interface GitHubAccount {
  host: string;
  /** Missing when GitHub could not tell whose sign-in it is */
  login?: string;
  /** Unreachable means GitHub did not answer, so the sign-in may still be good */
  state: 'signed-in' | 'rejected' | 'unreachable';
}

/** The sign-in of the GitHub CLI, which agents use to open pull requests */
export interface GitHubStatus {
  cli: 'ready' | 'missing' | 'outdated';
  /** The account in use on each host. Empty when signed out */
  accounts: GitHubAccount[];
}
