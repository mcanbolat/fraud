// Instructor dashboard: Fool the Detector.
// Before the reveal: submission count, optional (hidden by default) planned totals.
// After the reveal: map of the detector's score with every class purchase, leaderboard,
// comparison of the three defences and teaching notes.
(function () {
  const M = FOOL, D = M.DEFAULTS, DET = FOOL_DETECTOR, HIST = FOOL_HISTORY;
  const COL = ["#9aa5a0", "#0072B2", "#00533e"], SHORT = ["$500 rule", "Detector", "Detector + daily"];
  const showTotals = {};                          // session id -> bool (toggle, default hidden)
  const usd = (n) => "$" + Math.round(n).toLocaleString("en-US");

  function subsOf(data) {
    const P = Object.fromEntries((data.players || []).map((p) => [p.id, p]));
    return (data.subs || []).filter((s) => s.kind === "main").sort((a, b) => (a.id > b.id) - (a.id < b.id))
      .map((s) => { const d = M.clean(s.data); return d && { id: s.id, nick: (P[s.player_id] || {}).nickname || "", p: d.p, total: M.total(d.p), created_at: s.created_at, updated_at: s.updated_at }; })
      .filter(Boolean);
  }

  const css = document.createElement("style");
  css.textContent = `.fit-fool{contain:inline-size}.fit-fool .grid2>*{min-width:0}`;
  document.head.appendChild(css);

  let last = null;
  function render(el, session, data, act) {
    last = { el, session, data, act };
    const subs = subsOf(data), revealed = !!session.revealed, show = !revealed && !!showTotals[session.id];
    const sig = JSON.stringify([session.id, revealed, show, (data.players || []).length, subs.map((s) => [s.id, s.nick, s.p])]);
    const root0 = el.firstElementChild;
    if (root0 && root0.__sig === sig) return;
    DK.reset();
    const root = document.createElement("div"); root.__sig = sig;
    root.className = "fit-fool";
    if (revealed) subs.forEach((s) => { s.o = M.outcome(s.p); });
    root.innerHTML = head(session, data, subs, revealed, show) + (show && subs.length ? DK.card("Planned totals (5 purchases)", DK.canvas("cPlan", 280)) : "") + (revealed ? resultBody(subs) : "");
    el.innerHTML = ""; el.appendChild(root);
    if (show && subs.length) histChart(root.querySelector("#cPlan"), [["Students", subs.map((s) => s.total), "#00533e"]], "Planned total");
    if (revealed) drawResult(root, subs);
    const $ = (id) => root.querySelector("#" + id);
    const tb = $("btnTotals"); if (tb) tb.onclick = () => { showTotals[session.id] = !showTotals[session.id]; render(last.el, last.session, last.data, last.act); };
    const rb = $("btnReveal");
    if (rb) rb.onclick = async () => {
      if (!subs.length) { alert("No submissions yet."); return; }
      if (!confirm(`Reveal now? ${subs.length} students have submitted. Students can no longer submit or change their plans after the reveal.`)) return;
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
        <h2 style="margin:0;flex:1">Fool the Detector</h2>
        <button class="ghost sm" id="btnTotals">${show ? "Hide planned totals" : "Show planned totals"}</button>
        <button class="gold" id="btnReveal" ${subs.length ? "" : "disabled"}>Reveal</button></div>
       <p class="small muted" style="margin:8px 0 0">Students play the thief in a simulation: they plan 5 purchases that they hope will look like the card owner's. <b>Reveal</b> shows what the detector blocks (on the student phones too) and locks submissions.</p>
       ${subs.length ? "" : `<p class="muted" style="margin:10px 0 0">Waiting for submissions. Students join with code <b>${DK.esc(session.code)}</b>.</p>`}</div>`;
  }

  // grouped histogram of dollar amounts
  const BINS = [[0, 0, "$0"], [0, 100, "$1–100"], [100, 200, "$101–200"], [200, 350, "$201–350"], [350, 500, "$351–500"], [500, 1000, "$501–1,000"], [1000, 2500, "$1,001–2,500"], [2500, Infinity, "over $2,500"]];
  function histChart(canvas, series, title) {
    DK.chart(canvas, { type: "bar", data: { labels: BINS.map((b) => b[2]), datasets: series.map(([label, vals, color]) => ({ label, backgroundColor: color,
      data: BINS.map(([lo, hi]) => vals.filter((v) => hi === 0 ? v === 0 : v > lo && v <= hi).length) })) },
      options: { plugins: { legend: { display: series.length > 1, position: "bottom" } }, scales: { x: { title: { display: true, text: title } }, y: { beginAtZero: true, ticks: { precision: 0 }, title: { display: true, text: "Students" } } } } });
  }

  // ---------------------------------------------------------------- after reveal
  function stats(subs) {
    return M.DEFENCES.map(([k]) => ({ k, mean: subs.length ? DK.mean(subs.map((s) => s.o[k].stolen)) : 0, stopped: subs.length ? subs.filter((s) => s.o[k].blocked).length / subs.length : null }));
  }
  function resultBody(subs) {
    const S = stats(subs), fa = M.falseAlarms(HIST);
    let h = DK.kpis([["Thieves", subs.length], ["Average planned", subs.length ? usd(DK.mean(subs.map((s) => s.total))) : "–"]].concat(S.map((s, i) => [`Average stolen: ${SHORT[i]}`, usd(s.mean)])));
    h += DK.card("The detector's view, with every class purchase", `<div><canvas id="cMap"></canvas></div>${M.scaleHtml()}
      <p class="small muted" style="margin:6px 0 0">○ purchase that passes the detector on its own · ✕ purchase that raises an alarm on its own · blue dots: the owner's history.</p>`);
    h += `<div class="grid2">` + DK.card("Average amount stolen under three defences", DK.canvas("cStolen", 270)) + DK.card("Thieves stopped (%)", DK.canvas("cStopped", 270)) + `</div>`;
    h += DK.card("How much each thief got away with", DK.canvas("cHist", 290));
    h += DK.card("False alarms on the owner's own history", DK.table(["Defence", "False alarms", "Rate"], [
      [M.DEFENCES[0][1], `${fa.rule} of ${fa.n}`, DK.f(fa.rule / fa.n * 100, 1) + "%"],
      [M.DEFENCES[1][1], `${fa.single.length} of ${fa.n}`, DK.f(fa.single.length / fa.n * 100, 1) + "%"],
      ["Daily pattern check", "not measurable", "–"]]) +
      `<p class="small muted" style="margin:6px 0 0">Detector false alarms: ${fa.single.map((x) => `${M.money(x[0])} at ${M.clock(x[1])}`).join(", ") || "none"}. The history has no dates, so whole days cannot be replayed for the daily check. These are the same purchases the detector learned from, so a new month would probably show more false alarms.</p>`);
    h += DK.card("Leaderboard: amount stolen", board(subs));
    h += DK.card("Teaching notes", `<ul style="margin:0;padding-left:18px">
      <li><b>No fraud labels needed.</b> The isolation forest (${DET.TREES} random trees, alarm at score ${DET.THRESHOLD.toFixed(2)}) learned only the owner's normal purchases. Points that random splits isolate quickly get high scores.</li>
      <li><b>Unusual is not the same as fraud.</b> The owner's own large weekend purchases look suspicious too. Every alarm has a cost: an annoyed customer, a phone call, a lost sale.</li>
      <li><b>Thieves imitate normal behaviour.</b> A fixed $500 rule is easy to stay under; a model of this owner's habits is harder, and still beatable by copying those habits.</li>
      <li><b>Point versus collective anomalies.</b> Each purchase can be ordinary while the set of them in one day is not. That takes a detector that looks across time.</li>
      <li><b>Concept drift.</b> Habits change (a move, a new job, the holidays). A detector trained on old behaviour starts raising false alarms, or misses fraud, unless it is retrained.</li></ul>`);
    return h;
  }
  function board(subs) {
    if (!subs.length) return `<p class="muted">No submissions.</p>`;
    const rows = subs.slice().sort((a, b) => b.o.single.stolen - a.o.single.stolen || b.o.full.stolen - a.o.full.stolen || (a.nick < b.nick ? -1 : 1));
    return DK.table(["Thief", "Planned"].concat(SHORT), rows.map((s, i) => [`${i + 1}. ${DK.esc(s.nick)}`, usd(s.total), usd(s.o.rule.stolen), `<b>${usd(s.o.single.stolen)}</b>`, usd(s.o.full.stolen)]));
  }
  function drawResult(root, subs) {
    const $ = (id) => root.querySelector("#" + id);
    const marks = [];
    subs.forEach((s) => s.p.forEach((x, i) => marks.push({ a: x[0], h: x[1], shape: s.o.scores[i] >= DET.THRESHOLD ? "block" : "pass" })));
    const map = () => M.drawMap($("cMap"), { history: HIST, marks, small: true, height: Math.min(460, Math.max(320, Math.round($("cMap").parentNode.clientWidth * 0.55))) });
    requestAnimationFrame(() => { if ($("cMap").isConnected) map(); });
    const S = stats(subs);
    const bar = (id, vals, title, fmt, max) => DK.chart($(id), { type: "bar", data: { labels: SHORT, datasets: [{ label: title, data: vals, backgroundColor: COL }] },
      options: { plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => fmt(c.raw) } } }, scales: { y: { beginAtZero: true, max, title: { display: true, text: title }, ticks: { callback: (v) => fmt(v) } } } } });
    bar("cStolen", S.map((s) => +s.mean.toFixed(2)), "Average stolen", usd);
    bar("cStopped", S.map((s) => Math.round((s.stopped || 0) * 100)), "Thieves stopped", (v) => v + "%", 100);
    histChart($("cHist"), M.DEFENCES.map(([k], i) => [SHORT[i], subs.map((s) => s.o[k].stolen), COL[i]]), "Amount stolen");
  }

  // ---------------------------------------------------------------- exports
  function csvRows(session, data) {
    return subsOf(data).map((s) => { const r = { session: session.code, nickname: s.nick };
      s.p.forEach((x, i) => { r["amount" + (i + 1)] = x[0]; r["hour" + (i + 1)] = x[1]; });
      r.planned_total = s.total;
      const o = session.revealed ? M.outcome(s.p) : null;
      r.stolen_rule = o ? o.rule.stolen : ""; r.stolen_detector = o ? o.single.stolen : ""; r.stolen_detector_daily = o ? o.full.stolen : "";
      r.submitted_at = s.created_at; r.updated_at = s.updated_at; return r; });
  }
  function csvSummary(session, data) {
    if (!session.revealed) return [{ note: "Reveal the results first to export the purchase scores." }];
    const rows = [];
    subsOf(data).forEach((s) => { const o = M.outcome(s.p); s.p.forEach((x, i) => rows.push({ nickname: s.nick, order: i + 1, amount: x[0], hour: x[1], score: +o.scores[i].toFixed(3), alarm_on_its_own: o.scores[i] >= DET.THRESHOLD ? 1 : 0 })); });
    return rows;
  }

  // ---------------------------------------------------------------- demo
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function demo() {
    const n = 28, R = rng(70707), players = DK.fakePlayers(n), now = Date.now();
    const u = (lo, hi) => lo + R() * (hi - lo), buy = (a, h) => [Math.max(1, Math.min(5000, Math.round(a))), Math.round(Math.max(0, Math.min(24, h)) * 10) / 10];
    const styles = [
      () => [buy(u(900, 3000), u(1, 4)), buy(u(500, 2000), u(2, 5)), buy(u(300, 1500), u(3, 6)), buy(u(200, 900), u(4, 7)), buy(u(100, 600), u(5, 8))],   // greedy
      () => [buy(u(350, 490), u(9, 11)), buy(u(350, 499), u(11, 13)), buy(u(300, 490), u(14, 16)), buy(u(350, 499), u(17, 19)), buy(u(300, 490), u(20, 22))],   // just under $500
      () => [buy(u(4, 8), u(7.7, 8.5)), buy(u(20, 45), u(12, 13.3)), buy(u(60, 110), u(17, 18)), buy(u(90, 180), u(18.2, 19)), buy(u(70, 200), u(18.5, 19.6))],   // copycat
      () => [buy(u(20, 40), u(9, 11)), buy(u(40, 80), u(12, 14)), buy(u(60, 100), u(15, 16)), buy(u(100, 200), u(17, 19)), buy(u(150, 320), u(16, 20))],   // small first, then bigger
      () => [buy(u(40, 70), u(8, 9)), buy(u(40, 70), u(11.5, 13)), buy(u(50, 75), u(15, 16)), buy(u(50, 80), u(18, 19)), buy(u(40, 70), u(21, 22))]   // modest and spread out
    ];
    const subs = players.map((p, i) => {
      const t = new Date(now - (n - i) * 15000).toISOString();
      return { id: i + 1, player_id: p.id, kind: "main", data: M.clean({ p: styles[[0, 1, 2, 3, 2, 4, 3][i % 7]]() }), label: null, guess: null, created_at: t, updated_at: t };
    });
    return { players, subs };
  }

  window.FRAUD_GAMES.fool = { key: "fool", title: "Fool the Detector", codePrefix: "HEIST", defaults: D, params: [], render, demo, csvRows, csvSummary };
})();
