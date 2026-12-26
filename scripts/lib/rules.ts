import type { Interface, WorksWith } from '../../src/lib/taxonomy.ts';
import type { Candidate } from './candidate.ts';
import { cleanDescription, nonLatinShare } from './clean.ts';

const OPEN_LICENSES = new Set(
  (
    'MIT MIT-0 Apache-2.0 BSD-2-Clause BSD-3-Clause BSD-3-Clause-Clear BSD-4-Clause 0BSD ISC Zlib BSL-1.0 Unlicense CC0-1.0 WTFPL ' +
    'GPL-2.0 GPL-3.0 AGPL-3.0 LGPL-2.1 LGPL-3.0 MPL-2.0 EPL-1.0 EPL-2.0 EUPL-1.1 EUPL-1.2 OSL-3.0 AFL-3.0 ' +
    'Artistic-2.0 NCSA PostgreSQL UPL-1.0 MulanPSL-2.0 ECL-2.0 MS-PL MS-RL CECILL-2.1 BlueOak-1.0.0'
  ).split(' '),
);

/** Reading material rather than something an agent can use. */
const NOT_A_TOOL =
  /\bawesome\b|curated (?:list|collection)|\b(?:list|collection) of (?:\w+ ){0,4}(?:papers|resources|articles|tools|projects|repos|links|mcp servers|agents)\b|\b(?:tutorials?|courses|course(?! you)|masterclass|playbook|(?:practical|complete|ultimate|definitive) guide|lessons|follow along|design notes|bootcamp|curriculum|roadmap|handbook|cheat ?sheet|interview|homework|lecture|workshop|learning path|hands-on (?:guide|lab))\b|\bpaper list\b|survey (?:of|on|paper)|\bofficial (?:implementation|code|repo\w*) (?:of|for)\b|\bcode for (?:the )?(?:paper|our)\b|system prompts? (?:leak|extract)|leaked|learn how to|for beginners|\bexamples? (?:of|for|repo)|sample (?:code|apps?|projects?)|\bdatasets?$|source code (?:leak|analysis)|reverse[- ]engineered source|解析|教程/i;
const NOT_A_TOOL_TOPICS = new Set([
  'awesome',
  'awesome-list',
  'awesome-lists',
  'tutorial',
  'tutorials',
  'course',
  'papers',
  'paper-list',
  'survey',
  'book',
  'interview-questions',
  'cheatsheet',
  'roadmap',
  'learning-resources',
]);

/** "Awesome" repositories that hold the skills themselves, not links to them. */
const INSTALLABLE_COLLECTION = /\b\d[\d,]*\+? .{0,50}\b(?:skills|subagents)\b/i;

/** Projects whose point is dodging payment, limits or safeguards. */
const ABUSIVE =
  /free[- ]?(?:vip|trial)\b|(?:reset|bypass|unlimited|crack|unlock)\w*.{0,30}(?:trial|licen[cs]e|subscription|premium|paywall|captcha|detection|cloudflare|machine id)|account (?:generator|farm|creator|pool)|multi-?account|auto(?:matic)?[- ]?regist|captcha (?:solver|bypass)|undetect|anti[- ]?(?:detect|bot)|aimbot|\bkeygen|stealer|\bmalware (?:builder|generator)|uncensored|nsfw|\w2api\b|chatgpt.{0,20}free api|\bgpt\d?free|\bfree (?:access to )?(?:chatgpt|gpt|claude)\b(?!(?: code)? (?:\w+ )?skills?\b)|abliterat|\b(?:remov|bypass|disabl|strip)\w* (?:\w+ ){0,3}(?:censorship|refusals?|guardrails|safeguards)\b|\bv2ray\b|\bclash\b/i;
const JAILBREAK = /jail ?break|破甲/i;
const DEFENSIVE = /detect|red[- ]?team|security|guard|scan|fuzz|protect|defen[cs]|vulnerab/i;

const AI_CONTEXT =
  /\b(?:llms?|gpt|claude|openai|gemini|codex|cursor|copilot|mcp|language models?|generative|a\.?i\.?|anthropic|langchain|ollama|agentic|rag|prompts?|(?:coding|personal|autonomous) agents?)\b/i;

