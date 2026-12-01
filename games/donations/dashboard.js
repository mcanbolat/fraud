// Instructor dashboard: Audit the Donors.
// Before the reveal: submission count, optional (hidden by default) class votes.
// After the reveal: Excel-style regression output, scatter with fitted lines and outliers,
// standard-residual chart, strategy comparison, top-10 table, per-student table.
// The outliers are found here by OLS (model.js); nothing about them is hardcoded.
(function () {
  const M = DONATIONS, D = M.DEFAULTS;
  const OCC = { "Teacher": "#0072B2", "Software engineer": "#E69F00", "Physician": "#CC79A7" };   // colorblind-safe
  const RED = "#c62828", INK = "#18201d", GREY = "#9aa5a0";
  const showVotes = {};                          // session id -> bool (toggle, default hidden)
  const usd = (n) => (n < 0 ? "-$" : "$") + Math.round(Math.abs(n)).toLocaleString("en-US");
  const MODEL = M.fit(), SIMPLE = M.fitSimple(), BY = Object.fromEntries(MODEL.taxpayers.map((t) => [t.id, t]));

  const css = document.createElement("style");
  css.textContent = `.sigtbl td:first-child,.sigtbl th:first-child{text-align:left}.xl{font-size:13.5px}.xl th{background:#eef3f0;text-transform:none;letter-spacing:0;font-size:13px;color:var(--ink)}
  .xl td,.xl th{border:1px solid var(--rule);padding:4px 8px}.xl caption{caption-side:top;text-align:left;font-weight:700;padding:4px 0}
  .interp{margin:8px 0 0;padding-left:18px;font-size:13.5px}.interp li{margin-bottom:3px}.out td{background:#fbeceb}.lg{display:flex;gap:14px;flex-wrap:wrap;font-size:12.5px;color:var(--muted);margin-top:6px}`;
  document.head.appendChild(css);

  function subsOf(data, k) {
    const P = Object.fromEntries((data.players || []).map((p) => [p.id, p]));
    const target = M.STRATEGIES.regression(MODEL, k);
    return (data.subs || []).filter((s) => s.kind === "main" && s.data && Array.isArray(s.data.picks) && s.data.picks.length)
      .sort((a, b) => (a.id > b.id) - (a.id < b.id))
      .map((s) => ({ id: s.id, nick: (P[s.player_id] || {}).nickname || "", picks: s.data.picks, reason: s.data.reason || null,
        hits: M.hits(s.data.picks, target), created_at: s.created_at, updated_at: s.updated_at }));
  }
  function votesOf(subs) {
    const v = {}; subs.forEach((s) => s.picks.forEach((id) => { v[id] = (v[id] || 0) + 1; })); return v;
  }
  const topVoted = (votes, k) => Object.keys(votes).map(Number).sort((a, b) => votes[b] - votes[a] || a - b).slice(0, k);
  const label = (id) => { const t = BY[id]; return t ? `#${id} ${t.occ} ${usd(t.donation)}` : "#" + id; };

  let last = null;
  function render(el, session, data, act) {
    last = { el, session, data, act };
    const k = Number((session.params || {}).k) || D.k;
    const subs = subsOf(data, k), revealed = !!session.revealed, show = revealed || !!showVotes[session.id];
    const sig = JSON.stringify([session.id, revealed, show, k, (data.players || []).length, subs.map((s) => [s.id, s.nick, s.picks.join(","), s.reason])]);
    const root0 = el.firstElementChild;
    if (root0 && root0.__sig === sig) return;
    DK.reset();
    const root = document.createElement("div"); root.__sig = sig;
    const votes = votesOf(subs);
    root.innerHTML = head(session, data, subs, revealed, show) + (show ? votesBody(subs, votes, k, revealed) : "") + (revealed ? resultBody(subs, votes, k) : "");
    el.innerHTML = ""; el.appendChild(root);
    if (show) drawVotes(root, subs, votes);
    if (revealed) drawResult(root, subs, votes, k);
    const $ = (id) => root.querySelector("#" + id);
    const tb = $("btnVotes"); if (tb) tb.onclick = () => { showVotes[session.id] = !showVotes[session.id]; render(last.el, last.session, last.data, last.act); };
    const rb = $("btnReveal");
    if (rb) rb.onclick = async () => {
      if (!subs.length) { alert("No submissions yet."); return; }
      if (!confirm(`Reveal now? ${subs.length} students have submitted. Students can no longer submit or change their picks after the reveal.`)) return;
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
        <h2 style="margin:0;flex:1">Audit the Donors</h2>
        <button class="ghost sm" id="btnVotes">${show ? "Hide class votes" : "Show class votes"}</button>
        <button class="gold" id="btnReveal" ${subs.length ? "" : "disabled"}>Reveal</button></div>
       <p class="small muted" style="margin:8px 0 0">Each student picks the ${D.k} most suspicious of 100 returns. Class votes are hidden by default so the projector does not steer the discussion. <b>Reveal</b> runs the regression, shows the outliers (and scores on student phones) and locks submissions.</p>
       ${subs.length ? "" : `<p class="muted" style="margin:10px 0 0">Waiting for submissions. Students join with code <b>${DK.esc(session.code)}</b>.</p>`}</div>`;
  }

  function votesBody(subs, votes, k, revealed) {
    if (!subs.length || revealed) return "";
    return `<div class="grid2">` + DK.card("Most-picked taxpayers (top 15)", DK.canvas("cVotes", 380)) + DK.card("What drove the choice?", DK.canvas("cReasons", 380)) + `</div>`;
  }
  function drawVotes(root, subs, votes) {
    if (!root.querySelector("#cVotes")) return;
    const top = Object.keys(votes).map(Number).sort((a, b) => votes[b] - votes[a] || a - b).slice(0, 15);
    DK.chart(root.querySelector("#cVotes"), { type: "bar", data: { labels: top.map(label), datasets: [{ label: "Votes", data: top.map((id) => votes[id]), backgroundColor: top.map((id) => OCC[BY[id].occ]) }] },
      options: { indexAxis: "y", plugins: { legend: { display: false } }, scales: { x: { beginAtZero: true, ticks: { precision: 0 }, title: { display: true, text: "Students who picked it" } } } } });
    const rs = Object.keys(M.REASONS), cnt = rs.map((r) => subs.filter((s) => s.reason === r).length), none = subs.filter((s) => !s.reason).length;
    DK.chart(root.querySelector("#cReasons"), { type: "bar", data: { labels: rs.map((r) => M.REASONS[r]).concat("No answer"),
      datasets: [{ label: "% of students", data: cnt.concat(none).map((c) => +(c * 100 / subs.length).toFixed(1)), backgroundColor: "#00533e" }] },
      options: { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { callback: (v) => v + "%" } } } } });
  }

  // ---------------------------------------------------------------- after reveal
  function coefNote(i, m) {
    const c = m.coef[i], p = m.p[i], sig = p < 0.05 ? "statistically significant" : `not statistically significant (p = ${DK.f(p, 3)})`;
    const ps = p < 0.001 ? "p < 0.001" : "p = " + DK.f(p, 3);
    if (i === 0) return `Intercept: a male teacher with $0 income would be predicted to give ${usd(c)}. Only a starting point; nobody has $0 income.`;
    if (i === 1) return `Income: each extra $1,000 of income goes with ${c >= 0 ? "+" : "-"}$${DK.f(Math.abs(c) * 1000, 1)} of donation, holding occupation and gender fixed (${ps}).`;
    if (i === 4) return `Female: women claim ${usd(Math.abs(c))} ${c >= 0 ? "more" : "less"} than men with the same income and occupation, but this is ${sig}.`;
    return `${m.names[i]}: ${usd(Math.abs(c))} ${c >= 0 ? "more" : "less"} than a teacher with the same income and gender, ${sig}.`;
  }
  function excelBlock(m) {
    const f = (x, d) => DK.f(x, d), pv = (p) => p < 0.00005 ? p.toExponential(2) : f(p, 4);
    const names = ["Intercept", "Income", "Software engineer", "Physician", "Female"];
    return `<div class="grid2"><div><table class="xl"><caption>SUMMARY OUTPUT</caption><tr><th colspan="2" style="text-align:left">Regression Statistics</th></tr>
      <tr><td>Multiple R</td><td>${f(m.multR, 4)}</td></tr><tr><td>R Square</td><td>${f(m.r2, 4)}</td></tr><tr><td>Adjusted R Square</td><td>${f(m.adjR2, 4)}</td></tr>
      <tr><td>Standard Error</td><td>${f(m.sigma, 2)}</td></tr><tr><td>Observations</td><td>${m.n}</td></tr></table>
      <p class="small muted" style="margin:8px 0 0">Income alone (donation ~ income) gives R Square ${f(SIMPLE.r2, 4)}. Occupation and gender add little to the fit, but they change <i>who stands out</i>.</p></div>
      <div class="scroll"><table class="xl"><tr><th></th><th>Coefficients</th><th>Standard Error</th><th>t Stat</th><th>P-value</th></tr>
      ${names.map((n, i) => `<tr><td>${n}</td><td>${f(m.coef[i], i === 1 ? 5 : 2)}</td><td>${f(m.se[i], i === 1 ? 5 : 2)}</td><td>${f(m.t[i], 3)}</td><td>${pv(m.p[i])}</td></tr>`).join("")}</table>
      <p class="small muted" style="margin:6px 0 0">Baseline = male teacher. Dummies: Software engineer, Physician, Female (1 = yes).</p></div></div>
      <ul class="interp">${names.map((n, i) => `<li>${DK.esc(coefNote(i, m))}</li>`).join("")}</ul>`;
  }

  function resultBody(subs, votes, k) {
    const m = MODEL, T = m.taxpayers.slice().sort((a, b) => b.stdResid - a.stdResid);
    const out = T.filter((t) => Math.abs(t.stdResid) > 3);
    let h = DK.kpis([["Students", subs.length], ["R Square", DK.f(m.r2, 3)], ["Outliers (|std resid| > 3)", out.length],
      ["Largest donation", usd(Math.max(...T.map((t) => t.donation)))], ["Class average score", subs.length ? DK.f(DK.mean(subs.map((s) => s.hits)), 2) + " / " + k : "–"]]);
    h += DK.card("Regression: donation ~ income + occupation + gender", excelBlock(m));
    h += DK.card("Donation vs income", DK.canvas("cScatter", 460) +
      `<div class="lg"><span>Lines: fitted donation by occupation (average gender mix)</span><span><b style="color:${RED}">Red ring + ID</b>: |standard residual| above 3</span><span><b>Diamond</b>: the class's 5 most-voted taxpayers</span></div>`);
    h += DK.card("Standard residuals, all 100 taxpayers (sorted)", DK.canvas("cRes", 300) +
      `<p class="small muted" style="margin:6px 0 0">Standard residual = residual / standard deviation of the residuals (what Excel's Regression tool reports). Dashed lines at ±2 and ±3. A donation far above what income, occupation and gender predict is the red flag, not the biggest donation.</p>`);
    h += `<div class="grid2">` + DK.card("Strategies: hits out of " + k, DK.canvas("cStrat", 300) +
      `<p class="small muted" style="margin:6px 0 0">Hit = one of the ${k} largest positive standard residuals. "Class vote" = the ${k} most-picked taxpayers.</p>`) +
      DK.card("Top 10 by standard residual", topTable(T.slice(0, 10), votes)) + `</div>`;
    h += DK.card("Students", studentTable(subs, k));
    return h;
  }
  function topTable(rows, votes) {
    return `<div class="scroll"><table><tr><th>ID</th><th>Occupation</th><th>Gender</th><th>Income</th><th>Donation</th><th>Predicted</th><th>Residual</th><th>Std resid</th><th>Votes</th></tr>${rows.map((t) =>
      `<tr class="${Math.abs(t.stdResid) > 3 ? "out" : ""}"><td>#${t.id}</td><td>${t.occ}</td><td>${t.gender}</td><td>${usd(t.income)}</td><td>${usd(t.donation)}</td><td>${usd(t.pred)}</td><td>${usd(t.resid)}</td><td><b>${DK.f(t.stdResid, 2)}</b></td><td>${votes[t.id] || 0}</td></tr>`).join("")}</table></div>`;
  }
  function studentTable(subs, k) {
    if (!subs.length) return `<p class="muted">No submissions.</p>`;
    const rows = subs.slice().sort((a, b) => b.hits - a.hits || (a.nick < b.nick ? -1 : 1));
    return `<div class="scroll"><table><tr><th>Student</th><th>Picks</th><th>Score</th><th>Reason</th></tr>${rows.map((s) =>
      `<tr><td>${DK.esc(s.nick)}</td><td style="text-align:left">${s.picks.map((id) => `#${id}`).join(", ")}</td><td><b>${s.hits}/${k}</b></td><td style="text-align:left">${s.reason ? M.REASONS[s.reason] : "–"}</td></tr>`).join("")}</table></div>`;
  }

  // Chart.js plugin: write "#id" next to flagged points
  const labelPlugin = { id: "idlabels", afterDatasetsDraw(chart) {
    const c = chart.ctx; c.save(); c.font = "600 12px Inter,sans-serif"; c.fillStyle = RED; c.textBaseline = "middle";
    chart.data.datasets.forEach((ds, i) => { if (!ds.idLabels || !chart.isDatasetVisible(i)) return;
      chart.getDatasetMeta(i).data.forEach((pt, j) => { c.fillText("#" + ds.data[j].id, pt.x + 13, pt.y - 7); }); });
    c.restore(); } };

  function drawResult(root, subs, votes, k) {
    const m = MODEL, T = m.taxpayers, $ = (id) => root.querySelector("#" + id);
    // scatter
    const pt = (t) => ({ x: t.income, y: t.donation, id: t.id });
    const femShare = T.filter((t) => t.gender === "F").length / T.length;
    const ds = [];
    Object.keys(OCC).forEach((o) => {
      const rows = T.filter((t) => t.occ === o); if (!rows.length) return;
      ds.push({ label: o, data: rows.map(pt), backgroundColor: OCC[o] + "cc", borderColor: OCC[o], pointRadius: 4, order: 3 });
    });
    Object.keys(OCC).forEach((o) => {
      const rows = T.filter((t) => t.occ === o); if (!rows.length) return;
      const xs = rows.map((t) => t.income), lo = Math.min(...xs), hi = Math.max(...xs), i = o === "Software engineer" ? 2 : o === "Physician" ? 3 : -1;
      const at = (x) => m.coef[0] + m.coef[1] * x + (i > 0 ? m.coef[i] : 0) + m.coef[4] * femShare;
      ds.push({ label: o + " (fit)", type: "line", data: [{ x: lo, y: at(lo) }, { x: hi, y: at(hi) }], borderColor: OCC[o], borderWidth: 2, pointRadius: 0, fill: false, order: 4, parsing: false });
    });
    const outs = T.filter((t) => Math.abs(t.stdResid) > 3);
    ds.push({ label: "Outlier (|std resid| > 3)", data: outs.map(pt), pointStyle: "circle", pointRadius: 11, borderWidth: 3, borderColor: RED, backgroundColor: "transparent", idLabels: true, order: 1 });
    const tv = Object.keys(votes).length ? topVoted(votes, k) : [];
    ds.push({ label: `Class's top ${k} most-voted`, data: tv.map((id) => pt(BY[id])), pointStyle: "rectRot", pointRadius: 8, borderWidth: 2, borderColor: INK, backgroundColor: "transparent", order: 2 });
    DK.chart($("cScatter"), { type: "scatter", data: { datasets: ds }, plugins: [labelPlugin], options: {
      plugins: { legend: { position: "bottom", labels: { filter: (it) => !/\(fit\)/.test(it.text) } },
        tooltip: { callbacks: { label: (c) => { const t = BY[c.raw.id]; return t ? `#${t.id} ${t.occ}, ${t.gender}: income ${usd(t.income)}, donation ${usd(t.donation)}, predicted ${usd(t.pred)}, std resid ${DK.f(t.stdResid, 2)}` : c.dataset.label; } } } },
      scales: { x: { title: { display: true, text: "Income ($)" }, ticks: { callback: (v) => "$" + v / 1000 + "k" } }, y: { beginAtZero: true, title: { display: true, text: "Donation ($)" }, ticks: { callback: (v) => "$" + v.toLocaleString("en-US") } } } } });
    // standard residuals
    const S = T.slice().sort((a, b) => a.stdResid - b.stdResid), line = (v, c) => ({ type: "line", label: (v > 0 ? "+" : "") + v, data: S.map(() => v), borderColor: c, borderDash: [6, 4], borderWidth: 1.5, pointRadius: 0, fill: false, order: 1 });
    DK.chart($("cRes"), { type: "bar", data: { labels: S.map((t) => t.id), datasets: [
      { label: "Standard residual", data: S.map((t) => +t.stdResid.toFixed(3)), backgroundColor: S.map((t) => Math.abs(t.stdResid) > 3 ? RED : Math.abs(t.stdResid) > 2 ? "#e0a040" : GREY), order: 2 },
      line(3, RED), line(2, "#e0a040"), line(-2, "#e0a040"), line(-3, RED)] },
      options: { plugins: { legend: { display: false }, tooltip: { callbacks: { title: (c) => { const t = S[c[0].dataIndex]; return `#${t.id} ${t.occ}, ${t.gender}`; } } } },
        scales: { x: { title: { display: true, text: "Taxpayer ID (sorted by standard residual)" }, ticks: { autoSkip: false, maxRotation: 90, minRotation: 90, font: { size: 8 } } }, y: { title: { display: true, text: "Standard residual" } } } } });
    // strategies
    const S5 = M.strategies(m, k), simpleTop = SIMPLE.taxpayers.slice().sort((a, b) => b.stdResid - a.stdResid).slice(0, k).map((t) => t.id);
    const target = S5.regression.ids, voteIds = topVoted(votes, k);
    const labels = ["Biggest donations", "% of income", "Income-only fit", "Full regression", "Class vote (top " + k + ")", "Class average score"];
    const vals = [S5.biggest.hits, S5.ratio.hits, M.hits(simpleTop, target), S5.regression.hits, M.hits(voteIds, target), subs.length ? DK.mean(subs.map((s) => s.hits)) : 0];
    DK.chart($("cStrat"), { type: "bar", data: { labels, datasets: [{ label: "Hits", data: vals.map((v) => +v.toFixed(2)), backgroundColor: ["#9aa5a0", "#9aa5a0", "#9aa5a0", "#00533e", "#7a5bb5", "#d08a00"] }] },
      options: { indexAxis: "y", plugins: { legend: { display: false } }, scales: { x: { min: 0, max: k, ticks: { stepSize: 1 }, title: { display: true, text: "Hits out of " + k } } } } });
  }

  // ---------------------------------------------------------------- exports
  function csvRows(session, data) {
    const k = Number((session.params || {}).k) || D.k;
    return subsOf(data, k).map((s) => { const r = { session: session.code, nickname: s.nick };
      s.picks.forEach((id, i) => { r["pick" + (i + 1)] = id; });
      r.reason = s.reason || ""; r.score = s.hits; r.out_of = k; r.submitted_at = s.created_at; r.updated_at = s.updated_at; return r; });
  }
  function csvSummary(session) {                       // dataset with predictions and standard residuals (after the reveal)
    if (!session.revealed) return [{ note: "Reveal the results first to export the regression dataset." }];
    return MODEL.taxpayers.map((t) => ({ id: t.id, occupation: t.occ, gender: t.gender, income: t.income, donation: t.donation, predicted: +t.pred.toFixed(2),
      residual: +t.resid.toFixed(2), standard_residual: +t.stdResid.toFixed(4), studentized_residual: +t.studResid.toFixed(4) }));
  }

  // ---------------------------------------------------------------- demo
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function demo(session) {
    const k = Number((session.params || {}).k) || D.k, n = 30, R = rng(20262), players = DK.fakePlayers(n), now = Date.now();
    const T = MODEL.taxpayers, byDon = T.slice().sort((a, b) => b.donation - a.donation).map((t) => t.id), byRatio = T.slice().sort((a, b) => b.ratio - a.ratio).map((t) => t.id);
    const outl = T.slice().sort((a, b) => b.stdResid - a.stdResid).map((t) => t.id);     // only used to simulate a few lucky students
    const draw = (pool, m) => { const out = []; pool.slice(0, m).sort(() => R() - 0.5).forEach((id) => { if (out.length < k) out.push(id); }); return out; };
    const fill = (picks) => { while (picks.length < k) { const id = 1 + Math.floor(R() * 100); if (!picks.includes(id)) picks.push(id); } return picks; };
    const subs = players.map((p, i) => {
      const r = R(); let picks, reason;
      if (r < 0.6) { picks = fill(draw(byDon, 8)); reason = R() < 0.8 ? "amount" : "gut"; }
      else if (r < 0.85) { picks = fill(draw(byRatio, 9)); reason = R() < 0.7 ? "ratio" : "occupation"; }
      else if (r < 0.93) { picks = fill(draw(outl, 7)); reason = "occupation"; }
      else { picks = fill(draw(byDon, 3).slice(0, 2).concat(outl.slice(0, 1 + Math.floor(R() * 2)))); reason = "gut"; }
      picks = [...new Set(picks)]; picks = fill(picks);
      const t = new Date(now - (n - i) * 15000).toISOString();
      return { id: i + 1, player_id: p.id, kind: "main", data: { picks, reason }, label: null, guess: null, created_at: t, updated_at: t };
    });
    return { players, subs };
  }

  window.FRAUD_GAMES.donations = { key: "donations", title: "Audit the Donors", codePrefix: "TAX", defaults: D,
    params: [{ key: "k", label: "Returns each student may audit", type: "number", min: 1, max: 10, step: 1 }],
    render, demo, csvRows, csvSummary };
})();
