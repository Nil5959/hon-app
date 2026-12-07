#!/bin/bash
# עדכון יומי מ־GitHub (LaunchAgent com.hon.update, כל 6 שעות): אם יש גרסה חדשה, מושך ומתקין שוב בשקט.
# הנתונים והסיסמאות לא נוגעים: הם ב־Application Support וב־Keychain, לא בתיקייה הזו
DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$DIR" || exit 0
OLD=$(git rev-parse HEAD)
git pull --ff-only -q 2>/dev/null || { echo "$(date '+%F %T') לא הצלחתי למשוך עדכון"; exit 0; }
[ "$(git rev-parse HEAD)" = "$OLD" ] && exit 0
echo "$(date '+%F %T') גרסה חדשה: $(git log -1 --format=%s)"
bash "$DIR/התקנה.command" --quiet
osascript -e 'display notification "הון עודכן לגרסה חדשה" with title "הון"' >/dev/null 2>&1 || true
