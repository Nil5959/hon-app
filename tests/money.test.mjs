// בדיקות לחישובי הכסף: node --test tests/
// טוענים את app/core.js כמו בדפדפן (window מדומה), ובודקים את המקרים ששברו בעבר
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const ctx = { window: {}, localStorage: { getItem: () => null, setItem() {} } };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(new URL('../app/core.js', import.meta.url), 'utf8'), ctx);
const H = ctx.window.Hon;
const { buildEntry, diffRows } = await import('../collector/journal.mjs');

const state = (bankTx = [], transactions = [], settings = {}) => ({
  accounts: [{ id: 'osh', name: 'עו"ש', type: 'checking' }], snapshots: [], transactions, bankTx: bankTx.map(t => ({ account: 'osh', pending: false, ...t })),
  rules: {}, notRecurring: [], yesRecurring: [], excluded: [], goals: [], catBudgets: {}, flowClass: {},
  settings: Object.assign({}, H.DEFAULT_SETTINGS, settings),
});
const addDays = (d, n) => { const x = new Date(d + 'T12:00'); x.setDate(x.getDate() + n); return H.iso(x); };

test('תקופה ו"חיוב": 9 בחודש שייך לתקופה הקודמת, 10 לחדשה; חיוב לפי chargeDate', () => {
  assert.equal(H.periodKey('2030-10-09'), '2030-09');
  assert.equal(H.periodKey('2030-10-10'), '2030-10');
  assert.equal(H.periodKey('2031-01-05'), '2030-12');
  assert.equal(H.chargeKey({ date: '2030-10-03', chargeDate: '2030-11-10' }), '2030-11');
  assert.equal(H.chargeKey({ date: '2030-10-21' }), '2030-10');
});

test('פירעון הלוואה בשני סדרי המילים הוא העברה פנימית, לא הוצאה', () => {
  const st = state();
  for (const desc of ['פירעון הלוואה בש"ח', 'הלוואה- פרעון', 'הטבת ריבית בהלוואה']) assert.equal(H.flowClass(st, { desc, amount: -800 }), 'internal', desc);
  assert.equal(H.flowClass(st, { desc: 'ב.הפועלים-ביט (י)', amount: -50 }), 'expense');
});

test('משכורת: רק מה שנכנס בין ה־5 ל־10, מאותו מקור שחוזר כל חודש', () => {
  const start = H.cycleStartOf(H.today()), m = start.slice(0, 7);
  const tx = [];
  for (let k = 3; k >= 0; k--) tx.push({ date: `${H.addMonths(m, -k)}-08`, desc: 'זיכוי - משכורת', amount: 10000 + k });
  tx.push({ date: `${m}-08`, desc: 'זיכוי מידי-אחר', amount: 2400 });           // אותו יום, מקור אחר
  tx.push({ date: `${H.addMonths(m, -1)}-26`, desc: 'זיכוי - משכורת', amount: 700 }); // אותו מקור, מחוץ לחלון
  const f = H.cashflow(state(tx));
  assert.equal(f.salary.desc, 'זיכוי - משכורת');
  assert.equal(f.incomeActual, 10000);
});

test('השבועי: מי שמוציא בדיוק בקצב השבועי עד הסוף, נשאר עם המטרה', () => {
  const start = H.cycleStartOf(H.today()), m = start.slice(0, 7);
  const tx = [0, 1, 2].map(k => ({ date: `${H.addMonths(m, -k)}-07`, desc: 'משכורת', amount: 12000 }));
  const f = H.cashflow(state(tx, [], { savingsGoal: 5000 }));
  const perDay = f.week.allowance / H.daysBetween(f.week.start, f.week.end);
  const end = f.incomeActual - f.fixedTotal - (f.spentVar - f.week.spent) - perDay * H.daysBetween(f.week.start, f.end);
  assert.ok(Math.abs(end - 5000) < 0.01, `נשאר ${end}`);
});

test('טווח עו"ש: החלפה מהתאריך הראשון שהבנק החזיר לא מוחקת יום שלא חזר', () => {
  const st = state([{ date: '2030-09-22', desc: 'הלוואה- פרעון', amount: -809.5 }, { date: '2030-09-25', desc: 'x', amount: -10 }]);
  const rows = [{ date: '2030-09-23', desc: 'y', amount: -5 }, { date: '2030-09-25', desc: 'x', amount: -10 }];
  H.importBankTx(st, 'osh', rows.map(r => r.date).sort()[0], rows);
  assert.ok(st.bankTx.some(t => t.date === '2030-09-22'), '22.9 נשאר');
  assert.equal(st.bankTx.filter(t => t.date === '2030-09-25').length, 1);
});

