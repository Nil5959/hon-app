// אוסף את הנתונים מהבנקים בלי ספארי ובלי לחיצות: דפדפן נסתר מתחבר לבד ומחזיר JSON.
// הסיסמאות נקראות מ־Keychain של המק (נשמרו מהדשבורד: הגדרות ← חיבור לבנקים) ולא נכתבות לשום קובץ או לוג.
// הרצה: node collect.mjs [--only mizrahi|isracard] [--skip migdal,ibkr] [--force] [--show]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer';
import { createRequire } from 'node:module';
import { createScraper } from 'israeli-bank-scrapers';
import { record } from './journal.mjs';
import * as Status from './status.mjs';

// הספרייה מושכת את חודשי ישראכרט אחד אחרי השני (runSerial, משמש רק שם). מריצים אותם במקביל: חוסך כ־8 שניות.
createRequire(import.meta.url)('israeli-bank-scrapers/lib/helpers/waiting.js').runSerial = actions => Promise.all(actions.map(a => a()));

const SUPPORT = path.join(os.homedir(), 'Library/Application Support/Hon');
// Chrome לבדיקות שהותקן לצד התוכנה (arm64 או x64). אין? puppeteer משתמש בזה שהוא הוריד בהתקנה
const CHROME = ['arm64', 'x64'].map(a => path.join(SUPPORT, `chrome/chrome-mac-${a}/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`)).find(f => fs.existsSync(f));
// האתרים (app/sites.js, אותו קובץ שהדשבורד וה־serve.py קוראים) והגדרות אישיות (config.json, מחוץ לקוד)
const readJSON = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };
const SITES = (() => { const t = fs.readFileSync(path.join(SUPPORT, 'app/sites.js'), 'utf8'); return JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); })();
const CONFIG = readJSON(path.join(SUPPORT, 'config.json')) || {};
// כרטיס ← חשבון בדשבורד: config.cards (למשל {"1234": "credit_isracard"}). בלי הגדרה: כל כרטיס נכנס כ־card_<אתר>_<4 ספרות>.
// config.onlyCards: רק הכרטיסים שב־cards
const CARDS = CONFIG.cards || {};

const args = process.argv.slice(2);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
// --skip migdal,ibkr: המשיכה היומית ברקע מדלגת על אתרים שצריכים קוד או אישור בטלפון
const skip = args.includes('--skip') ? args[args.indexOf('--skip') + 1].split(',') : [];
const show = args.includes('--show');
// --auto: המשיכה האוטומטית (כל חצי שעה). מדלגת על אתר שמחכה למשתמש, שנחסם היום או שנכשל לפני רגע (status.mjs)
const auto = args.includes('--auto');
// --shots <dir>: צילום מסך אחרי כל שלב, כדי לראות איפה נתקע
const shots = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : null;
// כמה ימים אחורה למשוך תנועות עו"ש במזרחי (בפעם הראשונה הדשבורד מבקש שנה; הבנק נותן בערך חצי שנה)
const mizrahiDays = args.includes('--mizrahi-days') ? Number(args[args.indexOf('--mizrahi-days') + 1]) || 30 : 30;

// כל שלב נכתב לקובץ התקדמות (הדשבורד מציג אותו בזמן אמת) ול־stderr
const PROGRESS = path.join(SUPPORT, 'progress.json');
const steps = [];
// מצב מקוצר לכל בנק, לחלון המשיכה: run / ok / err + שניות
const banks = {};
const saveProgress = running => fs.writeFileSync(PROGRESS, JSON.stringify({ running, banks, steps }));
const t0 = Date.now();
function step(bank, text, status = 'run') {
  // השלב הקודם של אותו בנק הסתיים (הבנקים רצים במקביל, אז השלבים שלהם משתלבים)
  const prev = [...steps].reverse().find(x => x.bank === bank);
  if (prev && prev.status === 'run') prev.status = status === 'err' ? 'err' : 'ok';
  steps.push({ bank, text, status, t: Math.round((Date.now() - t0) / 100) / 10 });
  saveProgress(true);
  process.stderr.write(`[${steps[steps.length - 1].t}s] ${bank}: ${text}\n`);
}
let shotN = 0;
async function shot(page, name) {
  if (!shots || !page) return;
  fs.mkdirSync(shots, { recursive: true });
  await page.screenshot({ path: path.join(shots, `${String(++shotN).padStart(2, '0')}-${name}.png`) }).catch(() => {});
}

function keychain(service, field) {
  try {
    return execFileSync('/usr/bin/security', ['find-generic-password', '-s', service, '-a', field, '-w'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().replace(/\n$/, '');
  } catch (e) {
    throw new Error('חסרים פרטי כניסה. הגדרות ← חיבור לבנקים');
  }
}

const monthsAgo = n => { const d = new Date(); d.setMonth(d.getMonth() - n); return d; };
const firstOfMonth = () => { const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); return d; };
// תאריך מקומי (ישראל). הספרייה מחזירה ISO ב־UTC, ו־slice היה מזיז את היום אחורה.
const day = iso => new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Asia/Jerusalem' });
const parseNum = t => {
  const neg = /[-−]/.test(t);
  const n = parseFloat(String(t).replace(/[^\d.]/g, ''));
  return isFinite(n) ? (neg ? -n : n) : null;
};

// לחיצה אמיתית על אלמנט גלוי עם הטקסט הזה, גם בתוך iframe. מחכה עד שיופיע. optional: לא נכשל אם לא הופיע.
async function clickText(page, text, { timeout = 15000, optional = false, exact = true } = {}) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    for (const frame of page.frames()) {
      // מסגרת יכולה להיעלם באמצע (העמוד מחליף iframe) — מדלגים עליה ומנסים שוב בסיבוב הבא
      if (frame.detached) continue;
      try {
      const h = await frame.evaluateHandle((text, exact) => {
        const norm = t => (t || '').replace(/\s+/g, ' ').trim();
        const c = [...document.querySelectorAll('a, button, li, span, div, h1, h2, h3, h4, p, label')]
          .filter(e => exact ? norm(e.innerText) === text : norm(e.innerText).includes(text) && norm(e.innerText).length < text.length + 30)
          .filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
        // הכי קטן = הכי ספציפי (הטקסט עצמו ולא קופסה שעוטפת אותו)
        c.sort((a, b) => { const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(); return ra.width * ra.height - rb.width * rb.height; });
        return c[0] || null;
      }, text, exact).catch(() => null);
      const el = h && h.asElement();
      if (el) { await el.click(); return true; }
      } catch (e) { /* frame detached — ננסה שוב */ }
    }
    await new Promise(r => setTimeout(r, 400));
  }
  if (optional) return false;
  throw new Error(`לא נמצא "${text}"`);
}