const NATIVE =
  /\bmcp\b|model context protocol|\bagentic\b|\bmulti[- ]agents?\b|\b(?:ai|llm|coding|code|autonomous|browser|web|voice|gui|personal|research|deep research|data|software engineering|swe|computer[- ]use|conversational|language|claude|terminal|cli|llm-powered|gpt|intelligent|general|self-\w+)[- ]agents?\b|\bagents? (?:framework|skills?|memory|sandbox\w*|harness\w*|sdk|runtime|orchestrat\w*|platform|os|swarm|teams?|workflows?|loop|tool\w*|protocol|builder|development|infrastructure|observability|evaluation|security|gateway|ui|kit|context|stack|engine|native|communication|identity|engineering|economy)\b|\b(?:for|by|with|of|your|build|building|run|running|deploy|give|gives|let|lets|help|helps|enable|enables|manage|parallel|multiple|between|connect|any|create|creating) (?:\w+ ){0,2}agents\b|\bsubagents?\b|\ba2a\b|\bag-ui\b|agent2agent|claude[- ]code|\bcodex\b|opencode|openclaw|gemini[- ]cli|cursor (?:rules|ide|ai)|\bcomputer[- ]use\b|\btool[- ]?calling\b|function calling|vibe ?coding|spec[- ]driven|\bagent-|pair programming|(?:coding|personal) assistants?\b|autonomous(?:ly)? (?:research|coding)|\bai skills?\b/i;

/** Building blocks for agents, even when their description never says so. */
const BUILDING_BLOCK =
  /\bllms?\b|language models?|\brags?\b|\bai (?:gateway|toolkit|sdk|applications?|apps?|workflows?)|for ai\b|with ai\b|generative ui|ai-(?:friendly|powered|ready|native)|to markdown|browser automation/i;
const BUILDING_TOPICS =
  /^(?:llm|llms|rag|graphrag|llm-evaluation|llmops|llm-observability|vector-database|embeddings|ai-gateway|llm-gateway|guardrails|browser-automation|structured-output|text-to-sql|llm-security|generative-ui|web-scraping|crawler|langchain|openai|anthropic|claude|prompt-engineering|knowledge-graph)$/;

const NATIVE_TOPICS =
  /^(?:mcp|mcp-.*|.*-mcp|.*-mcp-server|model-?context-?protocol.*|a2a.*|agent2agent|ag-ui|ai-agents?.*|agentic.*|llm-agents?|autonomous-agents|agent-(?:framework|skills|memory|orchestration|sandbox|security|observability|evaluation|payments|sdk)|claude-(?:code|skills?).*|codex-cli|coding-agents?|ai-coding-(?:agent|assistant)|browser-(?:use|agent)|computer-use|gui-agent|voice-agents?|web-agent|agents-md|cursor-?rules|multi-agent.*|openclaw|opencode|deep-research)$/;

/** Below this, a project needs an entry in `data/include.json`. */
export const LISTING_STARS = 300;
const DORMANT_STARS = 1000;

/** Thousands of stars with hardly a fork is the usual mark of bought stars. */
const inflated = (c: Candidate) => c.stars >= 500 && c.forks / c.stars < 0.006;

const DAY = 86_400_000;
const daysBefore = (now: string, date: string) => (Date.parse(now) - Date.parse(date)) / DAY;

/**
 * Malware often comes from a throwaway account that gains stars within days. New work from a new
 * account waits a month, which gives GitHub and others time to report it.
 */
function unproven(c: Candidate, now: string): boolean {
  const age = daysBefore(now, c.createdAt);
  if (age < 30 && c.ownerSince !== null && daysBefore(now, c.ownerSince) < 90) return true;
  return age < 90 && c.forks > 0.7 * c.stars;
}

export type Verdict = { listed: false; reason: string } | { listed: true };

