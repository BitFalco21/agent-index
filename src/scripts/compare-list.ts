const KEY = 'compare';
export const MAX_COMPARE = 4;

export function readCompare(): string[] {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter((item) => typeof item === 'string').slice(0, MAX_COMPARE) : [];
  } catch {
    return [];
  }
}

export function writeCompare(repos: string[]): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(repos.slice(0, MAX_COMPARE)));
  } catch {
    // Storage can be blocked. Comparing still works within the page.
  }
}

export const compareHref = (repos: readonly string[]) => `/compare?repos=${repos.map((repo) => repo.toLowerCase()).join(',')}`;
