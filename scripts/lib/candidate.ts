/** Raw facts about a repository, exactly as GitHub reports them. */
export interface Candidate {
  /** GitHub's permanent number for the repository. Unlike the name, it never changes hands. */
  id: number | null;
  repo: string;
  ownerId: number | null;
  ownerSince: string | null;
  description: string;
  homepage: string;
  stars: number;
  forks: number;
  archived: boolean;
  createdAt: string;
  pushedAt: string;
  language: string | null;
  license: string | null;
  release: { tag: string; at: string | null } | null;
  topics: string[];
  readme: string;
}