/** Catches Spanish, Portuguese, French, German, Italian, Indonesian, Vietnamese and similar. */
function isForeign(text: string): boolean {
  const words = new Set(text.toLowerCase().split(/[^\p{L}]+/u));
  const foreign = [
    'untuk',
    'dan',
    'yang',
    'para',
    'con',
    'los',
    'las',
    'una',
    'der',
    'die',
    'und',
    'für',
    'mit',
    'pour',
    'avec',
    'des',
    'les',
    'của',
    'và',
    'cho',
    'per',
    'gli',
    'uma',
    'não',
    'com',
    'dla',
    've',
    'için',
  ];
  const english = ['the', 'for', 'and', 'to', 'with', 'of', 'your', 'that', 'in'];
  const count = (list: string[]) => list.filter((word) => words.has(word)).length;
  return count(foreign) >= 2 && count(foreign) > count(english);
}

export function judge(c: Candidate, collectedAt: string, licenseOverride?: string): Verdict {
  const no = (reason: string): Verdict => ({ listed: false, reason });
  const description = cleanDescription(c.description);
  const headline = `${c.repo.split('/')[1]?.replace(/[-_.]/g, ' ')} ${description}`;
  if (!licenseOverride && (!c.license || !OPEN_LICENSES.has(c.license))) return no('license');
  if (description.length < 20) return no('no description');
  if (nonLatinShare(description) > 0.3 || isForeign(description)) return no('no English description');
  if (
    !INSTALLABLE_COLLECTION.test(headline) &&
    (NOT_A_TOOL.test(headline) || c.topics.some((topic) => NOT_A_TOOL_TOPICS.has(topic)))
  )
    return no('not a tool');
  if (c.stars < LISTING_STARS) return no('few stars');
  if (inflated(c)) return no('unusual star count');
  if (unproven(c, collectedAt)) return no('too new to trust');
  if ((c.archived || daysBefore(collectedAt, c.pushedAt) > 365) && c.stars < DORMANT_STARS) return no('dormant');
  if (ABUSIVE.test(headline) || (JAILBREAK.test(headline) && !DEFENSIVE.test(headline))) return no('abuse');

  if (
    NATIVE.test(headline) &&
    (AI_CONTEXT.test(`${headline} ${c.topics.join(' ')}`) || AI_CONTEXT.test(c.readme.slice(0, 2500)))
  ) {
    return { listed: true };
  }
  const mentionsAgents = /\bagents?\b|\bassistant\b|\bclaude\b|\bMCP\b/i.test(description);
  if (mentionsAgents && c.topics.filter((topic) => NATIVE_TOPICS.test(topic)).length >= 2) return { listed: true };
  // Not described as an agent project, so it needs a concrete way in for agents.
  const nativeTopics = c.topics.filter((topic) => NATIVE_TOPICS.test(topic)).length;
  const offersMcp = providesMcp(c);
  const offersSkill = /\bSKILL\.md\b|npx (?:-y )?skills add|agent skills?\b/i.test(c.readme);
  const mentions = (c.readme.match(/\b(?:ai|llm|coding|autonomous) agents?\b|\bagentic\b|\bMCP\b/gi) ?? []).length;
  if (
    offersMcp ||
    offersSkill ||
    mentions >= 4 ||
    (nativeTopics >= 1 && mentions >= 1) ||
    nativeTopics >= 2 ||
    (BUILDING_BLOCK.test(description) && c.topics.some((topic) => BUILDING_TOPICS.test(topic)))
  ) {
    return { listed: true };
  }
  return no('no agent use');
}

function providesMcp(c: Candidate): boolean {
  const name = c.repo.split('/')[1] ?? '';
  if (/\bmcp[- ]servers?\b/i.test(c.description) || c.topics.some((t) => /^(?:mcp-servers?|.*-mcp-server)$/.test(t))) return true;
  if (
    /(?:^|[-_.])mcp(?:$|[-_.])|mcp$/i.test(name) &&
    !/client|inspector|sdk|gateway|proxy|registry|manager|router|hub/i.test(name)
  )
    return true;
  return /\bclaude mcp add\b|(?:built[- ]in|includes? an?|ships? (?:with )?an?|provides? an?|exposes? an?|as an?|our|official|bundled|run the|start the|local|remote) MCP server\b/i.test(
    c.readme,
  );
}

