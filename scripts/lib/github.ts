/** Minimal GitHub GraphQL client: retries, backoff and bounded concurrency. */
import { execFileSync } from 'node:child_process';

function resolveToken(): string {
  const fromEnv = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN;
  if (fromEnv) return fromEnv;
  try {
    return execFileSync('gh', ['auth', 'token'], { encoding: 'utf8' }).trim();
  } catch {
    throw new Error('Set GITHUB_TOKEN, or sign in with `gh auth login`. Read-only public access is enough.');
  }
}

let token: string | undefined;

/** Shared by every request, so that all of them wait for the same reset. */
let pausedUntil = 0;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** GitHub throttles bursts, so every request in the process shares these slots. */
const MAX_IN_FLIGHT = 6;
let inFlight = 0;
const waiting: (() => void)[] = [];

async function withSlot<T>(run: () => Promise<T>): Promise<T> {
  if (inFlight >= MAX_IN_FLIGHT) await new Promise<void>((resolve) => waiting.push(resolve));
  else inFlight++;
  try {
    return await run();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else inFlight--;
  }
}

interface GraphqlError {
  type?: string;
  message: string;
  path?: (string | number)[];
}

const MAX_ATTEMPTS = 6;

const isAboutOneRepository = ({ path }: GraphqlError) => /^(?:r\d+|nodes,\d+)$/.test(String(path));

export function graphql<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  return withSlot(() => request<T>(query, variables));
}

async function request<T>(query: string, variables: Record<string, unknown>): Promise<T> {
  token ??= resolveToken();
  let lastError = 'unknown error';
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    await sleep(pausedUntil - Date.now());
    if (attempt > 0) {
      console.warn(`  retry ${attempt}: ${lastError}`);
      await sleep(1000 * 2 ** attempt);
    }
    let response: Response;
    try {
      response = await fetch('https://api.github.com/graphql', {
        method: 'POST',
        headers: {
          authorization: `bearer ${token}`,
          'content-type': 'application/json',
          'user-agent': 'agent-index-collector',
        },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(30_000),
      });
    } catch (error) {
      lastError = String(error);
      continue;
    }
    // The hourly allowance is spent. Tokens inside GitHub Actions get a small one, so this is normal there.
    if (response.headers.get('x-ratelimit-remaining') === '0') {
      const reset = Number(response.headers.get('x-ratelimit-reset')) * 1000 + 5000;
      if (reset > pausedUntil) {
        pausedUntil = reset;
        console.warn(`  hourly GitHub limit reached, waiting until ${new Date(reset).toISOString()}`);
      }
    }
    if (response.status === 401) throw new Error('GitHub rejected the token.');
    if (!response.ok) {
      lastError = `HTTP ${response.status}`;
      const retryAfter = Number(response.headers.get('retry-after'));
      if (retryAfter > 0) await sleep(Math.min(retryAfter, 90) * 1000);
      continue;
    }
    let body: { data?: T; errors?: GraphqlError[] };
    try {
      body = (await response.json()) as typeof body;
    } catch (error) {
      // GitHub sometimes cuts a long answer short. The error quotes that answer, so only its name is kept.
      lastError = `unreadable answer (${(error as Error).name})`;
      continue;
    }
    // Deleted or renamed repositories come back as NOT_FOUND next to usable data.
    const fatal = body.errors?.filter((error) => error.type !== 'NOT_FOUND') ?? [];
    if (body.data && fatal.length === 0) return body.data;
    // One repository that GitHub refuses to show must not stop the others.
    if (body.data && attempt === MAX_ATTEMPTS - 1 && fatal.every(isAboutOneRepository)) {
      for (const { path, message } of fatal) console.warn(`  skipped ${path}: ${message}`);
      return body.data;
    }
    lastError = fatal[0]?.message ?? 'empty response';
  }
  throw new Error(`GitHub request failed: ${lastError}`);
}

export function chunk<T>(items: readonly T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));
}

export async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const index = next++;
        results[index] = await worker(items[index] as T, index);
      }
    }),
  );
  return results;
}
