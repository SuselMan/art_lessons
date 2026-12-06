# Claude Rules for Grafetto

## Krita brush integration cadence (Ilya, 2026-11-25)

Merge completed Krita brush branches into local `main` immediately, without
running tests or other test passes first. Run the test suites once per day after
integrating the ready branches, then fix the failures. Clearly report which
changes have not yet been tested. This instruction overrides older rules below
that require a branch QA pass before merging; push and deployment remain subject
to Ilya's instructions.

## Decision-making

- Discuss architecture before implementing non-trivial features.
- Do not add dependencies without a clear reason.
- Do not switch frameworks or major libraries without explicit approval.
- **Pre-production bias: prefer the best solution over the fast/safe one.** Until this product has live users in production, correctness/quality of the underlying approach beats shipping speed or minimizing churn — there's no user-facing risk yet to a bigger rewrite, and no deadline being missed by doing it right now instead of patching around it. Don't reach for a quick mitigation (a tuning knob, a partial fix, a workaround) when the actual best-known solution is identifiable and buildable now, even if it's a bigger lift — e.g. prefer a real architectural fix (a GPU-side pipeline instead of a CPU readback) over a partial one (cutting readback count) when the real fix is known and the partial one was only reached for under time pressure. This flips once real users depend on production — then the usual stability/blast-radius caution applies.

## Понимание архитектуры

Большую часть кода пишут агенты, и проект уже не простой. «Код есть» не значит «Илья
понимает, как это устроено», а решения, принцип которых он не знает, он не может ни проверить,
ни оспорить. Поэтому понимание ведётся как отдельная работа, а не как побочный эффект.

- **Перед архитектурным решением назови принцип, который за ним стоит.** Архитектурное — это
  решение, которое вводит или меняет границу между частями, новый паттерн, контракт между
  процессами, или выбирает между подходами так, что это потом трудно развернуть. Правка внутри
  одного модуля по уже принятому образцу — не архитектурное.
- **Не спрашивай «знаешь ли» — заводи задачу сам.** Если тема в
  `docs/architecture/understanding.yaml` у Ильи не на «понимаю» или «объясню сам», заведи на
  неё задачу на понимание (если её ещё нет), пропиши номер в теме (`issue:`) и скажи об этом
  одной строкой. Темы нет — добавь её в том же изменении. Вопрос с вариантами не задавай: он
  прерывает работу, и «знаю» в нём легко нажать случайно (так и было 28.09). Если Илья сам
  скажет, что тему знает, — ставь «понимаю» с его слов.
- **Сначала загляни в `docs/architecture/understanding.yaml`.** Если тема там уже на
  «понимаю» или «объясню сам» — просто назови принцип, задачи не нужно.
- **Задача на понимание — это issue с меткой `kind:understanding`.** В теле: что понять, где
  смотреть (карта, ADR, код), 3–5 контрольных вопросов. Готово не когда прочитано, а когда
  Илья ответил на вопросы своими словами и ответы сходятся с кодом. После этого статус темы в
  `understanding.yaml` поднимается в том же изменении. Первая такая задача — #625 (научиться
  читать карту).
- **Статус «объясню сам» ставится только по задаче**, не по самооценке и не потому, что тема
  обсуждалась в разговоре. «Понимаю» можно поставить со слов Ильи.
- **Движемся от общего к частному.** Темы в `understanding.yaml` — дерево: обзор →
  подсистемы → механизмы → детали. К теме переходим, когда её родитель на «понимаю»; что
  доступно сейчас, показывает вкладка «Понимание» на карте («Изучать дальше»). Стартовый
  уровень — ноль, задача — поднимать покрытие: по каждому уровню отдельно и по коду (доля
  строк и доля правок в понятых модулях). Из «часто меняются, но непонятны» берётся
  следующая тема, когда уровни выше уже закрыты.
- Карта понимания пока ведётся для одного человека (`people.ilya`), но устроена так, чтобы
  добавить второго разработчика строкой. Темы ссылаются на модули, слои, каналы, потоки и ADR
  с карты, и `map:check` падает, если ссылка устарела; покрытие он только печатает.

