# Project

## High-level goal
- Inspect the current codebase, identify unnecessary files, and prepare a clean restart path based on the existing implementation.

## Architecture / structure
- Repository root is now the canonical `Node` git repository checkout on `main`.
- The root repo has the local Vercel link file at `.vercel/project.json` for the existing `node` Vercel project.
- The current remote-main tree uses `proxy.ts` at the repo root for request interception and still keeps a legacy `lib/node-status.ts` alongside the newer `lib/status/` helpers.
- Product documentation currently lives partly under `docs/` and partly in root markdown files such as `architecture.md` and `CREATE_REQUEST_BUGS.md`.
- Root `AGENTS.md` is the contributor guide for repository structure, commands, conventions, PR expectations, and Codex state handling.
- Product readiness smoke checks live in `scripts/smoke-product-readiness.mjs` and run through `npm run verify:smoke`; `npm run verify` chains lint, smoke checks, and production build.
- Playwright browser tests live under `tests/e2e/` and run with `npm run test:e2e`; DB-backed authenticated and collaboration-permission suites are gated behind `RUN_DB_E2E=1` and can run against the freshly pulled Vercel env with `npm run test:e2e:db:remote`.
- Archived sibling repositories and stale worktree snapshots now live outside the repo in `/Users/xavi/Desktop/real_code/Node_archive/`.
- The graph detail experience currently uses `components/graph/NodeDetailSheet.tsx`.
- Task collaboration now uses `NodePage`, `NodeComment`, and `NodeAttachment` Prisma models with node-scoped APIs under `app/api/nodes/[nodeId]/`.
- `components/graph/NodeDetailSheet.tsx` is now the primary task workspace surface, with details, page, comments, files, and activity views.
- Task file uploads are stored outside markdown through Supabase Storage using the `node-attachments` bucket by default.
- Nodes can now form a hierarchy through `nodes.parent_node_id`; the graph UI renders parent nodes as container blocks and supports animated grab-and-drop drag-in/out nesting, including outside-parent detach.
- Graph node and edge creation uses optimistic UI updates first, then reconciles with the server; pending saves install browser/internal-link leave warnings.
- Graph nodes now use a frame-grid placement model: created and dragged nodes snap to task-sized grid cells, and dropping a node in the immediately adjacent horizontal cell auto-creates a default `DEPENDS_ON` connection when one does not already exist.
- Regular graph nodes measure the closed-card content height and keep left/right edge handles fixed at that closed-state vertical center, so selected-node expansion does not move edge anchors.
- Graph node/edge deletion is immediate without native confirmation dialogs, and the most recent deletion can be restored with Ctrl/Cmd+Z through `/api/projects/[projectId]/graph/restore`.
- The node-level Analyze button and `/api/ai/analyze-block` route are currently removed; other project-level AI generation/organize routes remain.
- Workspace admin/member management now lives canonically at `app/(dashboard)/org/[orgId]/settings/page.tsx`; the older `app/(dashboard)/organization/members/page.tsx` route is legacy.
- Org inbox notifications stay visible after being marked read, show read state in-place, and support marking the visible unread notifications in the current tab read in one action.
- Team-targeted requests now use stable `requests.targetTeamId` IDs with `toTeam` kept only as a backward-compatible display alias.
- Default team identity is now a schema flag (`teams.isDefault`) instead of the literal name `"Default Team"`.
- Dashboard org routes now render through `components/layout/DashboardShell.tsx`, which keeps the resizable desktop sidebar on medium screens and above while using a mobile top app bar plus left navigation drawer on small screens.
- Core dashboard surfaces now have mobile-safe layouts for workspace home, projects, inbox, settings, project headers, graph toolbar/action bar, and task detail sheets.
- The graph toolbar is part of the vertical graph layout instead of an absolute overlay, so toolbar controls no longer cover or intercept clicks on top-positioned graph nodes.
- Report-capture mock service lives at `app/report-mock/page.tsx` as a public static route for the military-academic midterm report; it uses non-sensitive dummy data and does not touch DB/auth flows.

