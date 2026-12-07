# שרת מקומי לדשבורד (127.0.0.1 בלבד):
# - מגיש את הקבצים בלי cache, כדי שכל עדכון יופיע מיד ברענון.
# - /api/creds: שומר פרטי כניסה ב־Keychain של המק. אף פעם לא מחזיר אותם, רק אילו שדות שמורים.
# - /api/pull: מריץ את תוכנת האיסוף (collector/collect.mjs) ומחזיר את התוצאה.
# בקשות שמשנות משהו מתקבלות רק מהדשבורד עצמו (Origin) ורק כ־JSON, כדי שאתר אחר לא יוכל לשלוח אותן.
import functools, http.server, json, os, subprocess, sys, threading

PORT, DIRECTORY = int(sys.argv[1]), sys.argv[2]
SUPPORT = os.path.dirname(os.path.abspath(DIRECTORY))
COLLECTOR = os.path.join(SUPPORT, 'collector')
NODE = next((p for p in (os.path.join(SUPPORT, 'node', 'bin', 'node'), '/opt/homebrew/bin/node', '/usr/local/bin/node') if os.path.exists(p)), 'node')
ORIGINS = {f'http://localhost:{PORT}', f'http://127.0.0.1:{PORT}'}
# אתר זר יכול להפנות את הכתובת שלו למחשב הזה (DNS rebinding). אז עונים רק כשה־Host הוא המחשב עצמו
HOSTS = {f'localhost:{PORT}', f'127.0.0.1:{PORT}'}
# משיכה אחת בכל פעם: שתיים במקביל נכנסות פעמיים לכל בנק (מגדל וישראכרט חוסמים) ודורסות את היומן
PULL_LOCK = threading.Lock()
# האתרים ושדות הכניסה שלהם: מאותו קובץ שהדשבורד והתוכנה קוראים (app/sites.js)
with open(os.path.join(DIRECTORY, 'sites.js'), encoding='utf-8') as _f:
    _src = _f.read()
SITES = json.loads(_src[_src.index('{'):_src.rindex('}') + 1])
FIELDS = {f'hon.{k}': [f for f, _ in v['fields']] for k, v in SITES.items()}

