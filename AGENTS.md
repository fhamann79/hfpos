# HFPOS — Repository-wide AI-Native Agent Policy

This file is the root policy for every AI agent and human contributor working in this monorepo.
Nested `AGENTS.md` files may add stricter area-specific rules, but they MUST NOT weaken this policy.

## 1. Source of truth

- `main` is the only repository source of truth.
- Before starting a ticket, verify the current `main` SHA, open PRs/issues, relevant CI state, and the code that actually exists.
- Never infer the next implementation only from an old roadmap, chat, prompt, or previous branch.
- One ticket = one branch = one PR unless the ticket explicitly defines a dependency chain.
- Corrections discovered during review stay in the same ticket branch/PR.

## 2. Mandatory lifecycle

Every change follows this order:

1. **Reconcile**: inspect current `main` and repository state.
2. **Propose and approve**: propose a coherent development group from real product gaps; wait for Fernando's approval before creating tickets or starting a new functional group. Explicit approval of a scoped standalone ticket also satisfies this gate.
3. **Ticket and plan**: materialize only approved tickets with acceptance criteria, dependencies, ownership, invariants, non-goals, risk and validation plan.
4. **Implement**: use an isolated branch/worktree; keep scope limited to the ticket.
5. **Self-check**: run the tests/checks appropriate to the declared risk.
6. **PR**: provide evidence using the repository PR template. Implementers do not merge.
7. **Independent review**: a reviewer that did not author the implementation inspects the diff, architecture, tenant isolation, concurrency, SQL/data behavior, security and tests as applicable.
8. **CI**: all required automated checks must be green.
9. **Human gate**: complete any required human acceptance of demonstrated evidence and any hands-on human smoke explicitly required by section 4; explicitly schedule eligible consolidated cycle validation.
10. **Conditional merge**: the coordinator may merge an approved ticket only after every condition below is evidenced; otherwise stop at the applicable human gate.
11. **Post-merge**: verify GitHub merge and new `main` SHA/CI, reconcile remaining group PRs and validate their effective diffs proportionally on exact new HEADs. Continue the integration loop automatically; no `MERGEADO` prompt is needed.
12. **Cycle closure**: verify final `main` and integration, obtain required cycle acceptance, clean only obsolete resources that no remaining front needs, then return to DISCOVER and propose the next group. Do not start it without approval.

A green CI run is necessary but never sufficient to merge. Authority comes from Fernando's approved scope and the policy already integrated in `main`, not a proposed policy in a ticket branch. A PR changing merge authority follows the policy on its base `main`; it MUST NOT grant itself new authority. The PR introducing conditional merge therefore ends at **LISTO. HAZ MERGE MANUAL #<PR>**. Only after Fernando's merge is verified in `main` does this delegation apply to later cycles.

When acting as orchestrator, Codex owns discovery, proposal, internal ticket prompts/delegation, dependency and collision analysis, validation, independent review, CI and the entire merge loop. Fernando approves **what**; Codex coordinates **how**, without asking Fernando to copy prompts between agents. The coordinator is not the default feature implementer or a silent additional writer; an approved operating-policy update may be authored by the coordinator itself.

Human gates are scope approval, ambiguous functional/material decisions, required acceptance of pre-merge or cycle evidence (including hands-on smoke only when section 4 requires it), and separately authorized R4 operations. Do not ask for ceremonial merges when conditional authority applies. Stop only the affected front on a material conflict; independent fronts may continue. Report unrelated findings for later prioritization, not opportunistic fixes or unapproved tickets.

### Conditional merge gate

The coordinator, never the implementer acting as its own reviewer, may execute a merge only when ALL are true:

