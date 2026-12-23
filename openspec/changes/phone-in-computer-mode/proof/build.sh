#!/usr/bin/env bash
# The three small test apps. Signed with the repo's own public debug key (apps/mobile/android/app/debug.keystore).
set -euo pipefail
cd "$(dirname "$0")"
KEY="$(git rev-parse --show-toplevel)/apps/mobile/android/app/debug.keystore"
BT="$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)"
JAR="$(ls -d "$ANDROID_HOME"/platforms/android-3[4-6]/android.jar | sort -V | tail -1)"
echo "tools $BT, $JAR"
mkdir -p apk
for a in scanner store mettleup; do
  W="$(mktemp -d)"
  "$BT/aapt2" link -I "$JAR" --manifest "apps/$a/AndroidManifest.xml" --min-sdk-version 24 --target-sdk-version 34 -o "$W/a.apk"
  javac -nowarn -source 8 -target 8 -classpath "$JAR" -d "$W/c" "apps/$a/Main.java"
  "$BT/d8" --lib "$JAR" --min-api 24 --output "$W" $(find "$W/c" -name '*.class')
  (cd "$W" && zip -q a.apk classes.dex)
  "$BT/zipalign" -f 4 "$W/a.apk" "$W/b.apk"
  "$BT/apksigner" sign --ks "$KEY" --ks-pass pass:android --key-pass pass:android --out "apk/$a.apk" "$W/b.apk"
done
ls -la apk