test('יומן: שם שהשתנה מזוהה כאותה תנועה, ושינוי היתרה מוצלב', () => {
  const prev = [{ date: '2030-10-20', desc: 'a', amount: -1 }, { date: '2030-10-21', desc: 'הפקדת מזומן לסניף זר', amount: 6400 }];
  const cur = [{ date: '2030-10-20', desc: 'a', amount: -1 }, { date: '2030-10-21', desc: 'ה.מזומן-ע.שירות 011(י)', amount: 6400 }, { date: '2030-10-21', desc: 'פירעון הלוואה בש"ח', amount: -806.57 }];
  const d = diffRows(prev, cur, t => t.desc);
  assert.equal(d.renamed.length, 1);
  assert.equal(d.added.length, 1);
  assert.equal(d.gone.length, 0);
  const mem = { at: 'a', balances: { osh_mizrahi: { value: 1000 } }, bankTx: { osh_mizrahi: { rows: prev } } };
  const e = buildEntry(mem, { at: 'b', balances: { osh_mizrahi: 193.43 }, bankTx: { osh_mizrahi: { rows: cur } }, errors: {} });
  assert.ok(e.checks.find(c => c.acc === 'osh_mizrahi').ok, 'היתרה מוסברת בתנועות');
});

test('טיול גדול: לפי מדינה וקטגוריה, בלי הקבועות שבארץ', () => {
  const s = { settings: { bigTrip: { from: '2030-12-22' } }, rules: {}, yesRecurring: [], bigTripOut: [], bankTx: [
    { date: '2030-12-26', desc: 'משיכת מזומן חו"ל', amount: -320 }, { date: '2030-12-26', desc: 'משכורת', amount: 9000 }],
    transactions: [
      { id: 'x1', date: '2030-12-24', merchant: 'GRAB TAXI BANGKOK', amount: 45, currency: 'THB', originalAmount: 500, category: 'travel' },
      { id: 'x2', date: '2030-12-24', merchant: 'LUB D HOSTEL', amount: 120, currency: 'THB', originalAmount: 1300, category: 'travel' },
      { id: 'x3', date: '2030-12-25', merchant: '7-ELEVEN', amount: 15, currency: 'THB', originalAmount: 160, category: 'travel' },
      { id: 'x4', date: '2030-12-25', merchant: 'ביטוח לאומי הוראות ק', amount: 959, currency: 'ILS', category: 'gov' },
      { id: 'x5', date: '2030-12-20', merchant: 'לפני הטיול', amount: 100, currency: 'ILS', category: 'other' },
      { id: 'x9', date: '2030-12-25', merchant: 'הוצא מהטיול', amount: 70, currency: 'THB', category: 'travel' },
      { id: 'x6', date: '2031-01-05', merchant: 'HANOI CAFE', amount: 30, currency: 'VND', originalAmount: 200000, category: 'travel' },
    ] };
  // × עובד לפי מפתח קבוע (לא לפי id), כדי שיתאים גם בטלפון שבונה את העסקאות מחדש
  s.bigTripOut = [H.bigTrip(s).list.find(x => x.name === 'הוצא מהטיול').id];
  const t = H.bigTrip(s);
  assert.equal(t.list.length, 5);
  assert.equal(t.total, 45 + 120 + 15 + 320 + 30);
  assert.equal(JSON.stringify(t.byCountry.map(c => [c.label, c.total])), JSON.stringify([['בשקלים', 320], ['תאילנד', 180], ['וייטנאם', 30]]));
  assert.equal(t.byCat.map(c => c.key + ':' + c.total).sort().join(','), 'cash:320,food:45,move:45,stay:120');
});