- Fernando approved the ticket's actual scope; no scope expansion or functional decision remains pending.
- The final published HEAD has required CI green and independent review with **BLOCKER=0 / MAJOR=0**; review/evidence covers that exact effective change and its current integration base.
- There is no material conflict, unexplained interaction or unresolved doubt, and any required **pre-merge** human validation has been accepted by Fernando for the relevant change.
- The merge crosses no pending critical safety barrier; eligible consolidated cycle smoke is explicitly justified by coordinator and independent reviewer, scheduled and still recorded as pending acceptance.
- It is not R4 and uses no real business data, production infrastructure operations, secrets, certificates or real SRI. A code merge is not deployment authorization.
- Immediately before merge, recheck HEAD/base and gates. Bind the merge request to the verified HEAD and honor GitHub required checks/rules (including merge-queue checks when configured). Never bypass protections, use an admin override or arm unattended auto-merge before gates are complete. If safe execution cannot be demonstrated, stop.

For actual changes to critical semantics or material doubt, say **VALIDACION HUMANA PRE-MERGE REQUERIDA**, give concrete steps and wait for **VALIDADO OK**. For eligible evidence-based technical-platform exceptions under section 4, request explicit human acceptance of the agent's report instead of Fernando executing the smoke. Then recheck all remaining conditions; that reply alone is not sufficient. Explicit human restrictions such as `NO MERGE` always take precedence. R4 always requires Fernando's explicit, scoped human authorization; an agent may operate as his delegated executor only under section 4's supervised R4 procedure, never as an unattended self-authorized deployment.

## 3. Parallel agents and worktrees

The default is to parallelize independent work, not shared mutable work.

- Each implementation agent gets its own ticket, branch and worktree.
- Two writing agents MUST NOT work in the same worktree.
- Two writing agents MUST NOT edit overlapping files unless the ticket explicitly defines ownership boundaries and an integration order.
- Analysis/research/review agents may run in parallel because they are read-only.
- For one large ticket, prefer one writing implementer plus parallel read-only specialists (security, SQL/concurrency, frontend UX, tests) rather than multiple writers on the same files.
- Parallel tickets must declare dependencies. If ticket B depends on unmerged ticket A, B either waits or branches from A and declares the dependency explicitly; it must not pretend to be independently based on `main`.
- The orchestrator is responsible for detecting conflicting paths, duplicated work and stale bases before dispatching agents.

Usual active writing range: **2–3**, not a quota. The dependency graph and collision analysis determine the safe number; use one implementer for tightly coupled work.

## 4. Risk matrix

Declare one level in every development ticket and PR. The automated governance check may raise the minimum level based on modified paths.

### Proportional fast path

Validation follows real risk and the effective diff: maximize safety per unit of time/token, not check count. **Do not repeat a demonstrated test/review when its relevant code and integration assumptions have not changed.** Reuse prior evidence with its original SHA/scope and explain equivalence; never claim old CI as CI for a new HEAD. Required CI must still be green on the final published HEAD, without disabling required jobs.

- During implementation, use focused tests for feedback. A full relevant suite already run by final CI need not also run locally unless needed for diagnosis or a concrete risk.
- Frontend-only: relevant frontend tests, build, runtime audit when applicable and CI. No local backend/PostgreSQL/EF/recovery unless a real dependency or interaction justifies it.
- Backend read-only/reporting/export: pertinent backend tests and CI; no full frontend suite unless a shared contract/interaction changes.
- PostgreSQL, EF/model/migrations, concurrency and Containers/recovery are required when the effective persistence, integration or operational risk warrants them, not by ceremony. Automatically required CI is never waived.
- Actual changes to critical money/transactions, mutable stock, locking/idempotency, auth/RBAC/session, tenancy, migrations/data repair, SRI lifecycle and privileged operations retain deep proportional validation and pre-merge human barriers. A platform/toolchain upgrade that touches their runtime without changing their business semantics follows the evidence-based exception below only if its strict conditions are met.
- Keep conservative path-derived R3 and required human validation, but justify read-only/output/UX fast paths from the effective diff; a path alone does not mandate a full transactional audit. See the timing rules below.
- Batch BLOCKER/MAJOR corrections. Review a focused correction's delta plus integration impact; do not restart an already demonstrated full functional review or review the review without new material risk.

### R0 — documentation / non-executable metadata

Examples: explanatory docs with no workflow/runtime effect.

