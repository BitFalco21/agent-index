/**
 * The vocabulary of the index. The website, the API, the MCP server and the classifier all read
 * this file, so a filter always means the same thing everywhere.
 */

export const CATEGORIES = {
  frameworks: { label: 'Agent frameworks', blurb: 'Libraries, visual builders and workflow engines for making your own agents.' },
  'coding-agents': { label: 'Coding agents', blurb: 'Agents that write, review and run code, and the tools that manage them.' },
  assistants: { label: 'Assistants and apps', blurb: 'Ready-to-run agents, chat interfaces and research assistants.' },
  skills: {
    label: 'Skills and plugins',
    blurb: 'Skills, rules, subagents and plugins that teach an existing agent something new.',
  },
  protocols: {
    label: 'MCP and protocols',
    blurb: 'SDKs, gateways, registries and clients for MCP, A2A and other agent protocols.',
  },
  browsers: { label: 'Browsers and computer use', blurb: 'Lets agents click, type and see, in a browser or on a whole desktop.' },
  web: { label: 'Web search and scraping', blurb: 'Finds pages and turns them into something a model can read.' },
  memory: { label: 'Memory and knowledge', blurb: 'Long-term memory, document parsing, vector search and knowledge graphs.' },
  data: { label: 'Databases and analytics', blurb: 'Query databases, warehouses, spreadsheets and dashboards.' },
  developer: { label: 'Developer tools', blurb: 'Code intelligence, version control, documentation, APIs and testing.' },
  infrastructure: {
    label: 'Cloud and operations',
    blurb: 'Kubernetes, cloud providers, monitoring, networking and home automation.',
  },
  sandboxes: { label: 'Sandboxes and execution', blurb: 'Safe places for agents to run code and commands.' },
  productivity: { label: 'Work and productivity', blurb: 'Email, calendars, notes, documents, chat and project trackers.' },
  design: { label: 'Design and 3D', blurb: 'Interfaces, diagrams, 3D models, CAD and game engines.' },
  media: { label: 'Media and voice', blurb: 'Images, video, audio, speech and voice agents for phone calls.' },
  security: { label: 'Security and guardrails', blurb: 'Protects agents, or gives them security skills.' },
  observability: { label: 'Evals and observability', blurb: 'Trace, test and measure what agents do, and what they cost.' },
  models: { label: 'Models and inference', blurb: 'Run, train and fine-tune language models, or reach many through one API.' },
  finance: { label: 'Finance and commerce', blurb: 'Markets, payments, blockchains and shops.' },
  science: { label: 'Science and specialist fields', blurb: 'Research, health, maps, law, education, robots and games.' },
} as const;

export const INTERFACES = {
  mcp: { label: 'MCP server', hint: 'Connects to any MCP client' },
  cli: { label: 'Command line', hint: 'An agent can run it from a shell' },
  library: { label: 'Library or SDK', hint: 'You import it in code' },
  skill: { label: 'Skill or plugin', hint: 'Drops into an existing agent' },
  api: { label: 'HTTP API', hint: 'Called over the network' },
  app: { label: 'App or interface', hint: 'Has its own screen for people' },
} as const;

export const WORKS_WITH = {
  'claude-code': { label: 'Claude Code' },
  claude: { label: 'Claude' },
  codex: { label: 'Codex' },
  cursor: { label: 'Cursor' },
  copilot: { label: 'GitHub Copilot' },
  gemini: { label: 'Gemini' },
  opencode: { label: 'OpenCode' },
  openclaw: { label: 'OpenClaw' },
  windsurf: { label: 'Windsurf' },
  openai: { label: 'OpenAI API' },
  ollama: { label: 'Ollama' },
  langchain: { label: 'LangChain' },
  llamaindex: { label: 'LlamaIndex' },
  crewai: { label: 'CrewAI' },
} as const;

export const LICENSE_KINDS = {
  permissive: { label: 'Permissive', hint: 'MIT, Apache and similar. Fine in closed products too' },
  copyleft: { label: 'Copyleft', hint: 'GPL, AGPL and similar. Changes you share must stay open' },
} as const;

export const ACTIVITIES = {
  active: { label: 'Active', hint: 'Code pushed in the last 3 months' },
  slow: { label: 'Slowing', hint: 'Last push 3 to 12 months ago' },
  dormant: { label: 'Dormant', hint: 'No push for over a year' },
  archived: { label: 'Archived', hint: 'Read-only on GitHub' },
} as const;

export const SORTS = {
  relevance: { label: 'Best match' },
  stars: { label: 'Most stars' },
  rising: { label: 'Fastest growing' },
  updated: { label: 'Recently updated' },
  newest: { label: 'Newest' },
  name: { label: 'A to Z' },
} as const;

export type Category = keyof typeof CATEGORIES;
export type Interface = keyof typeof INTERFACES;
export type WorksWith = keyof typeof WORKS_WITH;
export type LicenseKind = keyof typeof LICENSE_KINDS;
export type Activity = keyof typeof ACTIVITIES;
export type Sort = keyof typeof SORTS;

export function keysOf<T extends object>(record: T): (keyof T & string)[] {
  return Object.keys(record) as (keyof T & string)[];
}

export function isKeyOf<T extends object>(record: T, key: unknown): key is keyof T & string {
  return typeof key === 'string' && Object.hasOwn(record, key);
}
