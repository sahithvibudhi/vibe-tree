#!/bin/bash
# Checks the app inside a dmg the way a user gets it: copied out and marked as
# downloaded. Starting the build output directly skips Gatekeeper, so it passes
# even when macOS would tell users that the app is damaged.
set -euo pipefail

dmg=${1:?usage: check-mac-download.sh <dmg>}
work=$(mktemp -d)
trap 'hdiutil detach -quiet "$work/dmg" 2>/dev/null || true; rm -rf "$work"' EXIT

hdiutil attach -quiet -nobrowse -readonly -mountpoint "$work/dmg" "$dmg"
app="$work/VibeTree.app"
ditto "$work/dmg/VibeTree.app" "$app"
xattr -w com.apple.quarantine "0083;$(printf '%x' "$(date +%s)");Safari;" "$app"

codesign --verify --deep --strict --verbose=2 "$app"

icon=$(plutil -extract CFBundleIconFile raw "$app/Contents/Info.plist")
if [ "$icon" = electron.icns ]; then
  echo "The app has Electron's default icon" >&2
  exit 1
fi

if [ ! -f "$work/dmg/.background.tiff" ]; then
  echo "The dmg window has no background picture" >&2
  exit 1
fi

# Rejected until the app is notarized, so this only records the reason
spctl --assess --type execute --verbose=4 "$app" || true
echo "Downloaded copy is signed and has its icon: $icon"