Minimum validation:
- diff/scope review;
- syntax/link sanity when relevant.

### R1 — low-risk isolated behavior

Examples: isolated UI presentation, tests, developer tooling that cannot change acceptance/production behavior.

Minimum validation:
- targeted automated tests;
- build/lint/type checks for the affected area;
- manual UX check when visual behavior changed.

### R2 — application or CI behavior

Examples: API/application behavior, frontend business flows, CI/governance, reporting behavior without critical transactional state changes.

Minimum validation:
- affected automated tests plus regression coverage;
- full relevant build/test job;
- independent review;
- manual functional validation when user-visible behavior changed.

### R3 — critical transactional/security/data behavior

Examples: migrations/model changes, authentication/authorization, tenant isolation, money, inventory, purchases, sales, cash, credit notes, concurrency/locking, transaction boundaries, SRI document lifecycle.

Minimum validation:
- focused unit/integration tests and regression tests;
- PostgreSQL-backed tests when persistence semantics matter;
- concurrency/idempotency tests when applicable;
- migration/model verification when applicable;
- independent architecture/security/data review;
- human acceptance of evidence with timing determined by the rules below; changes to critical semantics require hands-on human smoke before merge unless independently demonstrated to need no human interaction under an explicitly approved, integrated policy.

### Human validation timing

- **Merge-blocking**: require hands-on human smoke before merge when the effective change actually alters critical semantics: money/transactions, stock/purchase/sale/cash mutations, concurrency/locking/idempotency, auth/RBAC/session, tenant isolation, migrations/data repair, SRI lifecycle or privileged operations. Consolidation must not defer this safety barrier.
- **Consolidated cycle validation**: compatible UX, read-only queries, pagination, search, reporting/export and non-destructive interactions may share one smoke, including after the individual merges, only when technical tests, independent review and exact-HEAD CI are sufficient. The coordinator and independent reviewer must explicitly justify in the PR why no merge-blocking human barrier remains, list scope/steps and record Fernando's pending cycle acceptance. The category alone is not an exemption; security or critical semantics still use pre-merge validation.
- Keep the declared/path-derived risk unchanged. A conservative R3 caused by paths may use consolidated smoke only if the effective diff changes no critical semantics and the above justification is evidenced. R3 still declares human validation required; it does not become R2 to avoid checks.
- **Evidence-based technical-platform exception (R3)**: for a runtime/SDK/framework/provider/container migration that makes **no deliberate business, API, database schema/migration, auth-policy or SRI-lifecycle changes**, the coordinator may replace Fernando's hands-on pre-merge smoke with an **agent-executed synthetic end-to-end laboratory run** plus Fernando's explicit acceptance of its report. Requirements: isolate disposable PostgreSQL and fake fiscal endpoints, cover representative login, purchase, sale/cash, stock/totals and simulated XML/PDF as relevant, preserve all original automated CI/Containers/governance checks on the exact HEAD, obtain independent B0/M0 review including coverage limitations, and document residual risks. Fernando must not be asked to repeat the walkthrough; his acceptance is a decision, not a claim that he personally ran the tests. No exception if material runtime behavioral regressions or coverage gaps remain, or if the effective diff changes critical semantics; then require human pre-merge smoke. This does **not** authorize merging PRs marked `NO MERGE`, nor any R4 operation. The R3 PR template's `Validación manual: Requerida: SI` continues to mean **human evidence-acceptance gate**; report explicitly that the physical smoke is agent-executed, not human-executed.
- If there is material doubt, use hands-on pre-merge validation. A controlled temporary integration of compatible HEADs may support one consolidated **pre-merge** smoke; it is not a merge to `main` or authorization for R4.

### R4 — real-world destructive or privileged operation

Examples: production deployment/change, real database mutation, real SRI submission, real certificates/keys, secret rotation, irreversible data repair.

