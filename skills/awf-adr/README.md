# `awf-adr`

Lightweight workflow for creating and maintaining **Architecture Decision Records (ADRs)**: short documents that capture an important decision, its context, and its consequences. Checks whether the decision needs an ADR, follows the repo's existing ADR conventions (or sets up `decisions/` / `adr/`), picks a template (Nygard by default, plus MADR, Tyree & Akerman, ITD, and others), and handles supersession instead of silent edits.

*(Pairs well with `awf-rfc`: once an RFC is approved, record the final choice as an ADR.)*

## Flow

```mermaid
flowchart TD
    Start(["Architecture decision to record"]) --> S1{"1. Deserves an ADR?"}
    S1 -- No --> Skip(["Explain why; suggest lighter docs"])
    S1 -- Yes --> S2["2. Find or create ADR directory and conventions"]
    S2 --> S3["3. Name the file (imperative, kebab-case, optional number)"]
    S3 --> S4["4. Pick a template (default: Nygard)"]
    S4 --> S5["5. Write context, decision, consequences, status"]
    S5 --> Sup{"Replaces an older ADR?"}
    Sup -- Yes --> S6["6. Mark old ADR superseded and link both ways"]
    Sup -- No --> Done(["ADR saved in repo"])
    S6 --> Done
```

## Steps at a Glance

| Step | What Happens | Human Input |
| :--- | :--- | :--- |
| **1. Significance check** | Decides whether the decision is significant enough to need an ADR. | Asked if unsure |
| **2. Directory** | Finds an existing `adr/` / `decisions/` convention or proposes one. | Confirm location if none exists |
| **3. File name** | Imperative, lowercase, kebab-case `.md`, numbered if the repo numbers ADRs. | — |
| **4. Template** | Chooses from [templates](./references/templates.md) based on the shape of the decision. | Preference asked |
| **5. Write** | Fills in the sections following the [writing guide](./references/writing-guide.md): one decision, real forces, both sides of the consequences, a date, and a status. | Review draft |
| **6. Supersede** | Adds the new ADR and marks the old one `Superseded by …`, never editing it silently. | — |
| **7. PR wiring (optional)** | Mentions ADR Guard / Decision Guardian only if asked. | — |

## Usage

```text
# Record a decision
Use awf-adr to write an ADR for choosing PostgreSQL over MongoDB.

# Supersede an old decision
Use awf-adr: we're replacing REST polling with WebSockets; supersede the old ADR.

# Preview the flow in chat without starting a run
What does awf-adr do?
```