def has_item(service, field):
    r = subprocess.run(['/usr/bin/security', 'find-generic-password', '-s', service, '-a', field],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return r.returncode == 0

class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def log_message(self, *a):
        pass

    def send_json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.headers.get('Host') not in HOSTS:
            return self.send_json(403, {'error': 'forbidden'})
        if self.path == '/api/user-rules':
            # כשהדשבורד נפתח עם זיכרון ריק, הוא מחזיר מכאן את מה שהמשתמש קבע לפני שהוא שומר משהו
            try:
                with open(os.path.join(SUPPORT, 'user-rules.json'), encoding='utf-8') as f:
                    return self.send_json(200, json.load(f))
            except (OSError, ValueError):
                return self.send_json(200, {})
        if self.path == '/api/accounts':
            # רשימת החשבונות (נבנית מהמשיכות): כדי שדשבורד ריק יכיר את החשבונות לפני המשיכה הבאה
            try:
                with open(os.path.join(SUPPORT, 'accounts.json'), encoding='utf-8') as f:
                    return self.send_json(200, json.load(f))
            except (OSError, ValueError):
                return self.send_json(200, {})
        if self.path == '/api/pulls':
            # ארכיון המשיכות (יתרות לכל יום), לבניית היסטוריית השווי מחדש כשהדפדפן נמחק
            import glob
            out = []
            for f in sorted(glob.glob(os.path.join(SUPPORT, 'pulls', '*.json'))):
                try:
                    with open(f, encoding='utf-8') as fh:
                        out.append({'date': os.path.basename(f)[:10], 'balances': json.load(fh).get('balances') or {}})
                except (OSError, ValueError):
                    pass
            return self.send_json(200, out)
        if self.path == '/api/bank-history':
            # תנועות העו"ש שנשמרו מכל המשיכות (collector), לתיקון חד־פעמי של ימים שנמחקו בדשבורד
            try:
                with open(os.path.join(SUPPORT, 'bank-history.json'), encoding='utf-8') as f:
                    return self.send_json(200, json.load(f))
            except (OSError, ValueError):
                return self.send_json(200, {})
        if self.path == '/api/creds':
            return self.send_json(200, {s: {f: has_item(s, f) for f in fs} for s, fs in FIELDS.items()})
        if self.path == '/api/history-isracard':
            try:
                with open(os.path.join(SUPPORT, 'history-isracard.json'), encoding='utf-8') as f:
                    return self.send_json(200, json.load(f))
            except (OSError, ValueError):
                return self.send_json(200, {})
        if self.path == '/api/last-pull':
            try:
                with open(os.path.join(SUPPORT, 'last-pull.json'), encoding='utf-8') as f:
                    return self.send_json(200, json.load(f))
            except (OSError, ValueError):
                return self.send_json(200, {})
        if self.path == '/api/last-known':
            try:
                with open(os.path.join(SUPPORT, 'last-known.json'), encoding='utf-8') as f:
                    return self.send_json(200, json.load(f))
            except (OSError, ValueError):
                return self.send_json(200, {})
        if self.path == '/api/journal':
            # יומן המשיכות: מה השתנה בכל משיכה (collector/journal.mjs)
            try:
                with open(os.path.join(SUPPORT, 'journal.json'), encoding='utf-8') as f:
                    return self.send_json(200, json.load(f))
            except (OSError, ValueError):
                return self.send_json(200, [])
        if self.path == '/api/progress':
            try:
                with open(os.path.join(SUPPORT, 'progress.json'), encoding='utf-8') as f:
                    return self.send_json(200, json.load(f))
            except (OSError, ValueError):
                return self.send_json(200, {'running': False, 'steps': []})
        return super().do_GET()

    def do_POST(self):
        if self.headers.get('Host') not in HOSTS or self.headers.get('Origin') not in ORIGINS or 'application/json' not in (self.headers.get('Content-Type') or ''):
            return self.send_json(403, {'error': 'forbidden'})
        try:
            data = json.loads(self.rfile.read(int(self.headers.get('Content-Length') or 0)) or b'{}')
        except ValueError:
            return self.send_json(400, {'error': 'bad json'})
        if self.path == '/api/creds':
            saved = []
            for service, fields in FIELDS.items():
                for field in fields:
                    value = (data.get(service) or {}).get(field)
                    if not value:
                        continue
                    subprocess.run(['/usr/bin/security', 'add-generic-password', '-U', '-s', service, '-a', field,
                                    '-l', f'הון: {service} {field}', '-w', value], check=True,
                                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                    saved.append(f'{service}/{field}')
            # פרטי כניסה חדשים לאתר שחיכה למשתמש (סיסמה פגה): המשיכה האוטומטית מנסה אותו שוב
            sp = os.path.join(SUPPORT, 'status.json')
            try:
                with open(sp, encoding='utf-8') as f:
                    st = json.load(f)
                for site in {x.split('/')[0][4:] for x in saved}:
                    if (st.get(site) or {}).get('state') == 'needs_user':   # חסימה או מונה של ישראכרט נשארים
                        st.pop(site, None)
                with open(sp, 'w', encoding='utf-8') as f:
                    json.dump(st, f, ensure_ascii=False, indent=1)
            except (OSError, ValueError):
                pass
            return self.send_json(200, {'saved': saved})
        if self.path == '/api/user-rules':
            # הכללים שהמשתמש לימד בדשבורד (בית עסק ← קטגוריה) והמנויים שהוסתרו. בלי שום נתון כספי.
            rules = data.get('rules') if isinstance(data.get('rules'), dict) else {}
            hidden = data.get('notRecurring') if isinstance(data.get('notRecurring'), list) else []
            flow = data.get('flowClass') if isinstance(data.get('flowClass'), dict) else {}
            trip = data.get('trip') if isinstance(data.get('trip'), dict) else None
            target = data.get('savingsTarget')
            goal = data.get('savingsGoal')
            prof = data.get('profile') if isinstance(data.get('profile'), dict) else None
            def clean_answer(v):
                if isinstance(v, bool) or v is None: return None
                if isinstance(v, (int, float)): return v
                if isinstance(v, str): return v[:40]
                if isinstance(v, list): return [str(x)[:40] for x in v[:20]]
                return None
            profile = None
            if prof and isinstance(prof.get('answers'), dict):
                profile = {'answers': {str(k)[:40]: clean_answer(v) for k, v in list(prof['answers'].items())[:40]}}
            clean = {'rules': {str(k)[:120]: str(v)[:30] for k, v in list(rules.items())[:2000]},
                     'notRecurring': [str(k)[:120] for k in hidden[:500]],
                     'catBudgets': {str(k)[:40]: v for k, v in list((data.get('catBudgets') if isinstance(data.get('catBudgets'), dict) else {}).items())[:60] if isinstance(v, (int, float)) and 0 <= v < 1_000_000},
                     'excluded': [str(k)[:200] for k in (data.get('excluded') if isinstance(data.get('excluded'), list) else [])[:2000]],
                     'goals': [{'id': str(g.get('id', ''))[:40], 'name': str(g.get('name', ''))[:60], 'amount': g.get('amount') if isinstance(g.get('amount'), (int, float)) else 0, 'saved': g.get('saved') if isinstance(g.get('saved'), (int, float)) else 0, 'date': str(g.get('date', ''))[:10], 'done': bool(g.get('done'))} for g in (data.get('goals') if isinstance(data.get('goals'), list) else [])[:50] if isinstance(g, dict)],
                     'yesRecurring': [str(k)[:120] for k in (data.get('yesRecurring') if isinstance(data.get('yesRecurring'), list) else [])[:500]],
                     'flowClass': {str(k)[:120]: str(v)[:20] for k, v in list(flow.items())[:500] if v in ('salary', 'income', 'internal', 'expense')},
                     'savingsTarget': target if isinstance(target, (int, float)) and 0 < target < 100 else None,
                     'savingsGoal': goal if isinstance(goal, (int, float)) and 0 < goal < 10_000_000 else None,
                     'profile': profile,
                     'salaryDesc': str(data.get('salaryDesc'))[:120] if isinstance(data.get('salaryDesc'), str) else None,
                     'trip': {'name': str(trip.get('name', ''))[:60], 'amount': trip.get('amount') if isinstance(trip.get('amount'), (int, float)) else 0, 'date': str(trip.get('date', ''))[:10]} if trip else None,
                     # הטיול הגדול: תאריכים, ועסקאות שהוצאו ממנו (מפתח קבוע, כדי שיתאים גם בטלפון)
                     'bigTrip': {'from': str(bt.get('from') or '')[:10], 'to': str(bt.get('to'))[:10] if bt.get('to') else None,
                                 'fund': str(bt.get('fund'))[:60] if bt.get('fund') else None,   # חשבון שכולו לטיול (הקרן הכספית)
                                 'daily': bt.get('daily') if isinstance(bt.get('daily'), (int, float)) and 0 < bt.get('daily') < 100_000 else None,
                                 'spread': {str(k)[:200]: int(v) for k, v in list((bt.get('spread') if isinstance(bt.get('spread'), dict) else {}).items())[:2000] if isinstance(v, (int, float)) and 1 < v <= 60},
                                 'notes': {str(k)[:200]: str(v)[:200] for k, v in list((bt.get('notes') if isinstance(bt.get('notes'), dict) else {}).items())[:2000]},
                                 # המסלול (איזו מדינה מתי), והוצאות שאמרת שהן מהטיול
                                 'legs': [{'country': str(l.get('country'))[:40], 'from': str(l.get('from'))[:10], 'to': str(l.get('to'))[:10] if l.get('to') else None}
                                          for l in (bt.get('legs') if isinstance(bt.get('legs'), list) else [])[:50] if isinstance(l, dict) and l.get('country') and l.get('from')],
                                 'sure': {str(k)[:200]: 1 for k, v in list((bt.get('sure') if isinstance(bt.get('sure'), dict) else {}).items())[:2000] if v},
                                 # מדינה וקטגוריה שבחרת להוצאה
                                 'country': {str(k)[:200]: str(v)[:40] for k, v in list((bt.get('country') if isinstance(bt.get('country'), dict) else {}).items())[:2000] if v},
                                 'cat': {str(k)[:200]: str(v)[:20] for k, v in list((bt.get('cat') if isinstance(bt.get('cat'), dict) else {}).items())[:2000] if v},
                                 # הוצאות מלפני היציאה, והוצאות ידניות (עוד לא חויבו) עם החלק שלך
                                 'manual': [{'id': str(m.get('id'))[:60], 'date': str(m.get('date') or '')[:10], 'name': str(m.get('name') or '')[:100],
                                             'amount': m.get('amount') if isinstance(m.get('amount'), (int, float)) and 0 < m.get('amount') < 1_000_000 else 0,
                                             'cat': str(m.get('cat') or '')[:20], 'country': str(m.get('country') or '')[:40] or None,
                                             'back': m.get('back') if isinstance(m.get('back'), (int, float)) and 0 < m.get('back') < 1_000_000 else None,
                                             'share': m.get('share') if isinstance(m.get('share'), (int, float)) and 0 < m.get('share') <= 1 else 1,
                                             'match': str(m.get('match') or '')[:60] or None, 'txId': str(m.get('txId') or '')[:200] or None, 'paid': m.get('paid') is True, 'cash': m.get('cash') is True, 'note': str(m.get('note') or '')[:200],
                                             'spread': int(m.get('spread')) if isinstance(m.get('spread'), (int, float)) and 1 <= m.get('spread') <= 60 else 1}
                                            for m in (bt.get('manual') if isinstance(bt.get('manual'), list) else [])[:200] if isinstance(m, dict) and m.get('id')]} if isinstance(bt := data.get('bigTrip'), dict) else None,
                     # תנאי ההטבה בהלוואה: באיזה כרטיס, וכמה בחודש
                     'loanPerk': {'card': str(lp.get('card'))[:60], 'min': lp.get('min') if isinstance(lp.get('min'), (int, float)) and 0 < lp.get('min') < 100_000 else 2000} if isinstance(lp := data.get('loanPerk'), dict) and lp.get('card') else None,
                     'bigTripOut': [str(k)[:200] for k in (data.get('bigTripOut') if isinstance(data.get('bigTripOut'), list) else [])[:2000]]}
            with open(os.path.join(SUPPORT, 'user-rules.json'), 'w', encoding='utf-8') as f:
                json.dump(clean, f, ensure_ascii=False)
            return self.send_json(200, {'ok': True})
        if self.path == '/api/otp':
            # קוד חד־פעמי (SMS) מהדשבורד לתוכנת האיסוף שמחכה לו. נכתב לקובץ, והתוכנה מוחקת אותו אחרי השימוש.
            bank, code = data.get('bank'), str(data.get('code') or '').strip()
            if bank not in ('migdal',) or not code.isdigit() or len(code) > 10:
                return self.send_json(400, {'error': 'bad code'})
            path = os.path.join(SUPPORT, f'otp-{bank}.txt')
            with open(path, 'w') as f:
                f.write(code)
            os.chmod(path, 0o600)
            return self.send_json(200, {'ok': True})
        if self.path == '/api/pull':
            args = [NODE, 'collect.mjs'] + (['--only', data['only']] if data.get('only') in SITES else []) + (['--skip', ','.join(s for s in data['skip'] if s in SITES)] if isinstance(data.get('skip'), list) else []) + (['--mizrahi-days', str(int(data['mizrahiDays']))] if isinstance(data.get('mizrahiDays'), int) and 1 <= data['mizrahiDays'] <= 400 else []) + (['--force'] if data.get('force') else []) + (['--auto'] if data.get('auto') else []) + (['--show'] if data.get('show') else []) + (['--shots', os.path.join(SUPPORT, 'shots')] if data.get('debug') else [])
            if not PULL_LOCK.acquire(blocking=False):
                return self.send_json(200, {'errors': {'collector': 'משיכה אחרת כבר רצה. חכה שתסתיים'}})
            try:
                with open(os.path.join(SUPPORT, 'progress.json'), 'w', encoding='utf-8') as f:
                    json.dump({'running': True, 'steps': []}, f)
                r = subprocess.run(args, cwd=COLLECTOR, capture_output=True, timeout=300)
                return self.send_json(200, json.loads(r.stdout or b'{}') if r.stdout else {'errors': {'collector': r.stderr.decode()[-400:]}})
            except subprocess.TimeoutExpired:
                return self.send_json(200, {'errors': {'collector': 'האיסוף לקח יותר מ־5 דקות ונעצר'}})
            finally:
                PULL_LOCK.release()
        return self.send_json(404, {'error': 'not found'})

http.server.ThreadingHTTPServer(('127.0.0.1', PORT), functools.partial(Handler, directory=DIRECTORY)).serve_forever()
