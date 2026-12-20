# agentic-workflows (`awf-`)

Portable, model-agnostic, human-in-the-loop agentic workflow skills built on the `SKILL.md` standard.

Write a workflow **once** and run it with any model or subscription across **Antigravity**, **Codex**, **Claude Code**, and **Cursor** — on **macOS, Linux, and Windows** — either **globally** or inside a **single project**.

All skills are prefixed with `awf-` (configured in `config/targets.json`) so they never collide with normal repository skills. The one exception is the `using-awf` router.

## Contents

- [Available Workflows](#available-workflows)
  - [Example Usage](#example-usage)
- [Requirements](#requirements)
- [Installation](#installation)
  - [Install as a Plugin (recommended)](#install-as-a-plugin-recommended)
- [Install Into a Single Project Only](#install-into-a-single-project-only)
- [OS-Specific Setup (macOS, Linux, Windows)](#os-specific-setup-macos-linux-windows)
- [Target Paths](#target-paths-configtargetsjson)
- [Uninstall / Remove](#uninstall--remove)
- [CLI Reference](#cli-reference)
- [Design Principles](#design-principles)
- [Adding a New Workflow](#adding-a-new-workflow)
- [Releasing](#releasing)
- [Next Steps (Roadmap)](#next-steps-roadmap)

---

## Available Workflows

> **Don't want to memorize these?** Use the master router **`using-awf`**. Invoke it once per session and it routes every task to the right `awf-` skill, suggests the next step, and never blocks if a skill isn't installed. Add this line to your project's `AGENTS.md` (or `CLAUDE.md`) to have it run in every session:
>
> ```markdown
> At the start of every session, invoke the `using-awf` skill and follow it.
> ```
>
> See [its overview](./skills/using-awf/README.md).

> **End-to-end lifecycle:**
> - **Feature path:** `awf-explore` → `awf-rfc` *(→ `awf-adr`)* → `awf-task-generator` → `awf-feature` → `awf-pr-review` ↔ `awf-pr-resolve`
> - **Bug / incident path:** `awf-bug-reporter` → `awf-bug-fix` *(or `awf-hotfix` for prod)* → `awf-pr-review` ↔ `awf-pr-resolve`
> - **Maintenance path:** `awf-explore` → `awf-refactor` → `awf-pr-review` ↔ `awf-pr-resolve`

| Stage | Skill | Overview | Summary |
| :--- | :--- | :--- | :--- |
| **Explore** | `awf-explore` | [Flow & Diagram](./skills/awf-explore/README.md) | Read-only codebase/module exploration: architecture, entry points, data flow (with Mermaid diagram), conventions, tests, dependencies, and gotchas. |
| **Design** | `awf-rfc` | [Flow & Diagram](./skills/awf-rfc/README.md) | Read-only by default RFC / tech spec for big decisions: compares 2–3 real options, pros/cons, side effects, migration & rollback plan, and high-level task chunks. Feeds into `awf-task-generator`. |
| **Record** | `awf-adr` | [Flow & Diagram](./skills/awf-adr/README.md) | Architecture Decision Records: checks if a decision deserves one, follows existing `adr/` / `decisions/` conventions, picks a template (Nygard default, MADR, ITD, and more), writes context/decision/consequences, and supersedes old ADRs instead of editing them silently. |
| **Intake** | `awf-task-generator` | [Flow & Diagram](./skills/awf-task-generator/README.md) | Read-only collaborative discovery + repo/docs research → structured task (scope, out of scope, `AC`, `DoD`, estimate, flags/analytics/migrations) → publish to Jira / GitLab / GitHub or copy-paste. Feeds into `awf-feature`. |
| **Intake** | `awf-bug-reporter` | [Flow & Diagram](./skills/awf-bug-reporter/README.md) | Read-only bug investigation: repro steps (with browser fallback), suspected root cause, blast radius & regression watchpoints (so fixing won't break the app) → publish `Bug` to Jira / GitLab / GitHub or copy-paste. Feeds into `awf-bug-fix`. |
| **Build** | `awf-feature` | [Flow & Diagram](./skills/awf-feature/README.md) | Five-phase multi-role feature workflow (any domain mix, not limited to front/back): repo scan & PM scoping (gap detection + cohesive per-domain briefs + AC) → optional shared contract → parallel domain implementation agents → QA loop against AC → GitLab MR via `glab`. |
| **Fix** | `awf-bug-fix` | [Flow & Diagram](./skills/awf-bug-fix/README.md) | Six-phase bug-fix workflow: intake (Jira/web fallback) → reproduction (browser fallback) → root cause & options with side effects → `fix/` branch & minimal fix → verification → GitLab MR via `glab`. |
| **Incident** | `awf-hotfix` | [Flow & Diagram](./skills/awf-hotfix/README.md) | Fast, strict production hotfix workflow: branches `hotfix/` off prod, enforces ultra-minimal patch + rollback plan, opens urgent GitLab MR via `glab`, and outputs a Slack update + cherry-pick backport reminder. |
| **Maintain** | `awf-refactor` | [Flow & Diagram](./skills/awf-refactor/README.md) | Safe, behavior-preserving refactoring: inspects callers & coverage, adds characterization tests first when weak, refactors incrementally on `refactor/`, verifies zero contract drift, and opens a GitLab MR via `glab`. |
| **Review** | `awf-pr-review` | [Flow & Diagram](./skills/awf-pr-review/README.md) | Four-phase, zero-nitpick MR/PR review workflow: reads MR, existing threads, Jira, and repo rules → focus gate → Product + Engineering review → structured inline comment cards (severity, risk, category, suggested fix) posted via `glab` under your own account after approval. |
| **Finish** | `awf-pr-resolve` | [Flow & Diagram](./skills/awf-pr-resolve/README.md) | Five-phase MR/PR finish workflow: inspects unresolved comments, merge conflicts, and failing CI pipelines → triage plan (`Fix` / `Reply` / `Already addressed` / `Needs decision`) → resolves & verifies → pushes, replies, and resolves approved threads via `glab`. |

### Example Usage

Open any project in Antigravity, Codex, Claude Code, or Cursor with whichever model you want, and say:

> Use `awf-bug-fix` to investigate and fix PROJ-142: cart total shows NaN when the last item is removed.

To preview how a workflow works right in chat (including its flow diagram) without starting a run:

> What does `awf-bug-fix` do?

---

## Requirements

- **Node.js `>= 18.0.0`** (zero `npm` dependencies; uses plain ESM scripts).
- **Optional integrations** for richer workflows:
  - **`glab`** CLI (authenticated) — creates GitLab Merge Requests directly.
  - **Jira MCP / Atlassian plugin or CLI** — reads private Jira tickets.
  - **Browser automation MCP** (Chrome DevTools MCP or Playwright MCP) — reproduces and verifies UI bugs automatically.

---

## Installation

You can install these workflows as a **native plugin** in each agent (recommended), **directly from GitHub** with `npx` (no manual clone), or by **cloning and linking** (best if you want live updates via `git pull` or plan to edit workflows).

### Install as a Plugin (recommended)

Each agent installs and updates the workflows through its own plugin system, straight from this repository.

**Claude Code**

```text
/plugin marketplace add shayan1998/agentic-workflows
/plugin install agentic-workflows@agentic-workflows
```

On Claude Code 2.1.275 or later this also works in one step: `/plugin install agentic-workflows --marketplace shayan1998/agentic-workflows`.

**Codex**

```bash
codex plugin marketplace add shayan1998/agentic-workflows
codex plugin add agentic-workflows@agentic-workflows   # or pick it from /plugins inside codex
```

**Antigravity**

```bash
agy plugin install https://github.com/shayan1998/agentic-workflows
```

**Gemini CLI**

```bash
gemini extensions install https://github.com/shayan1998/agentic-workflows
```

**Cursor** (now *Grok Build*): Cursor has no way for individuals to install a plugin from a GitHub URL yet. Use [Option A](#option-a--install-directly-from-github-npx) with `--tools cursor`. Teams can import this repository as a team marketplace from the Cursor dashboard.

> **Notes**
> - In Claude Code and Codex, plugin skills are namespaced: they appear as `agentic-workflows:awf-bug-fix`, and so on.
> - Use **one install method per agent**. Installing the plugin *and* `npx`/linked copies makes every skill appear twice.
> - Plugin installs are user-wide. For a single repository, use `--project` with `npx` (see [Install Into a Single Project Only](#install-into-a-single-project-only)), or the agent's own project scope where it has one (e.g. `claude plugin install … --scope project`).

### Option A — Install directly from GitHub (`npx`)

When run via `npx`, the installer automatically copies skills into the target directory (with a tiny `.awf-managed.json` marker so updates and uninstalls stay safe) instead of creating broken symlinks into npm's temporary cache.

```bash
# Install all workflows globally for all 4 tools
npx --yes github:shayan1998/agentic-workflows

# Preview first without touching any files
npx --yes github:shayan1998/agentic-workflows --dry-run

# Install globally only for specific tools
npx --yes github:shayan1998/agentic-workflows --tools claude,antigravity
```

To **update** later, re-run the exact same `npx` command (managed copies are updated cleanly; unrelated folders are skipped).

### Option B — Clone & link (live updates via symlink)

Best when you want `git pull` or local edits to take effect immediately across every tool.

```bash
git clone https://github.com/shayan1998/agentic-workflows.git
cd agentic-workflows

# Preview
npm run link:dry

# Link globally for all 4 tools
npm run link

# Or link only specific tools
node scripts/link.mjs --tools antigravity,claude
```

---

## Install Into a Single Project Only

You do **not** have to install workflows globally. Pass `--project <path>` (or run `--project .` from inside the project) and `--tools` to scope them to one repository and one tool.

### Example: Add only to Claude Code in a backend repo

**Direct from GitHub (from inside your backend repo):**

```bash
cd /path/to/my-backend
npx --yes github:shayan1998/agentic-workflows --project . --tools claude
```

**From a local clone of `agentic-workflows`:**

```bash
cd /path/to/agentic-workflows
npm run link -- --project /path/to/my-backend --tools claude
```

**Add only specific skills (useful as more workflows are added):**

```bash
npx --yes github:shayan1998/agentic-workflows --project . --tools claude --skills awf-bug-fix
```

### Keeping skills out of git in a shared repo

If you added skills to a team repository and don't want to commit them, append them to `.git/info/exclude` (local-only ignore, does not modify the team's `.gitignore`):

```text
.claude/skills/awf-*
.agents/skills/awf-*
.cursor/skills/awf-*
```

---

## OS-Specific Setup (macOS, Linux, Windows)

### macOS & Linux

- Uses standard directory **symlinks** when run from a local clone (`npm run link`).
- Uses **copy mode** automatically when run via `npx github:...`.
- Global directories resolve under `~` (`$HOME`).

```bash
# Quick check
node -v   # must be >= 18
npx --yes github:shayan1998/agentic-workflows --list
```

### Windows (PowerShell / CMD / Git Bash)

- Uses **NTFS directory junctions** when run from a local clone (`npm run link`), which works **without Administrator privileges or Developer Mode**.
- If a restricted environment still blocks junction creation (`EPERM`/`EACCES`), the installer automatically falls back to **copy mode**.
- Uses **copy mode** automatically when run via `npx github:...`.
- Global directories resolve under `%USERPROFILE%` (e.g. `C:\Users\<you>`).

**PowerShell example (install into a single project):**

```powershell
cd C:\code\my-backend
npx --yes github:shayan1998/agentic-workflows --project . --tools claude
```

**PowerShell example (clone & link globally):**

```powershell
git clone https://github.com/shayan1998/agentic-workflows.git
cd agentic-workflows
npm run link
```

---

## Target Paths (`config/targets.json`)

| Tool | macOS / Linux (Global) | Windows (Global) | Project-Level |
| :--- | :--- | :--- | :--- |
| Antigravity | `~/.gemini/config/skills` | `%USERPROFILE%\.gemini\config\skills` | `.agents/skills` |
| Codex | `~/.agents/skills` | `%USERPROFILE%\.agents\skills` | `.agents/skills` |
| Claude Code | `~/.claude/skills` | `%USERPROFILE%\.claude\skills` | `.claude/skills` |
| Cursor | `~/.cursor/skills` | `%USERPROFILE%\.cursor\skills` | `.cursor/skills` |

*(Antigravity and Codex share `.agents/skills` at the project level; the installer deduplicates them automatically.)*

---

## Uninstall / Remove

Uninstalling only removes symlinks/junctions pointing back to this repo and copies containing `.awf-managed.json`. Any unrelated skills you created yourself are left untouched.

```bash
# Remove globally (from a local clone)
npm run unlink

# Remove from a specific project & tool (via npx)
npx --yes github:shayan1998/agentic-workflows uninstall --project . --tools claude
```

---

## CLI Reference

```bash
awf [install|uninstall|list] [options]
```

| Flag | Description |
| :--- | :--- |
| `--tools <list\|all>` | Comma-separated tools: `antigravity,codex,claude,cursor` (default: `all`) |
| `--skills <list\|all>` | Comma-separated skill names (default: `all`). Installing always includes the `using-awf` router. |
| `--project <path>` | Target a single repository instead of global directories |
| `--copy` | Copy skill folders instead of symlinking/junctioning |
| `--symlink` | Force symlinks/junctions even inside `node_modules` |
| `--force` | Overwrite an existing unmanaged folder (with `--copy`) |
| `--unlink` / `--uninstall` | Remove skills installed by `agentic-workflows` |
| `--dry-run` | Print planned actions without changing files |
| `--list` | Print available skills and exit |
| `--help` | Show help |

---

## Design Principles

- **Self-contained skills:** Every relative link inside `SKILL.md` stays within `skills/<name>/` (no `../../` paths that break in symlinked or sandboxed hosts).
- **Capability-aware fallbacks:** Workflows check for Jira MCP, browser automation, and `glab`, and degrade gracefully to clear manual steps when unavailable.
- **Cost-aware model tiers:** Each phase declares an abstract tier (`fast`, `balanced`, `reasoning`) so hosts with subagent model routing avoid spending flagship reasoning models on mechanical tasks.
- **Human-in-the-loop gates:** Agents stop before editing code (to approve the approach and side effects) and before pushing or opening a Merge Request.

---

## Adding a New Workflow

1. Create `skills/awf-<name>/SKILL.md` with YAML frontmatter (`name` and `description`) and an **Explain Mode** section pointing to `./README.md`.
2. Create a concise `skills/awf-<name>/README.md` with a Mermaid flow diagram and phases/gates table (enforced by `npm run validate`).
3. Place templates, checklists, and long docs inside `skills/awf-<name>/references/` and link to them with `./references/...`.
4. Add a row for the new skill to the routing table in `skills/using-awf/SKILL.md` (and to its tie-breakers or lifecycle paths if relevant). `npm run validate` fails if the router doesn't mention every `awf-` skill.
5. Validate and link:
   ```bash
   npm run validate
   npm run link
   ```

No plugin manifest changes are needed: every agent discovers `skills/*/SKILL.md` automatically. `npm run validate` also checks that the generated plugin manifests are up to date.

---

## Releasing

Plugin manifests for every agent (`.claude-plugin/`, `.codex-plugin/`, `.agents/plugins/`, `.cursor-plugin/`, `.antigravity-plugin/`, `gemini-extension.json`) are **generated** from `package.json` and `config/plugin.json`. Never edit them by hand.

1. Bump `version` in `package.json` (and edit `config/plugin.json` if plugin metadata changed).
2. Regenerate the manifests:
   ```bash
   npm run build:manifests
   ```
3. Commit everything. CI fails if the committed manifests don't match the generator.

Claude Code users only receive an update when the version changes, so bump it on every release.

---

## Next Steps (Roadmap)

Planned workflows to build next (removed from this list once implemented):

- [ ] **`awf-add-tests`** — Write high-value unit/integration tests for uncovered files, modules, or diffs (focused on real behavior and edge cases, not brittle mocks).
- [ ] **`awf-flag-cleanup`** — Remove a rolled-out or dead feature flag (e.g., GrowthBook) and its dead branch across code, tests, and config, then open a clean `chore/` MR.
- [ ] **`awf-release-notes`** — Generate both a technical changelog (migrations, env vars, breaking changes, flags) and a concise stakeholder summary between two tags or branches.
- [ ] **`awf-audit-perf`** — Read-only performance audit (LCP/CWV via Chrome DevTools, bundle size, renders, waterfalls, N+1 queries) ranked by impact vs. effort.
- [ ] **`awf-audit-security`** — Read-only targeted security audit (auth/permissions, XSS/injection, secrets/PII in logs, `npm audit` / risky dependencies).
- [ ] **`awf-upgrade`** — Safe dependency or framework upgrade (review breaking changes, update, fix breakages, verify build/tests/UI, open MR).
- [ ] **`awf-doc`** — Generate or update concise, accurate documentation (READMEs, module docs, API/usage guides) directly from the codebase.

## License

[MIT](./LICENSE)
