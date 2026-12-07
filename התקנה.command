#!/bin/bash
# התקנה של הון על המק: לחיצה כפולה וזהו.
# 1. מעתיק את הכל ל־Documents/Hon (או, כשמותקן מ־GitHub, עובד מתוך התיקייה עצמה, כדי שהעדכון היומי יוכל למשוך גרסאות חדשות)
# 2. מפעיל את האתר ברקע, כולל אחרי הפעלה מחדש של המחשב (רק על המחשב הזה, 127.0.0.1)
# 3. מתקין את תוכנת המשיכה מהבנקים (Node ו־Chrome נסתר, רק בפעם הראשונה)
# 4. שם קיצור דרך "הון" על שולחן העבודה ופותח את האתר בספארי
set -e
SRC="$(cd "$(dirname "$0")" && pwd)"
DOCS="$HOME/Documents/Hon"
[ -d "$SRC/.git" ] && DOCS="$SRC"
QUIET=0; [ "$1" = "--quiet" ] && QUIET=1   # מהעדכון היומי: בלי לפתוח את הדפדפן
SERVE="$HOME/Library/Application Support/Hon"   # השרת קורא מכאן, כדי שמק לא יחסום גישה ל־Documents
PORT=8787
PLIST="$HOME/Library/LaunchAgents/com.hon.dashboard.plist"

say() { osascript -e "display notification \"$1\" with title \"הון\"" >/dev/null 2>&1 || true; echo "$1"; }

# python3 מגיע עם כלי המפתחים של אפל. אם חסר — מבקשים להתקין ויוצאים.
if ! xcode-select -p >/dev/null 2>&1; then
  osascript -e 'display dialog "צריך רכיב קטן וחינמי של אפל (Command Line Tools).\n\nבחלון שייפתח לחץ Install, חכה שיסתיים, ואז לחץ שוב פעמיים על התקנה." buttons {"אישור"} default button 1 with title "הון"' >/dev/null 2>&1 || true
  xcode-select --install >/dev/null 2>&1 || true
  exit 0
fi

# 1. העתקה ל־Documents
mkdir -p "$DOCS"
if [ "$SRC" != "$DOCS" ]; then
  rsync -a --delete --exclude ".DS_Store" "$SRC/" "$DOCS/"
fi
xattr -dr com.apple.quarantine "$DOCS" 2>/dev/null || true

# 2. עותק לשרת + הפעלה אוטומטית
mkdir -p "$SERVE" && chmod 700 "$SERVE"   # רק המשתמש הזה יכול לקרוא את הנתונים
rsync -a --delete "$DOCS/app/" "$SERVE/app/"
cp "$DOCS/serve.py" "$SERVE/serve.py"
mkdir -p "$HOME/Library/LaunchAgents"
cat > "$PLIST" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.hon.dashboard</string>
  <key>ProgramArguments</key><array>
    <string>/usr/bin/python3</string><string>$SERVE/serve.py</string>
    <string>$PORT</string><string>$SERVE/app</string>
  </array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardErrorPath</key><string>$SERVE/server.log</string>
</dict></plist>
PL
launchctl bootout "gui/$(id -u)/com.hon.dashboard" >/dev/null 2>&1 || true
launchctl bootstrap "gui/$(id -u)" "$PLIST"

# 3. תוכנת המשיכה: Node (גרסה קבועה, נבדקת מול החתימה של nodejs.org) + israeli-bank-scrapers ו־Chrome נסתר
NODE_V=24.11.1
case "$(uname -m)" in arm64) ARCH=arm64; SUM=b05aa3a66efe680023f930bd5af3fdbbd542794da5644ca2ad711d68cbd4dc35 ;; *) ARCH=x64; SUM=096081b6d6fcdd3f5ba0f5f1d44a47e83037ad2e78eada26671c252fe64dd111 ;; esac
if [ ! -x "$SERVE/node/bin/node" ]; then
  say "מוריד את Node (פעם אחת, כ־50MB)..."
  TGZ="$(mktemp -d)/node.tgz"
  curl -fsSL "https://nodejs.org/dist/v$NODE_V/node-v$NODE_V-darwin-$ARCH.tar.gz" -o "$TGZ"
  echo "$SUM  $TGZ" | shasum -a 256 -c - >/dev/null || { say "ההורדה של Node לא תקינה. נסה שוב."; exit 1; }
  mkdir -p "$SERVE/node" && tar -xzf "$TGZ" -C "$SERVE/node" --strip-components 1 && rm -f "$TGZ"
fi
mkdir -p "$SERVE/collector"
cp "$DOCS"/collector/*.mjs "$DOCS"/collector/package.json "$DOCS"/collector/package-lock.json "$SERVE/collector/"
say "מתקין את תוכנת המשיכה (כמה דקות בפעם הראשונה)..."
(cd "$SERVE/collector" && PATH="$SERVE/node/bin:$PATH" npm ci --omit=dev --no-audit --no-fund >/dev/null)

# 4. קיצור דרך על שולחן העבודה
cat > "$HOME/Desktop/הון.webloc" <<WL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>URL</key><string>http://localhost:$PORT</string></dict></plist>
WL

# 5. משיכה אוטומטית (כל חצי שעה כשהמק ער; כל אתר פעם ביום) ועדכון יומי מ־GitHub
[ -f "$DOCS/install-daily.sh" ] && bash "$DOCS/install-daily.sh" >/dev/null
if [ -d "$DOCS/.git" ] && [ -f "$DOCS/update.sh" ]; then
  UPL="$HOME/Library/LaunchAgents/com.hon.update.plist"
  cat > "$UPL" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.hon.update</string>
  <key>ProgramArguments</key><array><string>/bin/bash</string><string>$DOCS/update.sh</string></array>
  <key>StartInterval</key><integer>21600</integer>
  <key>StandardOutPath</key><string>$SERVE/update.log</string>
  <key>StandardErrorPath</key><string>$SERVE/update.log</string>
</dict></plist>
PL
  launchctl bootout "gui/$(id -u)/com.hon.update" >/dev/null 2>&1 || true
  launchctl bootstrap "gui/$(id -u)" "$UPL"
fi

# מחכים שהשרת יעלה ופותחים
for i in $(seq 1 20); do curl -s -o /dev/null "http://127.0.0.1:$PORT/" && break; sleep 0.5; done
[ "$QUIET" = 1 ] && exit 0
open "http://localhost:$PORT"
say "הון מותקן. מעכשיו פשוט לחץ על הקיצור 'הון' בשולחן העבודה."
