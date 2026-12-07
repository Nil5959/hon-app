// גרפים ב־SVG, בלי ספריות חיצוניות — שום דבר לא נטען מהאינטרנט.
(function () {
  'use strict';

  const tip = document.createElement('div');
  tip.className = 'tip';
  tip.setAttribute('role', 'tooltip');
  document.body.appendChild(tip);

  function showTip(html, x, y) {
    tip.innerHTML = html;
    tip.classList.add('on');
    const w = tip.offsetWidth, h = tip.offsetHeight;
    let L = x + 14, T = y - h - 14;
    if (L + w > innerWidth - 8) L = x - w - 14;
    if (L < 8) L = 8;
    if (T < 8) T = y + 18;
    tip.style.transform = `translate(${Math.round(L)}px, ${Math.round(T)}px)`;
  }
  function hideTip() { tip.classList.remove('on'); }

  // כל אלמנט עם data-tip מקבל tooltip ב־hover
  document.addEventListener('pointermove', e => {
    const t = e.target.closest && e.target.closest('[data-tip]');
    if (t) showTip(t.dataset.tip, e.clientX, e.clientY);
    else if (!(e.target.closest && e.target.closest('.chart'))) hideTip();
  });
  document.addEventListener('scroll', hideTip, { capture: true, passive: true });
  // "i" עם הסבר: נפתח גם בנגיעה (טלפון) ובמקלדת, ליד האייקון
  const tipAt = el => { const r = el.getBoundingClientRect(); showTip(el.dataset.tip, r.left + r.width / 2, r.bottom + 4); };
  document.addEventListener('click', e => { const t = e.target.closest && e.target.closest('.info[data-tip]'); if (t) { e.stopPropagation(); tipAt(t); } }, true);
  document.addEventListener('focusin', e => { if (e.target.matches && e.target.matches('.info[data-tip]')) tipAt(e.target); });
  document.addEventListener('focusout', e => { if (e.target.matches && e.target.matches('.info[data-tip]')) hideTip(); });

  const attr = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

  function niceTicks(min, max, count = 4) {
    if (min === max) { max = min + 1; }
    const raw = (max - min) / count;
    const mag = 10 ** Math.floor(Math.log10(raw));
    const n = raw / mag;
    const step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag;
    const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step;
    const out = [];
    for (let v = lo; v <= hi + step / 2; v += step) out.push(Math.round(v * 1e6) / 1e6);
    return out;
  }

  // מצייר מחדש כשהרוחב משתנה
  function host(el, draw) {
    let lastW = 0;
    const run = () => {
      const w = Math.round(el.clientWidth);
      if (!w || w === lastW) return;
      lastW = w;
      draw(w);
    };
    new ResizeObserver(run).observe(el);
    run();
  }

  function roundedBar(x, y, w, h, r, roundTop) {
    if (h <= 0) return '';
    r = Math.min(r, h, w / 2);
    if (roundTop) {
      return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
    }
    return `M${x},${y}H${x + w}V${y + h - r}Q${x + w},${y + h} ${x + w - r},${y + h}H${x + r}Q${x},${y + h} ${x},${y + h - r}Z`;
  }

  function grid(ticks, Y, m, W, fmtAxis) {
    return ticks.map(v =>
      `<line class="grid${v === 0 ? ' zero' : ''}" x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}"/>` +
      `<text class="ax" x="${m.l - 8}" y="${Y(v)}" dy="0.32em" text-anchor="end">${fmtAxis(v)}</text>`
    ).join('');
  }

  let gidSeq = 0;

  /** גרף שטח לאורך זמן. pts: [{x:'YYYY-MM-DD', y, short}] */
  function areaChart(el, pts, o) {
    const gid = 'g' + (++gidSeq);
    host(el, W => {
      const H = o.height || 240, m = { t: 14, r: 14, b: 30, l: 56 };
      const pw = Math.max(10, W - m.l - m.r), ph = H - m.t - m.b;
      const ts = pts.map(p => +new Date(p.x + 'T00:00'));
      const t0 = Math.min(...ts), t1 = Math.max(...ts);
      const ys = pts.map(p => p.y);
      // o.fit: הציר לפי הטווח של הנתונים ולא מ־0. בלי זה שינוי של כמה אלפים ליד 400 אלף נראה כקו ישר
      const ticks = o.fit ? niceTicks(Math.min(...ys), Math.max(...ys), 4) : niceTicks(Math.min(0, ...ys), Math.max(0, ...ys), 4);
      const lo = ticks[0], hi = ticks[ticks.length - 1], base = o.fit ? lo : 0;
      const X = t => t1 === t0 ? m.l + pw / 2 : m.l + (t - t0) / (t1 - t0) * pw;
      const Y = v => m.t + (hi - v) / (hi - lo || 1) * ph;
      const xy = pts.map((p, i) => [X(ts[i]), Y(p.y)]);
      const color = o.color;

      let s = `<svg class="chart" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${attr(o.aria || '')}">`;
      s += `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:${color};stop-opacity:.10"/><stop offset="1" style="stop-color:${color};stop-opacity:0"/></linearGradient></defs>`;
      s += grid(ticks, Y, m, W, o.fmtAxis);
      const every = Math.max(1, Math.ceil(pts.length / Math.max(1, Math.floor(pw / 72))));
      pts.forEach((p, i) => {
        if (i % every && i !== pts.length - 1) return;
        const anchor = pts.length === 1 ? 'middle' : i === 0 ? 'start' : i === pts.length - 1 ? 'end' : 'middle';
        s += `<text class="ax" x="${xy[i][0]}" y="${H - 8}" text-anchor="${anchor}">${p.short}</text>`;
      });
      if (xy.length > 1) {
        const line = 'M' + xy.map(q => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join('L');
        s += `<path d="${line}L${xy[xy.length - 1][0].toFixed(1)},${Y(base)}L${xy[0][0].toFixed(1)},${Y(base)}Z" style="fill:url(#${gid})"/>`;
        s += `<path d="${line}" class="line" style="stroke:${color}"/>`;
      }
      xy.forEach((q, i) => {
        const last = i === xy.length - 1;
        s += `<circle class="dot" cx="${q[0]}" cy="${q[1]}" r="${last ? 4.5 : 3}" style="fill:${color}"/>`;
      });
      s += `<line class="xhair" x1="0" x2="0" y1="${m.t}" y2="${H - m.b}" visibility="hidden"/>`;
      s += `<circle class="hl" r="6" cx="0" cy="0" style="fill:${color}" visibility="hidden"/>`;
      s += `<rect x="0" y="0" width="${W}" height="${H}" fill="transparent"/></svg>`;
      el.innerHTML = s;

      const svg = el.firstChild, xh = svg.querySelector('.xhair'), hl = svg.querySelector('.hl');
      svg.addEventListener('pointermove', e => {
        const mx = e.clientX - svg.getBoundingClientRect().left;
        let k = 0, best = Infinity;
        xy.forEach((q, i) => { const d = Math.abs(q[0] - mx); if (d < best) { best = d; k = i; } });
        xh.setAttribute('x1', xy[k][0]); xh.setAttribute('x2', xy[k][0]); xh.setAttribute('visibility', 'visible');
        hl.setAttribute('cx', xy[k][0]); hl.setAttribute('cy', xy[k][1]); hl.setAttribute('visibility', 'visible');
        showTip(o.tip(k), e.clientX, e.clientY);
      });
      svg.addEventListener('pointerleave', () => {
        xh.setAttribute('visibility', 'hidden'); hl.setAttribute('visibility', 'hidden'); hideTip();
      });
    });
  }

  /**
   * עמודות מוערמות (חיובי למעלה, שלילי למטה).
   * cols: [{label, segs:[{value,color,tip}], total?, totalText?}]
   * o.ref: {value, label} — קו ייחוס מקווקו
   */
  function columns(el, cols, o) {
    host(el, W => {
      const H = o.height || 260, m = { t: 24, r: 14, b: 30, l: 56 };
      const pw = Math.max(10, W - m.l - m.r), ph = H - m.t - m.b;
      const pos = cols.map(c => c.segs.reduce((a, s) => a + Math.max(0, s.value), 0));
      const neg = cols.map(c => c.segs.reduce((a, s) => a + Math.min(0, s.value), 0));
      const refV = o.ref ? o.ref.value : 0;
      const ticks = niceTicks(Math.min(0, ...neg), Math.max(0, refV, ...pos), 4);
      const lo = ticks[0], hi = ticks[ticks.length - 1];
      const Y = v => m.t + (hi - v) / (hi - lo || 1) * ph;
      const band = pw / cols.length, bw = Math.min(o.maxBar || 44, band * 0.5);

      let s = `<svg class="chart" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${attr(o.aria || '')}">`;
      s += grid(ticks, Y, m, W, o.fmtAxis);
      cols.forEach((c, i) => {
        const cx = m.l + band * i + band / 2, x = cx - bw / 2;
        const P = c.segs.filter(g => g.value > 0), N = c.segs.filter(g => g.value < 0);
        let acc = 0;
        P.forEach((g, j) => {
          const top = j === P.length - 1;
          const y1 = Y(acc + g.value), y0 = Y(acc);
          acc += g.value;
          const h = (y0 - y1) - (top ? 0 : 2);
          s += `<path class="seg" d="${roundedBar(x, y1 + (top ? 0 : 2), bw, h, 4, true)}" style="fill:${g.color}" data-tip="${attr(g.tip || '')}"/>`;
        });
        acc = 0;
        N.forEach((g, j) => {
          const bottom = j === N.length - 1;
          const y0 = Y(acc), y1 = Y(acc + g.value);
          acc += g.value;
          const h = (y1 - y0) - (bottom ? 0 : 2);
          s += `<path class="seg" d="${roundedBar(x, y0, bw, h, 4, false)}" style="fill:${g.color}" data-tip="${attr(g.tip || '')}"/>`;
        });
        if (c.totalText) {
          const ty = pos[i] > 0 || !neg[i] ? Y(pos[i]) - 8 : Y(neg[i]) + 16;
          s += `<text class="val" x="${cx}" y="${ty}" text-anchor="middle">${c.totalText}</text>`;
        }
        s += `<text class="ax" x="${cx}" y="${H - 8}" text-anchor="middle">${c.label}</text>`;
      });
      if (o.ref) {
        const y = Y(o.ref.value);
        s += `<line class="ref" x1="${m.l}" x2="${W - m.r}" y1="${y}" y2="${y}"/>`;
        s += `<text class="ax ref-label" x="${W - m.r}" y="${y - 6}" direction="rtl" text-anchor="start">${o.ref.label}</text>`;
      }
      s += '</svg>';
      el.innerHTML = s;
    });
  }


  /** כמה קווים על אותו ציר (למשל הוצאה מצטברת החודש מול חודש קודם). x הוא היום בחודש. */
  function lines(el, series, o) {
    host(el, W => {
      const H = o.height || 220, m = { t: 14, r: 14, b: 28, l: 52 };
      const pw = Math.max(10, W - m.l - m.r), ph = H - m.t - m.b;
      const n = Math.max(...series.map(s => s.total || s.points.length));
      const all = series.flatMap(s => s.points).concat(o.ref ? [o.ref.value] : []);
      const ticks = niceTicks(0, Math.max(1, ...all), 4);
      const hi = ticks[ticks.length - 1];
      const X = i => m.l + (n <= 1 ? pw / 2 : i / (n - 1) * pw);
      const Y = v => m.t + (hi - v) / hi * ph;
      let s = `<svg class="chart" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${attr(o.aria || '')}">`;
      s += grid(ticks, Y, m, W, o.fmtAxis);
      [1, Math.round(n / 2), n].forEach((d, i) => { s += `<text class="ax" x="${X(d - 1)}" y="${H - 8}" text-anchor="${i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}">${o.xLabel ? o.xLabel(d - 1) : d}</text>`; });
      if (o.ref) {
        s += `<line class="ref" x1="${m.l}" x2="${W - m.r}" y1="${Y(o.ref.value)}" y2="${Y(o.ref.value)}"/>`;
        s += `<text class="ax ref-label" x="${W - m.r}" y="${Y(o.ref.value) - 6}" direction="rtl" text-anchor="start">${o.ref.label}</text>`;
      }
      series.forEach(se => {
        if (!se.points.length) return;
        const d = 'M' + se.points.map((v, i) => X(i).toFixed(1) + ',' + Y(v).toFixed(1)).join('L');
        s += `<path d="${d}" class="line" style="stroke:${se.color}${se.dashed ? ';stroke-dasharray:4 4' : ''}"/>`;
        const li = se.points.length - 1;
        if (se.endDot) s += `<circle class="dot" cx="${X(li)}" cy="${Y(se.points[li])}" r="4.5" style="fill:${se.color}"/>`;
      });
      s += `<line class="xhair" x1="0" x2="0" y1="${m.t}" y2="${H - m.b}" visibility="hidden"/><rect x="0" y="0" width="${W}" height="${H}" fill="transparent"/></svg>`;
      el.innerHTML = s;
      const svg = el.firstChild, xh = svg.querySelector('.xhair');
      svg.addEventListener('pointermove', e => {
        const mx = e.clientX - svg.getBoundingClientRect().left;
        const i = Math.max(0, Math.min(n - 1, Math.round((mx - m.l) / pw * (n - 1))));
        xh.setAttribute('x1', X(i)); xh.setAttribute('x2', X(i)); xh.setAttribute('visibility', 'visible');
        showTip(o.tip(i), e.clientX, e.clientY);
      });
      svg.addEventListener('pointerleave', () => { xh.setAttribute('visibility', 'hidden'); hideTip(); });
    });
  }

  /** תרשים זרימה (Sankey) ממקור אחד ליעדים — זורם מימין לשמאל כמו קריאה בעברית */
  function sankey(el, source, targets, o) {
    host(el, W => {
      const gap = 8, nodeW = 10, minH = 20, labelW = Math.min(190, W * 0.4);
      const total = targets.reduce((a, t) => a + t.value, 0) || 1;
      // ליעדים קטנים יש גובה מינימלי כדי שהתוויות לא יעלו אחת על השנייה
      const base = Math.max(o.minHeight || 260, targets.length * (minH + gap));
      const ths = targets.map(t => Math.max(minH, t.value / total * (base - gap * (targets.length - 1))));
      const H = Math.round(ths.reduce((a, b) => a + b, 0) + gap * (targets.length - 1));
      const sx = W - nodeW, tx = labelW;
      let s = `<svg class="chart sankey" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${attr(o.aria || '')}">`;
      s += `<rect x="${sx}" y="0" width="${nodeW}" height="${H}" rx="3" style="fill:var(--ink)"/>`;
      let sy = 0, ty = 0;
      targets.forEach((t, i) => {
        const h = t.value / total * H, th = ths[i];
        const x0 = sx, x1 = tx + nodeW, mid = (x0 + x1) / 2;
        s += `<path class="band" d="M${x0},${sy} C${mid},${sy} ${mid},${ty} ${x1},${ty} L${x1},${ty + th} C${mid},${ty + th} ${mid},${sy + h} ${x0},${sy + h} Z" style="fill:${t.color}" data-tip="${attr(t.tip || '')}"/>`;
        s += `<rect x="${tx}" y="${ty}" width="${nodeW}" height="${th}" rx="2" style="fill:${t.color}"/>`;
        s += `<text class="sk-l" x="${tx - 8}" y="${ty + th / 2}" dy="0.32em" text-anchor="start" direction="rtl">${t.label}</text>`;
        sy += h; ty += th + gap;
      });
      s += '</svg>';
      el.innerHTML = s;
    });
  }

  window.HonCharts = { areaChart, columns, lines, sankey, showTip, hideTip };
})();
