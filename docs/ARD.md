# NodeKit — Agent Requirement Document

**Decision:** Give application builders a repeatable path from intent to a reviewable proposed artifact. The factory scaffolds apps; it is not itself a running production agent. **Status:** code-backed discovery draft with source inspection only; deployment and adapter parity require separate proof. [Anthropic FDE method](https://claude.com/resources/articles/how-anthropics-engineers-turn-ideas-into-ai-agents)

## Problem and current workflow
A founder and coding agent can get to a plausible prototype before agreeing what outcome the workflow should produce or who may change the saved result. Manual baseline: write the brief, install framework pieces, design a workflow, build approval and check storage consistency, then rerun acceptance in a fresh clone. Establish time to first runnable app, percentage of visible outputs accepted without rework, number of canonical-write errors, and rebuild cost on representative projects; the manual baseline has not been measured here. A simple app with no changes requiring review should use a smaller scaffold or directly write the workflow.

## Scope and interaction
- **Factory entry:** `node src/cli.mjs create ./my-app --brief "..."`. Inputs: explicit target, outcome brief and selected options. Outputs: generated files, definition, local runtime and tests. A seed is not discovery or domain correctness.
- **Generated workflow:** human states outcome, agent/fixtures prepare a proposal, human accepts or rejects, and the system verifies/export results. Reference lookup and optional MCP are separate entry points, not required by the default flow.
- Keep generation, compile, policy and state transitions deterministic. Treat any configured model as a proposal generator. No factory-triggered hosted deployment, production credentials, arbitrary canonical writes, or automatic adoption of generated content without review.

## Current architecture and review workflow

```mermaid
flowchart LR
  A["Builder brief and path"] --> B["CLI dispatch"]
  B --> C["Scaffold and compile definition"]
  C --> D["Generated app source and config"]
  D --> E["Deterministic demo, tests or web entry"]
  E --> F["Proposal and review artifacts"]
```

```mermaid
flowchart TD
  A["Open case with baseline artifact"] --> B["Prepare versioned proposal"]
  B --> C{"Reviewer decision"}
  C -->|Reject| D["Keep canonical version and revise"]
  D --> B
  C -->|Accept and eligible| E["Commit approved change and receipt"]
  C -->|Stale or ineligible| F["Refuse mutation and show reason"]
  E --> G["Verify and export"]
```

[CLI](../src/cli.mjs) · [Scaffold implementation](../src/lib/scaffold.mjs) · [Caseflow](../src/lib/caseflow.mjs) · [Generated demo workflow](../templates/base/agent/workflow.mjs) · [Factory-to-app walkthrough](START_HERE.md)

## Authority, governance and failures
Create only in the builder-selected workspace; follow collision checks instead of overwriting existing user edits. The generated runtime owns authority: bind a decision to the proposal and version it evaluated. Reject stale or unauthorized changes without replacing the previously approved artifact. Log provenance sufficient to replay the decision, without logging secrets. Do not send a brief to an external provider unless the builder enabled the specific integration and approved egress and cost; review auth, tenancy, backend and export independently for each production consumer.

## Acceptance and evaluation
| Check | Evidence path | Proposed acceptance |
|---|---|---|
| Factory | `npm test`, tests under [test](../test) | Fresh directory and no-key workflow smoke work; collision does not overwrite |
| Generated workflow | Generated `npm run demo`, `npm run check`, `npm run eval`, `npm run proof` following generated instructions | Rejected and stale proposals leave canonical state intact; approved receipt identifies accepted change |
| Reopened product result | Proposed independent read of exported artifact from actual web workflow | Exact expected bytes or canonical values and intended approval history |
| Real comparison | Same briefs through manual starter and NodeKit, with blind review | Zero approval bypass in holdout; agree latency, time saved and quality thresholds before release |

Check in set-up and proof receipts where safe, with build hashes and explicit skipped/unconfigured state. Do not infer managed/browser proof from local output alone.

## Rollout and ownership
Maintainer owns scaffold defaults and compatibility; adopting app owner owns product acceptance and protected data; reviewer owns approval outcomes and signs off on real user-path evidence. Proposed: deterministic fresh app → isolated pilot → scoped production shadow → release review. Stop writes and return to the last approved artifact on misapplied changes. Confirm adapter persistence, auth mapping, portable local dependencies, provider price, and operator evidence before claiming readiness. Named approvers, quantitative targets and dates are TBD.