async function mizrahi(browser, out) {
  step('מזרחי', 'מתחבר…');
  // הספרייה סוגרת את העמוד בסוף. משאירים אותו פתוח (ומחוברים) כדי ללחוץ בו על "שוק ההון".
  let page = null;
  const scraper = createScraper({
    companyId: 'mizrahi', browser, skipCloseBrowser: true, startDate: new Date(Date.now() - mizrahiDays * 864e5),
    preparePage: async p => { page = p; p.close = async () => {}; },
  });
  const r = await scraper.scrape({ username: keychain('hon.mizrahi', 'username'), password: keychain('hon.mizrahi', 'password') });
  if (!r.success) {
    // סיסמה שגויה: הספרייה מחכה לכתובת אחרת ומדווחת TIMEOUT. הבנק כותב "פרטי ההזדהות שהזנת שגויים" (16.11.2026).
    // INVALID_PASSWORD עוצר את המשיכה האוטומטית לפני שהבנק חוסם את החשבון
    const txt = page ? await page.evaluate(() => document.body.innerText).catch(() => '') : '';
    if (/פרטי ההזדהות שהזנת שגויים/.test(txt)) throw new Error('INVALID_PASSWORD: פרטי הכניסה למזרחי שגויים. בודקים את הסיסמה ומעדכנים בהגדרות');
    throw new Error(`${r.errorType}${r.errorMessage ? ': ' + r.errorMessage : ''}`);
  }
  const acc = r.accounts && r.accounts[0];
  if (acc && acc.balance != null) out.balances.osh_mizrahi = acc.balance;
  // תנועות העו"ש (כולל עתידיות, כמו חיוב ישראכרט ב־10, ופירעון ההלוואה ב־22)
  if (acc) {
    const rows = acc.txns.map(t => ({
      date: day(t.date), desc: (t.description || '').trim(), amount: Math.round(t.chargedAmount * 100) / 100,
      pending: t.status === 'pending', memo: (t.memo || '').trim() || null,
    }));
    // from = היום הראשון שהבנק באמת החזיר (ביקשנו מ־22.9 והוא החזיר מ־23.9). מי שמחליף את הטווח לא ימחק יום שלא חזר
    const asked = day(new Date(Date.now() - mizrahiDays * 864e5));
    out.bankTx = { osh_mizrahi: { from: rows.length ? rows.map(r => r.date).sort()[0] : asked, rows } };
  }
  step('מזרחי', `נכנסתי. עו"ש ${acc && acc.balance}, ${acc ? acc.txns.length : 0} תנועות`);
  await shot(page, 'mizrahi-after-login');

  // "ריכוז יתרות" (עובר ושב): עמוד אחד עם עו"ש, תיק ני"ע (= הקרן הכספית) והלוואות שקליות
  await page.setViewport({ width: 1440, height: 1000 });
  // שני ניסיונות: לפעמים העמוד מחליף iframe באמצע ("detached Frame")
  let text = '';
  for (let attempt = 1; attempt <= 2 && !/אשראי הלוואות|סה"כ חבויות/.test(text); attempt++) {
    try {
      await clickText(page, 'ריכוז יתרות', { timeout: 15000 });
      step('מזרחי', attempt === 1 ? 'פתחתי "ריכוז יתרות"…' : 'ניסיון שני ל"ריכוז יתרות"…');
      const end = Date.now() + 30000;
      while (Date.now() < end && !/אשראי הלוואות|סה"כ חבויות/.test(text)) {
        await new Promise(r => setTimeout(r, 700));
        let frames = [];
        try { frames = page.frames(); } catch (e) { /* ignore */ }
        for (const f of frames) {
          try {
            if (f.detached) continue;
            const t = await f.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
            if (/יתרות מעודכנות/.test(t)) text = t;
          } catch (e) { /* frame detached — ננסה בסיבוב הבא */ }
        }
      }
    } catch (e) {
      if (attempt === 2) throw e;
      await new Promise(r => setTimeout(r, 1500));
    }
  }
  await shot(page, 'mizrahi-rikuz');
  if (!text) throw new Error('"ריכוז יתרות" לא נטען');
  const grab = re => { const m = text.match(re); return m ? parseFloat(m[1].replace(/,/g, '')) : null; };
  const osh = grab(/עו"ש יתרה \+?זיכוי להיום:\s*(-?[\d,]+\.?\d*)/);
  const tik = grab(/תיק ני"ע \(סחירים\):\s*(-?[\d,]+\.?\d*)/);
  const loan = grab(/אשראי הלוואות ש[י]?קליות:\s*(-?[\d,]+\.?\d*)/);
  if (osh != null) out.balances.osh_mizrahi = osh;
  if (tik != null) out.balances.mmf_leumi = tik;
  if (loan != null) out.balances.loan_mizrahi = Math.abs(loan);
  const missing = [osh == null && 'עו"ש', tik == null && 'תיק ני"ע', loan == null && 'הלוואות'].filter(Boolean);
  step('מזרחי', `עו"ש ${osh}, תיק ני"ע ${tik}, הלוואה ${loan}`, missing.length ? 'err' : 'ok');
  if (missing.length) throw new Error('חסר ב"ריכוז יתרות": ' + missing.join(', '));
}

async function isracard(browser, out) {
  // --isracard-file: העסקאות כבר נקראו מהאתר בדפדפן שהמשתמש נכנס אליו בעצמו (כשישראכרט חוסמים את הכניסה האוטומטית).
  // אותו מבנה שהספרייה מחזירה: [{accountNumber, txns}]
  if (args.includes('--isracard-file')) {
    const accounts = JSON.parse(fs.readFileSync(args[args.indexOf('--isracard-file') + 1], 'utf8'));
    step('ישראכרט', `מהדפדפן שלך. ${accounts.length} כרטיסים`);
    return takeCards(out, 'isracard', accounts);
  }
  step('ישראכרט', 'מתחבר ומושך עסקאות…');
  // בלי "מידע נוסף" לכל עסקה: זה מה שלקח דקות. מספיק לנו תאריך, בית עסק וסכום.
  const scraper = createScraper({
    // רק שני חודשי חיוב: החודש הנוכחי (החיוב הקודם, 10.10) והבא (החיוב הקרוב, 10.11). כל חודש לוקח כ־8 שניות.
    // בלי סינון לפי תאריך, אחרת נופלות עסקאות מספטמבר שחויבו ב־10.10.
    companyId: 'isracard', browser, skipCloseBrowser: true, startDate: firstOfMonth(), futureMonthsToScrape: 1,
    outputData: { enableTransactionsFilterByDate: false },
    optInFeatures: ['isracard-amex:skipAdditionalTransactionInformation'],
    // בסוף הספרייה פותחת את "הכרטיסים שלי" כדי לקרוא יתרות (6 שניות). אנחנו מחשבים את החיוב מהעסקאות,
    // אז מדלגים: הספרייה תופסת את הכישלון וממשיכה בלי היתרות האלה.
    preparePage: async p => {
      const goto = p.goto.bind(p);
      p.goto = (url, o) => /personalarea\/cardlist/i.test(url) ? Promise.reject(new Error('skipped')) : goto(url, o);
    },
  });
  const r = await scraper.scrape({
    id: keychain('hon.isracard', 'id'), card6Digits: keychain('hon.isracard', 'card6Digits'), password: keychain('hon.isracard', 'password'),
  });
  // ישראכרט מאחורי Cloudflare. כשהוא חוסם דפדפן אוטומטי (403) לא עוקפים: משאירים את הנתונים הקודמים ומנסים במשיכה הבאה
  if (!r.success && /status code: 403/.test(r.errorMessage || '')) throw new Error('ישראכרט חסמו זמנית את המשיכה האוטומטית (הגנת Cloudflare). הנתונים הקודמים נשארים, וננסה שוב במשיכה הבאה. אם זה נמשך יותר מיום, אפשר לייבא קובץ אקסל מהאתר שלהם.');
  if (!r.success) throw new Error(`${r.errorType}${r.errorMessage ? ': ' + r.errorMessage : ''}`);
  step('ישראכרט', `נכנסתי. ${(r.accounts || []).length} כרטיסים`);
  takeCards(out, 'isracard', r.accounts || []);
}

// כרטיסי אשראי (ישראכרט, מקס, כאל, אמקס): חיוב בתאריך הקבוע של כל כרטיס. עסקה שמחויבת בתאריך אחר היא "מיידית"
function takeCards(out, siteId, accounts) {
  const today = day(new Date());
  for (const acc of accounts) {
    // onlyCards: true (כל האתרים) או רשימת אתרים, למשל ["isracard"]: שם רק הכרטיסים שב־cards
    const onlyHere = Array.isArray(CONFIG.onlyCards) ? CONFIG.onlyCards.includes(siteId) : CONFIG.onlyCards;
    const id = CARDS[acc.accountNumber] || (onlyHere ? null : `card_${siteId}_${acc.accountNumber}`);
    if (!id) { out.skipped.push(acc.accountNumber); continue; }
    if (!CARDS[acc.accountNumber]) out.meta[id] = { name: `${SITES[siteId].name} ${acc.accountNumber}`, platform: SITES[siteId].name, type: 'credit', src: siteId };
    // ישראכרט מחייב פעם בחודש (אצלנו: ב־10). עסקה שמחויבת בתאריך אחר היא "עסקה מיידית":
    // היא כבר ירדה מהעו"ש ביום שלה, ולא נכנסת לחיוב החודשי.
    const ld = t => day(t.processedDate);
    const domCount = {};
    for (const t of acc.txns) domCount[ld(t).slice(8)] = (domCount[ld(t).slice(8)] || 0) + 1;
    const dom = Object.entries(domCount).sort((a, b) => b[1] - a[1])[0]?.[0];
    const regular = t => ld(t).slice(8) === dom;
    const regDates = [...new Set(acc.txns.filter(regular).map(ld))].sort();
    const next = regDates.find(d => d >= today);
    const prev = regDates.filter(d => d < today).pop();
    const upcoming = acc.txns.filter(t => ld(t) === next);
    out.balances[id] = Math.round(-upcoming.reduce((s, t) => s + t.chargedAmount, 0) * 100) / 100;
    out.chargeDate[id] = next || null;
    const total = list => Math.round(-list.reduce((s, t) => s + t.chargedAmount, 0) * 100) / 100;
    const prevList = acc.txns.filter(t => ld(t) === prev);
    const immediate = acc.txns.filter(t => !regular(t));
    (out.cycles = out.cycles || {})[id] = {
      prev: prev ? { date: prev, total: total(prevList), count: prevList.length } : null,
      next: next ? { date: next, total: out.balances[id], count: upcoming.length } : null,
      immediate: { total: total(immediate), count: immediate.length },
    };
    step(SITES[siteId].name, `כרטיס ${acc.accountNumber}: ב־${next} ${out.balances[id]} ₪ (${upcoming.length}), מיידיות ${immediate.length}`);
    // תנועות לניתוח: החיוב הקודם, הקרוב, והמיידיות — אותן תנועות שיש בקובצי האקסל
    out.transactions[id] = [...prevList, ...upcoming, ...immediate].map(t => ({
      date: day(t.date), merchant: t.description, amount: -t.chargedAmount,
      installment: t.installments ? { n: t.installments.number, of: t.installments.total } : null,
      chargeDate: ld(t), immediate: !regular(t),
      currency: t.originalCurrency === '₪' ? 'ILS' : t.originalCurrency, originalAmount: -t.originalAmount,
      memo: (t.memo || '').trim() || null,
    }));
  }
}

// IBI (ספארק): ת.ז + סיסמה. האתר בנוי מרכיבים עם Shadow DOM, לכן לוחצים לפי טקסט עם ::-p-text
async function ibi(browser, out) {
  step('IBI', 'מתחבר…');
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto('https://sparkibi.ordernet.co.il/#/auth', { waitUntil: 'networkidle2', timeout: 45000 });
  // בין 03:00 ל־08:30 האתר מעביר לדף "מחוץ לשעות העבודה" (17.11.2026). לא תקלה ולא נספר כניסיון
  if (/maintenance\.ordernet/.test(page.url())) throw new Error('SITE_CLOSED: האתר של IBI סגור עכשיו (פתוח 08:30–03:00)');
  await page.type('#username', keychain('hon.ibi', 'id'));
  await page.type('#password', keychain('hon.ibi', 'password'));
  await page.click('#start-login');
  try {
    // חלון "פרטי התחברות" אחרי הכניסה
    await page.locator('::-p-text(כניסה למערכת)').setTimeout(20000).click();
    step('IBI', 'נכנסתי');
    await page.locator('::-p-text(החשבון שלי)').setTimeout(10000).click();
    await page.waitForFunction(() => /שווי נוכחי בש"ח\s*[\d,]+\.\d/.test(document.body.innerText), { timeout: 30000 });
  } catch (e) {
    // צילום וטקסט של המסך שבו נתקע, לאבחון (נמחקים אחרי משיכה שמצליחה)
    await page.screenshot({ path: path.join(SUPPORT, 'debug-ibi.png') }).catch(() => {});
    const txt = await page.evaluate(() => document.body.innerText).catch(() => '');
    fs.writeFileSync(path.join(SUPPORT, 'debug-ibi.txt'), page.url() + '\n' + txt, { mode: 0o600 });
    // 16.11.2026: IBI עבר ל־auth.ibi.co.il, והסיסמה פגה ("Your password has expired")
    if (/\/reset|password has expired|סיסמה.{0,20}פג/i.test(page.url() + txt)) throw new Error('CHANGE_PASSWORD');
    // 6.12.2026: הכניסה עברה ל־auth.ibi.co.il. פרטים שגויים: "Invalid user / password". עוצרים, כדי שהחשבון לא יינעל
    if (/Invalid user \/ password|שם משתמש או סיסמה שגויים/i.test(txt)) throw new Error('INVALID_PASSWORD: פרטי הכניסה ל־IBI שגויים. בודקים שם משתמש וסיסמה ומעדכנים בהגדרות');
    throw e;
  }
  await shot(page, 'ibi-account');
  const m = (await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '))).match(/שווי נוכחי בש"ח\s*(-?[\d,]+\.?\d*)/);
  out.balances.ibi = parseFloat(m[1].replace(/,/g, ''));
  step('IBI', `שווי תיק ${out.balances.ibi}`, 'ok');
}

// אינטראקטיב: שם משתמש + סיסמה, ואז אישור התראה בטלפון. כל החשבונות (בדולרים) מסוכמים לחשבון אחד בשקלים.
async function ibkr(browser, out) {
  step('אינטראקטיב', 'מתחבר…');
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  // הפורטל טוען נתונים מה־API של עצמו (JSON). היתרה נלקחת מ־/portfolio2/<חשבון>/ledger, ורק אם אין, מהמסך.
  // 12345 הוא ערך דמה שמופיע לפני שהנתונים נטענים (במסך ב־3.11, ב־API ב־28.10). אף פעם לא לוקחים אותו
  const DUMMY = 12345;
  const fromApi = {}, ledger = {}, seen = [];
  const netLiq = o => {
    if (!o || typeof o !== 'object') return null;
    for (const [k, v] of Object.entries(o)) {
      if (/^netliquidation(value)?$/i.test(k)) { const n = typeof v === 'object' && v ? (v.amount ?? v.value) : v; if (typeof n === 'number') return n; }
      const r = typeof v === 'object' ? netLiq(v) : null;
      if (r != null) return r;
    }
    return null;
  };
  page.on('response', async r => {
    try {
      if (!/json/.test(r.headers()['content-type'] || '')) return;
      const u = new URL(r.url()), body = await r.json();
      const ids = (u.pathname + u.search + JSON.stringify(body)).match(/U\d{6,9}/g) || [];
      seen.push(`${u.pathname} keys=${Object.keys(body || {}).slice(0, 12).join(',')} ids=${[...new Set(ids)].join(',')}`);
      const inUrl = (u.pathname + u.search).match(/U\d{6,9}/);
      const n = netLiq(body);
      if (inUrl && n != null) (fromApi[inUrl[0]] = fromApi[inUrl[0]] || []).push(`${n} ← ${u.pathname}`);
      if (inUrl && n != null && n !== DUMMY && /\/ledger/.test(u.pathname)) ledger[inUrl[0]] = n;
    } catch (e) { /* תשובה שאי אפשר לקרוא */ }
  });
  await page.goto('https://www.interactivebrokers.co.uk/sso/Login?deepLinkTo=/dashboard', { waitUntil: 'networkidle2', timeout: 45000 });
  await page.type('input[name=username]', keychain('hon.ibkr', 'username'));
  await page.type('input[name=password]', keychain('hon.ibkr', 'password'));
  await page.keyboard.press('Enter');
  banks.ibkr = { status: 'wait', note: 'אשר את ההתראה בטלפון' };
  step('אינטראקטיב', 'מחכה לאישור בטלפון…');
  const end = Date.now() + 180000;
  while (Date.now() < end && !/\/portal\//.test(page.url())) await new Promise(r => setTimeout(r, 1000));
  if (!/\/portal\//.test(page.url())) throw new Error('לא אושר בטלפון תוך 3 דקות');
  banks.ibkr = { status: 'run' };
  step('אינטראקטיב', 'אושר, קורא את החשבונות…');
  // מהטקסט, רק בצורות מוכרות (לא "המספר הראשון אחרי החשבון": בצד מופיע "U… — 0.00" לפני שהיתרה נטענת):
  // העיצוב הישן "U0000 USD 1,000.00", והווידג'ט החדש "U0000 1,000.00 Change"
  const SHAPES = [/(U\d{6,9})[^U]{0,60}?USD\s*(-?[\d,]+\.\d{2})/g, /(U\d{6,9})\s+(-?[\d,]+\.\d{2})\s+Change/g];
  // החשבונות שצריכים להופיע: מה שהיה במשיכה הקודמת ומה שמופיע בדף. סכום חלקי לא נשמר
  const prevAccts = Object.keys(((readJSON(path.join(SUPPORT, 'pull-memory.json')) || {}).usdAmounts || {}).accounts || {});
  const accts = {};
  let text = '', expected = new Set(prevAccts), clicked = false;
  const read = async () => {
    try { text = (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' '); } catch (e) { text = ''; }
    for (const id of text.match(/U\d{6,9}/g) || []) expected.add(id);
    for (const re of SHAPES) for (const m of text.matchAll(re)) { const n = parseFloat(m[2].replace(/,/g, '')); if (!(m[1] in accts) && n !== DUMMY) accts[m[1]] = n; }
    Object.assign(accts, ledger);
  };
  const missing = () => [...expected].filter(id => !(id in accts));
  const until = Date.now() + 60000;
  while (Date.now() < until) {
    await read();
    if (expected.size && !missing().length) break;
    // ניסיון: "All Accounts" מציג לפעמים את כל החשבונות יחד
    if (!clicked && Date.now() > until - 45000) { clicked = true; await clickText(page, 'All Accounts', { timeout: 2000, optional: true }); }
    await new Promise(r => setTimeout(r, 1000));
  }
  await shot(page, 'ibkr-dashboard');
  // מה נמצא בכל מקור, כדי לבדוק אם מספר נראה מוזר (קובץ מקומי, בתיקיית הנתונים)
  fs.writeFileSync(path.join(SUPPORT, 'debug-ibkr-sources.txt'), `${new Date().toISOString()}\nמהמסך: ${JSON.stringify(accts)}\nמה־API: ${JSON.stringify(fromApi, null, 1)}\n`, { mode: 0o600 });
  if (!expected.size || missing().length) {
    await page.screenshot({ path: path.join(SUPPORT, 'debug-ibkr.png') }).catch(() => {});
    fs.writeFileSync(path.join(SUPPORT, 'debug-ibkr.txt'), page.url() + '\nנמצאו: ' + Object.keys(accts).join(',') + '\nחסרים: ' + missing().join(',') + '\n\nAPI:\n' + seen.join('\n') + '\n\n' + text);
    throw new Error(missing().length ? `לא נמצאה יתרה לחשבון ${missing().join(', ')}` : 'לא נמצאו החשבונות בדשבורד של אינטראקטיב');
  }
  const usd = Math.round(Object.values(accts).reduce((a, b) => a + b, 0) * 100) / 100;
  out.usdAmounts = { ibkr_trade: usd, accounts: accts };
  step('אינטראקטיב', `$${usd} (${Object.keys(accts).length} חשבונות)`, 'ok');
}

// אתרים שחוסמים "HeadlessChrome": מציגים את הדפדפן כ־Chrome רגיל
// מגדל מציג לפעמים חלונית הודעה ("מבוטחים יקרים... שדרוג מערכות") עם "הבנתי" מעל הטופס, והיא חוסמת את "המשך".
// סוגרים כל חלונית כזו לפני שממשיכים
async function dismissPopups(page) {
  for (const t of ['הבנתי', 'סגירה', 'סגור']) if (await clickText(page, t, { timeout: 1500, optional: true })) await new Promise(r => setTimeout(r, 600));
}

// מגדל: ת.ז, קוד ב־SMS לנייד. הקוד מודבק בדשבורד (serve.py /api/otp כותב otp-migdal.txt), והתוכנה מחכה לו.
// הקוד מגיע מאחד משני מקומות, מה שקודם:
// 1. הדשבורד (המשתמש הדביק): otp-<bank>.txt
// 2. קיצור דרך באייפון שקולט את ה־SMS ושומר את הקוד ב־iCloud Drive/Shortcuts/hon-otp.txt
//    (מתקבל רק קובץ שנכתב אחרי שהתחלנו לחכות, כדי לא להשתמש בקוד ישן)
// כל מקום ב־iCloud Drive שהאייפון עשוי לשמור בו (תיקיית Shortcuts, שורש iCloud Drive, או תיקייה בשם Hon)
const MD = path.join(os.homedir(), 'Library/Mobile Documents');
const ICLOUD_OTPS = [
  path.join(MD, 'iCloud~is~workflow~my~workflows/Documents/hon-otp.txt'),
  path.join(MD, 'com~apple~CloudDocs/hon-otp.txt'),
  path.join(MD, 'com~apple~CloudDocs/Hon/hon-otp.txt'),
  path.join(MD, 'com~apple~CloudDocs/Shortcuts/hon-otp.txt'),
];
async function waitOtp(bank, note) {
  const file = path.join(SUPPORT, `otp-${bank}.txt`);
  fs.rmSync(file, { force: true });
  const since = Date.now() - 2000;
  banks[bank] = { status: 'code', note };
  saveProgress(true);
  const done = (code, from) => { banks[bank] = { status: 'run' }; step({ migdal: 'מגדל' }[bank] || bank, from === 'iphone' ? 'הקוד הגיע מהאייפון' : 'הקוד הודבק'); return code; };
  const end = Date.now() + 240000;
  while (Date.now() < end) {
    if (fs.existsSync(file)) { const c = fs.readFileSync(file, 'utf8').trim(); fs.rmSync(file, { force: true }); return done(c, 'paste'); }
    // גם בכל תיקייה ברמה הראשונה של iCloud Drive (האייפון יכול לשמור לכל תיקייה שנבחרה)
    let found = ICLOUD_OTPS;
    try {
      const root = path.join(MD, 'com~apple~CloudDocs');
      found = ICLOUD_OTPS.concat(fs.readdirSync(root, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => path.join(root, d.name, 'hon-otp.txt')));
    } catch (e) { /* ignore */ }
    for (const f of found) {
      try {
        // iCloud לפעמים משאיר רק "ממלא מקום" (.hon-otp.txt.icloud) עד שמורידים
        const ph = path.join(path.dirname(f), '.hon-otp.txt.icloud');
        if (fs.existsSync(ph)) execFileSync('/usr/bin/brctl', ['download', f], { stdio: 'ignore' });
        if (fs.existsSync(f) && fs.statSync(f).mtimeMs >= since) {
          // האייפון שומר את כל טקסט ההודעה; לוקחים את המספר בן 6 הספרות (לא חלק ממספר ארוך יותר)
          const t = fs.readFileSync(f, 'utf8');
          const m = t.match(/(?<!\d)\d{6}(?!\d)/) || t.match(/(?<!\d)\d{4,8}(?!\d)/);
          if (m) { fs.rmSync(f, { force: true }); return done(m[0], 'iphone'); }
        }
      } catch (e) { /* iCloud לא זמין — ממשיכים לחכות להדבקה */ }
    }
    await new Promise(r => setTimeout(r, 700));
  }
  throw new Error('לא הגיע קוד תוך 4 דקות');
}

async function migdal(browser, out) {
  step('מגדל', 'מתחבר…');
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto('https://my.migdal.co.il/mymigdal/process/login', { waitUntil: 'networkidle2', timeout: 45000 });
  await dismissPopups(page);
  // השדה נטען מחדש אחרי שהעמוד עולה, לכן מחכים קצת, לוחצים ומקלידים לאט, ומוודאים שהערך נכנס
  const id = keychain('hon.migdal', 'id');
  // בדף יש שני #username: הראשון מוסתר. עובדים עם זה שמוצג
  const visibleUser = () => page.waitForFunction(() => [...document.querySelectorAll('#username')].find(e => e.getBoundingClientRect().width > 0 && e.offsetParent), { timeout: 20000, polling: 300 });
  const field = (await visibleUser()).asElement();
  await new Promise(r => setTimeout(r, 1000));
  await field.click();
  await field.type(id, { delay: 80 });
  await new Promise(r => setTimeout(r, 600));
  await shot(page, 'migdal-typed');
  const typed = await field.evaluate(e => e.value).catch(() => null);
  step('מגדל', `ת.ז ${typed === id ? 'הוזנה' : 'לא הוזנה (' + (typed || '').length + ' ספרות)'}`);
  if (typed !== id) throw new Error('לא הצלחתי להכניס ת.ז במגדל');
  // נייד (ולא מייל)
  await page.evaluate(() => { const r = document.querySelector('#otpToCell'); if (r && !r.checked) (document.querySelector('label[for=otpToCell]') || r).click(); });
  await shot(page, 'migdal-filled');
  await dismissPopups(page);
  await page.click('button[type=submit]');
  await new Promise(r => setTimeout(r, 3000));
  await shot(page, 'migdal-after-submit');
  // מוודאים שעברנו לשלב הקוד: הדף השתנה (אין יותר שדה ת.ז, או מופיע טקסט על קוד).
  // לא עבר? אולי חלונית קפצה באמצע: סוגרים ולוחצים "המשך" פעם אחת נוספת
  const atCode = () => page.waitForFunction(() => ![...document.querySelectorAll('#username')].some(e => e.offsetParent && e.getBoundingClientRect().width > 0) || /קוד|נשלח|הקלד/.test(document.body.innerText.replace(/ברצוני לקבל את קוד האימות|קוד האימות למייל|קוד האימות לנייד/g, '')), { timeout: 15000, polling: 500 });
  try { await atCode(); } catch (e) {
    await dismissPopups(page);
    try { await page.click('button[type=submit]'); await atCode(); } catch (e2) {
      await page.screenshot({ path: path.join(SUPPORT, 'debug-migdal.png') });
      throw new Error('מגדל לא עבר לשלב הקוד (נשמר צילום)');
    }
  }
  step('מגדל', 'נשלח קוד לנייד…');
  await new Promise(r => setTimeout(r, 2500));
  await shot(page, 'migdal-code-page');
  // שדות הקוד: שדה אחד, או כמה תיבות של ספרה אחת
  const boxes = await page.$$('input[autocomplete="one-time-code"], input[type="tel"], input[type="number"]:not(#username), input[inputmode="numeric"]:not(#username), input[name*="otp" i]:not([type=radio]), input[id*="otp" i]:not([type=radio]), input[id*="code" i], input[name*="code" i]');
  const visible = [];
  for (const b of boxes) if (await b.isVisible()) visible.push(b);
  if (!visible.length && /לא ניתן להמשיך/.test(await page.evaluate(() => document.body.innerText).catch(() => ''))) {
    await page.screenshot({ path: path.join(SUPPORT, 'debug-migdal.png') }).catch(() => {});
    throw new Error('מגדל חסם זמנית (כנראה יותר מדי בקשות קוד היום). כדאי לנסות שוב מחר');
  }
  if (!visible.length) {
    fs.writeFileSync(path.join(SUPPORT, 'debug-migdal.txt'), page.url() + '\n' + await page.evaluate(() => [...document.querySelectorAll('input')].map(e => `${e.id}|${e.name}|${e.type}|${e.autocomplete}|${!!e.offsetParent}`).join('\n') + '\n\n' + document.body.innerText));
    await page.screenshot({ path: path.join(SUPPORT, 'debug-migdal.png') });
    throw new Error('לא נמצא שדה לקוד במגדל');
  }
  step('מגדל', 'מחכה לקוד מהנייד…');
  const code = await waitOtp('migdal', 'מחכה לקוד מהאייפון, או הדבק אותו כאן');
  if (visible.length === 1) await visible[0].type(code);
  else {
    // התיבות קופצות לבד לתיבה הבאה, אז הקלדה לכל תיבה בנפרד איבדה ספרות (ב־6.11 נכנסו 3 מתוך 6).
    // מקלידים לאט מהתיבה הראשונה, ואם עדיין חסר, משלימים כל תיבה ריקה
    await visible[0].click({ clickCount: 3 });
    await page.keyboard.type(code, { delay: 150 });
    const vals = await Promise.all(visible.map(b => b.evaluate(e => e.value)));
    for (let i = 0; i < Math.min(code.length, visible.length); i++) if (vals[i] !== code[i]) { await visible[i].click({ clickCount: 3 }); await visible[i].type(code[i]); }
  }
  await page.keyboard.press('Enter');
  step('מגדל', 'הקוד נשלח, נכנס…');
  // אחרי הקוד האתר עובר כמה עמודים ("כמה רגעים…"). קוראים שוב ושוב, גם אם העמוד מתחלף באמצע,
  // עד שמופיע "השתלמות" עם סכום, או 45 שניות
  // בלובי: "קרנות השתלמות יתרת כספים עדכנית : 50,921 ₪" (מעודכן ליום העסקים הקודם)
  const AMOUNT = /קרנות השתלמות\s*יתרת כספים עדכנית\s*:?\s*([\d,]+(?:\.\d{1,2})?)/;
  let text = '', m = null;
  const end = Date.now() + 45000;
  while (Date.now() < end) {
    await new Promise(r => setTimeout(r, 1500));
    try { text = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ')); } catch (e) { continue; }
    if (!/כמה רגעים/.test(text) && (m = text.match(AMOUNT))) break;
  }
  await shot(page, 'migdal-after-login');
  fs.writeFileSync(path.join(SUPPORT, 'debug-migdal.txt'), page.url() + '\n' + text);
  await page.screenshot({ path: path.join(SUPPORT, 'debug-migdal.png'), fullPage: true }).catch(() => {});
  if (!m) throw new Error('נכנסתי למגדל, אבל לא מצאתי את סכום קרן ההשתלמות (נשמר צילום לבדיקה)');
  out.balances.hishtalmut = parseFloat(m[1].replace(/,/g, ''));
  step('מגדל', `קרן השתלמות ${out.balances.hishtalmut}`, 'ok');
}

// כל בנק או חברת אשראי שהספרייה מכירה ושאין לו קוד משלו: אותה דרך לכולם
async function generic(browser, out, siteId) {
  const site = SITES[siteId], card = site.kind === 'card';
  // --max-file (וכל כרטיס): העסקאות כבר נקראו מהאתר בדפדפן שהמשתמש נכנס אליו בעצמו (כשהאתר חוסם את הכניסה האוטומטית)
  if (card && args.includes(`--${siteId}-file`)) {
    const accounts = JSON.parse(fs.readFileSync(args[args.indexOf(`--${siteId}-file`) + 1], 'utf8'));
    step(site.name, `מהדפדפן שלך. ${accounts.length} כרטיסים`);
    return takeCards(out, siteId, accounts);
  }
  step(site.name, 'מתחבר…');
  const scraper = createScraper({
    companyId: siteId, browser, skipCloseBrowser: true,
    startDate: card ? firstOfMonth() : new Date(Date.now() - mizrahiDays * 864e5), futureMonthsToScrape: card ? 1 : 0,
    outputData: { enableTransactionsFilterByDate: false },
    // מקס: העמוד נשאר פתוח, כדי לקרוא ממנו את רשימת הכרטיסים
    ...(siteId === 'max' ? { preparePage: async p => { page = p; p.close = async () => {}; } } : {}),
  });
  let page;
  const r = await scraper.scrape(Object.fromEntries(site.fields.map(([f]) => [f, keychain('hon.' + siteId, f)])));
  if (!r.success) {
    // מקס: שומרים צילום של הדף שבו נתקע, כדי לראות מה השתנה באתר
    if (page) {
      const txt = await page.evaluate(() => document.body.innerText.slice(0, 3000)).catch(() => '');
      await page.screenshot({ path: path.join(SUPPORT, `debug-${siteId}.png`), fullPage: true }).catch(() => {});
      fs.writeFileSync(path.join(SUPPORT, `debug-${siteId}.txt`), page.url() + '\n' + txt);
      // מקס (Radware) חוסם דפדפן אוטומטי: לא עוקפים. blocked = לא מנסים שוב היום, כדי לא להחמיר
      if (/you are a bot|botmanager/i.test(txt + page.url())) throw new Error(`${site.name} חסמו זמנית את המשיכה האוטומטית (זיהוי בוטים). הנתונים הקודמים נשארים, וננסה שוב מחר.`);
    }
    throw new Error(`${r.errorType}${r.errorMessage ? ': ' + r.errorMessage : ''}`);
  }
  // הספרייה בונה את הכרטיסים מהעסקאות, אז כרטיס חדש בלי עסקאות לא מופיע. מקס: משלימים מרשימת הכרטיסים בדף הבית
  if (siteId === 'max' && page) {
    const home = await page.evaluate(() => fetch('https://www.max.co.il/api/registered/getHomePageData', { credentials: 'include' }).then(x => x.json())).catch(() => null);
    for (const c of home?.Result?.UserCards?.Cards || []) if (c.Last4Digits && !(r.accounts || []).some(a => a.accountNumber === c.Last4Digits)) (r.accounts = r.accounts || []).push({ accountNumber: c.Last4Digits, txns: [] });
  }
  if (card) return takeCards(out, siteId, r.accounts || []);
  for (const acc of r.accounts || []) {
    const id = `bank_${siteId}_${String(acc.accountNumber).slice(-4)}`;
    out.meta[id] = { name: `עו"ש ${String(acc.accountNumber).slice(-4)}`, platform: site.name, type: 'checking', src: siteId };
    if (acc.balance != null) out.balances[id] = acc.balance;
    const rows = acc.txns.map(t => ({ date: day(t.date), desc: (t.description || '').trim(), amount: Math.round(t.chargedAmount * 100) / 100, pending: t.status === 'pending', memo: (t.memo || '').trim() || null }));
    // from = היום הראשון שהבנק באמת החזיר, כדי שהחלפת הטווח לא תמחק יום שלא חזר
    (out.bankTx = out.bankTx || {})[id] = { from: rows.length ? rows.map(x => x.date).sort()[0] : day(new Date(Date.now() - mizrahiDays * 864e5)), rows };
  }
  step(site.name, `נכנסתי. ${(r.accounts || []).length} חשבונות`, 'ok');
}

// השער היציג של בנק ישראל (לדולר). אינטראקטיב נרשם בשקלים לפי השער של אותו יום.
async function usdRate() {
  const r = await fetch('https://boi.org.il/PublicApi/GetExchangeRate?key=USD', { signal: AbortSignal.timeout(10000) });
  const j = await r.json();
  return { rate: j.currentExchangeRate, date: day(j.lastUpdate) };
}

// קרן ההשתלמות במגדל היא במסלול עוקב S&P 500 (נבדק באתר ב־16.11.2026), והמשתמש לא מפקיד אליה.
// לכן בלי כניסה: הערך האמיתי האחרון × כמה S&P 500 והדולר זזו מאז. העוגן (estimates.json) מתעדכן בכל כניסה אמיתית.
// נבדק מול 8 ערכים אמיתיים מאוקטובר–נובמבר: הפרש של 0.05% עד 0.5%. בלי שום פרט אישי: רק מדד ושער
async function spxUsd() {
  const from = day(Date.now() - 20 * 864e5);
  // curl ולא fetch: האתר של FRED סוגר את החיבור ל־fetch של Node (ERR_HTTP2_STREAM_ERROR, 16.11.2026)
  const get = async u => execFileSync('/usr/bin/curl', ['-sf', '-m', '15', u]).toString();
  const [s, u] = await Promise.all([get(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=SP500&cosd=${from}`),
    get(`https://edge.boi.gov.il/FusionEdgeServer/sdmx/v2/data/dataflow/BOI.STATISTICS/EXR/1.0/RER_USD_ILS?format=csv&startperiod=${from}`)]);
  // העמודות לפי שם הכותרת, והשורה האחרונה שיש בה מספר (ב־FRED יום חג הוא ".")
  const last = (t, dateCol, valCol) => {
    const rows = t.trim().split('\n').map(l => l.split(',')), h = rows[0], di = h.indexOf(dateCol), vi = h.indexOf(valCol);
    const r = di < 0 || vi < 0 ? null : rows.slice(1).filter(c => /^\d{4}-\d\d-\d\d$/.test(c[di]) && +c[vi] > 0).pop();
    return r && { date: r[di], value: +r[vi] };
  };
  const sp = last(s, 'observation_date', 'SP500'), us = last(u, 'TIME_PERIOD', 'OBS_VALUE');
  // שער מחוץ ל־2–6 או מדד מחוץ ל־1,000–50,000: משהו נקרא לא נכון. לא מכניסים מספר כזה לשווי
  if (!sp || !us || !(sp.value > 1000 && sp.value < 50000) || !(us.value > 2 && us.value < 6)) throw new Error('אין נתוני מדד או שער');
  return { spx: sp.value, spxDate: sp.date, usd: us.value, usdDate: us.date };
}

const out = { at: new Date().toISOString(), balances: {}, chargeDate: {}, transactions: {}, errors: {}, skipped: [], meta: {} };
// מזרחי וישראכרט במקביל, כל אחד בדפדפן נפרד
// רק אתרים שיש להם פרטי כניסה ב־Keychain (או זה שביקשו במפורש)
const hasCreds = id => SITES[id].fields.every(([f]) => { try { execFileSync('/usr/bin/security', ['find-generic-password', '-s', 'hon.' + id, '-a', f], { stdio: 'ignore' }); return true; } catch (e) { return false; } });
const CUSTOM = { mizrahi, isracard, ibi, ibkr, migdal };
// אינטראקטיב ומגדל לא משתנים בלי שהמשתמש עושה משהו (אין הפקדות; רק השוק והשער זזים), וכל כניסה עולה לו SMS או אישור בטלפון.
// לכן נכנסים אליהם רק כשמבקשים במפורש (--only). בשאר הזמן: אינטראקטיב = הדולרים האחרונים × השער של היום, מגדל = הערך האחרון
const MANUAL = ['ibkr', 'migdal'];
const list = Object.keys(SITES).filter(id => only ? id === only : !skip.includes(id) && !MANUAL.includes(id) && hasCreds(id));
const MEM0 = readJSON(path.join(SUPPORT, 'pull-memory.json')) || {};
// מצב כל אתר בין משיכות: למה נכשל וכמה ניסיונות היום
const STATUS_F = path.join(SUPPORT, 'status.json'), STATUS = readJSON(STATUS_F) || {};
// הערכה (שער / מדד) שנכשלה לא מנוסה שוב כל חצי שעה: אותם כללים כמו לאתר (שעתיים, 3 ביום)
const estAllowed = id => !auto || !(STATUS[id] && STATUS[id].state === 'broken' && Status.skipReason(STATUS[id], id));
const ibkrByRate = estAllowed('ibkr') && !only && MEM0.usdAmounts && MEM0.usdAmounts.ibkr_trade != null && hasCreds('ibkr');
const EST_F = path.join(SUPPORT, 'estimates.json'), EST = readJSON(EST_F) || {};
// רק כשמוגדר ב־config.json ("migdalIndex": true): מתאים רק למסלול שעוקב אחרי S&P 500
const migdalByIndex = !!CONFIG.migdalIndex && estAllowed('migdal') && !only && !!EST.hishtalmut && hasCreds('migdal');
out.held = only ? [] : MANUAL.filter(id => SITES[id] && hasCreds(id) && !(id === 'ibkr' && ibkrByRate) && !(id === 'migdal' && migdalByIndex));
// אתר שכל החשבונות שלו כבר נמשכו היום: לא נכנסים אליו שוב (--force או --only כן). הדשבורד מראה "כבר נמשך היום"
const LK0 = readJSON(path.join(SUPPORT, 'last-known.json')) || {}, ACC0 = Object.values(readJSON(path.join(SUPPORT, 'accounts.json')) || {});
const pulledToday = id => { const accs = ACC0.filter(a => a.src === id && !a.archived); return accs.length > 0 && accs.every(a => LK0[a.id] && LK0[a.id].date === day(new Date())); };
out.fresh = only || args.includes('--force') ? [] : list.filter(pulledToday);
out.waiting = {};
if (auto) for (const id of list) { const why = !out.fresh.includes(id) && Status.skipReason(STATUS[id], id); if (why) out.waiting[id] = why; }
const run = list.filter(id => !out.fresh.includes(id) && !out.waiting[id]);
out.sites = run;
// הכל כבר נמשך היום: לא נוגעים בשום קובץ
if (!run.length && !(ibkrByRate && (LK0.ibkr_trade || {}).date !== day(new Date())) && !(migdalByIndex && (LK0.hishtalmut || {}).date !== day(new Date()))) await new Promise(() => process.stdout.write(JSON.stringify({ ...out, lastKnown: LK0 }), () => process.exit(0)));
// שער הדולר מבנק ישראל רק כשיש חשבון בדולרים (אינטראקטיב). בלי זה התוכנה לא פונה לשום מקום חוץ מהבנקים
const ratePromise = run.includes('ibkr') || ibkrByRate ? usdRate().catch(() => null) : Promise.resolve(null);
const marketPromise = run.includes('migdal') || migdalByIndex ? spxUsd().catch(() => null) : Promise.resolve(null);
await Promise.all(run.map(name => [name, CUSTOM[name] || ((b, o) => generic(b, o, name))]).map(async ([name, fn]) => {
  // protocolTimeout: בלי זה פקודה שנתקעת מחכה 3 דקות
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: !show, protocolTimeout: 60000 });
  try {
    const t0 = Date.now();
    banks[name] = { status: 'run' };
    // אתר שנתקע לא מפיל את האחרים: עד 150 שניות לאתר (השרת עוצר הכל אחרי 300)
    // מגדל ואינטראקטיב (רק בכניסה ידנית): קוד SMS או אישור בטלפון, אז עד 290 שניות
    const limit = MANUAL.includes(name) ? 290 : 150;
    try { await Promise.race([fn(browser, out), new Promise((_, no) => setTimeout(() => no(new Error(`האתר לא ענה תוך ${limit} שניות`)), limit * 1000))]); banks[name] = { status: 'ok' }; }
    catch (e) {
      out.errors[name] = String(e && e.message || e);
      if (/CHANGE_PASSWORD/.test(out.errors[name])) out.errors[name] = 'הסיסמה פגה. מחליפים באתר שלהם, ואז מעדכנים בהגדרות ← חיבור לבנקים';
      out.errors[name] = out.errors[name].replace(/^(SITE_CLOSED|INVALID_PASSWORD): /, '');   // ההסבר בעברית מספיק
      banks[name] = { status: 'err', error: out.errors[name] }; step(SITES[name].name, 'נכשל: ' + out.errors[name], 'err');
    }
    (out.seconds = out.seconds || {})[name] = banks[name].seconds = Math.round((Date.now() - t0) / 1000);
    saveProgress(true);
  } finally {
    await browser.close();
  }
}));
for (const x of steps) if (x.status === 'run') x.status = 'ok';
out.changes = run.map(id => Status.record(STATUS, id, out.errors[id] || null)).filter(Boolean);
out.usd = await ratePromise;
if (ibkrByRate && !out.usdAmounts) {
  out.usdAmounts = MEM0.usdAmounts;
  out.sites.push('ibkr');
  banks.ibkr = { status: out.usd ? 'ok' : 'err', note: 'לפי השער', seconds: 0 };
  if (out.usd) step('אינטראקטיב', `$${MEM0.usdAmounts.ibkr_trade} × ${out.usd.rate} (שער היום, בלי כניסה)`, 'ok');
}
const market = await marketPromise;
if (CONFIG.migdalIndex && out.balances.hishtalmut != null) {
  // כניסה אמיתית למגדל: עוגן חדש להערכה. בלי נתוני שוק עכשיו, העוגן הישן כבר לא נכון: מוחקים, ומגדל נשאר על הערך האמיתי עד הכניסה הבאה
  if (market) EST.hishtalmut = { value: out.balances.hishtalmut, at: day(new Date()), ...market };
  else delete EST.hishtalmut;
  fs.writeFileSync(EST_F, JSON.stringify(EST, null, 1), { mode: 0o600 });
} else if (migdalByIndex) {
  const a = EST.hishtalmut;
  out.sites.push('migdal');
  if (market) {
    out.balances.hishtalmut = Math.round(a.value * (market.spx * market.usd) / (a.spx * a.usd));
    out.estimates = { hishtalmut: { from: a.value, fromDate: a.at, ...market } };
    banks.migdal = { status: 'ok', note: 'הערכה לפי S&P 500 והדולר', seconds: 0 };
    step('מגדל', `הערכה: ${a.value} × S&P ${market.spx}/${a.spx} × דולר ${market.usd}/${a.usd} = ${out.balances.hishtalmut}`, 'ok');
  } else { out.errors.migdal = 'לא הצלחתי להביא את מדד S&P 500 או את שער הדולר'; banks.migdal = { status: 'err', error: out.errors.migdal }; }
}
for (const id of out.held) banks[id] = { status: 'held' };
if (out.usdAmounts && out.usd) out.balances.ibkr_trade = Math.round(out.usdAmounts.ibkr_trade * out.usd.rate * 100) / 100;
else if (out.usdAmounts) out.errors.ibkr = 'לא הצלחתי להביא את שער הדולר מבנק ישראל';
// ההערכות נרשמות במצב כמו אתר (כדי שכישלון לא יחזור כל חצי שעה)
for (const id of ['ibkr', 'migdal']) if (!run.includes(id) && out.sites.includes(id)) { const c = Status.record(STATUS, id, out.errors[id] || null); if (c) out.changes.push(c); }
fs.writeFileSync(STATUS_F, JSON.stringify(STATUS, null, 1), { mode: 0o600 });
const dates = Object.values(out.chargeDate).filter(Boolean).sort();
if (dates.length) out.upcoming = { date: dates[0], cards: Object.fromEntries(Object.keys(out.chargeDate).map(id => [id, out.balances[id]])) };
saveProgress(false);
// היסטוריית העו"ש: כל משיכה מחליפה את הטווח שנמשך (from והלאה) ושומרת את כל מה שלפניו, כדי שאתר הצפייה יקבל את כל התנועות
if (out.bankTx) {
  const BH = path.join(SUPPORT, 'bank-history.json');
  let bh = {};
  try { bh = JSON.parse(fs.readFileSync(BH, 'utf8')); } catch (e) { /* פעם ראשונה */ }
  for (const [acc, b] of Object.entries(out.bankTx)) bh[acc] = (bh[acc] || []).filter(t => t.date < b.from).concat(b.rows).sort((x, y) => x.date.localeCompare(y.date));
  fs.writeFileSync(BH, JSON.stringify(bh));
}
// הערך האחרון שנמשך מכל חשבון, עם התאריך. אם אתר לא עובר במשיכה הבאה, הדשבורד משתמש בו
const LAST_KNOWN = path.join(SUPPORT, 'last-known.json');
let lastKnown = {};
try { lastKnown = JSON.parse(fs.readFileSync(LAST_KNOWN, 'utf8')); } catch (e) { /* פעם ראשונה */ }
for (const [id, v] of Object.entries(out.balances)) if (v != null) lastKnown[id] = { value: v, date: day(new Date()) };
fs.writeFileSync(LAST_KNOWN, JSON.stringify(lastKnown, null, 1));
out.lastKnown = lastKnown;
// החשבונות שנמשכו (שם, סוג, מאיפה): accounts.json. הדשבורד יוצר מזה חשבונות חדשים, ואתר הצפייה קורא אותו.
// מה שכבר רשום לא נדרס (אולי המשתמש שינה שם)
const CUSTOM_META = {
  osh_mizrahi: { name: 'עו"ש', platform: 'מזרחי טפחות', type: 'checking', src: 'mizrahi' }, mmf_leumi: { name: 'קרן כספית', platform: 'מזרחי טפחות', type: 'mmf', src: 'mizrahi' },
  loan_mizrahi: { name: 'הלוואה', platform: 'מזרחי טפחות', type: 'loan', src: 'mizrahi' }, ibi: { name: 'תיק השקעות', platform: 'IBI', type: 'brokerage', src: 'ibi' },
  ibkr_trade: { name: 'אינטראקטיב', platform: 'Interactive Brokers', type: 'brokerage', src: 'ibkr' }, hishtalmut: { name: 'קרן השתלמות', platform: 'מגדל', type: 'longterm', src: 'migdal' },
};
for (const id of Object.keys(out.balances)) if (!out.meta[id] && CUSTOM_META[id]) out.meta[id] = CUSTOM_META[id];
{
  const AF = path.join(SUPPORT, 'accounts.json'), known = readJSON(AF) || {};
  for (const [id, m] of Object.entries(out.meta)) if (!known[id]) known[id] = { id, currency: 'ILS', ...m };
  fs.writeFileSync(AF, JSON.stringify(known, null, 1), { mode: 0o600 });
}
// יומן: מה השתנה מאז המשיכה הקודמת (ונזכר לפעם הבאה)
try { out.journal = record(SUPPORT, out); } catch (e) { out.journal = { error: String(e && e.message || e) }; }
// last-pull.json הוא מה שהדשבורד קולט. משיכה חלקית מאוחר יותר באותו יום (למשל ניסיון חוזר של אתר אחד)
// מתמזגת עם מה שכבר נמשך היום, כדי שהדשבורד לא יאבד תנועות של משיכה קודמת שעוד לא נקלטה
{
  const LP = path.join(SUPPORT, 'last-pull.json'), prev = readJSON(LP);
  if (prev && prev.at && day(prev.at) === day(out.at)) {
    for (const k of ['balances', 'transactions', 'bankTx', 'meta', 'chargeDate']) out[k] = { ...(prev[k] || {}), ...(out[k] || {}) };
    out.sites = [...new Set([...(prev.sites || []), ...out.sites])];
    if (prev.upcoming) out.upcoming = out.upcoming ? { date: [prev.upcoming.date, out.upcoming.date].sort()[0], cards: { ...prev.upcoming.cards, ...out.upcoming.cards } } : prev.upcoming;
    if (!out.usdAmounts && prev.usdAmounts) out.usdAmounts = prev.usdAmounts;
  }
  fs.writeFileSync(LP, JSON.stringify(out, null, 1), { mode: 0o600 });
}
// צילומים וטקסט מאתר שהצליח הפעם כבר לא צריך (יש בהם מידע מהבנק): מוחקים. צילומי --shots רק בריצת דיבאג
for (const [name, b] of Object.entries(banks)) if (b.status === 'ok') for (const ext of ['png', 'txt']) fs.rmSync(path.join(SUPPORT, `debug-${name}.${ext}`), { force: true });
if (!shots) fs.rmSync(path.join(SUPPORT, 'shots'), { recursive: true, force: true });
// יציאה מפורשת: הספרייה משאירה טיימרים פתוחים, ובלי זה התהליך לא נגמר והדשבורד מחכה לנצח
process.stdout.write(JSON.stringify(out), () => process.exit(0));