## Key decisions
- Persistent project state is tracked in `.codex/project.md`, `.codex/tasks.md`, and `.codex/log.md`.
- This project should not rely on chat history for state; each step must re-read and then update the `.codex` files.
- Concurrent Codex sessions must not share a single `.codex` state directory unless they are strictly serialized; this workspace is now consolidated back to the root checkout plus the separate `/private/tmp/node-auth-fix` git worktree.
- Cleanup should avoid deleting source repositories until their roles are confirmed.
- Only regenerable artifacts and obvious temp files were removed during initial cleanup.
- The repository root is the canonical working directory for local app development and restart work.
- The app should no longer auto-provision users into a seeded demo org or create dummy team members by default; old demo data is now cleaned up explicitly when needed.
- Member-role naming should be split by scope: workspace/org uses `Admin` and `Member`; project access uses `Admin`, `Editor`, and `Viewer`, with `Guest` reserved as a later optional role.
- Vercel deployments must rely on Vercel-managed environment variables and request-host detection, not uploaded local `.env*` files.
- Vercel deployments exclude local agent state and browser-verification artifacts through `.vercelignore`.
- Prisma runtime should normalize Supabase transaction-pooler URLs by adding `pgbouncer=true` and `connection_limit=1` when those query params are missing from `DATABASE_URL`.
- The root dashboard route should resolve the user's workspace redirect on the server instead of rendering a client-side loading screen that depends on `/api/workspaces`.
- The root dashboard route should not render a `No workspaces yet` fallback: unauthenticated visitors go to `/login`, while authenticated users without a workspace get a personal workspace/default team created and are redirected to `/org/[orgId]/projects`.
- The dashboard segment must render dynamically because auth/session access uses request headers; forcing static rendering on `/` causes `DYNAMIC_SERVER_USAGE`.
- The canonical GitHub remote for this workspace is now the personal `SeobinChoi/Node` repository instead of the old `SogangAiStudy/Node` org remote.
- Admin navigation for workspace members/teams should route to the canonical org-scoped settings page, not the legacy `/organization/members` route.
- Workspace invite links should immediately create an `ACTIVE` org membership and ensure the joined user is assigned to the workspace's default team.
- Project visibility is no longer org-wide by default; non-admin users only access projects they own, join directly, or receive via assigned teams.
- Collaboration/permission e2e now verifies admin, editor-team, viewer-team, direct invitee, blocked org member, deactivated org member, and external-user access boundaries against task page, comments, attachments, project teams, project invites, node creation, and graph APIs.
- Workspace member removal supports both soft deactivation (`DEACTIVATED`) and hard workspace removal via `DELETE /api/organizations/members/[userId]`.
- Task page bodies are stored as Markdown in `node_pages.content_markdown`; legacy `nodes.description` is only used as initial backfill content.
- Task attachments require server-side Supabase Storage env vars: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and optional `SUPABASE_STORAGE_BUCKET`.
- Supabase project `ihmzppnyhcbrsviuficr` now has the task-collaboration DB migrations applied and the private `node-attachments` Storage bucket created.
- ESLint currently runs with zero warnings after the June 10 API DTO/mapping type cleanup; `npm run lint` is a passing zero-warning gate again.
- npm audit is currently clean after targeted npm overrides pin `@prisma/dev`'s `@hono/node-server` transitive dependency to `1.19.13` and all `postcss` resolutions to `8.5.15`; these avoid npm's breaking `--force` downgrade path.
- Next.js and `eslint-config-next` remain on stable `16.2.9`; avoid canary unless required because `next-auth@5.0.0-beta.30` rejects prerelease Next versions in its peer range.
- Playwright uses bundled Chromium installed under `/Users/xavi/Library/Caches/ms-playwright/`; the global Codex Playwright MCP config was updated to point at that executable, but already-running Codex sessions may need restart before MCP browser tools reload the new setting.
- Playwright webServer uses `next dev --webpack` because the Turbopack dev server can hang while compiling `/api/projects/[projectId]/invites`; production builds still use the default Next.js production build path.
- New graph connections default to `DEPENDS_ON` without a creation-time relation picker; existing relation types are changed by clicking an existing edge and editing it.
- Mobile dashboard navigation should use the top app bar plus drawer pattern; the desktop sidebar remains the primary desktop navigation.
- `/report-mock` is a report/demo surface only and should stay separate from production task data, authentication, and persistence unless a later task explicitly promotes it.
- `/military-ai-demo` is a public interactive sample-data demo for the military AI workflow. It is deployed at `https://node-ruddy-tau.vercel.app/military-ai-demo`, requires no login/OpenAI key/DB writes, and stays separate from the authenticated project-scoped Military AI Console and persistence APIs.
- `/ops-radar-demo`, `/admin-doc-demo`, and `/after-action-demo` are public interactive sample-data demos for operations radar, administrative drafting, and meeting/training after-action weekly rollup evidence. They are deployed under `https://node-ruddy-tau.vercel.app`, require no login/OpenAI key/DB writes, and stay separate from authenticated project data and persistence APIs. Their UI patterns were toned down on 2026-07-03 from AI/SaaS demo styling to flatter Korean public-sector 업무망 styles: defense situation board, official document service portal, and green notice/report board. The After Action screen should use clearer Korean wording such as `사후조치` and `회의·훈련 요약`, not the unclear `전훈보고` label. React Query Devtools are hidden by default unless `NEXT_PUBLIC_REACT_QUERY_DEVTOOLS=true` so public captures do not include a floating developer-tools button.
- The first-session public-demo tutorial waits for the visitor to click highlighted real controls. `넘어가기` skips without invoking the control; a manual AI click uses the exact built-in `meetingSummary` fixture, visibly waits for Gemini/fallback, and never triggers persistence, export, or download actions.
- The December Ops Radar review compares two synthetic task sets, keeps five in-memory choices and attaches rule-based sources to copied reports and HWPX.
- 2026-12-13: Four public routes share a sessionStorage workspace for synthetic meeting tasks, decisions and reports. Use ?tools=1 for independent examples. Anonymous artifact GET/POST return 410. Authenticated project review uses existing NodePage and ActivityLog with role checks and no schema change.