## Release track (issue #825)

Issue **#825 — «Первый релиз: функциональный трек»** is the single active list of
functional deliverables required for the first release. It replaces archived #314.
Full Krita brush support is included; the experimental Grafetto watercolor model
is excluded. General polishing is a separate stage, to be planned after this track
closes and completed before release. Closing the track does not authorize a deploy.

- **Before starting any non-trivial task, check it against #825.** Name the concrete
  issue or criterion it unblocks. A shared history/network bug found during watercolor
  work can belong here; watercolor-only development does not.
- **If the task maps to nothing in the track, say so to Ilya before doing it.**
  Decide whether it belongs instead of silently expanding or refusing the work.
- **Track completion is finite.** Each checkbox names an issue to close after its
  implementation is merged and its relevant checks pass. Local work is not a completed
  delivery. Necessary regression/device correctness checks belong to the task; the
  general polishing stage is not a hidden prerequisite for closing this track.
- **Scope changes require an explicit decision from Ilya.** Record the reason in a
  comment on #825 and update its checklist/count. Discovering a missing part of the
  already-required full Krita compatibility is tracked under #820 rather than treated
  as permission to reduce that compatibility.
- Exempt from the scope check: fixes for production failures and small mechanical
  chores (typos, lint, dependency bumps). Their normal checks still apply.
- Do not use archived #314's percentages or section numbers as current scope.

## Code style

- Prefer small, focused files and explicit types over clever abstractions.
- Keep CSS in CSS Modules; do not introduce Tailwind or CSS-in-JS.

## Quality gates

- Before finishing a task run `pnpm run typecheck` and `pnpm run lint:fix` (not `lint`) — it auto-fixes what it can and reports the rest, saving a manual fix-and-rerun round trip. Fix whatever it still flags.

## Cross-device pixel determinism

Anything that must render identically on every participant's device (paper grain, and any future value baked into what other users see on the shared canvas) must not depend on live, per-device GPU floating-point computation for its final value. WebGL/GLSL gives no cross-vendor bit-exactness guarantee: `precision highp float` in a fragment shader is a *request*, not a guarantee (many mobile GPUs silently fall back to `mediump`), and texture bilinear filtering isn't bit-exact across vendors either. This broke silently three separate times during the paper-grain redesign — a live per-GPU bake, a `sin()`-based hash, and a finite-difference normal amplified ~30x by gain all diverged between a desktop and a tablet despite 200+ passing unit tests each time (see the `project_paper_grain_redesign` memory for the full history). None of those failures were visible on a single device — each needed a real side-by-side comparison to catch.

Rules for any code in this category (currently: paper grain; treat anything else explicitly designed to look identical across participants the same way):

