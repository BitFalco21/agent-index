import { afterEach, expect, test, vi } from 'vitest';
import { graphql } from '../../scripts/lib/github.ts';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

test('waits for the reset when the hourly GitHub limit is spent, then carries on', async () => {
  vi.useFakeTimers({ now: 1_000_000_000_000 });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.stubEnv('GITHUB_TOKEN', 'test');
  const reset = Date.now() / 1000 + 1800;
  const calls: number[] = [];
  vi.stubGlobal('fetch', async () => {
    calls.push(Date.now());
    return calls.length === 1
      ? Response.json(
          { errors: [{ type: 'RATE_LIMITED', message: 'limit' }] },
          { headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': `${reset}` } },
        )
      : Response.json({ data: { ok: true } });
  });
  const answer = graphql('query { ok }');
  await vi.runAllTimersAsync();
  await expect(answer).resolves.toEqual({ ok: true });
  expect(calls).toHaveLength(2);
  expect(calls[1]).toBeGreaterThanOrEqual(reset * 1000);
});

test('skips one repository that GitHub refuses to show, but not a failed request', async () => {
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.stubEnv('GITHUB_TOKEN', 'test');
  const data = { nodes: [{ id: 'a' }, null] };
  let path = ['nodes', 1];
  vi.stubGlobal('fetch', async () => Response.json({ data, errors: [{ type: 'FORBIDDEN', message: 'no', path }] }));
  const answer = graphql('query { ok }');
  await vi.runAllTimersAsync();
  await expect(answer).resolves.toEqual(data);

  path = ['search'];
  const failed = expect(graphql('query { ok }')).rejects.toThrow('no');
  await vi.runAllTimersAsync();
  await failed;
});

test('asks again when GitHub cuts an answer short', async () => {
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.stubEnv('GITHUB_TOKEN', 'test');
  const answers = ['{"data":{"nodes":[{"na', '{"data":{"ok":true}}'];
  vi.stubGlobal('fetch', async () => new Response(answers.shift()));
  const answer = graphql('query { ok }');
  await vi.runAllTimersAsync();
  await expect(answer).resolves.toEqual({ ok: true });
});
