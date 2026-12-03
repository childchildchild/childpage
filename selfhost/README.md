# Self-hosted kidspage.ru

The production VM runs Ubuntu, Caddy, and the Node admin API. Caddy serves
`dist/` and proxies `/api/admin` to the local Node service. Content and uploads
are kept outside the Git checkout so code updates cannot overwrite them.

Paths on the VM:

- `/home/kidspage/app` — public Git checkout and built site.
- `/home/kidspage/site-data/content.json` — editable content source.
- `/home/kidspage/site-data/assets/uploads` — uploaded media.
- `/home/kidspage/site-data/admin.env` — credentials and signing secret (mode 600).

The API binds only to `127.0.0.1:3000`. Caddy is the public entry point.
`kidspage-update.timer` checks the public repository every two minutes, rebuilds
the public pages, and validates/applies `selfhost/Caddyfile.domain` when it
changes. Admin saves update `content.json` and rebuild public pages immediately.
The VM backup must include both `site-data` and `app`.

The admin API checks publication schedules every 15 seconds and on startup.
Schedules are stored as UTC timestamps; the editor displays Moscow time.
Scheduled materials stay private until publication. Stories can also be moved
back to drafts automatically at their expiry time. Missed schedules are processed
when the API starts again. Retired `planned` materials are migrated to drafts.
The last three previous versions of each material are kept in
`site-data/revisions.json` (private, mode 600); include it in backups.

Initial deployment:

1. Clone the repository to `/home/kidspage/app`.
2. Copy `content/content.json` to `/home/kidspage/site-data/content.json`.
3. Create `admin.env` with `ADMIN_USER_ONE`, `ADMIN_PASSWORD_ONE`, and a long
   random `ADMIN_SESSION_SECRET`. Never commit this file.
4. Run `CONTENT_FILE=/home/kidspage/site-data/content.json node build.mjs`.
5. Install `kidspage-admin.service` and `kidspage-update.{service,timer}` under
   `/etc/systemd/system/`, then enable the admin service and timer.
6. Install `Caddyfile.domain` after the DNS A record points to the VM and ports
   80/443 are open.

Tests: `npm run test:selfhost` and `node api/admin.test.mjs`.

Admin subdomain:

- Create a DNS A record `admin.kidspage.ru.` pointing to `81.26.188.206`.
- The update timer applies changes to `Caddyfile.domain` automatically after
  they are pushed to `main`. It obtains the HTTPS certificate once DNS resolves.
- `https://admin.kidspage.ru/` serves the existing admin panel; its API stays
  on the same origin at `/api/admin`, with the existing login and host-only cookie.
- The existing `https://kidspage.ru/admin/` remains available during transition.
- The update timer applies both code and Caddy config changes from `main`.
