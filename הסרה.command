#!/bin/bash
# מפסיק את השרת, את המשיכה האוטומטית ואת העדכון, ומוחק את קיצור הדרך. הנתונים נשארים (למחיקה מלאה: למחוק את התיקייה שמוצגת בסוף).
for s in dashboard daily update; do
  launchctl bootout "gui/$(id -u)/com.hon.$s" >/dev/null 2>&1 || true
  rm -f "$HOME/Library/LaunchAgents/com.hon.$s.plist"
done
rm -f "$HOME/Desktop/הון.webloc"
osascript -e 'display dialog "השרת של הון הופסק.\n\nהנתונים נשארו ב:\n~/Library/Application Support/Hon\n\nהסיסמאות נשארו ב־Keychain (מתחילות ב־hon.). למחיקה מלאה: למחוק את התיקייה ואת הסיסמאות האלה." buttons {"אישור"} default button 1 with title "הון"' >/dev/null 2>&1 || true
