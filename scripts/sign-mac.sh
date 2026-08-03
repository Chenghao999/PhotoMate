#!/usr/bin/env bash
# Ad-hoc sign the built macOS app (no Apple Developer account needed).
# This clears the Gatekeeper "unidentified developer / malware" block for
# locally built apps. Requires the app to be built first (pnpm dist:mac).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APP_SRC="$ROOT/release/mac-arm64/PhotoMate.app"
VERSION="$(node -p "require('$ROOT/package.json').version")"
DMG="$ROOT/release/PhotoMate-$VERSION-arm64.dmg"

if [ ! -d "$APP_SRC" ]; then
  echo "App not found: $APP_SRC"
  echo "Run pnpm dist:mac first."
  exit 1
fi

SIG="$(codesign -dv "$APP_SRC" 2>&1 || true)"
if [ -n "$SIG" ] && ! echo "$SIG" | grep -q 'Signature=adhoc'; then
  echo "==> App is already signed with a real identity; rebuilding DMG from it"
  rm -f "$DMG"
  hdiutil create -volname PhotoMate -srcfolder "$APP_SRC" -ov -format UDZO "$DMG" -quiet
  xattr -dr com.apple.quarantine "$DMG" 2>/dev/null || true
  echo "DMG: $DMG"
  exit 0
fi

echo "==> Copying app to temp dir (away from synced folders)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
APP="$WORK/PhotoMate.app"
cp -R "$APP_SRC" "$APP"

echo "==> Ad-hoc signing $APP"
xattr -cr "$APP" # strip resource forks / FinderInfo / quarantine before signing
codesign --force --deep --sign - "$APP"

echo "==> Rebuilding DMG from the signed app"
rm -f "$DMG"
hdiutil create -volname PhotoMate -srcfolder "$APP" -ov -format UDZO "$DMG" -quiet
xattr -dr com.apple.quarantine "$DMG" 2>/dev/null || true

echo "==> Verifying signature"
codesign --verify --strict --deep "$APP"
echo "Signed OK"
echo "DMG: $DMG"
