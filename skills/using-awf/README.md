# `using-awf`

Master router for the `awf-` workflows. Invoke it once per session, yourself or from `AGENTS.md`. After that, every task you describe gets routed to the right `awf-` skill, so you don't need to know each skill's name or use case. Small tasks get no workflow, and a missing skill never blocks you.

## Flow

```mermaid
flowchart TD
    Start(["Session starts: using-awf invoked"]) --> Task["User describes a task"]
    Task --> Match{"Clear match in routing table?"}
    Match -- "No (trivial / question)" --> Normal["Handle normally, no workflow"]
    Match -- "Two equally plausible" --> Ask["Ask one short question"] --> Installed
    Match -- Yes --> Installed{"Skill installed?"}
    Installed -- Yes --> Handoff["Announce 'Using awf-x because ...' and invoke it"]
    Installed -- No --> Fallback["One line: not installed + install command, continue normally"]
    Handoff --> Next["When done: suggest next skill on the lifecycle path"]
    Normal --> Task
    Fallback --> Task
    Next --> Task
```

## Routing at a Glance

| Intent | Skill |
| :--- | :--- |
| Understand code | `awf-explore` |
| Big design decision | `awf-rfc` |
| Record a decision (ADR) | `awf-adr` |
| Idea → ticket | `awf-task-generator` |
| Investigate & report a bug | `awf-bug-reporter` |
| Build a feature | `awf-feature` |
| Fix a bug | `awf-bug-fix` |
| Production incident | `awf-hotfix` |
| Behavior-preserving cleanup | `awf-refactor` |
| Review an MR/PR | `awf-pr-review` |
| Address MR/PR feedback, conflicts, CI | `awf-pr-resolve` |

## Usage

Add one line to your project's `AGENTS.md` (or `CLAUDE.md`) so every session starts routed:

```markdown
At the start of every session, invoke the `using-awf` skill and follow it.
```

Or invoke it by hand:

```text
Use using-awf
# then just describe your task, e.g.
The cart total shows NaN when the last item is removed, PROJ-142

# Preview how routing works without starting anything
What does using-awf do?
```
