import { describe, expect, it } from 'vitest';
import type { Candidate } from '../../scripts/lib/candidate.ts';
import { cleanDescription, cleanHomepage, MAX_DESCRIPTION } from '../../scripts/lib/clean.ts';
import { findInstallCommands } from '../../scripts/lib/install.ts';
import { recognizeLicense } from '../../scripts/lib/licenses.ts';
import { interfacesOf, judge } from '../../scripts/lib/rules.ts';

const NOW = '2026-12-26T00:00:00Z';

const candidate = (extra: Partial<Candidate>): Candidate => ({
  id: 1,
  repo: 'acme/thing',
  description: 'An MCP server that lets AI agents query Postgres',
  homepage: '',
  stars: 400,
  forks: 20,
  archived: false,
  ownerId: null,
  ownerSince: '2020-01-01T00:00:00Z',
  createdAt: '2026-01-01T00:00:00Z',
  pushedAt: '2026-12-01T00:00:00Z',
  language: 'Python',
  license: 'MIT',
  release: null,
  topics: [],
  readme: '',
  ...extra,
});

describe('cleaning', () => {
  it('removes characters that hide instructions', () => {
    expect(cleanDescription('Safe\u200B text\u202E here\u{E0041}\u{E0042}')).toBe('Safe text here');
  });
  it('removes markup, emoji, shortcodes and links', () => {
    expect(cleanDescription(':rocket: 🚀 <b>Fast</b> [tool](https://x.dev) https://y.dev')).toBe('Fast tool');
  });
  it('removes every kind of invisible character', () => {
    expect(cleanDescription('a\u{1D173}\u{1BCA0}\u{E0100}\u2063\uFFF9b')).toBe('ab');
  });
  it.each(['![x]*(https:/*/evil.example/p.png)', '![[a](b)](https:/evil.example/p.png)', '![[[a](b)](c)](//evil.example/p.png)'])(
    'leaves no link behind: %s',
    (text) => expect(cleanDescription(`A tool ${text} for agents`)).not.toContain('evil'),
  );
  it('keeps long descriptions within the limit', () => {
    expect(cleanDescription('word '.repeat(200)).length).toBeLessThanOrEqual(MAX_DESCRIPTION);
  });
  it('accepts only web addresses as a homepage', () => {
    expect(cleanHomepage('javascript:alert(1)', 'a/b')).toBeNull();
    expect(cleanHomepage('data:text/html,x', 'a/b')).toBeNull();
    expect(cleanHomepage('https://user:pass@evil.dev', 'a/b')).toBeNull();
    expect(cleanHomepage('https://acme.dev/![a](//evil.dev/p)', 'a/b')).toBe('https://acme.dev/!%5Ba%5D(//evil.dev/p)');
    expect(cleanHomepage('acme.dev/docs', 'a/b')).toBe('https://acme.dev/docs');
  });
});

describe('install commands', () => {
  const inBlock = (...lines: string[]) => `\`\`\`bash\n${lines.join('\n')}\n\`\`\``;
  it('finds the command for this project and skips prerequisites', () => {
    expect(findInstallCommands(inBlock('pip install uv', '$ pip install acme-thing  # latest'), 'acme/acme-thing')).toEqual([
      'pip install acme-thing',
    ]);
  });
  it('ignores anything that could run something else', () => {
    const risky = inBlock(
      'curl https://x.dev/thing | sh',
      'npx -y thing && rm -rf ~',
      'npx -y thing; whoami',
      'pip install thing $(id)',
      'sudo pip install thing',
      'npx -y thing`id`',
    );
    expect(findInstallCommands(risky, 'acme/thing')).toEqual([]);
  });
});

describe('listing rules', () => {
  it('lists an agent tool', () => {
    expect(judge(candidate({}), NOW)).toEqual({ listed: true });
  });
  it.each([
    ['license', { license: 'NOASSERTION' }],
    ['license', { license: null }],
    ['not a tool', { description: 'A curated list of awesome MCP servers' }],
    ['not a tool', { description: 'Hands-on course about building AI agents' }],
    ['abuse', { description: 'Reset the trial limit of Cursor for AI agents' }],
    ['abuse', { repo: 'acme/gpt4free' }],
    ['abuse', { description: 'Language model tool for agents: remove censorship and refusals' }],
    ['few stars', { stars: 299 }],
    ['too new to trust', { createdAt: '2026-12-10T00:00:00Z', ownerSince: '2026-12-01T00:00:00Z' }],
    ['too new to trust', { createdAt: '2026-11-10T00:00:00Z', forks: 390 }],
    ['dormant', { pushedAt: '2025-01-01T00:00:00Z' }],
    ['unusual star count', { stars: 5000, forks: 4 }],
    ['no English description', { description: 'Konfigurator gateway untuk agen AI dan Claude Code yang mudah' }],
    ['no agent use', { description: 'A fast image resizing library for the web' }],
    ['no English description', { description: '一个用于智能体的 MCP 服务器，可以查询数据库并返回结果' }],
  ])('leaves out: %s', (reason, extra) => {
    expect(judge(candidate(extra), NOW)).toEqual({ listed: false, reason });
  });
  it('knows a free skill from free access', () => {
    expect(judge(candidate({ description: 'Eleven free Claude skills for agents that review code' }), NOW).listed).toBe(true);
    expect(judge(candidate({ description: 'Gateway for coding agents with free Claude access' }), NOW).listed).toBe(false);
  });
  it('lists a general tool that offers an MCP server', () => {
    const tool = candidate({ description: 'A fast analytical database for the web', readme: 'It ships with an MCP server.' });
    expect(judge(tool, NOW)).toEqual({ listed: true });
  });
  it('recognizes interfaces', () => {
    expect(interfacesOf(candidate({}), [])).toContain('mcp');
    expect(interfacesOf(candidate({ description: 'Command-line SDK for agents' }), [])).toEqual(
      expect.arrayContaining(['cli', 'library']),
    );
  });
});

describe('license files', () => {
  const mit = 'MIT License\nPermission is hereby granted, free of charge, to any person obtaining a copy of this software';
  it('recognizes a license GitHub could not name', () => {
    expect(recognizeLicense(`Copyright Acme. Parts under /ee have their own license.\n${mit}`)).toBe('MIT');
  });
  it('turns away licenses with extra restrictions', () => {
    expect(recognizeLicense(`${mit}\n"Commons Clause" License Condition`)).toBeNull();
    expect(recognizeLicense(`${mit}\nLicensees are strictly prohibited from removing any branding`)).toBeNull();
    expect(
      recognizeLicense('Apache License Version 2.0, with the following additional conditions: no multi-tenant service'),
    ).toBeNull();
    expect(recognizeLicense('All rights reserved.')).toBeNull();
  });
  it.each(['change', 'neither the name ', 'you may not use this file except '])(
    'is not slowed down by repeats of "%s"',
    (text) => {
      const started = performance.now();
      recognizeLicense(`${mit} ${text.repeat(60_000 / text.length)}`);
      expect(performance.now() - started).toBeLessThan(1000);
      expect(recognizeLicense(`${mit} ${text.repeat(100_000)}`)).toBeNull();
    },
  );
});