Rules:
- R4 requires a separate approved runbook, backup and recovery plan, explicit human authorization of the exact operation, and enforceable preflight/STOP gates. A PR merge, CI pass, broad agent permission or access to credentials is NOT R4 authorization.
- **Delegated execution is allowed, not unilateral autonomy**: after Fernando explicitly authorizes a named R4 window and scope, Codex operating in his trusted local environment MAY directly run the approved SSH/deployment commands as the delegated operator, including the one-shot approved migrator, without passing routine commands back to Fernando. This does not authorize unrelated changes, unattended future deployments or retries after an uncertain result.
- Keep required human decisions where the runbook demands them, especially opening public ingress, accepting a materially changed plan, or resolving uncertain fiscal/database effects. Codex should own routine diagnostics and verified corrections within the granted scope; do not convert every failed guard into a manual terminal chore for Fernando.
- Use local OS credential custody (SSH agent or interactive credential entry) and the minimum necessary privileges. Never ask for private keys, passwords, certificates, production data or connection strings in ChatGPT/Codex prompts, GitHub issues, commits, logs, CI or agent sandboxes. Do not bypass host-enforced tool approvals or claim access not granted.
- Maintain SRI quiescence, multi-tenant isolation, verified offsite backup, EF one-shot execution, release digest pinning and safe reconciliation/STOP semantics. An operator monitor must actually cover both public IP families using a capable observer, not assume a Windows IPv6 route exists. No blind retries, destructive restore or EF Down.
- When a real host, tool, policy or network limitation prevents delegated access, report the precise blocker and a narrowly scoped authorization/access step; do not claim production was changed or deploy via an unverified alternative. Passing synthetic CI does not prove a production preflight: independently verify the actual SSH path, both exposed IP families, and the pre-cutover backup before any real mutation.
- This policy amendment itself cannot self-authorize a PR merge. Apply the policy integrated in `main` before starting an agent-executed R4.

#### Release preparation and supervised execution (#201)

- Start deployment and recovery preparation with each release, in parallel
  with its changes. Identify the delta from the **effective production
  combination**. PRs affecting migrations, workers, dependencies, images,
  permissions, configuration or infrastructure must record the operational
  impact. Before seeking publication or cutover approval, bind the candidate
  to its exact source and document the runbook, STOP conditions, recovery,
  and proportionate synthetic evidence for the full operational sequence.
