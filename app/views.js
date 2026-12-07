// כל המסכים. כל פונקציה מחזירה HTML, ורושמת גרפים ב־mount() שירוצו אחרי שה־HTML בדף.
(function () {
  'use strict';
  const H = window.Hon, C = window.HonCharts, App = window.App;
  const { esc, sum, fmt, moneyTxt, pctTxt, compact, nf, nf2, CAT, CATEGORIES, GROUPS, TYPES } = H;

  // ---------- רכיבים קטנים ----------
  const money = (n, sign) => `<span class="num">${moneyTxt(n, sign)}</span>`;
  const pct = (x, sign) => `<span class="num">${pctTxt(x, sign)}</span>`;
  const fmtInput = n => n == null || n === '' || isNaN(n) ? '' : nf2.format(n);
  function change(d, base, invert) {
    if (d == null) return '<span class="faint">—</span>';
    if (Math.round(d) === 0) return '<span class="faint">ללא שינוי</span>';
    const good = invert ? d < 0 : d > 0;
    return `<span class="${good ? 'pos' : 'neg'}">${d > 0 ? '▲' : '▼'} ${money(Math.abs(d))}${base ? ` <span class="num">${pctTxt(Math.abs(d) / Math.abs(base))}</span>` : ''}</span>`;
  }
  const keys = items => `<div class="keys">${items.map(i => `<span><i style="background:${i.color}"></i>${esc(i.label)}</span>`).join('')}</div>`;
  const mount = fn => App.mounts.push(fn);
  const cat = k => CAT[k] || CAT.other;
  const accName = id => { const a = App.state.accounts.find(x => x.id === id); return a ? (a.platform || a.name) : ''; };
  const tipAttr = html => esc(html);
  // הסבר קצר מאחורי "i" (מעבר עכבר או נגיעה), במקום פסקה שאף אחד לא קורא
  const info = t => `<span class="info" tabindex="0" role="note" aria-label="${esc(t)}" data-tip="${tipAttr(esc(t))}">i</span>`;
  const card = (title, body, opts = {}) => `<section class="card ${opts.cls || ''}"${opts.id ? ` id="${opts.id}"` : ''}>${title ? `<header class="card-h"><h2>${title}</h2>${opts.tools ? `<div class="tools">${opts.tools}</div>` : ''}</header>` : ''}${body}</section>`;
  const flagLabel = { large: 'גדולה', unusual: 'חריגה', duplicate: 'כפולה?', price: 'מחיר השתנה', new: 'חדש', foreign: 'חו״ל', fee: 'עמלה' };

  function ctx() {
    const st = App.state, cx = H.makeCalc(st);
    const snaps = [...st.snapshots].sort((a, b) => a.date.localeCompare(b.date));
    const cs = snaps.map(s => ({ s, c: cx.calc(s) }));
    const an = H.analyze(st);
    return { st, cx, snaps, cs, an, last: cs[cs.length - 1], prev: cs[cs.length - 2] };
  }

  /** החודש שמוצג במסכי ההוצאות: החודש הנוכחי, או האחרון שיש בו תנועות */
  function activeMonth(an) {
    if (App.ui.month && an.months.includes(App.ui.month)) return App.ui.month;
    // ברירת מחדל: החיוב הקרוב (מה שיורד ב־10 הבא)
    const cur = H.chargeKey({ date: H.cycleStartOf(H.today()) }), next = H.addMonths(cur, 1);
    return an.months.includes(next) ? next : an.months.includes(cur) ? cur : (an.months[an.months.length - 1] || cur);
  }


  // =========================================================
  // בית
  // =========================================================
  // יומן המשיכות: מה השתנה מאז המשיכה הקודמת
  const jName = id => { const a = App.state.accounts.find(x => x.id === id); return a ? a.name : id; };
  const atTxt = at => { const d = new Date(at); return `${fmt.dayShort(H.iso(d))}, ${d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jerusalem' })}`; };
  function journalList(e, max) {
    const lines = H.journalLines(e, jName), shown = max ? lines.slice(0, max) : lines;
    const mark = { ok: '<span class="j-i pos" aria-label="מוצלב">✓</span>', warn: '<span class="j-i warn" aria-label="לבדיקה">!</span>', new: '<span class="j-i acc">+</span>', info: '<span class="j-i">↻</span>', balance: '<span class="j-i">≈</span>', same: '<span class="j-i faint">=</span>' };
    return `<ul class="list journal">${shown.map(l => `<li class="j-${l.kind}">${mark[l.kind] || ''}<span class="grow">${l.kind === 'ok' || l.kind === 'warn' && !l.sub ? esc(l.text) : `<b>${esc(l.text)}</b>`}${l.sub ? `<span class="sub">${esc(l.sub)}</span>` : ''}</span>${l.amount != null ? `<span class="num ${l.good ? 'pos' : ''}">${l.amount > 0 ? '+' : l.amount < 0 ? '−' : ''}${moneyTxt(Math.abs(l.amount))}</span>` : ''}</li>`).join('')}</ul>
      ${max && lines.length > max ? `<p class="small muted">ועוד ${lines.length - max}.</p>` : ''}`;
  }
  App.journalList = journalList;
  function journalCard() {
    const J = App.journal || [];
    if (!J.length) return '';
    const e = J[J.length - 1];
    return card('מה השתנה', `<p class="small muted">${esc(e.summary)}${e.errors.length ? ` לא נמשך: ${e.errors.map(x => ({ mizrahi: 'מזרחי', isracard: 'ישראכרט', ibi: 'IBI', ibkr: 'אינטראקטיב', migdal: 'מגדל' }[x] || x)).join(', ')}.` : ''}</p>${journalList(e, 3)}`,
      { tools: J.length > 1 ? `<button class="link" data-act="journal-all">כל ${J.length} המשיכות</button>` : '' });
  }
  function journalDialog() {
    const J = (App.journal || []).slice().reverse();
    return `<h2>יומן המשיכות</h2><p class="muted small">כל משיכה נזכרת ומושווית לקודמת: יתרות, תנועות חדשות, תנועות שהשתנו, ובדיקה שהיתרה מוסברת בתנועות.</p>
      ${J.map((e, i) => `<details class="j-entry"${i === 0 ? ' open' : ''}><summary><b>${atTxt(e.at)}</b> <span class="muted small">${esc(e.summary)}</span></summary>${journalList(e)}</details>`).join('')}
      <div class="dlg-actions"><button class="btn" data-act="dlg-close">סגירה</button></div>`;
  }
  App.journalDialog = journalDialog;

  const dm = d => `${+d.slice(8, 10)}.${+d.slice(5, 7)}`;
  // ---------- התזרים (RiseUp): התקופה מה־10 עד ה־10 ----------
  // הגיבור: כמה נשאר להוציא השבוע, עם "הקו הירוק". מתחת: הכנסות, קבועות, למעקב, משתנות, חיסכון וקופות, היסטוריה.
  // ממי מגיעה המשכורת: הכניסות בין ה־5 ל־10 (של התקופה, או של הקודמת אם עוד אין)
  function salaryPicker(st, start) {
    let c = H.salaryWindow(st, start);
    if (!c.length) { const d = new Date(start + 'T12:00'); d.setMonth(d.getMonth() - 1); c = H.salaryWindow(st, H.iso(d)); }
    const opts = [...new Map(c.map(t => [t.desc.trim(), t])).values()];
    return opts.length ? `<div class="sal-pick"><span>ממי מגיעה המשכורת?</span>${opts.map(t => `<button class="btn small" data-act="salary-pick" data-v="${esc(t.desc.trim())}">${esc(t.desc.trim())} <span class="num">${moneyTxt(t.amount)}</span></button>`).join('')}</div>` : '';
  }
  const endOf = f => { const d = new Date(f.end + 'T12:00'); d.setDate(d.getDate() - 1); return H.iso(d); };
  // מה מאחורי כל מספר בשורת "משכורת − קבועות − משתנות" (נפתח בלחיצה)
  function flowDetail(kind) {
    const st = App.state, f = H.cashflow(st), r2 = v => Math.round(v * 100) / 100;
    const period = `${dm(f.start)} עד ${dm(endOf(f))}`;
    const li = (name, sub, amount, done) => `<li>${done == null ? '' : `<span class="fr-i ${done ? 'on' : ''}">${done ? '✓' : ''}</span>`}<span class="grow"><b>${esc(name)}</b>${sub ? `<span class="sub">${sub}</span>` : ''}</span><span class="num">${moneyTxt(r2(amount))}</span></li>`;
    if (kind === 'income') {
      const other = H.salaryWindow(st, f.start).concat((st.bankTx || []).filter(t => t.amount > 0 && t.date >= f.start && t.date < f.end && t.date <= H.today()))
        .filter(t => !f.salary || !(t.desc.trim() === f.salary.desc && t.date === f.salary.date));
      return `<h2>נכנס: ${moneyTxt(f.incomeActual)}</h2><p class="muted small">רק המשכורת נספרת: מה שנכנס בין ה־5 ל־10 בחודש.</p>
        <ul class="list">${f.salary ? li(f.salary.desc, fmt.dayShort(f.salary.date), f.salary.amount, true) : '<li class="muted">עוד לא זוהתה</li>'}</ul>
        ${other.length ? `<h3 class="small muted" style="margin-top:14px">נכנסו ולא נספרות</h3><ul class="list">${other.map(t => li(t.desc.trim(), fmt.dayShort(t.date), t.amount)).join('')}</ul>` : ''}
        <div class="dlg-actions"><button class="btn" data-act="dlg-close">סגירה</button></div>`;
    }
    if (kind === 'fixed') {
      return `<h2>קבועות: ${moneyTxt(r2(f.fixedTotal))}</h2><p class="muted small">כל מה שקבוע בתקופה ${period}, גם מה שעוד לא ירד (בלי ✓).</p>
        <ul class="list">${f.fixed.map(x => li(x.name, x.date ? (x.done ? fmt.dayShort(x.date) : 'צפוי ב־' + fmt.dayShort(x.date)) : 'צפוי', x.amount, x.done)).join('')}</ul>
        <div class="dlg-actions"><a class="btn" href="#recurring" data-act="dlg-close">לנהל קבועים</a><button class="btn" data-act="dlg-close">סגירה</button></div>`;
    }
    // משתנות: לפי קטגוריה, כל העסקאות, ולמה זה שונה מ"כמה הוצאתי באשראי החודש"
    const an = H.analyze(st), m0 = `${H.today().slice(0, 7)}-01`;
    const calMonth = an.txs.filter(t => t.date >= m0 && t.date <= H.today());
    const calSum = sum(calMonth.map(t => t.amount)), beforeStart = sum(calMonth.filter(t => t.date < f.start).map(t => t.amount));
    const fixedCard = sum(f.fixed.filter(x => x.kind === 'card' && x.done).map(x => x.amount));
    const byCat = {};
    for (const t of f.vars) byCat[t.cat] = (byCat[t.cat] || 0) + t.amount;
    const lab = k => k === 'bankOut' ? 'מהעו״ש' : cat(k).label, ico = k => k === 'bankOut' ? '🏦' : cat(k).icon;
    return `<h2>משתנות עד עכשיו: ${moneyTxt(r2(f.spentVar))}</h2>
      <p class="muted small">כל מה שהוצאת מ־${dm(f.start)} (באשראי ומהעו״ש), בלי הקבועות.${f.start.slice(0, 7) === H.today().slice(0, 7) && beforeStart > 0 ? ` באשראי מתחילת החודש: ${moneyTxt(r2(calSum))}. מזה ${moneyTxt(r2(beforeStart))} נקנו לפני ${dm(f.start)} ושייכים לתקופה הקודמת${fixedCard ? `, ו־${moneyTxt(r2(fixedCard))} קבועות` : ''}.` : ''}</p>
      <div class="cyc-legend" style="margin:10px 0">${Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<span class="cyc-chip">${ico(k)} ${esc(lab(k))} <b class="num">${moneyTxt(Math.round(v))}</b></span>`).join('')}</div>
      <ul class="list">${f.vars.map(t => li(t.name, `${fmt.dayShort(t.date)} · ${ico(t.cat)} ${esc(lab(t.cat))}`, t.amount)).join('')}</ul>
      <div class="dlg-actions"><button class="btn" data-act="dlg-close">סגירה</button></div>`;
  }
  App.flowDetail = flowDetail;

  function weekHero(f, opts = {}) {
    const w = f.week, used = w.allowance ? Math.min(1, w.spent / w.allowance) : 1, over = w.left < 0;
    const endShown = (() => { const d = new Date(w.end + 'T12:00'); d.setDate(d.getDate() - 1); return H.iso(d); })();
    return `<div class="wk ${over ? 'over' : ''}">
      <div class="wk-top"><span class="wk-label">${f.isCur ? 'נשאר להוציא השבוע' : 'התקופה נסגרה'}</span>${f.isCur ? `<span class="wk-week">${dm(w.start)} עד ${dm(endShown)} · שבוע ${w.n} מתוך ${w.of}</span>` : ''}</div>
      ${f.isCur && !f.salary ? `<div class="wk-wait">המשכורת של התקופה עוד לא זוהתה (נכנסת בין ה־5 ל־10). ${salaryPicker(App.state, f.start)}</div>` : ''}
      ${f.isCur && f.salary ? `<div class="wk-num num">${over ? '−' : ''}${moneyTxt(Math.abs(Math.round(w.left)))}</div>
      <div class="wk-line" role="meter" aria-valuemin="0" aria-valuemax="${Math.round(w.allowance)}" aria-valuenow="${Math.round(w.spent)}" aria-label="הוצאת השבוע ${moneyTxt(w.spent)} מתוך ${moneyTxt(w.allowance)}"><i style="width:${((1 - used) * 100).toFixed(1)}%"></i></div>
      <div class="wk-sub"><span>הוצאת השבוע <b class="num">${moneyTxt(Math.round(w.spent))}</b> מתוך <b class="num">${moneyTxt(Math.round(w.allowance))}</b></span><span>${over ? 'חרגת השבוע. השבועות הבאים יתקטנו בהתאם' : `בערך <b class="num">${moneyTxt(Math.round(w.left / w.daysLeft))}</b> ליום`}</span></div>
      ${w.byCat.length ? `<div class="wk-cats">${w.byCat.slice(0, 5).map(c => `<span>${c.k === 'bankOut' ? '🏦' : cat(c.k).icon} ${c.k === 'bankOut' ? 'מהעו״ש' : esc(cat(c.k).label)} <b class="num">${moneyTxt(Math.round(c.amount))}</b></span>`).join('')}${w.byCat.length > 5 ? `<span>ועוד ${w.byCat.length - 5}</span>` : ''}</div>` : ''}` : ''}
      ${f.salary ? `<div class="flow-eq">
        <button class="eq-b" data-act="flow-detail" data-v="income"><span>נכנס, משכורת</span><b class="num">${moneyTxt(Math.round(f.incomeActual))}</b></button><i>−</i>
        <button class="eq-b" data-act="flow-detail" data-v="fixed"><span>קבועות</span><b class="num">${moneyTxt(Math.round(f.fixedTotal))}</b></button><i>−</i>
        <button class="eq-b" data-act="flow-detail" data-v="vars"><span>משתנות עד עכשיו</span><b class="num">${moneyTxt(Math.round(f.spentVar))}</b></button><i>=</i>
        <div class="eq-r ${f.result >= 0 ? 'up' : 'down'}"><span>נשאר</span><b class="num">${f.result < 0 ? '−' : ''}${moneyTxt(Math.abs(Math.round(f.result)))}</b></div>
      </div>
      <div class="wk-goal ${f.free >= 0 ? 'up' : 'down'}">
        <div>מזה לחיסכון <b class="num">${moneyTxt(Math.round(f.goalTotal))}</b> ← פנוי להוציא עד ${dm(endOf(f))}: <b class="num">${moneyTxt(Math.round(Math.max(0, f.free)))}</b> <a class="link" href="#coach" aria-label="לשנות את המטרה">לשנות</a></div>
        <div class="small">${f.free < 0 ? `גם בלי עוד הוצאות יישארו ${moneyTxt(Math.round(f.result))}, פחות מהמטרה.` : w.left < 0 ? `עברת את השבועי, אז השבועות הבאים קטנים יותר. ככה עדיין תסיים עם ${moneyTxt(Math.round(f.goalTotal))} בצד.` : `✓ אם לא תעבור את השבועי בכל שבוע, תסיים את התקופה עם ${moneyTxt(Math.round(f.goalTotal))} בצד.`}</div>
      </div>` : ''}
    </div>`;
  }
  function flowRow(o) {
    return `<li class="fr ${o.done ? 'done' : 'todo'}"><span class="fr-i" aria-label="${o.done ? 'בוצע' : 'צפוי'}">${o.done ? '✓' : ''}</span><span class="grow"><b>${esc(o.name)}</b>${o.sub ? `<span class="sub">${o.sub}</span>` : ''}</span>${o.extra || ''}<span class="num fr-amt">${moneyTxt(Math.round(o.amount * 100) / 100)}</span></li>`;
  }
  function flow() {
    const st = App.state, off = App.ui.flowOff || 0, f = H.cashflow(st, off);
    const endShown = (() => { const d = new Date(f.end + 'T12:00'); d.setDate(d.getDate() - 1); return H.iso(d); })();
    const sec = (title, sum1, sum2, body, tools = '') => `<section class="card fsec"><div class="fsec-h"><h2>${title}</h2><span class="fsec-sum"><b class="num">${sum1}</b>${sum2 ? `<span class="muted small">${sum2}</span>` : ''}</span>${tools}</div>${body}</section>`;
    // הכנסות
    const inc = f.salary ? flowRow({ name: 'משכורת', amount: f.salary.amount, done: true, sub: `${esc(f.salary.desc)} · ${fmt.dayShort(f.salary.date)}` }) + `<li class="sal-change"><details><summary class="muted small">לא זו המשכורת?</summary>${salaryPicker(st, f.start)}</details></li>` : `<li>${salaryPicker(st, f.start) || '<span class="muted">אין כניסות בין ה־5 ל־10</span>'}</li>`;
    // קבועות
    const fix = f.fixed.slice().sort((a, b) => (a.done === b.done ? 0 : a.done ? -1 : 1) || String(a.date).localeCompare(String(b.date)))
      .map(x => flowRow({ name: x.name, amount: x.amount, done: x.done, sub: x.date ? (x.done ? fmt.dayShort(x.date) : `צפוי ב־${fmt.dayShort(x.date)}`) : 'צפוי' })).join('');
    // למעקב
    const lab = k => k === 'bankOut' ? 'העברות ומשיכות מהעו״ש' : cat(k).label, ico = k => k === 'bankOut' ? '🏦' : cat(k).icon;
    const trk = f.tracked.map(x => { const pct = x.budget ? x.spent / x.budget : 0, over = x.spent > x.budget;
      return `<li class="trk ${over ? 'over' : ''}"><span class="ico">${ico(x.k)}</span><div class="grow"><div class="trk-h"><b>${lab(x.k)}</b><span class="num"><b>${moneyTxt(Math.round(x.spent))}</b> <span class="muted">מתוך</span> <button class="trk-b num" data-act="trk-edit" data-k="${x.k}" data-v="${x.budget}" aria-label="לשנות את היעד של ${lab(x.k)}">${moneyTxt(x.budget)}</button></span></div>
        <div class="trk-bar"><i style="width:${Math.min(100, pct * 100).toFixed(1)}%"></i></div>
        <span class="sub">${over ? `חריגה של ${moneyTxt(Math.round(x.spent - x.budget))}` : `נשארו ${moneyTxt(Math.round(x.budget - x.spent))}`}</span></div></li>`; }).join('');
    // משתנות: כל העסקאות של התקופה, עם "לא לחשב"
    const ex = new Set(st.excluded || []);
    const exList = (st.excluded || []).length ? H.analyze(st).txs.filter(t => ex.has(t.id) && t.date >= f.start && t.date < f.end) : [];
    const sel = App.ui.flowCat || null;
    const vall = f.vars.filter(t => !sel || t.cat === sel), vlist = App.ui.flowAll ? vall : vall.slice(0, 6);
    const vars = vlist.map(t => `<li class="fv"><span class="ico">${ico(t.cat)}</span><span class="grow"><b>${esc(t.name)}</b><span class="sub">${fmt.dayShort(t.date)} · ${lab(t.cat)}</span></span><button class="btn quiet small" data-act="exclude" data-id="${esc(t.id)}" data-tip="הוצאה חריגה, חד פעמית: לא לחשב אותה בתזרים">לא לחשב</button><span class="num fr-amt">${moneyTxt(t.amount)}</span></li>`).join('');
    // קופות
    const goals = (st.goals || []).filter(g => !g.done);
    const goalRows = goals.map(g => { const G = f.goals.find(x => x.id === g.id) || { pct: 0, perMonth: 0, monthsLeft: 0 };
      return `<li class="goal"><div class="goal-f"><input class="inp" data-coll="goals" data-id="${g.id}" data-field="name" value="${esc(g.name)}" aria-label="שם הקופה">
        <label>יעד <span class="pct-in">₪ <input class="inp num-in" data-coll="goals" data-id="${g.id}" data-field="amount" data-num inputmode="decimal" dir="ltr" value="${g.amount || ''}"></span></label>
        <label>יש כבר <span class="pct-in">₪ <input class="inp num-in" data-coll="goals" data-id="${g.id}" data-field="saved" data-num inputmode="decimal" dir="ltr" value="${g.saved || ''}"></span></label>
        <label>עד <input class="inp" type="month" data-coll="goals" data-id="${g.id}" data-field="date" value="${(g.date || '').slice(0, 7)}"></label>
        <button class="x" data-act="del-item" data-coll="goals" data-id="${g.id}" aria-label="מחיקת הקופה ${esc(g.name)}">×</button></div>
        <div class="trk-bar goal-bar"><i style="width:${(G.pct * 100).toFixed(1)}%"></i></div>
        <span class="sub">${g.amount ? `${Math.round(G.pct * 100)}% · לשים בצד ${moneyTxt(Math.ceil(G.perMonth / 10) * 10)} בחודש, ${G.monthsLeft} חודשים` : 'מלא סכום ותאריך, והמאמן יחשב כמה לשים בצד כל חודש'}</span></li>`; }).join('');
    // היסטוריה
    const hist = H.cashflowHistory(st, 6);
    mount(() => hist.length && C.columns(document.getElementById('ch-fhist'), hist.map(h => ({ label: dm(h.start), totalText: (h.result >= 0 ? '+' : '−') + compact(Math.abs(h.result)),
      segs: [{ value: h.result, color: h.result >= 0 ? 'var(--accent)' : 'var(--neg)', tip: `<b>${dm(h.start)}–${dm(h.end)}</b><div class="tip-v">${h.result >= 0 ? '+' : '−'}${moneyTxt(Math.abs(Math.round(h.result)))}</div><div class="tip-s">נכנס ${moneyTxt(Math.round(h.income))} · קבועות ${moneyTxt(Math.round(h.fixed))} · משתנות ${moneyTxt(Math.round(h.vars))}</div>` }] })), { height: 160, fmtAxis: compact, maxBar: 34, aria: 'התוצאה של כל תקופה' }));
    return `
      <div class="page-h flow-h"><div><h1>התזרים ${info('התקופה הכלכלית: מה־10, יום החיוב של האשראי, עד ה־10 הבא')}</h1></div>
        <div class="cyc-nav"><button class="icon-btn" data-act="flow-nav" data-v="-1" aria-label="התקופה הקודמת" data-tip="התקופה הקודמת">›</button><b class="num">${dm(f.start)}–${dm(endShown)}</b><button class="icon-btn" data-act="flow-nav" data-v="1" aria-label="התקופה הבאה" data-tip="התקופה הבאה" ${off >= 0 ? 'disabled' : ''}>‹</button></div></div>
      <div class="flow-grid">
        <div class="flow-main">
          <section class="card hero-card">${weekHero(f)}
</section>
          ${sec(`למעקב ${info('לכל קטגוריה יעד: ממוצע 3 התקופות הקודמות, או מה שקבעת בלחיצה על הסכום')}`, moneyTxt(Math.round(sum(f.tracked.map(x => x.spent)))), `מתוך ${moneyTxt(f.trackedBudget)}`, `<ul class="trks">${trk}</ul>`)}
          ${sec('ההוצאות של התקופה', moneyTxt(Math.round(f.spentVar)), `${f.vars.length} תנועות`, `
            <div class="chips-row">${[['', 'הכל'], ...f.tracked.map(x => [x.k, lab(x.k)])].map(([k, l]) => `<button class="cyc-chip${(sel || '') === k ? ' on' : ''}" data-act="flow-cat" data-v="${k}" aria-pressed="${(sel || '') === k}">${esc(l)}</button>`).join('')}</div>
            <ul class="list fvs">${vars || '<li class="muted">אין הוצאות</li>'}</ul>${vall.length > vlist.length ? `<button class="link small" data-act="flow-all">עוד ${vall.length - vlist.length}</button>` : ''}
            ${exList.length ? `<details class="small"><summary class="muted">לא נחשבות בתזרים (${exList.length})</summary><ul class="list">${exList.map(t => `<li><span class="grow">${esc(t.merchant)} <span class="sub">${fmt.dayShort(t.date)}</span></span><span class="num">${moneyTxt(t.amount)}</span><button class="btn quiet small" data-act="exclude" data-id="${esc(t.id)}">להחזיר</button></li>`).join('')}</ul></details>` : ''}`)}
        </div>
        <div class="flow-side">
          ${sec(`משכורת ${info('רק המשכורת נספרת, מה שנכנס בין ה־5 ל־10. הפקדות וביט לא')}`, moneyTxt(Math.round(f.incomeActual)), '', `<ul class="frs">${inc || '<li class="muted">עוד לא נכנס כלום</li>'}</ul>`)}
          ${sec('קבועות', moneyTxt(Math.round(f.fixedPaid)), `שולם מתוך ${moneyTxt(Math.round(f.fixedTotal))}`, `<ul class="frs">${fix || '<li class="muted">אין קבועות</li>'}</ul>`, '<a class="link small" href="#recurring">לנהל</a>')}
          ${sec('חיסכון וקופות', moneyTxt(Math.round(f.savingsGoal + f.goalsMonthly)), 'בחודש', `
            <ul class="frs">${flowRow({ name: 'יעד חיסכון חודשי', amount: f.savingsGoal, done: f.isCur ? f.onTrack : f.result >= f.savingsGoal, sub: '<a class="link" href="#coach">לשנות במאמן</a>' })}</ul>
            <ul class="goals">${goalRows}</ul>
            <button class="btn small" data-act="add-item" data-coll="goals">+ קופה חדשה</button>`)}
          ${hist.length ? sec('תקופות קודמות', '', '', `<div id="ch-fhist" class="chart-host" style="min-height:160px"></div>`) : ''}
        </div>
      </div>`;
  }

  // ---------- "האם זה קבוע?": שאלה אחת בכל פעם ----------
  // אינטראקטיב ומגדל לא נכנסים לבד (כל כניסה עולה SMS או אישור בטלפון). פעם בחודש שואלים אם משהו השתנה שם
  function manualAskCard(st) {
    const ids = ['ibkr', 'migdal'].filter(k => st.accounts.some(a => !a.archived && App.srcOf(a.id) === k));
    const last = st.settings.manualAsk;
    if (!ids.length || (last && (Date.parse(H.today()) - Date.parse(last)) / 864e5 < 30)) return '';
    const name = { ibkr: 'אינטראקטיב', migdal: 'מגדל' };
    return card('הפקדת או משכת כסף?', `<p class="small muted">התוכנה לא נכנסת לבד ל${ids.map(k => name[k]).join(' ול')}: אינטראקטיב מחושב לפי הדולרים × השער של היום, ומגדל נשאר בערך האחרון. אם הכנסת או הוצאת שם כסף, צריך לעדכן.</p>
      <div class="qa-row"><button class="btn primary" data-act="manual-same">לא, הכל אותו דבר</button>${ids.map(k => `<button class="btn" data-act="pull-one" data-bank="${k}">לעדכן את ${name[k]}</button>`).join('')}</div>`);
  }
  function recAskCard(st) {
    const cs = H.recurringCandidates(st);
    if (!cs.length) return '';
    const c = cs[0];
    return card(`האם זה קבוע?${cs.length > 1 ? ` <span class="count">${cs.length}</span>` : ''}`, `
      <div class="ra-head"><span class="ico">${c.category ? cat(c.category).icon : '🏦'}</span><div class="grow"><h3 class="ra-name"><button class="link merchant-link" ${c.src === 'card' ? `data-act="merchant" data-k="${esc(c.key)}"` : ''}>${esc(c.name)}</button></h3>
        <span class="sub">${c.src === 'card' ? 'באשראי' : 'מהעו״ש'} · ${esc(c.why.text)}</span></div>
        <div class="ra-amt"><b class="num">${c.min === c.max ? moneyTxt(c.max) : `${moneyTxt(Math.round(c.min))}–${moneyTxt(Math.round(c.max))}`}</b><span class="sub">${c.min === c.max ? 'כל פעם' : `בממוצע ${moneyTxt(Math.round(c.avg))}`}</span></div></div>
      <ul class="ra-recent">${c.recent.slice(0, 3).map(t => `<li><span>${fmt.dayShort(t.date)}</span><b class="num">${moneyTxt(t.amount)}</b></li>`).join('')}</ul>
      <div class="qa-row"><button class="btn primary" data-act="rec-yes" data-k="${esc(c.key)}">כן, קבוע</button><button class="btn" data-act="rec-no" data-k="${esc(c.key)}">לא</button><button class="btn quiet" data-act="rec-later" data-k="${esc(c.key)}">אחר כך</button></div>`, { cls: 'rec-ask' });
  }

  // ---------- האשראי במחזור: מה־10 עד ה־10 הבא, שני הכרטיסים ביחד ----------
  // אינטראקטיבי: מעבר בין מחזורים, סינון לפי כרטיס, לחיצה על קטגוריה מסננת את העסקאות, אחרונות/גדולות
  const CYC_COLORS = ['var(--accent)', 'var(--support)', 'var(--c3)', 'var(--c4)', 'var(--c5)', 'var(--c6)'];
  function cycleCard(st) {
    const ui = App.ui, off = ui.cycOff || 0, cardId = ui.cycCard || null;
    const cy = H.creditCycle(st, off, cardId);
    if (!cy.count && !cy.hasOlder) return '';
    const endShown = (() => { const d = new Date(cy.end + 'T12:00'); d.setDate(d.getDate() - 1); return H.iso(d); })();
    const cards = st.accounts.filter(a => a.type === 'credit' && !a.archived);
    // השוואה לאותו יום במחזור הקודם
    let cmp = '';
    if (cy.prevSameDay != null && cy.isCur) {
      const d = cy.spent - cy.prevSameDay;
      cmp = `<span class="cyc-cmp ${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'} ${moneyTxt(Math.abs(Math.round(d)))} ${d > 0 ? 'יותר' : 'פחות'} מהמחזור הקודם באותו שלב</span>`;
    } else if (cy.prevTotal != null && !cy.isCur) {
      const d = cy.spent - cy.prevTotal;
      cmp = `<span class="cyc-cmp ${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'} ${moneyTxt(Math.abs(Math.round(d)))} מול המחזור שלפניו</span>`;
    }
    // פס הקטגוריות (לחיץ)
    const tot = cy.byCat.reduce((a, [, v]) => a + Math.max(0, v), 0) || 1;
    const top = cy.byCat.filter(([, v]) => v > 0).slice(0, 5);
    const restV = cy.byCat.filter(([, v]) => v > 0).slice(5).reduce((a, [, v]) => a + v, 0);
    const segs = top.map(([k, v], i) => ({ k, v, color: CYC_COLORS[i], label: cat(k).label, icon: cat(k).icon }));
    if (restV > 0) segs.push({ k: '_rest', v: restV, color: CYC_COLORS[5], label: 'שאר', icon: '' });
    const sel = ui.cycCat || null;
    const bar = `<div class="cyc-bar" role="group" aria-label="הוצאות לפי קטגוריה">${segs.map(g => `<button class="cyc-seg${sel && sel !== g.k ? ' dim' : ''}" style="flex:${(g.v / tot * 100).toFixed(2)};background:${g.color}" data-act="cyc-cat" data-v="${g.k}" aria-label="${esc(g.label)} ${moneyTxt(g.v)}" data-tip="${tipAttr(`<b>${esc(g.label)}</b><div class=tip-v>${moneyTxt(g.v)}</div><div class=tip-s>${Math.round(g.v / tot * 100)}% מהמחזור</div>`)}"></button>`).join('')}</div>
      <div class="cyc-legend">${segs.map(g => `<button class="cyc-chip${sel === g.k ? ' on' : ''}" data-act="cyc-cat" data-v="${g.k}" aria-pressed="${sel === g.k}"><i style="background:${g.color}"></i>${g.icon ? g.icon + ' ' : ''}${esc(g.label)} <b class="num">${moneyTxt(Math.round(g.v))}</b></button>`).join('')}</div>`;
    // העסקאות: לפי הקטגוריה שנבחרה, אחרונות או גדולות
    const topKeys = new Set(top.map(([k]) => k));
    let txs = cy.list.filter(t => !sel || (sel === '_rest' ? !topKeys.has(t.category) : t.category === sel));
    const sort = ui.cycSort || 'recent';
    if (sort === 'big') txs = txs.slice().sort((a, b) => b.amount - a.amount);
    const shown = txs.slice(0, 6);
    const txHtml = `<div class="cyc-tx-h"><h3 class="small muted">${sel ? `${esc(sel === '_rest' ? 'שאר' : cat(sel).label)} · ${txs.length} עסקאות` : `${cy.count} עסקאות`}</h3>
        <div class="seg-ctl small" role="tablist">${[['recent', 'אחרונות'], ['big', 'הגדולות']].map(([k, l]) => `<button role="tab" aria-selected="${sort === k}" data-act="cyc-sort" data-v="${k}">${l}</button>`).join('')}</div></div>
      <ul class="list cyc-tx">${shown.map(t => `<li><span class="ico">${cat(t.category).icon}</span><span class="grow"><button class="link merchant-link" data-act="merchant" data-k="${esc(H.merchantKey(t.merchant))}"><b>${esc(t.merchant)}</b></button><span class="sub">${fmt.dayShort(t.date)} · ${esc((cards.find(a => a.id === t.card) || {}).name || '')}${t.immediate ? ' · מיידית' : ''}${t.installment ? ` · תשלום ${t.installment.n}/${t.installment.of}` : ''}</span></span>${money(t.amount)}</li>`).join('') || '<li class="muted">אין עסקאות</li>'}</ul>
      ${txs.length > shown.length ? `<a class="link small" href="#spending">עוד ${txs.length - shown.length} בעמוד האשראי</a>` : ''}`;
    // גרף מצטבר: המחזור הזה מול הקודם, לפי יום במחזור
    mount(() => C.lines(document.getElementById('ch-cycle'), [
      ...(cy.prevCum ? [{ points: cy.prevCum, color: 'var(--support)', dashed: true }] : []),
      { points: cy.cum, color: 'var(--accent)', endDot: true, total: cy.days },
    ], { height: 160, fmtAxis: compact, ref: cy.avg ? { value: cy.avg, label: 'ממוצע ' + compact(cy.avg) } : null, aria: 'הוצאה מצטברת באשראי במחזור מול המחזור הקודם',
      xLabel: i => { const d = new Date(cy.start + 'T12:00'); d.setDate(d.getDate() + i); return dm(H.iso(d)); },
      tip: k => { const d = new Date(cy.start + 'T12:00'); d.setDate(d.getDate() + k); return `<b>יום ${k + 1} במחזור · ${fmt.dayShort(H.iso(d))}</b>${cy.cum[k] != null ? `<div class="tip-v">${moneyTxt(cy.cum[k])}</div>` : ''}${cy.prevCum && cy.prevCum[k] != null ? `<div class="tip-s">במחזור הקודם: ${moneyTxt(cy.prevCum[k])}</div>` : ''}`; } }));
    const up = st.upcoming && st.upcoming.date >= H.today() ? st.upcoming : null;
    const charge = up && cy.isCur ? (cardId ? (up.cards || {})[cardId] : sum(Object.values(up.cards || {}).filter(Boolean))) : null;
    const pctDays = cy.upto / cy.days * 100;
    return card('', `
      <div class="cyc-head">
        <div class="cyc-nav"><button class="icon-btn" data-act="cyc-nav" data-v="-1" aria-label="המחזור הקודם" data-tip="המחזור הקודם">›</button>
          <div><h2 class="cyc-title">${cy.isCur ? 'האשראי במחזור הזה' : 'מחזור קודם'}</h2><span class="muted small">${dm(cy.start)} עד ${dm(endShown)}</span></div>
          <button class="icon-btn" data-act="cyc-nav" data-v="1" aria-label="המחזור הבא" data-tip="המחזור הבא" ${off >= 0 ? 'disabled' : ''}>‹</button></div>
        <div class="seg-ctl" role="tablist" aria-label="כרטיס">${[[null, 'שניהם'], ...cards.map(a => [a.id, a.name.replace(/[^\d]/g, '') || a.name])].map(([k, l]) => `<button role="tab" aria-selected="${cardId === k}" data-act="cyc-card" data-v="${k || ''}">${esc(l)}</button>`).join('')}</div>
      </div>
      <div class="cyc-hero">
        <div><div class="muted small">${cy.isCur ? `הוצאת עד עכשיו, מאז ${fmt.dayShort(cy.start)}` : 'הוצאת במחזור הזה'}</div>
          <div class="hero num">${moneyTxt(cy.spent)}</div>${cmp}</div>
        ${!cardId && Object.keys(cy.byCard).length > 1 ? `<div class="cyc-cards">${cards.filter(a => cy.byCard[a.id]).map(a => `<button class="cyc-card" data-act="cyc-card" data-v="${a.id}"><span class="muted small">${esc(a.name)}</span><b class="num">${moneyTxt(cy.byCard[a.id])}</b></button>`).join('')}</div>` : ''}
      </div>
      ${cy.isCur ? `<div class="cyc-days" aria-label="יום ${cy.upto} מתוך ${cy.days} במחזור"><div class="cyc-days-bar"><i style="width:${pctDays.toFixed(1)}%"></i></div><div class="cyc-days-l small"><span>${dm(cy.start)}</span><span><b>יום ${cy.upto}</b> מתוך ${cy.days}</span><span>חיוב ${dm(cy.end)}</span></div></div>` : ''}
      <div class="mini-stats cyc-stats">
        ${cy.projected != null && cy.isCur ? `<div><span class="muted small">בקצב הזה עד הסוף</span><b class="num">${moneyTxt(Math.round(cy.projected))}</b></div>` : ''}
        ${charge ? `<div><span class="muted small">ייגבה מהעו״ש ב־${dm(up.date)}</span><b class="num neg">${moneyTxt(charge)}</b></div>` : ''}
        ${cy.immediate ? `<div><span class="muted small">מיידיות (כבר ירדו)</span><b class="num">${moneyTxt(cy.immediate)}</b></div>` : ''}
      </div>
      <div id="ch-cycle" class="chart-host" style="min-height:160px;margin-top:6px"></div>
      ${keys([{ label: 'המחזור הזה', color: 'var(--accent)' }, ...(cy.prevCum ? [{ label: 'המחזור הקודם', color: 'var(--support)' }] : [])])}
      ${segs.length ? `<h3 class="small muted" style="margin-top:16px">על מה${sel ? ' · <button class="link small" data-act="cyc-cat" data-v="">הכל</button>' : ''}</h3>${bar}` : ''}
      ${sel ? txHtml : ''}`, { cls: 'span-2 cyc' });
  }


  function home() {
    const X = ctx(), { st, an, last, prev, cs } = X;
    if (!last) return emptyHome();
    const L = last.c;
    const d = prev ? L.net - prev.c.net : null;
    const age = H.daysBetween(last.s.date, H.today());

    // טווח זמן לגרף השווי
    // מאיזה תאריך מציגים: שבועיים / חודש / 3 חודשים / הכל, או תאריך שבחרת (נשמר בהגדרות)
    const range = st.settings.netRange || '30';
    const cutoff = range === 'all' ? '0000' : /^\d{4}-/.test(range) ? range : H.iso(new Date(Date.now() - +range * 864e5));
    const pts = cs.filter(x => x.s.date >= cutoff);
    const shown = pts.length ? pts : cs.slice(-1);
    // טווח קצר (עד 4 חודשים): תאריכים בציר, לא שמות חודשים שחוזרים על עצמם
    const shortSpan = shown.length > 1 && H.daysBetween(shown[0].s.date, shown[shown.length - 1].s.date) <= 120;

    mount(() => C.areaChart(document.getElementById('ch-net'), shown.map(x => ({ x: x.s.date, y: x.c.net, short: shortSpan ? fmt.dayShort(x.s.date) : fmt.shortMonth(x.s.date) })), {
      color: 'var(--accent)', height: 210, fmtAxis: compact, aria: 'שווי נקי לאורך זמן', fit: true,
      tip: k => { const x = shown[k], p = shown[k - 1]; return `<b>${fmt.day(x.s.date)}</b><div class="tip-v">${moneyTxt(x.c.net)}</div>${p ? `<div class="tip-s">${moneyTxt(x.c.net - p.c.net, true)} מהעדכון הקודם</div>` : ''}`; },
    }));

    // קצב האשראי עבר לכרטיס המחזור (cycleCard): מה־10 עד ה־10 הבא, לא לפי חודש קלנדרי

    // מה יורד מהעו"ש בקרוב: חיוב ישראכרט (ב־10) ופירעון ההלוואה (ב־22, פחות הטבת הריבית).
    // השווי הנקי כבר מוריד את שניהם (החוב בכרטיסים ויתרת ההלוואה רשומים במאזן), אבל בעו"ש הם ירדו רק בתאריך שלהם
    const up = st.upcoming && st.upcoming.date >= H.today() ? st.upcoming : null;
    const loan = H.loanPlan(st);
    const outs = [];
    if (up) outs.push({ date: up.date, label: 'חיוב ישראכרט', amount: sum(Object.values(up.cards || {}).filter(Boolean)), sub: Object.entries(up.cards || {}).filter(([, v]) => v).map(([id, v]) => `${esc((st.accounts.find(a => a.id === id) || {}).name || id)} ${moneyTxt(v)}`).join(' · '), act: `data-act="charge" data-v="${up.date}"` });
    if (loan) outs.push({ date: loan.next, label: 'פירעון הלוואה', amount: loan.net, sub: `${moneyTxt(loan.pay)} פירעון${loan.benefit ? `, פחות ${moneyTxt(loan.benefit)} הטבת ריבית` : ''} (לפי החודש הקודם)${loan.late ? ' · עוד לא ירד החודש' : ''}`, act: 'href="#bank"' });
    // הוראות קבע מהעו"ש שעוד לא ירדו (ההלוואה כבר ברשימה)
    for (const r of H.bankRecurring(st)) if (r.nextDate >= H.today() && H.daysBetween(H.today(), r.nextDate) <= 35) outs.push({ date: r.nextDate, label: r.desc, amount: r.amount, sub: 'הוראת קבע' });
    outs.sort((a, b) => a.date.localeCompare(b.date));
    // עד החיוב הקרוב של האשראי (ה־10): מה שיורד אחריו כבר שייך לתקופה הבאה
    if (up) { const keep = outs.filter(o => o.date <= up.date); outs.length = 0; outs.push(...keep); }
    let upCard = '';
    if (outs.length) {
      const total = sum(outs.map(o => o.amount));
      const checking = st.accounts.filter(a => a.type === 'checking' && !a.archived).reduce((x, a) => x + (last.s.values[a.id] || 0), 0);
      const after = checking - total, until = outs[outs.length - 1].date, daysLeft = Math.max(1, H.daysBetween(H.today(), until));
      const wd = d => new Date(d + 'T12:00').toLocaleDateString('he-IL', { weekday: 'short' });
      let run = checking;
      const rows = outs.map(o => { run -= o.amount; return `<li class="tl-row">
          <span class="tl-date"><b>${dm(o.date)}</b><span>${wd(o.date)}</span></span>
          <span class="grow"><b>${esc(o.label)}</b><span class="sub">${o.sub} · ${H.ahead(H.daysBetween(H.today(), o.date))}</span></span>
          <span class="tl-amt"><b class="num">−${moneyTxt(o.amount)}</b><span class="sub num">נשאר ${moneyTxt(run)}</span></span></li>`; }).join('');
      const keep = checking > 0 ? Math.max(0, Math.min(1, after / checking)) : 0;
      upCard = card('העו״ש', `
        <div class="osh-now">
          <div><span class="muted small">עכשיו</span><b class="num">${moneyTxt(checking)}</b></div>
          <span class="osh-arrow" aria-hidden="true">←</span>
          <div class="osh-after ${after < 0 ? 'neg' : ''}"><span class="muted small">ב־${dm(until)}, אחרי שהכל יורד</span><b class="num">${moneyTxt(after)}</b></div>
        </div>
        <div class="osh-bar" role="img" aria-label="נשאר ${Math.round(keep * 100)}% מהיתרה"><i style="width:${(keep * 100).toFixed(1)}%"></i></div>
        <div class="osh-bar-l small"><span>נשאר ${Math.round(keep * 100)}%</span><span>יורד ${moneyTxt(total)}</span></div>
        <ul class="tl">${rows}</ul>
        <div class="free-line ${after < 0 ? 'neg' : ''}">${after > 0 ? `<b class="num">${moneyTxt(after / daysLeft)}</b> ליום פנויים עד ${dm(until)}` : 'לא יספיק. כדאי להעביר כסף לעו״ש'}</div>`,
        { tools: '<a class="link" href="#bank">תנועות</a>', cls: 'osh-card' });
    }

    return `
      <div class="hello"><h1>סקירה</h1><p class="muted">${age > 35 ? `היתרות עודכנו לאחרונה ${H.ago(age)}. <button class="link" data-act="pull">משיכת נתונים</button> או <a class="link" href="#update">עדכון ידני</a>.` : `היתרות מעודכנות ל־${fmt.day(last.s.date)}.`}</p></div>
      <div class="home-cols">
        <div class="home-main">
        ${upCard}
        ${cycleCard(st)}
        ${card('', `
          <div class="nw-head">
            <div><div class="muted small">שווי נקי</div><div class="hero num">${moneyTxt(L.net)}</div>
              <div class="small">${prev ? `${change(d, prev.c.net)} <span class="muted">מאז ${fmt.dayShort(prev.s.date)}</span>` : ''}</div></div>
            <div class="nw-range"><div class="seg-ctl" role="tablist">${[['14', 'שבועיים'], ['30', 'חודש'], ['90', '3 חודשים'], ['all', 'הכל']].map(([k, l]) => `<button role="tab" aria-selected="${range === k}" data-act="range" data-v="${k}">${l}</button>`).join('')}</div>
              <label class="small muted nw-from">מתאריך <input type="date" class="inp small" data-act-change="range-from" value="${/^\d{4}-/.test(range) ? range : cutoff === '0000' ? '' : cutoff}" max="${H.today()}" aria-label="להציג מתאריך"></label></div>
          </div>
          <div id="ch-net" class="chart-host" style="min-height:210px"></div>
          <div class="nw-foot">${GROUPS.map(g => `<div><span class="muted small"><i class="dot" style="background:${g.color}"></i>${g.label}</span><b class="num">${moneyTxt(Math.abs(L.groups[g.key]))}</b></div>`).join('')}</div>`, {})}
        </div>
        <div class="home-side">
        ${tripHomeCard(st)}
        </div>
      </div>`;
  }

  // 6.12.2026: בבית רק השבועי, העו"ש, מחזור האשראי, השווי הנקי, והטיול הגדול
  function tripHomeCard(st) {
    const T = H.bigTrip(st);
    if (T.unset) return '';
    if (T.pot) return tripPot(T, st, true);
    if (!T.started) return card('טיול גדול', `<div class="big num">עוד ${T.daysLeft} ימים</div><p class="small muted">יוצאים ב־${fmt.dayShort(T.from)}. מאותו יום כל הוצאה תיספר כאן, לפי מדינה ועל מה.</p><a class="link" href="#trip">לעמוד הטיול ←</a>`);
    const top = T.byCountry[0];
    if (T.budget) return card('טיול גדול', `${tripBudget(T)}<a class="link" href="#trip">לעמוד הטיול ←</a>`);
    return card('טיול גדול', `<div class="muted small">הוצאתי עד עכשיו</div><div class="hero num">${moneyTxt(Math.round(T.total))}</div>
      <p class="small muted">${T.days} ימים · ${moneyTxt(T.perDay)} ליום${top ? ` · הכי הרבה ב${esc(top.label)}` : ''}</p>
      ${tripRows(T.byCat.slice(0, 4), T.total, 'cat')}<a class="link" href="#trip">לעמוד הטיול ←</a>`);
  }

  function emptyHome() {
    return `<div class="hello"><h1>ברוך הבא להון</h1><p class="muted">לחיצה אחת: התוכנה מתחברת לבנקים, מביאה את כל היתרות והתנועות, ושומרת. מאז כל משיכה נשמרת כנקודה בהיסטוריה.</p></div>
      <div class="btn-row">${Object.values(App.credOk || {}).some(Boolean) ? '<button class="btn primary" data-act="pull">משיכת נתונים</button>' : '<a class="btn primary" href="#settings">חיבור הבנקים שלך</a>'}</div>`;
  }

  function txMini(t, an) {
    const f = an.flags[t.id] || [];
    return `<li class="txm">
      <span class="ico">${cat(t.category).icon}</span>
      <span class="grow"><b>${esc(t.merchant)}</b><span class="sub">${fmt.dayShort(t.date)}${t.card ? ', ' + esc(accName(t.card)) : ''}</span>
        <span class="flags">${f.map(x => `<span class="flag ${x.kind}" data-tip="${tipAttr(esc(x.text))}">${flagLabel[x.kind]}</span>`).join('')}</span></span>
      <span class="num amt">${moneyTxt(t.amount)}</span>
      <button class="ok-btn" data-act="review" data-id="${t.id}" aria-label="סימון כנבדק" title="סימון כנבדק">✓</button>
    </li>`;
  }


  // =========================================================
  // מאזן
  // =========================================================
  function accounts() {
    const X = ctx(), { st, cx, last, prev, cs } = X;
    if (!last) return emptyHome();
    const L = last.c;
    const order = a => GROUPS.findIndex(g => g.key === cx.groupOf(a));
    const assetAccs = st.accounts.filter(a => (L.acc[a.id] || 0) > 0).sort((a, b) => order(a) - order(b) || L.acc[b.id] - L.acc[a.id]);
    const debtAccs = st.accounts.filter(a => (L.acc[a.id] || 0) < 0).sort((a, b) => L.acc[a.id] - L.acc[b.id]);
    const colorOf = a => GROUPS[order(a)].color;
    const segTip = a => tipAttr(`<b>${esc(a.name + H.at(a.platform))}</b><div class="tip-v">${moneyTxt(Math.abs(L.acc[a.id]))}</div><div class="tip-s">${pctTxt(Math.abs(L.acc[a.id]) / L.assets)} מהנכסים</div>`);
    const grow = !App.grew; App.grew = true;
    const strip = assetAccs.map((a, i) => `<div class="seg" style="flex:${L.acc[a.id]}" data-tip="${segTip(a)}"><i style="background:${colorOf(a)};${grow ? `animation-delay:${i * 40}ms` : ''}"></i><div class="seg-l"><b class="num">${compact(L.acc[a.id])}</b><span>${esc(a.name)}${a.platform ? ', ' + esc(a.platform) : ''}</span></div></div>`).join('');
    const under = L.debt ? `<div class="under"><div class="net" style="flex:${Math.max(L.net, 1)}">אחרי החובות נשארים <b class="num">${moneyTxt(L.net)}</b></div>
      <div style="flex:${-L.debt}"><div class="debt${grow ? ' grow' : ''}">${debtAccs.map(a => `<div style="flex:${-L.acc[a.id]};background:var(--b20)" data-tip="${segTip(a)}"></div>`).join('')}</div><div class="debt-l">חובות <span class="num">${moneyTxt(-L.debt)}</span></div></div></div>` : '';

    const rows = filter => GROUPS.filter(filter).map(g => {
      const accs = st.accounts.filter(a => cx.groupOf(a) === g.key && (L.acc[a.id] != null || (prev && prev.c.acc[a.id] != null)));
      if (!accs.length) return '';
      const head = g.key === 'debt' ? '' : `<tr class="head"><td><span class="key" style="background:${g.color}"></span>${g.label}</td><td></td><td class="amt">${money(L.groups[g.key])}</td></tr>`;
      return head + accs.map(a => {
        const v = L.acc[a.id], pv = prev ? prev.c.acc[a.id] : null;
        const isNew = v != null && prev && pv == null;
        return `<tr><td>${esc(a.name)}<span class="sub">${esc(a.platform || TYPES[a.type].label)}${a.fee ? `, דמי ניהול ${a.fee}%` : ''}${a.currency === 'USD' ? ', בדולרים' : ''}</span></td>
          <td class="chg">${isNew ? '<span class="tag">חדש</span>' : v != null && pv != null ? change(cx.isDebt(a) ? pv - v : v - pv, pv) : ''}</td>
          <td class="amt">${money(v == null ? null : Math.abs(v))}</td></tr>`;
      }).join('');
    }).join('');

    mount(() => C.columns(document.getElementById('ch-mix'), cs.map(x => ({
      label: fmt.shortMonth(x.s.date), totalText: compact(x.c.net),
      segs: GROUPS.map(g => ({ value: x.c.groups[g.key], color: g.color, tip: `<b>${esc(g.label)}, ${fmt.month(x.s.date)}</b><div class="tip-v">${moneyTxt(Math.abs(x.c.groups[g.key]))}</div>` })).filter(s => s.value),
    })), { height: 230, fmtAxis: compact, maxBar: 40, aria: 'הרכב ההון בכל עדכון' }));

    return `
      <div class="page-h"><div><h1>מאזן</h1><p class="muted">מה יש לך ומה אתה חייב, לפי היתרות מ־${fmt.day(last.s.date)}.</p></div>
        <div class="tools"><button class="btn primary" data-act="pull">משיכת נתונים</button><a class="btn quiet" href="#update">עריכה ידנית</a></div></div>
      ${card('', `
        <div class="bal-head"><div><div class="muted small">שווי נקי</div><div class="hero num">${moneyTxt(L.net)}</div></div>
          <div class="bal-sub"><span>נכסים <b class="num">${moneyTxt(L.assets)}</b></span><span>חובות <b class="num">${moneyTxt(-L.debt)}</b></span></div></div>
        <div class="balance"><div class="strip${grow ? ' grow' : ''}">${strip}</div><div class="strip-labels"></div>${under}</div>`)}
      <div class="grid two">
        ${card('נכסים', `<table class="ledger"><tbody>${rows(g => g.key !== 'debt')}<tr class="total"><td>סך הנכסים</td><td></td><td class="amt">${money(L.assets)}</td></tr></tbody></table>`)}
        <div class="stack">
          ${L.debt ? card('חובות', `<table class="ledger"><tbody>${rows(g => g.key === 'debt')}<tr class="total"><td>סך החובות</td><td></td><td class="amt">${money(-L.debt)}</td></tr></tbody></table>`) : ''}
          ${card('ממה מורכב ההון', `${keys(GROUPS)}<div id="ch-mix" class="chart-host"></div>`)}
        </div>
      </div>`;
  }

  // =========================================================
  // עדכון יתרות
  // =========================================================
  function update() {
    const { st, cx } = ctx();
    const D = App.draft || (App.draft = App.newDraft());
    const active = st.accounts.filter(a => !a.archived);
    const p = App.prevOfDraft();
    const rows = GROUPS.map(g => {
      const accs = active.filter(a => cx.groupOf(a) === g.key);
      if (!accs.length) return '';
      return `<tr class="head"><td colspan="3"><span class="key" style="background:${g.color}"></span>${g.label}</td></tr>` + accs.map(a => {
        const v = D.values[a.id], fail = D.pulled['x_' + a.id];
        const stt = D.pulled[a.id] ? '<span class="state ok">נמשך מהבנק</span>' : fail ? `<span class="state bad" data-tip="${esc(esc(fail))}">לא נמשך</span>` : D.touched[a.id] ? '<span class="state">עודכן</span>' : (v != null && !D.id && p ? '<span class="state">כמו בפעם הקודמת</span>' : '');
        // חשבון שנמשך בדולרים: מוצג רק כאן, כהסבר להמרה. בכל שאר המקומות הכל בשקלים
        const usdNote = D.usdNotes && D.usdNotes[a.id] ? `<span class="sub num" dir="ltr">$${nf2.format(D.usdNotes[a.id].usd)} × ${D.usdNotes[a.id].rate} (שער יציג ${fmt.dayShort(D.usdNotes[a.id].date)})</span>` : '';
        return `<tr><td><label for="v-${a.id}">${esc(a.name)}</label><span class="sub">${esc(a.platform)}${cx.isDebt(a) ? (a.platform ? ', ' : '') + 'סכום החוב' : ''}</span>${usdNote}</td><td>${stt}</td>
          <td><span class="money-in"><span class="cur">${a.currency === 'USD' ? '$' : '₪'}</span><input id="v-${a.id}" class="inp boxed dv" data-acc="${a.id}" inputmode="decimal" dir="ltr" value="${fmtInput(v == null ? null : Math.abs(v))}" placeholder="—" autocomplete="off"></span></td></tr>`;
      }).join('');
    }).join('');
    const hist = [...st.snapshots].sort((a, b) => b.date.localeCompare(a.date)).map(s => `<tr${D.id === s.id ? ' class="editing"' : ''}><td>${fmt.day(s.date)}</td><td class="amt">${money(cx.calc(s).net)}</td>
      <td class="amt nowrap"><button class="btn small quiet" data-act="edit-snap" data-id="${s.id}">עריכה</button><button class="btn small quiet danger" data-act="del-snap" data-id="${s.id}">מחיקה</button></td></tr>`).join('');
    const hasUSD = active.some(a => a.currency === 'USD');
    return `
      <div class="page-h"><div><h1>${D.id ? `עריכת המאזן מ־${fmt.dayShort(D.date)}` : 'עדכון יתרות'}</h1><p class="muted">היתרות מהפעם הקודמת כבר כאן. משוך מהבנקים או תקן רק את מה שהשתנה. חובות נרשמים כמספר חיובי.</p></div>
        <div class="tools"><button class="btn" data-act="pull">משיכת נתונים מהבנקים</button></div></div>
      <div class="grid update">
        ${card('', `<div class="frow-top"><label class="field">תאריך<input type="date" class="inp boxed" data-draft="date" value="${D.date}"></label>${hasUSD ? `<label class="field">שער הדולר<input class="inp boxed" data-draft="usd" inputmode="decimal" dir="ltr" value="${D.usd}"></label>` : ''}</div>
          <table class="ledger form"><tbody>${rows}</tbody></table>`)}
        <aside class="card sticky">
          <div id="draft-sum">${App.draftSummaryHTML()}</div>
          <button class="btn primary wide" data-act="save-snap">שמירת המאזן</button>
          ${D.id ? '<button class="btn wide" data-act="cancel-edit">ביטול העריכה</button>' : ''}
          <p class="faint small">אפשר גם ⌘S</p>
        </aside>
      </div>
      ${card('עדכונים קודמים', `<table class="ledger"><tbody>${hist || '<tr><td class="muted">עוד לא נשמרו עדכונים.</td></tr>'}</tbody></table>`)}`;
  }

  // =========================================================
  // הוצאות אשראי
  // =========================================================
  // =========================================================
  // המאמן הפיננסי: כמה נכנס, כמה יוצא, כמה נשאר, ומה כדאי לעשות. כל החישוב ב־core.js (Hon.coach), משותף עם הטלפון
  // =========================================================
  // פינת השאלות של המאמן: שאלה אחת בכל פעם, ואחרי זה מה הוא למד וכמה לחסוך
  function coachQA(st, c) {
    const pr = H.coachProfile(st, c), a = (st.settings.profile || {}).answers || {};
    const r = v => moneyTxt(Math.round(v / 100) * 100);
    const progress = `<div class="qa-progress" aria-label="${pr.answered} מתוך ${pr.total}"><i style="width:${(pr.answered / pr.total * 100).toFixed(0)}%"></i></div>`;
    if (pr.next) {
      const q = pr.next, draft = App.qaDraft && App.qaDraft.id === q.id ? App.qaDraft.v : (a[q.id] || []);
      let body = '';
      if (q.type === 'one') body = `<div class="qa-opts">${q.options.map(([v, l]) => `<button class="btn" data-act="qa" data-q="${q.id}" data-v="${esc(String(v))}">${esc(l)}</button>`).join('')}</div>`;
      if (q.type === 'multi') body = `<div class="qa-opts">${q.options.map(([v, l]) => `<button class="btn chip-btn" aria-pressed="${draft.includes(v)}" data-act="qa-toggle" data-q="${q.id}" data-v="${esc(v)}">${esc(l)}</button>`).join('')}</div>
        <div class="qa-row"><button class="btn primary" data-act="qa-multi" data-q="${q.id}">המשך</button></div>`;
      if (q.type === 'money') body = `<div class="qa-row"><span class="pct-in">₪ <input class="inp boxed num-in" id="qa-money" inputmode="decimal" dir="ltr" placeholder="0" aria-label="${esc(q.q)}"></span>
        <button class="btn primary" data-act="qa-money" data-q="${q.id}">המשך</button>${q.allowAuto ? `<button class="btn" data-act="qa" data-q="${q.id}" data-v="0">שהמאמן יציע</button>` : ''}</div>`;
      return card('המאמן שואל', `${progress}<p class="muted small">${pr.answered + 1} מתוך ${pr.total}</p>
        <h3 class="qa-q">${esc(q.q)}</h3>${q.hint ? `<p class="muted small">${esc(q.hint)}</p>` : ''}${body}
        <div class="qa-foot">${pr.answered ? '<button class="link" data-act="qa-back">לשאלה הקודמת</button>' : '<span></span>'}<button class="link" data-act="qa" data-q="${q.id}" data-v="">דלג</button></div>`, { cls: 'span-2 qa-card' });
    }
    if (pr.should == null) return '';
    const verdict = pr.want ? (pr.verdict === 'over' ? `<p class="qa-verdict neg">${r(pr.want)} זה יותר ממה שאפשר בלי לשנות הרגלים (${r(pr.can)}). הנה איפה לצמצם, או להוריד את היעד.</p>`
      : pr.verdict === 'under' ? `<p class="qa-verdict warn">${r(pr.want)} זה פחות ממה שהמטרות שלך צריכות (${r(pr.should)}). אפשר, אבל המטרות יתארכו.</p>`
      : `<p class="qa-verdict pos">${r(pr.want)} זה בדיוק בטווח: מכסה את המטרות ובתוך מה שאפשר.</p>`)
      : `<p class="qa-verdict">ההמלצה שלי: <b class="num">${r(pr.rec)}</b> בחודש. ${pr.rec >= pr.should ? 'זה מכסה את כל המטרות שלך.' : 'זה המקסימום שאפשר כרגע, והוא לא מכסה את כל המטרות. כדאי לדחות מטרה או לצמצם.'}</p>`;
    const goalSet = Math.round(+st.settings.savingsGoal || 0);
    return card('מה המאמן למד עליך', `
      <div class="mini-stats"><div><span class="muted small">חוסך היום</span><b class="num">${r(pr.now)}</b></div><div><span class="muted small">צריך לחסוך</span><b class="num">${r(pr.should)}</b></div><div><span class="muted small">יכול לחסוך</span><b class="num">${r(pr.can)}</b></div><div><span class="muted small">היעד</span><b class="num pos">${goalSet ? moneyTxt(goalSet) : '—'}</b></div></div>
      ${verdict}
      <div class="qa-cols">
        <div><h3 class="small muted">למה צריך ${r(pr.should)}</h3><ul class="list">${pr.need.map(x => `<li><span class="grow">${esc(x.label)}<span class="sub">${esc(x.note)}</span></span>${money(Math.round(x.perMonth))}</li>`).join('')}</ul></div>
        <div><h3 class="small muted">איך מגיעים ל־${r(pr.can)}</h3><ul class="list">${pr.cuts.length ? pr.cuts.map(x => `<li><span class="grow">${esc(x.k === 'bankOut' ? 'העברות מהעו״ש' : cat(x.k).label)}<span class="sub">מ־${r(x.from)} ל־${r(x.to)}</span></span><span class="num pos">+${r(x.save)}</span></li>`).join('') : '<li class="muted">בלי לצמצם כלום</li>'}</ul>
          <ul class="learned">${pr.learned.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>
      </div>
      <div class="qa-row">${goalSet !== Math.round(pr.goal) ? `<button class="btn primary" data-act="qa-goal" data-v="${Math.round(pr.goal)}">לקבוע ${moneyTxt(Math.round(pr.goal))} כיעד</button>` : ''}<button class="btn" data-act="qa-restart">לענות מחדש</button></div>
      <details class="small"><summary class="muted">התשובות שלי</summary><ul class="list">${pr.questions.filter(q => q.id in a).map(q => `<li><span class="grow">${esc(q.q)}<span class="sub">${esc(qaAnswerText(q, a[q.id]))}</span></span><button class="link" data-act="qa-redo" data-q="${q.id}">לשנות</button></li>`).join('')}</ul></details>`, { cls: 'span-2 qa-card' });
  }
  function qaAnswerText(q, v) {
    if (v === null || v === '') return 'דילגתי';
    if (q.type === 'money') return +v ? moneyTxt(+v) : (q.allowAuto ? 'שהמאמן יציע' : 'אין');
    const lab = x => (q.options.find(o => String(o[0]) === String(x)) || [x, x])[1];
    return Array.isArray(v) ? (v.length ? v.map(lab).join(', ') : 'כלום') : lab(v);
  }
  App.qaAnswerText = qaAnswerText;

  function coach() {
    const st = App.state;
    const c = H.coach(st), a = c.avg, adv = H.coachAdvice(st, c);
    if (!c.months.length) return `<div class="page-h"><div><h1>המאמן</h1></div></div>${card('', `<div class="empty-state"><h2>עוד אין מספיק נתונים</h2><p class="muted">צריך לפחות חודש מלא אחד עם תנועות עו״ש ואשראי.</p><button class="btn primary" data-act="pull">משיכת נתונים</button></div>`)}`;
    const span = `${fmt.monthOnly(c.months[0].m)}–${fmt.monthOnly(c.months[c.months.length - 1].m)}`;
    mount(() => C.columns(document.getElementById('ch-coach'), c.months.map(x => ({
      label: fmt.monthOnly(x.m), totalText: (x.savings >= 0 ? '+' : '−') + compact(Math.abs(x.savings)),
      segs: [
        { value: x.income, color: 'var(--b200)', tip: `<b>${fmt.monthOnly(x.m)}</b><div class="tip-v">נכנס ${moneyTxt(x.income)}</div><div class="tip-s">משכורת ${moneyTxt(x.salary)}</div>` },
        { value: -x.expenses, color: 'var(--support)', tip: `<b>${fmt.monthOnly(x.m)}</b><div class="tip-v">יצא ${moneyTxt(x.expenses)}</div><div class="tip-s">קבוע ${moneyTxt(x.fixed)} · הכרחי ${moneyTxt(x.essential)} · גמיש ${moneyTxt(x.flex)}</div>` },
      ],
    })), { height: 200, fmtAxis: compact, maxBar: 36, aria: 'הכנסה מול הוצאות בכל חודש' }));

    // לאן הולך הכסף: שלוש קבוצות
    const label = k => k === 'bankOut' ? 'העברות מהעו״ש' : k === 'loan' ? 'הלוואה (נטו)' : (CAT[k] ? CAT[k].label : k);
    const icon = k => k === 'bankOut' ? '↔️' : k === 'loan' ? '🏦' : cat(k).icon;
    const groups = [
      { k: 'fixed', name: 'קבוע', sub: 'אי אפשר לוותר', v: a.fixed },
      { k: 'essential', name: 'הכרחי', sub: 'צריך, אבל אפשר לחסוך', v: a.essential },
      { k: 'flex', name: 'גמיש', sub: 'אפשר לצמצם', v: a.flex },
    ];
    const inGroup = g => Object.entries(c.catAvg).filter(([k, v]) => v > 1 && (k === 'loan' ? g === 'fixed' : k === 'bankOut' ? g === 'flex' : c.classOfCat(k) === g)).sort((x, y) => y[1] - x[1]);
    const where = groups.map(g => `<div class="cg cg-${g.k}"><div class="cg-h"><b>${g.name}</b><span class="muted small">${g.sub}</span><b class="num">${moneyTxt(g.v)}</b></div>
      <div class="bar-track thin"><div style="width:${(g.v / (a.expenses || 1) * 100).toFixed(1)}%"></div></div>
      <ul class="list">${inGroup(g.k).map(([k, v]) => `<li><span class="ico">${icon(k)}</span><span class="grow">${label(k)}</span>${money(v)}</li>`).join('')}</ul></div>`).join('');

    // תכנון טיול
    const trip = st.settings.trip || {};
    const tp = c.tripPlan;

    // מה נחשב הכנסה: כל תיאור של כסף שנכנס בחודשים האלה
    const inflow = {};
    for (const t of (st.bankTx || [])) if (t.amount > 0 && t.date >= c.months[0].m && t.date <= H.today()) { const k = t.desc.trim(); (inflow[k] = inflow[k] || { s: 0, cls: c.flowClass(t) }).s += t.amount; }
    const flowRows = Object.entries(inflow).sort((x, y) => y[1].s - x[1].s).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="amt">${money(v.s)}</td>
      <td><select class="inp small" data-flow="${esc(k)}" aria-label="סוג">${[['salary', 'משכורת'], ['income', 'הכנסה אחרת'], ['internal', 'העברה פנימית']].map(([o, l]) => `<option value="${o}"${v.cls === o ? ' selected' : ''}>${l}</option>`).join('')}</select></td></tr>`).join('');

    return `
      <div class="page-h"><div><h1>המאמן</h1><p class="muted">ממוצע ${c.months.length} חודשים, ${span}</p></div></div>
      <div class="coach-layout">
        ${coachQA(st, c)}
        <div class="coach-cols">
          <div class="coach-col">
        ${card('', `
          <div class="mini-stats" style="margin-top:14px"><div><span class="muted small">נכנס</span><b class="num">${moneyTxt(a.income)}</b></div><div><span class="muted small">יוצא</span><b class="num">${moneyTxt(a.expenses)}</b></div><div><span class="muted small">חוסך בחודש</span><b class="num ${a.savings >= 0 ? 'pos' : 'neg'}">${moneyTxt(a.savings)}</b></div><div><span class="muted small">מההכנסה</span><b class="num">${a.rate != null ? pctTxt(a.rate) : '—'}</b></div><div><span class="muted small">יעד</span><b class="num">${Math.round(c.target * 100)}%</b></div></div>
          <div id="ch-coach" class="chart-host" style="min-height:200px;margin-top:12px"></div>
          ${keys([{ label: 'נכנס', color: 'var(--b200)' }, { label: 'יצא', color: 'var(--support)' }])}`, { cls: 'span-2 coach-main' })}
        ${card('לאן הולך הכסף', `<div class="cgs">${where}</div>`, { cls: 'span-2' })}
        ${card('תכנון טיול', `
          <div class="trip-form">
            <label class="field">לאן<input class="inp boxed" data-trip="name" value="${esc(trip.name || '')}" placeholder="למשל: יפן"></label>
            <label class="field">תקציב<span class="pct-in">₪ <input class="inp boxed num-in" data-trip="amount" inputmode="decimal" dir="ltr" value="${trip.amount || ''}" placeholder="15000"></span></label>
            <label class="field">מתי<input class="inp boxed" type="month" data-trip="date" value="${(trip.date || '').slice(0, 7)}"></label>
          </div>
          ${tp ? `<p class="coach-trip ${tp.fits ? 'pos' : 'neg'}">כדי ש${esc(tp.name || 'הטיול')} יהיה מוכן בעוד ${tp.monthsLeft} חודשים, צריך לשים בצד <b class="num">${moneyTxt(Math.ceil(tp.perMonth / 10) * 10)}</b> בחודש. ${tp.fits ? `זה בתוך מה שאתה חוסך היום (${moneyTxt(Math.round(a.savings / 100) * 100)}).` : `זה יותר ממה שאתה חוסך היום (${moneyTxt(Math.round(a.savings / 100) * 100)}). צריך לצמצם ${moneyTxt(Math.ceil((tp.perMonth - Math.max(0, a.savings)) / 10) * 10)} בחודש, או לדחות.`}</p>`
            : `<p class="muted small">בשנה האחרונה: ${moneyTxt(c.travelYear)} על טיולים.</p>`}`)}
        ${card(`מה נחשב הכנסה ${info('העברות בין החשבונות שלך, הקרן הכספית וקבלת ההלוואה לא נספרות. משנים כאן אם משהו לא נכון')}`, `
          <table class="ledger form"><tbody>${flowRows}</tbody></table>
          <label class="field" style="margin-top:14px">יעד חיסכון בחודש<span class="pct-in">₪ <input class="inp boxed num-in" data-setting="savingsGoal" data-num inputmode="decimal" dir="ltr" value="${st.settings.savingsGoal ? Math.round(st.settings.savingsGoal) : ''}" placeholder="${Math.round(a.income * (st.settings.savingsTarget || 20) / 100)}"></span></label>`, { cls: 'span-2' })}
          </div>
          <div class="coach-col side">
        ${card('מה אני ממליץ', `<ul class="advice">${adv.map(x => `<li class="${x.kind}"><details><summary><b>${esc(x.title)}</b></summary><p>${esc(x.text)}</p></details></li>`).join('')}</ul>`, { cls: 'advice-card' })}
          </div>
        </div>
      </div>`;
  }

  // =========================================================
  // עו"ש: התנועות בחשבון כמו שהבנק מראה, וההלוואה החודשית
  // =========================================================
  function bank() {
    const st = App.state, u = App.ui;
    const tx = (st.bankTx || []).slice().reverse();
    if (!tx.length) return `<div class="page-h"><div><h1>עו״ש</h1></div></div>${card('', `<div class="empty-state"><h2>עוד אין תנועות</h2><p class="muted">במשיכה הראשונה התוכנה מביאה את כל התנועות שהבנק נותן, ומאז כל פעם את 30 הימים האחרונים.</p><button class="btn primary" data-act="pull">משיכת נתונים</button></div>`)}`;
    const range = u.bankRange || '30';
    const from = range === 'all' ? '0000' : H.iso(new Date(Date.now() - 30 * 864e5));
    const list = tx.filter(t => t.date >= from);
    const now = H.today();
    const inSum = sum(list.filter(t => t.amount > 0 && t.date <= now).map(t => t.amount)), outSum = -sum(list.filter(t => t.amount < 0 && t.date <= now).map(t => t.amount));
    const loan = H.loanPlan(st);
    const byMonth = {};
    for (const t of list) (byMonth[t.date.slice(0, 7)] = byMonth[t.date.slice(0, 7)] || []).push(t);
    const rows = Object.entries(byMonth).map(([m, ts]) => `<tr class="day"><td colspan="3">${fmt.monthOnly(m)} ${m.slice(0, 4)}</td></tr>` + ts.map(t => {
      const isLoan = H.LOAN_PAY.test(t.desc) || H.LOAN_BENEFIT.test(t.desc);
      return `<tr class="tx${t.date > now ? ' future' : ''}"><td class="nowrap muted small">${fmt.dayShort(t.date)}</td>
        <td><b>${esc(t.desc)}</b>${t.date > now ? '<span class="tag">עתידי</span>' : t.pending ? '<span class="tag">בתהליך</span>' : ''}${isLoan ? '<span class="tag">הלוואה</span>' : ''}</td>
        <td class="amt num ${t.amount > 0 ? 'pos' : ''}">${t.amount == null ? '<span class="faint small">הסכום ייקבע בחיוב</span>' : `${t.amount > 0 ? '+' : ''}${moneyTxt(t.amount)}`}</td></tr>`;
    }).join('')).join('');
    const loanCard = loan ? card('הלוואה', `
      <div class="big-row"><div><div class="muted small">הפירעון הבא</div><div class="big num">${fmt.day(loan.next)}</div><div class="small muted">כל חודש ב־${loan.day}${loan.late ? ' · <b class="neg">עוד לא ירד החודש</b>' : ''}</div></div>
        <div class="mini-stats"><div><span class="muted small">פירעון</span><b class="num neg">${moneyTxt(loan.pay)}</b></div><div><span class="muted small">הטבת ריבית</span><b class="num pos">${moneyTxt(loan.benefit)}</b></div><div><span class="muted small">נטו</span><b class="num">${moneyTxt(loan.net)}</b></div></div></div>
      <table class="ledger" style="margin-top:12px"><tbody>${loan.history.slice().reverse().map(h => `<tr><td class="muted small">${fmt.dayShort(h.date)}</td><td class="amt num neg">${moneyTxt(-h.pay)}</td><td class="amt num pos">${h.benefit ? '+' + moneyTxt(h.benefit) : '<span class="faint">אין הטבה</span>'}</td><td class="amt num">${moneyTxt(-(h.pay - h.benefit))}</td></tr>`).join('')}</tbody></table>`) : '';
    return `
      <div class="page-h"><div><h1>עו״ש</h1></div>
        <div class="tools"><button class="btn" data-act="pull">משיכת נתונים</button></div></div>
      <div class="grid spend">
        ${card('', `<div class="seg-ctl" role="tablist"><button role="tab" aria-selected="${range === '30'}" data-act="bank-range" data-v="30">30 ימים</button><button role="tab" aria-selected="${range === 'all'}" data-act="bank-range" data-v="all">הכל (${tx.length})</button></div>
          <div class="mini-stats" style="margin:14px 0"><div><span class="muted small">נכנס</span><b class="num pos">${moneyTxt(inSum)}</b></div><div><span class="muted small">יצא</span><b class="num neg">${moneyTxt(outSum)}</b></div></div>
          <table class="tx-table"><tbody>${rows}</tbody></table>`, { cls: 'span-2' })}
        <div class="stack">${(() => {
          // מאיפה נכנס הכסף ולאן הוא יצא, לפי סוג (משכורת / הכנסה אחרת / העברות פנימיות / הוצאות)
          const from = H.iso(new Date(Date.now() - 30 * 864e5)), now = H.today();
          const rec = (st.bankTx || []).filter(t => t.amount != null && t.date >= from && t.date <= now);
          const by = {}; for (const t of rec) { const k = H.flowClass(st, t) + (t.amount > 0 ? '+' : '-'); by[k] = (by[k] || 0) + t.amount; }
          const rows = [['salary+', 'משכורת'], ['income+', 'הכנסות אחרות'], ['internal+', 'העברות פנימיות שנכנסו'], ['expense-', 'הוצאות מהעו״ש'], ['internal-', 'העברות פנימיות, אשראי והלוואה']]
            .filter(([k]) => by[k]).map(([k, l]) => `<li><span class="grow">${l}</span><span class="num ${by[k] > 0 ? 'pos' : ''}">${by[k] > 0 ? '+' : ''}${moneyTxt(by[k])}</span></li>`).join('');
          return rows ? card('מאיפה ולאן, 30 יום', `<ul class="list">${rows}</ul>`) : '';
        })()}${loanCard}</div>
      </div>`;
  }

  function spending() {
    const { st, an } = ctx();
    const u = App.ui;
    const credit = st.accounts.filter(a => a.type === 'credit');
    const demo = st.transactions.some(t => t.demo);
    const mk = activeMonth(an);
    const ms = an.monthStats[mk];
    const prevMonths = an.months.filter(m => m < mk).slice(-3);
    const avg = prevMonths.length ? sum(prevMonths.map(m => an.monthStats[m].net)) / prevMonths.length : null;

    // תצוגה לפי חיוב (כמו קובץ האקסל של ישראכרט): החיוב הקרוב, הקודם, או העסקאות המיידיות
    const byCharge = c => c === 'imm' ? (t => t.immediate) : (t => !t.immediate && t.chargeDate === c);
    let list = an.txs.filter(t => u.charge ? byCharge(u.charge)(t) : u.onlyFlagged ? !t.reviewed && an.flags[t.id] : H.chargeKey(t) === mk);
    if (u.card) list = list.filter(t => t.card === u.card);
    if (u.cat) list = list.filter(t => t.category === u.cat);
    if (u.q) { const q = u.q.toLowerCase(); list = list.filter(t => t.merchant.toLowerCase().includes(q)); }
    list = list.slice().reverse();

    // קטגוריות החודש מול ממוצע ומול תקציב לקטגוריה
    const cats = ms ? Object.entries(ms.byCategory).sort((a, b) => b[1] - a[1]) : [];
    const maxCat = Math.max(1, ...cats.map(c => Math.max(c[1], st.catBudgets[c[0]] || 0)));
    const catRows = cats.map(([k, v]) => {
      const b = st.catBudgets[k];
      const avgK = prevMonths.length ? sum(prevMonths.map(m => an.monthStats[m].byCategory[k] || 0)) / prevMonths.length : null;
      return `<li class="catrow${u.cat === k ? ' on' : ''}" data-act="cat-filter" data-v="${k}">
        <span class="ico">${cat(k).icon}</span>
        <span class="grow"><span class="cat-top"><b>${cat(k).label}</b><span class="num">${moneyTxt(v)}${b ? `<span class="faint"> / ${nf.format(b)}</span>` : ''}</span></span>
          <span class="bar-track thin"><div style="width:${(v / maxCat * 100).toFixed(1)}%;background:${b && v > b ? 'var(--neg)' : 'var(--accent)'}"></div>${b ? `<i class="mark" style="right:${(b / maxCat * 100).toFixed(1)}%"></i>` : ''}</span>
          ${avgK != null ? `<span class="sub">${avgK ? `ממוצע ${moneyTxt(avgK)}` : 'לא היה בחודשים הקודמים'}${avgK && v > avgK * 1.3 ? ` · <span class="neg">${pctTxt(v / avgK - 1, true)}</span>` : ''}</span>` : ''}</span></li>`;
    }).join('');

    // ספקים מובילים
    const merch = {};
    for (const t of an.txs) if (H.chargeKey(t) === mk && t.amount > 0) { const k = H.merchantKey(t.merchant); (merch[k] = merch[k] || { name: t.merchant, v: 0, n: 0, c: t.category }); merch[k].v += t.amount; merch[k].n++; }
    const top = Object.values(merch).sort((a, b) => b.v - a.v).slice(0, 6);

    // טבלה מקובצת לפי יום
    const byDay = {};
    for (const t of list) (byDay[t.date] = byDay[t.date] || []).push(t);
    const table = Object.entries(byDay).map(([d, ts]) => `<tr class="day"><td colspan="5">${fmt.dayShort(d)}<span class="faint num">${moneyTxt(sum(ts.map(t => t.amount)))}</span></td></tr>` + ts.map(t => {
      const f = an.flags[t.id] || [];
      return `<tr class="tx${f.length && !t.reviewed ? ' flagged' : ''}">
        <td class="ico-cell"><span class="ico">${cat(t.category).icon}</span></td>
        <td><button class="link merchant-link" data-act="merchant" data-k="${esc(H.merchantKey(t.merchant))}"><b>${esc(t.merchant)}</b></button>${t.installment ? `<span class="tag">תשלום ${t.installment.n} מתוך ${t.installment.of}</span>` : ''}${t.immediate ? `<span class="tag" data-tip="${tipAttr('עסקה מיידית: ירדה מהעו״ש ב־' + fmt.dayShort(t.chargeDate) + ', לא בחיוב החודשי')}">מיידית</span>` : ''}${t.currency && t.currency !== 'ILS' ? `<span class="tag num">${nf2.format(t.originalAmount)} ${esc(t.currency)}</span>` : ''}
          <span class="sub">${esc(accName(t.card))}${f.length ? ' ' + f.map(x => `<span class="flag ${x.kind}${t.reviewed ? ' done' : ''}" data-tip="${tipAttr(esc(x.text))}">${flagLabel[x.kind]}</span>`).join('') : ''}</span></td>
        <td><select class="inp cat-sel" data-act-change="set-cat" data-id="${t.id}" aria-label="קטגוריה">${CATEGORIES.map(c => `<option value="${c.key}"${t.category === c.key ? ' selected' : ''}>${c.icon} ${c.label}</option>`).join('')}</select></td>
        <td class="amt num ${t.amount < 0 ? 'pos' : ''}">${t.amount < 0 ? 'זיכוי ' : ''}${moneyTxt(Math.abs(t.amount))}</td>
        <td>${f.length ? `<button class="ok-btn${t.reviewed ? ' on' : ''}" data-act="review" data-id="${t.id}" aria-label="נבדק" title="${t.reviewed ? 'נבדק' : 'סימון כנבדק'}">✓</button>` : ''}</td></tr>`;
    }).join('')).join('');

    const monthTabs = an.months.slice(-6).map(m => `<button role="tab" aria-selected="${!u.onlyFlagged && !u.charge && m === mk}" data-act="month" data-v="${m}">${fmt.monthOnly(m)}</button>`).join('');
    const chargeSum = u.charge ? sum(list.map(t => t.amount)) : 0;

    return `
      <div class="page-h"><div><h1>הוצאות אשראי</h1></div>
        <div class="tools"><button class="btn" data-act="import">ייבוא תנועות</button></div></div>
      ${demo ? `<div class="demo-line">אלה תנועות לדוגמה, כדי לראות איך זה עובד. הן יימחקו אוטומטית כשתייבא תנועות אמיתיות. <button class="link" data-act="clear-demo">מחיקה עכשיו</button></div>` : ''}
      ${an.txs.length ? `
      <div class="grid spend">
        ${card('', `
          <div class="seg-ctl wide" role="tablist">${monthTabs}<button role="tab" aria-selected="${!!u.onlyFlagged && !u.charge}" data-act="only-flagged">לבדיקה${an.toReview.length ? ` <span class="count">${an.toReview.length}</span>` : ''}</button></div>
          ${u.charge ? `<div class="big-row" style="margin-top:18px"><div><div class="muted small">${u.charge === 'imm' ? 'עסקאות מיידיות (כבר ירדו מהעו״ש, כל אחת ביום שלה)' : `חיוב ישראכרט ב־${fmt.day(u.charge)}${u.charge >= H.today() ? ' (עוד לא ירד)' : ''}`}</div><div class="big num">${moneyTxt(chargeSum)}</div><div class="small muted">${list.length} עסקאות</div></div></div>` : ''}
          ${ms && !u.onlyFlagged && !u.charge ? `<div class="big-row" style="margin-top:18px"><div><div class="muted small">${mk + '-10' >= H.today() ? 'יורד' : 'ירד'} ב־10 ב${fmt.monthOnly(mk)}</div><div class="big num">${moneyTxt(ms.net)}</div>
            ${avg != null ? `<div class="small">${change(ms.net - avg, avg, true)} <span class="muted">מול ממוצע ${prevMonths.length} החודשים הקודמים</span></div>` : ''}</div>
            <div class="mini-stats"><div><span class="muted small">מנויים קבועים</span><b class="num">${moneyTxt(ms.fixed)}</b></div><div><span class="muted small">משתנות</span><b class="num">${moneyTxt(ms.variable)}</b></div>${ms.refunds ? `<div><span class="muted small">זיכויים</span><b class="num pos">${moneyTxt(ms.refunds)}</b></div>` : ''}</div></div>` : ''}
          <div class="filters">
            <input class="inp boxed search" type="search" placeholder="חיפוש בית עסק" value="${esc(u.q || '')}" data-ui="q" aria-label="חיפוש">
            <select class="inp boxed" data-ui="card" aria-label="כרטיס"><option value="">כל הכרטיסים</option>${credit.map(a => `<option value="${a.id}"${u.card === a.id ? ' selected' : ''}>${esc(a.platform || a.name)}</option>`).join('')}</select>
            ${u.cat ? `<button class="chip-btn" data-act="cat-filter" data-v="${u.cat}">${cat(u.cat).icon} ${cat(u.cat).label} ✕</button>` : ''}
          </div>
          <table class="tx-table"><tbody>${table || '<tr><td class="muted" style="padding:24px 0">אין תנועות שמתאימות לסינון.</td></tr>'}</tbody></table>`, { cls: 'span-2' })}
        <div class="stack">
          ${ms ? card(`לפי קטגוריה`, `<ul class="cats">${catRows}</ul>`) : ''}
          ${(() => {
            // מגמה ב־6 חודשים לכל קטגוריה (Monarch)
            const tr = H.categoryTrends(st);
            if (tr.months.length < 2) return '';
            const max = Math.max(1, ...tr.rows.flatMap(r => r.vals));
            return card('מגמות, 6 חודשים', `<ul class="trends">${tr.rows.slice(0, 8).map(r => {
              const cur = r.vals[r.vals.length - 1];
              return `<li><span class="ico">${cat(r.k).icon}</span><span class="grow"><b>${cat(r.k).label}</b><span class="sub">ממוצע ${moneyTxt(Math.round(r.avg))}</span></span>
                <span class="spark-bars" aria-label="${tr.months.map((m, i) => fmt.monthOnly(m) + ' ' + Math.round(r.vals[i])).join(', ')}">${r.vals.map((v, i) => `<i style="height:${Math.max(2, v / max * 28).toFixed(0)}px" class="${i === r.vals.length - 1 ? 'cur' : ''}" data-tip="${tipAttr(`<b>${fmt.monthOnly(tr.months[i])}</b><div class=tip-v>${moneyTxt(Math.round(v))}</div>`)}"></i>`).join('')}</span></li>`;
            }).join('')}</ul>`);
          })()}
          ${top.length ? card('איפה הכי הרבה', `<ul class="list">${top.map(m => `<li><span class="ico">${cat(m.c).icon}</span><span class="grow">${esc(m.name)}<span class="sub">${m.n} ${m.n === 1 ? 'חיוב' : 'חיובים'}</span></span>${money(m.v)}</li>`).join('')}</ul>`) : ''}
        </div>
      </div>` : card('', `<div class="empty-state"><h2>עוד אין תנועות</h2><p class="muted">הורד מאתר חברת האשראי את פירוט החיובים כקובץ Excel, או העתק את הטבלה מהאתר והדבק.</p><button class="btn primary" data-act="import">ייבוא תנועות</button></div>`)}`;
  }

  // בית עסק אחד (Copilot): כל העסקאות, כמה בחודש, ומאז מתי
  function merchantDialog(key) {
    const st = App.state, m = H.merchantStats(st, key);
    if (!m.count) return '<h2>אין עסקאות</h2>';
    const max = Math.max(1, ...Object.values(m.byMonth));
    return `<h2>${esc(m.name)}</h2>
      <p class="muted small">${cat(m.category).icon} ${cat(m.category).label} · מאז ${fmt.day(m.first)} · ${m.count} עסקאות</p>
      <div class="mini-stats" style="margin:12px 0"><div><span class="muted small">סה״כ</span><b class="num">${moneyTxt(Math.round(m.total))}</b></div><div><span class="muted small">בחודש שיש בו קנייה</span><b class="num">${moneyTxt(Math.round(m.perMonth))}</b></div><div><span class="muted small">בשנה (בקצב הזה)</span><b class="num">${moneyTxt(Math.round(m.total * 365 / Math.max(30, H.daysBetween(m.first, H.today()))))}</b></div></div>
      <ul class="list">${m.months.slice().reverse().map(k => `<li><span class="grow">${fmt.monthOnly(k)} ${k.slice(0, 4)}</span><span class="mbar"><i style="width:${(m.byMonth[k] / max * 100).toFixed(0)}%"></i></span>${money(Math.round(m.byMonth[k]))}</li>`).join('')}</ul>
      <details class="small" style="margin-top:10px"><summary class="muted">כל העסקאות</summary><ul class="list">${m.list.slice().reverse().map(t => `<li><span class="grow">${fmt.dayShort(t.date)}${t.installment ? ` · תשלום ${t.installment.n}/${t.installment.of}` : ''}</span>${money(t.amount)}</li>`).join('')}</ul></details>
      <div class="dlg-actions"><button class="btn" data-act="dlg-close">סגירה</button></div>`;
  }
  App.merchantDialog = merchantDialog;

  function importDialog() {
    const credit = App.state.accounts.filter(a => a.type === 'credit');
    return `<h2>ייבוא תנועות אשראי</h2>
      <p class="muted small">התנועות נשמרות לניתוח בלבד ולא משנות את השווי. תנועות שכבר קיימות לא ייובאו פעמיים.</p>
      <label class="field">איזה כרטיס<select class="inp boxed" id="imp-card">${credit.map(a => `<option value="${a.id}">${esc(a.name + H.at(a.platform))}</option>`).join('')}</select></label>
      <label class="drop" id="imp-drop"><input type="file" id="imp-file" accept=".xlsx,.csv,.txt,.xls" hidden><b>בחירת קובץ</b><span class="muted small">Excel ‏(.xlsx) או CSV מאתר חברת האשראי. אפשר גם לגרור לכאן.</span></label>
      <label class="field">או הדבקה של הטבלה מהאתר<textarea class="inp boxed" id="imp-text" rows="5" placeholder="סמן את טבלת החיובים באתר, ⌘C, ואז ⌘V כאן"></textarea></label>
      <div id="imp-preview" class="small muted"></div>
      <div class="dlg-actions"><button class="btn primary" data-act="import-go">ייבוא</button><button class="btn" data-act="dlg-close">ביטול</button></div>`;
  }

  // =========================================================
  // תזרים

  // =========================================================
  // קבועים ותשלומים
  // =========================================================
  function recurring() {
    const { st, an } = ctx();
    const rec = an.recurring;
    const monthly = sum(rec.map(r => r.amount));
    // מהעו"ש: ההלוואה (נטו, אחרי הטבת הריבית) והוראות קבע שחוזרות כל חודש
    const loan = H.loanPlan(st), bankRec = H.bankRecurring(st);
    const bankMonthly = (loan ? loan.net : 0) + sum(bankRec.map(r => r.amount));
    const bankRows = (loan ? `<tr><td class="ico-cell"><span class="ico">🏦</span></td><td><b>פירעון הלוואה</b><span class="sub">כל חודש ב־${loan.day}: ${moneyTxt(loan.pay)} פחות ${moneyTxt(loan.benefit)} הטבת ריבית</span></td>
        <td class="small">הבא: ${fmt.dayShort(loan.next)}</td><td></td><td class="amt">${money(loan.net)}<span class="sub">נטו</span></td></tr>` : '')
      + bankRec.map(r => `<tr><td class="ico-cell"><span class="ico">🔁</span></td><td><b>${esc(r.desc)}</b><span class="sub">עו״ש, ${r.months} חודשים</span></td>
        <td class="small">הבא: ${fmt.dayShort(r.nextDate)}</td><td></td><td class="amt">${money(r.amount)}<span class="sub">${moneyTxt(r.amount * 12)} בשנה</span></td></tr>`).join('');
    const rows = rec.map(r => {
      const changed = r.prevAmount && Math.abs(r.amount - r.prevAmount) / r.prevAmount > 0.05;
      return `<tr><td class="ico-cell"><span class="ico">${cat(r.category).icon}</span></td>
        <td><b>${esc(r.merchant)}</b><span class="sub">${esc(accName(r.card))}, ${r.months} חודשים ברצף</span></td>
        <td class="small">הבא: ${fmt.dayShort(r.nextDate)}</td>
        <td class="chg">${changed ? `<span class="${r.amount > r.prevAmount ? 'neg' : 'pos'}">${r.amount > r.prevAmount ? 'התייקר' : 'הוזל'} מ־${moneyTxt(r.prevAmount)}</span>` : ''}</td>
        <td class="amt">${money(r.amount)}<span class="sub">${moneyTxt(r.amount * 12)} בשנה</span></td>
        <td><button class="x" data-act="not-rec" data-k="${esc(r.key)}" title="לא מנוי (להסתיר)" aria-label="לא מנוי">×</button></td></tr>`;
    }).join('');
    const hidden = (st.notRecurring || []);
    const inst = an.installments.map(i => `<tr><td><b>${esc(i.merchant)}</b><span class="sub">${esc(accName(i.card))}, מ־${fmt.dayShort(i.date)}</span></td>
      <td><div class="bar-track thin" style="width:120px"><div style="width:${(i.n / i.of * 100).toFixed(0)}%"></div></div><span class="sub">${i.n} מתוך ${i.of}</span></td>
      <td class="amt">${money(i.amount)}<span class="sub">בחודש</span></td><td class="amt">${money(i.left)}<span class="sub">נשאר</span></td></tr>`).join('');

    // לוח שנה לחודש הבא
    const nm = H.addMonths(H.monthKey(H.today()), 0);
    const days = H.daysInMonth(nm);
    const firstDow = new Date(+nm.slice(0, 4), +nm.slice(5, 7) - 1, 1).getDay();
    const byDay = {};
    for (const r of rec) { const d = +r.nextDate.slice(8, 10); (byDay[Math.min(d, days)] = byDay[Math.min(d, days)] || []).push(r); }
    if (loan) (byDay[Math.min(loan.day, days)] = byDay[Math.min(loan.day, days)] || []).push({ merchant: 'פירעון הלוואה', amount: loan.net, category: 'bank' });
    for (const r of bankRec) { const d = +r.nextDate.slice(8, 10); (byDay[Math.min(d, days)] = byDay[Math.min(d, days)] || []).push({ merchant: r.desc, amount: r.amount, category: 'bank' }); }
    let cal = '<div class="cal">' + ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ש'].map(d => `<span class="cal-h">${d}</span>`).join('');
    for (let i = 0; i < firstDow; i++) cal += '<span></span>';
    for (let d = 1; d <= days; d++) {
      const items = byDay[d] || [];
      const isToday = `${nm}-${String(d).padStart(2, '0')}` === H.today();
      cal += `<span class="cal-d${items.length ? ' has' : ''}${isToday ? ' today' : ''}"${items.length ? ` data-tip="${tipAttr(items.map(r => `${esc(r.merchant)}: ${moneyTxt(r.amount)}`).join('<br>'))}"` : ''}><i>${d}</i>${items.map(r => `<em>${r.category === 'bank' ? '🏦' : cat(r.category).icon}</em>`).join('')}</span>`;
    }
    cal += '</div>';

    return `
      <div class="page-h"><div><h1>קבועים</h1></div></div>
      <div class="kpis">
        <div class="kpi"><span>מהעו״ש בחודש</span><b class="num">${moneyTxt(bankMonthly)}</b></div>
        <div class="kpi"><span>מנויים באשראי בחודש</span><b class="num">${moneyTxt(monthly)}</b></div>
        <div class="kpi"><span>סה״כ בשנה</span><b class="num">${moneyTxt((bankMonthly + monthly) * 12)}</b></div>
        <div class="kpi"><span>תשלומים שנשארו</span><b class="num">${moneyTxt(sum(an.installments.map(i => i.left)))}</b></div>
      </div>
      ${recAskCard(st)}
      ${bankRows ? card('מהעו״ש', `<table class="ledger tx-table"><tbody>${bankRows}</tbody></table>`) : ''}
      <div class="grid two">
        ${card('מנויים באשראי', rec.length ? `<table class="ledger tx-table"><tbody>${rows}</tbody></table>` : '<p class="muted">אין מנויים פעילים. מנוי מזוהה כשהוא חויב בשני חודשים, וגם ב־40 הימים האחרונים.</p>')}
        ${card(`החודש, ${fmt.monthOnly(nm)}`, cal)}
      </div>
      ${(st.yesRecurring || []).length ? `<details class="small" style="margin:6px 0 6px"><summary class="muted">סימנת ${st.yesRecurring.length} כקבועים</summary><ul class="list">${st.yesRecurring.map(k => `<li><span class="grow">${esc(k)}</span><button class="btn small quiet" data-act="rec-undo" data-k="${esc(k)}">ביטול</button></li>`).join('')}</ul></details>` : ''}
      ${hidden.length ? `<details class="small" style="margin:6px 0 14px"><summary class="muted">הוסתרו ${hidden.length} (לא מנויים, או שבוטלו)</summary><ul class="list">${hidden.map(k => `<li><span class="grow">${esc(k)}</span><button class="btn small quiet" data-act="yes-rec" data-k="${esc(k)}">החזרה</button></li>`).join('')}</ul></details>` : ''}
      ${an.installments.length ? card('עסקאות בתשלומים', `<table class="ledger"><tbody>${inst}</tbody></table>`) : ''}`;
  }

  // =========================================================
  // מטרות

  // =========================================================
  // תכנון: תחזית הון ודמי ניהול

  // =========================================================
  // משימות

  // =========================================================
  // הגדרות
  // =========================================================
  // אתרים שהתוכנה מתחברת אליהם. הפרטים נשמרים ב־Keychain (serve.py ‏FIELDS צריך להתאים)
  const CRED_SITES = [
    ...Object.entries(window.HON_SITES).map(([k, v]) => ({ svc: 'hon.' + k, name: v.name, note: v.note, fields: v.fields.map(([f, label]) => f === 'password' ? [f, label, 'current-password', 'password'] : /^(id|num|nationalID|card6Digits)$/.test(f) ? [f, label, 'off', 'text', ' inputmode="numeric"'] : [f, label, 'username']) })),
  ];

  function settings() {
    const st = App.state;
    const rows = st.accounts.map(a => `<tr class="${a.archived ? 'dim' : ''}">
      <td><input class="inp" data-coll="accounts" data-id="${a.id}" data-field="name" value="${esc(a.name)}" aria-label="שם"></td>
      <td><input class="inp" data-coll="accounts" data-id="${a.id}" data-field="platform" value="${esc(a.platform)}" placeholder="בנק או בית השקעות" aria-label="פלטפורמה"></td>
      <td><select class="inp small" data-coll="accounts" data-id="${a.id}" data-field="type" aria-label="סוג">${Object.entries(TYPES).map(([k, t]) => `<option value="${k}"${a.type === k ? ' selected' : ''}>${t.label}</option>`).join('')}</select></td>
      <td class="amt nowrap"><button class="btn small quiet" data-act="toggle-arch" data-id="${a.id}">${a.archived ? 'החזרה' : 'הסתרה'}</button></td></tr>`).join('');

    // קטגוריות שהמשתמש לימד: מה היה, מה עכשיו, מתי, ולמה (הערה חופשית). זה מה שהדשבורד זוכר לעסקאות הבאות
    const log = st.ruleLog || {};
    const taught = Object.entries(st.rules).map(([k, c]) => ({ k, c, ...(log[k] || {}) })).sort((a, b) => (b.at || '').localeCompare(a.at || ''));
    const builtIn = Object.keys((window.HON_MERCHANT_RULES || {}).exact || {}).length;
    const taughtRows = taught.map(r => `<tr>
      <td><b>${esc(r.merchant || r.k)}</b><span class="sub">${r.at ? fmt.dayShort(r.at.slice(0, 10)) : ''}${r.from && r.from !== r.c ? ` · היה ${cat(r.from).label}` : ''}</span></td>
      <td><select class="inp small" data-act-change="set-rule" data-k="${esc(r.k)}" aria-label="קטגוריה">${CATEGORIES.map(c => `<option value="${c.key}"${r.c === c.key ? ' selected' : ''}>${c.label}</option>`).join('')}</select></td>
      <td><input class="inp" data-rule-note="${esc(r.k)}" value="${esc(r.note || '')}" placeholder="למה? (למשל: זה חניון, לא מסעדה)" aria-label="סיבה"></td>
      <td class="amt"><button class="x" data-act="del-rule" data-k="${esc(r.k)}" title="למחוק את הכלל (חזרה לסיווג האוטומטי)" aria-label="מחיקת הכלל">×</button></td></tr>`).join('');

    const site = s => `<div class="site-row">
        <div class="site-h"><b>${s.name}</b><span class="cred-site-st small" data-site-st="${s.svc}"></span></div>
        ${s.note ? `<p class="faint small">${s.note}</p>` : ''}
        <details class="site-fields"><summary class="link small">עדכון פרטים</summary>
          ${s.fields.map(([f, label, ac, typ, extra]) => `<label class="field">${label} <span class="cred-st faint small" data-cred-st="${s.svc}:${f}"></span><input class="inp boxed" type="${typ || 'text'}" data-cred="${s.svc}:${f}" autocomplete="${ac}" dir="ltr"${extra || ''}></label>`).join('')}
        </details></div>`;

    return `
      <div class="page-h"><div><h1>הגדרות</h1></div></div>
      <nav class="set-nav" aria-label="חלקי ההגדרות"><a href="#settings" data-act="jump" data-v="set-banks">חיבור לבנקים</a><a href="#settings" data-act="jump" data-v="set-cats">קטגוריות</a><a href="#settings" data-act="jump" data-v="set-accs">חשבונות</a><a href="#settings" data-act="jump" data-v="set-alerts">התראות</a><a href="#settings" data-act="jump" data-v="set-backup">גיבוי</a></nav>

      ${card('<span class="status-dot" id="cred-dot"></span>חיבור לבנקים', `<p class="muted small" style="margin-bottom:14px">התוכנה במחשב הזה מתחברת לבד ומושכת את הנתונים. הפרטים שמורים ב־Keychain של המק, לא בדפדפן, ולא מוצגים כאן שוב. שדה שנשאר ריק לא משתנה.</p>
        <form class="cred-form" data-form="creds" autocomplete="on">
          <div class="sites">${CRED_SITES.filter(x => (App.credOk || {})[x.svc]).map(site).join('') || '<p class="muted">עוד לא חיברת בנק. בחר מהרשימה למטה.</p>'}</div>
          <details class="more-sites"><summary class="link">בנקים וכרטיסים נוספים</summary><div class="sites">${CRED_SITES.filter(x => !(App.credOk || {})[x.svc]).map(site).join('')}</div></details>
          <div class="btn-row" style="margin-top:14px"><button class="btn primary" type="submit">שמירת הפרטים</button><span class="small muted" id="cred-msg"></span></div>
        </form>
        <label class="check" style="margin-top:16px"><input type="checkbox" data-setting="showBrowser"${st.settings.showBrowser ? ' checked' : ''}><span>להראות את חלון הדפדפן בזמן המשיכה</span></label>`, { id: 'set-banks' })}

      ${card('קטגוריות שלימדת', `<p class="muted small" style="margin-bottom:12px">כשמשנים קטגוריה לעסקה, הדשבורד זוכר את זה לכל העסקאות מאותו בית עסק, גם בעתיד. כאן רואים מה שינית, מתי, ולמה (כדאי לכתוב סיבה קצרה, כדי שגם בעוד חצי שנה יהיה ברור). חוץ מזה ${builtIn} בתי עסק מסווגים מראש.</p>
        ${taughtRows ? `<table class="ledger form"><thead><tr><th>בית עסק</th><th>קטגוריה</th><th>למה</th><th></th></tr></thead><tbody>${taughtRows}</tbody></table>` : '<p class="faint small">עוד לא שינית אף קטגוריה. משנים במסך אשראי, ברשימה שליד כל עסקה.</p>'}`, { id: 'set-cats' })}

      ${card('חשבונות', `<p class="muted small" style="margin-bottom:10px">חשבון מוסתר יורד מהמאזן ומהמשיכה, וההיסטוריה שלו נשמרת.</p>
        <table class="ledger form"><thead><tr><th>שם</th><th>איפה</th><th>סוג</th><th></th></tr></thead><tbody>${rows}</tbody></table>`, { id: 'set-accs', tools: '<button class="btn small" data-act="add-item" data-coll="accounts">הוספת חשבון</button>' })}

      <div class="grid two">
        ${card('התראות על הוצאות', `<label class="field">הוצאה נחשבת גדולה מעל<span class="pct-in">₪ <input class="inp boxed num-in" data-setting="largeThreshold" data-num inputmode="decimal" dir="ltr" value="${st.settings.largeThreshold}"></span></label>
          <p class="muted small" style="margin-top:10px">חוץ מזה מסומנים לבד: חיוב כפול (מ־₪20) תוך 3 ימים, הוצאה פי 2.5 מהרגיל בקטגוריה, מנוי שהתייקר, בית עסק חדש בסכום משמעותי, עסקה בחו״ל עם השער, ועמלות.</p>`, { id: 'set-alerts' })}
        ${card('גיבוי ופרטיות', `<p class="small">הנתונים שמורים רק בספארי במחשב הזה, והדף לא מדבר עם שום שרת חוץ מהתוכנה במחשב.</p>
          <div class="btn-row" style="margin-top:14px"><button class="btn" data-act="export">שמירת גיבוי</button><label class="btn">טעינת גיבוי<input type="file" accept="application/json" id="import-backup" hidden></label></div>
          <div class="btn-row" style="margin-top:20px"><button class="btn small quiet danger" data-act="wipe">מחיקת כל הנתונים</button></div>`, { id: 'set-backup' })}
      </div>`;
  }


  // =========================================================
  // טיול גדול: כמה הוצאתי, באיזו מדינה ועל מה (H.bigTrip)
  // =========================================================
  function tripRows(rows, total, kind) {
    const f = App.ui.tripF || {};
    return `<ul class="trip-rows">${rows.map(r => `<li><button type="button" class="trip-row${f.k === kind && f.v === r.key ? ' on' : ''}" data-act="trip-filter" data-k="${kind}" data-v="${esc(r.key)}" aria-pressed="${f.k === kind && f.v === r.key}">
      <div class="trip-row-h"><b>${r.flag ? `<span class="flag" aria-hidden="true">${r.flag}</span>` : ''}${esc(r.label)}</b><span class="num">${moneyTxt(Math.round(r.total))}</span></div>
      <div class="trip-bar"><i style="width:${total ? Math.max(2, Math.round(r.total / total * 100)) : 0}%"></i></div>
      <span class="sub">${r.days} ימים · ${moneyTxt(r.perDay)} ליום · ${r.count} עסקאות</span></button></li>`).join('')}</ul>`;
  }
  // כרטיס התקציב (כמו "כמה בזבזתי"): כמה נשאר להיום, ומעל או מתחת לתקציב מאז היציאה
  function tripBudget(T) {
    const set = `<label class="small muted trip-daily">תקציב ליום ₪ <input type="number" min="0" step="50" inputmode="numeric" class="inp small num-in" data-act-change="trip-daily" value="${T.budget ? T.budget.daily : ''}" placeholder="למשל 250" aria-label="תקציב ליום בשקלים"></label>`;
    const pre = T.prepaidTxt(T) ? `<span class="small muted">מזה ${T.prepaidTxt(T)}</span>` : '';
    if (!T.budget) return `<div class="trip-hero"><div><div class="muted small">הוצאתי בטיול</div><div class="hero num">${moneyTxt(Math.round(T.total))}</div><span class="small muted">${T.started ? `${T.days} ימים · ${moneyTxt(T.perDay)} ליום` : `עוד ${T.daysLeft} ימים ליציאה`}</span><br>${pre}</div>${set}</div>`;
    const b = T.budget, over = b.leftToday < 0;
    return `<div class="trip-hero"><div><div class="muted small">${over ? 'עברת היום את התקציב ב־' : 'נשאר להיום'}</div><div class="hero num ${over ? 'neg' : ''}">${moneyTxt(Math.abs(b.leftToday))}</div>
        <span class="small muted">היום הוצאת ${moneyTxt(Math.round(b.todaySpent))} מתוך ${moneyTxt(b.daily)}</span></div>
      <div class="mini-stats"><div><span class="muted small">הוצאתי</span><b class="num">${moneyTxt(Math.round(T.total))}</b></div><div><span class="muted small">ליום בממוצע</span><b class="num">${moneyTxt(T.perDay)}</b></div>
        <div><span class="muted small">מאז היציאה</span><b class="num ${b.balance < 0 ? 'neg' : 'pos'}">${b.balance < 0 ? 'מעל ב־' : 'חסכת '}${moneyTxt(Math.abs(b.balance))}</b></div></div>${pre}${set}</div>`;
  }
  // משיכות מזומן: כל כמה ימים מושכים, ומתי הייתה האחרונה
  // מד: כמה מהכסף של הטיול (הקרן הכספית) כבר הוצא
  function tripPot(T, st, home) {
    const P = T.pot;
    if (!P) return '';
    const a = (st.accounts || []).find(a => a.id === P.acc), name = a ? a.name : 'הקרן';
    return card(`${home ? 'טיול גדול' : 'הכסף לטיול'} ${info(`כל ה${name} מיועדת לטיול. הסכום הוא היתרה ${T.started ? 'ביום היציאה' : 'האחרונה'} (${fmt.dayShort(P.at)}). ההוצאות כוללות את מה ששולם לפני היציאה.`)}`,
      `<div class="pot"><div><span class="muted small">נשאר</span><div class="hero num ${P.left < 0 ? 'neg' : ''}">${moneyTxt(Math.round(P.left))}</div></div>
        <div class="pot-r small muted">הוצאתי <b class="num">${moneyTxt(Math.round(P.spent))}</b> מתוך <b class="num">${moneyTxt(Math.round(P.total))}</b></div></div>
      <div class="pot-bar" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(P.pct)}" aria-label="כמה מהכסף לטיול הוצא"><i style="width:${Math.max(1, P.pct).toFixed(1)}%"></i></div>
      <p class="small muted">${P.pct.toFixed(1)}% הוצא${T.started && T.perDay ? ` · בקצב של ${moneyTxt(T.perDay)} ליום, הכסף מספיק לעוד ${Math.max(0, Math.floor(P.left / T.perDay))} ימים` : ''}</p>${home ? '<a class="link" href="#trip">לעמוד הטיול ←</a>' : ''}`);
  }

  // הטבת הריבית בהלוואה: כמה הוצאת החודש בכרטיס של הבנק (בשקלים), מתוך 2,000
  function perkCard(st, short) {
    const P = H.loanPerk(st);
    if (!P) return '';
    const a = (st.accounts || []).find(a => a.id === P.card), name = a ? a.name : 'הכרטיס של הבנק', pct = Math.min(100, Math.round(P.spent / P.min * 100));
    const body = `<div class="perk-h"><b class="num">${moneyTxt(Math.round(P.spent))}</b><span class="muted"> מתוך ${moneyTxt(P.min)}</span></div>
      <div class="trip-bar"><i style="width:${Math.max(2, pct)}%"></i></div>
      <p class="small ${P.done ? 'pos' : ''}">${P.done ? '✓ עברת את ה־2,000 החודש' : `חסר ${moneyTxt(Math.ceil(P.left))} עד סוף החודש (עוד ${P.daysLeft} ימים)`}</p>
      ${short ? '' : `<p class="small muted">נספר רק בשקלים, ב${esc(name)}. קנייה בחו"ל במטבע זר לא נספרת. ${P.salaryOk ? 'משכורת החודש נכנסה ✓' : 'משכורת החודש עוד לא נכנסה (גם היא תנאי: 7,000 נטו ומעלה)'}</p>`}`;
    return card(`הטבה בהלוואה ${info('כדי לקבל את ההחזר על הריבית בהלוואה במזרחי: משכורת של 7,000 נטו ומעלה, וגם 2,000 ₪ בחודש באשראי של הבנק (או 8 פעולות בחשבון). לא ידוע אם הבנק סופר לפי חודש קלנדרי, אז עדיף לעבור את ה־2,000 בכל חודש.')}`, body);
  }

  // המסלול: איזו מדינה מתי. הוצאה בשקלים או בדולרים נכנסת למדינה שהיית בה באותו יום
  function tripLegs(T) {
    const opts = sel => Object.keys(T.flags).map(n => `<option value="${esc(n)}"${n === sel ? ' selected' : ''}>${T.flags[n]} ${esc(n)}</option>`).join('');
    const rows = T.legs.map((l, i) => `<li class="leg${l.now ? ' now' : ''}">
      <div class="leg-h"><b>${l.flag} ${esc(l.country)}</b>${l.now ? '<span class="chip on">עכשיו</span>' : ''}<span class="num">${moneyTxt(Math.round(l.spent))}</span></div>
      <p class="small muted">${fmt.dayShort(l.from)}${l.to ? ` עד ${fmt.dayShort(l.to)}` : ''}${l.planned ? ` · ${l.planned} ימים` : ''}${l.been && l.planned ? ` (עברו ${Math.min(l.been, l.planned)})` : ''}${l.perDay ? ` · ${moneyTxt(l.perDay)} ליום` : ''}</p>
      <details class="leg-edit"><summary class="small">לשנות</summary>
        <div class="leg-form"><label class="field">מדינה<select class="inp boxed" data-act-change="trip-leg" data-i="${i}" data-f="country">${opts(l.country)}</select></label>
        <label class="field">מתאריך<input type="date" class="inp boxed" data-act-change="trip-leg" data-i="${i}" data-f="from" value="${l.from}"></label>
        <label class="field">עד<input type="date" class="inp boxed" data-act-change="trip-leg" data-i="${i}" data-f="to" value="${l.to || ''}"></label>
        <button class="btn small quiet" data-act="trip-leg-del" data-i="${i}">למחוק את ${esc(l.country)}</button></div></details></li>`).join('');
    return card('המסלול', `${T.legs.length ? `<ul class="legs">${rows}</ul>` : '<p class="muted small">איזו מדינה מתי. כך הוצאה בשקלים (למשל הזמנה באתר) נכנסת למדינה שהיית בה באותו יום, ורואים כמה ימים וכמה כסף בכל מדינה.</p>'}
      <button class="btn small" data-act="trip-leg-add">הוספת מדינה</button>`);
  }

  // "לא בטוח אם שייך": שאלה אחת על כל הוצאה, עד שעונים
  function tripAsk(T) {
    if (!T.ask.length) return '';
    const l = T.ask.slice(0, 3);
    return card(`זה מהטיול? <span class="count">${T.ask.length}</span>`, `<ul class="ask">${l.map(x => `<li><div><b>${esc(x.name)}</b><span class="sub">${fmt.dayShort(x.date)} · ${moneyTxt(x.amount)} · ${x.src === 'bank' ? 'מהעו״ש' : 'באשראי, בשקלים'} · ${x.counted ? 'כרגע נספר' : 'כרגע לא נספר'}</span></div>
      <div class="btn-row"><button class="btn small primary" data-act="trip-sure" data-id="${esc(x.id)}">כן, מהטיול</button><button class="btn small quiet" data-act="trip-out" data-id="${esc(x.id)}">לא קשור</button></div></li>`).join('')}</ul>`);
  }

  function tripCash(c) {
    if (!c) return '';
    const head = `${c.count} משיכות · ${moneyTxt(Math.round(c.total))}${c.every ? ` · בממוצע כל ${c.every} ימים` : ''} · האחרונה ${c.lastAgo ? `לפני ${c.lastAgo} ימים` : 'היום'}${c.fees ? ` · עמלות ${moneyTxt(Math.round(c.fees))}` : ''}`;
    // כמה משכת בכל מדינה, ובכמה שקלים יצא כל מטבע (השער כולל את עמלת הכספומט והכרטיס)
    const by = c.byCountry.length > 1 || (c.byCountry[0] && c.byCountry[0].orig) ? `<ul class="trip-rows">${c.byCountry.map(g => `<li class="cash-c"><b>${g.flag} ${esc(g.country)}</b> <span class="muted small">${g.count} משיכות${g.orig ? ` · ${nf2.format(Math.round(g.orig))} ${g.cur}` : ''}</span><span class="num">${moneyTxt(Math.round(g.total))}</span></li>`).join('')}</ul>` : '';
    return card('משיכות מזומן', `<p class="small muted">${head}</p>${by}<table class="ledger"><tbody>${c.list.map(x => `<tr><td class="nowrap muted small">${fmt.dayShort(x.date)}</td>
      <td>${x.flag} ${esc(x.country)}<span class="sub">${x.orig && x.cur !== 'ILS' ? `${nf2.format(x.orig)} ${x.cur}${x.rate ? ` · ${moneyTxt(Math.round(x.rate * 1000) / 1000)} ל־1` : ''}` : esc(x.name)}${x.gap != null ? ` · ${x.gap} ימים אחרי הקודמת` : ''}</span></td>
      <td class="amt num">${moneyTxt(x.amount)}</td></tr>`).join('')}</tbody></table>`);
  }
  const SPREADS = [1, 2, 3, 4, 5, 7, 10, 14, 30];
  function tripPage() {
    const st = App.state, T = H.bigTrip(st), u = App.ui;
    if (T.unset) return `<div class="page-h"><div><h1>טיול גדול</h1></div></div>${card('', `<div class="empty-state"><h2>מתי יוצאים?</h2><p class="muted">בוחרים תאריך יציאה, ומאותו יום כל הוצאה באשראי נספרת לטיול, לפי מדינה ועל מה.</p><label class="small">תאריך יציאה <input type="date" class="inp small" data-act-change="trip-from"></label></div>`)}`;
    const dates = `<div class="trip-dates small muted"><label>מתאריך <input type="date" class="inp small" data-act-change="trip-from" value="${T.from}"></label>
      <label>עד <input type="date" class="inp small" data-act-change="trip-to" value="${T.to || ''}" aria-label="תאריך חזרה (אפשר להשאיר ריק)"></label></div>`;
    const head = `<div class="page-h"><div><h1>טיול גדול</h1><p class="muted">${T.started ? `מ־${fmt.dayShort(T.from)}${T.to ? ` עד ${fmt.dayShort(T.to)}` : ''}` : `יוצאים ב־${fmt.dayShort(T.from)}, עוד ${T.daysLeft} ימים`}</p></div>${dates}</div>`;
    if (!T.list.length) return head + card('', `${tripBudget(T)}<div class="empty-state"><h2>${T.started ? 'עוד אין הוצאות מהטיול' : 'הטיול עוד לא התחיל'}</h2><p class="muted">כל הוצאה באשראי מתאריך היציאה תופיע כאן, לפי מדינה ולפי מה קנית. הוצאות קבועות שממשיכות בארץ (ביטוח לאומי, ביטוחים, חשבונות, מנויים) לא נספרות. אפשר כבר עכשיו לקבוע תקציב ליום.</p></div>`) + perkCard(st) + tripLegs(T);
    // גרף יומי: 30 הימים האחרונים של הטיול, עם קו התקציב
    const days = T.byDay.slice(-30);
    if (days.length > 1) mount(() => C.columns(document.getElementById('ch-trip'), days.map(d => ({ label: d.date.slice(8) + '.' + d.date.slice(5, 7), segs: [{ value: d.amount, color: T.budget && d.amount > T.budget.daily ? 'var(--neg)' : 'var(--accent)', tip: `${fmt.dayShort(d.date)}: ${moneyTxt(Math.round(d.amount))}` }] })),
      { height: 200, fmtAxis: compact, maxBar: 18, aria: 'הוצאה בכל יום בטיול', ref: T.budget ? { value: T.budget.daily, label: 'תקציב' } : null }));
    // סינון לפי מדינה או קטגוריה (לחיצה על השורה), וחיפוש
    const f = u.tripF || {}, q = (u.tripQ || '').trim().toLowerCase();
    const shown = T.list.filter(x => (!f.k || (f.k === 'cat' ? x.cat : T.countryOf(x)) === f.v) && (!q || (x.name + ' ' + x.note).toLowerCase().includes(q)));
    // שם הכרטיס (למשל מוצ'ילר), כדי לראות מאיזה כרטיס שילמת
    const cardName = id => { const a = (st.accounts || []).find(a => a.id === id); return a ? a.name : ''; };
    const row = x => `<tr class="tx"><td class="nowrap muted small">${fmt.dayShort(x.date)}</td>
      <td><b>${esc(x.name)}</b><span class="sub">${T.flagOf(x) ? T.flagOf(x) + ' ' : ''}${esc(T.countryOf(x))} · ${esc(T.catLabel(x.cat))}${x.card && cardName(x.card) ? ` · ${esc(cardName(x.card))}` : ''}${x.orig && x.cur !== 'ILS' ? ` · ${nf2.format(x.orig)} ${x.cur}` : ''}${x.spread > 1 ? ` · פרוס על ${x.spread} ימים` : ''}${T.extra(x)}</span>${x.note ? `<span class="trip-note">${esc(x.note)}</span>` : ''}</td>
      <td class="amt num">${moneyTxt(x.amount)}</td>
      <td class="amt nowrap trip-act">${x.src === 'calc' ? '' : `<button class="btn small quiet" data-act="trip-edit" data-id="${esc(x.id)}" aria-label="לסדר: ${esc(x.name)}">לסדר</button>`}</td></tr>`;
    // שלוש קבוצות: מה שעוד יחויב, מה שהוצאת בטיול, ומה ששילמת לפני היציאה (טיסות, ביטוח, מקדמות)
    const groups = [['עוד יחויב', shown.filter(x => x.pending)], ['בטיול', shown.filter(x => !x.pending && (x.paid || x.date) >= T.from)], ['לפני היציאה', shown.filter(x => !x.pending && (x.paid || x.date) < T.from)]];
    const rows = groups.filter(g => g[1].length).map(([h, l]) => `<tr class="head"><td colspan="2">${h}</td><td class="amt num">${moneyTxt(Math.round(l.reduce((a, x) => a + x.amount, 0)))}</td><td></td></tr>${l.map(row).join('')}`).join('');
    const filterChip = f.k ? `<button class="chip on" data-act="trip-filter" data-k="${f.k}" data-v="${esc(f.v)}">${esc(f.k === 'cat' ? T.catLabel(f.v) : f.v)} ✕</button>` : '';
    return head + `
      ${tripAsk(T)}
      ${tripPot(T, st)}
      ${card('', tripBudget(T))}
      ${perkCard(st)}
      ${tripLegs(T)}
      ${tripCash(T.cash)}
      ${days.length > 1 ? card('כל יום', `<div id="ch-trip" class="chart-host" style="min-height:200px"></div>`) : ''}
      <div class="grid two">${card('לפי מדינה', tripRows(T.byCountry, T.total, 'country'))}${card('על מה', tripRows(T.byCat, T.total, 'cat'))}</div>
      ${card(`ההוצאות <span class="count">${shown.length}</span>`, `<div class="trip-tools"><input type="search" class="inp small" data-act-change="trip-q" value="${esc(u.tripQ || '')}" placeholder="חיפוש בית עסק או פתק" aria-label="חיפוש">${filterChip}</div>
        ${shown.length ? `<table class="ledger trip-ledger"><tbody>${rows}</tbody></table>` : `<p class="muted">אין הוצאות שמתאימות לסינון.${f.k || q ? ' <button class="link" data-act="trip-clear">לנקות סינון</button>' : ''}</p>`}
        <p class="small muted" style="margin-top:8px">× מוציא עסקה מהטיול. "ימים" פורס הוצאה (לינה, רכב) על כמה ימים. הקטגוריה לפי שם בית העסק; אם טעינו, משנים קטגוריה בעמוד האשראי.</p>`,
        { tools: '<button class="btn small" data-act="trip-csv">ייצוא ל־CSV</button>' })}`;
  }

  // חלון "לסדר" להוצאה אחת בטיול: מדינה, על מה, מה זה, ולכמה ימים
  function tripEdit(id) {
    const T = H.bigTrip(App.state), x = T.list.find(x => x.id === id);
    if (!x) return '';
    const cur = T.countryOf(x), names = Object.keys(T.flags);
    if (!names.includes(cur)) names.unshift(cur);
    const opt = (v, l, on) => `<option value="${esc(v)}"${on ? ' selected' : ''}>${esc(l)}</option>`;
    return `<form class="trip-edit" data-id="${esc(id)}">
      <h2>${esc(x.name)}</h2>
      <p class="muted small">${fmt.dayShort(x.date)} · <b class="num">${moneyTxt(x.amount)}</b>${T.extra(x)}</p>
      <label class="field">לאיזו מדינה<select class="inp boxed" name="country">${names.map(n => opt(n, (T.flags[n] ? T.flags[n] + ' ' : '') + (n === 'כללי' ? 'כללי (לא מדינה מסוימת, למשל טיסה מהארץ)' : n), n === cur)).join('')}</select></label>
      <label class="field">על מה<select class="inp boxed" name="cat">${Object.entries(T.cats).map(([k, l]) => opt(k, l, k === x.cat)).join('')}</select></label>
      <label class="field">מה זה <span class="muted small">(לא חובה)</span><input class="inp boxed" name="note" maxlength="200" value="${esc(x.note || '')}" placeholder="למשל: מלון בפאי, ארוחה עם החבר׳ה"></label>
      <label class="field">לכמה ימים ההוצאה הזו<select class="inp boxed" name="spread">${[...new Set([...SPREADS, x.spread])].sort((a, b) => a - b).map(n => opt(n, n === 1 ? 'יום אחד (רגיל)' : n + ' ימים', x.spread === n)).join('')}</select>
        <span class="muted small">למלון או לרכב: בחרת 7, והסכום מתחלק על 7 ימים בתקציב היומי ובגרף, במקום להיראות כמו יום ענק.</span></label>
      <div class="dlg-actions"><button class="btn primary" type="submit">שמירה</button><button class="btn quiet" type="button" data-act="trip-out" data-id="${esc(id)}">לא שייך לטיול</button></div>
    </form>`;
  }

  window.HonViews = { tripEdit, home, trip: tripPage, flow, accounts, update, coach, bank, spending, recurring, settings, importDialog };
})();
