// יומן המשיכות: כל משיכה נזכרת, ומושווית למה שהיה ידוע לפניה.
// pull-memory.json: הדבר האחרון שנמשך מכל חשבון (יתרה, תנועות, דולרים). אתר שנכשל לא מוחק את מה שידוע עליו.
// journal.json: רשימת משיכות, לכל אחת מה השתנה, מה לא, ובדיקות הצלבה (האם שינוי היתרה מוסבר בתנועות).
import fs from 'node:fs';
import path from 'node:path';

const LOAN_PAY = /הלוואה.{0,3}פ[י]?רעון|פ[י]?רעון הלוואה/;
const r2 = v => Math.round(v * 100) / 100;
const ils = v => '₪' + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
const signed = v => (v > 0 ? '+' : v < 0 ? '−' : '') + ils(v);
const moved = v => `${v >= 0 ? 'עלתה' : 'ירדה'} ב־${ils(v)}`;
const readJSON = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };

// משווה שתי רשימות תנועות באותו חשבון, רק בטווח התאריכים ששתי המשיכות כיסו.
// התאמה בשלבים: זהה ← אותו יום ואותו סכום בשם אחר (שם סופי של תנועה) ← אותו יום ואותו שם בסכום אחר ← חדש / נעלם
export function diffRows(prev, cur, nameOf) {
  const real = rows => (rows || []).filter(t => t.amount != null && !t.pending);
  const P = real(prev), C = real(cur);
  if (!P.length || !C.length) return { window: null, added: C, gone: [], renamed: [], changed: [], same: 0 };
  // היום הראשון של כל משיכה יכול להיות חלקי, אז משווים רק מהיום שאחרי התחלה המאוחרת
  const start = [P, C].map(l => l.map(t => t.date).sort()[0]).sort()[1];
  const inWin = t => t.date > start;
  let p = P.filter(inWin), c = C.filter(inWin);
  const take = (list, pred) => { const i = list.findIndex(pred); return i < 0 ? null : list.splice(i, 1)[0]; };
  let same = 0;
  c = c.filter(t => { if (take(p, x => x.date === t.date && nameOf(x) === nameOf(t) && r2(x.amount) === r2(t.amount))) { same++; return false; } return true; });
  const renamed = [], changed = [];
  c = c.filter(t => { const x = take(p, x => x.date === t.date && r2(x.amount) === r2(t.amount)); if (x) { renamed.push({ ...t, prevName: nameOf(x) }); return false; } return true; });
  c = c.filter(t => { const x = take(p, x => x.date === t.date && nameOf(x) === nameOf(t)); if (x) { changed.push({ ...t, prevAmount: x.amount }); return false; } return true; });
  return { window: start, added: c, gone: p, renamed, changed, same };
}