test('טיול גדול: החזר מקזז, ועסקה בלי מילה מוכרת היא "אחר" ולא תחבורה', () => {
  const s = { settings: { bigTrip: { from: '2030-12-22' } }, rules: {}, yesRecurring: [], bigTripOut: [], bankTx: [], transactions: [
    { id: 'a', date: '2030-12-24', merchant: '12GO ASIA', amount: 300, currency: 'THB', originalAmount: 3000, category: 'travel' },
    { id: 'b', date: '2030-12-27', merchant: '12GO ASIA', amount: -300, currency: 'THB', originalAmount: -3000, category: 'travel' },
    { id: 'c', date: '2030-12-25', merchant: 'UNIQLO C FESTIVAL', amount: 200, currency: 'THB', originalAmount: 2000, category: 'travel' },
    { id: 'd', date: '2030-12-25', merchant: '7 11 SUKHUMVIT 12', amount: 20, currency: 'THB', originalAmount: 200, category: 'travel' },
  ] };
  const t = H.bigTrip(s);
  assert.equal(t.total, 220);
  assert.equal(t.byCat.map(c => c.key + ':' + c.total).sort().join(','), 'food:20,move:0,other:200');
});

test('טיול גדול: תקציב יומי ופריסה של לינה על כמה ימים', () => {
  const s = { settings: { bigTrip: { from: '2030-12-22', daily: 300 } }, rules: {}, yesRecurring: [], bigTripOut: [], bankTx: [], transactions: [
    { id: 'h', date: '2030-12-22', merchant: 'LUB D HOSTEL', amount: 600, currency: 'THB', originalAmount: 6000, category: 'travel' },
    { id: 'f', date: '2030-12-23', merchant: '7 11 SILOM', amount: 50, currency: 'THB', originalAmount: 500, category: 'travel' },
  ] };
  const hostel = H.bigTrip(s).list.find(x => x.name === 'LUB D HOSTEL');
  s.settings.bigTrip.spread = { [hostel.id]: 3 };   // שלושה לילות
  const t = H.bigTrip(s, '2030-12-23');
  const byDay = Object.fromEntries(t.byDay.map(d => [d.date, d.amount]));
  assert.equal(byDay['2030-12-22'], 200);
  assert.equal(byDay['2030-12-23'], 250);
  assert.equal(t.budget.todaySpent, 250);
  assert.equal(t.budget.leftToday, 50);
  assert.equal(t.budget.balance, 600 - 450);
});

test('טיול גדול: הוצאה מלפני היציאה, הוצאה ידנית עם חלק שלי, וחיוב בכרטיס שמחליף אותה', () => {
  const bit = { id: 'b', date: '2030-11-28', merchant: 'העברה בBIT', amount: 300, currency: 'ILS', category: 'transfers' };
  const s = { settings: { bigTrip: { from: '2030-12-22', manual: [
    { id: 'm1', date: '2031-01-04', name: 'Airbnb', amount: 2400, share: 0.25, match: 'airbnb', cat: 'stay', spread: 7 },
    { id: 'm2', date: '2030-11-21', name: 'טיסה', amount: 2300, cat: 'move', paid: true },
    { id: 'm3', name: 'מקדמה למלון', amount: 300, cat: 'stay', txId: 'c|' + `${bit.date}|${H.merchantKey(bit.merchant)}|30000|` },
  ] } }, rules: {}, yesRecurring: [], bigTripOut: [], bankTx: [], transactions: [bit] };
  let t = H.bigTrip(s, '2030-12-07');
  assert.equal(t.list.length, 3);   // ביט (העברה, אבל סומן לטיול), טיסה, Airbnb
  assert.equal(t.list.find(x => x.id.startsWith('c|')).cat, 'stay');
  // החברים החזירו 100 מתוך ה־300: נשאר 200
  s.settings.bigTrip.manual[2].back = 100;
  assert.equal(H.bigTrip(s, '2030-12-07').list.find(x => x.id.startsWith('c|')).amount, 200);
  delete s.settings.bigTrip.manual[2].back;
  assert.equal(t.list.find(x => x.id === 'm1').amount, 600);
  assert.equal(t.total, 300 + 2300 + 600);
  assert.equal(t.prepaid, 2600);
  assert.equal(t.pending, 600);
  // החיוב האמיתי מגיע ב־22.12: מחליף את הידנית, נשאר ¼ ונפרס על 7 ימים מ־4.1
  s.transactions.push({ id: 'a', date: '2030-12-22', merchant: 'AIRBNB * HMQBZ', amount: 2400.4, currency: 'ILS', category: 'travel' });
  t = H.bigTrip(s, '2031-01-11');
  const air = t.list.filter(x => /airbnb/i.test(x.name));
  assert.equal(air.length, 1);
  assert.equal(air[0].amount, 600.1);
  assert.equal(air[0].pending, undefined);
  assert.equal(Object.fromEntries(t.byDay.map(d => [d.date, d.amount]))['2031-01-04'], Math.round(600.1 / 7 * 100) / 100);
});

