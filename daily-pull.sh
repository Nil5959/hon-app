#!/bin/bash
# המשיכה האוטומטית (LaunchAgent com.hon.daily, כל חצי שעה): כל האתרים חוץ ממגדל ואינטראקטיב.
# אתר שכבר נמשך היום, שמחכה למשתמש (סיסמה) או שנכשל לפני רגע, מדולג (collector/status.mjs). רוב הריצות לא עושות כלום.
# עוברת דרך השרת המקומי, כדי שלא תרוץ במקביל למשיכה מהדשבורד. הדשבורד מכניס את התוצאה כשפותחים אותו.
DIR="$(cd "$(dirname "$0")" && pwd)"
# רק בין 07:00 ל־22:30
NOW=$((10#$(date +%H%M)))
[ "$NOW" -lt 700 ] || [ "$NOW" -gt 2230 ] && exit 0
# רק כשהמק באמת ער. כשהמכסה סגור המק מתעורר לשניות (DarkWake), בלי מסך, והמשיכה נקטעה באמצע
pmset -g systemstate | grep -q Graphics || exit 0
# caffeinate: המק לא נרדם באמצע המשיכה
RES=$(caffeinate -i curl -s -m 330 -X POST http://127.0.0.1:8787/api/pull -H 'Origin: http://127.0.0.1:8787' -H 'Content-Type: application/json' -d '{"skip":["migdal","ibkr"],"auto":true}')
# שורה ביומן (בלי סכומים) והתראה רק כשמצב של אתר השתנה, עם מה לעשות
printf '%s' "$RES" | /usr/bin/python3 -c '
import json, sys, subprocess, datetime
try: r = json.load(sys.stdin)
except ValueError: r = {"errors": {"collector": "השרת לא ענה"}}
e = r.get("errors") or {}
if "collector" in e and "כבר רצה" in e["collector"]: sys.exit()   # משיכה מהדשבורד רצה עכשיו
if not r.get("sites") and not e: sys.exit()                       # לא היה מה לנסות
src = open(sys.argv[1], encoding="utf-8").read()
names = {k: v["name"] for k, v in json.loads(src[src.index("{"):src.rindex("}") + 1]).items()}
print(datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S"), ", ".join(f"{k}: {v[:60]}" for k, v in e.items()) or "ok")
say = {"needs_user": "{n}: הסיסמה פגה או שגויה. מחליפים באתר שלהם ומעדכנים בהגדרות", "blocked": "{n} חסמו את המשיכה האוטומטית. ננסה שוב מחר",
       "broken": "{n}: המשיכה נכשלה ({m})", "ok": "{n} חזר לעבוד"}
msgs = [say[c["state"]].format(n=names.get(c["site"], c["site"]), m=(c.get("message") or "")[:60]) for c in r.get("changes") or [] if c["state"] in say]
if "collector" in e: msgs.append("המשיכה האוטומטית נכשלה: " + e["collector"][:80])
for m in msgs: subprocess.run(["osascript", "-e", "display notification " + json.dumps(m, ensure_ascii=False) + " with title \"הון\""], capture_output=True)
' "$DIR/app/sites.js"
exit 0
