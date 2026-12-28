#!/usr/bin/env bash
# R-915 on the iPhone (28 Dec 2026): "Start as a new member" / "Remove test member" and what the iPhone keeps.
# An iPhone keeps its Keychain (where the sign-in lives) when an app is deleted, an Android phone does not. So:
#   A  join, start again: the sign-in is really in the Keychain (else the rest proves nothing)
#   B  reset, app deleted and installed again: the welcome shows, the old sign-in is gone and never sent
#   C  the same number joins again: a new account and a new gym member
#   D  reset, app NOT deleted: what shows, and the way on
# Needs: UDID, OUT, GITHUB_WORKSPACE, APP (today's app), PREV_APP + PREV_TAG (the released one).
# Our server names go to this Mac (reset_standin.py), so the app is unchanged and the live server gets nothing.
set -u
B=com.mettleup.app
QA="$GITHUB_WORKSPACE/apps/mobile/qa"
W="$RUNNER_TEMP/reset"
LOG="$OUT/reset-server.log"
KC="$HOME/Library/Developer/CoreSimulator/Devices/$UDID/data/Library/Keychains/keychain-2-debug.db"
NAMES="app.mettleup.fit forgeai.aakashpahuja.in hdxzqbdiokjklnypfisq.supabase.co"
bad=0
say() { echo "$*" | tee -a "$OUT/reset-proof.txt"; }
no() { say "::error::$*"; bad=1; }
mkdir -p "$W" "$OUT/shots"

