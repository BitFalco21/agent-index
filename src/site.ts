export const SITE = {
  name: 'Agent Index',
  tagline: 'Open-source tools for AI agents',
  maker: { name: '@0xfalcoo', url: 'https://x.com/0xfalcoo' },
  /** Copies of this project can set PUBLIC_REPO_URL to link to their own repository. */
  repoUrl: ((import.meta.env.PUBLIC_REPO_URL as string | undefined) || 'https://github.com/BitFalco21/agent-index').replace(
    /\/$/,
    '',
  ),
};
