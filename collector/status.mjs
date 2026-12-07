// מצב כל אתר בין משיכות (status.json): למה נכשל, ממתי, וכמה ניסיונות היום.
// המשיכה האוטומטית (כל חצי שעה) לפיו מחליטה אם לנסות שוב, וההתראה יוצאת רק כשהמצב משתנה.

// סוג הכישלון לפי ההודעה:
// needs_user: רק המשתמש יכול לתקן (סיסמה פגה או שגויה, אין פרטי כניסה). לא מנסים שוב עד שהוא מעדכן
// blocked: האתר חסם (403/429, "Automation detected"). לא מנסים שוב באותו יום
// offline: אין אינטרנט (המק רק התעורר), או האתר סגור בשעות האלה (IBI 03:00–08:30). לא נספר בספירת הניסיונות
// broken: כל השאר (האתר השתנה, איטי). מנסים שוב אחרי שעתיים, עד 3 פעמים ביום
export function classify(msg) {
  const m = String(msg || '');
  if (/CHANGE_PASSWORD|INVALID_PASSWORD|ACCOUNT_BLOCKED|הסיסמה פגה|פרטי הכניסה .{0,12}שגויים|חסרים פרטי כניסה/i.test(m)) return 'needs_user';
  if (/\b(403|429)\b|Automation detected|Cloudflare|BLOCKED|חסמו/i.test(m)) return 'blocked';
  // רק אין־רשת אמיתי. ניתוק באמצע (ERR_CONNECTION_RESET וכו') יכול להיות חסימה רכה, ונספר כ־broken
  if (/ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|ERR_NETWORK_CHANGED|ENOTFOUND|EAI_AGAIN|ENETUNREACH|SITE_CLOSED|סגור עכשיו/i.test(m)) return 'offline';
  return 'broken';
}

const H = 3600e3;
const dayOf = t => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'Asia/Jerusalem' });

// במשיכה אוטומטית: האם לדלג על האתר הזה עכשיו (ולמה). משיכה ידנית מהדשבורד לא שואלת
export function skipReason(s, site, now = Date.now()) {
  if (!s) return null;
  const today = s.attemptsDay === dayOf(now) ? s.attempts || 0 : 0;
  const since = s.lastAttemptAt ? now - Date.parse(s.lastAttemptAt) : Infinity;
  if (s.state === 'needs_user') return 'מחכה לך';
  if (s.state === 'blocked' && today) return 'חסום היום';
  // ישראכרט חוסמים אחרי כמה כניסות: פעם ב־6 שעות, עד פעמיים ביום
  if (site === 'isracard' && (since < 6 * H || today >= 2)) return 'ישראכרט: לא יותר מפעם ב־6 שעות';
  // אתר איטי (מזרחי נכשל לפעמים כמה פעמים ברצף ואז עובר): שוב אחרי שעתיים, עד 6 ביום
  if (s.state === 'broken' && (since < 2 * H || today >= 6)) return 'נכשל לפני פחות משעתיים';
  // הצליח היום: לא נכנסים שוב (גם אם חשבון ישן שלו לא קיבל ערך, למשל כרטיס שבוטל)
  if (s.state === 'ok' && s.lastOkAt && dayOf(Date.parse(s.lastOkAt)) === dayOf(now)) return 'כבר נמשך היום';
  return null;
}

// מעדכן את המצב אחרי ניסיון. מחזיר את השינוי (או null), בשביל ההתראה
export function record(status, site, err, now = Date.now()) {
  const prev = status[site] || {}, at = new Date(now).toISOString();
  const state = err ? classify(err) : 'ok';
  const s = { ...prev, state, message: err || null };
  // מתי נוסה: תמיד (כלל 6 השעות של ישראכרט נשען על זה). בספירה היומית: רק מה שלא offline
  s.lastAttemptAt = at;
  if (state !== 'offline') {
    s.attempts = prev.attemptsDay === dayOf(now) ? (prev.attempts || 0) + 1 : 1;
    s.attemptsDay = dayOf(now);
  }
  if (state === 'ok') s.lastOkAt = at;
  if (state !== prev.state) s.since = at;
  status[site] = s;
  // offline לא מודיעים; חזרה ל־ok מודיעים רק אם קודם היה כישלון
  if (state === prev.state || state === 'offline' || (state === 'ok' && !prev.state)) return null;
  return { site, state, message: s.message };
}