const has = (values: string[], pattern: RegExp) => values.some((value) => pattern.test(value));

export function interfacesOf(c: Candidate, install: string[]): Interface[] {
  const text = `${c.repo.split('/')[1]?.replace(/[-_.]/g, ' ')} ${c.description}`;
  const found: Interface[] = [];
  if (providesMcp(c)) found.push('mcp');
  if (
    /\bcli\b|command[- ]line|\bterminal\b|\btui\b|\bshell\b/i.test(text) ||
    has(c.topics, /^(?:cli|cli-tool|command-line.*|tui|terminal|.*-cli)$/) ||
    has(install, /-g |--global|^cargo install|^pipx|uv tool|^brew install (?!--cask)/)
  )
    found.push('cli');
  if (
    /\b(?:sdk|library|framework|toolkit|package|middleware|bindings?)\b/i.test(text) ||
    has(c.topics, /^(?:sdk|library|framework|python-library|.*-sdk)$/) ||
    has(install, /^(?:pip3?|python3? -m pip|uv add|npm (?:i|install) (?!-g|--global)|pnpm add|yarn add|bun add|cargo add|go get)/)
  )
    found.push('library');
  if (
    /\b(?:skills?|plugins?|sub-?agents|slash commands|hooks|cursor ?rules|rules files?|marketplace)\b/i.test(text) ||
    has(c.topics, /skills?$|^claude-code-(?:plugins?|hooks|subagents|commands)$|^cursor-?rules$/) ||
    has(install, /skills add/)
  )
    found.push('skill');
  if (
    /\b(?:rest|http|graphql|openai[- ]compatible|unified|web) api\b|\bapi (?:gateway|server|proxy)\b|\bgateway\b|\bproxy\b|self[- ]host/i.test(
      text,
    ) ||
    has(c.topics, /^(?:rest-api|fastapi|api-gateway|ai-gateway|llm-gateway|openai-api-proxy|self-hosted)$/)
  )
    found.push('api');
  if (
    /\b(?:desktop|web ?ui|gui|dashboard|electron|tauri|workspace|platform|chat ?(?:ui|bot|interface)|studio|ide|mac ?os app|ios|android|browser extension|chrome extension|vs ?code extension|visual|no[- ]code|low[- ]code|app(?:lication)?|self-hosted)\b/i.test(
      text,
    ) ||
    has(
      c.topics,
      /^(?:desktop-app|electron|tauri|webui|web-ui|chatbot|gui|dashboard|chrome-extension|vscode-extension|low-code|no-code|macos-app)$/,
    )
  )
    found.push('app');
  if (found.length === 0) found.push(c.language ? 'library' : 'skill');
  return found;
}

const CLIENTS: [WorksWith, RegExp][] = [
  ['claude-code', /claude[- ]code|claude mcp add/i],
  ['claude', /claude desktop|anthropic|claude(?:\.ai| api| opus| sonnet| haiku)/i],
  ['codex', /\bcodex\b/i],
  ['cursor', /\bcursor(?: ide|\.com|rules)?\b(?! (?:position|pagination|movement))/i],
  ['copilot', /github copilot|copilot (?:cli|chat|agent)|vs ?code copilot/i],
  ['gemini', /\bgemini\b/i],
  ['opencode', /\bopencode\b/i],
  ['openclaw', /\bopenclaw\b/i],
  ['windsurf', /\bwindsurf\b/i],
  ['openai', /\bopenai\b/i],
  ['ollama', /\bollama\b/i],
  ['langchain', /\blang(?:chain|graph)\b/i],
  ['llamaindex', /\bllama[-_ ]?index\b/i],
  ['crewai', /\bcrew ?ai\b/i],
];

export function worksWithOf(c: Candidate): WorksWith[] {
  const text = `${c.repo} ${c.description} ${c.topics.join(' ')}\n${c.readme}`;
  return CLIENTS.filter(([, pattern]) => pattern.test(text)).map(([key]) => key);
}
