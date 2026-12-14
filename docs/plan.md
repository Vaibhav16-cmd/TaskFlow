# Plan

I planned to get the screens and business rules working with mock data first. With AI assistance, I then built the Atlas-backed API, connected the frontend and verified the live workflows before hosting. I put authentication and project access ahead of server-side task writes so lifecycle, assignment and history could use the same permissions. The ten required features came first.

## Sessions and time

| Session | Work completed | Original estimate | Recorded effort |
|---|---|---|---|
| Planning, shell and mock workflows (through Phase 7) | Agreement on lifecycle and overdue rules, then navigation, dashboards, projects, tasks, search, bulk updates and alerts. | About 5 h 45 min across the detailed entries | About 4 h 10 min in the earlier plan |
| Backend foundations (Phases 8–10) | Models, isolated integration fixtures, JWT and roles, project API, then task lifecycle and timeline transactions. | 3 h across three detailed entries | About 2 h 25 min in the earlier plan |
| Remaining API and live frontend (Phases 11–13) | Discovery, bulk and CSV, dashboard and alerts, then frontend integration. | About 1 h 30 min–2 h combined | Active time unavailable, including the Antigravity-to-Codex handover |
| End-to-end, hosting and final review (Phases 14–16A) | Disposable browser write checks, deployment preparation, manual hosting, read-only hosted smoke and the first documentation audit. | About 2–3 h for the original verification/deployment/docs session | Active time unavailable, including hosting and submission work |
| Final audit and corrections (Phases 16B–16D) | Technical audit, confirmed fixes and regression verification, local code commit, then submission document review. | No separate estimate recorded | Active time unavailable |

I estimate **approximately 15–20 hours** of total active development. The earlier phase estimates add up to **about 6 h 35 min** through Phase 10 and are included in the total. I did not measure individual durations after Phase 10. The original assessment guide was about 12 hours. [Earlier timing records](https://github.com/Vaibhav16-cmd/TaskFlow/blob/2e238a5/docs/plan.md)

## What I reviewed

I reviewed the proposed React and Vite plan before starting the frontend. I manually checked the Phase 5 task workflows before asking for the pre-commit audit. I confirmed the Atlas network access update so the isolated task tests could resume. The hosted demo was configured separately, and I reviewed the technical audit before approving the Phase 16C fixes and committing them locally. [Prompts, reviews and corrections](ai-prompts.md)

## Where work took longer

- An Atlas fixture reset failed with code 8000 and left the runner open. I switched to targeted fixture cleanup and ensured connections close on failure. The original failure is recorded in the Phase 8 development notes.
- Atlas connectivity interrupted later test runs. Phase 11 also resumed in Codex after Antigravity's quota ran out. The later verification runs kept database writes isolated.
- The browser checks found a protected-route redirect bug. I switched to a single navigation after login, then replayed the exact protected URL and refresh.
- During deployment preparation, the Atlas ping hit TLS alert 80. The later hosted readiness check succeeded. The audit also authenticated both hosted demo roles and checked role-scoped reads.

## Scope decisions

There is no evidence that a started mandatory feature was cut. Optional drag-and-drop, dependency graph cycle detection and email digests were intentionally excluded. The existing bundle warning, export scaling and deeper performance profiling were deferred. Hosted verification here used read-only requests. Mutation coverage came from the disposable Phase 14 browser run and integration tests.

Phase 14 passed 39 backend tests, 32 frontend mock tests and 12 frontend API contract tests. Phase 15.1 added one foundation case. Phase 16A checked the live app, SPA deep links, API base and exact CORS origin. Phase 16B found case-sensitive ObjectId comparisons, loose date parsing, incomplete demo fixture history and two task error disclosures. Its isolated MongoDB TLS failure cancelled 24 of the 40 backend cases.

Phase 16C restored the isolated Atlas connection and passed 45 backend tests, 32 frontend mock tests and 12 frontend API contract tests. Lint and the production build passed. The isolated real browser verified Manager task creation and history after refresh, Member access on a protected deep link, and dismissal persistence and reappearance after a changed deadline. Commit `013547d` contains the corrections. The owner later confirmed their redeployment from the public branch at `60d62a0`.

Phase 16D reviewed the documentation against the original brief, source, Git history and earlier verification. The public repository, frontend and Render readiness returned HTTP 200, and readiness reported MongoDB connected. The regression counts above come from Phase 16C.

Phase 16F checked all 15 canonical tasks. The direct production dry run found two with creation entries, 11 eligible for repair and two archived tasks excluded from repair. The run wrote nothing. I approved preparing the utility and kept production apply for a separate review. The isolated Atlas suite passed 47 backend tests, and the frontend passed 32 mock and 12 API contract tests. No cases failed, were cancelled or were skipped. Lint and the production build passed. [Repair utility](../backend/src/seeds/repairDemoTaskHistory.js)

For the final submission I confirmed the fixtures were quiet and approved the repair after the encrypted local backup was verified. The guarded run appended 11 events. A repeat dry run found zero eligible tasks and no duplicate creation events. The hosted check confirmed fixture provenance on FINX-5 and HLTH-4. The final regression passed all 91 tests, and lint and the production build passed.
