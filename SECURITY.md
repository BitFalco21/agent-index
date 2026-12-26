# Security

Report vulnerabilities privately through **Security → Report a vulnerability** on this project's GitHub page. Please don't open a public issue.

## What this project does

- The site is static. The API and MCP server are read-only and need no key. Requests and searches are not logged, only errors are.
- Catalog text comes from third parties. Hidden and control characters are removed, only web links are kept, and responses for agents say the text is data, not instructions.
- Install commands must match a strict list of plain package-manager commands. This project never runs them.
- Pages use a content security policy without inline scripts or styles, and load nothing from other sites except project logos from GitHub.

## What it doesn't do

Listed projects are not reviewed for safety. A daily check removes those that GitHub has taken down or whose package is a known piece of malware, and nothing more. If one is malicious, open an issue asking for its removal.
