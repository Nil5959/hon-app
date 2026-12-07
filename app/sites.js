// האתרים שהון יודע למשוך מהם. פרטי הכניסה לכל אחד נשמרים ב־Keychain של המק תחת hon.<מזהה>, ולא בשום קובץ.
// custom: יש לו קוד משלו ב־collector/collect.mjs. כל השאר עוברים דרך israeli-bank-scrapers באותה דרך.
// הקובץ נקרא גם ב־serve.py וב־collect.mjs (הטקסט שבין הסוגריים המסולסלים הוא JSON).
window.HON_SITES = {
  "mizrahi": { "name": "מזרחי טפחות", "kind": "bank", "custom": true, "fields": [["username", "שם משתמש"], ["password", "סיסמה"]] },
  "isracard": { "name": "ישראכרט", "kind": "card", "custom": true, "fields": [["id", "תעודת זהות"], ["card6Digits", "6 ספרות אחרונות של כרטיס"], ["password", "סיסמה"]] },
  "ibi": { "name": "IBI (ספארק)", "kind": "invest", "custom": true, "fields": [["id", "תעודת זהות"], ["password", "סיסמה"]] },
  "ibkr": { "name": "אינטראקטיב", "kind": "invest", "custom": true, "note": "בכל משיכה תגיע התראה לטלפון לאישור.", "fields": [["username", "שם משתמש"], ["password", "סיסמה"]] },
  "migdal": { "name": "מגדל (קרן השתלמות)", "kind": "invest", "custom": true, "note": "אין סיסמה: בכל משיכה נשלח קוד לטלפון, ומדביקים אותו בחלון המשיכה.", "fields": [["id", "תעודת זהות"]] },
  "hapoalim": { "name": "בנק הפועלים", "kind": "bank", "fields": [["userCode", "קוד משתמש"], ["password", "סיסמה"]] },
  "leumi": { "name": "בנק לאומי", "kind": "bank", "fields": [["username", "שם משתמש"], ["password", "סיסמה"]] },
  "discount": { "name": "בנק דיסקונט", "kind": "bank", "fields": [["id", "תעודת זהות"], ["password", "סיסמה"], ["num", "קוד מזהה"]] },
  "mercantile": { "name": "בנק מרכנתיל", "kind": "bank", "fields": [["id", "תעודת זהות"], ["password", "סיסמה"], ["num", "קוד מזהה"]] },
  "beinleumi": { "name": "הבנק הבינלאומי", "kind": "bank", "fields": [["username", "שם משתמש"], ["password", "סיסמה"]] },
  "otsarHahayal": { "name": "בנק אוצר החייל", "kind": "bank", "fields": [["username", "שם משתמש"], ["password", "סיסמה"]] },
  "massad": { "name": "בנק מסד", "kind": "bank", "fields": [["username", "שם משתמש"], ["password", "סיסמה"]] },
  "union": { "name": "בנק איגוד", "kind": "bank", "fields": [["username", "שם משתמש"], ["password", "סיסמה"]] },
  "pagi": { "name": "בנק פאג\"י", "kind": "bank", "fields": [["username", "שם משתמש"], ["password", "סיסמה"]] },
  "yahav": { "name": "בנק יהב", "kind": "bank", "fields": [["username", "שם משתמש"], ["nationalID", "תעודת זהות"], ["password", "סיסמה"]] },
  "max": { "name": "מקס", "kind": "card", "fields": [["username", "שם משתמש"], ["password", "סיסמה"]] },
  "visaCal": { "name": "כאל", "kind": "card", "fields": [["username", "שם משתמש"], ["password", "סיסמה"]] },
  "amex": { "name": "אמריקן אקספרס", "kind": "card", "fields": [["id", "תעודת זהות"], ["card6Digits", "6 ספרות אחרונות של כרטיס"], ["password", "סיסמה"]] }
};
