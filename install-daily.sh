#!/bin/bash
# מתקין את המשיכה האוטומטית: daily-pull.sh רץ כל חצי שעה (הוא עצמו בודק שעה, שהמק ער, ומה כבר נמשך)
set -e
SUPPORT="$HOME/Library/Application Support/Hon"
cd "$(dirname "$0")"
cp daily-pull.sh "$SUPPORT/"
cp collector/*.mjs "$SUPPORT/collector/"
PL="$HOME/Library/LaunchAgents/com.hon.daily.plist"
cat > "$PL" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.hon.daily</string>
  <key>ProgramArguments</key><array><string>/bin/bash</string><string>$SUPPORT/daily-pull.sh</string></array>
  <key>StartInterval</key><integer>1800</integer>
  <key>StandardOutPath</key><string>$SUPPORT/daily.log</string>
  <key>StandardErrorPath</key><string>$SUPPORT/daily.log</string>
</dict></plist>
EOF
launchctl bootout "gui/$UID/com.hon.daily" 2>/dev/null || true
launchctl bootstrap "gui/$UID" "$PL"
echo "com.hon.daily: כל חצי שעה, 07:00–22:30"
