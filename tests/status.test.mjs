// בדיקות למשיכה האוטומטית: סוג הכישלון, מתי לנסות שוב, ומתי להתריע
import test from 'node:test';
import assert from 'node:assert/strict';
import { classify, skipReason, record } from '../collector/status.mjs';

const T = Date.parse('2026-11-16T08:00:00+02:00'), H = 3600e3;

test('סוג הכישלון לפי ההודעות האמיתיות', () => {
  assert.equal(classify('הסיסמה פגה. מחליפים באתר שלהם, ואז מעדכנים בהגדרות ← חיבור לבנקים'), 'needs_user');
  assert.equal(classify('CHANGE_PASSWORD'), 'needs_user');
  assert.equal(classify('INVALID_PASSWORD'), 'needs_user');
  assert.equal(classify('ישראכרט חסמו זמנית את המשיכה האוטומטית (הגנת Cloudflare)'), 'blocked');
  assert.equal(classify('GENERIC: Request failed with status 429'), 'blocked');
  assert.equal(classify('net::ERR_INTERNET_DISCONNECTED at https://www.mizrahi-tefahot.co.il'), 'offline');
  assert.equal(classify('Timed out after waiting 20000ms'), 'broken');
});

test('סיסמה שפגה: לא מנסים שוב עד שמעדכנים, ומתריעים פעם אחת', () => {
  const st = {};
  assert.deepEqual(record(st, 'mizrahi', 'CHANGE_PASSWORD', T), { site: 'mizrahi', state: 'needs_user', message: 'CHANGE_PASSWORD' });
  assert.equal(skipReason(st.mizrahi, 'mizrahi', T + 24 * H), 'מחכה לך');
  assert.equal(record(st, 'mizrahi', 'CHANGE_PASSWORD', T + 1), null);
});

test('ישראכרט: לא יותר מפעם ב־6 שעות ופעמיים ביום', () => {
  const st = {};
  record(st, 'isracard', 'Timed out', T);
  assert.ok(skipReason(st.isracard, 'isracard', T + 5 * H));
  assert.equal(skipReason(st.isracard, 'isracard', T + 6 * H), null);
  record(st, 'isracard', 'Timed out', T + 6 * H);
  assert.ok(skipReason(st.isracard, 'isracard', T + 13 * H), 'פעמיים היום כבר');
});

test('תקלה רגילה: שוב אחרי שעתיים, עד 6 ביום; בלי אינטרנט לא נספר', () => {
  const st = {};
  record(st, 'ibi', 'Timed out', T);
  assert.ok(skipReason(st.ibi, 'ibi', T + H));
  assert.equal(skipReason(st.ibi, 'ibi', T + 2 * H), null);
  record(st, 'ibi', 'net::ERR_NAME_NOT_RESOLVED', T + 2 * H);
  assert.equal(st.ibi.attempts, 1);
  for (const h of [3, 5, 7, 9, 11]) record(st, 'ibi', 'Timed out', T + h * H);
  assert.ok(skipReason(st.ibi, 'ibi', T + 14 * H), '6 ניסיונות היום');
  assert.equal(skipReason(st.ibi, 'ibi', T + 24 * H), null, 'יום חדש');
});

test('חזרה לעבוד מתריעה; הצלחה ראשונה לא', () => {
  const st = {};
  assert.equal(record(st, 'ibi', null, T), null);
  record(st, 'ibi', 'Timed out', T + H);
  assert.equal(record(st, 'ibi', null, T + 3 * H).state, 'ok');
});

test('הצליח היום: המשיכה האוטומטית לא נכנסת שוב', () => {
  const st = {};
  record(st, 'max', null, T);
  assert.equal(skipReason(st.max, 'max', T + 30 * 60e3), 'כבר נמשך היום');
  assert.equal(skipReason(st.max, 'max', T + 24 * H), null);
});

test('ניתוק באמצע הוא לא "אין אינטרנט", וגם אין אינטרנט לא עוקף את 6 השעות של ישראכרט', () => {
  assert.equal(classify('GENERIC: net::ERR_CONNECTION_RESET'), 'broken');
  assert.equal(classify('SITE_CLOSED: האתר של IBI סגור עכשיו'), 'offline');
  assert.equal(classify('ACCOUNT_BLOCKED'), 'needs_user');
  const st = {};
  record(st, 'isracard', 'net::ERR_INTERNET_DISCONNECTED', T);
  assert.ok(skipReason(st.isracard, 'isracard', T + H));
});

test('ההודעות בעברית (בלי הקוד באנגלית) מסווגות נכון', () => {
  assert.equal(classify('האתר של IBI סגור עכשיו (פתוח 08:30–03:00)'), 'offline');
  assert.equal(classify('פרטי הכניסה למזרחי שגויים. בודקים את הסיסמה ומעדכנים בהגדרות'), 'needs_user');
});
