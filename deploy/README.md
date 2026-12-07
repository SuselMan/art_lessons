# Production deploy (#111, #112)

Live at **https://grafetto.com** — a Debian 12 VPS (time4vps), IP
`80.209.232.109`. Deploys automatically on every push to `main` via
`.github/workflows/deploy.yml`.

The hoster's original name, `5ryx.l.time4vps.cloud`, still resolves and now
301s to the canonical domain, path intact (#352): room links handed out under
it are already in people's chats. It also stays in the certificate, because a
redirect over a name whose TLS doesn't validate is not a redirect anyone
reaches. `www.grafetto.com` is treated the same way — answered, redirected,
not canonical.

## Architecture

- **Builds happen in CI, not on the VPS** (#199). The VPS is a 1 vCPU / 1GB
  RAM / no-swap box — running `npm ci` + the apps/web Vite build *and* a
  Docker build for apps/server, all at once, on top of the already-live
  containers, reliably OOM-killed it mid-deploy (confirmed via `dmesg`:
  `Out of memory: Killed process ... (npm ci)`). The `build` job in
  `.github/workflows/deploy.yml` now does all of that on a GitHub-hosted
  runner; the VPS only ever receives already-finished output (a pulled
  Docker image, an rsynced static bundle) — see "What happens on every push"
  below.
- **apps/web**: built as a static bundle in CI, rsynced to the VPS and
  served directly by nginx from `/var/www/art-lessons/dist` — no container,
  no Node process for the frontend.
- **apps/server**: Docker image built and pushed to GitHub Container
  Registry (`ghcr.io/<owner>/art-lessons-server`) in CI, pulled and run on
  the VPS via `docker-compose.prod.yml`. Published to `127.0.0.1:4000`
  only — nginx is the sole public entry point (see `deploy/nginx.conf`).
- **Postgres**: Docker container (`postgres:16-alpine`), named volume for
  persistence, healthchecked before the server container is allowed to
  start.
- **nginx**: reverse-proxies `/api/*` and `/socket.io/*` to the server
  container, serves everything else as the static SPA build (with an
  `index.html` fallback for client-side routing). Exact same same-origin
  shape `apps/web/vite.config.ts`'s dev proxy already uses — the built
  frontend needs no separate prod config of its own.
- **certbot**: one Let's Encrypt cert covering `grafetto.com`,
  `www.grafetto.com` and `5ryx.l.time4vps.cloud`, auto-renews via certbot's
  own systemd timer (`certbot.timer`, installed automatically with the Debian
  package — no cron job needed). The lineage is still named after the old
  host (`/etc/letsencrypt/live/5ryx.l.time4vps.cloud/`) because it was
  extended rather than reissued — renaming it would mean new paths in
  `nginx.conf` for no benefit.
- No Redis (single server process — see CLAUDE.md), no object storage for
  binaries (Postgres bytea is enough at this scale — see #114). Both
  deferred, tracked separately (#113/#114).

## Optional voice service

Grafetto uses a separate, single-node LiveKit container. Ordinary Grafetto
deploys leave that container running. The app deployment applies the room
migration and reads the LiveKit settings from the VPS environment. Existing
rooms and new rooms without the voice switch enabled use no voice service.

1. Point the DNS A record for `voice.grafetto.com` at the production VPS.
   Enable the port-80 server block from `nginx.livekit.conf` in a separate
   nginx site. Run `sudo nginx -t && sudo systemctl reload nginx`, then obtain
   the certificate with
   `sudo certbot certonly --webroot -w /var/www/certbot -d voice.grafetto.com`.
   Install the full site config and validate/reload nginx again. Keep the
   Grafetto site and its existing certificate in place.
2. Install `livekit.example.yaml` as `/etc/grafetto-livekit/livekit.yaml` with
   mode 0600. Append a YAML `keys` mapping from a generated API key to a
   secret of at least 32 characters. Generate both locally on the VPS with
   `openssl rand -hex 32`. Put the same values into `LIVEKIT_API_KEY` and
   `LIVEKIT_API_SECRET` in `/opt/art-lessons/.env` and set
   `LIVEKIT_URL=wss://voice.grafetto.com`. Keep both files out of Git and logs.
3. Allow inbound 7881/tcp (ICE TCP), 7882/udp (ICE UDP) and 3478/udp
   (TURN UDP) in the VPS firewall. LiveKit listens on localhost for its
   HTTP/WebSocket API. Use
   `sudo docker compose -p grafetto-livekit -f deploy/docker-compose.livekit.yml up -d`
   from the synced deploy directory's parent and check
   `curl --fail https://voice.grafetto.com/`. The compose file uses the host
   network so that the host firewall controls the media ports.
4. Release Grafetto normally. Make a private test room with voice enabled.
   Join with two accounts on different networks, check that both arrive
   muted, verify audio in both directions and check the speaking indicator.
   The sample provides TURN over UDP and direct ICE over TCP. Networks
   permitting only HTTPS may need TURN/TLS on a separate public IP or a
   layer-4 TLS proxy that can share port 443 with nginx.

For a voice-only rollback, remove `LIVEKIT_URL` from the Grafetto environment
and recreate the app server through the normal deploy. Shut down the separate
container after any active voice sessions have ended.

## One-time VPS setup (already done, documented for reference)

- `deploy` user created, member of `docker` + passwordless `sudo`, SSH
  **key-only** login (password auth and root login both disabled in
  `/etc/ssh/sshd_config.d/99-hardening.conf`).
- `ufw` firewall: only SSH (22), HTTP (80), HTTPS (443) open.
- Docker CE + Compose plugin, nginx, certbot (+ nginx plugin), Node.js 20
  installed via apt/NodeSource.
- `/opt/art-lessons` holds what the box runs from — `deploy/` and
  `docker-compose.prod.yml` — and **no sources**. (#621) It used to be an
  anonymous HTTPS clone of the then-public repo that each deploy `git
  fetch`ed; the repo is private since 28.09, and rather than give the box
  credentials to the code, CI now rsyncs those files onto it on every deploy.
  An old `.git` directory there is harmless leftover. A fresh box only needs
  the directory to exist (`sudo install -d -o deploy -g deploy
  /opt/art-lessons`) — the first deploy fills it.
- `/opt/art-lessons/.env` (**not in git** — holds `POSTGRES_PASSWORD` and
  `JWT_SECRET`, generated once with `openssl rand -base64 32`,
  `docker-compose.prod.yml` reads them via `env_file`/shell interpolation).
- `deploy/nginx.conf` copied to `/etc/nginx/sites-available/art-lessons`,
  symlinked into `sites-enabled`, default site disabled.
- First cert issued once via `sudo certbot --nginx -d 5ryx.l.time4vps.cloud`
  (interactive the very first time only — picks the redirect-to-https
  option; every renewal after that is unattended via the systemd timer).
- (#352) Extended to the brand domain with
  `sudo certbot certonly --webroot -w /var/www/certbot --cert-name
  5ryx.l.time4vps.cloud -d 5ryx.l.time4vps.cloud -d grafetto.com -d
  www.grafetto.com --expand`. `--webroot` rather than `--nginx` on purpose:
  the nginx plugin rewrites `/etc/nginx/sites-available/art-lessons`, which
  `deploy.sh` overwrites from this repo on the next push — the edit would
  survive until the next deploy and then quietly vanish. `/var/www/certbot`
  is the challenge root, deliberately outside the rsynced bundle.
- (#199) The `art-lessons-server` GHCR package is set to **public**
  visibility (Settings → Packages on the repo, or `gh api -X PATCH
  /user/packages/container/art-lessons-server -f visibility=public` once it
  exists — a brand new package defaults to private on its first push
  regardless of the repo's own visibility) — so `docker compose pull` on the
  VPS needs no credentials. If it ever needs to go private instead, the VPS
  will need its own `docker login ghcr.io` (a PAT with `read:packages`,
  `docker login` once, credentials persist in `~deploy/.docker/config.json`)
  before `deploy.sh`'s pull step will work again.

## Kernel TCP tuning — BBR (#425)

Prod runs BBR congestion control with the `fq` qdisc. `deploy/sysctl-bbr.conf`
is the tracked config; `deploy.sh` installs it as `/etc/sysctl.d/99-bbr.conf`
on every deploy, loads the `tcp_bbr` module (it ships with the kernel but is
not autoloaded, and until it is, `bbr` is not in
`tcp_available_congestion_control` and the sysctl is rejected), and puts the
default-route interface on `fq`.

That last step is separate on purpose: `net.core.default_qdisc` only governs
qdiscs created *after* it is set, so an interface that is already up keeps
whatever it had — the sysctl alone leaves prod on `fq_codel` and looks applied.

**Why.** The path from this VPS to at least some clients drops 5-6% of
packets. cubic reads every loss as congestion, so it settled at `cwnd:3` and
capped a single TCP stream at ~46 KB/s regardless of available bandwidth.
Measured on prod with `ss -tin` against a live HTTPS connection:
`bytes_sent:9127364 bytes_retrans:556661 cwnd:3 ssthresh:2 rtt:107ms`.
Server-wide retransmits were 0.46%, so it was one route being bad, not the box
— which idled at load 0.07 with Fastify answering in 5-185ms throughout.

Effect, same file and same client before and after: **46 KB/s → 880 KB/s**.
Opening a room went from not finishing inside 75s to 11s.

To check it is actually on:

```bash
sysctl -n net.ipv4.tcp_congestion_control   # bbr
tc qdisc show dev "$(ip route show default | awk '{print $5; exit}')" | head -1
```

This stops the lossy path from collapsing the TCP window. Snapshot entry now
uses a small uncached index and immutable, privately cached per-layer blobs;
reopening an unchanged snapshot does not transfer its pixel bytes again (#427).
Clipped edge tiles also avoid storing pixels outside the sheet. The heavy-room
cold/repeat acceptance check, including a real Samsung, is recorded in
[`docs/qa/425-heavy-room-open.md`](../docs/qa/425-heavy-room-open.md).

## GitHub Actions secrets (repo settings → Secrets and variables → Actions)

- `DEPLOY_HOST` — `80.209.232.109`
- `DEPLOY_USER` — `deploy`
- `DEPLOY_SSH_KEY` — private half of the deploy keypair (public half is in
  `deploy`'s `~/.ssh/authorized_keys` on the VPS; this key is used for
  nothing else, so it can be rotated independently any time by generating a
  new pair and replacing both halves).

## Error reporting (#177)

Two Sentry projects, because the two halves fail differently and a shared
project would mean one alert rule for both: a browser one (`@sentry/react`,
DSN baked into the bundle at build time) and a Node one (`@sentry/node`, DSN
handed to the container on deploy). Everything below is optional — with none
of it set, both halves start with reporting disabled and nothing else changes.

**Variables** (Settings → Secrets and variables → Actions → *Variables*, not
Secrets — a DSN is a write-only ingest key: it can send events to the project
and do nothing else, and the browser one is publicly readable in the shipped
JS by necessity):

- `VITE_SENTRY_DSN` — the browser project's DSN.
- `SENTRY_SERVER_DSN` — the Node project's DSN. Passed to `deploy.sh` next to
  `SERVER_IMAGE`, read by `docker-compose.prod.yml`. Deliberately *not*
  written into the VPS's `.env`: that file holds `POSTGRES_PASSWORD`, which
  is baked into the Postgres volume at initdb time, and CI rewriting it puts
  one typo between a push and a server that cannot open its own database.
- `SENTRY_ORG`, `SENTRY_WEB_PROJECT` — org and project slugs, used only for
  the source-map upload below.

**Secret**:

- `SENTRY_AUTH_TOKEN` — an org auth token with `project:releases` (and
  `org:read`). This one *is* a credential. It uploads the browser bundle's
  source maps during the `build` job; without it the upload is skipped and
  the build still succeeds, but every production stack trace is a column
  number inside a minified chunk.

The maps are generated as `sourcemap: 'hidden'`, uploaded, then deleted
before `dist/` is rsynced to the VPS (`apps/web/vite.config.ts`) — so they
reach Sentry and nowhere else. `release` is the commit SHA on both halves;
map-to-code matching is by debug ID, so it holds regardless.

The server's own stack traces point at `src/*.ts` rather than compiled
output: `--enable-source-maps` in the Dockerfile's `CMD`, `sourceMap: true`
in `apps/server/tsconfig.json`.

**Cost in RAM, worth knowing before it surprises anyone** (§1 of #314 is
partly about not being surprised by this box's memory): initialising the Node
SDK costs ~47 MB RSS locally (42.5 MB bare node against 89.8 MB with it up),
and the production container measured 38 MB before this deploy against 97 MB
after. Without a DSN the SDK is not even imported
(`apps/server/src/instrument.ts` loads it dynamically), so dev machines and
CI pay nothing.

While measuring that, a discrepancy worth recording: **the VPS is 2 vCPU,
3.9 GB RAM and 2 GB swap** (verified 29.07 on the live box). The comments
scattered through `deploy.sh`, `deploy.yml`, `apps/server/Dockerfile` and the
sections above still describe the 1 vCPU / 1 GB / no-swap plan this started
on — the OOM-kill story behind #199 really happened, just on the smaller box.
Anything reasoning about headroom (#292's 532 MB of room history, §1 of #314's
"know the ceiling") is calibrated against a machine roughly four times
smaller than the one now running.

## Transactional email (#244) and what depends on it (#316)

Signing in is a one-time code mailed to the address — there are no passwords
(see #314 §2 for that decision). So mail delivery is **on the critical path
for logging in**, not a side channel for notifications: with no provider
configured, existing sessions keep working and nobody new can get in. The
server says so once at boot (`index.ts`) rather than leaving it to be
discovered by whoever tries first.

Provider is Resend, reached with a plain `fetch` from
`apps/server/src/auth/email.ts` (one POST; no SDK dependency for that).

**Secret**:

- `RESEND_API_KEY` — a Resend key with *sending* permission only. Unlike the
  Sentry DSN above this is a real credential: it can send mail from our
  domain, so it's a secret, not a variable, and it's scoped down for the same
  reason the B2 backup key is (#332).

**Variable**:

- `EMAIL_FROM` — e.g. `Grafetto <login@example.com>`. Not sensitive. Left
  empty it falls back to `onboarding@resend.dev`, Resend's shared test sender:
  that works with zero DNS setup but **only delivers to the Resend account
  owner's own mailbox**, which is enough to smoke-test a deploy and not enough
  to release.

Both travel the same route as `SENTRY_SERVER_DSN`: workflow → `deploy.sh` →
`docker-compose.prod.yml` → container. Deliberately *not* written into the
VPS's `.env`, for the reason given in the Sentry section — that file holds
`POSTGRES_PASSWORD`, and CI rewriting it puts one typo between a push and a
server that cannot open its own database.

**Manual step, on Ilya, still open:** verify a real sending domain in Resend
(SPF + DKIM records at the registrar, DMARC afterwards) and set `EMAIL_FROM`
to an address on it. Until that is done, sign-in mail reaches nobody but the
account owner. The domain is not chosen yet (#327) — which makes the brand
domain a blocker for logging in, not just for branding.

### Admin panel (#585)

**Variable**: `ADMIN_EMAILS` — comma-separated addresses allowed into `/admin`,
e.g. `you@example.com,partner@example.com`. Same route as `EMAIL_FROM` (workflow →
`deploy.sh` → compose → container). Not a secret: the list only says *who*,
and getting in still takes a sign-in code mailed to that address. Empty means
the panel has no admins — the server warns about it at boot, nothing else
breaks. Everyone not on the list gets a plain 404 from `/api/admin/*`.

## What happens on every push to main

1. `.github/workflows/deploy.yml`'s `test` job: `npm ci` +
   `typecheck`/`lint`/`test` — identical gate to `ci.yml`'s PR checks.
2. `build` job (only if `test` is green, #199 — this is the part that used
   to happen ON the VPS): `npm ci` on the runner, builds `apps/web`'s static
   bundle (uploaded as a workflow artifact), builds the `apps/server`
   Docker image and pushes it to `ghcr.io/<owner>/art-lessons-server`
   tagged with the commit SHA (and `latest`).
3. `deploy` job (only if `build` succeeded): SSHes into the VPS as `deploy`
   — rsyncs the built `apps/web` bundle into `~deploy/web-dist-incoming/`,
   then rsyncs `deploy/` and `docker-compose.prod.yml` from its own sparse
   checkout into `/opt/art-lessons` (#621 — config files only, the box never
   sees the sources) and *only then* runs
   `deploy/deploy.sh` with `SERVER_IMAGE` set to the pushed ghcr.io tag (and
   `SENTRY_DSN`/`SENTRY_RELEASE` alongside it, when configured — see above).

   That order is deliberate: the script used to update its own files itself,
   which rewrote the script underneath the running bash and made any change
   to it take effect one deploy late — see the comment at the top of
   `deploy.sh`. The script:
   - installs `deploy/sysctl-bbr.conf` as `/etc/sysctl.d/99-bbr.conf` and
     puts the default-route interface on the `fq` qdisc (#425 — see the
     kernel-tuning section below)
   - rsyncs `~deploy/web-dist-incoming/` into nginx's webroot
   - `docker compose -f docker-compose.prod.yml pull`
   - (#598) *before* touching the running server: makes sure Postgres is up
     and healthy, then runs `prisma migrate deploy` in a throwaway container
     from the **new** image. A failed migration stops the deploy with the old
     server still serving; a new server never starts against an older schema
     (that ordering took prod down for ~1.5 min on 24.09). Old code briefly
     runs on the new schema, so migrations stay additive
   - stops the outgoing server on its own and prints its exit code plus the
     last lines of its log (#499). That is where #497's shutdown report is
     read: `up -d` removes the old container along with its logs, so before
     this the line saying whether the queued writes drained — and how much
     work was dropped if they did not — existed only for the few seconds of
     the swap. A non-zero exit code there means this deploy lost
     already-acknowledged work; it is reported, never fatal
   - `up -d` (pulls the already-built image, recreates the container only if
     the resolved image reference actually changed — SHA-tagged, so it always
     does when the code did)
   - `nginx -t` + reload (picks up a config change, never restarts — no
     dropped connections for existing participants)
   - prunes dangling Docker images so disk usage doesn't grow forever

## Manual redeploy / troubleshooting

```sh
ssh deploy@80.209.232.109
# deploy.sh alone only pulls+starts whatever SERVER_IMAGE already points at
# — it doesn't build anything anymore (#199), so a *manual* redeploy needs
# an image tag from an actual CI build (check the `build` job's own output,
# or just `:latest`, which the workflow always pushes alongside the SHA tag):
# (#621) The box has no git access (private repo). To bring its deploy files
# up to date by hand, push them from a checkout on your machine first:
#   rsync -a --delete deploy/ deploy@80.209.232.109:/opt/art-lessons/deploy/
#   rsync -a docker-compose.prod.yml deploy@80.209.232.109:/opt/art-lessons/
cd /opt/art-lessons
# SENTRY_DSN is passed the same way and defaults to empty — a manual
# redeploy without it produces a working server that reports nothing until
# the next CI deploy puts it back. Add it here to keep reporting on:
SERVER_IMAGE=ghcr.io/suselman/art-lessons-server:latest bash deploy/deploy.sh
# Updating the files is a separate step on purpose: deploy.sh must not
# rewrite the file it is itself running from — see the comment at its top.
docker compose -f docker-compose.prod.yml logs -f server   # server logs
docker compose -f docker-compose.prod.yml ps               # container status
sudo systemctl status nginx
sudo certbot certificates                                   # cert expiry/status
```

## Backups (#315)

`deploy/backup.sh` runs nightly at 03:20 UTC from `/etc/cron.d/art-lessons-backup`:
dumps Postgres in custom format, verifies the archive end to end with
`pg_restore`, uploads it off the VPS with rclone, then rotates. It treats a
failed upload as a failed run — a copy that lives only on the disk it is
backing up does not survive that disk — but rotates the local dumps first
either way, so a broken upload cannot fill the disk (#555, below).

Retention: 2 locally in `/var/backups/art-lessons` (`KEEP_LOCAL`, default in
`backup.sh`, overridable from `/opt/art-lessons/.env`), 30 days off-site — the
off-site half enforced by a lifecycle rule on the bucket, not by this script.

Two, not the 14 this started with (Ilya, 22.09, #555): a dump is a full copy
of a database that only grows, so consecutive dumps differ by one day's
drawing, and 14 of them were half the disk (25 GB of 50 against a 2.8 GB
database) that nobody had ever restored from. Two covers a mistake noticed
today or tomorrow; one noticed on day three is gone, and with one user that is
the accepted trade. Raise it together with turning off-site back on.

**Off-site is switched off right now** (Ilya, 22.09, #555): the repo variable
`BACKUP_REMOTE` is `off`, `backup.sh` skips the upload and says so, and the
daily check reports it as a state rather than a problem. The reasoning: the
free 10 GB in B2 cannot hold even a week of dumps (1.9 GB each, growing ~45 MB
a day), and a paid tier — cents a month, but a card on the account — buys
protection against losing the VPS, which today would lose nothing but Ilya's
own test rooms. The local 14 still cover the likely failures. This is a
pre-production decision and is on the release track (#314): before real users,
set `BACKUP_REMOTE` back to `b2:Grafetto`, put a card on the B2 account and
raise the storage cap under Caps & Alerts to ~30 dumps' worth, then push (the
deploy rewrites `backup.env`). The bucket, lifecycle rule and key stay as
described below meanwhile; the objects in it expire on their own.

That split is the security model, not an accident. The intent is that the key
on the VPS can upload and list but neither read nor delete, so a compromised
server can neither wipe the backups before encrypting the database — the
standard opening move against exactly this setup — nor download the dumps,
which hold e-mail addresses and password hashes.

**The key in use does not match that intent** (28.07): it is Backblaze's "Read
and Write", which can read *and* delete, because their web console offers no
read-plus-write-without-delete preset — that needs `b2 key create` with an
explicit capability list. Accepted deliberately for now and tracked in #332 to
narrow before release. Read access is also what makes the restore runbook below
work from the box itself; a narrowed key means restoring from a trusted machine
instead.

Object Lock is the layer that still holds regardless: uploaded objects are
immutable for 30 days in **compliance** mode — stricter than the Governance
mode this document originally described, since compliance cannot be bypassed
even with the master key. Nothing, including the account owner, can destroy the
last month of backups. It also cuts both ways: an accidentally uploaded object
cannot be cleaned up early either. The lock must expire before the lifecycle
rule tries to delete, or objects pile up forever — hence 30 days of lock
against a rule that deletes at 31.

`.github/workflows/backup-check.yml` asks the VPS once a day (07:00 UTC)
whether a fresh dump exists in both places, and fails — i.e. e-mails — when it
doesn't. The script it runs, `deploy/backup-status.sh`, is worth running by
hand whenever you're already on the box.

**It was green for three weeks while uploads failed** (found 22.09, #555). The
check read rclone's stderr as part of the listing, and rclone's routine
`NOTICE: Config file not found` — normal here, the remote lives in env vars —
counted as "1 object newer than 26h". Meanwhile every night's `rclone copy` was
refused with `403 storage_cap_exceeded`: the B2 account's storage cap sat below
what 30 days of dumps take, and only the lifecycle rule expiring an old object
freed enough room for the occasional upload (31.08, 08.09, 17.09, 21.09).

What made it visible was not the check but the disk: `backup.sh` treats a failed
upload as a failed run and skips rotation, so local dumps piled up past
`KEEP_LOCAL` (15 × 1.8 GB on a 50 GB disk), `disk.pressure` crossed the 75 %
`warn` line, and `uptime.yml` went red by the hundred per day — 14–16.09 and
20.09 — until a successful night rotated the excess away. Reading "uptime is
dropping" as a server problem cost the first hour of that investigation; the
server was fine and the Sentry monitor showed 100 %.

The script now keeps stdout and stderr apart, asks whether *last night's* dump
by name is in the bucket rather than whether anything recent is, and reports
more local dumps than `KEEP_LOCAL` as the upload failure it is. The cap itself
is an account setting (B2 → Caps & Alerts): size it for 30 days of the current
dump plus growth — the dump tripled, 0.6 → 1.9 GB, between 24.08 and 22.09.

### Setup — nothing to do on the VPS by hand

`deploy.sh` installs rclone, creates `/var/backups/art-lessons`, and refreshes
`/etc/cron.d/art-lessons-backup` on every deploy, all idempotently. Credentials
arrive the same way: the workflow writes `/opt/art-lessons/backup.env` (mode
600) from GitHub Secrets, and rclone reads the remote's definition straight out
of the environment, so there is no `rclone.conf` to create or keep in sync.

That means a **migration to a new VPS needs no backup-specific steps at all** —
finish the box's general setup above, push, and the first deploy leaves working
backups behind. This was seven commands in the right order from a document,
which is exactly the kind of thing that gets half-done right after a move.

`backup.env` is separate from the stack's `.env` deliberately. `.env` holds
`POSTGRES_PASSWORD`, which is baked into the Postgres volume when the database
is first initialised — having CI rewrite that file on every deploy puts one
wrong character between a routine push and a server that cannot open its own
database. CI owns `backup.env`; `.env` stays hand-written and untouched.

Required in repo settings (Settings → Secrets and variables → Actions):

| | |
|---|---|
| secret `B2_KEY_ID` | application key's `keyID` |
| secret `B2_APPLICATION_KEY` | application key's secret half |
| variable `BACKUP_REMOTE` | `b2:Grafetto` — a variable, not a secret: the bucket name isn't sensitive, and renaming or moving it shouldn't need a commit |

Without them the deploy still succeeds and says so in its summary; backups then
fail loudly on their next run rather than pretending to work.

To verify after the first deploy, or any time:

```sh
ssh deploy@80.209.232.109
bash /opt/art-lessons/deploy/backup.sh        # ~a minute, writes a real dump
bash /opt/art-lessons/deploy/backup-status.sh
```

Bucket and key settings this assumes, most of them fixed at creation time:

- **Bucket**: private, region EU Central (region is fixed per account and
  cannot be migrated later), **Object Lock enabled** — it can only be turned on
  when the bucket is created. Compliance mode, 30-day default retention
  (verified against the API on 28.07).
- **Lifecycle rule**: `daysFromUploadingToHiding: 30`, `daysFromHidingToDeleting: 1`
  — so about 31 days of history off-site, against 2 on the box. This is what
  expires old backups; the script deliberately has no way to delete anything.
  Set 28.07, when it turned out no rule existed at all and copies had been
  accumulating with nothing to expire them.

  30 rather than the 60 this document first specified (Ilya, 28.07): a month of
  daily dumps covers what off-site storage is actually for — the box or its disk
  is gone — and a fault that stays unnoticed past a month is not one a longer
  tail would have saved either, since every dump after it is equally poisoned.
  It also has to clear the 30-day Object Lock, so anything shorter would leave
  objects the rule cannot delete.

  30 rather than the 60 this document first specified (Ilya, 28.07): a month of
  daily dumps covers what off-site storage is actually for — the box or its disk
  is gone — and a fault that stays unnoticed past a month is not one a longer
  tail would have saved either, since every dump after it is equally poisoned.
  It also has to clear the 30-day Object Lock, so anything shorter would leave
  objects that the rule cannot delete.
- **Application key**: scoped to this one bucket. Intended capabilities are
  `listBuckets,listFiles,readFiles,writeFiles`, via
  `b2 key create --bucket <bucket> grafetto-backup listBuckets,listFiles,readFiles,writeFiles`
  — the console's presets cannot express that combination. In use right now is
  the console's "Read and Write", which also grants `deleteFiles` (see #332).

  Read access is not optional: without `listFiles` the daily check cannot see
  the bucket at all, and without `readFiles` a restore has nothing to download.
  The original key was "Write Only" and had neither, which is why the check had
  never once passed.

Losing the application key costs a new application key — GitHub Secrets can't
be read back, but they can be replaced. Leaking it costs an attacker the
ability to *add* files to the bucket, and nothing else: no reading the dumps,
no deleting them.

Cloudflare R2, Hetzner Storage Box, or any S3 endpoint work identically — only
`BACKUP_REMOTE` and the two secrets change.

### Restoring

Rehearsed end to end on 28.07 (#315, and the drill half of #314 §9) — the
timings and the verification below are from that run, not from theory. What
has *not* been rehearsed is the last step, promoting a restored database on
the live box; treat that one as untested-in-anger.

`.dump` files are custom-format, so `pg_restore` — not `psql`.

**Use `docker exec`, not `docker compose exec`.** Every `docker compose -f
docker-compose.prod.yml ...` command needs `SERVER_IMAGE` set or it dies with
`required variable SERVER_IMAGE is missing a value` before doing anything —
the compose file interpolates the image tag the deploy passes in. At 3am that
error reads like the stack is broken when it is only the shell that is. The
container is `art-lessons-postgres-1`.

#### 1. Get a dump, and know it is intact

```sh
cd /opt/art-lessons
set -a; . ./backup.env; set +a          # the b2: remote lives in these vars

# If the box still has its disk, the newest local dump is the fastest source:
ls -1t /var/backups/art-lessons/*.dump | head -1

# Either way, check the off-site copy matches before trusting either:
rclone check /var/backups/art-lessons/<file>.dump b2:Grafetto   # "0 differences found"

# If the box is gone, pull from off-site instead (~6 min for 293 MB):
rclone copy b2:Grafetto/<file>.dump .
```

#### 2. Restore into a scratch database first

Never straight over the live one: `pg_restore -c` drops every object it is
about to recreate, so a wrong file or a half-finished run leaves nothing to go
back to.

```sh
docker exec art-lessons-postgres-1 createdb -U art_lessons art_lessons_restore
docker exec -i art-lessons-postgres-1 pg_restore -U art_lessons \
  -d art_lessons_restore --no-owner --no-acl \
  < /var/backups/art-lessons/<file>.dump
```

293 MB restored in 40 s on a laptop; allow more on the VPS's single core.

#### 3. Verify before trusting it

Row counts first — every table, exact:

```sh
docker exec -i art-lessons-postgres-1 psql -U art_lessons -d art_lessons_restore -tAF' ' <<'SQL'
select table_name,
       (xpath('/row/cnt/text()', query_to_xml(
          format('select count(*) as cnt from %I.%I', table_schema, table_name),
          false, true, '')))[1]::text::bigint as rows
from information_schema.tables where table_schema='public' order by table_name;
SQL
```

Equal row counts are not equal data, so hash the rows themselves — run this
against both the restored database and the source, if the source still exists:

```sh
docker exec -i art-lessons-postgres-1 psql -U art_lessons -d art_lessons_restore -tA <<'SQL'
select 'Operation    ' || md5(string_agg(t::text, '|' order by t::text)) from "Operation" t
union all select 'RoomSnapshot ' || md5(string_agg(t::text, '|' order by t::text)) from "RoomSnapshot" t
union all select 'User         ' || md5(string_agg(t::text, '|' order by t::text)) from "User" t
union all select 'Room         ' || md5(string_agg(t::text, '|' order by t::text)) from "Room" t;
SQL
```

`RoomSnapshot` is the one to watch: it holds the baked binary snapshots, so it
is where a corrupted round trip would show up first.

#### 4. Promote it

```sh
SERVER_IMAGE=<tag> docker compose -f docker-compose.prod.yml stop server  # nothing writes mid-swap
docker exec art-lessons-postgres-1 psql -U art_lessons -d postgres \
  -c 'ALTER DATABASE art_lessons RENAME TO art_lessons_broken' \
  -c 'ALTER DATABASE art_lessons_restore RENAME TO art_lessons'
cd /opt/art-lessons
SERVER_IMAGE=<tag from the last green deploy> docker compose -f docker-compose.prod.yml start server
```

Keep `art_lessons_broken` until the app has been exercised — rooms open,
strokes replay, a lesson runs. Migrations are already inside the dump: do not
run `prisma migrate deploy` against a restored database until you have
confirmed which migration it was taken at.

## Known gaps / deliberately deferred

- No rollback automation — a bad deploy needs a manual `git reset` to the
  last good commit + rerunning `deploy.sh` by hand. Fine at today's scale
  (one operator), worth revisiting if that changes.
- No staging environment — `main` is directly production. Matches this
  project's actual review process (PRs gate on CI, not on a staging deploy).
- Monitoring is GitHub-cron-based (`.github/workflows/uptime.yml`, #178):
  good enough to learn about an outage before a teacher reports it, but its
  schedule is best-effort and only runs from the default branch, so a *missing*
  run proves nothing. A free UptimeRobot-class monitor is the upgrade if prod
  ever needs detection independent of this repo.
- Backups are not encrypted at rest off-site — B2 holds them under a
  bucket-scoped key. Worth revisiting when the data is other people's students
  rather than test rooms.

## Brush catalog and personal uploads

The server Docker build unpacks the bundled stock archive pinned in `scripts/brush-import/stock-catalog.json` with
`scripts/brush-import/fetch-stock.mjs`, verifying its pinned SHA-256. It contains
the stock Krita catalog, licensed third-party brushes, their resources and Grafetto-generated sample PNGs. The image
packages that catalog, the dedicated static preview renderer, system Chromium and
the Python importer. Neither QA bindings nor user libraries enter this artifact.
The named `brush_data` volume stores personal uploads, favorite references, immutable
room brush history and generated previews across container replacements. Preserve it
alongside PostgreSQL in backups; never run compose down with `--volumes` on production.
The renderer reads packaged assets inside an isolated browser context; it opens no
additional public service/port and does not depend on the QA frontend.

For a manual image build, first build `apps/web`; the production Docker context
requires that static artifact. The stock archive is verified inside Docker.

Brush backups: each verified database dump has a same-timestamp `.brushes.tar.gz`
archive of the persistent CAS and owner/room metadata. Restore both together into
the stopped stack, retaining file ownership. Jobs, temporary conversions and writer
locks are excluded. Local rotation and configured off-site uploads cover both files.