# ---- the stand-in server, trusted by this simulator only
( cd "$W"
  openssl req -x509 -newkey rsa:2048 -nodes -days 30 -subj "/CN=MettleUp test root" -keyout root.key -out root.pem \
    -addext "basicConstraints=critical,CA:TRUE" -addext "keyUsage=critical,keyCertSign"
  openssl req -newkey rsa:2048 -nodes -subj "/CN=app.mettleup.fit" -keyout leaf.key -out leaf.csr
  printf 'subjectAltName=%s\nextendedKeyUsage=serverAuth\nbasicConstraints=CA:FALSE\n' \
    "$(for n in $NAMES; do printf 'DNS:%s,' "$n"; done | sed 's/,$//')" > leaf.ext
  openssl x509 -req -in leaf.csr -CA root.pem -CAkey root.key -CAcreateserial -days 30 -sha256 -extfile leaf.ext -out leaf.pem
) > "$OUT/reset-cert.log" 2>&1 || { echo "::error::no test certificate, see reset-cert.log"; exit 1; }
xcrun simctl keychain "$UDID" add-root-cert "$W/root.pem" || { echo "::error::the simulator did not take the test certificate"; exit 1; }
for n in $NAMES; do echo "127.0.0.1 $n" | sudo tee -a /etc/hosts > /dev/null; done
sudo dscacheutil -flushcache; sudo killall -HUP mDNSResponder
sudo python3 "$GITHUB_WORKSPACE/scripts/ci/reset_standin.py" "$W/leaf.pem" "$W/leaf.key" "$LOG" > "$OUT/reset-server-out.log" 2>&1 &
trap 'sudo pkill -f reset_standin.py; for n in '"$NAMES"'; do sudo sed -i "" "/127.0.0.1 $n/d" /etc/hosts; done' EXIT
sleep 3
reset_now() { curl -sf --cacert "$W/root.pem" -X POST -d '{}' https://app.mettleup.fit/test/reset > /dev/null; }
reset_now || { echo "::error::the stand-in server does not answer"; cat "$OUT/reset-server-out.log"; exit 1; }

kept() { sqlite3 "$KC" "SELECT count(*) FROM genp WHERE agrp LIKE '%mettleup%'" 2>/dev/null || echo "?"; }
lines() { wc -l < "$LOG" | tr -d ' '; }
since() { tail -n +"$(($1 + 1))" "$LOG"; }

# $1 flow, $2 tag. Never a clean state in a flow: these steps delete and install the app themselves.
flow() {
  maestro --device "$UDID" test -e TAG="$2" -e NUM=9876500122 "$QA/$1.yaml" \
    --test-output-dir "$OUT/maestro-$1-$2" --debug-output "$OUT/maestro-$1-$2" > "$OUT/maestro-$1-$2.log" 2>&1
  local rc=$?
  xcrun simctl io "$UDID" screenshot "$OUT/shots/ios-r915-$2-$1-end.png" > /dev/null 2>&1
  tail -12 "$OUT/maestro-$1-$2.log"
  return $rc
}
fresh_install() {
  xcrun simctl terminate "$UDID" $B 2> /dev/null
  xcrun simctl uninstall "$UDID" $B
  say "   Keychain rows after the app was deleted: $(kept)"
  xcrun simctl install "$UDID" "$1" || { no "$2: the app did not install"; return 1; }
}

# A simulator app built without signing may get no Keychain (-34018). Signed ad hoc with a group of its own, it does. The
# code of the app stays the same.
SIGNED=0
sign() {
  cat > "$W/keys.plist" <<X
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>application-identifier</key><string>TESTTEAM01.$B</string>
<key>keychain-access-groups</key><array><string>TESTTEAM01.$B</string></array>
</dict></plist>
X
  codesign --force --deep --sign - --entitlements "$W/keys.plist" "$1" 2>&1 | tail -2
}

story() {  # $1 the app, $2 its tag
  say "== $2: $(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$1/Info.plist")"
  fresh_install "$1" "$2" || return
  # A
  flow ios-r915-join "$2-a" || { no "$2 A: the member did not get in"; return; }
  local acc n rows
  acc=$(grep -oE 'PHONE ACCOUNT [0-9]+' "$LOG" | tail -1 | grep -oE '[0-9]+')
  xcrun simctl terminate "$UDID" $B; n=$(lines)
  xcrun simctl launch "$UDID" $B > /dev/null; sleep 25
  rows=$(kept); say "$2 A: account $acc joined. Keychain rows: $rows"
  if [ "$SIGNED" = 0 ] && ! since "$n" | grep -q "by account $acc "; then
    say "$2 A: this unsigned test app cannot use the Keychain. Sign both copies for the simulator and start again."
    sign "$PREV_APP"; sign "$APP"; SIGNED=1; reset_now; story "$1" "$2"; return
  fi
  if since "$n" | grep -q "by account $acc "; then say "ok $2 A: the sign-in of account $acc was still there after a new start"
  else no "$2 A: the sign-in did not live in the Keychain, so B proves nothing"; fi
  # B
  reset_now
  fresh_install "$1" "$2" || return
  n=$(lines)
  if flow ios-r915-fresh "$2-b"; then say "ok $2 B: the welcome page shows, no old gym"; else no "$2 B: the welcome page did not show"; fi
  # C
  if flow ios-r915-join "$2-c"; then say "ok $2 C: the same number got in"; else no "$2 C: the same number did not get in"; fi
  if since "$n" | grep -q "(GONE)"; then no "$2 B: the old sign-in was sent again"; else say "ok $2 B: the old sign-in was never sent again"; fi
  if since "$n" | grep -q "PHONE ACCOUNT $((acc + 1)) NEW" && since "$n" | grep -q "JOINED as gym member"; then say "ok $2 C: a new account $((acc + 1)) and a new gym member"
  else no "$2 C: not a new account or not a new gym member"; fi
  say "$2 C: Keychain rows: $(kept)"
  # D
  xcrun simctl terminate "$UDID" $B
  reset_now; n=$(lines)
  if flow ios-r915-kept "$2-d"; then say "ok $2 D: the app let the old gym go"; else no "$2 D: see the pictures"; fi
  since "$n" | sort -k2 | cut -d' ' -f2- | uniq -c | sort -rn | head -20
}

story "$PREV_APP" "$PREV_TAG"
story "$APP" today
grep -hE "34018|entitlement|\[account\]" "$OUT/simulator.log" 2>/dev/null | cut -c1-220 | sort | uniq -c | sort -rn | head -20
find "$GITHUB_WORKSPACE" "$HOME/.maestro" "$OUT"/maestro-ios-r915-* -name 'ios-r915-*.png' -not -path "$OUT/shots/*" -exec cp {} "$OUT/shots/" \; 2> /dev/null
echo "---- the result"; cat "$OUT/reset-proof.txt"
exit $bad
