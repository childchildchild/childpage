#!/usr/bin/env bash
set -euo pipefail
cd /home/kidspage/app
sudo -u kidspage git fetch -q origin main
if [ "$(sudo -u kidspage git rev-parse HEAD)" = "$(sudo -u kidspage git rev-parse origin/main)" ]; then
  exit 0
fi
sudo -u kidspage git merge --ff-only -q origin/main
sudo -u kidspage env CONTENT_FILE=/home/kidspage/site-data/content.json node build.mjs
systemctl restart kidspage-admin.service
