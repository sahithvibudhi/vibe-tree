import type { DirectoryListing, DiscoveredRepo } from '@vibetree/core';
import { getServerHttpUrl } from './portDiscovery';
import { authenticatedFetch } from './authService';

export async function listServerDirectory(dirPath?: string): Promise<DirectoryListing> {
  const httpUrl = await getServerHttpUrl();
  const query = dirPath ? `?path=${encodeURIComponent(dirPath)}` : '';
  const response = await authenticatedFetch(`${httpUrl}/api/fs/list${query}`);
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || `HTTP ${response.status}`);
  }
  return response.json();
}

export async function discoverServerRepos(): Promise<DiscoveredRepo[]> {
  const httpUrl = await getServerHttpUrl();
  const response = await authenticatedFetch(`${httpUrl}/api/projects/discover`);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const body = await response.json();
  return body.repos ?? [];
}
