// לב המערכת: מצב, חישובים, קטגוריות וניתוח תנועות אשראי.
// חשוב: תנועות האשראי הן לניתוח בלבד. השווי הנקי מחושב רק מיתרות החשבונות במאזן,
// שכבר כוללות את החיוב הקרוב של כל כרטיס — כך שאף הוצאה לא נספרת פעמיים.
(function () {
  'use strict';

  const KEY = 'hon.v1';

  // ---------- סוגי חשבונות וקבוצות ----------
  const TYPES = {
    checking: { label: 'עו"ש', group: 'liquid' },
    mmf: { label: 'קרן כספית', group: 'liquid' },
    brokerage: { label: 'תיק השקעות', group: 'invest' },
    longterm: { label: 'פנסיה, השתלמות או גמל', group: 'longterm' },
    credit: { label: 'כרטיס אשראי', group: 'debt' },
    loan: { label: 'הלוואה', group: 'debt' },
  };
  const GROUPS = [
    { key: 'liquid', label: 'כסף נזיל', color: 'var(--b200)' },
    { key: 'invest', label: 'השקעות', color: 'var(--b50)' },
    { key: 'longterm', label: 'חיסכון ארוך טווח', color: 'var(--b100)' },
    { key: 'debt', label: 'חובות', color: 'var(--b20)' },
  ];

  // ---------- קטגוריות הוצאה ----------
  const CATEGORIES = [
    { key: 'food', label: 'סופר ומזון', icon: '🛒', words: ['שופרסל', 'רמי לוי', 'ויקטורי', 'יוחננוף', 'טיב טעם', 'מגה', 'אושר עד', 'am:pm', 'ampm', 'יינות ביתן', 'חצי חינם', 'קרפור', 'carrefour', 'מכולת'] },
    { key: 'dining', label: 'מסעדות ומשלוחים', icon: '🍽️', words: ['וולט', 'wolt', 'תן ביס', '10bis', 'מסעד', 'קפה', 'ארומה', 'cafe', 'מקדונלד', 'בורגר', 'פיצה', 'סושי', 'שווארמה', 'פלאפל', 'גרג'] },
    { key: 'transport', label: 'רכב ותחבורה', icon: '🚗', words: ['פז ', 'פז-', 'דלק', 'סונול', 'דור אלון', 'yellow', 'חניון', 'פנגו', 'pango', 'cellopark', 'סלופארק', 'רב קו', 'רב-קו', 'gett', 'כביש 6', 'מוסך', 'טסט', 'רכבת'] },
    { key: 'subs', label: 'מנויים', icon: '🔁', words: ['netflix', 'נטפליקס', 'spotify', 'ספוטיפיי', 'apple.com', 'icloud', 'google', 'youtube', 'disney', 'openai', 'chatgpt', 'claude', 'prime', 'dazn'] },
    { key: 'health', label: 'בריאות, כושר וטיפוח', icon: '💪', words: ['ארנה', 'אייקון', 'הולמס', 'gym', 'יוגה', 'פילאטיס', 'סופר-פארם', 'סופר פארם', 'super-pharm', 'מרקחת', 'מכבי', 'כללית', 'מאוחדת', 'רופא', 'וולנס'] },
    { key: 'shopping', label: 'קניות', icon: '🛍️', words: ['זארה', 'zara', 'h&m', 'קסטרו', 'castro', 'ksp', 'איבורי', 'ivory', 'איקאה', 'ikea', 'amazon', 'אמזון', 'aliexpress', 'shein', 'טרמינל', 'terminal', 'נייקי', 'nike', 'אדידס', 'מחסני', 'באג'] },
    { key: 'travel', label: 'טיולים וחו״ל', icon: '✈️', words: ['אל על', 'el al', 'ישראייר', 'ארקיע', 'booking', 'airbnb', 'ryanair', 'wizz', 'agoda', 'אגודה', 'hotel', 'מלון', 'expedia'] },
    { key: 'bills', label: 'חשבונות ותקשורת', icon: '📱', words: ['סלקום', 'פרטנר', 'הוט', 'בזק', 'גולן', 'חשמל', 'ארנונה', 'מי ', 'גז'] },
    { key: 'fun', label: 'בילוי ופנאי', icon: '🎉', words: ['סינמה', 'cinema', 'יס פלאנט', 'הופעה', 'eventim', 'לאן', 'leaan', 'בר ', 'פאב', 'מוזיאון', 'כרטיסים'] },
    { key: 'insurance', label: 'ביטוחים', icon: '🛡️', words: ['הפניקס', 'הראל', 'כלל ביטוח', 'מנורה', 'איילון', 'ביטוח רכב', 'ביטוח חובה', 'ביטוח דירה'] },
    { key: 'gov', label: 'ביטוח לאומי, אגרות וקנסות', icon: '🏛️', words: ['ביטוח לאומי', 'קנס', 'עיריית', 'עירית', 'מועצה', 'משרד התחבורה', 'מ התחבורה', 'רשות המסים', 'מס הכנסה', 'אגרה'] },
    { key: 'transfers', label: 'העברות (ביט/פייבוקס)', icon: '↔️', words: ['העברה ב', 'bit', 'פייבוקס', 'paybox'] },
    { key: 'fees', label: 'עמלות וריבית', icon: '🏦', words: ['עמלה', 'עמלת', 'ריבית', 'דמי כרטיס', 'דמי מנוי'] },
    { key: 'other', label: 'אחר', icon: '📦', words: [] },
  ];
  const CAT = Object.fromEntries(CATEGORIES.map(c => [c.key, c]));
  const RULES_VERSION = 6;

  const DEFAULT_SETTINGS = { largeThreshold: 600, privacy: false, returnRate: 5, targetNetWorth: 1000000, feeBenchmark: 0.5, years: 15 };

  // ---------- טעינה ושדרוג גרסה ----------
  function migrate(s) {
    s.transactions = s.transactions || [];
    s.bankTx = s.bankTx || [];
    s.notRecurring = s.notRecurring || [];
    s.yesRecurring = s.yesRecurring || [];
    s.recAskLater = s.recAskLater || {};
    s.excluded = s.excluded || [];
    s.ruleLog = s.ruleLog || {};
    s.flowClass = s.flowClass || {};
    s.rules = s.rules || {};
    s.catBudgets = s.catBudgets || {};
    s.settings = Object.assign({}, DEFAULT_SETTINGS, s.settings || {});
    s.goals = s.goals || [];
    s.tasks = s.tasks || [];
    s.budget = s.budget || { income: [], expenses: [] };
    // כשהכללים מתעדכנים (RULES_VERSION) כל התנועות מסווגות מחדש. כלל שהמשתמש קבע נשמר ב־s.rules וקודם לכל
    if (s.settings.rulesVersion !== RULES_VERSION) { for (const t of s.transactions) t.category = guessCategory(t.merchant, s.rules, t); s.settings.rulesVersion = RULES_VERSION; }
    for (const t of s.transactions) if (!t.category) t.category = guessCategory(t.merchant, s.rules, t);
    return s;
  }
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && s.version) return migrate(s);
    } catch (e) { /* פעם ראשונה */ }
    return migrate(JSON.parse(JSON.stringify(window.HON_SAMPLE)));
  }
  // analyze ו־coach נקראים כ־20 פעם בכל ציור (תזרים, מחזור, מאמן, 6 תקופות קודמות). זוכרים את התוצאה עד השמירה הבאה
  const memo = { s: null, an: null, co: null };
  const fresh = state => { if (memo.s !== state) Object.assign(memo, { s: state, an: null, co: null }); return memo; };
  function persist(state) { memo.s = null; localStorage.setItem(KEY, JSON.stringify(state)); }

  // ---------- עזרים ----------
  const nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  const nf2 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
  // אגורות מוצגות כשיש (291,788.56); סכום עגול נשאר בלי ‎.00
  const nfAg = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  function moneyTxt(n, sign) {
    if (n == null || isNaN(n)) return '—';
    const r = Math.round(n * 100) / 100;
    const s = r < 0 ? '−' : (sign && r > 0 ? '+' : '');
    const a = Math.abs(r);
    return `₪ ${s}${Number.isInteger(a) ? nf.format(a) : nfAg.format(a)}`;
  }
  function pctTxt(x, sign) {
    if (x == null || !isFinite(x)) return '—';
    const v = Math.abs(x * 100);
    const s = x < 0 ? '−' : (sign && x > 0 ? '+' : '');
    return `${s}${v < 10 ? v.toFixed(1) : Math.round(v)}%`;
  }
  function compact(n) {
    const a = Math.abs(n), s = n < 0 ? '−' : '';
    if (a >= 1e6) return `${s}${(a / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace(/\.0$/, '')}M`;
    if (a >= 1e3) return `${s}${Math.round(a / 1e3)}K`;
    return `${s}${Math.round(a)}`;
  }
  const d8 = d => new Date(d + 'T00:00');
  const iso = dt => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  const today = () => iso(new Date());
  const monthKey = d => d.slice(0, 7);
  const daysBetween = (a, b) => Math.round((d8(b) - d8(a)) / 864e5);
  const daysInMonth = mk => new Date(+mk.slice(0, 4), +mk.slice(5, 7), 0).getDate();
  function addMonths(mk, n) {
    const d = new Date(+mk.slice(0, 4), +mk.slice(5, 7) - 1 + n, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }
  const fmt = {
    month: d => d8(d.length === 7 ? d + '-01' : d).toLocaleDateString('he-IL', { month: 'long', year: 'numeric' }),
    monthOnly: d => d8(d.length === 7 ? d + '-01' : d).toLocaleDateString('he-IL', { month: 'long' }),
    day: d => d8(d).toLocaleDateString('he-IL', { day: 'numeric', month: 'long', year: 'numeric' }),
    dayShort: d => d8(d).toLocaleDateString('he-IL', { day: 'numeric', month: 'long' }),
    dm: d => d8(d).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' }),
    shortMonth: d => d8(d.length === 7 ? d + '-01' : d).toLocaleDateString('he-IL', { month: 'short', year: '2-digit' }),
  };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = p => p + '_' + Math.random().toString(36).slice(2, 9);
  const sum = arr => arr.reduce((a, b) => a + (Number(b) || 0), 0);
  const median = arr => { if (!arr.length) return 0; const s = [...arr].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  function parseNum(s) {
    if (s == null) return null;
    const t = String(s).replace(/[^\d.\-−]/g, '').replace('−', '-');
    if (t === '' || t === '-') return null;
    const n = parseFloat(t);
    return isFinite(n) ? n : null;
  }
  const at = p => p ? (/^[A-Za-z0-9]/.test(p) ? ' ב־' : ' ב') + p : '';
  function ago(days) {
    if (days <= 0) return 'היום';
    if (days === 1) return 'אתמול';
    if (days < 45) return `לפני ${days} ימים`;
    return `לפני כ־${Math.round(days / 30.44)} חודשים`;
  }
  function ahead(days) {
    if (days <= 0) return 'היום';
    if (days === 1) return 'מחר';
    if (days < 45) return `בעוד ${days} ימים`;
    return `בעוד כ־${Math.round(days / 30.44)} חודשים`;
  }

  // ---------- מאזן ----------
  function makeCalc(state) {
    const groupOf = a => TYPES[a.type] ? TYPES[a.type].group : 'liquid';
    return {
      groupOf,
      isDebt: a => groupOf(a) === 'debt',
      calc(snap) {
        const r = { net: 0, assets: 0, debt: 0, groups: { liquid: 0, invest: 0, longterm: 0, debt: 0 }, acc: {} };
        for (const a of state.accounts) {
          let v = snap.values[a.id];
          if (v == null || v === '') continue;
          if (a.currency === 'USD') v *= (snap.usd || 0);
          r.acc[a.id] = v;
          r.net += v;
          r.groups[groupOf(a)] += v;
          if (v < 0) r.debt += v; else r.assets += v;
        }
        return r;
      },
    };
  }

  // ---------- תנועות: ניקוי שם, קטגוריה, כפילויות ----------
  function merchantKey(m) {
    return String(m || '').toLowerCase()
      .replace(/תשלום\s*\d+\s*(מתוך|מ-|\/)\s*\d+/g, '')
      .replace(/[\d#*"'׳״().,\-_/\\]+/g, ' ')
      .replace(/\b(בע"?מ|ltd|inc|il|com)\b/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }
  // סדר: כלל של המשתמש ← merchant-rules.js (מדויק, ואז תחילית) ← עסקה במטבע זר = טיולים וחו"ל ← מילות מפתח ← אחר
  function guessCategory(merchant, rules, tx) {
    const k = merchantKey(merchant);
    if (rules && rules[k]) return rules[k];
    const MR = window.HON_MERCHANT_RULES || {};
    if (MR.exact && MR.exact[k]) return MR.exact[k];
    for (const [pre, c] of Object.entries(MR.prefixes || {})) if (k.startsWith(pre)) return c;
    if (tx && tx.currency && tx.currency !== 'ILS' && !(MR.foreignNotTravel || []).some(w => k.includes(w))) return 'travel';
    const low = ' ' + String(merchant || '').toLowerCase() + ' ';
    for (const c of CATEGORIES) if (c.words.some(w => low.includes(w.toLowerCase()))) return c.key;
    return 'other';
  }
  const txKey = t => `${t.date}|${merchantKey(t.merchant)}|${Math.round(t.amount * 100)}|${t.card || ''}`;

  /** מוסיף תנועות בלי כפילויות. מחזיר כמה נוספו בפועל. */
  function importTx(state, rows, card, source) {
    // תנועות לדוגמה נמחקות ברגע שמגיעות תנועות אמיתיות
    if (state.transactions.some(t => t.demo)) state.transactions = state.transactions.filter(t => !t.demo);
    const seen = {}, existing = {};
    for (const t of state.transactions) { const k = txKey(t); seen[k] = (seen[k] || 0) + 1; (existing[k] = existing[k] || []).push(t); }
    const incoming = {};
    let added = 0;
    // שדות נוספים מהבנק: מתי מחויב, האם עסקה מיידית, מטבע וסכום מקורי
    const EXTRA = ['chargeDate', 'immediate', 'currency', 'originalAmount', 'memo'];
    for (const r of rows) {
      if (!r.date || r.amount == null || !isFinite(r.amount)) continue;
      const t = { id: uid('tx'), date: r.date, merchant: (r.merchant || 'ללא שם').trim(), amount: r.amount, card: card || r.card || '', installment: r.installment || null, source, reviewed: false };
      for (const f of EXTRA) if (r[f] != null) t[f] = r[f];
      const k = txKey(t);
      incoming[k] = (incoming[k] || 0) + 1;
      // אם אותה תנועה בדיוק כבר קיימת אותו מספר פעמים — זו אותה תנועה שיובאה שוב (רק משלימים לה שדות חסרים)
      if (incoming[k] <= (seen[k] || 0)) {
        const old = existing[k][incoming[k] - 1];
        for (const f of EXTRA) if (old[f] == null && r[f] != null) old[f] = r[f];
        continue;
      }
      t.category = guessCategory(t.merchant, state.rules, t);
      state.transactions.push(t);
      added++;
    }
    return added;
  }

  // ---------- תנועות עו"ש ----------
  // הבנק הוא המקור: כל מה שבטווח שנמשך (מ־from והלאה) מוחלף במה שהבנק מראה עכשיו,
  // כך שתנועות שהיו "בתהליך" או "עתידיות" מתעדכנות, ושום דבר לא נכפל
  function importBankTx(state, account, from, rows) {
    const before = state.bankTx.filter(t => t.account === account && t.date >= from).length;
    state.bankTx = state.bankTx.filter(t => !(t.account === account && t.date >= from));
    for (const r of rows) state.bankTx.push(Object.assign({ id: uid('bt'), account }, r));
    state.bankTx.sort((a, b) => a.date.localeCompare(b.date));
    return { total: rows.length, added: Math.max(0, rows.length - before) };
  }

  // פירעון הלוואה: יורד כל חודש באותו יום (אצלנו 22), ובאותו יום או קצת אחרי חוזרת "הטבת ריבית בהלוואה"
  const LOAN_PAY = /הלוואה.{0,3}פ[י]?רעון|פ[י]?רעון הלוואה/;
  const LOAN_BENEFIT = /הטבת ריבית בהלוואה/;
  function loanPlan(state) {
    const tx = state.bankTx || [];
    const pays = tx.filter(t => LOAN_PAY.test(t.desc) && t.amount < 0);
    if (!pays.length) return null;
    const benefits = tx.filter(t => LOAN_BENEFIT.test(t.desc) && t.amount > 0);
    const days = {};
    for (const t of pays) days[+t.date.slice(8)] = (days[+t.date.slice(8)] || 0) + 1;
    const dom = +Object.entries(days).sort((a, b) => b[1] - a[1])[0][0];
    const last = pays[pays.length - 1], lastBenefit = benefits[benefits.length - 1];
    const now = today(), ym = now.slice(0, 7);
    const paidThisMonth = pays.some(t => t.date.slice(0, 7) === ym);
    const next = paidThisMonth ? `${addMonths(ym, 1)}-${String(dom).padStart(2, '0')}` : `${ym}-${String(dom).padStart(2, '0')}`;
    const history = pays.map(p => {
      const b = benefits.find(x => x.date >= p.date && daysBetween(p.date, x.date) <= 3);
      return { date: p.date, pay: -p.amount, benefit: b ? b.amount : 0 };
    });
    return { day: dom, next, pay: -last.amount, benefit: lastBenefit ? lastBenefit.amount : 0, net: -last.amount - (lastBenefit ? lastBenefit.amount : 0), history, late: !paidThisMonth && now > next };
  }

  // חיובים חוזרים מהעו"ש (הוראות קבע וכו'): אותו תיאור בלפחות שני חודשים, בערך פעם בחודש ובסכום דומה.
  // לא כולל חיובי כרטיסי אשראי (התנועות שלהם כבר בהוצאות אשראי) ולא את ההלוואה (יש לה כרטיס משלה)
  const CARD_CHARGE = /ישראכרט|מסטרקארד|ויזה|כאל|מקס|אמריקן|כרטיס/;
  function bankRecurring(state) {
    const now = today(), groups = {};
    for (const t of state.bankTx || []) {
      if (t.amount == null || t.amount >= 0 || t.date > now || CARD_CHARGE.test(t.desc) || LOAN_PAY.test(t.desc)) continue;
      (groups[t.desc.trim()] = groups[t.desc.trim()] || []).push(t);
    }
    const out = [];
    for (const [desc, list] of Object.entries(groups)) {
      const months = [...new Set(list.map(t => t.date.slice(0, 7)))];
      const confirmed = (state.yesRecurring || []).includes(merchantKey(desc));
      const amts = list.map(t => -t.amount), med = median(amts);
      if (!confirmed && (months.length < 2 || list.length > months.length + 1 || amts.some(a => Math.abs(a - med) / med > 0.15))) continue;
      const last = list[list.length - 1];
      if (daysBetween(last.date, now) > (confirmed ? 70 : 40) || (state.notRecurring || []).includes(merchantKey(desc))) continue;
      out.push({ desc, amount: -last.amount, lastDate: last.date, nextDate: iso(new Date(d8(last.date).setMonth(d8(last.date).getMonth() + 1))), months: months.length });
    }
    return out.sort((a, b) => b.amount - a.amount);
  }

  // ---------- מאמן פיננסי ----------
  // סיווג תנועות העו"ש: הכנסה, הוצאה, או העברה פנימית (בין חשבונות שלך, קנייה ומכירה של הקרן הכספית, קבלת ההלוואה).
  // המשתמש יכול לתקן כל תיאור ב־state.flowClass[תיאור] = 'income' | 'salary' | 'internal' | 'expense'
  const FLOW_INTERNAL = /מגדל כספי|ניוד|מבנק דיגיטל|העברה לבנק אחר|^הלוואה$|^ישראכרט|^הרשאה ישראכרט|מסטרקרד|^ויזה|^כאל|^מקס|הטבת ריבית בהלוואה|הלוואה.{0,3}פ[י]?רעון|פ[י]?רעון הלוואה/;
  const FLOW_SALARY = /בנק הפועלים\(י\)|זיכוי - בנק הפועלים/;
  function flowClass(state, t) {
    const k = t.desc.trim(), o = (state.flowClass || {})[k];
    if (o) return o;
    if (FLOW_INTERNAL.test(k)) return 'internal';
    if (t.amount > 0) return FLOW_SALARY.test(k) ? 'salary' : 'income';
    return 'expense';
  }
  // אילו קטגוריות אפשר לצמצם ואילו לא
  const NEED = { fixed: ['gov', 'insurance', 'bills', 'subs', 'fees'], essential: ['food', 'transport', 'health'] };
  const classOfCat = c => NEED.fixed.includes(c) ? 'fixed' : NEED.essential.includes(c) ? 'essential' : 'flex';

  function coach(state, opts) {
    if (opts) return coachNow(state, opts);
    const m = fresh(state);
    return m.co || (m.co = coachNow(state, {}));
  }
  function coachNow(state, opts = {}) {
    const now = today(), curM = monthKey(now);
    const an = analyze(state);
    const recurringKeys = an.recurringKeys;
    const bank = (state.bankTx || []).filter(t => t.amount != null && t.date <= now);
    const loan = loanPlan(state);
    // חודשים מלאים שיש בהם גם עו"ש וגם אשראי (לא החודש הנוכחי)
    const bankMonths = new Set(bank.map(t => monthKey(t.date)));
    const months = [...new Set(an.txs.map(t => monthKey(t.date)))].filter(m => m < curM && bankMonths.has(m) && m > [...bankMonths].sort()[0]).sort().slice(-6);
    const byMonth = months.map(m => {
      const b = bank.filter(t => monthKey(t.date) === m);
      const salary = sum(b.filter(t => t.amount > 0 && flowClass(state, t) === 'salary').map(t => t.amount));
      const other = sum(b.filter(t => t.amount > 0 && flowClass(state, t) === 'income').map(t => t.amount));
      const card = an.txs.filter(t => monthKey(t.date) === m);
      const cls = { fixed: 0, essential: 0, flex: 0 }, cats = {};
      for (const t of card) {
        const c = recurringKeys.has(merchantKey(t.merchant)) ? 'fixed' : classOfCat(t.category);
        cls[c] += t.amount; cats[t.category] = (cats[t.category] || 0) + t.amount;
      }
      // מהעו"ש: ההלוואה (נטו) קבועה; שאר ההוצאות הישירות גמישות
      const loanNet = -sum(b.filter(t => LOAN_PAY.test(t.desc) || LOAN_BENEFIT.test(t.desc)).map(t => t.amount));
      const bankOut = -sum(b.filter(t => t.amount < 0 && flowClass(state, t) === 'expense').map(t => t.amount));
      cls.fixed += loanNet; cls.flex += bankOut;
      if (loanNet) cats.loan = loanNet;
      if (bankOut) cats.bankOut = bankOut;
      const income = salary + other, expenses = cls.fixed + cls.essential + cls.flex;
      return { m, salary, other, income, ...cls, expenses, savings: income - expenses, cats };
    });
    const n = byMonth.length || 1, avgOf = f => sum(byMonth.map(f)) / n;
    const avg = { salary: avgOf(x => x.salary), other: avgOf(x => x.other), income: avgOf(x => x.income), fixed: avgOf(x => x.fixed), essential: avgOf(x => x.essential), flex: avgOf(x => x.flex), expenses: avgOf(x => x.expenses), savings: avgOf(x => x.savings) };
    avg.rate = avg.income ? avg.savings / avg.income : null;
    const catAvg = {};
    for (const x of byMonth) for (const [c, v] of Object.entries(x.cats)) catAvg[c] = (catAvg[c] || 0) + v / n;

    // יעד חיסכון וכמה לצמצם בגמישות (מהגדולה לקטנה, עד 35% מכל קטגוריה)
    // יעד בשקלים (מהשאלות של המאמן) קודם לאחוז מההגדרות
    const goalAmt = +state.settings.savingsGoal || 0;
    const target = goalAmt && avg.income ? goalAmt / avg.income : (state.settings.savingsTarget || 20) / 100;
    const targetAmt = goalAmt || avg.income * target, gap = Math.max(0, targetAmt - avg.savings);
    const flexCats = Object.entries(catAvg).filter(([c]) => classOfCat(c) === 'flex' || c === 'bankOut').sort((a, b) => b[1] - a[1]);
    let left = gap; const cuts = [];
    for (const [c, v] of flexCats) { if (left <= 0) break; const cut = Math.min(v * 0.35, left); if (cut >= 50) { cuts.push({ cat: c, avg: v, cut, to: v - cut }); left -= cut; } }

    // נזילות: עו"ש + קרן כספית מול הוצאות חודש (כרית ביטחון)
    const last = (state.snapshots || []).slice().sort((a, b) => a.date.localeCompare(b.date)).pop();
    const val = id => last && last.values[id] != null ? last.values[id] : 0;
    const accs = state.accounts.filter(a => !a.archived);
    const checking = sum(accs.filter(a => a.type === 'checking').map(a => val(a.id)));
    const liquid = checking + sum(accs.filter(a => a.type === 'mmf').map(a => val(a.id)));
    const essentialMonth = avg.fixed + avg.essential;
    const cushionMonths = essentialMonth ? liquid / essentialMonth : null;
    const idle = Math.max(0, checking - 2 * avg.expenses);
    const invested = sum(accs.filter(a => ['brokerage', 'longterm'].includes(a.type)).map(a => val(a.id)));
    const net = last ? sum(Object.values(last.values)) : 0;

    // טיולים: כמה הולך על טיולים בשנה, ותכנון הטיול הבא
    const yearAgo = iso(new Date(Date.now() - 365 * 864e5));
    const travelTx = an.txs.filter(t => t.category === 'travel' && t.date >= yearAgo && t.amount > 0);
    const spanM = Math.max(1, monthsBetween(an.txs.length ? an.txs[0].date : now, now));
    const travelYear = sum(travelTx.map(t => t.amount)) / spanM * 12;
    const trip = state.settings.trip || null;
    let tripPlan = null;
    if (trip && trip.amount && trip.date) {
      const mLeft = Math.max(1, monthsBetween(now, trip.date));
      tripPlan = { ...trip, monthsLeft: mLeft, perMonth: trip.amount / mLeft, fits: trip.amount / mLeft <= Math.max(0, avg.savings) };
    }
    // תחזית שווי: חיסכון חודשי קבוע, תשואה שנתית
    const r = (state.settings.returnRate || 5) / 100 / 12;
    const project = years => { let v = net; for (let i = 0; i < years * 12; i++) v = v * (1 + r) + Math.max(0, avg.savings); return v; };
    return { months: byMonth, avg, catAvg, target, targetAmt, gap, cuts, liquid, checking, cushionMonths, essentialMonth, idle, invested, net, travelYear, tripPlan, loan, project, classOfCat, flowClass: t => flowClass(state, t) };
  }
  // ההמלצות במילים של מאמן. כל המספרים מהנתונים, בלי AI בזמן ריצה. { kind: 'good' | 'warn' | 'tip', title, text }
  function coachAdvice(state, c) {
    // מאמן מדבר בסכומים עגולים: עד 1,000 לעשרות, מעל לפי מאות
    const round = v => Math.abs(v) >= 1000 ? Math.round(v / 100) * 100 : Math.round(v / 10) * 10;
    const out = [], m = v => moneyTxt(round(v)), pct = v => Math.round(v * 100) + '%';
    const a = c.avg;
    if (!c.months.length) return [{ kind: 'tip', title: 'עוד אין מספיק נתונים', text: 'אחרי חודש מלא אחד עם עו״ש ואשראי, המאמן יוכל לחשב כמה נשאר לך בכל חודש.' }];
    // 1. השורה התחתונה
    out.push(a.rate >= c.target
      ? { kind: 'good', title: `אתה חוסך ${pct(a.rate)} מההכנסה`, text: `בממוצע נכנסים ${m(a.income)} בחודש ונשארים ${m(a.savings)}. זה מעל היעד של ${pct(c.target)}. מה שחשוב עכשיו הוא לא לבזבז את החיסכון, אלא לתת לו לעבוד (ראה למטה).` }
      : { kind: 'warn', title: `נשאר לך רק ${pct(Math.max(0, a.rate))} מההכנסה`, text: `היעד הוא ${pct(c.target)}, כלומר ${m(c.targetAmt)} בחודש. חסרים ${m(c.gap)} בחודש. הנה איפה הכי קל למצוא אותם:` });
    // 2. איפה לצמצם (או כמה עוד אפשר לחסוך אם רוצים)
    const label = k => k === 'bankOut' ? 'העברות והוצאות ישירות מהעו״ש' : (CAT[k] ? CAT[k].label : k);
    if (c.cuts.length) {
      for (const x of c.cuts) out.push({ kind: 'tip', title: `${label(x.cat)}: מ־${m(x.avg)} ל־${m(x.to)} בחודש`, text: `חיסכון של ${m(x.cut)} בחודש, ${m(x.cut * 12)} בשנה.` });
    } else {
      const flex = Object.entries(c.catAvg).filter(([k]) => c.classOfCat(k) === 'flex' && k !== 'travel').sort((x, y) => y[1] - x[1]).slice(0, 2);
      if (flex.length) out.push({ kind: 'tip', title: 'אם תרצה לחסוך עוד', text: flex.map(([k, v]) => `${label(k)} עולים ${m(v)} בחודש. רבע פחות = ${m(v * 0.25 * 12)} בשנה`).join('. ') + '.' });
    }
    // 3. טיולים
    const trav = c.catAvg.travel || 0;
    if (trav > 0) out.push({ kind: 'tip', title: `טיולים: ${m(trav)} בחודש בממוצע`, text: `זה ${pct(trav / a.expenses)} מכל ההוצאות, בערך ${m(trav * 12)} בשנה. כדי שטיול לא יהפוך חודש למינוס (כמו שקרה), כדאי לשים בצד ${m(Math.round(trav / 50) * 50)} כל חודש בקרן הכספית כ"קופת טיולים", ולממן ממנה את הטיול הבא.` });
    // 4. חודשים במינוס
    const neg = c.months.filter(x => x.savings < 0);
    if (neg.length) out.push({ kind: 'warn', title: `${neg.length === 1 ? 'חודש אחד' : neg.length + ' חודשים'} במינוס`, text: neg.map(x => `ב${fmt.monthOnly(x.m)} יצא ${m(-x.savings)} יותר ממה שנכנס (בעיקר ${label(Object.entries(x.cats).sort((p, q) => q[1] - p[1])[0][0])})`).join('. ') + '.' });
    // 5. כרית ביטחון ונזילות
    if (c.cushionMonths != null) {
      const need = c.essentialMonth * 6;
      out.push(c.cushionMonths >= 6
        ? { kind: 'good', title: `כרית ביטחון של ${Math.floor(c.cushionMonths)} חודשים`, text: `עו״ש וקרן כספית (${m(c.liquid)}) מכסים ${Math.floor(c.cushionMonths)} חודשים של הוצאות קבועות והכרחיות. מספיק להשאיר בערך ${m(need)} (חצי שנה). ${c.liquid - need > 20000 ? `את השאר (${m(c.liquid - need)}) כדאי לשקול להשקיע לטווח ארוך, אחרי שמפרישים לטיולים הקרובים.` : ''}` }
        : { kind: 'warn', title: `כרית ביטחון של ${c.cushionMonths.toFixed(1)} חודשים בלבד`, text: `מומלץ לפחות 6 חודשים של הוצאות קבועות והכרחיות: ${m(need)}. יש ${m(c.liquid)}.` });
    }
    if (c.idle > 5000) out.push({ kind: 'tip', title: `${m(c.idle)} סתם יושבים בעו״ש`, text: 'זה יותר מחודשיים של הוצאות. בקרן כספית הם היו מרוויחים בערך 4% בשנה.' });
    // 6. הלוואה
    if (c.loan) out.push({ kind: 'good', title: 'ההלוואה כמעט בלי ריבית', text: `הטבת הריבית (${m(c.loan.benefit)}) מחזירה כמעט את כל הריבית. לכן אין סיבה להחזיר אותה מוקדם. עדיף שהכסף יעבוד בהשקעות.` });
    // 7. הכנסה לא קבועה
    const sal = c.months.map(x => x.salary).filter(Boolean);
    if (sal.length >= 3 && Math.max(...sal) > Math.min(...sal) * 1.3) out.push({ kind: 'tip', title: 'המשכורת משתנה מחודש לחודש', text: `בין ${m(Math.min(...sal))} ל־${m(Math.max(...sal))}. כדאי לתכנן הוצאות לפי החודש החלש, ומה שנכנס מעבר לזה לשים ישר בצד.` });
    // 8. עתיד
    out.push({ kind: 'good', title: 'אם תמשיך ככה', text: `בחיסכון של ${m(Math.max(0, a.savings))} בחודש ותשואה של ${state.settings.returnRate || 5}% בשנה, השווי הנקי יגיע לבערך ${m(Math.round(c.project(5) / 1000) * 1000)} בעוד 5 שנים, ו־${m(Math.round(c.project(10) / 1000) * 1000)} בעוד 10.` });
    return out;
  }


  // מגמה לכל קטגוריה ב־6 החודשים האחרונים (Monarch)
  function categoryTrends(state, n = 6) {
    const an = analyze(state), now = chargeKey({ date: today() });
    const months = an.months.slice(-n);
    const rows = {};
    for (const t of an.txs) { const m = chargeKey(t); if (!months.includes(m) || t.amount <= 0) continue; (rows[t.category] = rows[t.category] || Object.fromEntries(months.map(x => [x, 0])))[m] += t.amount; }
    return { months, rows: Object.entries(rows).map(([k, v]) => { const vals = months.map(m => v[m]); const full = vals.slice(0, -1); return { k, vals, avg: full.length ? sum(full) / full.length : vals[0] }; }).sort((a, b) => b.avg - a.avg) };
  }

  // בית עסק אחד (Copilot): כל העסקאות, לפי חודש, ממוצע ומתי התחיל
  function merchantStats(state, key) {
    const list = analyze(state).txs.filter(t => merchantKey(t.merchant) === key);
    const byMonth = {};
    for (const t of list) byMonth[monthKey(t.date)] = (byMonth[monthKey(t.date)] || 0) + t.amount;
    const months = Object.keys(byMonth).sort();
    return { key, name: list.length ? list[list.length - 1].merchant : key, list, total: sum(list.map(t => t.amount)), count: list.length, first: list.length ? list[0].date : null, last: list.length ? list[list.length - 1].date : null, byMonth, months, perMonth: months.length ? sum(Object.values(byMonth)) / months.length : 0, category: list.length ? list[list.length - 1].category : null };
  }

  // ---------- "האם זה קבוע?": מה שאולי קבוע, כדי לשאול את המשתמש ----------
  // א. אותו סכום בדיוק לפחות פעמיים, בחודשים שונים. ב. לפחות 3 פעמים בסכומים שונים, אבל בקצב של בערך פעם בחודש.
  // לא שואלים על מה שכבר קבוע, מה שהמשתמש כבר ענה עליו, מה שנדחה ל"אחר כך" (30 יום), טיולים, ותשלומים.
  function recurringCandidates(state) {
    const an = analyze(state), now = today();
    const answered = new Set([...(state.notRecurring || []), ...(state.yesRecurring || [])]);
    const later = state.recAskLater || {};
    const skip = k => answered.has(k) || an.recurringKeys.has(k) || (later[k] && daysBetween(later[k], now) < 30);
    const groups = {};
    for (const t of an.txs) if (t.amount > 0 && !t.installment && t.category !== 'travel' && t.category !== 'transfers') (groups[merchantKey(t.merchant)] = groups[merchantKey(t.merchant)] || { name: t.merchant, src: 'card', cat: t.category, list: [] }).list.push({ date: t.date, amount: t.amount });
    const bankRec = new Set(bankRecurring(state).map(r => merchantKey(r.desc)));
    for (const t of state.bankTx || []) {
      if (t.amount == null || t.amount >= 0 || t.date > now || CARD_CHARGE.test(t.desc) || LOAN_PAY.test(t.desc) || flowClass(state, t) !== 'expense') continue;
      const k = merchantKey(t.desc);
      if (bankRec.has(k)) continue;
      (groups[k] = groups[k] || { name: t.desc.trim(), src: 'bank', cat: null, list: [] }).list.push({ date: t.date, amount: -t.amount });
    }
    const out = [];
    for (const [k, g] of Object.entries(groups)) {
      if (skip(k) || !k) continue;
      const L = g.list.sort((a, b) => a.date.localeCompare(b.date));
      const months = [...new Set(L.map(t => monthKey(t.date)))];
      if (months.length < 2 || daysBetween(L[L.length - 1].date, now) > 60) continue;
      const perMonth = L.length / months.length;
      const counts = {};
      for (const t of L) counts[Math.round(t.amount * 100)] = (counts[Math.round(t.amount * 100)] || []).concat(monthKey(t.date));
      const sameAmt = Object.entries(counts).filter(([, ms]) => new Set(ms).size >= 2).sort((a, b) => b[1].length - a[1].length)[0];
      let why = null;
      if (sameAmt && perMonth <= 2) why = { kind: 'same', score: new Set(sameAmt[1]).size * 2, text: `${moneyTxt(+sameAmt[0] / 100)} בדיוק, ב־${new Set(sameAmt[1]).size} חודשים שונים` };
      else if (L.length >= 3 && months.length >= 3 && perMonth <= 1.5) why = { kind: 'regular', score: months.length, text: `${L.length} פעמים ב־${months.length} חודשים, בערך פעם בחודש, בסכומים שונים` };
      if (!why) continue;
      const amts = L.map(t => t.amount);
      out.push({ key: k, name: g.name, src: g.src, category: g.cat, count: L.length, months: months.length, last: L[L.length - 1], avg: sum(amts) / amts.length, min: Math.min(...amts), max: Math.max(...amts), why, recent: L.slice(-4).reverse() });
    }
    // קודם מה שהכי סביר: אותו סכום, אחר כך הרבה חודשים
    return out.sort((a, b) => b.why.score - a.why.score || b.avg - a.avg);
  }

  // ---------- מחזור האשראי: מה־10 עד ה־10 הבא (ישראכרט מחייב ב־10, ומשם הכל מתחיל מאפס) ----------
  const CYCLE_DAY = 10;
  const pad2 = n => String(n).padStart(2, '0');
  function cycleStartOf(date) {
    const y = +date.slice(0, 4), m = +date.slice(5, 7), d = +date.slice(8, 10);
    const mk = d >= CYCLE_DAY ? `${y}-${pad2(m)}` : addMonths(`${y}-${pad2(m)}`, -1);
    return `${mk}-${pad2(CYCLE_DAY)}`;
  }
  // מפתח התקופה של תאריך: החודש שבו התקופה (10 עד 10) מתחילה. 9.10 שייך ל־"2026-09", 10.10 ל־"2026-10"
  const periodKey = date => cycleStartOf(date).slice(0, 7);
  // עמוד האשראי: לפי החיוב. עסקה שתרד ב־10.11 שייכת ל־"2026-11"; מיידית, לחודש שבו ירדה
  const chargeKey = t => (t.chargeDate || t.date).slice(0, 7);
  const periodLabel = pk => `${CYCLE_DAY}.${+pk.slice(5, 7)}–${CYCLE_DAY - 1}.${+addMonths(pk, 1).slice(5, 7)}`;
  const cycleShift = (start, n) => `${addMonths(start.slice(0, 7), n)}-${pad2(CYCLE_DAY)}`;
  // offset: 0 = המחזור הנוכחי, ‎-1 = הקודם. card: מזהה כרטיס או null לשניהם. עסקה נספרת לפי תאריך הקנייה
  function creditCycle(state, offset = 0, card = null) {
    const an = analyze(state), now = today();
    const start = cycleShift(cycleStartOf(now), offset), end = cycleShift(start, 1);
    const days = daysBetween(start, end), isCur = offset === 0;
    const upto = isCur ? Math.min(days, daysBetween(start, now) + 1) : days;
    const pick = t => !card || t.card === card;
    const inCycle = (t, a, b) => t.date >= a && t.date < b;
    const list = an.txs.filter(t => pick(t) && inCycle(t, start, end) && t.date <= now);
    const cum = (a, b, n) => { const out = new Array(n).fill(0); for (const t of an.txs) if (pick(t) && inCycle(t, a, b)) { const i = daysBetween(a, t.date); if (i < n) out[i] += t.amount; } for (let i = 1; i < n; i++) out[i] += out[i - 1]; return out; };
    const spent = sum(list.map(t => t.amount));
    const byCard = {}, byCat = {};
    for (const t of list) { byCard[t.card] = (byCard[t.card] || 0) + t.amount; byCat[t.category] = (byCat[t.category] || 0) + t.amount; }
    const prevStart = cycleShift(start, -1);
    const hasPrev = an.txs.some(t => pick(t) && t.date < start && t.date >= prevStart);
    const prevCum = hasPrev ? cum(prevStart, start, daysBetween(prevStart, start)) : null;
    const prevTotal = prevCum ? prevCum[prevCum.length - 1] : null;
    const prevSameDay = prevCum ? prevCum[Math.min(upto, prevCum.length) - 1] : null;
    // ממוצע 3 המחזורים הקודמים
    const olds = [1, 2, 3].map(k => { const a = cycleShift(start, -k), b = cycleShift(start, -k + 1); return an.txs.some(t => pick(t) && t.date >= a && t.date < b) ? sum(an.txs.filter(t => pick(t) && inCycle(t, a, b)).map(t => t.amount)) : null; }).filter(v => v != null);
    const avg = olds.length ? sum(olds) / olds.length : null;
    const projected = isCur && upto >= 3 ? spent / upto * days : isCur ? null : spent;
    return { start, end, days, upto, isCur, offset, card, list: list.slice().reverse(), spent, byCard, byCat: Object.entries(byCat).sort((a, b) => b[1] - a[1]),
      cum: cum(start, end, days).slice(0, upto), prevCum, prevTotal, prevSameDay, avg, projected,
      immediate: sum(list.filter(t => t.immediate).map(t => t.amount)), count: list.length,
      hasOlder: an.txs.some(t => pick(t) && t.date < prevStart) || hasPrev };
  }

  // נקודות שווי מארכיון המשיכות (pulls/<יום>.json): יתרה שלא נמשכה ביום מסוים נשארת מהפעם הקודמת, או מהערך האחרון הידוע.
  // משמש את אתר הצפייה, ואת הדשבורד כשהדפדפן נמחק
  function snapshotsFromPulls(state, pulls, lastKnown = {}) {
    const calc = makeCalc(state), out = [];
    let running = {};
    for (const p of pulls.slice().sort((a, b) => a.date.localeCompare(b.date))) {
      running = Object.assign({}, running, p.balances);
      for (const [id, k] of Object.entries(lastKnown)) if (running[id] == null && k.date <= p.date) running[id] = k.value;
      const values = {};
      for (const a of state.accounts) if (running[a.id] != null && !a.archived) values[a.id] = calc.isDebt(a) ? -Math.abs(running[a.id]) : running[a.id];
      out.push({ id: 'p' + p.date, date: p.date, usd: 0, values });
    }
    return out;
  }

  // ---------- התזרים (RiseUp): התקופה הכלכלית מה־10 עד ה־10, מה צפוי ומה כבר קרה ----------
  // הכנסות (צפוי מול נכנס), קבועות (שולם ✓ / עוד לא), קטגוריות למעקב (יעד לכל אחת), משתנות, חיסכון וקופות,
  // יעד שבועי דינמי (מה שנשאר מחולק לשבועות שנשארו), וצפי לסוף התקופה. עסקה ב־state.excluded לא נספרת ("חריגה").
  const r50 = v => Math.round(v / 50) * 50;
  // המשכורת: מי ששולח כסף בין ה־5 ל־10 ברוב החודשים (או מה שהמשתמש בחר, settings.salaryDesc). null = לא זוהתה, שואלים
  function salaryDesc(state) {
    if (state.settings.salaryDesc) return state.settings.salaryDesc;
    const months = {}, amts = {};
    for (const t of state.bankTx || []) {
      const d = +t.date.slice(8, 10);
      if (!(t.amount > 0) || d < 5 || d > 10 || flowClass(state, t) === 'internal') continue;
      const k = t.desc.trim();
      (months[k] = months[k] || new Set()).add(t.date.slice(0, 7)); (amts[k] = amts[k] || []).push(t.amount);
    }
    return Object.keys(months).filter(k => months[k].size >= 3).sort((a, b) => months[b].size - months[a].size || median(amts[b]) - median(amts[a]))[0] || null;
  }
  // הכניסות בחלון ה־5 עד ה־10 של התקופה (בשביל לבחור מהן את המשכורת)
  function salaryWindow(state, start) {
    const ws = `${start.slice(0, 7)}-05`;
    return (state.bankTx || []).filter(t => t.amount > 0 && t.date >= ws && t.date <= start);
  }
  function salaryFor(state, start) {
    const desc = salaryDesc(state);
    const hits = desc ? salaryWindow(state, start).filter(t => t.desc.trim() === desc) : [];
    if (!hits.length) return null;
    const top = hits.reduce((x, y) => (y.amount > x.amount ? y : x));
    return { desc, amount: top.amount, date: top.date };
  }
  function cashflow(state, off = 0) {
    const cy = creditCycle(state, off), an = analyze(state), c = coach(state), now = today();
    const ex = new Set(state.excluded || []);
    const inP = (d, a = cy.start, b = cy.end) => d >= a && d < b;
    const bankAll = (state.bankTx || []).filter(t => t.amount != null && t.date <= now);
    const bank = bankAll.filter(t => inP(t.date));
    // --- הכנסה: רק המשכורת שנכנסה בפועל, בין ה־5 ל־10 בחודש שבו התקופה מתחילה (לא הפקדות, ביט או צפי)
    const sal = salaryFor(state, cy.start);
    const incomeRows = sal ? [{ name: 'משכורת', sub: sal.desc, amount: sal.amount, date: sal.date, done: true }] : [];
    const incomeActual = sal ? sal.amount : 0, incomeExpected = incomeActual;
    // --- קבועות
    const fixed = [];
    const lp = loanPlan(state);
    if (lp) {
      const paid = bank.filter(t => LOAN_PAY.test(t.desc) || LOAN_BENEFIT.test(t.desc));
      // נטו = פירעון פחות הטבת הריבית. ההטבה יכולה להגיע אחרי הפירעון: עד שהיא נכנסת, מורידים את ההטבה של החודש הקודם
      const payT = paid.filter(t => LOAN_PAY.test(t.desc)), benT = paid.filter(t => LOAN_BENEFIT.test(t.desc));
      const pay = payT.length ? -sum(payT.map(t => t.amount)) : lp.pay, ben = benT.length ? sum(benT.map(t => t.amount)) : lp.benefit;
      fixed.push({ kind: 'loan', name: 'הלוואה (נטו, אחרי הטבת הריבית)', amount: pay - ben, done: payT.length > 0, date: payT.length ? payT[0].date : lp.next });
    }
    const bankRec = bankRecurring(state);
    for (const r of bankRec) {
      const hit = bank.find(t => t.desc.trim() === r.desc && t.amount < 0);
      fixed.push({ kind: 'bank', key: merchantKey(r.desc), name: r.desc, amount: hit ? -hit.amount : r.amount, done: !!hit, date: hit ? hit.date : r.nextDate });
    }
    const cardIn = an.txs.filter(t => inP(t.date) && t.date <= now && !ex.has(t.id));
    for (const r of an.recurring) {
      const hit = cardIn.find(t => merchantKey(t.merchant) === r.key);
      fixed.push({ kind: 'card', key: r.key, name: r.merchant, category: r.category, amount: hit ? hit.amount : r.amount, done: !!hit, date: hit ? hit.date : r.nextDate });
    }
    for (const i of an.installments) {
      const hit = an.txs.find(t => t.installment && merchantKey(t.merchant) === merchantKey(i.merchant) && inP(t.date) && Math.round(t.amount) === Math.round(i.amount));
      if (!hit && !cy.isCur) continue;
      fixed.push({ kind: 'inst', name: `${i.merchant} (תשלום ${hit ? hit.installment.n : i.n + 1}/${i.of})`, amount: i.amount, done: !!hit && hit.date <= now, date: hit ? hit.date : null });
    }
    const fixedTotal = sum(fixed.map(f => f.amount));
    const fixedKeys = new Set(fixed.filter(f => f.key).map(f => f.key));
    // --- הוצאות משתנות: אשראי שלא קבוע ולא תשלום, והוצאות ישירות מהעו"ש
    const isVarCard = t => t.amount !== 0 && !t.installment && !fixedKeys.has(merchantKey(t.merchant)) && !ex.has(t.id);
    const bankRecDescs = new Set(bankRec.map(r => r.desc));
    const isVarBank = t => t.amount < 0 && flowClass(state, t) === 'expense' && !bankRecDescs.has(t.desc.trim()) && !ex.has(bankTxId(t));
    const varTx = (a, b, upto = now) => [
      ...an.txs.filter(t => inP(t.date, a, b) && t.date <= upto && isVarCard(t)).map(t => ({ id: t.id, date: t.date, name: t.merchant, amount: t.amount, cat: t.category, src: 'card', card: t.card })),
      ...bankAll.filter(t => inP(t.date, a, b) && t.date <= upto && isVarBank(t)).map(t => ({ id: bankTxId(t), date: t.date, name: t.desc.trim(), amount: -t.amount, cat: 'bankOut', src: 'bank' })),
    ].sort((x, y) => y.date.localeCompare(x.date));
    const vars = varTx(cy.start, cy.end);
    const spentVar = sum(vars.map(t => t.amount));
    // --- קטגוריות למעקב: יעד לכל קטגוריה (מה שהמשתמש קבע, או ממוצע 3 התקופות הקודמות)
    const prevAvg = {};
    for (let k = 1; k <= 3; k++) {
      const a = cycleShift(cy.start, -k), b = cycleShift(cy.start, -k + 1);
      for (const t of varTx(a, b, b)) prevAvg[t.cat] = (prevAvg[t.cat] || 0) + t.amount / 3;
    }
    const spentBy = {};
    for (const t of vars) spentBy[t.cat] = (spentBy[t.cat] || 0) + t.amount;
    const budgets = state.catBudgets || {};
    const tracked = [...new Set([...Object.keys(prevAvg), ...Object.keys(budgets)])]
      .map(k => ({ k, budget: budgets[k] != null ? budgets[k] : r50(prevAvg[k] || 0), avg: prevAvg[k] || 0, spent: spentBy[k] || 0, custom: budgets[k] != null }))
      // טיולים לא נכנסים: הם בגושים, ומקומם בקופה ולא ביעד חודשי
      .filter(x => x.custom || (x.budget >= 150 && x.k !== 'travel')).sort((a, b) => b.budget - a.budget);
    const trackedKeys = new Set(tracked.map(x => x.k));
    const otherVar = vars.filter(t => !trackedKeys.has(t.cat));
    // --- חיסכון וקופות
    const savingsGoal = +state.settings.savingsGoal || c.targetAmt || 0;
    const goals = (state.goals || []).filter(g => !g.done && g.amount > 0).map(g => {
      const left = Math.max(0, g.amount - (g.saved || 0)), mLeft = Math.max(1, monthsBetween(now, g.date || now));
      return { ...g, left, monthsLeft: mLeft, perMonth: left / mLeft, pct: g.amount ? Math.min(1, (g.saved || 0) / g.amount) : 0 };
    });
    const goalsMonthly = sum(goals.map(g => g.perMonth));
    // --- כמה אפשר להוציא, והשבועי: כל ההוצאות המשתנות (אשראי ועו"ש), כמו שהמשתמש חושב עליהן.
    // שבוע = ראשון עד שבת (כמו שהמשתמש ביקש), חתוך לגבולות התקופה: השבוע הראשון והאחרון יכולים להיות קצרים.
    // מה שנשאר מתחלק לפי ימים, לא לפי שבועות. יעדי הקטגוריות הם רק למעקב, לא נוגעים בשבועי.
    const available = incomeExpected - fixedTotal - savingsGoal - goalsMonthly;
    const left = available - spentVar;
    const trackedBudget = sum(tracked.map(x => x.budget));
    const sunday = d => { const x = d8(d); x.setDate(x.getDate() - x.getDay()); return iso(x); };
    const plus7 = d => { const x = d8(d); x.setDate(x.getDate() + 7); return iso(x); };
    const ref = cy.isCur ? now : (() => { const x = d8(cy.end); x.setDate(x.getDate() - 1); return iso(x); })();
    const wStart = sunday(ref) < cy.start ? cy.start : sunday(ref);
    const wEnd = plus7(sunday(ref)) < cy.end ? plus7(sunday(ref)) : cy.end;
    let weeks = 0, wk = 0;
    for (let d = sunday(cy.start); d < cy.end; d = plus7(d)) { weeks++; if (d <= ref) wk++; }
    const spentBeforeWeek = sum(vars.filter(t => t.date < wStart).map(t => t.amount));
    const weekAllowance = Math.max(0, (available - spentBeforeWeek) * daysBetween(wStart, wEnd) / daysBetween(wStart, cy.end));
    const weekTx = vars.filter(t => t.date >= wStart);
    const spentWeek = sum(weekTx.map(t => t.amount));
    const byCat = {};
    for (const t of weekTx) byCat[t.cat] = (byCat[t.cat] || 0) + t.amount;
    const week = { n: wk, of: weeks, start: wStart, end: wEnd, allowance: weekAllowance, spent: spentWeek, left: weekAllowance - spentWeek, daysLeft: Math.max(1, daysBetween(now, wEnd)),
      byCat: Object.entries(byCat).map(([k, v]) => ({ k, amount: v })).sort((x, y) => y.amount - x.amount), tx: weekTx };
    // --- צפי לסוף התקופה (בלי החיסכון): הכנסה פחות קבועות פחות המשתנות בקצב של עכשיו
    // מה נשאר מהמשכורת אחרי הקבועות ומה שכבר הוצאת. בלי צפי קדימה
    const result = incomeActual - fixedTotal - spentVar;
    // אחרי המטרה: כמה פנוי להוציא עד סוף התקופה. מי שלא עובר את השבועי בכל שבוע, מסיים עם המטרה בצד
    const goalTotal = savingsGoal + goalsMonthly, free = result - goalTotal;
    return { ...cy, incomeRows, incomeExpected, incomeActual, fixed, fixedTotal, fixedPaid: sum(fixed.filter(f => f.done).map(f => f.amount)),
      vars, spentVar, tracked, trackedBudget, otherVar, otherSpent: sum(otherVar.map(t => t.amount)), savingsGoal, goals, goalsMonthly,
      available, left, week, result, salary: sal, goalTotal, free, onTrack: free >= 0 };
  }
  // מזהה יציב לתנועת עו"ש (בשביל "לא לחשב בתזרים")
  function bankTxId(t) { return 'b|' + t.date + '|' + t.desc.trim() + '|' + t.amount; }
  // תוצאות של כמה תקופות אחורה (להיסטוריה)
  function cashflowHistory(state, n = 6) {
    const out = [];
    for (let k = -n; k <= -1; k++) { const f = cashflow(state, k); if (f.incomeActual > 0) out.push({ start: f.start, end: f.end, income: f.incomeActual, fixed: f.fixedTotal, vars: f.spentVar, result: f.result }); }
    return out;
  }

  // ---------- יומן המשיכות: רשומה מ־journal.json (collector/journal.mjs) לשורות לתצוגה ----------
  function journalLines(e, nameOf) {
    const out = [], d = x => fmt.dayShort(x);
    for (const c of e.checks || []) out.push({ kind: c.ok ? 'ok' : 'warn', text: c.text, acc: nameOf(c.acc) });
    for (const it of e.items || []) {
      const acc = nameOf(it.acc);
      if (it.type === 'balance' && it.first) out.push({ kind: 'balance', text: acc, sub: 'ערך ראשון שנמשך', value: it.to });
      // בחוב (הלוואה, אשראי) עלייה היא רעה
      else if (it.type === 'balance') out.push({ kind: 'balance', text: acc, sub: `${moneyTxt(it.from)} ← ${moneyTxt(it.to)}${it.note ? ' · ' + it.note : ''}`, amount: it.d, good: (it.d > 0) !== /^(loan|credit)_/.test(it.acc) });
      else if (it.type === 'new') out.push({ kind: 'new', text: it.name, sub: `חדשה · ${acc} · ${d(it.date)}`, amount: it.amount });
      else if (it.type === 'gone') out.push({ kind: 'warn', text: it.name, sub: `נעלמה מהרשימה (בוטלה?) · ${acc} · ${d(it.date)}`, amount: it.amount });
      else if (it.type === 'renamed') out.push({ kind: 'info', text: it.name, sub: `קודם נקראה "${it.prevName}". אותה תנועה, השם הסופי · ${d(it.date)}`, amount: it.amount });
      else if (it.type === 'changed') out.push({ kind: 'warn', text: it.name, sub: `הסכום השתנה מ־${moneyTxt(Math.abs(it.prevAmount))} · ${acc} · ${d(it.date)}`, amount: it.amount });
      else if (it.type === 'first') out.push({ kind: 'info', text: acc, sub: `${it.count} עסקאות נזכרו לראשונה` });
    }
    for (const l of out) if (l.good == null && l.amount != null) l.good = l.amount > 0;
    if ((e.unchanged || []).length) out.push({ kind: 'same', text: 'בלי שינוי', sub: e.unchanged.map(nameOf).join(', ') });
    return out;
  }

  // ---------- המאמן לומד אותך: שאלות, ומהתשובות כמה צריך וכמה אפשר לחסוך ----------
  // התשובות נשמרות ב־state.settings.profile.answers. שאלה עם when מופיעה רק אם התנאי מתקיים.
  const COACH_QUESTIONS = [
    { id: 'goals', q: 'בשביל מה אתה חוסך?', hint: 'אפשר לבחור כמה', type: 'multi', options: [['cushion', 'כרית ביטחון'], ['home', 'דירה'], ['trips', 'טיולים'], ['invest', 'השקעה לטווח ארוך'], ['car', 'רכב'], ['family', 'חתונה או משפחה']] },
    { id: 'cushionMonths', q: 'כמה חודשים של הוצאות אתה רוצה שיהיו תמיד בצד, לשעת חירום?', type: 'one', options: [[3, '3 חודשים'], [6, '6 חודשים'], [12, 'שנה']] },
    { id: 'homeAmount', q: 'כמה הון עצמי תצטרך לדירה?', type: 'money', when: a => (a.goals || []).includes('home') },
    { id: 'homeYears', q: 'בעוד כמה שנים בערך?', type: 'one', options: [[1, 'שנה'], [2, 'שנתיים'], [3, '3 שנים'], [5, '5 שנים'], [8, 'יותר']], when: a => (a.goals || []).includes('home') },
    { id: 'carAmount', q: 'כמה יעלה הרכב, ומתי?', type: 'money', hint: 'הסכום. את הזמן נשאל אחר כך', when: a => (a.goals || []).includes('car') },
    { id: 'carYears', q: 'בעוד כמה זמן הרכב?', type: 'one', options: [[1, 'שנה'], [2, 'שנתיים'], [3, '3 שנים']], when: a => (a.goals || []).includes('car') },
    { id: 'familyAmount', q: 'כמה כסף תצטרך לחתונה או למשפחה, ובעוד כמה שנים?', type: 'money', hint: 'הסכום', when: a => (a.goals || []).includes('family') },
    { id: 'familyYears', q: 'בעוד כמה שנים?', type: 'one', options: [[1, 'שנה'], [2, 'שנתיים'], [3, '3 שנים'], [5, '5 שנים']], when: a => (a.goals || []).includes('family') },
    { id: 'bigExpense', q: 'יש הוצאה גדולה בשנה הקרובה, חוץ מטיולים?', hint: 'למשל לימודים, ריהוט, טיפול. 0 אם אין', type: 'money' },
    { id: 'income', q: 'ההכנסה שלך:', type: 'one', options: [['fixed', 'משכורת קבועה'], ['varies', 'משכורת שמשתנה'], ['self', 'עצמאי']] },
    { id: 'age', q: 'בן כמה אתה?', type: 'one', options: [[25, 'עד 29'], [35, '30 עד 39'], [45, '40 עד 49'], [55, '50 ומעלה']] },
    { id: 'protect', q: 'על מה אתה לא רוצה לוותר?', hint: 'המאמן לא יציע לצמצם שם', type: 'multi', options: [['dining', 'מסעדות ובילויים'], ['travel', 'טיולים'], ['shopping', 'קניות'], ['fun', 'פנאי'], ['health', 'בריאות וכושר']] },
    { id: 'cutComfort', q: 'כמה קל לך לצמצם הוצאות?', type: 'one', options: [['easy', 'קל, אני גמיש'], ['some', 'קצת'], ['hard', 'קשה לי']] },
    { id: 'want', q: 'כמה אתה רוצה לחסוך בחודש?', hint: 'אם אין לך מספר, המאמן יציע', type: 'money', allowAuto: true },
  ];
  function coachQuestions(answers) { return COACH_QUESTIONS.filter(x => !x.when || x.when(answers || {})); }
  function coachProfile(state, c) {
    c = c || coach(state);
    const P = state.settings.profile || {}, a = P.answers || {};
    const qs = coachQuestions(a), open = qs.filter(x => !(x.id in a));
    const r100 = v => Math.round(v / 100) * 100, av = c.avg;
    if (!c.months.length) return { questions: qs, next: open[0] || null, answered: qs.length - open.length, total: qs.length };
    const goals = a.goals || [];
    // כמה צריך: כל מטרה לפי חודשים
    const need = [];
    const cushionNeed = c.essentialMonth * (+a.cushionMonths || 6);
    const cushionGap = Math.max(0, cushionNeed - c.liquid);
    if (cushionGap > 0) need.push({ k: 'cushion', label: `כרית ביטחון (${a.cushionMonths || 6} חודשים)`, perMonth: cushionGap / 12, note: `חסרים ${moneyTxt(r100(cushionGap))}, לסגור בשנה` });
    else if (goals.includes('cushion') || a.cushionMonths) need.push({ k: 'cushion', label: 'כרית ביטחון', perMonth: 0, note: `יש ${moneyTxt(r100(c.liquid))} בעו״ש ובקרן הכספית, מספיק ל־${a.cushionMonths || 6} חודשים` });
    // כסף פנוי שכבר יש (מעבר לכרית) והתיק ב־IBI יכולים לממן מטרות גדולות
    // (בלי קרן השתלמות: הכסף שם נעול עד שש שנים)
    const last = (state.snapshots || []).slice().sort((x, y) => x.date.localeCompare(y.date)).pop();
    const brokerage = last ? sum(state.accounts.filter(x => !x.archived && x.type === 'brokerage').map(x => last.values[x.id] || 0)) : 0;
    let spare = Math.max(0, c.liquid - cushionNeed) + brokerage;
    const lump = (k, label, amount, years) => {
      if (!amount) return;
      const months = Math.max(1, (+years || 3) * 12), use = Math.min(spare, amount); spare -= use;
      need.push({ k, label, perMonth: (amount - use) / months, note: use > 0 ? `${moneyTxt(r100(use))} כבר יש לך בתיק ההשקעות ובכסף פנוי${amount - use > 0 ? `, השאר ב־${months} חודשים` : ''}` : `${moneyTxt(r100(amount))} ב־${months} חודשים` });
    };
    if (goals.includes('home')) lump('home', 'דירה', +a.homeAmount, a.homeYears);
    if (goals.includes('car')) lump('car', 'רכב', +a.carAmount, a.carYears);
    if (goals.includes('family')) lump('family', 'חתונה או משפחה', +a.familyAmount, a.familyYears);
    if (+a.bigExpense) need.push({ k: 'big', label: 'ההוצאה הגדולה השנה', perMonth: +a.bigExpense / 12, note: `${moneyTxt(r100(+a.bigExpense))} ב־12 חודשים` });
    if (c.tripPlan) need.push({ k: 'trips', label: `קופת טיולים (${c.tripPlan.name || 'הטיול הבא'})`, perMonth: c.tripPlan.perMonth, note: `${c.tripPlan.monthsLeft} חודשים` });
    else if (goals.includes('trips')) need.push({ k: 'trips', label: 'קופת טיולים', perMonth: c.travelYear / 12, note: `כמו שהלך על טיולים בשנה האחרונה` });
    // לעתיד: 10% מההכנסה, 15% אם השקעה היא מטרה, ועוד קצת אם מתחילים מאוחר
    const futurePct = (goals.includes('invest') ? 0.15 : 0.10) + ((+a.age || 30) >= 45 ? 0.05 : 0);
    need.push({ k: 'future', label: 'לעתיד (השקעה ופנסיה)', perMonth: av.income * futurePct, note: `${Math.round(futurePct * 100)}% מההכנסה` });
    // הכנסה לא קבועה: עוד מרווח
    if (a.income === 'varies' || a.income === 'self') need.push({ k: 'buffer', label: 'מרווח להכנסה משתנה', perMonth: av.income * (a.income === 'self' ? 0.08 : 0.04), note: 'לחודשים חלשים' });
    const should = sum(need.map(x => x.perMonth));
    // כמה אפשר: הכנסה פחות קבוע והכרחי, פחות הגמיש אחרי צמצום (מה שמוגן לא מצמצמים)
    const cut = { easy: 0.35, some: 0.2, hard: 0.1 }[a.cutComfort] ?? 0.2;
    const prot = new Set(a.protect || []);
    const protCat = k => prot.has(k);
    let flexKeep = 0; const cuts = [];
    for (const [k, v] of Object.entries(c.catAvg)) {
      if (!(c.classOfCat(k) === 'flex' || k === 'bankOut')) continue;
      const keep = protCat(k) ? v : v * (1 - cut);
      flexKeep += keep;
      if (v - keep >= 100) cuts.push({ k, from: v, to: keep, save: v - keep });
    }
    cuts.sort((x, y) => y.save - x.save);
    const can = Math.max(0, av.income - av.fixed - av.essential - flexKeep);
    const want = +a.want || 0;
    const rec = r100(Math.min(can, Math.max(should, Math.min(av.savings, can))));
    // מה למדתי (משפטים קצרים)
    const label = k => (COACH_QUESTIONS.find(x => x.id === 'goals').options.find(o => o[0] === k) || [k, k])[1];
    const learned = [];
    if (goals.length) learned.push(`אתה חוסך בשביל: ${goals.map(label).join(', ')}.`);
    if (a.income) learned.push({ fixed: 'המשכורת שלך קבועה, אז אפשר לתכנן לפי הממוצע.', varies: 'המשכורת משתנה, אז המאמן מתכנן עם מרווח.', self: 'אתה עצמאי, אז המאמן משאיר מרווח גדול יותר.' }[a.income]);
    if (prot.size) learned.push(`לא נוגעים ב: ${[...prot].map(k => (CAT[k] || { label: k }).label).join(', ')}.`);
    if (a.cutComfort) learned.push({ easy: 'קל לך לצמצם, אז ההצעות נועזות יותר.', some: 'צמצום בקטנה: עד חמישית מכל הוצאה גמישה.', hard: 'קשה לך לצמצם, אז ההצעות עדינות.' }[a.cutComfort]);
    return { questions: qs, next: open[0] || null, answered: qs.length - open.length, total: qs.length, now: av.savings, should, can, want, rec, goal: want || rec, need, cuts: cuts.slice(0, 4), learned,
      verdict: want ? (want > can ? 'over' : want < should ? 'under' : 'ok') : null };
  }

  function monthsBetween(a, b) { return (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7)); }

  // ---------- ניתוח: חריגות, קבועים, חודשים ----------
  function analyze(state) {
    const m = fresh(state);
    return m.an || (m.an = analyzeNow(state));
  }
  function analyzeNow(state) {
    const txs = [...state.transactions].sort((a, b) => a.date.localeCompare(b.date));
    const th = state.settings.largeThreshold || 500;
    const byMerchant = {};
    for (const t of txs) (byMerchant[merchantKey(t.merchant)] = byMerchant[merchantKey(t.merchant)] || []).push(t);

    // קבועים: אותו בית עסק בלפחות 2 חודשים שונים בסכום דומה
    const recurring = [];
    const recurringKeys = new Set();
    for (const [k, list] of Object.entries(byMerchant)) {
      if ((state.notRecurring || []).includes(k)) continue;
      const charges = list.filter(t => t.amount > 0 && !t.installment);
      const months = [...new Set(charges.map(t => monthKey(t.date)))];
      const confirmed = (state.yesRecurring || []).includes(k);
      if (!charges.length || (months.length < 2 && !confirmed)) continue;
      // רק מנוי פעיל: חויב ב־40 הימים האחרונים (מנוי שבוטל נעלם מעצמו). מה שהמשתמש אישר: 70 יום
      if (daysBetween(charges[charges.length - 1].date, today()) > (confirmed ? 70 : 40)) continue;
      if (!confirmed) {
        // מנוי = בערך חיוב אחד בחודש, ולפחות פעמיים בדיוק אותו סכום (מחיר יכול להשתנות אחר כך)
        if (charges.length > months.length + 1) continue;
        const counts = {};
        for (const t of charges) counts[Math.round(t.amount * 100)] = (counts[Math.round(t.amount * 100)] || 0) + 1;
        if (Math.max(...Object.values(counts)) < 2) continue;
      }
      const last = charges[charges.length - 1];
      const prevMonthCharge = charges.filter(t => monthKey(t.date) < monthKey(last.date)).pop();
      recurringKeys.add(k);
      recurring.push({
        key: k, merchant: last.merchant, amount: last.amount, category: last.category, card: last.card,
        lastDate: last.date, nextDate: iso(new Date(d8(last.date).setMonth(d8(last.date).getMonth() + 1))),
        prevAmount: prevMonthCharge ? prevMonthCharge.amount : null, months: months.length,
      });
    }
    recurring.sort((a, b) => b.amount - a.amount);

    // תשלומים פעילים
    const instMap = {};
    for (const t of txs) {
      if (!t.installment) continue;
      const k = merchantKey(t.merchant) + '|' + t.installment.of + '|' + Math.round(t.amount);
      if (!instMap[k] || instMap[k].installment.n < t.installment.n) instMap[k] = t;
    }
    const installments = Object.values(instMap).map(t => ({
      merchant: t.merchant, amount: t.amount, n: t.installment.n, of: t.installment.of,
      left: (t.installment.of - t.installment.n) * t.amount, total: t.installment.of * t.amount, card: t.card, date: t.date,
    })).filter(i => i.n < i.of);

    // שער ההמרה הרגיל לכל מטבע (חציון), כדי לזהות חיוב בחו"ל עם שער או עמלה גבוהים מהרגיל
    const isForeign = t => t.currency && t.currency !== 'ILS' && t.originalAmount;
    const rates = {};
    for (const t of txs) if (isForeign(t) && t.amount > 0) (rates[t.currency] = rates[t.currency] || []).push(t.amount / t.originalAmount);
    const FEE_RE = /עמל|דמי כרטיס|דמי ניהול|דמי חבר|ריבית|קנס|פיגור/;

    // דגלים לכל תנועה
    const flags = {};
    const add = (t, kind, text) => (flags[t.id] = flags[t.id] || []).push({ kind, text });
    const byCat = {};
    for (const t of txs) if (t.amount > 0) (byCat[t.category] = byCat[t.category] || []).push(t);
    for (const t of txs) {
      if (t.amount <= 0) continue;
      const k = merchantKey(t.merchant);
      const charge = t.installment ? t.amount * t.installment.of : t.amount;
      if (charge >= th) add(t, 'large', t.installment ? `עסקה גדולה בתשלומים: ${moneyTxt(charge)} סה"כ` : `הוצאה גדולה, מעל ${moneyTxt(th)}`);
      // חריגה מהרגיל בקטגוריה
      const peers = (byCat[t.category] || []).filter(p => p.id !== t.id && daysBetween(p.date, t.date) <= 120 && daysBetween(p.date, t.date) >= -120).map(p => p.amount);
      if (peers.length >= 4 && t.amount >= 200 && t.amount >= 2.5 * median(peers) && charge < th) add(t, 'unusual', `פי ${Math.round(t.amount / median(peers) * 10) / 10} מהרגיל ב${CAT[t.category] ? CAT[t.category].label : 'קטגוריה'}`);
      // חו"ל: מה שולם במטבע המקורי, בכמה חויב, ובאיזה שער
      if (isForeign(t)) {
        const rate = t.amount / t.originalAmount, med = median(rates[t.currency] || [rate]);
        const high = (rates[t.currency] || []).length >= 3 && rate > med * 1.04;
        add(t, 'foreign', `חו״ל: ${nf2.format(t.originalAmount)} ${t.currency} חויבו ${moneyTxt(t.amount)} (שער ${rate.toFixed(3)}${high ? `, גבוה ב־${Math.round((rate / med - 1) * 100)}% מהרגיל` : ''})`);
        if (high) add(t, 'fee', `שער ההמרה גבוה ב־${Math.round((rate / med - 1) * 100)}% מהשער הרגיל ב־${t.currency} (${med.toFixed(3)}). אולי נגבתה עמלה.`);
      }
      // עמלות: דמי כרטיס, ריבית וכו'
      if (FEE_RE.test(t.merchant + ' ' + (t.memo || ''))) add(t, 'fee', `עמלה או ריבית: ${esc(t.merchant)}${t.memo ? ` (${esc(t.memo)})` : ''}`);
      // חיוב כפול (מתחת ל־₪20, כמו נסיעות קצרות, זה כמעט תמיד אמיתי)
      const dup = t.amount >= 20 && (byMerchant[k] || []).find(o => o.id !== t.id && o.amount === t.amount && (o.card || '') === (t.card || '') && Math.abs(daysBetween(o.date, t.date)) <= 3 && (o.date < t.date || (o.date === t.date && o.id < t.id)));
      if (dup) add(t, 'duplicate', `אולי חיוב כפול: אותו סכום ב${esc(t.merchant)} ${dup.date === t.date ? 'באותו יום' : 'לפני ' + Math.abs(daysBetween(dup.date, t.date)) + ' ימים'}`);
      // שינוי מחיר במנוי קבוע
      if (recurringKeys.has(k)) {
        const prev = (byMerchant[k] || []).filter(o => o.amount > 0 && monthKey(o.date) < monthKey(t.date)).pop();
        if (prev && Math.abs(t.amount - prev.amount) / prev.amount > 0.05) add(t, 'price', `המחיר ${t.amount > prev.amount ? 'עלה' : 'ירד'} מ־${moneyTxt(prev.amount)} ל־${moneyTxt(t.amount)}`);
      }
      // בית עסק חדש בסכום משמעותי
      if ((byMerchant[k] || [])[0] === t && txs.length && daysBetween(txs[0].date, t.date) > 30 && t.amount >= th / 2 && charge < th) add(t, 'new', 'בית עסק שלא הופיע קודם');
    }

    // חודשים
    // לפי חודש החיוב (מה שיורד ב־10 בכל חודש), כמו שהמשתמש מסתכל על האשראי
    const months = [...new Set(txs.map(chargeKey))].sort();
    const monthStats = {};
    for (const m of months) {
      const list = txs.filter(t => chargeKey(t) === m);
      const spend = sum(list.filter(t => t.amount > 0).map(t => t.amount));
      const refunds = -sum(list.filter(t => t.amount < 0).map(t => t.amount));
      const fixed = sum(list.filter(t => t.amount > 0 && recurringKeys.has(merchantKey(t.merchant))).map(t => t.amount));
      const byCategory = {};
      for (const t of list) if (t.amount > 0) byCategory[t.category] = (byCategory[t.category] || 0) + t.amount;
      monthStats[m] = { spend, refunds, net: spend - refunds, fixed, variable: spend - refunds - fixed, byCategory, count: list.length };
    }
    const toReview = txs.filter(t => !t.reviewed && flags[t.id]);
    return { txs, flags, recurring, recurringKeys, installments, months, monthStats, toReview };
  }

  /** הוצאה מצטברת לפי יום בחודש */
  function cumulative(txs, mk, uptoDay) {
    const days = uptoDay || daysInMonth(mk);
    const out = new Array(days).fill(0);
    for (const t of txs) {
      if (monthKey(t.date) !== mk) continue;
      const d = +t.date.slice(8, 10);
      if (d <= days) out[d - 1] += t.amount;
    }
    for (let i = 1; i < out.length; i++) out[i] += out[i - 1];
    return out;
  }

  // ---------- הטיול הגדול ----------
  // כל הוצאה באשראי מתאריך היציאה (settings.bigTrip.from) ועד החזרה (to, אם נקבע), חוץ מהקבועות שממשיכות בארץ
  // (ביטוח לאומי, ביטוחים, חשבונות, מנויים, עמלות, קבועים שסימנת) ומה שהוצאת מהטיול (bigTripOut). גם משיכת מזומן בחו"ל מהעו"ש.
  // המדינה לפי המטבע של העסקה. הקטגוריה לפי שם בית העסק (בחו"ל אין לנו כללים, אז מילים כמו hotel / grab / 7-eleven)
  const TRIP_FROM = null;   // export-friends.sh מחליף ל־null: אצל חברים אין טיול עד שבוחרים תאריך
  const COUNTRY = { THB: 'תאילנד', VND: 'וייטנאם', LAK: 'לאוס', KHR: 'קמבודיה', MYR: 'מלזיה', IDR: 'אינדונזיה', PHP: 'פיליפינים', SGD: 'סינגפור', JPY: 'יפן', KRW: 'קוריאה', CNY: 'סין', HKD: 'הונג קונג', TWD: 'טייוואן', INR: 'הודו', LKR: 'סרי לנקה', NPR: 'נפאל', MMK: 'מיאנמר', AUD: 'אוסטרליה', NZD: 'ניו זילנד', EUR: 'אירופה', GBP: 'בריטניה', USD: 'בדולרים', ILS: 'בשקלים' };
  // דגל לכל מדינה (לפי השם שמוצג). "כללי" = מה ששייך לכל הטיול: טיסה הלוך, ביטוח
  const FLAG = { 'תאילנד': '🇹🇭', 'וייטנאם': '🇻🇳', 'לאוס': '🇱🇦', 'קמבודיה': '🇰🇭', 'מלזיה': '🇲🇾', 'אינדונזיה': '🇮🇩', 'פיליפינים': '🇵🇭', 'סינגפור': '🇸🇬', 'יפן': '🇯🇵', 'קוריאה': '🇰🇷', 'סין': '🇨🇳', 'הונג קונג': '🇭🇰', 'טייוואן': '🇹🇼', 'הודו': '🇮🇳', 'סרי לנקה': '🇱🇰', 'נפאל': '🇳🇵', 'מיאנמר': '🇲🇲', 'אוסטרליה': '🇦🇺', 'ניו זילנד': '🇳🇿', 'אירופה': '🇪🇺', 'בריטניה': '🇬🇧', 'כללי': '✈️' };
  const TRIP_CATS = [
    // ראשון: משיכה מכספומט בתאילנד מופיעה בשם הבנק (Krungsri, Kasikorn, SCB...), ובלי זה הייתה נופלת ל"אחר"
    { key: 'cash', label: 'מזומן', re: /atm|cash|משיכ|כספומט|krungsri|kasikorn|kbank|\bscb\b|\bktb\b|krung ?thai|bangkok bank|\bbbl\b|\baeon\b|\bgsb\b|\bttb\b/i },
    { key: 'stay', label: 'לינה', re: /hotel|hostel|resort|booking|agoda|airbnb|guest ?house|villa|\binn\b|lodge|bungalow|מלון|אכסני/i },
    { key: 'move', label: 'טיסות ותחבורה', re: /grab|bolt|uber|taxi|air(ways|lines|asia)?\b|vietjet|nok ?air|thai smile|bangkok air|\bbus\b|train|ferry|12go|ptt|petrol|shell|scooter|motorbike|rent|טיס|מונית|אל על/i },
    { key: 'food', label: 'אוכל ושתייה', re: /7[ -]?(11|eleven)|\bmcd|family ?mart|restaurant|cafe|coffee|\bbar\b|food|kitchen|market|makro|tops|big ?c|lotus|starbucks|mcdonald|kfc|burger|pizza|wolt|foodpanda|lineman/i },
    { key: 'fun', label: 'פעילויות', re: /tour|div(e|ing)|muay|massag|\bspa\b|theme park|water park|national park|ticket|klook|getyourguide|temple|museum|island|snorkel|club/i },
    { key: 'sim', label: 'סים ואינטרנט', re: /esim|airalo|\bais\b|dtac|truemove|sim/i },
  ];
  // travel לא מופה: כל עסקה במט"ח מסווגת travel, ובלי מילה מתאימה היא צריכה ליפול ל"אחר", לא ל"תחבורה"
  const TRIP_FROM_CAT = { dining: 'food', food: 'food', transport: 'move', fun: 'fun', health: 'fun', shopping: 'shop' };
  const TRIP_FIXED = new Set(['gov', 'insurance', 'bills', 'subs', 'fees', 'transfers']);
  const tripCatOf = (t, rules) => {
    const userCat = rules && rules[merchantKey(t.merchant || '')];
    if (userCat && TRIP_FROM_CAT[userCat]) return TRIP_FROM_CAT[userCat];
    const hit = TRIP_CATS.find(c => c.re.test(t.merchant || t.desc || ''));
    return hit ? hit.key : TRIP_FROM_CAT[t.category] || 'other';
  };
  const TRIP_LABEL = Object.assign({ shop: 'קניות', ins: 'ביטוח', other: 'אחר' }, ...TRIP_CATS.map(c => ({ [c.key]: c.label })));
  function bigTrip(state, now = today()) {   // now: לבדיקות
    const cfg = state.settings.bigTrip || {}, from = cfg.from || TRIP_FROM, to = cfg.to || null;
    if (!from) return { unset: true, list: [], byCountry: [], byCat: [], total: 0, days: 0, perDay: 0 };
    // קבועים שהתוכנה מזהה (analyze) או שסימנת, ותשלומים: ממשיכים בארץ, לא חלק מהטיול
    const out = new Set(state.bigTripOut || []), yes = new Set([...(state.yesRecurring || []), ...analyze(state).recurringKeys]);
    const inRange = d => d >= from && (!to || d <= to);
    // הוצאות של הטיול שלא נספרות לבד (מלפני היציאה, העברה בביט, או שעוד לא חויבו):
    // manual = {id, date, name, amount, cat, country, share, back, txId, match, paid, cash, note, spread}. cash: שולם במזומן שנמשך בטיול
    // back: כמה החברים החזירו לך (כשקנית לכולם)
    // txId: עסקה מסוימת בכרטיס. match: עסקה שתגיע, ששמה מכיל את המילה והסכום זהה. כשהיא בכרטיס, היא מחליפה את הידנית (בלי לספור פעמיים).
    // share: החלק שלך כשמתחלקים עם חברים (¼ = 0.25)
    const manual = (cfg.manual || []).filter(m => m && m.id && +m.amount), hit = new Set();
    const list = [], push = (x, m) => {
      const sh = m && +m.share > 0 && +m.share <= 1 ? +m.share : 1, back = m && +m.back > 0 ? +m.back : 0;
      if (m) Object.assign(x, { full: x.amount, share: sh, back, amount: Math.round((x.amount * sh - back) * 100) / 100, date: m.date || x.date, name: m.name || x.name, cat: m.cat || x.cat, country: m.country, defNote: m.note, defSpread: m.spread });
      list.push(x);
    };
    for (const t of state.transactions) {
      // מפתח קבוע (תאריך, בית עסק, סכום, כרטיס): ה־id משתנה בכל בנייה מחדש (בטלפון), אז × לא היה נשמר שם
      const id = 'c|' + txKey(t);
      if (!t.amount || out.has(id)) continue;   // החזר (סכום שלילי) מקזז
      const m = manual.find(m => !hit.has(m.id) && (m.txId ? m.txId === id : m.match && (t.merchant || '').toLowerCase().includes(String(m.match).toLowerCase()) && Math.abs(t.amount - m.amount) < 1));
      if (m) hit.add(m.id);
      else if ((!inRange(t.date) || TRIP_FIXED.has(t.category) || yes.has(merchantKey(t.merchant)) || t.installment)) continue;
      push({ id, date: t.date, name: t.merchant, amount: t.amount, cur: t.currency || 'ILS', orig: t.originalAmount, cat: tripCatOf(t, state.rules), src: 'card', card: t.card, paid: t.date }, m);
    }
    for (const m of manual) if (!hit.has(m.id) && !out.has(m.id))
      push({ id: m.id, date: m.date || from, name: m.name, amount: +m.amount, cur: 'ILS', cat: m.cat || 'other', src: 'manual', pending: !m.paid }, m);   // paid: שולם בדרך שלא נמשכת (למשל כרטיס של חבר)
    // מזומן בחו"ל מהעו"ש (משיכה מכספומט בחו"ל, עמלת משיכה)
    for (const b of state.bankTx || []) {
      const id = bankTxId(b);
      // רק משיכת מזומן בחו"ל (לא "עמלת העברת ש"ח ל/מחו"ל" וכדומה)
      if (!inRange(b.date) || !(b.amount < 0) || out.has(id) || !/משיכ|כספומט|ATM/i.test(b.desc || '') || !/חו"ל|חו״ל|מט"ח/.test(b.desc || '')) continue;
      list.push({ id, date: b.date, name: b.desc, amount: -b.amount, cur: 'ILS', cat: 'cash', src: 'bank' });
    }
    // ביט והעברות מהעו"ש בזמן הטיול: אולי לחבר על הטיול, אולי משהו בארץ. נספר רק אם אמרת "שייך" (sure), אחרת שואלים
    const sure = cfg.sure || {}, bankAsk = [];
    for (const b of state.bankTx || []) {
      const id = bankTxId(b);
      if (!inRange(b.date) || !(b.amount < 0) || out.has(id) || !/ביט|\bbit\b|פייבוקס|paybox|העברה/i.test(b.desc || '') || FLOW_INTERNAL.test(b.desc || '')) continue;
      const x = { id, date: b.date, name: b.desc, amount: -b.amount, cur: 'ILS', cat: 'other', src: 'bank' };
      if (sure[id]) list.push(x); else bankAsk.push(x);
    }
    // שולם במזומן (manual.cash): המזומן כבר נספר במשיכה מהכספומט. מורידים מהמזומן את מה שכבר שולם ממנו,
    // עד כמה שנמשך עד עכשיו, כדי שלא ייספר פעמיים (לפני שמשכת, ההוצאה נספרת לבד)
    const fromCash = sum(manual.filter(m => m.cash && m.paid && (m.date || from) <= now).map(m => list.find(x => x.id === m.id)?.amount || 0));
    const atmSoFar = sum(list.filter(x => x.cat === 'cash' && x.amount > 0 && x.date <= now).map(x => x.amount));
    const offset = Math.min(fromCash, atmSoFar);
    if (offset > 0) list.push({ id: 'cash-offset', date: now, name: 'מזה שולם במזומן על הוצאות שרשומות כאן', amount: -Math.round(offset * 100) / 100, cur: 'ILS', cat: 'cash', src: 'calc' });
    list.sort((a, b) => b.date.localeCompare(a.date));
    const total = sum(list.map(x => x.amount));
    const started = now >= from, end = to && to < now ? to : now;
    const days = started ? Math.max(0, daysBetween(from, end) + 1) : 0;
    // כמו "כמה בזבזתי": פתק לכל הוצאה, ופריסה של הוצאה על כמה ימים (לינה, השכרת רכב), כדי שהיום שבו שילמת לא ייראה כמו פיצוץ
    const spread = cfg.spread || {}, notes = cfg.notes || {}, cmap = cfg.country || {}, kmap = cfg.cat || {};
    // המסלול: legs = [{country, from, to}] (to ריק = עד שנקבע)
    const legs = (cfg.legs || []).filter(l => l && l.country && l.from).sort((a, b) => a.from.localeCompare(b.from));
    const legOf = d => legs.find(l => d >= l.from && (!l.to || d <= l.to));
    const byDate = {}, plus = (d, n) => { const x = d8(d); x.setDate(x.getDate() + n); return iso(x); };   // בלי 864e5: שעון קיץ מזיז יום
    // מזומן (משיכה, מזומן שהבאת מהבית, Western Union) נגמר עד שמגיע מזומן חדש: נפרס מהיום שקיבלת עד יום לפני המזומן הבא (האחרון: עד היום)
    const isFee = x => /עמל|fee|commission/i.test(x.name || '');
    const cashIn = list.filter(x => x.cat === 'cash' && x.amount > 0 && !isFee(x)).sort((a, b) => a.date.localeCompare(b.date)), autoSpread = {};
    cashIn.forEach((x, i) => { const nx = cashIn[i + 1]; autoSpread[x.id] = nx ? daysBetween(x.date, nx.date) : x.date <= end ? daysBetween(x.date, end) + 1 : 1; });
    for (const x of list) {
      if (cmap[x.id]) x.country = cmap[x.id];   // מדינה שבחרת להוצאה (גובר על המטבע)
      else if (!x.country && (!COUNTRY[x.cur] || x.cur === 'ILS' || x.cur === 'USD')) { const l = legOf(x.date); if (l) x.country = l.country; }
      if (kmap[x.id]) x.cat = kmap[x.id];
      x.note = notes[x.id] || x.defNote || ''; x.spread = Math.max(1, Math.min(60, +spread[x.id] || +x.defSpread || autoSpread[x.id] || 1));
      for (let i = 0; i < x.spread; i++) { const d = plus(x.date, i); byDate[d] = (byDate[d] || 0) + x.amount / x.spread; }
    }
    const countryOf = x => x.country || COUNTRY[x.cur] || x.cur;
    const before = list.filter(x => !x.pending && (x.paid || x.date) < from),   // לפי יום התשלום: מקדמה לחודש שלפני היציאה, גם אם היא נפרסת על ימי הטיול
          pending = list.filter(x => x.pending);
    const byDay = [];
    if (started) for (let d = from; d <= end; d = plus(d, 1)) byDay.push({ date: d, amount: Math.round((byDate[d] || 0) * 100) / 100 });
    const spentToDate = sum(byDay.map(x => x.amount));
    // תקציב יומי: כמה נשאר להיום, וכמה אתה מעל או מתחת לתקציב עד היום (כולל היום)
    const daily = +cfg.daily || 0, todaySpent = Math.round((byDate[now] || 0) * 100) / 100;
    const budget = daily ? { daily, todaySpent, leftToday: Math.round(daily - todaySpent), balance: Math.round(daily * days - spentToDate) } : null;
    const group = key => {
      const m = {};
      for (const x of list) { const k = key(x), g = m[k] = m[k] || { key: k, total: 0, count: 0, dates: new Set() }; g.total += x.amount; g.count++; g.dates.add(x.date); }
      return Object.values(m).map(g => ({ key: g.key, total: Math.round(g.total * 100) / 100, count: g.count, days: g.dates.size, perDay: Math.round(g.total / g.dates.size) })).sort((a, b) => b.total - a.total);
    };
    // שורת הסבר להוצאה: החלק שלך מתוך הסכום המלא, ומה שעוד לא חויב
    const extra = x => (x.share < 1 ? ` · החלק שלי 1/${Math.round(1 / x.share)} מתוך ${moneyTxt(x.full)}` : '') + (x.back ? ` · שילמת ${moneyTxt(x.full)}, החברים החזירו ${moneyTxt(x.back)}` : '') + (x.pending ? ' · עוד לא חויב' : x.paid && x.paid < x.date ? ` · שולם ב־${fmt.dayShort(x.paid)}` : '');
    const prepaidTxt = l => [l.prepaid && `${moneyTxt(Math.round(l.prepaid))} שולם לפני היציאה`, l.pending && `${moneyTxt(Math.round(l.pending))} עוד יחויב`].filter(Boolean).join(' · ');
    // משיכות מזומן: כמה, כמה בסך הכל, וכל כמה ימים מושכים (מזומן לא נכנס לשום מקום אחר, אז אין ספירה כפולה)
    // עמלה (שורה נפרדת של הבנק או הכרטיס) נספרת בנפרד, לא כמשיכה
    const fees = sum(list.filter(x => x.cat === 'cash' && x.amount > 0 && isFee(x)).map(x => x.amount));
    const atm = list.filter(x => x.cat === 'cash' && x.amount > 0 && !isFee(x)).sort((a, b) => a.date.localeCompare(b.date))
      // באיזו מדינה (לפי המטבע, או לפי המסלול), ובכמה יצא כל באט/דונג (כולל עמלות שבתוך הסכום)
      .map(x => Object.assign({}, x, { country: countryOf(x), flag: FLAG[countryOf(x)] || '', rate: x.orig && x.cur !== 'ILS' ? x.amount / x.orig : null }));
    const gaps = atm.slice(1).map((x, i) => daysBetween(atm[i].date, x.date));
    const cashBy = {};
    for (const x of atm) { const g = cashBy[x.country] = cashBy[x.country] || { country: x.country, flag: x.flag, count: 0, total: 0, orig: 0, cur: x.cur }; g.count++; g.total += x.amount; g.orig += x.orig || 0; }
    const cash = atm.length ? { fees, byCountry: Object.values(cashBy), count: atm.length, total: sum(atm.map(x => x.amount)), every: gaps.length ? Math.round(sum(gaps) / gaps.length) : null,
      lastAgo: daysBetween(atm[atm.length - 1].date, now), list: atm.map((x, i) => Object.assign({}, x, { gap: i ? gaps[i - 1] : null })).reverse() } : null;
    // לא בטוח אם שייך: עסקה בשקלים מבית עסק שלא נראה כמו טיול, בזמן הטיול. נספרת, אבל שואלים (עד שעונים)
    const ask = list.filter(x => x.src === 'card' && x.cur === 'ILS' && x.cat === 'other' && inRange(x.date) && !sure[x.id] && !x.defNote && !cmap[x.id] && !kmap[x.id])
      .map(x => Object.assign({}, x, { counted: true })).concat(bankAsk.map(x => Object.assign({}, x, { counted: false })))
      .sort((a, b) => b.date.localeCompare(a.date));
    const legRows = legs.map(l => {
      const end = l.to || to || null, upto = end && end < now ? end : now;
      const planned = end ? daysBetween(l.from, end) + 1 : null, been = now >= l.from ? Math.max(0, daysBetween(l.from, upto) + 1) : 0;
      const spent = sum(list.filter(x => countryOf(x) === l.country).map(x => x.amount));
      return { country: l.country, flag: FLAG[l.country] || '', from: l.from, to: end, planned, been, spent, perDay: been ? Math.round(spent / been) : 0,
        now: now >= l.from && (!end || now <= end), next: now < l.from };
    });
    // הכסף של הטיול: חשבון שכולו לטיול (אצל המשתמש הקרן הכספית). הסכום = היתרה ביום היציאה (לפני שמתחילים למשוך ממנה),
    // ולפני היציאה היתרה האחרונה. pot = {total, spent, left, pct}
    let pot = null;
    if (cfg.fund) {
      const snaps = (state.snapshots || []).filter(x => x.values && x.values[cfg.fund] != null).sort((a, b) => a.date.localeCompare(b.date));
      const at = snaps.filter(x => x.date <= from).pop() || snaps[snaps.length - 1];
      if (at) { const t = Math.abs(at.values[cfg.fund]); pot = { acc: cfg.fund, total: t, at: at.date, spent: total, left: t - total, pct: t ? Math.min(100, total / t * 100) : 0 }; }
    }
    return { pot, ask, legs: legRows, cash, extra, prepaidTxt, from, to, started, prepaid: sum(before.map(x => x.amount)), pending: sum(pending.map(x => x.amount)), daysLeft: started ? 0 : daysBetween(now, from), days, total, perDay: days ? Math.round(spentToDate / days) : 0, list, byDay, budget,
      byCountry: group(countryOf).map(g => Object.assign(g, { label: g.key, flag: FLAG[g.key] || '' })),
      flagOf: x => FLAG[countryOf(x)] || '',
      byCat: group(x => x.cat).map(g => Object.assign(g, { label: TRIP_LABEL[g.key] || g.key })),
      countryOf, catLabel: k => TRIP_LABEL[k] || k, flags: FLAG, cats: TRIP_LABEL };
  }

  // הטבת הריבית בהלוואה במזרחי: משכורת מ־7,000 נטו, וגם 2,000 ₪ בחודש בשקלים בכרטיס של הבנק (או 8 פעולות).
  // settings.loanPerk = {card: מזהה הכרטיס, min: 2000}. לא ידוע אם הבנק בודק לפי חודש קלנדרי: סופרים לפי תאריך הקנייה בחודש
  function loanPerk(state, now = today()) {
    const cfg = state.settings.loanPerk;
    if (!cfg || !cfg.card) return null;
    const mk = now.slice(0, 7), min = +cfg.min || 2000;
    const spent = Math.max(0, Math.round(sum(state.transactions.filter(t => t.card === cfg.card && t.date.slice(0, 7) === mk && (!t.currency || t.currency === 'ILS')).map(t => t.amount)) * 100) / 100);   // החזר יכול להוריד מתחת ל־0
    const sd = salaryDesc(state), sal = sd ? (state.bankTx || []).filter(b => b.desc.trim() === sd && b.date.slice(0, 7) === mk && b.amount > 0).reduce((a, b) => a + b.amount, 0) : 0;
    const dim = daysInMonth(mk);
    return { month: mk, card: cfg.card, min, spent, left: Math.max(0, Math.round((min - spent) * 100) / 100), done: spent >= min,
      salary: sal, salaryOk: sal >= 7000, daysLeft: dim - +now.slice(8, 10) };
  }

  window.Hon = {
    KEY, TYPES, GROUPS, CATEGORIES, CAT, DEFAULT_SETTINGS, bigTrip, loanPerk,
    load, persist, migrate, makeCalc,
    nf, nf2, moneyTxt, pctTxt, compact, d8, iso, today, monthKey, daysBetween, daysInMonth, addMonths, fmt,
    esc, uid, sum, median, parseNum, at, ago, ahead,
    merchantKey, guessCategory, importTx, importBankTx, loanPlan, bankRecurring, coach, coachAdvice, flowClass, coachProfile, coachQuestions, journalLines, recurringCandidates, creditCycle, cashflow, snapshotsFromPulls, salaryDesc, salaryWindow, periodKey, periodLabel, chargeKey, cashflowHistory, bankTxId, cycleStartOf, CYCLE_DAY, categoryTrends, merchantStats, LOAN_PAY, LOAN_BENEFIT, analyze, cumulative,
  };
})();
