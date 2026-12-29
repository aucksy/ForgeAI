#!/usr/bin/env bash
# Installs Playwright's Chromium for the admin-app checks (ci.yml "Panel crawl", qa-journeys.yml).
# Run from apps/dashboard (the folder whose node_modules holds Playwright).
#
# 11 Nov 2026 (CI 43039545112, three tries): inside GitHub's runner the Ubuntu mirror
# azure.archive.ubuntu.com would not resolve ("Temporary failure resolving"), so
# "playwright install --with-deps" could not fetch its fonts and failed the whole check, though
# every test had passed. GitHub's status page showed no outage. So, in order:
#   1. the normal install, with apt retrying each download 5 times;
#   2. the same with apt pointed at archive.ubuntu.com instead of the Azure mirror;
#   3. the browser alone (the runner image already carries Chrome's libraries), with a warning.
#
# 29 Dec 2026 (TF-580, CI 52495125385): the Azure mirror answered, but gave 30 kB per second. The system
# parts took 14 of the 30 minutes of "journeys (1 of 4)", and its last 20 tests had no time left. A slow
# answer now counts as no answer: steps 1 and 2 get INSTALL_LIMIT seconds each (a good install takes less
# than 60), then the next step runs. Self-test: scripts/ci/test_download_retry.py
set -u

# apt runs as root, so "timeout" alone cannot stop it: stop it by name, then mend its half-done work.
with_limit() {
  local limit="${INSTALL_LIMIT:-180}" code
  timeout -k 5 "$limit" "$@"; code=$?
  if [ "$code" = 124 ] || [ "$code" = 137 ]; then
    echo "::warning::CLOUD: the install took longer than $limit seconds (a slow Ubuntu mirror); going on with the next way"
    sudo pkill -x apt-get || true
    sleep 2
    sudo dpkg --configure -a >/dev/null 2>&1 || true
  fi
  return "$code"
}

echo 'Acquire::Retries "5";' | sudo tee /etc/apt/apt.conf.d/80-retries >/dev/null

if with_limit npx playwright install --with-deps chromium; then
  exit 0
fi

echo "::warning::Playwright's system packages failed to install; trying archive.ubuntu.com instead of the Azure mirror"
for f in /etc/apt/sources.list /etc/apt/sources.list.d/*.list /etc/apt/sources.list.d/*.sources; do
  [ -f "$f" ] && sudo sed -i 's#azure\.archive\.ubuntu\.com#archive.ubuntu.com#g' "$f"
done
if with_limit npx playwright install --with-deps chromium; then
  exit 0
fi

echo "::warning::Ubuntu's mirrors are unreachable; installing the browser without its system packages (the runner image has Chrome's libraries; a few extra fonts may be missing)"
npx playwright install chromium
