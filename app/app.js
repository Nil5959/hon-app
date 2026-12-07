(() => {
  'use strict';
  const H = window.Hon, C = window.HonCharts;
  const { esc, fmt, moneyTxt, nf2 } = H;

  // זיכרון ריק (כתובת אחרת, דפדפן אחר, היסטוריה שנמחקה): לפני ששומרים משהו מחזירים מהמחשב את מה שהמשתמש קבע,
  // אחרת השמירה הראשונה דורסת את user-rules.json (והטלפון מאבד יעדים, קופות וסיווגים)
  let hadState = false;
  try { hadState = !!localStorage.getItem('hon.v1'); } catch (e) { /* אין גישה לאחסון */ }
  const App = window.App = {
    state: H.load(),
    draft: null,
    pull: null,
    mounts: [],
    grew: false,
    ui: { month: null, card: '', cat: '', onlyFlagged: false, q: '', range: 'all' },
  };

  const NAV = [
    { key: 'home', label: 'בית', icon: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z' },
    // 6.12.2026: רק מה שחשוב. תזרים, מאזן, מאמן וקבועים ירדו מהתפריט (העמודים עדיין קיימים בכתובת שלהם)
    { key: 'trip', label: 'טיול גדול', icon: 'M2 16l20-8-4 10-5-3-3 4v-5l9-7' },
    { key: 'spending', label: 'אשראי', icon: 'M3 6h18v12H3zM3 10h18M7 15h4' },
    { key: 'bank', label: 'עו״ש', icon: 'M3 21h18M4 10h16M12 3l9 5H3zM6 10v8M10 10v8M14 10v8M18 10v8' },
    { key: 'settings', label: 'הגדרות', icon: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z' },
  ];
  const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

  // ---------- שמירה ----------
  // הכללים (בית עסק ← קטגוריה) והמנויים המוסתרים נשלחים לשרת המקומי כשהם משתנים, כדי שגם אתר הצפייה בטלפון יסווג כמו כאן
  let sentRules = null;
  function syncUserRules() {
    const S = App.state.settings || {};
    const payload = JSON.stringify({ rules: App.state.rules || {}, notRecurring: App.state.notRecurring || [], yesRecurring: App.state.yesRecurring || [], catBudgets: App.state.catBudgets || {}, excluded: App.state.excluded || [], goals: (App.state.goals || []).map(g => ({ id: g.id, name: g.name, amount: g.amount, saved: g.saved, date: g.date, done: g.done })), flowClass: App.state.flowClass || {}, savingsTarget: S.savingsTarget || null, savingsGoal: S.savingsGoal || null, salaryDesc: S.salaryDesc || null, profile: S.profile || null, trip: S.trip || null, bigTrip: S.bigTrip || null, loanPerk: S.loanPerk || null, bigTripOut: App.state.bigTripOut || [] });
    if (payload === sentRules || location.protocol === 'file:') return;
    sentRules = payload;
    fetch('/api/user-rules', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload }).catch(() => { sentRules = null; });
  }
  // פינת השאלות של המאמן
  document.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.id === 'qa-money') { const b = document.querySelector('[data-act="qa-money"]'); if (b) { e.preventDefault(); b.click(); } }
  });
  function qaAction(b) {
    const S = App.state.settings, P = S.profile = S.profile || { answers: {}, order: [] }, A = P.answers, id = b.dataset.q;
    P.order = P.order || [];
    const q = H.coachQuestions(A).find(x => x.id === id);
    const answer = v => { A[id] = v; P.order = P.order.filter(x => x !== id).concat(id); App.qaDraft = null; };
    switch (b.dataset.act) {
      case 'qa': answer(b.dataset.v === '' ? null : q && q.type === 'money' ? +b.dataset.v : isNaN(+b.dataset.v) ? b.dataset.v : +b.dataset.v); break;
      case 'qa-toggle': {
        const cur = App.qaDraft && App.qaDraft.id === id ? App.qaDraft.v : (A[id] || []).slice();
        const v = b.dataset.v, i = cur.indexOf(v); i < 0 ? cur.push(v) : cur.splice(i, 1);
        App.qaDraft = { id, v: cur }; b.setAttribute('aria-pressed', String(i < 0)); return;
      }
      case 'qa-multi': answer(App.qaDraft && App.qaDraft.id === id ? App.qaDraft.v : (A[id] || [])); break;
      case 'qa-money': {
        const n = H.parseNum(document.getElementById('qa-money').value);
        if (n == null || n < 0) { App.toast('צריך מספר, למשל 5000'); return; }
        answer(n); if (id === 'want' && n > 0) S.savingsGoal = n; break;
      }
      case 'qa-back': { const last = P.order.pop(); if (last) delete A[last]; break; }
      case 'qa-redo': delete A[id]; P.order = P.order.filter(x => x !== id); break;
      case 'qa-restart': P.answers = {}; P.order = []; break;
      case 'qa-goal': S.savingsGoal = +b.dataset.v; App.toast('היעד עודכן: ' + H.moneyTxt(+b.dataset.v) + ' בחודש'); break;
    }
    // סיימנו את כל השאלות ואין יעד: היעד הוא מה שהמאמן ממליץ
    const pr = H.coachProfile(App.state);
    if (!pr.next && !S.savingsGoal && pr.goal) S.savingsGoal = Math.round(pr.goal);
    App.save(); render();
    const card = document.querySelector('.qa-card'); if (card && b.dataset.act !== 'qa-goal') card.scrollIntoView({ block: 'nearest' });
    const inp = document.getElementById('qa-money'); if (inp) inp.focus();
  }

  App.save = function () {
    try { H.persist(App.state); }
    catch (e) { App.toast('השמירה נכשלה: ' + e.message); }
    syncUserRules();
  };

  // ---------- טיוטת עדכון יתרות ----------
  const cx = () => H.makeCalc(App.state);
  const sortedSnaps = () => [...App.state.snapshots].sort((a, b) => a.date.localeCompare(b.date));
  App.newDraft = function () {
    const last = sortedSnaps().pop();
    // חשבון מוסתר לא ממשיך לעדכון חדש (ההיסטוריה שלו נשמרת בעדכונים הקודמים)
    const values = Object.assign({}, last ? last.values : {});
    for (const a of App.state.accounts) if (a.archived) delete values[a.id];
    return { id: null, date: H.today(), usd: last ? last.usd : 3.7, values, touched: {}, pulled: {} };
  };
  App.prevOfDraft = () => sortedSnaps().filter(s => s.id !== App.draft.id && s.date <= App.draft.date).pop();
  App.draftSummaryHTML = function () {
    const c = cx().calc({ values: App.draft.values, usd: App.draft.usd });
    const p = App.prevOfDraft(), pc = p ? cx().calc(p) : null;
    const d = pc ? c.net - pc.net : null;
    return `<div class="muted small">שווי נקי</div><div class="hero num">${moneyTxt(c.net)}</div>
      ${pc ? `<p class="small">${Math.round(d) === 0 ? '<span class="faint">ללא שינוי</span>' : `<span class="${d > 0 ? 'pos' : 'neg'}">${d > 0 ? '▲' : '▼'} <span class="num">${moneyTxt(Math.abs(d))}</span></span>`} <span class="muted">מול ${fmt.dayShort(p.date)}</span></p>` : ''}`;
  };
  function saveDraft(auto) {
    const D = App.draft, c = cx(), values = {};
    for (const [id, v] of Object.entries(D.values)) {
      const a = App.state.accounts.find(x => x.id === id);
      if (!a || v == null) continue;
      values[id] = c.isDebt(a) ? -Math.abs(v) : v;
    }
    if (!Object.keys(values).length) { App.toast('לא הוזנה אף יתרה'); return; }
    const same = App.state.snapshots.find(s => s.date === D.date && s.id !== D.id);
    // משיכה אוטומטית מחליפה בשקט את המאזן של אותו יום (נקודה אחת ליום בהיסטוריה)
    if (same && !auto && !confirm(`כבר יש מאזן מ־${fmt.day(D.date)}. להחליף אותו?`)) return;
    if (same) App.state.snapshots = App.state.snapshots.filter(s => s !== same);
    const snap = { id: D.id || H.uid('snap'), date: D.date, usd: Number(D.usd) || 0, values };
    App.state.snapshots = App.state.snapshots.filter(s => s.id !== snap.id).concat(snap);
    App.save();
    App.draft = null;
    if (auto) return snap;
    App.toast('המאזן נשמר');
    go('accounts');
  }


  const PULL_STATUS = {
    pending: ['·', 'ממתין'], running: ['·', 'קורא מהאתר'], ok: ['✓', ''], fresh: ['✓', 'כבר נמשך היום'], held: ['✓', 'בלי כניסה. הערך האחרון'],
    login: ['!', 'לא מחובר. היכנס לאתר ונסה שוב.'], needlogin: ['→', 'מחכה שתתחבר בלשונית שנפתחה'], notfound: ['!', 'לא נמצא בעמוד. אולי האתר השתנה, כדאי ללמד מחדש.'], error: ['!', 'שגיאה'],
  };
  // ---------- שרת מקומי: Keychain ותוכנת האיסוף ----------
  async function api(path, body) {
    const r = await fetch(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
    return r.json();
  }
  async function loadCredStatus() {
    let st;
    try { st = await api('/api/creds'); } catch (e) { return; }
    // אילו אתרים מחוברים (כל השדות שמורים). אם השתנה, מציירים שוב כדי שהמחוברים יופיעו למעלה
    const okMap = Object.fromEntries(Object.entries(st).map(([k, v]) => [k, Object.values(v).length > 0 && Object.values(v).every(Boolean)]));
    const changed = JSON.stringify(okMap) !== JSON.stringify(App.credOk || {});
    App.credOk = okMap;
    if (changed && (route() === 'settings' || !App.state.accounts.length)) { render(); return; }
    let all = Object.values(okMap).some(Boolean);
    document.querySelectorAll('[data-cred-st]').forEach(el => {
      const [svc, f] = el.dataset.credSt.split(':');
      const ok = st[svc] && st[svc][f];
      el.textContent = ok ? 'שמור ✓' : 'חסר';
      el.className = 'cred-st small ' + (ok ? 'pos' : 'faint');
    });
    const dot = document.getElementById('cred-dot');
    if (dot) dot.classList.toggle('on', all);
    // סטטוס לכל אתר: מחובר רק אם כל השדות שלו שמורים
    document.querySelectorAll('[data-site-st]').forEach(el => {
      const fields = st[el.dataset.siteSt] || {};
      const ok = Object.values(fields).length && Object.values(fields).every(Boolean);
      el.textContent = ok ? '✓ שמור' : 'חסרים פרטים';
      el.className = 'cred-site-st small ' + (ok ? 'pos' : 'neg');
      if (!ok) { const d = el.closest('.site-row').querySelector('details'); if (d) d.open = true; }
    });
  }
  document.addEventListener('submit', async e => {
    const te = e.target.closest('form.trip-edit');
    if (te) {   // "לסדר" בטיול: מדינה, על מה, מה זה, לכמה ימים
      e.preventDefault();
      const id = te.dataset.id, v = n => te.elements[n].value, T = H.bigTrip(App.state), x = T.list.find(x => x.id === id);
      const bt = App.state.settings.bigTrip = Object.assign({}, App.state.settings.bigTrip);
      const put = (k, val, def) => { bt[k] = Object.assign({}, bt[k]); if (val && val !== def) bt[k][id] = val; else delete bt[k][id]; };
      if (x) {
        // שומרים רק מה ששונה ממה שהתוכנה ניחשה (אחרת בחירה ישנה "נתקעת" גם כשהכלל משתנה)
        if (v('country') !== T.countryOf(x) || (bt.country || {})[id]) put('country', v('country'), null);
        if (v('cat') !== x.cat || (bt.cat || {})[id]) put('cat', v('cat'), null);
      }
      put('notes', v('note').trim().slice(0, 200), '');
      const n = +v('spread'); bt.spread = Object.assign({}, bt.spread); if (n > 1) bt.spread[id] = n; else delete bt.spread[id];
      App.save(); App.closeDialog(); render(); App.toast('נשמר'); return;
    }
    const otp = e.target.closest('[data-form="otp"]');
    if (otp) {
      e.preventDefault();
      const code = otp.querySelector('input').value.replace(/\D/g, '');
      if (!code) return;
      otp.innerHTML = '<span class="muted">שולח…</span>';
      try { await api('/api/otp', { bank: otp.dataset.bank, code }); } catch (err) { otp.innerHTML = '<span class="neg">השליחה נכשלה</span>'; }
      return;
    }
    const form = e.target.closest('[data-form="creds"]');
    if (!form) return;
    e.preventDefault();
    const body = {};
    // רק אתרים שפתחת להם "עדכון פרטים". ב־16.11.2026 ספארי מילא לבד את הסיסמה הישנה של מזרחי בשדות סגורים,
    // וכשנשמר מקס, נשמרה איתו גם הסיסמה השגויה של מזרחי
    form.querySelectorAll('[data-cred]').forEach(i => {
      if (i.closest('details:not([open])')) return;   // שדה בתוך רשימה סגורה: לא נגעת בו
      const [svc, f] = i.dataset.cred.split(':');
      if (i.value.trim()) (body[svc] = body[svc] || {})[f] = i.value.trim();
    });
    const msg = document.getElementById('cred-msg');
    if (!Object.keys(body).length) { msg.textContent = 'לא מילאת אף שדה'; return; }
    try {
      const r = await api('/api/creds', body);
      if (r.error) { msg.textContent = r.error; return; }
      form.querySelectorAll('[data-cred]').forEach(i => { i.value = ''; });
      msg.textContent = `נשמר ב־Keychain (${r.saved.length} שדות)`;
      loadCredStatus();
    } catch (err) { msg.textContent = 'השמירה נכשלה: השרת המקומי לא ענה'; }
  });

  // משיכה דרך תוכנת האיסוף (במקום התוסף): אילו חשבונות באים מאיזה בנק
  // מאיזה אתר כל חשבון נמשך: a.src (חשבונות שנוצרו מהמשיכה), או לפי המזהה (חשבונות מהגרסה הראשונה)
  const LEGACY_SRC = { osh_mizrahi: 'mizrahi', mmf_leumi: 'mizrahi', loan_mizrahi: 'mizrahi', credit_isracard: 'isracard', credit_mizrahi: 'isracard', ibi: 'ibi', ibkr_trade: 'ibkr', hishtalmut: 'migdal' };
  const srcOf = id => { const a = App.state.accounts.find(x => x.id === id); return (a && a.src) || LEGACY_SRC[id] || null; };
  App.srcOf = srcOf;
  const siteName = k => (window.HON_SITES[k] || { name: k }).name;
  // חשבונות חדשים שהמשיכה מצאה (accounts.json / res.meta): נוספים לבד, עם שם, סוג ומקור
  function addAccounts(meta) {
    let n = 0;
    for (const [id, m] of Object.entries(meta || {})) if (!App.state.accounts.some(a => a.id === id)) { App.state.accounts.push({ id, currency: 'ILS', ...m }); n++; }
    return n;
  }
  App.addAccounts = addAccounts;
  // only: לבדיקה של אתר אחד (App.startPull('migdal'))
  async function startPull(only, debug, force) {
    if (typeof only !== 'string') only = null;
    const keys = pullKeys(only);
    App.pull = { rid: H.uid('pull'), running: true, collector: true, only, items: Object.fromEntries(keys.map(k => [k, { status: 'running' }])) };
    App.openDialog('<div id="pull-body"></div>');
    renderPull();
    // השלבים מוצגים בזמן אמת: התוכנה כותבת אותם לקובץ, והדשבורד שואל כל חצי שנייה
    const poll = setInterval(async () => {
      try {
        const p = await api('/api/progress');
        if (!App.pull || !App.pull.running) return;
        // מציירים מחדש רק כשמשהו השתנה; הקוד שבאמצע הקלדה נשמר (keepOtp)
        const changed = JSON.stringify([p.banks || {}, p.steps || []]) !== JSON.stringify([App.pull.banks || {}, App.pull.steps || []]);
        App.pull.steps = p.steps || []; App.pull.banks = p.banks || {};
        if (changed) renderPull();
      } catch (e) { /* ignore */ }
    }, 500);
    let res;
    // בפעם הראשונה: כל תנועות העו"ש שהבנק נותן (עד שנה). אחר כך: 30 הימים האחרונים
    const mizrahiDays = (App.state.bankTx || []).length ? 30 : 365;
    try { res = await api('/api/pull', { show: !!App.state.settings.showBrowser, only, debug: debug === true, mizrahiDays, force: force === true }); }
    catch (e) { res = { errors: { collector: 'השרת המקומי לא ענה' } }; }
    clearInterval(poll);
    try { const p = await api('/api/progress'); App.pull.steps = p.steps || App.pull.steps; App.pull.banks = p.banks || App.pull.banks; } catch (e) { /* ignore */ }
    ingest(res, keys);
  }
  const pullKeys = only => App.state.accounts.filter(a => srcOf(a.id) && !a.archived && (!only || srcOf(a.id) === only)).flatMap(a => a.type === 'credit' ? [a.id, a.id + '::tx'] : [a.id]);
  // תוצאה של משיכה (מהחלון, או מהמשיכה היומית ברקע) ← יתרות, תנועות, נקודה בהיסטוריה
  function ingest(res, keys) {
    if (res.at) App.state.settings.lastPullAt = res.at;
    App.pull.seconds = res.seconds;
    if (addAccounts(res.meta)) App.save();
    const fresh = new Set(res.fresh || []), held = new Set(res.held || []);
    for (const k of keys) {
      const [id, kind] = k.split('::'), bank = srcOf(id);
      // מגדל (ואינטראקטיב בלי דולרים ידועים): לא נכנסים בלי שמבקשים. הערך האחרון נשאר
      if (held.has(bank)) { App.pull.items[k] = { status: 'held', value: kind === 'tx' ? undefined : ((res.lastKnown || {})[id] || {}).value }; continue; }
      // נמשך כבר היום: לא נכנסו לאתר. היתרה מהמשיכה של היום, כדי שהנקודה של היום תישאר שלמה
      if (fresh.has(bank)) { App.pull.items[k] = { status: 'fresh', value: kind === 'tx' ? undefined : ((res.lastKnown || {})[id] || {}).value }; continue; }
      const err = (res.errors || {})[bank] || (res.errors || {}).collector;
      if (kind === 'tx') App.pull.items[k] = res.transactions && res.transactions[id] ? { status: 'ok', transactions: res.transactions[id] } : { status: 'error', message: err || 'לא התקבלו תנועות' };
      else App.pull.items[k] = res.balances && res.balances[id] != null ? { status: 'ok', value: res.balances[id] } : { status: 'error', message: err ? `${siteName(bank)}: ${err}` : 'לא התקבל מספר' };
    }
    // תנועות העו"ש: מחליפות את מה שהיה בטווח שנמשך
    for (const [acc, b] of Object.entries(res.bankTx || {})) App.pull.bank = H.importBankTx(App.state, acc, b.from, b.rows);
    if (res.bankTx) App.save();
    // החיוב הקרוב באשראי (תאריך וסכום לכל כרטיס), לכרטיס "חיוב אשראי ב־10" בבית
    if (res.upcoming) { App.state.upcoming = res.upcoming; App.save(); }
    // שער הדולר של היום, והסבר ההמרה לחשבונות שנמשכו בדולרים (מוצג רק בעדכון יתרות)
    if (res.usd) {
      if (!App.draft || App.draft.id) App.draft = App.newDraft();
      App.draft.usd = res.usd.rate;
      App.draft.usdNotes = {};
      for (const [id, usd] of Object.entries(res.usdAmounts || {})) if (typeof usd === 'number') App.draft.usdNotes[id] = { usd, rate: res.usd.rate, date: res.usd.date };
    }
    App.pull.banks = res.banksFinal || App.pull.banks || {};
    for (const s of fresh) App.pull.banks[s] = { status: 'fresh' };
    for (const s of held) App.pull.banks[s] = { status: 'held', date: (Object.entries(res.lastKnown || {}).find(([id]) => srcOf(id) === s) || [, {}])[1].date };
    if (res.journal && res.journal.at && !App.pull.background) { App.pull.journal = res.journal; (App.journal = App.journal || []).push(res.journal); }
    App.pull.running = false;
    applyPull();
    // חשבון שלא נמשך היום (למשל מגדל חסם): נשאר עם הערך האחרון שנמשך, ומסומן מאיזה תאריך
    const c = cx();
    for (const [id, k] of Object.entries(res.lastKnown || {})) {
      const a = App.state.accounts.find(x => x.id === id);
      // הערך האחרון שנמשך מנצח את מה שהועתק מהמאזן הקודם (שיכול להיות ישן יותר)
      if (!a || a.archived || !App.draft || (App.pull.items[id] || {}).status === 'ok' || !srcOf(id)) continue;
      App.draft.values[id] = c.isDebt(a) ? -Math.abs(k.value) : k.value;
      App.draft.pulled['x_' + id] = held.has(srcOf(id)) ? `בלי כניסה (משתנה רק עם השוק). הערך מ־${fmt.dayShort(k.date)}` : `לא נמשך היום. הערך מ־${fmt.dayShort(k.date)}`;
    }
    // כל משיכה נשמרת לבד כנקודה בהיסטוריה (אחת ליום). מה שלא נמשך נשאר כמו בפעם הקודמת.
    if (Object.values(App.pull.items).some(r => r.status === 'ok' && r.value != null) && App.draft && !App.draft.id) App.pull.saved = saveDraft(true);
    // המסך שמאחורי החלון (בית, עו"ש, הוצאות) מתעדכן עם מה שנמשך
    render();
    renderPull();
  }

  App.startPull = startPull;

  // המשיכה היומית (daily-pull.sh, LaunchAgent com.hon.daily) רצה בלי הדשבורד. נכנסת כשפותחים אותו או חוזרים לחלון
  async function ingestBackgroundPull() {
    if (App.pull && App.pull.running) return;
    let res;
    try { res = await api('/api/last-pull'); } catch (e) { return; }
    const seen = App.state.settings.lastPullAt;
    if (!res || !res.at || (seen && res.at <= seen)) return;
    const sites = new Set(res.sites || []);
    const keys = pullKeys(null).filter(k => sites.has(srcOf(k.split('::')[0])));
    App.pull = { rid: H.uid('pull'), running: true, collector: true, background: true, items: Object.fromEntries(keys.map(k => [k, { status: 'running' }])) };
    ingest(res, keys);
    App.save();
    loadJournal();
    App.toast(`נמשך ברקע ב־${new Date(res.at).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })}`);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) ingestBackgroundPull(); });

  // בפתיחה: אם במאזן האחרון חסר חשבון שנמשך בעבר (למשל מגדל חסם באותו יום), ממלאים מהערך האחרון שידוע.
  // בלי התחברות לאף אתר. רק מוסיף ערך חסר, אף פעם לא משנה ערך קיים.
  // פעם אחת: חצי שנה של עסקאות ישראכרט (history-isracard.json). עסקאות ישנות מ־30 יום מסומנות כנבדקו,
  // כדי שרק חדשות יגיעו ל"לבדיקה"
  async function importHistoryOnce() {
    if (App.state.settings.historyIsracard) return;
    let h;
    try { h = await api('/api/history-isracard'); } catch (e) { return; }
    if (!h || !h.transactions) return;
    const before = new Set(App.state.transactions.map(t => t.id));
    let added = 0;
    for (const [card, rows] of Object.entries(h.transactions)) added += H.importTx(App.state, rows, card, 'bank');
    const old = H.iso(new Date(Date.now() - 30 * 864e5));
    for (const t of App.state.transactions) if (!before.has(t.id) && t.date < old) t.reviewed = true;
    App.state.settings.historyIsracard = true;
    App.save(); render();
    if (added) App.toast(`נוספו ${added} עסקאות אשראי מחצי השנה האחרונה`);
  }

  async function loadJournal() {
    try { App.journal = await api('/api/journal'); } catch (e) { App.journal = []; }
    if (route() === 'home') render();
  }
  App.loadJournal = loadJournal;

  async function fillFromLastKnown() {
    let lk;
    try { lk = await api('/api/last-known'); } catch (e) { return; }
    const last = sortedSnaps().pop();
    if (!last || !lk) return;
    const c = cx(), filled = [];
    for (const [id, k] of Object.entries(lk)) {
      const a = App.state.accounts.find(x => x.id === id);
      if (!a || a.archived || !srcOf(id) || last.values[id] != null || k.date > last.date) continue;
      last.values[id] = c.isDebt(a) ? -Math.abs(k.value) : k.value;
      filled.push(a.name);
    }
    if (filled.length) { App.save(); render(); App.toast(`הושלם מהמשיכה האחרונה: ${filled.join(', ')}`); }
  }

  // הקוד שהמשתמש באמצע להקליד (מגדל): נשמר לפני כל ציור מחדש ומוחזר אחריו, כולל הסמן והפוקוס.
  // החלון מתעדכן כל חצי שנייה כשאתרים אחרים מסיימים, ובלי זה השדה התרוקן תוך כדי הקלדה
  function keepOtp(el, draw) {
    const saved = {};
    for (const f of el.querySelectorAll('.otp-form')) {
      const i = f.querySelector('input');
      if (!i) continue; // אחרי שליחה השדה מוחלף ב"שולח…"
      saved[f.dataset.bank] = { v: i.value, focus: document.activeElement === i, a: i.selectionStart, b: i.selectionEnd };
    }
    draw();
    for (const f of el.querySelectorAll('.otp-form')) {
      const k = saved[f.dataset.bank], i = f.querySelector('input');
      if (!k || !i) continue;
      i.value = k.v;
      if (k.focus) { i.focus(); try { i.setSelectionRange(k.a, k.b); } catch (e) { /* ignore */ } }
    }
  }
  function renderPull() {
    const el = document.getElementById('pull-body');
    if (!el || !App.pull) return;
    keepOtp(el, () => drawPull(el));
  }
  App.renderPull = renderPull;
  function drawPull(el) {
    const P = App.pull;
    const items = Object.entries(P.items).map(([k, r]) => {
      const [id, kind] = k.split('::');
      const a = App.state.accounts.find(x => x.id === id); if (!a) return '';
      const [ic, txt] = PULL_STATUS[r.status] || PULL_STATUS.error;
      const val = r.status === 'ok' ? (kind === 'tx' ? `<b>${(r.transactions || []).length} תנועות${r.added != null ? `, ${r.added} חדשות` : ''}</b>` : `<b class="num">${a.currency === 'USD' ? '$' : '₪'} ${nf2.format(Math.abs(r.value))}</b>`) : `<span class="muted small">${esc(r.message || txt)}</span>`;
      return `<li class="pull-row ${r.status}"><span class="pull-i${r.status === 'running' || r.status === 'pending' || r.status === 'needlogin' ? ' wait' : ''}">${ic}</span><span>${esc(a.name)}${a.platform ? ', ' + esc(a.platform) : ''}${kind === 'tx' ? ' <span class="faint">(תנועות)</span>' : ''}</span>${val}</li>`;
    }).join('');
    const ok = Object.values(P.items).filter(r => r.status === 'ok' || r.status === 'fresh').length;
    const stepsHtml = (P.steps || []).length ? `<ol class="pull-steps">${P.steps.map(st => `<li class="${st.status}"><span class="faint num">${st.t}s</span> <b>${esc(st.bank)}</b> ${esc(st.text)}${st.status === 'run' ? ' <span class="spin"></span>' : st.status === 'ok' ? ' ✓' : ''}</li>`).join('')}</ol>` : '';
    if (P.collector) {
      // מינימום מידע: שורה לכל בנק — מנסה… / ✓ ושניות / ✕ ולמה
      const B = P.banks || {};
      const row = (key, name) => {
        if (P.only && P.only !== key) return '';
        const b = B[key] || { status: P.running ? 'run' : 'err' };
        const st = b.status === 'ok' && !b.note ? `<span class="pos">✓</span> <span class="muted num">${b.seconds} שנ׳</span>`
          : b.status === 'fresh' ? `<span class="pos">✓</span> <span class="muted small">כבר נמשך היום</span>`
          : b.status === 'held' ? `<span class="muted small">בלי כניסה${b.date ? `, הערך מ־${fmt.dayShort(b.date)}` : ''}</span> <button class="btn small" data-act="pull-one" data-bank="${key}">לעדכן עכשיו</button>`
          : b.status === 'ok' && b.note ? `<span class="pos">✓</span> <span class="muted small">${esc(b.note)}</span>`
          : b.status === 'err' ? `<span class="neg">✕</span> <span class="small neg">${esc(b.error || 'נכשל')}</span>`
          : b.status === 'wait' ? `<b class="warn">📱 ${esc(b.note || 'מחכה לך')}</b> <span class="spin"></span>`
          : b.status === 'code' ? `<form class="otp-form" data-form="otp" data-bank="${key}"><input class="inp boxed num" name="code" inputmode="numeric" autocomplete="one-time-code" placeholder="${esc(b.note || 'קוד')}" dir="ltr" size="10"><button class="btn primary small" type="submit">שליחה</button></form>`
          : `<span class="muted">מנסה…</span> <span class="spin"></span>`;
        return `<li class="bank-row"><b>${name}</b><span>${st}</span></li>`;
      };
      const txNew = Object.values(P.items).reduce((x, r) => x + (r.added || 0), 0);
      el.innerHTML = `<h2>${P.running ? 'משיכת נתונים' : ok === Object.keys(P.items).length ? 'הכל נמשך' : `נמשכו ${ok} מתוך ${Object.keys(P.items).length}`}</h2>
        <ul class="bank-rows">${Object.keys(B).map(k => row(k, siteName(k))).join('') || (P.running ? '<li class="muted">מתחיל…</li>' : '<li class="muted">אין בנקים מחוברים. הגדרות ← חיבור לבנקים</li>')}</ul>
        ${P.running ? '' : `<p class="small muted">${P.saved ? 'נשמר. ' : ''}${txNew ? `${txNew} תנועות אשראי חדשות. ` : ''}${P.bank ? `${P.bank.total} תנועות עו״ש מעודכנות.` : ''}</p>
        ${P.journal ? `<h3 class="small" style="margin-top:14px">מה השתנה מאז המשיכה הקודמת</h3><p class="small muted">${esc(P.journal.summary)}</p>${App.journalList(P.journal, 6)}` : ''}
        <details class="small"><summary class="muted">פירוט</summary><ul class="pull-list">${items}</ul>${stepsHtml}</details>
        <div class="dlg-actions">${Object.values(B).some(b => b.status === 'fresh') ? '<button class="btn" data-act="pull-force">למשוך בכל זאת</button>' : ''}<button class="btn primary" data-act="dlg-close">סגירה</button></div>`}`;
      return;
    }
  }
  function applyPull() {
    const c = cx();
    if (!App.draft || App.draft.id) App.draft = App.newDraft();
    let txAdded = 0;
    for (const [k, r] of Object.entries(App.pull.items)) {
      const [id, kind] = k.split('::');
      const a = App.state.accounts.find(x => x.id === id); if (!a) continue;
      if (kind === 'tx') {
        // תנועות נשמרות לניתוח בלבד — לא נוגעות ביתרות
        if (r.status === 'ok' && (r.rows || r.transactions)) {
          if (!r.transactions) r.transactions = window.HonImport.rowsToTx(r.rows);
          r.added = H.importTx(App.state, r.transactions, id, 'bank');
          txAdded += r.added;
        }
        continue;
      }
      if (r.status === 'ok' || (r.status === 'fresh' && r.value != null)) {
        App.draft.values[id] = c.isDebt(a) ? -Math.abs(r.value) : r.value;
        App.draft.pulled[id] = true; App.draft.touched[id] = true;
        delete App.draft.pulled['x_' + id];
      } else App.draft.pulled['x_' + id] = r.message || (PULL_STATUS[r.status] || PULL_STATUS.error)[1];
    }
    if (txAdded) App.save();
    if (route() === 'update') render();
    renderSide();
  }

  // ---------- ייבוא תנועות ----------
  let importRows = null;
  function openImport() {
    importRows = null;
    App.openDialog(window.HonViews.importDialog());
    const drop = document.getElementById('imp-drop');
    ['dragover', 'dragenter'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, () => drop.classList.remove('over')));
    drop.addEventListener('drop', e => { e.preventDefault(); if (e.dataTransfer.files[0]) readImportFile(e.dataTransfer.files[0]); });
  }
  async function readImportFile(file) {
    const pv = document.getElementById('imp-preview');
    try {
      importRows = await window.HonImport.parseFile(file);
      showImportPreview(file.name);
    } catch (err) { importRows = null; pv.innerHTML = `<span class="neg">${esc(err.message)}</span>`; }
  }
  function showImportPreview(name) {
    const pv = document.getElementById('imp-preview');
    if (!pv) return;
    if (!importRows || !importRows.length) { pv.innerHTML = '<span class="neg">לא מצאתי תנועות. ודא שיש עמודות של תאריך, בית עסק וסכום.</span>'; return; }
    const total = H.sum(importRows.map(r => r.amount));
    const dates = importRows.map(r => r.date).sort();
    pv.innerHTML = `${name ? esc(name) + ': ' : ''}נמצאו <b>${importRows.length}</b> תנועות, ${fmt.dm(dates[0])} עד ${fmt.dm(dates[dates.length - 1])}, סה"כ <b class="num">${moneyTxt(total)}</b>.
      <ul class="imp-sample">${importRows.slice(0, 3).map(r => `<li>${fmt.dm(r.date)}, ${esc(r.merchant)}, <span class="num">${moneyTxt(r.amount)}</span></li>`).join('')}</ul>`;
  }
  function runImport() {
    const text = document.getElementById('imp-text').value.trim();
    if (!importRows && text) importRows = window.HonImport.parseText(text);
    if (!importRows || !importRows.length) { showImportPreview(); return; }
    const card = document.getElementById('imp-card').value;
    const added = H.importTx(App.state, importRows, card, 'file');
    App.save();
    App.closeDialog();
    App.ui.month = null; App.ui.onlyFlagged = false;
    App.toast(added ? `יובאו ${added} תנועות חדשות` : 'כל התנועות כבר היו קיימות');
    go('spending');
  }

  // ---------- דיאלוג, הודעות, פרטיות ----------
  const dlg = document.getElementById('dlg'), dlgBody = document.getElementById('dlg-body');
  App.openDialog = html => { dlgBody.innerHTML = html; if (!dlg.open) dlg.showModal(); };
  App.closeDialog = () => { if (dlg.open) dlg.close(); };
  // דשבורד פתוח בשתי לשוניות: לשונית ישנה שמרה את הנתונים הישנים שלה מעל מה ששינית בלשונית אחרת (7.12: המסלול וההטבה נמחקו).
  // כשלשונית אחרת שומרת, טוענים מחדש את מה שנשמר, כדי שכל הלשוניות יהיו עם אותם נתונים
  window.addEventListener('storage', e => { if (e.key === H.KEY && e.newValue) { App.state = H.load(); render(); } });
  dlg.addEventListener('click', e => { if (e.target === dlg) App.closeDialog(); });
  let toastT;
  // הודעה קצרה. עם undo: כפתור "ביטול" שמחזיר את הפעולה, וההודעה נשארת קצת יותר
  App.toast = (msg, opt = {}) => {
    const t = document.getElementById('toast');
    t.textContent = msg;
    if (opt.undo) {
      const b = document.createElement('button');
      b.className = 'toast-undo'; b.type = 'button'; b.textContent = 'ביטול';
      b.addEventListener('click', () => { opt.undo(); t.classList.remove('on'); });
      t.append(' ', b);
    }
    t.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), opt.undo ? 5000 : 2400);
  };
  function applyPrivacy() {
    document.body.classList.toggle('private', !!App.state.settings.privacy);
    const b = document.getElementById('privacy');
    if (b) { b.setAttribute('aria-pressed', String(!!App.state.settings.privacy)); b.title = App.state.settings.privacy ? 'הצגת סכומים' : 'הסתרת סכומים'; }
  }

  // ---------- ⌘K ----------
  function palette() {
    const actions = [
      ...NAV.map(n => ({ label: n.label, run: () => go(n.key) })),
      { label: 'משיכת נתונים מהבנקים', run: startPull },
      { label: 'ייבוא תנועות אשראי', run: () => { go('spending'); setTimeout(openImport, 0); } },
      { label: 'הוצאות לבדיקה', run: () => { App.ui.onlyFlagged = true; go('spending'); } },
      { label: App.state.settings.privacy ? 'הצגת סכומים' : 'הסתרת סכומים', run: togglePrivacy },
      { label: 'שמירת גיבוי', run: exportBackup },
    ];
    App.openDialog(`<input class="inp boxed pal-in" id="pal-in" placeholder="לאן? מה לעשות?" autocomplete="off" aria-label="חיפוש פעולה"><ul class="pal" id="pal"></ul>`);
    const inp = document.getElementById('pal-in'), ul = document.getElementById('pal');
    let sel = 0, shown = actions;
    const draw = () => { ul.innerHTML = shown.map((a, i) => `<li class="${i === sel ? 'on' : ''}" data-i="${i}">${esc(a.label)}</li>`).join(''); };
    inp.addEventListener('input', () => { const q = inp.value.trim(); shown = actions.filter(a => a.label.includes(q)); sel = 0; draw(); });
    inp.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { sel = Math.min(shown.length - 1, sel + 1); draw(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); draw(); e.preventDefault(); }
      else if (e.key === 'Enter' && shown[sel]) { App.closeDialog(); shown[sel].run(); }
    });
    ul.addEventListener('click', e => { const li = e.target.closest('li'); if (li) { App.closeDialog(); shown[+li.dataset.i].run(); } });
    draw(); inp.focus();
  }
  function togglePrivacy() { App.state.settings.privacy = !App.state.settings.privacy; App.save(); applyPrivacy(); }
  function exportBackup() {
    const blob = new Blob([JSON.stringify(App.state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `hon-backup-${H.today()}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    App.toast('הגיבוי נשמר בהורדות');
  }

  // ---------- אירועים ----------
  const COLL = {
    goals: () => App.state.goals, accounts: () => App.state.accounts,
  };
  const NEW = {
    goals: () => ({ id: H.uid('goal'), name: 'מטרה חדשה', date: H.today(), amount: 0, saved: 0, done: false }),
    accounts: () => ({ id: H.uid('acc'), name: 'חשבון חדש', platform: '', type: 'checking', currency: 'ILS', fee: null }),
  };
  const findTx = id => App.state.transactions.find(t => t.id === id);

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act, id = b.dataset.id, coll = b.dataset.coll, v = b.dataset.v;
    switch (act) {
      case 'pull': startPull(); break;
      case 'pull-force': startPull(null, false, true); break;
      case 'trip-filter': { const f = App.ui.tripF || {}; App.ui.tripF = f.k === b.dataset.k && f.v === b.dataset.v ? null : { k: b.dataset.k, v: b.dataset.v }; render(); break; }
      case 'trip-clear': App.ui.tripF = null; App.ui.tripQ = ''; render(); break;
      case 'trip-sure': {   // "כן, מהטיול": לא שואלים שוב, ומהעו"ש נספר
        const bt = App.state.settings.bigTrip = Object.assign({}, App.state.settings.bigTrip);
        bt.sure = Object.assign({}, bt.sure, { [b.dataset.id]: 1 }); App.save(); render();
        App.toast('נספר בטיול', { undo: () => { delete bt.sure[b.dataset.id]; App.save(); render(); } }); break;
      }
      case 'trip-leg-add': case 'trip-leg-del': {
        const bt = App.state.settings.bigTrip = Object.assign({}, App.state.settings.bigTrip), legs = bt.legs = (bt.legs || []).slice().sort((a, c) => a.from.localeCompare(c.from));
        if (act === 'trip-leg-del') legs.splice(+b.dataset.i, 1);
        else { const last = legs[legs.length - 1], T = H.bigTrip(App.state); legs.push({ country: last ? 'וייטנאם' : 'תאילנד', from: last && last.to ? (d => (d.setDate(d.getDate() + 1), H.iso(d)))(H.d8(last.to)) : last ? last.from : T.from, to: null }); }
        App.save(); render(); break;
      }
      case 'trip-edit': App.openDialog(window.HonViews.tripEdit(b.dataset.id)); break;
      case 'trip-csv': {
        const T = H.bigTrip(App.state), q = x => `"${String(x == null ? '' : x).replace(/"/g, '""')}"`;
        const csv = '\ufeff' + [['תאריך', 'בית עסק', 'מדינה', 'קטגוריה', 'סכום בש"ח', 'סכום מקורי', 'מטבע', 'ימים', 'פתק'].map(q).join(',')]
          .concat(T.list.map(x => [x.date, x.name, T.countryOf(x), T.catLabel(x.cat), x.amount, x.orig || '', x.cur, x.spread, x.note].map(q).join(','))).join('\n');
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = `טיול-גדול-${H.today()}.csv`;
        a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); break;
      }
      case 'trip-out': {
        const S = App.state; S.bigTripOut = S.bigTripOut || [];
        if (dlg.open) dlg.close();
        S.bigTripOut.push(b.dataset.id); App.save(); render();
        App.toast('הוצא מהטיול', { undo: () => { S.bigTripOut = S.bigTripOut.filter(x => x !== b.dataset.id); App.save(); render(); } });
        break;
      }
      // אינטראקטיב או מגדל: כניסה אמיתית רק כשהמשתמש מבקש (SMS או אישור בטלפון)
      case 'pull-one': App.state.settings.manualAsk = H.today(); App.save(); startPull(b.dataset.bank); break;
      case 'manual-same': App.state.settings.manualAsk = H.today(); App.save(); render(); App.toast('אשאל שוב בעוד חודש'); break;
      case 'palette': palette(); break;
      case 'privacy': togglePrivacy(); break;
      case 'dlg-close': App.closeDialog(); break;
      case 'reload': location.reload(); break;
      case 'pull-review': App.closeDialog(); if (route() === 'update') render(); else go('update'); break;
      case 'save-snap': saveDraft(); break;
      case 'cancel-edit': App.draft = null; render(); break;
      case 'edit-snap': {
        const s = App.state.snapshots.find(x => x.id === id);
        App.draft = { id: s.id, date: s.date, usd: s.usd, values: Object.assign({}, s.values), touched: {}, pulled: {} };
        render(); scrollTo({ top: 0, behavior: 'smooth' });
        break;
      }
      case 'del-snap': {
        const s = App.state.snapshots.find(x => x.id === id);
        if (s && confirm(`למחוק את המאזן מ־${fmt.day(s.date)}?`)) {
          App.state.snapshots = App.state.snapshots.filter(x => x.id !== id);
          if (App.draft && App.draft.id === id) App.draft = null;
          App.save(); render();
        }
        break;
      }
      case 'range': App.state.settings.netRange = v; App.save(); render(); break;
      case 'month': App.ui.month = v; App.ui.onlyFlagged = false; App.ui.charge = null; render(); break;
      case 'rec-yes': case 'rec-no': case 'rec-later': case 'rec-undo': {
        const S = App.state, k = b.dataset.k;
        S.yesRecurring = (S.yesRecurring || []).filter(x => x !== k);
        S.notRecurring = (S.notRecurring || []).filter(x => x !== k);
        S.recAskLater = S.recAskLater || {}; delete S.recAskLater[k];
        const act = b.dataset.act;
        if (act === 'rec-yes') S.yesRecurring.push(k);
        if (act === 'rec-no') S.notRecurring.push(k);
        if (act === 'rec-later') S.recAskLater[k] = H.today();
        App.save(); render();
        App.toast(act === 'rec-yes' ? 'נוסף לקבועים' : act === 'rec-no' ? 'לא אשאל על זה שוב' : act === 'rec-later' ? 'אשאל שוב בעוד חודש' : 'בוטל');
        break;
      }
      case 'not-rec': { const k = b.dataset.k; if (!App.state.notRecurring.includes(k)) App.state.notRecurring.push(k); App.save(); render(); break; }
      case 'yes-rec': App.state.notRecurring = App.state.notRecurring.filter(x => x !== b.dataset.k); App.save(); render(); break;
      case 'jump': { const el = document.getElementById(v); if (el) el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); e.preventDefault(); break; }
      case 'qa': case 'qa-multi': case 'qa-money': case 'qa-toggle': case 'qa-back': case 'qa-redo': case 'qa-restart': case 'qa-goal': qaAction(b); break;
      case 'flow-nav': App.ui.flowOff = Math.min(0, (App.ui.flowOff || 0) + +b.dataset.v); render(); break;
      case 'flow-cat': App.ui.flowCat = b.dataset.v || null; render(); break;
      case 'flow-detail': App.openDialog(App.flowDetail(b.dataset.v)); break;
      case 'salary-pick': App.state.settings.salaryDesc = b.dataset.v; App.save(); render(); App.toast('המשכורת: ' + b.dataset.v); break;
      case 'flow-all': App.ui.flowAll = true; render(); break;
      case 'exclude': {
        const S = App.state, x = b.dataset.id, i = S.excluded.indexOf(x);
        if (i < 0) { S.excluded.push(x); App.toast('לא נחשבת בתזרים', { undo: () => { S.excluded = S.excluded.filter(y => y !== x); App.save(); render(); } }); } else S.excluded.splice(i, 1);
        App.save(); render(); break;
      }
      case 'trk-edit': {
        const inp = document.createElement('input');
        Object.assign(inp, { className: 'inp num-in trk-in', inputMode: 'decimal', value: b.dataset.v });
        inp.dir = 'ltr'; inp.dataset.catbudget = b.dataset.k; inp.setAttribute('aria-label', 'יעד חדש');
        b.replaceWith(inp); inp.focus(); inp.select();
        let done = false;
        const commit = () => { if (done) return; done = true; inp.dispatchEvent(new Event('change', { bubbles: true })); };
        inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); commit(); } if (e.key === 'Escape') { done = true; render(); } });
        inp.addEventListener('blur', commit);
        break;
      }
      case 'cyc-nav': App.ui.cycOff = Math.min(0, (App.ui.cycOff || 0) + +b.dataset.v); App.ui.cycCat = null; render(); break;
      case 'cyc-card': App.ui.cycCard = b.dataset.v || null; App.ui.cycCat = null; render(); break;
      case 'cyc-cat': App.ui.cycCat = !b.dataset.v || App.ui.cycCat === b.dataset.v ? null : b.dataset.v; render(); break;
      case 'cyc-sort': App.ui.cycSort = b.dataset.v; render(); break;
      case 'journal-all': App.openDialog(App.journalDialog()); break;
      case 'merchant': App.openDialog(App.merchantDialog(b.dataset.k)); break;
      case 'bank-range': App.ui.bankRange = v; render(); break;
      case 'only-flagged': App.ui.onlyFlagged = !App.ui.onlyFlagged; App.ui.charge = null; render(); break;
      case 'charge': App.ui.charge = App.ui.charge === v && route() === 'spending' ? null : v; App.ui.onlyFlagged = false; if (route() !== 'spending') location.hash = '#spending'; else render(); break;
      case 'filter-flagged': App.ui.onlyFlagged = true; break;
      case 'cat-filter': App.ui.cat = App.ui.cat === v ? '' : v; render(); break;
      case 'review': { const t = findTx(id); if (t) { t.reviewed = !t.reviewed; App.save(); render(); } break; }
      case 'review-all': { H.analyze(App.state).toReview.forEach(t => { findTx(t.id).reviewed = true; }); App.save(); render(); App.toast('הכל סומן כנבדק'); break; }
      case 'clear-demo': App.state.transactions = App.state.transactions.filter(t => !t.demo); App.save(); render(); break;
      case 'import': openImport(); break;
      case 'import-go': runImport(); break;
      case 'del-rule': {
        // מחיקת כלל: העסקאות של בית העסק חוזרות לסיווג האוטומטי
        const k = b.dataset.k;
        delete App.state.rules[k]; delete App.state.ruleLog[k];
        App.state.transactions.forEach(x => { if (H.merchantKey(x.merchant) === k) x.category = H.guessCategory(x.merchant, App.state.rules, x); });
        App.save(); render(); App.toast('הכלל נמחק. חזרה לסיווג האוטומטי'); break;
      }
      case 'add-item': {
        const item = NEW[coll](); COLL[coll]().push(item); App.save(); render();
        const first = document.querySelector(`.inp[data-id="${item.id}"]`);
        if (first) { first.focus(); if (first.select) first.select(); }
        break;
      }
      case 'del-item': { const arr = COLL[coll](), i = arr.findIndex(x => x.id === id); if (i >= 0) { arr.splice(i, 1); App.save(); render(); } break; }
      case 'toggle-arch': { const a = App.state.accounts.find(x => x.id === id); a.archived = !a.archived; App.save(); render(); break; }
      case 'del-acc': {
        const a = App.state.accounts.find(x => x.id === id);
        const used = App.state.snapshots.some(s => s.values[id] != null);
        if (!confirm(used ? `ל"${a.name}" יש היסטוריה, והמחיקה תסיר אותה מכל העדכונים. אפשר במקום זה להסתיר אותו. למחוק בכל זאת?` : `למחוק את "${a.name}"?`)) break;
        App.state.accounts = App.state.accounts.filter(x => x.id !== id);
        App.state.snapshots.forEach(s => { delete s.values[id]; });
        App.save(); render();
        break;
      }
      case 'export': exportBackup(); break;
      case 'reset-sample':
        if (confirm('לחזור לנתונים מהאקסל? כל מה ששינית יימחק.')) { App.state = H.migrate(JSON.parse(JSON.stringify(window.HON_SAMPLE))); App.draft = null; App.save(); render(); App.toast('חזרת לנתוני האקסל'); }
        break;
      case 'wipe':
        if (confirm('למחוק את כל הנתונים? אי אפשר לבטל את זה.')) {
          App.state = H.migrate({ version: 1, accounts: [], snapshots: [], budget: { income: [], expenses: [] }, goals: [], tasks: [], transactions: [] });
          App.draft = null; App.save(); render();
        }
        break;
    }
  });

  document.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'imp-file' && t.files[0]) { readImportFile(t.files[0]); return; }
    if (t.id === 'import-backup' && t.files[0]) {
      t.files[0].text().then(txt => {
        const s = JSON.parse(txt);
        if (!s.version || !Array.isArray(s.accounts)) throw new Error('הקובץ לא נראה כמו גיבוי של הון');
        App.state = H.migrate(s); App.draft = null; App.save(); render(); App.toast('הגיבוי נטען');
      }).catch(err => App.toast('הטעינה נכשלה: ' + err.message));
      return;
    }
    if (t.dataset.actChange === 'trip-leg') {
      const bt = App.state.settings.bigTrip = Object.assign({}, App.state.settings.bigTrip), legs = bt.legs = (bt.legs || []).slice().sort((a, c) => a.from.localeCompare(c.from));
      const l = legs[+t.dataset.i] = Object.assign({}, legs[+t.dataset.i]);
      if (t.dataset.f !== 'country' && t.value && t.value < '2020') return;   // באמצע הקלדה
      l[t.dataset.f] = t.value || (t.dataset.f === 'to' ? null : l[t.dataset.f]);
      App.save(); render(); return;
    }
    if (t.dataset.actChange === 'trip-q') { App.ui.tripQ = t.value; render(); return; }
    if (t.dataset.actChange === 'trip-daily' || t.dataset.actChange === 'trip-spread') {
      const S = App.state.settings, bt = S.bigTrip = Object.assign({}, S.bigTrip), n = Math.round(+t.value || 0);
      if (t.dataset.actChange === 'trip-daily') bt.daily = n > 0 ? n : null;
      else { bt.spread = Object.assign({}, bt.spread); if (n > 1) bt.spread[t.dataset.id] = n; else delete bt.spread[t.dataset.id]; }
      App.save(); render(); return;
    }
    if (t.dataset.actChange === 'trip-from' || t.dataset.actChange === 'trip-to') {
      const S = App.state.settings, bt = S.bigTrip = Object.assign({}, S.bigTrip);
      if (t.value && t.value < '2020') return;   // באמצע הקלדה (כרום שולח change על "0002-12-23")
      if (t.dataset.actChange === 'trip-from') { if (t.value) bt.from = t.value; } else bt.to = t.value || null;
      App.save(); render(); return;
    }
    if (t.dataset.actChange === 'range-from' && t.value) { App.state.settings.netRange = t.value; App.save(); render(); return; }
    if (t.dataset.actChange === 'set-rule') {
      const k = t.dataset.k;
      App.state.rules[k] = t.value;
      App.state.ruleLog[k] = Object.assign({}, App.state.ruleLog[k], { at: new Date().toISOString() });
      App.state.transactions.forEach(x => { if (H.merchantKey(x.merchant) === k) x.category = t.value; });
      App.save(); render(); return;
    }
    // המאמן: סיווג כסף שנכנס, ותכנון טיול
    if (t.dataset.flow != null) { App.state.flowClass[t.dataset.flow] = t.value; App.save(); render(); return; }
    if (t.dataset.trip) {
      const tr = App.state.settings.trip = Object.assign({}, App.state.settings.trip);
      tr[t.dataset.trip] = t.dataset.trip === 'amount' ? (H.parseNum(t.value) || 0) : t.dataset.trip === 'date' ? (t.value ? t.value + '-01' : '') : t.value.trim();
      App.save(); render(); return;
    }
    if (t.dataset.ruleNote != null) {
      const k = t.dataset.ruleNote;
      App.state.ruleLog[k] = Object.assign({}, App.state.ruleLog[k], { note: t.value.trim() });
      App.save(); App.toast('הסיבה נשמרה'); return;
    }
    if (t.dataset.actChange === 'set-cat') {
      // שינוי קטגוריה יוצר כלל לבית העסק — חל על כל התנועות שלו, גם בעתיד
      const tx = findTx(t.dataset.id); if (!tx) return;
      const k = H.merchantKey(tx.merchant);
      // זוכרים מה היה, מתי ומה שונה. הסיבה נכתבת בהגדרות ← קטגוריות שלימדת
      const prevLog = App.state.ruleLog[k] || {};
      App.state.ruleLog[k] = { merchant: tx.merchant, from: prevLog.from || tx.category, at: new Date().toISOString(), note: prevLog.note || '' };
      App.state.rules[k] = t.value;
      App.state.transactions.forEach(x => { if (H.merchantKey(x.merchant) === k) x.category = t.value; });
      App.save(); render();
      App.toast(`כל התנועות של ${tx.merchant} יסווגו מעכשיו כ${H.CAT[t.value].label}. אפשר לכתוב למה בהגדרות ← קטגוריות`);
      return;
    }
    if (t.dataset.ui && t.dataset.ui !== 'q') { App.ui[t.dataset.ui] = t.value; render(); return; }
    if (t.dataset.catbudget) { const n = H.parseNum(t.value); if (n) App.state.catBudgets[t.dataset.catbudget] = n; else delete App.state.catBudgets[t.dataset.catbudget]; App.save(); render(); return; }
    if (t.dataset.fee) { const a = App.state.accounts.find(x => x.id === t.dataset.fee); a.fee = H.parseNum(t.value); App.save(); render(); return; }
    if (t.dataset.setting && t.type === 'checkbox') { App.state.settings[t.dataset.setting] = t.checked; App.save(); return; }
    if (t.dataset.setting) { const n = H.parseNum(t.value); if (n != null) App.state.settings[t.dataset.setting] = n; App.save(); render(); return; }
    if (t.dataset.coll) {
      const item = COLL[t.dataset.coll]().find(x => x.id === t.dataset.id);
      if (!item) return;
      const f = t.dataset.field;
      item[f] = t.type === 'checkbox' ? t.checked : t.hasAttribute('data-num') ? (H.parseNum(t.value) || 0) : t.value;
      App.save();
      if (t.type === 'checkbox' || t.hasAttribute('data-num') || t.tagName === 'SELECT' || t.type === 'date') render();
      return;
    }
    if (t.dataset.draft === 'date') { App.draft.date = t.value; render(); }
  });

  document.addEventListener('input', e => {
    const t = e.target;
    if (t.classList.contains('dv')) {
      const v = H.parseNum(t.value);
      const a = App.state.accounts.find(x => x.id === t.dataset.acc);
      App.draft.values[t.dataset.acc] = v != null && cx().isDebt(a) ? -Math.abs(v) : v;
      App.draft.touched[t.dataset.acc] = true;
      document.getElementById('draft-sum').innerHTML = App.draftSummaryHTML();
    } else if (t.dataset.draft === 'usd') {
      App.draft.usd = H.parseNum(t.value) || 0;
      document.getElementById('draft-sum').innerHTML = App.draftSummaryHTML();
    } else if (t.type === 'range' && t.dataset.setting) {
      t.nextElementSibling.textContent = t.value + (t.dataset.setting === 'returnRate' ? '%' : '');
    } else if (t.id === 'imp-text') {
      importRows = null;
      if (t.value.trim()) { importRows = window.HonImport.parseText(t.value); showImportPreview(); }
    } else if (t.dataset.ui === 'q') {
      clearTimeout(t._deb);
      t._deb = setTimeout(() => {
        App.ui.q = t.value; render();
        const s = document.querySelector('.search');
        if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); }
      }, 250);
    }
  });
  document.addEventListener('focusout', e => {
    const t = e.target;
    if (t.classList && t.classList.contains('dv')) { const v = H.parseNum(t.value); t.value = v == null ? '' : nf2.format(Math.abs(v)); }
  });
  document.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'k') { e.preventDefault(); palette(); }
    else if ((e.metaKey || e.ctrlKey) && e.key === 's' && route() === 'update') { e.preventDefault(); saveDraft(); }
  });

  // ---------- ניווט ----------
  const route = () => { const r = location.hash.slice(1); return window.HonViews[r] && r !== 'importDialog' && r !== 'tripEdit' ? r : 'home'; };
  const go = r => { if (location.hash === '#' + r) render(); else location.hash = '#' + r; };
  function renderSide() {
    const n = H.analyze(App.state).toReview.length;
    const r = route();
    document.getElementById('nav').innerHTML = NAV.map(x => `<a href="#${x.key}" aria-current="${r === x.key ? 'page' : 'false'}">${icon(x.icon)}<span>${x.label}</span>${x.badge && n ? `<em class="badge">${n}</em>` : ''}</a>`).join('');
  }
  function render() {
    const r = route();
    App.mounts = [];
    C.hideTip();
    document.getElementById('main').innerHTML = window.HonViews[r]();
    renderSide();
    App.mounts.forEach(f => f());
    if (r === 'settings') loadCredStatus();
  }
  App.render = render;
  addEventListener('hashchange', () => { render(); scrollTo({ top: 0 }); });

  async function restoreUserRules() {
    try { addAccounts(await api('/api/accounts')); } catch (e) { /* אין עדיין */ }
    let u;
    try { u = await api('/api/user-rules'); } catch (e) { return; }
    if (!u || !u.rules) { App.save(); render(); return; }
    const S = App.state;
    for (const k of ['rules', 'flowClass', 'catBudgets', 'notRecurring', 'yesRecurring', 'excluded', 'goals']) if (u[k]) S[k] = u[k];
    for (const k of ['savingsTarget', 'savingsGoal', 'salaryDesc', 'profile', 'trip', 'bigTrip', 'loanPerk']) if (u[k] != null) S.settings[k] = u[k];
    if (u.bigTripOut) S.bigTripOut = u.bigTripOut;
    await fillDaysFromPulls();
    App.save(); render();
  }
  // היסטוריית השווי מארכיון המשיכות במחשב: ימים שהמשיכה היומית רצה בהם והדשבורד לא היה פתוח (רק ימים שאין להם נקודה)
  async function fillDaysFromPulls() {
    const S = App.state;
    try {
      const pulls = await api('/api/pulls'), lk = await api('/api/last-known');
      const have = new Set(S.snapshots.map(x => x.date));
      let n = 0;
      for (const sn of H.snapshotsFromPulls(S, pulls, lk || {})) if (!have.has(sn.date) && Object.keys(sn.values).length) { S.snapshots.push(sn); n++; }
      if (n) { App.save(); render(); }
    } catch (e) { /* בלי ארכיון: נשארים עם מה שיש */ }
  }

  // 1.11–6.11.2026: אינטראקטיב נקרא כ־$12,408.67 (ערך דמה 12345 + 63.67) במקום $2,008.48. מתקנים את הנקודות האלה פעם אחת
  // 28.11.2026: שני החשבונות באינטראקטיב נסגרו (הכסף נמשך). מאז היתרה 0, וההיסטוריה שלפני נשארת
  function ibkrClosedOnce() {
    const S = App.state;
    if (S.settings.ibkrClosed2811) return;
    for (const s of S.snapshots) if (s.date >= '2026-11-28' && s.values.ibkr_trade) s.values.ibkr_trade = 0;
    S.settings.ibkrClosed2811 = true;
    App.save();
  }
  function repairIbkrOnce() {
    const S = App.state;
    if (S.settings.ibkrFix1106) return;
    for (const s of S.snapshots) if (s.date >= '2026-11-01' && s.values.ibkr_trade > 20000) s.values.ibkr_trade = Math.round(s.values.ibkr_trade * 2008.48 / 12408.67 * 100) / 100;
    S.settings.ibkrFix1106 = true;
    App.save();
  }
  // 22.10.2026: משיכה ביקשה מ־22.9 והבנק החזיר מ־23.9, ו־22.9 נמחק. מחזירים מהקובץ במחשב ימים שחסרים לגמרי
  async function repairBankOnce() {
    const S = App.state;
    if (S.settings.bankRepair2210) return;
    let h;
    try { h = await api('/api/bank-history'); } catch (e) { return; }
    let n = 0;
    for (const [account, rows] of Object.entries(h || {})) {
      const have = new Set(S.bankTx.filter(t => t.account === account).map(t => t.date));
      if (!have.size) continue;
      for (const r of rows) if (!have.has(r.date) && r.amount != null) { S.bankTx.push(Object.assign({ id: H.uid('bt'), account }, r)); n++; }
    }
    S.bankTx.sort((a, b) => a.date.localeCompare(b.date));
    S.settings.bankRepair2210 = true;
    App.save(); if (n) render();
  }

  window.addEventListener('DOMContentLoaded', async () => {
    applyPrivacy();
    render();
    if (!hadState) await restoreUserRules();
    await repairBankOnce();
    repairIbkrOnce();
    ibkrClosedOnce();
    await ingestBackgroundPull();
    await fillDaysFromPulls();
    fillFromLastKnown();
    importHistoryOnce();
    loadJournal();
    syncUserRules();
  });
})();