test('טיול גדול: משיכות מזומן בכספומט בתאילנד, וכל כמה ימים מושכים', () => {
  const s = { settings: { bigTrip: { from: '2030-12-22' } }, rules: {}, yesRecurring: [], bigTripOut: [], bankTx: [], transactions: [
    { id: 'a', date: '2030-12-23', merchant: 'KRUNGSRI ATM BANGKOK', amount: 550, currency: 'THB', originalAmount: 5220, category: 'travel' },
    { id: 'b', date: '2030-12-27', merchant: 'KASIKORNBANK PAI', amount: 550, currency: 'THB', originalAmount: 5220, category: 'travel' },
    { id: 'c', date: '2031-01-03', merchant: 'SCB ATM', amount: 300, currency: 'THB', originalAmount: 2720, category: 'travel' },
    { id: 'd', date: '2030-12-24', merchant: '7 11 PAI', amount: 40, currency: 'THB', originalAmount: 400, category: 'travel' },
  ] };
  const c = H.bigTrip(s, '2031-01-05').cash;
  assert.equal(c.count, 3);
  assert.equal(c.total, 1400);
  assert.equal(c.every, 6);        // 4 ו־7 ימים
  assert.equal(c.lastAgo, 2);
  assert.equal(c.list[0].gap, 7);  // החדשה ראשונה
});

test('טיול: מדינה שבחרת גוברת על מה שנקבע מראש', () => {
  const s = { settings: { bigTrip: { from: '2031-03-22', country: { 'm-fly': 'כללי' },
    manual: [{ id: 'm-fly', date: '2031-03-21', name: 'טיסה', amount: 2000, cat: 'move', country: 'תאילנד', paid: true }] } },
    rules: {}, yesRecurring: [], bigTripOut: [], bankTx: [], transactions: [] };
  const t = H.bigTrip(s, '2031-03-25');
  assert.equal(t.countryOf(t.list[0]), 'כללי');
  assert.equal(t.byCountry.map(c => c.label).join(), 'כללי');
});

test('טיול: מסלול, שאלות, וביט מהעו"ש רק אחרי "כן"', () => {
  const s = { settings: { bigTrip: { from: '2031-03-22', legs: [{ country: 'תאילנד', from: '2031-03-22', to: '2031-03-31' }, { country: 'וייטנאם', from: '2031-04-01' }] } },
    rules: {}, yesRecurring: [], bigTripOut: [], transactions: [
      { id: 'a', date: '2031-04-02', merchant: 'AGODA', amount: 300, currency: 'ILS', category: 'travel' },
      { id: 'b', date: '2031-03-25', merchant: 'משהו בארץ', amount: 80, currency: 'ILS', category: 'other' }],
    bankTx: [{ date: '2031-03-26', desc: 'העברה בביט', amount: -150 }] };
  let t = H.bigTrip(s, '2031-04-03');
  assert.equal(t.countryOf(t.list.find(x => x.name === 'AGODA')), 'וייטנאם');
  assert.equal(t.countryOf(t.list.find(x => x.name === 'משהו בארץ')), 'תאילנד');
  assert.equal(t.ask.length, 2);
  assert.equal(t.total, 380);
  assert.equal(t.legs[0].planned, 10);
  assert.equal(t.legs[1].been, 3);
  const bit = t.ask.find(x => x.src === 'bank');
  s.settings.bigTrip.sure = { [bit.id]: 1 };
  t = H.bigTrip(s, '2031-04-03');
  assert.equal(t.total, 530);
  assert.equal(t.ask.length, 1);
});

test('הטבה בהלוואה: רק שקלים בכרטיס של הבנק, בחודש הזה', () => {
  const s = { settings: { loanPerk: { card: 'bank_card', min: 2000 } }, bankTx: [], transactions: [
    { date: '2031-03-02', merchant: 'א', amount: 1500, card: 'bank_card' },
    { date: '2031-03-05', merchant: 'ב', amount: 900, card: 'bank_card', currency: 'THB' },
    { date: '2031-03-06', merchant: 'ג', amount: 400, card: 'other_card' },
    { date: '2031-02-27', merchant: 'ד', amount: 700, card: 'bank_card' }] };
  const p = H.loanPerk(s, '2031-03-20');
  assert.equal(p.spent, 1500);
  assert.equal(p.left, 500);
  assert.equal(p.done, false);
  assert.equal(p.daysLeft, 11);
});