- Execute approved R4 operations through **direct, sequential, supervised
  commands** in Fernando's trusted local environment. Do not reuse, adapt
  or create a deployment launcher or unattended orchestrator. Prefer
  proven standard mechanisms from the
  [deployment runbook](docs/deployment-runbook.md#operacion-supervisada-201),
  with Git Bash on Windows, a temporary SSH agent and an attached tmux
  session as the preferred supervised path. Start the agent in the local
  execution context that will use it. Verify socket access there before and
  after Fernando unlocks the key in his visible terminal. Verify host identity,
  disable agent forwarding and reuse the same bounded authentication and
  observed session only within the authorized window. On socket failure,
  disconnection or uncertain execution, stop, reconcile and follow the runbook
  before continuing. Close the session and its temporary credentials deliberately.
- Reuse evidence while its assumptions remain valid and adapt checks to the
  actual delta. Avoid duplicate authentication, tests and manual work;
  minimize window time and token use without weakening safety. A synthetic
  rehearsal does not replace live read-only preflight. Treat relevant
  missing evidence, changed assumptions or uncertain results as STOP;
  reconcile before any retry or rollback.
- Preserve applicable R4 gates: explicit scoped authorization, verified
  offsite backup and shared maintenance lock, containment/quiescence,
  pinned artifacts, one authorized migration attempt only when needed,
  private validation, and separate explicit authorization to reopen.
  Neither RC15's backend-only procedure nor prior authorization also
  authorizes the next release, migration, restore or production change.

## 5. Non-negotiable HFPOS invariants

Whenever relevant, reviewers and implementers must explicitly reason about these invariants:

- tenant isolation by `CompanyId` and the operational establishment/emission-point context;
- authorization is enforced server-side, never only in the UI;
- controllers stay thin and business logic remains in the backend service/core boundaries defined by the nested backend policy;
- transaction, locking and idempotency semantics protect money, stock, purchases, sales, cash and electronic documents;
- SQL/query behavior must be evaluated for correctness and avoid accidental N+1 or unbounded reads;
- migrations and the EF model remain consistent;
- user-visible frontend flows preserve strict typing and permission behavior;
- no secret, certificate, real taxpayer data or production connection string is committed.

## 6. Databases, migrations, SRI and secrets

- Agents MUST NOT run raw `dotnet ef database update` against Fernando's persistent Development database or any shared/production database. The only production exception is execution of the explicitly approved, version-pinned one-shot migration container as part of a human-authorized R4 runbook, with verified backup, single-attempt semantics and post-run reconciliation.
- Migration validation may use disposable/ephemeral databases created specifically for tests/CI.
- Never call real SRI services from automated tests or agent sandboxes.
- Never use real signing certificates or private keys in tests, prompts, commits, logs or artifacts.
- Use synthetic test data only.
- Never commit secrets. Test-only credentials must be obviously non-production and scoped to ephemeral CI/test environments.

## 7. Pull request discipline

Every PR must:

- use a ticket-prefixed title such as `DEV-001`, `BE-FE-512`, `BE-513`, or `FE-514`;
- identify the issue/ticket and base SHA used to start the work;
- declare risk level and protected invariants;
- state scope and non-goals;
- list migrations and contract/API changes explicitly;
- report exact tests/checks executed and their result;
- state what requires manual validation, its pre-merge or consolidated timing, justification and pending human acceptance; evidence conditional merge eligibility or the remaining human gate;
- state whether real environments/data/SRI/certificates were used (the expected answer for autonomous work is `NO`);
- record independent-review findings/blockers;
- finish with an explicit merge state. AI-authored PRs start as `PENDIENTE`.

Agents MUST NOT invent Fernando's approval/acceptance or mark `AUTORIZADO_POR_FERNANDO` on his behalf. Conditional execution is delegated by this policy plus approved scope and evidenced gates, not an editable PR-body approval flag. Keep `PENDIENTE` until actual integration, then record the real merge and acceptance state.

## 8. Review severity

Independent reviewers classify findings as:

- **BLOCKER**: data loss/corruption, tenant leak, authorization bypass, wrong money/stock/cash semantics, unsafe migration, real secret exposure, broken required CI, or another correctness/security issue that forbids merge.
- **MAJOR**: important defect or regression risk requiring correction before merge.
- **MINOR**: non-blocking quality/maintainability improvement.
- **NIT**: optional style/detail.

Only BLOCKER and MAJOR findings block readiness, unless the ticket defines a stricter bar.

## 9. Readiness and cycle acceptance

- **PR READY TO MERGE**: acceptance criteria have technical evidence; required tests/builds and independent review are complete; evidence covers the final effective change and required CI is green on its exact published HEAD; no unresolved BLOCKER/MAJOR remains; merge-blocking human validation is complete. Any eligible consolidated validation is explicitly justified and scheduled. The coordinator merges only if the conditional gate is fully satisfied.
- **MERGED — AWAITING CYCLE ACCEPTANCE**: the PR is integrated, but its declared consolidated human validation remains pending. Do not call the ticket/cycle DONE.
- **CYCLE FUNCTIONALLY ACCEPTED**: final `main`, integrated PRs and required CI are verified, all required human validation is complete and Fernando has accepted the cycle (for example, `VALIDADO OK`). If no human smoke applies, record why, the approved scope and actual integration evidence; do not invent a smoke result or request acceptance that adds no information.
- Cleanup is safe only for merged, integrated, clean obsolete branches/worktrees and owned test resources that no remaining front depends on. Preserve uncommitted/preexisting local work. Cleanup is not permission to discard data. After closure, return to DISCOVER; proposing the next group does not authorize implementation.

## 10. Area policies

Before editing an area, also read its nested policy:

- Backend: `backend/Pos.Backend.Api/Pos.Backend.Api/AGENTS.md`
- Frontend: `frontend/pos-frontend/AGENTS.md`

When rules conflict, the safer/stricter rule wins.
