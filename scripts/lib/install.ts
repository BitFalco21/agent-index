import { stripInvisible } from './clean.ts';

const PACKAGE = String.raw`(@?[\w.-]+(?:/[\w.-]+)*(?:\[[\w,-]+\])?(?:@[\w.-]+)?)`;

/** Only plain package-manager commands count. Pipes to a shell and anything unusual are ignored. */
const COMMANDS = [
  new RegExp(
    String.raw`^claude mcp add (?:(?:-s|--scope) \w+ )?[\w.-]+ (?:(?:-s|--scope) \w+ )?(?:-- )?(?:npx (?:-y )?|uvx )${PACKAGE}$`,
  ),
  new RegExp(String.raw`^npx (?:-y |--yes )?${PACKAGE}(?: (?:init|install|add|mcp|setup))?$`),
  new RegExp(String.raw`^npx (?:-y )?skills add ${PACKAGE}$`),
  new RegExp(String.raw`^uvx ${PACKAGE}$`),
  new RegExp(String.raw`^uv tool install ${PACKAGE}$`),
  new RegExp(String.raw`^(?:python3? -m )?pip3? install (?:-U |--upgrade )?["']?${PACKAGE}["']?$`),
  new RegExp(String.raw`^pipx install ${PACKAGE}$`),
  new RegExp(String.raw`^uv add ${PACKAGE}$`),
  new RegExp(String.raw`^(?:npm (?:i|install)|pnpm add|yarn add|bun add)(?: -g| --global| --save)? ${PACKAGE}$`),
  new RegExp(String.raw`^brew install (?:--cask )?${PACKAGE}$`),
  new RegExp(String.raw`^cargo (?:install|add)(?: --locked)? ${PACKAGE}$`),
  new RegExp(String.raw`^go (?:install|get) ${PACKAGE}$`),
  new RegExp(String.raw`^docker pull ${PACKAGE.replace('@[', '[:@][')}$`),
];

const MAX_COMMANDS = 3;
const squash = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');

export function findInstallCommands(readme: string, repo: string): string[] {
  const [owner = '', name = ''] = repo.split('/').map(squash);
  const core = name.replace(/mcpserver|mcp|server|python|typescript|js$|py$/g, '');
  const found = new Map<number, string>();
  for (const block of stripInvisible(readme).matchAll(/```[^\n]*\n([\s\S]*?)```/g)) {
    for (const raw of (block[1] ?? '').split('\n')) {
      const line = raw
        .replace(/^\s*(?:\$|>|%)\s+/, '')
        .replace(/\s+#.*$/, '')
        .trim()
        .replace(/\s+/g, ' ');
      if (line.length > 120) continue;
      COMMANDS.forEach((pattern, rank) => {
        if (found.has(rank)) return;
        const target = squash(pattern.exec(line)?.[1] ?? '');
        if (!target) return;
        const related =
          target.includes(name) ||
          (target.length > 3 && name.includes(target)) ||
          (core.length > 3 && target.includes(core)) ||
          (owner.length > 3 && target.includes(owner));
        if (related) found.set(rank, line);
      });
    }
  }
  const commands = [...found].sort(([a], [b]) => a - b).map(([, line]) => line);
  return [...new Set(commands)].slice(0, MAX_COMMANDS);
}
