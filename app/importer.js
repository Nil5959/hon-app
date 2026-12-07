// ייבוא תנועות אשראי: קובץ Excel (xlsx) שהורדת מאתר חברת האשראי, CSV, או טבלה שהעתקת מהאתר.
// הכל נקרא בדפדפן — שום קובץ לא נשלח לשום מקום.
(function () {
  'use strict';

  // ---------- זיהוי עמודות ושורות ----------
  const DATE_RE = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/;
  const INST_RE = /תשלום\s*(\d+)\s*(?:מתוך|מ-|\/|מ)\s*(\d+)/;

  function toISO(v) {
    if (v == null || v === '') return null;
    if (typeof v === 'number' && v > 20000 && v < 80000) {
      const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 864e5);
      return d.toISOString().slice(0, 10);
    }
    const s = String(v).trim();
    let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    m = s.match(DATE_RE);
    if (m) {
      let y = +m[3];
      if (y < 100) y += 2000;
      return `${y}-${String(+m[2]).padStart(2, '0')}-${String(+m[1]).padStart(2, '0')}`;
    }
    return null;
  }
  function toAmount(v) {
    if (v == null || v === '') return null;
    if (typeof v === 'number') return v;
    const s = String(v).trim();
    if (!/\d/.test(s) || DATE_RE.test(s)) return null;
    const neg = /[-−]/.test(s) || /^\(.*\)$/.test(s);
    const n = parseFloat(s.replace(/[^\d.]/g, ''));
    return isFinite(n) ? (neg ? -n : n) : null;
  }
  const isAmountCell = v => typeof v === 'number' ? !(v > 20000 && v < 80000 && Number.isInteger(v)) : /^[\s₪$€\-−(]*[\d,]+(\.\d{1,2})?[\s₪$€)\-−]*$/.test(String(v).trim());

  function findHeader(rows) {
    for (let i = 0; i < Math.min(rows.length, 30); i++) {
      const cells = rows[i].map(c => String(c == null ? '' : c).trim());
      const has = re => cells.findIndex(c => re.test(c));
      const date = [has(/תאריך\s*(רכישה|עסקה)/), has(/^תאריך/), has(/date/i)].find(x => x >= 0);
      const merchant = [has(/שם בית (ה)?עסק/), has(/בית (ה)?עסק/), has(/תיאור|פירוט$|merchant|description/i)].find(x => x >= 0);
      const amount = [has(/סכום\s*(ה)?חיוב/), has(/סכום ב?ש"?ח/), has(/^סכום/), has(/amount/i)].find(x => x >= 0);
      if (date != null && merchant != null && amount != null) {
        return { row: i, date, merchant, amount, extra: has(/פירוט נוסף|הערות|סוג עסקה/) };
      }
    }
    return null;
  }

  function rowFromCells(cells, h) {
    const text = cells.map(c => c == null ? '' : String(c)).join(' ');
    const im = text.match(INST_RE);
    const installment = im ? { n: +im[1], of: +im[2] } : null;
    if (h) {
      const date = toISO(cells[h.date]);
      const amount = toAmount(cells[h.amount]);
      const merchant = String(cells[h.merchant] == null ? '' : cells[h.merchant]).trim();
      if (!date || amount == null || !merchant) return null;
      return { date, merchant, amount, installment };
    }
    // בלי כותרות: תאריך ראשון, סכום אחרון, השם הוא הטקסט הארוך בלי מספרים
    let date = null, amount = null, merchant = '';
    for (const c of cells) {
      if (c == null || c === '') continue;
      if (!date) { const d = toISO(c); if (d) { date = d; continue; } }
      if (isAmountCell(c)) { const a = toAmount(c); if (a != null) amount = a; continue; }
      const s = String(c).trim();
      if (/[₪$€]/.test(s)) continue; // "הנחה ₪0.45" וכדומה: לא שם בית עסק
      if (s.length > merchant.length && (s.match(/\d/g) || []).length < s.length / 2 && !INST_RE.test(s)) merchant = s;
    }
    if (!date || amount == null || !merchant) return null;
    return { date, merchant, amount, installment };
  }

  function rowsToTx(rows) {
    const h = findHeader(rows);
    const start = h ? h.row + 1 : 0;
    const out = [];
    for (let i = start; i < rows.length; i++) {
      const r = rowFromCells(rows[i], h);
      if (r) out.push(r);
    }
    return out;
  }

  // ---------- טקסט מודבק / CSV ----------
  function splitCSVLine(line, sep) {
    const out = []; let cur = '', q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
      else if (ch === '"') q = true;
      else if (ch === sep) { out.push(cur); cur = ''; }
      else cur += ch;
    }
    out.push(cur);
    return out;
  }
  function parseText(text) {
    const lines = text.replace(/\r/g, '').split('\n').filter(l => l.trim());
    if (!lines.length) return [];
    const sample = lines.slice(0, 10).join('\n');
    const sep = sample.includes('\t') ? '\t' : (sample.split(',').length > sample.split(';').length ? ',' : ';');
    let rows = lines.map(l => sep === '\t' ? l.split('\t') : splitCSVLine(l, sep));
    // הדבקה מאתר שבו כל תא בשורה נפרדת: מקבצים לפי תאריכים
    if (rows.every(r => r.length === 1)) {
      const grouped = []; let cur = null;
      for (const [c] of rows) {
        if (DATE_RE.test(c.trim())) { if (cur) grouped.push(cur); cur = [c]; }
        else if (cur) cur.push(c);
      }
      if (cur) grouped.push(cur);
      rows = grouped;
    }
    return rowsToTx(rows);
  }

  // ---------- XLSX (zip) ----------
  async function inflate(bytes) {
    const ds = new DecompressionStream('deflate-raw');
    const buf = await new Response(new Blob([bytes]).stream().pipeThrough(ds)).arrayBuffer();
    return new Uint8Array(buf);
  }
  async function unzip(buf) {
    const u8 = new Uint8Array(buf), dv = new DataView(buf);
    let eocd = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 70000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('הקובץ לא נראה כמו Excel תקין');
    const count = dv.getUint16(eocd + 10, true);
    let p = dv.getUint32(eocd + 16, true);
    const files = {};
    const dec = new TextDecoder();
    for (let n = 0; n < count; n++) {
      const method = dv.getUint16(p + 10, true);
      const csize = dv.getUint32(p + 20, true);
      const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
      const local = dv.getUint32(p + 42, true);
      const name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
      files[name] = { method, csize, local };
      p += 46 + nlen + xlen + clen;
    }
    return async name => {
      const f = files[name];
      if (!f) return null;
      const start = f.local + 30 + dv.getUint16(f.local + 26, true) + dv.getUint16(f.local + 28, true);
      const data = u8.subarray(start, start + f.csize);
      return dec.decode(f.method === 8 ? await inflate(data) : data);
    };
  }
  const colIndex = ref => { let n = 0; for (const ch of ref.replace(/\d+/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };

  async function parseXLSX(buf) {
    const get = await unzip(buf);
    const parser = new DOMParser();
    const ssXml = await get('xl/sharedStrings.xml');
    const shared = ssXml ? [...parser.parseFromString(ssXml, 'application/xml').getElementsByTagName('si')].map(si => [...si.getElementsByTagName('t')].map(t => t.textContent).join('')) : [];
    // כל הגיליונות — חברות אשראי לפעמים שמות כל כרטיס בגיליון אחר
    const wb = parser.parseFromString(await get('xl/workbook.xml') || '<x/>', 'application/xml');
    const rels = parser.parseFromString(await get('xl/_rels/workbook.xml.rels') || '<x/>', 'application/xml');
    const relMap = {};
    for (const r of rels.getElementsByTagName('Relationship')) relMap[r.getAttribute('Id')] = r.getAttribute('Target');
    const sheets = [...wb.getElementsByTagName('sheet')].map(s => 'xl/' + (relMap[s.getAttribute('r:id')] || '').replace(/^\/?xl\//, '')).filter(x => x !== 'xl/');
    if (!sheets.length) sheets.push('xl/worksheets/sheet1.xml');
    let all = [];
    for (const path of sheets) {
      const xml = await get(path);
      if (!xml) continue;
      const doc = parser.parseFromString(xml, 'application/xml');
      const rows = [];
      for (const row of doc.getElementsByTagName('row')) {
        const cells = [];
        for (const c of row.getElementsByTagName('c')) {
          const t = c.getAttribute('t'), v = c.getElementsByTagName('v')[0];
          let val = null;
          if (t === 's') val = shared[+v.textContent];
          else if (t === 'inlineStr') val = [...c.getElementsByTagName('t')].map(x => x.textContent).join('');
          else if (v) val = t === 'str' ? v.textContent : Number(v.textContent);
          cells[colIndex(c.getAttribute('r') || 'A1')] = val;
        }
        rows.push(cells);
      }
      all = all.concat(rowsToTx(rows));
    }
    return all;
  }

  async function parseFile(file) {
    const name = file.name.toLowerCase();
    if (name.endsWith('.xlsx')) return parseXLSX(await file.arrayBuffer());
    if (name.endsWith('.xls')) throw new Error('קובץ ‎.xls ישן לא נתמך. פתח אותו ב־Numbers או Excel ושמור כ־‎.xlsx או CSV, או פשוט העתק את הטבלה והדבק.');
    return parseText(await file.text());
  }

  window.HonImport = { parseText, parseFile, rowsToTx };
})();
