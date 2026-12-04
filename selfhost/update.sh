#!/usr/bin/env bash
set -euo pipefail
cd /home/kidspage/app
sudo -u kidspage git fetch -q origin main
install -d -o kidspage -g kidspage -m 755 /home/kidspage/site-data/assets/uploads
sudo -u kidspage cp -n /home/kidspage/app/dist/assets/uploads/* /home/kidspage/site-data/assets/uploads/
app_updated=0
if [ "$(sudo -u kidspage git rev-parse HEAD)" != "$(sudo -u kidspage git rev-parse origin/main)" ]; then
  # Production content regenerates these tracked pages, so their local output
  # must not block the next code update. Keep a reversible copy until build succeeds.
  generated_stash=0
  if ! sudo -u kidspage git diff --quiet -- dist/catalog.html dist/assets/games; then
    sudo -u kidspage git stash push -q -m 'Generated pages before update' -- dist/catalog.html dist/assets/games
    generated_stash=1
  fi
  if ! sudo -u kidspage git merge --ff-only -q origin/main; then
    if [ "$generated_stash" -eq 1 ]; then sudo -u kidspage git stash pop -q; fi
    exit 1
  fi
  sudo -u kidspage env CONTENT_FILE=/home/kidspage/site-data/content.json node build.mjs
  if [ "$generated_stash" -eq 1 ]; then sudo -u kidspage git stash drop -q 'stash@{0}'; fi
  app_updated=1
fi

caddy_source=/home/kidspage/app/selfhost/Caddyfile.domain
caddy_target=/etc/caddy/Caddyfile
if ! cmp -s "$caddy_source" "$caddy_target"; then
  caddy validate --config "$caddy_source" --adapter caddyfile
  install -o root -g root -m 644 "$caddy_source" "$caddy_target"
  systemctl reload caddy
fi

if [ "$app_updated" -eq 1 ]; then
  systemctl restart kidspage-admin.service
fi
