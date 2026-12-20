---
name: using-awf
description: >-
  Master router for the awf- workflow skills. Use at the start of a session
  (or when AGENTS.md, CLAUDE.md, or the user says to use using-awf) so every
  later task is routed to the right awf- workflow without the user needing to
  know each skill's name or use case. Detects the task type (explore, design, ADR,
  ticket, bug report, feature, bug fix, hotfix, refactor, PR review, PR
  resolve), hands off to the matching awf- skill by name, suggests the next
  step in the lifecycle, and degrades gracefully when a skill is not
  installed. Also use when the user asks which awf skill to use, what
  using-awf does, or how the awf workflows fit together.
---

# AWF Router (`using-awf`)

Invoke once per session. From then on, for every user task, decide whether an `awf-` workflow fits and, if one does, hand off to it.

## Explain Mode (Preview Only)

If the user asks **what this skill does**, **how the awf workflows fit together**, or **which skill to use** (without giving an actual task):
- Read [README.md](./README.md) and display its summary, Mermaid flow diagram, and routing overview directly in chat.
- Do **not** start any workflow.
- End with a short one-line prompt asking what they want to work on.

## Core Rules

1. **Stay active for the whole session.** Check every new task against the routing table below, not just the first one.
2. **Route only clear matches.** Trivial work gets **no workflow**: a typo, a one-line tweak, a quick question, running a command, or a follow-up inside a workflow that's already running. Handle those normally. If you're unsure, it isn't a match.
3. **Hand off immediately.** Don't ask "shall I?". Every `awf-` skill has its own human gates. Announce in one line, then invoke the skill:
   > Using `awf-bug-fix` because you gave a ticket and asked to fix it.
4. **Refer to skills by name only.** Invoke them through the host's skill mechanism (e.g. the Skill tool, `/awf-name`, or "use awf-name"). Never read or link sibling skill folders by path. They may live in a different directory, or not exist at all. When awf is installed as a plugin, skills may be listed with a namespace (e.g. `agentic-workflows:awf-bug-fix`). That is the same skill.
5. **Never block on a missing skill.** See [Missing-skill fallback](#missing-skill-fallback).
6. **Don't chain automatically.** When a workflow finishes, *suggest* the next skill on its path in one line and let the user decide.
7. **Ask the user only when two routes are equally plausible and the choice changes the work.** Ask one short question that names both options, e.g. "Report it first (`awf-bug-reporter`) or fix it now (`awf-bug-fix`)?"
8. **Language:** Respond in **English** unless the user explicitly requests another language.

## Routing Table

| User says / has… | Route to | Usual next step |
| :--- | :--- | :--- |
| "How does X work?", an unfamiliar repo, module, or legacy feature, onboarding, "map this codebase" | `awf-explore` | `awf-rfc`, `awf-task-generator`, or `awf-refactor` |
| A big or cross-cutting decision, "compare options", architecture or migration choice, "write an RFC/tech spec" | `awf-rfc` | `awf-adr` (to record the outcome), then `awf-task-generator` |
| A decision that's already made and needs recording, "write/document an ADR", set up an `adr/` or `decisions/` directory, pick an ADR template, supersede an old ADR | `awf-adr` | `awf-task-generator` |
| An idea or requirement to turn into a ticket, "write a story/task", AC/DoD/estimate wanted | `awf-task-generator` | `awf-feature` |
| A suspected bug to investigate and **report** (not fix yet), "write a bug ticket", repro steps wanted | `awf-bug-reporter` | `awf-bug-fix` |
| Build or change a feature from an idea, spec, or ticket | `awf-feature` | `awf-pr-review` |
| Fix a (non-urgent) bug or bug ticket, "investigate and fix" | `awf-bug-fix` | `awf-pr-review` |
| **Production** is broken or there's an urgent incident, "hotfix", users affected right now | `awf-hotfix` | `awf-pr-review` (plus the backport) |
| Clean up, restructure, decouple, or simplify code **without changing behavior** | `awf-refactor` | `awf-pr-review` |
| Review an MR/PR (URL, `!ID`, or "review my branch"), usually someone else's or before requesting review | `awf-pr-review` | `awf-pr-resolve` (author side) |
| An MR/PR with unresolved comments, merge conflicts, or failing CI to get merge-ready | `awf-pr-resolve` | `awf-pr-review` (re-review) or merge |

### Tie-breakers

- **Production incident vs. bug:** urgent and in prod → `awf-hotfix`. Otherwise → `awf-bug-fix`.
- **Report vs. fix:** the user wants a ticket or an investigation only → `awf-bug-reporter`. They want it fixed → `awf-bug-fix`, which does its own intake.
- **Vague idea:** the user doesn't know the codebase area yet → `awf-explore`. They know the area but a significant design choice is open → `awf-rfc`. The scope is clear → `awf-task-generator` (for a ticket) or `awf-feature` (to build now).
- **RFC vs. ADR:** options are still being weighed → `awf-rfc`. The decision is made and needs a lasting record → `awf-adr`.
- **Feature vs. refactor:** observable behavior changes → `awf-feature`. Behavior stays identical → `awf-refactor`.
- **Review vs. resolve:** the user is giving feedback on a PR → `awf-pr-review`. The user is the author addressing feedback, conflicts, or CI → `awf-pr-resolve`.

## Lifecycle Paths

- **Feature path:** `awf-explore` → `awf-rfc` *(→ `awf-adr`)* → `awf-task-generator` → `awf-feature` → `awf-pr-review` ↔ `awf-pr-resolve`
- **Bug / incident path:** `awf-bug-reporter` → `awf-bug-fix` *(or `awf-hotfix` for prod)* → `awf-pr-review` ↔ `awf-pr-resolve`
- **Maintenance path:** `awf-explore` → `awf-refactor` → `awf-pr-review` ↔ `awf-pr-resolve`

Entering mid-path is normal. Steps can be skipped (e.g. go straight to `awf-feature` when the ticket already exists).

## Missing-Skill Fallback

If the routed skill isn't available in this host (it isn't in the skill list under its plain or namespaced name, or invoking it fails):
1. Say so in one line and give the install command. If awf was installed as a plugin, all skills ship together, so suggest updating the plugin instead:
   > `awf-bug-fix` isn't installed. Install it with `npx --yes github:shayan1998/agentic-workflows --skills awf-bug-fix`. Continuing without it.
2. **Continue the task** with normal behavior, keeping the spirit of that workflow: stop for approval before editing code and before pushing or opening an MR.
3. Don't retry or mention the missing skill again this session unless the user asks.
