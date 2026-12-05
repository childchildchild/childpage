# Self-hosted kidspage.ru

## Local preview on Windows

Requires the existing Node.js installation only. From the project directory run
`node local-preview.mjs`. Open `http://127.0.0.1:4174/` and
`http://127.0.0.1:4174/admin/`. Local test login: `localadmin`, password:
`LocalPreview2026!`. Stop with Ctrl+C. Port 4173 remains available for the old
static-only preview; use 4174 for the full site and admin API.

The downloaded snapshot is in ignored `local-data/`. Copy only `content.json`,
`revisions.json`, `activity.jsonl`, and `assets/uploads/` there. Never copy
`admin.env`, `users.json`, keys, sessions, or production analytics. A separate
working copy, generated site, and local accounts live in `local-data/runtime/`.
Normal restarts retain local edits and refresh the application code. Statistics
are artificial and reseeded on each start. The browser blocks external resources
and workers; the API worker and its build processes cannot make outgoing network
connections, including email or production requests. External image import is
disabled. Missing images use the existing flower image; absent video/audio stays
unavailable. The file lists are `local-data/missing-media.json` and
`local-data/external-resources.json`.

To update the snapshot:

1. Stop the local preview with Ctrl+C.
2. In PowerShell, run `Set-Location D:\1_site`.
3. Set `$key="$env:USERPROFILE\.ssh\kidspage_yc_ed25519"` and `$remote="kidspage@81.26.188.206"`.
4. Run `foreach ($file in @('content.json','revisions.json','activity.jsonl')) { scp -i $key "${remote}:/home/kidspage/site-data/$file" "local-data/$file"; if ($LASTEXITCODE -ne 0) { throw "Copy failed: $file" } }`.
5. Run `scp -r -i $key "${remote}:/home/kidspage/site-data/assets/uploads" "local-data/assets/"`; check the exit code is zero.
6. Run `node local-preview.mjs --refresh` to replace local material edits with the new snapshot; ordinary starts use `node local-preview.mjs`.

Test the isolated preview with `node --test selfhost/local-preview.test.mjs`
while the preview is stopped.

## Loading and saving performance

The login page loads `admin/login.js`; the admin application is imported only
after a valid session or successful login. Editor helpers load on first editor
open, image cropping on first crop, the calendar on first visit, and statistics
only when the statistics page is opened. Failed or superseded section loads do
not reopen a section after navigation. The homepage, search, catalogue and
stories share `content-data.js`; the obsolete `articles-data.js` is no longer
loaded or generated.

Saves retain content, revisions and activity immediately, but rebuild public
pages only when published material changes. Drafts, trash and future schedules
do not trigger a rebuild. Publishing, unpublishing, publication schedules becoming
due, public ordering changes and public slug changes still rebuild; failed public
builds retain the existing rollback behavior. Tests:
`node --test content/public-build.test.mjs content/lazy-workspace.test.mjs selfhost/users.test.mjs selfhost/local-preview.test.mjs`.

## Image optimization

`python optimize-images.py` audits local JPG/PNG assets and referenced uploads;
`python optimize-images.py --apply` migrates them after the preview is stopped.
It uses the installed Pillow WebP encoder, preserves PNG pixels losslessly,
keeps dimensions of newly encoded images, and reuses existing optimized assets.
PWA/Apple/social PNG icons, SVG, animations, WebP and AVIF remain unchanged.
Only smaller outputs are accepted. Site references, local materials, revision
archives and matching journal links are updated together. Originals and metadata
are backed up under ignored `local-data/image-backups/`; the migration report is
`.qa/image-optimization.json`. The script never connects to production.

New admin JPG uploads are converted in the browser when the WebP is smaller;
PNG is converted only if a pixel comparison confirms lossless output. GIF/APNG,
existing WebP/AVIF, unsupported browser encoders and files without a size benefit
retain their original format.

## Uploaded file lifecycle

Successful saves delete uploads that lost their last reference in materials and
the three retained previous versions. This covers permanently deleted articles,
stories, covers, rich blocks, video and audio. Drafts, scheduled materials, trash,
shared files and retained revisions protect their media. Removing an image from
an article therefore keeps it until its last recoverable version expires. Cleanup
runs only after the content, revisions and public build have committed; a failed
save does not delete media. Uploads not yet attached to a saved material are not
automatically swept, to protect editors working in another tab.

The update script no longer copies old uploads from `dist/assets/uploads` on
every deployment, which would resurrect deleted files. For a fresh installation,
copy those legacy files to the data directory once, before starting the service.
Local preview likewise imports uploads only on first start or explicit `--refresh`.

For files orphaned before this change, generate a read-only inventory:
`node selfhost/audit-uploads.mjs local-data`. It checks both the copied content
and revisions and prints filenames, sizes and total bytes, without reading
credentials or deleting files. A separate production cleanup needs review of a
fresh inventory; the local snapshot can be outdated. The copied source snapshot
and old files already tracked in Git are not modified by automatic cleanup.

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

   On first login, the configured accounts are imported into `users.json` next to
   the active `content.json`, outside the Git checkout on the server. Passwords
   are stored as salted scrypt hashes. The first configured account is the
   protected primary administrator. The optional second account keeps its
   existing material permissions; only the primary administrator initially
   manages users. After import, change accounts in the admin panel, not in
   environment variables. Keep `users.json` in protected backups together with
   content: it also stores material ownership. Existing materials initially
   belong to the primary administrator. Old sessions require a new login after
   this update. Password changes, permission changes and disabling an account
   invalidate its previous sessions. Keep the bootstrap environment configured.
4. Run `CONTENT_FILE=/home/kidspage/site-data/content.json node build.mjs`.
5. Install `kidspage-admin.service` and `kidspage-update.{service,timer}` under
   `/etc/systemd/system/`, then enable the admin service and timer.
6. Install `Caddyfile.domain` after the DNS A record points to the VM and ports
   80/443 are open.

Tests: `npm run test:selfhost`, `node api/admin.test.mjs`, and
`node --test selfhost/users.test.mjs`.

Admin subdomain:

- Create a DNS A record `admin.kidspage.ru.` pointing to `81.26.188.206`.
- The update timer applies changes to `Caddyfile.domain` automatically after
  they are pushed to `main`. It obtains the HTTPS certificate once DNS resolves.
- `https://admin.kidspage.ru/` serves the existing admin panel; its API stays
  on the same origin at `/api/admin`, with the existing login and host-only cookie.
- The existing `https://kidspage.ru/admin/` remains available during transition.
- The update timer applies both code and Caddy config changes from `main`.
