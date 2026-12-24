#!/bin/bash
# Opens a dmg in Finder, the way a user does, and takes a picture of the screen.
set -euo pipefail

dmg=${1:?usage: screenshot-dmg.sh <dmg> <png>}
png=${2:?usage: screenshot-dmg.sh <dmg> <png>}

volume=$(hdiutil attach -readonly -noautoopen "$dmg" | sed -n 's|.*\(/Volumes/.*\)|\1|p')
trap 'hdiutil detach -quiet "$volume"' EXIT

open "$volume"
sleep 8
screencapture -x "$png"