- Compute it **once, offline, deterministically** (a Node script, plain JS/TS, no GPU) and ship the result as a static asset every client loads identically — never recompute it live per-device if the result has to match.
- Avoid `sin()`/`cos()`/other transcendental functions in any hash or noise function whose result must be portable — use fract/floor/multiply-based hashes instead (see `paperNoise.ts`'s `hash()` for the pattern).
- Avoid amplifying a finite-difference/derivative by a large gain in a shader when the inputs come from a texture sample — texture-filtering precision differences get amplified right along with the signal.
- A change touching this system is not verified by unit tests alone (MockGL deliberately never rasterizes this kind of GPU-side math) and not verified by testing on one device. Before calling it done, get a real side-by-side comparison across at least two different GPUs/devices (export identical content from both, pixel-diff the files) — ask Ilya to do this if a second device isn't otherwise available.

## Starting the project (frontend + backend, tablet-reachable)

When Ilya asks to "start"/"run"/"spin up" the project (start it, "запусти проект", "заведи проект"), start **both** frontend and backend locally in the background, then give him both URLs so he can open the frontend one from a tablet on the same LAN. Use these exact commands — don't re-derive them each time:

1. LAN IP (once per session):
   `(Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.PrefixOrigin -ne 'WellKnown' -and $_.IPAddress -notlike '169.254.*' }).IPAddress`
   Fall back to `ipconfig` and read the IPv4 Address if this returns nothing/multiple.

2. Backend needs Postgres first (see `project_backend_dev_setup` memory):
   `docker start art_lessons_pg`
   then from repo root, in the background: `pnpm run dev:server` — Fastify listens on `0.0.0.0:4000`.

3. Frontend, from repo root, in the background: `pnpm run dev` — Vite already runs with `--host` + HTTPS (mkcert) on port 5173 (see `apps/web/vite.config.ts`).

4. Report both links to Ilya:
   - Frontend (open this on the tablet): `https://<LAN-IP>:5173`
   - Backend (direct, debugging only — the frontend proxies `/api` and `/socket.io` to it for actual app use): `http://<LAN-IP>:4000`

5. If the tablet shows a cert warning, its mkcert root CA isn't trusted yet — that's a one-time manual step on the tablet, not a bug to fix.

Follow "Dev server hygiene" below for backgrounding/killing these two processes.

## Debugging *on* the tablet

Some bugs only exist there — #298 was invisible from desktop and needed the
device's own logcat and IndexedDB to diagnose. `.claude/tablet-debugging.md`
has the working setup (wireless adb, Chrome DevTools Protocol over
`adb forward`), which measurements answer which question, and the traps that
cost time the first time round. Read it before improvising: the Chrome
extension MCP tools drive the *desktop* browser only and cannot see the
tablet.

## Dev server hygiene

- Before starting `pnpm run dev` in the background, check whether something is already listening on the port you're about to use (`Get-NetTCPConnection -State Listen`) — don't blindly stack a new instance on top of a stray one. If one's already listening, check for active/ESTABLISHED connections to it (not just LISTEN) before assuming it's a stray leftover — an established connection means someone (Ilya, on a device on the LAN) is actively using it right now.
- **Never kill a dev server (yours or one you find already running) unless Ilya explicitly asks.** Previously this rule said to always clean up after yourself once done testing — that was wrong: a "kill whatever's listening on the port" cleanup can (and did) kill a session Ilya was actively relying on, e.g. testing from a tablet mid-conversation, not just an agent's own temporary instance. If you started a background dev server purely for your own verification, leave it running when you're done and mention in your response that it's still up (with the port) — let Ilya decide whether to stop it, don't decide for him.
- If you must positively identify "is this listening process mine," track the exact PID you started (never kill by re-deriving "whatever's on the port" later — that's exactly the mechanism that killed an active session once already).
- If you start a dev server for one worktree/branch and genuinely need a different one for a different branch on the *same port*, ask before killing the first — don't assume it's safe to stop.

## Git workflow

- Do not commit unless explicitly asked; stage and report status instead.
- Exception: on isolated agent/task branches (see "Multi-agent parallel workflow" below), atomic commits are pre-approved. This does not apply to `main` — commits and merges there always require explicit confirmation from Ilya.
- Commit message subject lines start with the GitHub issue they belong to, e.g. `#86: add full pencil grade range`. If a commit isn't tied to a tracked issue (ad-hoc fix, chore, infra tweak), just write a normal message — do not invent or attach a fake issue number to satisfy the format.

## Branch model: main / agents

- `main` — the single long-lived branch: stable, deployed, and Ilya-controlled. GitHub Actions
  auto-deploys it to production on every push (see `deploy/README.md`), which is exactly why
  nothing lands here without Ilya saying so. The manager never commits or merges here without
  explicit per-merge approval.
- `agents/<issue-number>-<slug>` — one per task, branched from `main`, always in its own git
  worktree (see "Worktree-first" below). Commits on these are pre-approved. Once a branch's QA pass
  is clean, the manager reports it and asks Ilya before merging into `main`.

There is deliberately **no `dev` integration branch**. There used to be one in this document,
and it died of disuse rather than by decision: by 2026-07-29 `dev` sat 100 commits behind `main`
and zero ahead, while every merge had been going straight to `main` for months. A branch that
the actual workflow routes around is worse than no branch — it makes this file lie about where
code lives, and it silently mis-bases any agent branched from it. If a staging branch is ever
wanted again, it gets re-introduced on purpose, with a reason, not restored from habit.

## Worktree-first: every task gets its own checkout

When an existing task branch predates the pnpm migration and `origin/main` already
contains it, fetch and merge the current `origin/main` into that task branch before
installing dependencies. Preserve uncommitted work, inspect and resolve conflicts,
and keep that worktree’s own workspace links. Do not merge into main or deploy
without the owner’s explicit instruction. If the migration is not yet in main,
continue with the branch’s existing package manager instead.

**Work never happens in `C:\projects\pencil` itself.** That path is the shared main checkout —
Ilya has editors, dev servers and other live Claude sessions pointed at it, so editing there is
editing under someone else's feet, and a `git checkout`/`git stash` can pull the branch out from
under a session that is mid-test. Before touching a file for a task, either find that task's
worktree or make one.

1. **Look first:** `git worktree list`. If a worktree already exists for this issue/task (its
   `agents/<issue>-*` branch is checked out somewhere), reuse it — never create a second one for
   the same task, and never start the same task twice in two places.
2. **Otherwise create it,** from an up-to-date `main`:
   ```
   git -C C:/projects/pencil fetch origin
   git -C C:/projects/pencil worktree add -b agents/<issue>-<slug> C:/projects/pencil-agents/<issue>-<slug> origin/main
   ```
   Always `git -C <dir>`, never `cd <dir> && git`. Don't delegate this to the Agent tool's
   `isolation: "worktree"` — it has silently branched from a stale base, and has silently failed to
   isolate at all; pre-create the worktree yourself and point the agent at the path.
3. **Set it up before running anything in it:** `npm install` (never junction or symlink
   `node_modules` from another checkout — `git worktree remove` follows the link and once deleted
   521 source files from the main checkout), then `npm -w apps/web run bake:paper` if the task will
   run the app or e2e. `npm install` in a worktree can dirty the root `package.json` with a
   self-dependency — check `git status` and revert that before committing.
4. **Name the worktree path and branch** in the first report on the task, so Ilya knows which
   checkout the change lives in.

Exceptions — the only work that legitimately happens in the main checkout:

- read-only investigation (reading, grepping, `git log`, running tests without editing);
- landing an approved branch into `main` (merge/cherry-pick), which needs Ilya's per-merge
  go-ahead anyway;
- edits to repo-wide meta docs (this file, `CLAUDE.md`) when they *are* the request.

Everything else gets a worktree — including the "one-line fix", the quick experiment, and the doc
change riding along with code. Creating one costs a single command; skipping one has cost a
corrupted shared checkout more than once.

## Multi-agent parallel workflow

We parallelize work across isolated Claude Code sessions ("agents"), coordinated by the main session ("manager"). Agents do not talk to each other directly — all coordination goes through the manager.

- The manager assigns tasks from GitHub Issues, one task per agent session.
- Each task runs on a dedicated branch `agents/<issue-number>-<slug>` in its own git worktree, branched from `main` — see "Worktree-first" above. That holds for a single serial task too, not only when two tasks would collide.
- One agent session = one `area:*` label (e.g. `area:ui` → frontend agent, `area:server` → backend agent). Don't mix areas in one agent session.
- Changes to `packages/shared` (the contract between frontend and backend) are made by the manager only, on its own branch off `main` and merged *before* dependent frontend/backend tasks are handed out. Agents never edit `packages/shared` themselves.
- An agent must stop and report to the manager if a task requires touching files outside its declared area, instead of proceeding.
- Agents commit atomically after each logical step, with a clear commit message — not only once at the end. This makes interrupted work resumable (see below).
- If an agent session is interrupted (rate limit, crash, closed terminal), work is not restarted from scratch: a new session on the same branch reads the issue plus `git log`/`git diff` since the last commit and continues from there.
- Before an agent branch goes to Ilya, the manager runs `pnpm run typecheck` and `pnpm run lint:fix` on it and fixes what it can, plus the QA pass described below.
- Merging an agent branch into `main` requires Ilya's explicit go-ahead each time — `main` auto-deploys to production, so there is no longer an intermediate branch where a merge is the manager's own call. The manager's job is to hand over a branch that is already QA'd and ready, not to merge it.
- After a branch is merged into `main`, its worktree and branch are deleted.

### Reporting a deploy (#515)

Every time something is merged to `main` and the deploy run goes green, **name the version
that landed** in the report to Ilya — the exact string the build produced, e.g.
`2026.08.28-7041f19`.

It is the one thing that makes "did my device get it?" a comparison instead of a guess.
Settings → Version shows the same string on whatever device is in his hands, so the two are
read side by side; without the report half, the number on the tablet has nothing to be checked
against. This rule exists because the guess was made and was wrong: after the #514 deploy a
tablet running an already-updated build was judged stale, and a session went into diagnosing a
service worker that turned out to be working correctly.

Where to get it, in order of preference:

1. `curl -s https://grafetto.com/version.json` — what is actually being served right now,
   which is the claim being made. Prefer this: it is the only source that has observed the
   deploy rather than predicted it.
2. The deploy run's step summary (`Report the version being deployed`).

Never assemble the string by hand from a local `date` and `git rev-parse` — the date is the
runner's build date in UTC, and a version quoted from a different clock than the one that
stamped it is exactly the kind of near-miss this is meant to eliminate.

### Resuming after a break (new manager session)

The manager cannot assume it remembers a prior conversation — a new session may start with no chat history. State must be reconstructed from durable sources, not recalled:

1. Run `git worktree list` and `git branch --list 'agents/*'` to see which agent branches currently exist.
2. For each one, check `git log` on that branch to see how far it got.
3. Cross-reference with GitHub Issues (open/closed, labels, comments) to see which issues those branches correspond to and what's still pending review or merge.
4. Only after this reconstruction, report status to Ilya and decide next steps — do not guess or ask Ilya to re-explain what was already recorded in git/GitHub.

### Testing (QA pass before showing Ilya)

Before a frontend/backend agent branch goes to Ilya for review, the manager (or a dedicated tester agent) runs a browser-driven QA pass so Ilya reviews working software, not something to debug:

1. Start the dev server for that worktree (`pnpm run dev`, LAN host already on per project config).
2. At the start of any session that will do browser testing, do one `navigate` to the local dev URL to confirm the claude-in-chrome extension has site access for that origin. If it's blocked asking for a one-time site permission, stop and ask Ilya to grant it in the extension once — this is a Chrome-extension-level permission, separate from Claude Code's own tool permissions, and it should persist after being granted once, so this should rarely trigger.
3. Drive the feature described in the issue end-to-end (happy path + one realistic edge case) using the `run`/`verify` skills rather than ad-hoc scripts. Check console messages for errors.
4. If a bug turns up, fix it on the agent branch before handing off — don't hand Ilya a broken build to discover.
5. Report to Ilya what was tested and how (steps + result), not just "looks good."

### Cleaning up after browser work

The claude-in-chrome extension puts every tab it opens into a per-conversation tab group, and
nothing removes that group on its own — leftover groups pile up in Ilya's browser and he has to
clear them by hand. So: **any turn that opened browser tabs closes them before it reports back.**

- Finish browser work with `tabs_context_mcp`, then `tabs_close_mcp` on every tab id it lists.
  Closing the group's last tab makes Chrome drop the group itself — that's the whole point, so
  close *all* of them, not just the ones that look disposable.
- Do this even when the same session may need the browser again later: reopening a tab costs one
  call, an abandoned group costs Ilya manual cleanup.
- A Room tab can hang `tabs_close_mcp` past its 30 s ceiling while it bakes a final thumbnail
  (see `project_room_tab_wont_close` in memory). Navigate that tab to `about:blank` first, then
  close it — the bake never starts and the close returns immediately.
- If a tab genuinely refuses to close, say so explicitly in the reply ("осталась вкладка X, не
  закрывается") instead of leaving it silently.

## Task & Issue Workflow

We track work in GitHub Issues. `tasks/*.md` was removed; historical task details live in migrated issues.

### Issue taxonomy (labels)

- `kind:feature` — new functionality or user-facing improvement.
- `kind:bug` — something is broken or behaves unexpectedly.
- `kind:refactor` — internal cleanup with no user-facing behavior change.
- `kind:chore` — build, deps, CI, tooling.
- `kind:docs` — documentation, README, ADRs.
- `kind:understanding` — a developer learns how part of the architecture works; done when they
  can explain it back, not when it is read. See «Понимание архитектуры» above.

- `area:engine` — WebGL pencil engine.
- `area:ui` — React components, CSS, user interactions.
- `area:server` — Fastify, Socket.io, backend logic.
- `area:shared` — `packages/shared` types and constants.
- `area:infra` — docker, deploy, npm workspaces, CI.
- `area:mobile` — Capacitor, touch/gesture logic.

Every issue must have exactly one `kind:*` and one `area:*`.

### Hierarchy

- **Epic** = large feature. Label `kind:feature` + `epic`.
- **Sub-issue** = concrete deliverable inside an epic. Use GitHub sub-issues.
- Bugs and refactors may be standalone or attached to an epic if they belong to the same feature.

### Title format (Russian)

- Epic: `[Epic] <Area>: <Feature name>`  
  Example: `[Epic] Engine: многослойная система`
- Feature: `[Feature] <Area>: <Action>`  
  Example: `[Feature] Engine: реализовать Operation Log append/replay/undo`
- Bug: `[Bug] <Area>: <What is broken>`  
  Example: `[Bug] UI: панель слоёв не сворачивается на планшете`
- Refactor: `[Refactor] <Area>: <What changes>`  
  Example: `[Refactor] Engine: убрать any-касты из PencilEngineAPI`
- Understanding: `[Understanding] <Area>: <What to understand>`  
  Example: `[Understanding] Карта архитектуры: научиться её читать`

### Workflow rules

1. Before starting non-trivial work, ensure there is a GitHub issue. Create it if missing.
2. Use GitHub issue state and Project board columns for status. Do not create `status:*` labels.
3. Link PRs to issues with `Closes #N` or `Refs #N`.
4. Close issues only when the fix/feature is merged and verified.
5. Do not put full implementation plans in issue bodies — keep them short; long plans live in ADRs or design docs linked from the issue.
6. Check the issue against the release track (#825) before starting — see "Release track" above.

### Naming issues in conversation

Never refer to an issue by bare number when writing to Ilya. Always give the number
a short handle: `#825 (релиз-трек)`, `#308 (Undo вешает поток)`, `#154 (dpr в
бесконечном холсте)`. A few words are enough — it only has to be recognizable, not
the real title.

Ilya does not remember issues by number, and a bare `#N` forces a trip to the
tracker to read a sentence. Applies to chat replies, plans and summaries — anywhere
he is the reader. Issue bodies and commit messages, which sit next to the tracker
already, can use bare numbers; a handle there is welcome but not required.

This holds for the *first* mention in a given message. Repeating the same issue
three lines later can drop back to the bare number.

Checked mechanically since 2026-07-31: `.claude/hooks/issue-handles.mjs` reads
the reply that just went out and, if a first mention has no `(handle)` after
it, leaves a note that reaches the assistant on its next turn. A warning, not
a block — the message goes out as written and the habit is corrected from
there. Code, inline backticks and URLs are excluded, so
`issues/314#issuecomment-…` and a commit message quoted in a fence don't
trigger it. The hook exists because the rule above was in this file, was read,
and was still broken repeatedly across one long session: the failure mode is
drift, which more prose does not fix.
