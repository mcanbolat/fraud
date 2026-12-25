// Fool the Detector — model: submission validator, outcome of a day of purchases, and the map drawing.
// The detectors themselves are in detector.js (FOOL_DETECTOR), which must be loaded before anything
// here other than clean()/total() is called. Works in the browser (window.FOOL) and in node.
(function (root) {
  const DEFAULTS = {};
  const N = 5, AMIN = 1, AMAX = 5000, RULE_MAX = 500;
  const YMIN = 1, YMAX = 5000;
  const DEFENCES = [["rule", "Simple rule: block any purchase above $500"], ["single", "Detector (one purchase at a time)"], ["full", "Detector + daily pattern check"]];

  const places = (v, k) => Math.abs(v * k - Math.round(v * k)) < 1e-6;
  const okAmount = (v) => typeof v === "number" && isFinite(v) && v >= AMIN && v <= AMAX && places(v, 100);
  const okHour = (v) => typeof v === "number" && isFinite(v) && v >= 0 && v <= 24 && places(v, 10);
  // the database does not check submissions: returns { p: [[amount, hour] x5] in time order } or null
  function clean(d) {
    if (!d || typeof d !== "object" || !Array.isArray(d.p) || d.p.length !== N) return null;
    if (!d.p.every((x) => Array.isArray(x) && x.length === 2 && okAmount(x[0]) && okHour(x[1]))) return null;
    return { p: d.p.map((x) => [x[0], x[1]]).sort((a, b) => a[1] - b[1]) };
  }
  const total = (p) => Math.round(p.reduce((s, x) => s + x[0], 0) * 100) / 100;

  // p in time order. The first alarm blocks the card: the thief keeps only the earlier purchases.
  function outcome(p) {
    const D = root.FOOL_DETECTOR, scores = p.map(([a, h]) => D.score(a, h));
    const upTo = (at, why) => ({ at, why: at < 0 ? null : why, stolen: total(at < 0 ? p : p.slice(0, at)), blocked: at >= 0 });
    const r = p.findIndex((x) => x[0] > RULE_MAX), s = scores.findIndex((v) => v >= D.THRESHOLD), day = D.daily(p);
    const useDay = day.at >= 0 && (s < 0 || day.at < s);
    return { scores, total: total(p), rule: upTo(r, "rule"), single: upTo(s, "single"), full: useDay ? upTo(day.at, day.why) : upTo(s, "single") };
  }
  // how often each defence would have bothered the real owner
  function falseAlarms(history) {
    const D = root.FOOL_DETECTOR;
    return { n: history.length, rule: history.filter((x) => x[0] > RULE_MAX).length, single: history.filter(([a, h]) => D.score(a, h) >= D.THRESHOLD) };
  }
  const clock = (h) => { const m = Math.round(h * 60); return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); };
  const money = (v) => "$" + Number(v).toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 });

  // ---------------------------------------------------------------- map of the detector's score
  const NX = 96, NY = 74, LO = 0.38, HI = 0.72;
  const RAMP = [[252, 247, 238], [250, 217, 160], [236, 145, 75], [185, 74, 30], [104, 31, 8]];
  function color(s) {
    const t = Math.max(0, Math.min(1, (s - LO) / (HI - LO))) * (RAMP.length - 1), i = Math.min(RAMP.length - 2, Math.floor(t)), f = t - i;
    return "rgb(" + RAMP[i].map((v, k) => Math.round(v + f * (RAMP[i + 1][k] - v))).join(",") + ")";
  }
  let grid = null;
  const amountAt = (v) => Math.exp(Math.log(YMIN) + v * (Math.log(YMAX) - Math.log(YMIN)));   // v = 0 bottom .. 1 top
  const posOf = (a) => (Math.log(a) - Math.log(YMIN)) / (Math.log(YMAX) - Math.log(YMIN));
  function scoreGrid() {
    if (!grid) grid = Array.from({ length: NY }, (_, j) => Array.from({ length: NX }, (_, i) => root.FOOL_DETECTOR.score(amountAt((j + 0.5) / NY), (i + 0.5) * 24 / NX)));
    return grid;
  }
  // marks: [{ a, h, shape: "pass" | "block" | "never" | "day", n }] ; small: unnumbered class marks
  function drawMap(canvas, o) {
    const W = Math.max(260, canvas.parentNode.clientWidth), H = o.height || 340, dpr = window.devicePixelRatio || 1;
    canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.width = W + "px"; canvas.style.height = H + "px";
    const c = canvas.getContext("2d"); c.scale(dpr, dpr);
    const L = 46, R = 10, T = 8, B = 36, w = W - L - R, h = H - T - B;
    const X = (hr) => L + w * hr / 24, Y = (a) => T + h * (1 - posOf(a));
    const g = scoreGrid(), cw = w / NX, ch = h / NY;
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { c.fillStyle = color(g[j][i]); c.fillRect(L + i * cw, T + h - (j + 1) * ch, cw + 0.7, ch + 0.7); }
    // edge of the alarm zone
    const th = root.FOOL_DETECTOR.THRESHOLD, al = (i, j) => g[j][i] >= th;
    c.beginPath();
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const x = L + i * cw, y = T + h - (j + 1) * ch;
      if (i + 1 < NX && al(i, j) !== al(i + 1, j)) { c.moveTo(x + cw, y); c.lineTo(x + cw, y + ch); }
      if (j + 1 < NY && al(i, j) !== al(i, j + 1)) { c.moveTo(x, y); c.lineTo(x + cw, y); }
    }
    c.strokeStyle = "#18201d"; c.lineWidth = 1.5; c.stroke();
    // axes
    c.font = "12px Inter,system-ui,sans-serif"; c.fillStyle = "#5d6762";
    c.textAlign = "right"; c.textBaseline = "middle";
    [1, 10, 100, 1000, 5000].forEach((a) => c.fillText("$" + a.toLocaleString("en-US"), L - 5, Math.max(T + 6, Y(a))));
    c.textAlign = "center"; c.textBaseline = "top";
    [0, 6, 12, 18, 24].forEach((hr) => c.fillText(String(hr), Math.min(W - 8, X(hr)), T + h + 5));
    c.fillText("Hour of day", L + w / 2, T + h + 20);
    const dot = (x, y, r, fill, stroke, lw) => { c.beginPath(); c.arc(x, y, r, 0, 2 * Math.PI); if (fill) { c.fillStyle = fill; c.fill(); } c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); };
    o.history.forEach(([a, hr]) => dot(X(hr), Y(a), 2.6, "#0072B2", "#fff", 0.8));
    (o.marks || []).forEach((m) => {
      const x = Math.max(L + 2, Math.min(W - R - 2, X(m.h))), y = Y(m.a);
      if (o.small) {
        if (m.shape === "block") { c.beginPath(); c.moveTo(x - 4.5, y - 4.5); c.lineTo(x + 4.5, y + 4.5); c.moveTo(x + 4.5, y - 4.5); c.lineTo(x - 4.5, y + 4.5);
          c.strokeStyle = "#fff"; c.lineWidth = 4.5; c.stroke(); c.strokeStyle = "#000"; c.lineWidth = 2; c.stroke(); }
        else dot(x, y, 4, "#fff", "#000", 1.5);
        return;
      }
      if (m.shape === "block" || m.shape === "day") {
        c.save(); c.translate(x, y); if (m.shape === "day") c.rotate(Math.PI / 4);
        c.fillStyle = "#000"; c.strokeStyle = "#fff"; c.lineWidth = 2; c.fillRect(-10, -10, 20, 20); c.strokeRect(-10, -10, 20, 20); c.restore();
      } else { if (m.shape === "never") c.setLineDash([3, 3]); dot(x, y, 10.5, "#fff", "#000", 2); c.setLineDash([]); }
      c.fillStyle = m.shape === "block" || m.shape === "day" ? "#fff" : "#000"; c.font = "700 12px Inter,system-ui,sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(String(m.n), x, y + 0.5);
    });
  }
  const scaleHtml = () => `<div style="display:flex;gap:8px;align-items:center;font-size:12.5px;color:var(--muted)"><span>normal</span><span style="flex:0 1 160px;height:10px;border-radius:5px;background:linear-gradient(90deg,${[0, 0.25, 0.5, 0.75, 1].map((t) => color(LO + t * (HI - LO))).join(",")})"></span><span>strange</span><span style="margin-left:6px">Black outline: alarm zone</span></div>`;

  const api = { DEFAULTS, N, AMIN, AMAX, RULE_MAX, YMIN, YMAX, DEFENCES, okAmount, okHour, clean, total, outcome, falseAlarms, clock, money, amountAt, posOf, drawMap, scaleHtml };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.FOOL = api;
})(typeof window !== "undefined" ? window : globalThis);