// רשומת יומן למשיכה אחת. mem = מה שהיה ידוע, out = המשיכה הנוכחית (במבנה של last-pull.json)
export function buildEntry(mem, out) {
  const items = [], checks = [], unchanged = [], ok = [], err = out.errors || {};
  const prevAt = mem.at || null;
  // 1. תנועות עו"ש
  const bankDiff = {};
  for (const [acc, b] of Object.entries(out.bankTx || {})) {
    const prev = mem.bankTx && mem.bankTx[acc];
    const d = diffRows(prev && prev.rows, b.rows, t => t.desc.trim());
    bankDiff[acc] = d;
    for (const t of d.added) items.push({ type: 'new', acc, date: t.date, name: t.desc, amount: t.amount, loan: LOAN_PAY.test(t.desc) || undefined });
    for (const t of d.gone) items.push({ type: 'gone', acc, date: t.date, name: t.desc, amount: t.amount });
    for (const t of d.renamed) items.push({ type: 'renamed', acc, date: t.date, name: t.desc, prevName: t.prevName, amount: t.amount });
    for (const t of d.changed) items.push({ type: 'changed', acc, date: t.date, name: t.desc, amount: t.amount, prevAmount: t.prevAmount });
  }
  // 2. עסקאות אשראי (סכום חיובי = הוצאה)
  const cardDiff = {};
  for (const [card, rows] of Object.entries(out.transactions || {})) {
    const prev = mem.transactions && mem.transactions[card];
    if (!prev) { items.push({ type: 'first', acc: card, count: rows.length }); continue; }
    const d = diffRows(prev.rows, rows, t => t.merchant.trim());
    cardDiff[card] = d;
    for (const t of d.added) items.push({ type: 'new', acc: card, date: t.date, name: t.merchant, amount: -t.amount, chargeDate: t.chargeDate });
    for (const t of d.gone) items.push({ type: 'gone', acc: card, date: t.date, name: t.merchant, amount: -t.amount });
    for (const t of d.renamed) items.push({ type: 'renamed', acc: card, date: t.date, name: t.merchant, prevName: t.prevName, amount: -t.amount });
    for (const t of d.changed) items.push({ type: 'changed', acc: card, date: t.date, name: t.merchant, amount: -t.amount, prevAmount: -t.prevAmount });
  }
  // 3. יתרות, עם הסבר והצלבה
  for (const [acc, v] of Object.entries(out.balances || {})) {
    if (v == null) continue;
    ok.push(acc);
    const prev = mem.balances && mem.balances[acc];
    if (!prev) { items.push({ type: 'balance', acc, to: v, first: true }); continue; }
    const d = r2(v - prev.value);
    if (Math.abs(d) < 0.005) { unchanged.push(acc); continue; }
    const it = { type: 'balance', acc, from: prev.value, to: v, d, since: prev.at };
    if (acc === 'osh_mizrahi' && bankDiff[acc] && bankDiff[acc].window) {
      // הצלבה: שינוי היתרה מול סכום התנועות החדשות והמשתנות
      const x = bankDiff[acc];
      const sumNew = r2(x.added.reduce((s, t) => s + t.amount, 0) + x.changed.reduce((s, t) => s + t.amount - t.prevAmount, 0) - x.gone.reduce((s, t) => s + t.amount, 0));
      const gap = r2(d - sumNew);
      checks.push(Math.abs(gap) < 0.01
        ? { acc, ok: true, text: `היתרה ${moved(d)}, בדיוק כמו התנועות החדשות.` }
        : { acc, ok: false, text: `היתרה ${moved(d)}, והתנועות החדשות מסבירות רק ${signed(sumNew)}. פער של ${ils(gap)} (אולי תנועה שעוד לא הופיעה ברשימה).` });
    }
    if (acc === 'loan_mizrahi') {
      const paid = (bankDiff.osh_mizrahi ? bankDiff.osh_mizrahi.added : []).filter(t => LOAN_PAY.test(t.desc));
      if (d > 0 && paid.length) checks.push({ acc, ok: false, text: `פירעון של ${ils(paid[0].amount)} ירד מהעו״ש, אבל יתרת ההלוואה עוד לא ירדה (עלתה ב־${ils(d)} מריבית). כנראה תתעדכן בימים הקרובים.` });
      else if (d > 0) it.note = 'ריבית שנצברה';
      else it.note = 'פירעון';
    }
    if (acc === 'mmf_leumi' && d > 0 && d < prev.value * 0.002) it.note = 'תשואה של הקרן';
    if (acc === 'ibi') it.note = `שינוי של ${(d / prev.value * 100).toFixed(2)}% בשווי התיק`;
    if (acc === 'ibkr_trade' && out.usdAmounts && mem.usdAmounts && mem.usd && out.usd) {
      const dUsd = r2(out.usdAmounts.ibkr_trade - mem.usdAmounts.ibkr_trade);
      it.note = Math.abs(dUsd) < 0.01 ? `רק השער השתנה (${mem.usd.rate} ← ${out.usd.rate}). הדולרים לא זזו` : `${dUsd > 0 ? '+' : '−'}$${Math.abs(dUsd)}, והשער ${mem.usd.rate} ← ${out.usd.rate}`;
    }
    if (/^credit_/.test(acc) && cardDiff[acc]) {
      const next = out.chargeDate && out.chargeDate[acc];
      const x = cardDiff[acc], forNext = t => t.chargeDate === next;
      const add = r2(x.added.filter(forNext).reduce((s, t) => s + t.amount, 0) + x.changed.filter(forNext).reduce((s, t) => s + t.amount - t.prevAmount, 0) - x.gone.filter(forNext).reduce((s, t) => s + t.amount, 0));
      checks.push(Math.abs(add - d) < 0.01
        ? { acc, ok: true, text: `החיוב הקרוב ${d > 0 ? 'גדל' : 'קטן'} ב־${ils(d)}, בדיוק כמו העסקאות החדשות והמשתנות.` }
        : { acc, ok: false, text: `החיוב הקרוב ${d > 0 ? 'גדל' : 'קטן'} ב־${ils(d)}, אבל העסקאות החדשות לחיוב הזה הן ${ils(add)}.` });
    }
    items.push(it);
  }
  const counts = { new: items.filter(i => i.type === 'new').length, balance: items.filter(i => i.type === 'balance' && !i.first).length };
  const summary = !ok.length ? 'שום אתר לא נמשך הפעם.' : !items.length ? 'שום דבר לא השתנה מאז המשיכה הקודמת.'
    : [counts.balance ? `${counts.balance === 1 ? 'יתרה אחת השתנתה' : counts.balance + ' יתרות השתנו'}` : '', counts.new ? `${counts.new === 1 ? 'תנועה חדשה אחת' : counts.new + ' תנועות חדשות'}` : '', unchanged.length ? `${unchanged.length === 1 ? 'אחת' : unchanged.length} בלי שינוי` : ''].filter(Boolean).join(', ') + '.';
  return { at: out.at, prevAt, ok, errors: Object.keys(err), items, checks, unchanged, summary };
}

// מעדכן את הזיכרון במה שנמשך עכשיו. מה שלא נמשך (אתר שנכשל) נשאר כמו שהיה
export function remember(mem, out) {
  const m = JSON.parse(JSON.stringify(mem || {}));
  m.at = out.at;
  m.balances = m.balances || {}; m.bankTx = m.bankTx || {}; m.transactions = m.transactions || {};
  for (const [acc, v] of Object.entries(out.balances || {})) if (v != null) m.balances[acc] = { value: v, at: out.at };
  for (const [acc, b] of Object.entries(out.bankTx || {})) m.bankTx[acc] = { rows: b.rows, at: out.at };
  for (const [card, rows] of Object.entries(out.transactions || {})) m.transactions[card] = { rows, at: out.at };
  if (out.usdAmounts) m.usdAmounts = out.usdAmounts;
  if (out.usd) m.usd = out.usd;
  return m;
}

export function record(SUPPORT, out) {
  const MEM = path.join(SUPPORT, 'pull-memory.json'), JR = path.join(SUPPORT, 'journal.json');
  const mem = readJSON(MEM) || {};
  const entry = buildEntry(mem, out);
  const journal = readJSON(JR) || [];
  journal.push(entry);
  fs.writeFileSync(JR, JSON.stringify(journal.slice(-300)));
  fs.writeFileSync(MEM, JSON.stringify(remember(mem, out)));
  return entry;
}
