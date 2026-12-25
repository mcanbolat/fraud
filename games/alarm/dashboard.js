// Instructor dashboard: Set the Alarm.
// Before the reveal: submission count, optional (hidden by default) distribution of the class's lines.
// After the reveal: cost curves, guess vs truth, confusion matrices, ROC and precision-recall,
// leaderboard and teaching notes. Everything is computed from past.js / key.js by model.js.
(function () {
  const M = ALARM, D = M.DEFAULTS, NOW = ALARM_NOW;
  const BLUE = "#0072B2", ORANGE = "#D55E00", INK = "#18201d", GREEN = "#00533e";
  const showLines = {};                          // session id -> bool (toggle, default hidden)
  const usd = (n) => "$" + Math.round(n).toLocaleString("en-US");
  const pct = (x) => x == null || !isFinite(x) ? "–" : (x * 100 > 0 && x * 100 < 10 ? +(x * 100).toFixed(1) : Math.round(x * 100)) + "%";
  const lineTxt = (t) => t >= M.NEVER ? "never" : t;
  const TASKS = [{ k: "t1", n: 1, check: M.CHECK1, color: BLUE }, { k: "t2", n: 2, check: M.CHECK2, color: ORANGE }];
  TASKS.forEach((q) => { q.sweep = M.sweep(NOW, M.MISS, q.check); q.best = M.best(NOW, M.MISS, q.check); });

  const css = document.createElement("style");
  css.textContent = `.fit-alarm{contain:inline-size}.fit-alarm .grid2>*{min-width:0}.cm td,.cm th{border:1px solid var(--rule);text-align:center;padding:8px}.cm td b{font-size:20px;display:block}.cm .good{background:#e3f3ea}.cm .bad{background:#fbeceb}
  .notes{margin:0;padding-left:18px}.notes li{margin-bottom:6px}`;
  document.head.appendChild(css);

  function subsOf(data) {
    const P = Object.fromEntries((data.players || []).map((p) => [p.id, p]));
    return (data.subs || []).filter((s) => s.kind === "main").sort((a, b) => (a.id > b.id) - (a.id < b.id))
      .map((s) => { const d = M.clean(s.data); if (!d) return null;
        const c1 = M.confusion(NOW, d.t1), cost1 = M.cost(NOW, d.t1, M.MISS, M.CHECK1), cost2 = M.cost(NOW, d.t2, M.MISS, M.CHECK2);
        return { id: s.id, nick: (P[s.player_id] || {}).nickname || "", t1: d.t1, t2: d.t2, g: d.g, a: d.a, cost1, cost2, total: cost1 + cost2,
          truth: c1.precision == null ? null : c1.precision * 100, created_at: s.created_at, updated_at: s.updated_at }; })
      .filter(Boolean);
  }
  const median = (a) => { a = a.filter((x) => x != null).sort((x, y) => x - y); if (!a.length) return null; const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };

  let last = null;
  function render(el, session, data, act) {
    last = { el, session, data, act };
    const subs = subsOf(data), revealed = !!session.revealed, show = revealed || !!showLines[session.id];
    const sig = JSON.stringify([session.id, revealed, show, (data.players || []).length, subs.map((s) => [s.id, s.nick, s.t1, s.t2, s.g, s.a])]);
    const root0 = el.firstElementChild;
    if (root0 && root0.__sig === sig) return;
    DK.reset();
    const root = document.createElement("div"); root.__sig = sig;
    root.className = "fit-alarm";
    root.innerHTML = head(session, data, subs, revealed, show) + (!revealed && show && subs.length ? DK.card("Where the class set the alarm", DK.canvas("cDist", 300)) : "") + (revealed ? resultBody(subs) : "");
    el.innerHTML = ""; el.appendChild(root);
    if (!revealed && show && subs.length) drawDist(root, subs);
    if (revealed) drawResult(root, subs);
    const $ = (id) => root.querySelector("#" + id);
    const tb = $("btnLines"); if (tb) tb.onclick = () => { showLines[session.id] = !showLines[session.id]; render(last.el, last.session, last.data, last.act); };
    const rb = $("btnReveal");
    if (rb) rb.onclick = async () => {
      if (!subs.length) { alert("No submissions yet."); return; }
      if (!confirm(`Reveal now? ${subs.length} students have submitted. Students can no longer submit or change their answers after the reveal.`)) return;
      rb.disabled = true;
      try { await act.setRevealed(true); } catch (e) { alert(e.message); rb.disabled = false; }
    };
    const hb = $("btnHide");
    if (hb) hb.onclick = async () => { try { await act.setRevealed(false); } catch (e) { alert(e.message); } };
  }

  function head(session, data, subs, revealed, show) {
    if (revealed) return `<div class="card"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><h2 style="margin:0;flex:1">Results</h2>
        <span class="pill open">Revealed</span><button class="ghost sm" id="btnHide">Hide results again</button></div></div>`;
    return DK.kpis([["Joined", (data.players || []).length], ["Submitted", subs.length]]) +
      `<div class="card"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
        <h2 style="margin:0;flex:1">Set the Alarm</h2>
        <button class="ghost sm" id="btnLines">${show ? "Hide class lines" : "Show class lines"}</button>
        <button class="gold" id="btnReveal" ${subs.length ? "" : "disabled"}>Reveal</button></div>
       <p class="small muted" style="margin:8px 0 0">Students set an alarm line on last month's risk scores for two checking costs, then guess how often an alarm is right. Class lines are hidden by default so the projector does not steer anyone. <b>Reveal</b> applies every line to this month's data and locks submissions.</p>
       ${subs.length ? "" : `<p class="muted" style="margin:10px 0 0">Waiting for submissions. Students join with code <b>${DK.esc(session.code)}</b>.</p>`}</div>`;
  }

  function drawDist(root, subs) {
    const labels = [], bins = [];
    for (let lo = 0; lo <= 100; lo += 5) { bins.push([lo, lo === 100 ? 101 : lo + 4]); labels.push(lo === 100 ? "100+" : lo + "–" + (lo + 4)); }
    DK.chart(root.querySelector("#cDist"), { type: "bar", data: { labels, datasets: TASKS.map((q) => ({ label: `Task ${q.n} ($${q.check} per check)`, backgroundColor: q.color,
      data: bins.map(([lo, hi]) => subs.filter((s) => s[q.k] >= lo && s[q.k] <= hi).length) })) },
      options: { scales: { x: { title: { display: true, text: "Alarm line (score)" } }, y: { beginAtZero: true, ticks: { precision: 0 }, title: { display: true, text: "Students" } } } } });
  }

  // ---------------------------------------------------------------- after reveal
  function matrix(q) {
    const c = q.best;
    return `<div><p style="margin:0 0 6px"><b>Task ${q.n}: $${q.check} per check.</b> Best line ${lineTxt(c.t)}, cost ${usd(c.cost)}.</p>
      <div class="scroll"><table class="cm"><tr><th></th><th>Alarm</th><th>No alarm</th></tr>
      <tr><th>Fraud</th><td class="good"><b>${c.tp}</b>caught</td><td class="bad"><b>${c.fn}</b>missed</td></tr>
      <tr><th>Honest</th><td class="bad"><b>${c.fp}</b>false alarm</td><td class="good"><b>${c.tn}</b>left alone</td></tr></table></div>
      <p class="small muted" style="margin:6px 0 0">Right when it rings: ${pct(c.precision)} · frauds caught: ${pct(c.recall)} · accuracy: ${pct(c.accuracy)}</p></div>`;
  }
  function resultBody(subs) {
    const nobody = M.confusion(NOW, M.NEVER), med = median(subs.map((s) => s.truth)), medG = median(subs.map((s) => s.g));
    const right = subs.filter((s) => Math.abs(s.a - nobody.accuracy * 100) <= 0.5).length;
    let h = DK.kpis([["Students", subs.length], ["Best line, $10", `${lineTxt(TASKS[0].best.t)} · ${usd(TASKS[0].best.cost)}`], ["Best line, $100", `${lineTxt(TASKS[1].best.t)} · ${usd(TASKS[1].best.cost)}`],
      ["Median guess: alarm is fraud", medG == null ? "–" : Math.round(medG) + "%"], ["Median truth at own line", med == null ? "–" : pct(med / 100)], ["Knew “nobody” is 98% right", subs.length ? `${right} of ${subs.length}` : "–"]]);
    h += `<div class="grid2">` + TASKS.map((q) => DK.card(`Task ${q.n}: cost by alarm line ($${q.check} per check)`, DK.canvas("cCost" + q.n, 300) +
      `<p class="small muted" style="margin:6px 0 0">Curve: this month's cost at every line. Dots: students' lines (bigger = more students). Diamond: cheapest line.${q.n === 2 ? " The axis is cut at $40,000; very low lines cost up to $200,000." : ""}</p>`)).join("") + `</div>`;
    h += DK.card("Task 3: “when the alarm rings, what is the chance it is fraud?”", DK.canvas("cGuess", 280) +
      `<p class="small muted" style="margin:6px 0 0">Guess = what the student said. Truth = the share of that student's own task 1 alarms that were fraud (students whose line never rings have none). The class treats a ringing alarm as much stronger evidence than it is when guesses sit far to the right of the truth.</p>`);
    h += DK.card("Confusion matrices at the best lines (this month)", `<div class="grid2">${TASKS.map(matrix).join("")}</div>
      <p class="small muted" style="margin:10px 0 0">Flagging nobody costs ${usd(M.cost(NOW, M.NEVER, M.MISS, M.CHECK1))} and is ${pct(nobody.accuracy)} accurate. The best $10 line is only ${pct(TASKS[0].best.accuracy)} accurate, yet costs just ${usd(TASKS[0].best.cost)}.</p>`);
    h += `<div class="grid2">` + DK.card(`ROC curve · AUC ${DK.f(M.auc(NOW), 3)}`, DK.canvas("cRoc", 320) +
      `<p class="small muted" style="margin:6px 0 0">Share of frauds caught against share of honest transactions flagged. With only 2% fraud it looks flattering: a 10% false alarm rate sounds small, but 10% of 1,960 honest transactions is 196 false alarms for at most 40 frauds.</p>`) +
      DK.card(`Precision–recall curve · average precision ${DK.f(M.averagePrecision(NOW), 3)}`, DK.canvas("cPr", 320) +
      `<p class="small muted" style="margin:6px 0 0">How often an alarm is right against the share of frauds caught. Guessing at random would sit at 2% (dashed). The diamonds in both charts are the two best lines.</p>`) + `</div>`;
    h += DK.card("Leaderboard: total cost of tasks 1 and 2 (lower is better)", board(subs));
    h += DK.card("Teaching notes", `<ul class="notes">
      <li><b>The line is a business decision, not a property of the score.</b> Same scores, dearer checks: the best line moves up from ${lineTxt(TASKS[0].best.t)} to ${lineTxt(TASKS[1].best.t)}.</li>
      <li><b>Break-even chance.</b> Check a transaction when p × $500 &gt; checking cost: p above ${pct(M.breakEven(M.MISS, M.CHECK1))} at $10, above ${pct(M.breakEven(M.MISS, M.CHECK2))} at $100. That p is the chance for transactions right at the line, not the average over all alarms.</li>
      <li><b>Base rate.</b> With 40 frauds in 2,000, most alarms are false even from a good score (${pct(TASKS[0].best.precision)} right at line ${lineTxt(TASKS[0].best.t)}).</li>
      <li><b>Accuracy misleads</b> for rare events: flagging nobody is ${pct(nobody.accuracy)} accurate.</li>
      <li><b>The best line was found using this month's answers.</b> In practice it is chosen on past data, so ask: would last month's best line (${lineTxt(M.best(ALARM_PAST, M.MISS, M.CHECK1).t)} at $10, ${lineTxt(M.best(ALARM_PAST, M.MISS, M.CHECK2).t)} at $100) have done as well?</li></ul>`);
    return h;
  }
  function board(subs) {
    if (!subs.length) return `<p class="muted">No submissions.</p>`;
    const rows = subs.slice().sort((a, b) => a.total - b.total || (a.nick < b.nick ? -1 : 1));
    return DK.table(["Student", "Line 1", "Cost 1", "Line 2", "Cost 2", "Total"], rows.map((s, i) => [`${i + 1}. ${DK.esc(s.nick)}`, lineTxt(s.t1), usd(s.cost1), lineTxt(s.t2), usd(s.cost2), `<b>${usd(s.total)}</b>`]));
  }

  function drawResult(root, subs) {
    const $ = (id) => root.querySelector("#" + id);
    TASKS.forEach((q) => {
      const cap = q.n === 2 ? 40000 : null, n = {};
      subs.forEach((s) => { n[s[q.k]] = (n[s[q.k]] || 0) + 1; });
      const pt = (t) => ({ x: t, y: cap ? Math.min(cap, q.sweep[t].cost) : q.sweep[t].cost, t });
      const dots = Object.keys(n).map(Number);
      DK.chart($("cCost" + q.n), { type: "scatter", data: { datasets: [
        { label: "Cheapest line", data: [pt(q.best.t)], pointStyle: "rectRot", pointRadius: 10, borderWidth: 3, borderColor: GREEN, backgroundColor: "#fff0", order: 1 },
        { label: "Students", data: dots.map(pt), backgroundColor: INK + "99", borderColor: INK, pointRadius: dots.map((t) => 2 + 2 * Math.sqrt(n[t])), order: 2 },
        { label: "Cost", type: "line", pointStyle: "line", data: q.sweep.map((c) => ({ x: c.t, y: c.cost })), borderColor: q.color, borderWidth: 2, pointRadius: 0, order: 3 }] },
        options: { plugins: { legend: { position: "bottom", labels: { usePointStyle: true } }, tooltip: { callbacks: { label: (c) => { const t = c.raw.t != null ? c.raw.t : c.raw.x; return `line ${lineTxt(t)}: ${usd(q.sweep[t].cost)}` + (c.dataset.label === "Students" ? ` (${n[t]} students)` : ""); } } } },
          scales: { x: { min: 0, max: 102, title: { display: true, text: "Alarm line (score; 101 = never)" } }, y: { min: 0, max: cap || undefined, title: { display: true, text: "Cost this month" }, ticks: { callback: (v) => "$" + v / 1000 + "k" } } } } });
    });
    const bin = (v) => Math.min(9, Math.floor(v / 10)), hist = (a) => { const h = new Array(10).fill(0); a.forEach((v) => { if (v != null) h[bin(v)]++; }); return h; };
    DK.chart($("cGuess"), { type: "bar", data: { labels: Array.from({ length: 10 }, (_, i) => `${i * 10}–${i === 9 ? 100 : i * 10 + 9}%`), datasets: [
      { label: "Guess", data: hist(subs.map((s) => s.g)), backgroundColor: ORANGE }, { label: "Truth at own line", data: hist(subs.map((s) => s.truth)), backgroundColor: BLUE }] },
      options: { scales: { x: { title: { display: true, text: "Chance that an alarm is fraud" } }, y: { beginAtZero: true, ticks: { precision: 0 }, title: { display: true, text: "Students" } } } } });
    const curve = (id, pts, baseline, xt, yt, at) => DK.chart($(id), { type: "scatter", data: { datasets: [
      { label: "Best $10 line", data: [at(TASKS[0].best)], pointStyle: "rectRot", pointRadius: 8, borderWidth: 2, borderColor: INK, backgroundColor: BLUE, order: 1 },
      { label: "Best $100 line", data: [at(TASKS[1].best)], pointStyle: "rectRot", pointRadius: 8, borderWidth: 2, borderColor: INK, backgroundColor: ORANGE, order: 1 },
      { label: "Score", type: "line", pointStyle: "line", data: pts, borderColor: GREEN, borderWidth: 2, pointRadius: 0, order: 2 },
      { label: "Random guessing", type: "line", pointStyle: "line", data: baseline, borderColor: "#9aa5a0", borderDash: [6, 4], borderWidth: 1.5, pointRadius: 0, order: 3 }] },
      options: { plugins: { legend: { position: "bottom", labels: { usePointStyle: true } }, tooltip: { callbacks: { label: (c) => `${xt}: ${pct(c.raw.x)}, ${yt.toLowerCase()}: ${pct(c.raw.y)}` } } },
        scales: { x: { type: "linear", min: 0, max: 1, title: { display: true, text: xt }, ticks: { callback: (v) => Math.round(v * 100) + "%" } }, y: { min: 0, max: 1, title: { display: true, text: yt }, ticks: { callback: (v) => Math.round(v * 100) + "%" } } } } });
    const base = M.confusion(NOW, 0).precision;
    curve("cRoc", M.roc(NOW), [{ x: 0, y: 0 }, { x: 1, y: 1 }], "Honest transactions flagged", "Frauds caught", (c) => ({ x: c.fpr, y: c.recall }));
    curve("cPr", M.prPoints(NOW), [{ x: 0, y: base }, { x: 1, y: base }], "Frauds caught", "Alarms that are fraud", (c) => ({ x: c.recall, y: c.precision }));
  }

  // ---------------------------------------------------------------- exports
  function csvRows(session, data) {
    return subsOf(data).map((s) => ({ session: session.code, nickname: s.nick, t1: s.t1, t2: s.t2, guess_pct: s.g, nobody_accuracy_guess_pct: s.a,
      cost_task1: session.revealed ? s.cost1 : "", cost_task2: session.revealed ? s.cost2 : "", total_cost: session.revealed ? s.total : "",
      true_chance_pct: session.revealed && s.truth != null ? +s.truth.toFixed(2) : "", submitted_at: s.created_at, updated_at: s.updated_at }));
  }
  function csvSummary(session) {
    if (!session.revealed) return [{ note: "Reveal the results first to export the cost table." }];
    return TASKS[0].sweep.map((c, t) => ({ line: t, alarms: c.alarms, caught: c.tp, false_alarms: c.fp, missed: c.fn, cost_check10: c.cost, cost_check100: TASKS[1].sweep[t].cost }));
  }

  // ---------------------------------------------------------------- demo
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function demo() {
    const n = 30, R = rng(60606), players = DK.fakePlayers(n), now = Date.now();
    const around = (m, sd) => Math.max(0, Math.min(101, Math.round(m + sd * (R() + R() + R() - 1.5) * 2)));
    const subs = players.map((p, i) => {
      const t1 = around(47, 13), t2 = Math.max(t1 - 3, around(64, 12));
      const g = R() < 0.8 ? 60 + 5 * Math.floor(R() * 7) : 10 + 5 * Math.floor(R() * 8);
      const r = R(), a = r < 0.35 ? 98 : r < 0.5 ? 2 : r < 0.75 ? 50 : 5 * Math.floor(R() * 18);
      const t = new Date(now - (n - i) * 15000).toISOString();
      return { id: i + 1, player_id: p.id, kind: "main", data: { t1, t2, g, a }, label: null, guess: null, created_at: t, updated_at: t };
    });
    return { players, subs };
  }

  window.FRAUD_GAMES.alarm = { key: "alarm", title: "Set the Alarm", codePrefix: "BELL", defaults: D, params: [], render, demo, csvRows, csvSummary };
})();