test('טיול: תשלום במזומן לא נספר פעמיים עם המשיכה', () => {
  const s = { settings: { bigTrip: { from: '2031-03-22', manual: [{ id: 'm-h', date: '2031-03-23', name: 'מלון', amount: 250, cat: 'stay', paid: true, cash: true }] } },
    rules: {}, yesRecurring: [], bigTripOut: [], bankTx: [], transactions: [] };
  assert.equal(H.bigTrip(s, '2031-03-24').total, 250);   // עוד לא משכת: המלון נספר
  s.transactions.push({ id: 'a', date: '2031-03-23', merchant: 'KRUNGSRI ATM', amount: 1000, currency: 'THB', originalAmount: 10000, category: 'travel' });
  const t = H.bigTrip(s, '2031-03-24');
  assert.equal(t.total, 1000);   // המשיכה כוללת את המלון
  assert.equal(t.cash.total, 1000);
});

test('טיול: משיכה לפי מדינה, שער, ועמלה בנפרד', () => {
  const s = { settings: { bigTrip: { from: '2031-03-22', legs: [{ country: 'וייטנאם', from: '2031-03-25' }] } }, rules: {}, yesRecurring: [], bigTripOut: [], transactions: [
    { id: 'a', date: '2031-03-23', merchant: 'KRUNGSRI ATM', amount: 1100, currency: 'THB', originalAmount: 10220, category: 'travel' },
    { id: 'b', date: '2031-03-23', merchant: 'עמלת משיכת מזומן', amount: 15, currency: 'ILS', category: 'travel' }],
    bankTx: [{ date: '2031-03-26', desc: 'משיכת מזומן חו"ל', amount: -400 }] };
  const c = H.bigTrip(s, '2031-03-27').cash;
  assert.equal(c.count, 2);
  assert.equal(c.fees, 15);
  assert.equal(c.byCountry.map(g => g.country).join(), 'תאילנד,וייטנאם');
  assert.ok(Math.abs(c.list.find(x => x.cur === 'THB').rate - 1100 / 10220) < 1e-9);
});

test('טיול: הכסף לטיול לפי יתרת הקרן ביום היציאה', () => {
  const s = { settings: { bigTrip: { from: '2031-03-22', fund: 'mmf', manual: [{ id: 'm1', date: '2031-03-21', name: 'טיסה', amount: 3000, cat: 'move', paid: true }] } },
    rules: {}, yesRecurring: [], bigTripOut: [], bankTx: [], transactions: [],
    snapshots: [{ date: '2031-03-20', values: { mmf: 80000 } }, { date: '2031-03-25', values: { mmf: 60000 } }] };
  const p = H.bigTrip(s, '2031-03-26').pot;
  assert.equal(p.total, 80000);   // לא 60,000: מה שנמשך מהקרן בטיול לא מקטין את הסכום
  assert.equal(p.left, 77000);
  assert.ok(Math.abs(p.pct - 3.75) < 1e-9);
});

test('טיול: מזומן מהבית נפרס עד המשיכה הבאה, והמשיכה האחרונה עד היום', () => {
  const s = { settings: { bigTrip: { from: '2031-03-22', manual: [{ id: 'm-cash-home', date: '2031-03-22', name: 'מזומן מהבית', amount: 8000, cat: 'cash', country: 'תאילנד', paid: true }] } },
    transactions: [{ id: 'a', date: '2031-03-26', merchant: 'ATM KRUNGSRI', amount: 1000, currency: 'THB', originalAmount: 10000, card: 'x' }], bankTx: [], snapshots: [], rules: {} };
  const t = H.bigTrip(s, '2031-03-28');
  const by = Object.fromEntries(t.byDay.map(d => [d.date, d.amount]));
  assert.equal(by['2031-03-22'], 2000);
  assert.equal(by['2031-03-25'], 2000);
  assert.equal(by['2031-03-26'], 333.33);
  assert.equal(t.cash.total, 9000);
  assert.equal(t.cash.byCountry.length, 1);
});
