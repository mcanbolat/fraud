// Instructor dashboard: Titanic (logistic regression).
// Before the reveal: submission count, optional (hidden by default) class estimates per passenger.
// After the reveal: leaderboard by mean absolute error vs the model, per-passenger chart, wisdom of the crowd,
// per-passenger table and a class x sex summary of the built-in model.
// Scoring uses the "Model probabilities" panel, which starts from key.js and can be edited or pasted from Excel
// (stored in localStorage per session code).
(function () {
  const T = TITANIC, K = TITANIC_KEY, P = TITANIC_PASSENGERS, L = T.LABELS, N = P.length;
  const BLUE = "#0072B2", VERM = "#D55E00", NAVY = "#0a1a40", BRASS = "#b8902e", GREY = "#8a949c";
  const showEst = {};                                   // session id -> bool (hidden by default)
  const r1 = (x) => Math.round(x * 10) / 10;
  const BUILTIN = L.map((l) => r1(K.BY[l].p * 100));    // percent, 1 decimal
  const ACT = L.map((l) => K.BY[l].survived);
  const short = (p) => `${p.cls === 1 ? "1st" : p.cls === 2 ? "2nd" : "3rd"} ${p.sex === "female" ? "F" : "M"}`;
  const shortAge = (p) => p.age < 1 ? Math.round(p.age * 12) + " mo" : Math.round(p.age) + " y";
  const tickLabel = (i) => [L[i], short(P[i]), shortAge(P[i])];

  const css = document.createElement("style");
  css.textContent = `.mp{display:grid;grid-template-columns:repeat(5,1fr);gap:8px}@media(max-width:700px){.mp{grid-template-columns:repeat(2,1fr)}}
  .mp label{margin:0 0 3px;font-size:12px}.mp input{padding:6px 8px}.g1 td{background:#f6e3a1}.g2 td{background:#e4e6ea}.g3 td{background:#f0d2b0}
  .tw4 td,.tw4 th{text-align:center}.tw4 td:first-child,.tw4 th:first-child{text-align:left}.coef td{padding:3px 8px}`;
  document.head.appendChild(css);

  // ---------------- model values (editable, per session code)
  const mkey = (s) => "titanic_model_" + s.code;
  function getModel(session) {
    try { const v = JSON.parse(localStorage.getItem(mkey(session))); if (Array.isArray(v) && v.length === N && v.every((x) => typeof x === "number" && x >= 0 && x <= 100)) return v; } catch (_) {}
    return BUILTIN.slice();
  }
  const isCustom = (m) => m.some((x, i) => Math.abs(x - BUILTIN[i]) > 0.05);
  function setModel(session, vals) {
    try { if (vals && isCustom(vals)) localStorage.setItem(mkey(session), JSON.stringify(vals)); else localStorage.removeItem(mkey(session)); } catch (_) {}
  }

  // ---------------- submissions and scores
  function subsOf(data) {
    const Pl = Object.fromEntries((data.players || []).map((p) => [p.id, p]));
    return (data.subs || []).filter((s) => s.kind === "main" && s.data && T.isValidProbs(s.data.probs, N))
      .sort((a, b) => (a.id > b.id) - (a.id < b.id))
      .map((s) => ({ id: s.id, nick: (Pl[s.player_id] || {}).nickname || "", probs: s.data.probs, created_at: s.created_at, updated_at: s.updated_at }));
  }
  function score(subs, model) {
    return subs.map((s) => ({ ...s, mae: T.mae(s.probs, model), rmse: T.rmse(s.probs, model), brier: T.brier(s.probs, ACT) }));
  }
  const col = (subs, i) => subs.map((s) => s.probs[i]);
  function crowd(subs, model) {
    if (!subs.length) return null;
    const avg = P.map((_, i) => T.mean(col(subs, i))), maes = subs.map((s) => T.mae(s.probs, model));
    return { avg, mae: T.mae(avg, model), best: Math.min(...maes), median: T.median(maes), mean: T.mean(maes), worst: Math.max(...maes),
      beaten: maes.filter((m) => m > T.mae(avg, model)).length };
  }

  let last = null;
  function render(el, session, data, act) {
    last = { el, session, data, act };
    const revealed = !!session.revealed, show = revealed || !!showEst[session.id], model = getModel(session);
    const subs = score(subsOf(data), model);
    const sig = JSON.stringify([session.id, revealed, show, model, (data.players || []).length, subs.map((s) => [s.id, s.nick, s.probs.join(",")])]);
    const root0 = el.firstElementChild;
    if (root0 && root0.__sig === sig) return;
    DK.reset();
    const root = document.createElement("div"); root.__sig = sig;
    root.innerHTML = head(session, data, subs, revealed, show) + modelPanel(model) + (show && !revealed ? preBody(subs) : "") + (revealed ? resultBody(subs, model) : "");
    el.innerHTML = ""; el.appendChild(root);
    if (show && !revealed && subs.length) drawPre(root, subs);
    if (revealed) drawResult(root, subs, model);
    wire(root, session, subs, act);
  }

  function wire(root, session, subs, act) {
    const $ = (id) => root.querySelector("#" + id), again = () => render(last.el, last.session, last.data, last.act);
    const tb = $("btnEst"); if (tb) tb.onclick = () => { showEst[session.id] = !showEst[session.id]; again(); };
    const rb = $("btnReveal");
    if (rb) rb.onclick = async () => {
      if (!subs.length) { alert("No submissions yet."); return; }
      if (!confirm(`Reveal now? ${subs.length} students have submitted. Students can no longer submit or change estimates after the reveal, and their phones will show the model probabilities and who survived.`)) return;
      rb.disabled = true;
      try { await act.setRevealed(true); } catch (e) { alert(e.message); rb.disabled = false; }
    };
    const hb = $("btnHide"); if (hb) hb.onclick = async () => { try { await act.setRevealed(false); } catch (e) { alert(e.message); } };
    const msg = $("mpMsg");
    const apply = () => {
      const vals = [...root.querySelectorAll(".mp input")].map((i) => Number(i.value));
      if (vals.some((v, i) => root.querySelectorAll(".mp input")[i].value.trim() === "" || !isFinite(v) || v < 0 || v > 100)) { msg.textContent = "Each value must be a number from 0 to 100."; msg.className = "err small"; return; }
      setModel(session, vals.map(r1)); again();
    };
    root.querySelectorAll(".mp input").forEach((i) => i.addEventListener("change", apply));
    const pb = $("mpPaste"); if (pb) pb.onclick = () => {
      const r = T.parsePaste($("mpText").value, N);
      if (r.error) { msg.textContent = r.error + " Paste exactly 10 values in order A to J."; msg.className = "err small"; return; }
      setModel(session, r.values); again();
    };
    const rs = $("mpReset"); if (rs) rs.onclick = () => { setModel(session, null); again(); };
  }

  function head(session, data, subs, revealed, show) {
    if (revealed) return `<div class="card"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><h2 style="margin:0;flex:1">Results</h2>
        <span class="pill open">Revealed</span><button class="ghost sm" id="btnHide">Hide results again</button></div></div>`;
    return DK.kpis([["Joined", (data.players || []).length], ["Submitted", subs.length]]) +
      `<div class="card"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
        <h2 style="margin:0;flex:1">Titanic</h2>
        <button class="ghost sm" id="btnEst">${show ? "Hide class estimates" : "Show class estimates"}</button>
        <button class="gold" id="btnReveal" ${subs.length ? "" : "disabled"}>Reveal</button></div>
       <p class="small muted" style="margin:8px 0 0">Each student estimates the survival probability (0 to 100%) of 10 real passengers. Class estimates are hidden by default. Fit your Excel logistic regression, check the <b>Model probabilities</b> below (edit or paste your own), then <b>Reveal</b>: students see the model probabilities and who survived, and the leaderboard ranks students by closeness to the model. Reveal locks submissions.</p>
       ${subs.length ? "" : `<p class="muted" style="margin:10px 0 0">Waiting for submissions. Students join with code <b>${DK.esc(session.code)}</b>.</p>`}</div>`;
  }

  function modelPanel(model) {
    const c = K.COEF, custom = isCustom(model);
    return DK.card("Model probabilities (used for all scoring)",
      `<p class="small muted" style="margin:0 0 8px">${custom ? `<b style="color:var(--bad)">Custom values in use</b> (saved in this browser for this session). Students see the built-in values on their phones.` : "Built-in model in use."} Your Excel template may give slightly different numbers: edit them here or paste them.</p>
       <div class="mp">${P.map((p, i) => `<div><label>${L[i]} · ${short(p)} · ${shortAge(p)}</label><input type="number" step="0.1" min="0" max="100" value="${model[i].toFixed(1)}"></div>`).join("")}</div>
       <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-start;margin-top:10px">
         <textarea id="mpText" rows="2" style="flex:1;min-width:220px" placeholder="Paste 10 values (A to J) from Excel: 0 to 1 or 0 to 100, separated by tabs, new lines or commas"></textarea>
         <div style="display:flex;flex-direction:column;gap:6px"><button class="sm" id="mpPaste">Apply pasted values</button><button class="ghost sm" id="mpReset">Reset to built-in model</button></div></div>
       <div id="mpMsg" class="small"></div>
       <details style="margin-top:8px"><summary class="small muted" style="cursor:pointer">Built-in model formula and coefficients</summary>
         <p class="small" style="margin:8px 0 4px">Logistic regression on the ${K.N_FIT} of ${K.N_TRAIN} passengers with known age (Kaggle Titanic train.csv): <span class="mono">${DK.esc(K.FORMULA)}</span>. Probability = 1 / (1 + exp(-logit)).</p>
         <table class="coef" style="width:auto"><tr>${Object.keys(c).map((k) => `<th>${DK.esc(k)}</th>`).join("")}</tr><tr>${Object.keys(c).map((k) => `<td>${c[k]}</td>`).join("")}</tr></table></details>`);
  }

  // ---------------- before reveal: class estimates (mean and interquartile range)
  function preBody(subs) {
    if (!subs.length) return DK.card("Class estimates", `<p class="muted">No submissions yet.</p>`);
    return DK.card("Class estimates per passenger", DK.canvas("cPre", 340) + `<p class="small muted" style="margin:6px 0 0">Bars: middle 50% of estimates (interquartile range). Dot: class mean. ${subs.length} student${subs.length === 1 ? "" : "s"}.</p>`);
  }
  function drawPre(root, subs) {
    const q = P.map((_, i) => { const a = col(subs, i); return [T.quantile(a, 0.25), T.quantile(a, 0.75)]; }), m = P.map((_, i) => T.mean(col(subs, i)));
    DK.chart(root.querySelector("#cPre"), { type: "bar", data: { labels: P.map((_, i) => tickLabel(i)), datasets: [
      { label: "Middle 50% of estimates", data: q, backgroundColor: "#0072B255", borderColor: BLUE, borderWidth: 1, borderSkipped: false, order: 2 },
      { type: "line", label: "Class mean", data: m, showLine: false, pointStyle: "circle", pointRadius: 6, backgroundColor: NAVY, borderColor: "#fff", borderWidth: 2, order: 1 }] },
      options: { scales: { y: { min: 0, max: 100, title: { display: true, text: "Estimated probability of survival (%)" } }, x: { ticks: { autoSkip: false } } } } });
  }

  // ---------------- after reveal
  function resultBody(subs, model) {
    const cw = crowd(subs, model);
    let h = "";
    if (!subs.length) return DK.card("Results", `<p class="muted">No submissions.</p>`) + groupSummary() ;
    h += DK.kpis([["Students", subs.length], ["Best MAE", DK.f(cw.best, 1) + " pp"], ["Median student MAE", DK.f(cw.median, 1) + " pp"], ["Class-average MAE", DK.f(cw.mae, 1) + " pp"],
      ["Passengers who survived", ACT.reduce((a, b) => a + b, 0) + " of " + N]]);
    h += DK.card("Leaderboard: closest to the model", leaderboard(subs) +
      `<p class="small muted" style="margin:6px 0 0">MAE and RMSE are in percentage points against the model probabilities above. Brier score is the secondary column: squared error of the estimate (as 0 to 1) against what actually happened (0 or 1); lower is better and 0.25 is what "always 50%" scores. A student can be close to the model and still have a poor Brier score on a bad-luck night: the model is a probability, not an oracle.</p>`);
    h += DK.card("Passengers: class estimates vs model vs what happened", DK.canvas("cStrip", 460) +
      `<p class="small muted" style="margin:6px 0 0">Dots: individual students. Dash: class mean. Diamond: model probability. Blue triangle at 100: survived. Orange cross at 0: did not survive.</p>`);
    h += `<div class="grid2">` + DK.card("Wisdom of the crowd", DK.canvas("cCrowd", 240) + crowdText(cw, subs.length)) + DK.card("Passenger table", passTable(subs, model)) + `</div>`;
    h += groupSummary();
    return h;
  }
  function leaderboard(subs) {
    const rows = subs.slice().sort((a, b) => a.mae - b.mae || (a.nick < b.nick ? -1 : 1));
    return `<div class="scroll" style="max-height:520px;overflow:auto"><table><tr><th>Rank</th><th style="text-align:left">Student</th><th>MAE (pp)</th><th>RMSE (pp)</th><th>Brier</th></tr>${rows.map((s, i) =>
      `<tr class="${i < 3 ? "g" + (i + 1) : ""}"><td>${i < 3 ? ["1st", "2nd", "3rd"][i] : i + 1}</td><td style="text-align:left">${DK.esc(s.nick)}</td><td><b>${DK.f(s.mae, 1)}</b></td><td>${DK.f(s.rmse, 1)}</td><td>${DK.f(s.brier, 3)}</td></tr>`).join("")}</table></div>`;
  }
  function crowdText(cw, n) {
    const verdict = cw.mae < cw.median ? "The class average beats the median student" : "The class average does not beat the median student";
    return `<p class="small" style="margin:8px 0 0">The average of all ${n} estimates is <b>${DK.f(cw.mae, 1)} pp</b> from the model. Best individual: <b>${DK.f(cw.best, 1)}</b>; median student: <b>${DK.f(cw.median, 1)}</b>; mean student: ${DK.f(cw.mean, 1)}; worst: ${DK.f(cw.worst, 1)}. ${verdict}${cw.beaten ? ` and beats ${cw.beaten} of ${n} students (${Math.round(100 * cw.beaten / n)}%)` : ""}.</p>`;
  }
  function passTable(subs, model) {
    return `<div class="scroll"><table class="tw4"><tr><th>#</th><th>Passenger</th><th>Class</th><th>Sex</th><th>Age</th><th>Class mean</th><th>Model</th><th>Outcome</th></tr>${P.map((p, i) =>
      `<tr><td><b>${L[i]}</b></td><td style="text-align:left">${DK.esc(p.name)}</td><td>${p.cls}</td><td>${p.sex === "female" ? "F" : "M"}</td><td>${p.ageText.replace(" years", "").replace(" year", "")}</td><td>${DK.f(T.mean(col(subs, i)), 1)}%</td><td><b>${DK.f(model[i], 1)}%</b></td><td>${ACT[i] ? "Survived" : "Did not survive"}</td></tr>`).join("")}</table></div>`;
  }
  function groupSummary() {
    const rows = ["female", "male"].map((sx) => `<tr><td><b>${sx === "female" ? "Women" : "Men"}</b></td>${[1, 2, 3].map((c) => `<td>${Math.round(K.prob(c, sx, 30) * 100)}%</td>`).join("")}</tr>`).join("");
    return DK.card("The pattern: a 30-year-old by class and sex (built-in model)",
      `<table class="tw4" style="max-width:420px"><tr><th></th><th>1st class</th><th>2nd class</th><th>3rd class</th></tr>${rows}</table>
       <p class="small muted" style="margin:8px 0 0">Computed from the built-in coefficients (not from the edited values above). Class and sex dominate; the Female x 3rd-class interaction is why 3rd-class women fare so much worse than 1st- and 2nd-class women.</p>`);
  }

  function drawResult(root, subs, model) {
    const $ = (id) => root.querySelector("#" + id);
    if (!subs.length) return;
    const cw = crowd(subs, model), jit = (id) => ((((Number(id) || 0) * 2654435761) >>> 0) % 1000) / 1000 - 0.5;
    const pts = []; subs.forEach((s) => s.probs.forEach((v, i) => pts.push({ x: i + jit(s.id + i * 7) * 0.5, y: v, nick: s.nick })));
    const ds = [
      { label: "Students", data: pts, pointRadius: 3, backgroundColor: "#0072B244", borderColor: "#0072B2aa", order: 4 },
      { label: "Class mean", data: cw.avg.map((y, i) => ({ x: i, y })), pointStyle: "line", pointRadius: 16, borderWidth: 3, borderColor: NAVY, backgroundColor: NAVY, order: 2 },
      { label: "Model probability", data: model.map((y, i) => ({ x: i, y })), pointStyle: "rectRot", pointRadius: 9, borderWidth: 2, borderColor: "#fff", backgroundColor: BRASS, order: 1 },
      { label: "Survived (100)", data: ACT.map((a, i) => a ? { x: i, y: 103 } : null).filter(Boolean), pointStyle: "triangle", pointRadius: 9, borderColor: BLUE, backgroundColor: BLUE, order: 3 },
      { label: "Did not survive (0)", data: ACT.map((a, i) => a ? null : { x: i, y: -3 }).filter(Boolean), pointStyle: "crossRot", pointRadius: 9, borderWidth: 3, borderColor: VERM, backgroundColor: VERM, order: 3 }];
    DK.chart($("cStrip"), { type: "scatter", data: { datasets: ds }, options: {
      plugins: { tooltip: { callbacks: { label: (c) => c.dataset.label === "Students" ? `${c.raw.nick}: ${DK.f(c.raw.y, 1)}%` : `${c.dataset.label}: ${DK.f(c.raw.y, 1)}%` } } },
      scales: { x: { min: -0.6, max: N - 0.4, ticks: { stepSize: 1, autoSkip: false, callback: (v) => Number.isInteger(v) && v >= 0 && v < N ? tickLabel(v) : "" }, grid: { display: false } },
        y: { min: -8, max: 108, ticks: { callback: (v) => v >= 0 && v <= 100 ? v + "%" : "" }, title: { display: true, text: "Probability of survival (%)" } } } } });
    DK.chart($("cCrowd"), { type: "bar", data: { labels: ["Best student", "Class average", "Median student", "Mean student"], datasets: [{ label: "MAE (pp)", data: [cw.best, cw.mae, cw.median, cw.mean].map((v) => +v.toFixed(2)), backgroundColor: ["#b8902e", "#0a1a40", "#8a949c", "#8a949c"] }] },
      options: { indexAxis: "y", plugins: { legend: { display: false } }, scales: { x: { beginAtZero: true, title: { display: true, text: "Mean absolute error vs model (pp)" } } } } });
  }

  // ---------------- exports
  function csvRows(session, data) {
    const model = getModel(session);
    return score(subsOf(data), model).map((s) => { const r = { session: session.code, nickname: s.nick };
      L.forEach((l, i) => { r[l] = s.probs[i]; }); r.mae_pp = +s.mae.toFixed(3); r.rmse_pp = +s.rmse.toFixed(3); r.brier = +s.brier.toFixed(4); r.submitted_at = s.created_at; r.updated_at = s.updated_at; return r; });
  }
  function csvSummary(session, data) {
    const model = getModel(session), subs = subsOf(data);
    return P.map((p, i) => { const a = col(subs, i); return { passenger: L[i], name: p.nameOriginal, class: p.cls, sex: p.sex, age: p.age, fare: p.fare, embarked: p.embarked,
      n: a.length, class_mean: a.length ? +T.mean(a).toFixed(2) : "", class_median: a.length ? +T.median(a).toFixed(2) : "", class_sd: a.length ? +T.sd(a).toFixed(2) : "",
      model_p_pct: model[i], survived: ACT[i] }; });
  }

  // ---------------- demo: model + typical biases + noise + round numbers
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function demo() {
    const n = 30, R = rng(19120415), gauss = () => Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(2 * Math.PI * R()), players = DK.fakePlayers(n), now = Date.now();
    const subs = players.map((pl, k) => {
      const noise = 6 + R() * 14, shift = gauss() * 4, round = R() < 0.5 ? 10 : R() < 0.6 ? 5 : 0, anchor = R() < 0.1;
      const probs = P.map((p, i) => {
        let v = BUILTIN[i] + shift + gauss() * noise;
        if (p.cls === 3 && p.sex === "female") v += 18;
        if (p.cls === 1 && p.sex === "male") v -= 18;
        if (anchor) v = 38 + gauss() * 4;
        v = Math.max(0, Math.min(100, v));
        return round ? Math.round(v / round) * round : Math.round(v);
      });
      const t = new Date(now - (n - k) * 15000).toISOString();
      return { id: k + 1, player_id: pl.id, kind: "main", data: { probs }, label: null, guess: null, created_at: t, updated_at: t };
    });
    return { players, subs };
  }

  window.FRAUD_GAMES.titanic = { key: "titanic", title: "Titanic", codePrefix: "SHIP", defaults: T.DEFAULTS, params: [], render, demo, csvRows, csvSummary };
})();
