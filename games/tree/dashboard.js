// Instructor dashboard: Three Questions.
// Before the reveal: submission count, optional (hidden by default) chart of the class's first questions.
// After the reveal: accuracy on the 200 vs on 1,000 new, depth curve, drawn trees, per-student table.
// Submissions are only used after TREEGAME.clean() accepts them.
(function () {
  const M = TREEGAME;
  const CA = "#9aa5a0", CB = "#00533e";          // on the 200 / on 1,000 new
  const showFirst = {};                          // session id -> bool (toggle, default hidden)
  let ref = null;                                // computer results, computed once
  const computer = () => ref || (ref = M.computer(window.TREE_TRAIN, window.TREE_TEST));

  const css = document.createElement("style");
  css.textContent = M.CSS + `.gdash{contain:inline-size}.gdash .grid2>*{min-width:0}.notes li{margin-bottom:8px}.stu th:nth-child(2){text-align:left}.stu td:nth-child(2){text-align:left;min-width:300px;white-space:normal}`;
  document.head.appendChild(css);

  function subsOf(data) {
    const P = Object.fromEntries((data.players || []).map((p) => [p.id, p]));
    return (data.subs || []).filter((s) => s.kind === "main")
      .map((s) => { const c = M.clean(s.data); return c && { id: s.id, nick: (P[s.player_id] || {}).nickname || "", q: c.q, created_at: s.created_at, updated_at: s.updated_at }; })
      .filter(Boolean).sort((a, b) => (a.id > b.id) - (a.id < b.id));
  }
  const scored = (subs) => subs.map((s) => Object.assign({}, s, M.evaluate(s.q, window.TREE_TRAIN, window.TREE_TEST)))
    .sort((a, b) => b.test - a.test || b.train - a.train || (a.nick < b.nick ? -1 : 1));
  const listWords = (q) => [`Q1 ${M.words(q[0])}`, `if yes: ${q[1] ? M.words(q[1]) : "stop"}`, `if no: ${q[2] ? M.words(q[2]) : "stop"}`].join("  ·  ");

  let last = null;
  function render(el, session, data, act) {
    last = { el, session, data, act };
    const subs = subsOf(data), revealed = !!session.revealed, show = revealed || !!showFirst[session.id];
    const sig = JSON.stringify([session.id, revealed, show, (data.players || []).length, subs.map((s) => [s.id, s.nick, s.q])]);
    const root0 = el.firstElementChild;
    if (root0 && root0.__sig === sig) return;
    DK.reset();
    const root = document.createElement("div"); root.__sig = sig; root.className = "gdash";
    const rows = revealed ? scored(subs) : null;
    root.innerHTML = head(session, data, subs, revealed, show) + (revealed ? resultBody(rows) : show && subs.length ? DK.card("Class first questions", DK.canvas("cFirst", 280)) : "");
    el.innerHTML = ""; el.appendChild(root);
    if (revealed) drawResult(root, rows); else if (show) drawFirst(root, subs);
    const $ = (id) => root.querySelector("#" + id);
    const tb = $("btnFirst"); if (tb) tb.onclick = () => { showFirst[session.id] = !showFirst[session.id]; render(last.el, last.session, last.data, last.act); };
    const rb = $("btnReveal");
    if (rb) rb.onclick = async () => {
      if (!subs.length) { alert("No submissions yet."); return; }
      if (!confirm(`Reveal now? ${subs.length} students have submitted. Students can no longer submit or change their checklists after the reveal.`)) return;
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
        <h2 style="margin:0;flex:1">Three Questions</h2>
        <button class="ghost sm" id="btnFirst">${show ? "Hide class first questions" : "Show class first questions"}</button>
        <button class="gold" id="btnReveal" ${subs.length ? "" : "disabled"}>Reveal</button></div>
       <p class="small muted" style="margin:8px 0 0">Each student writes a checklist of three yes/no questions using 200 investigated transactions. <b>Reveal</b> tests every checklist on 1,000 new ones (and shows the scores on student phones) and locks submissions.</p>
       ${subs.length ? "" : `<p class="muted" style="margin:10px 0 0">Waiting for submissions. Students join with code <b>${DK.esc(session.code)}</b>.</p>`}</div>`;
  }

  function drawFirst(root, subs) {
    const cv = root.querySelector("#cFirst"); if (!cv) return;
    DK.chart(cv, { type: "bar", data: { labels: M.F.map((f) => M.FEAT[f].short), datasets: [{ label: "Students", data: M.F.map((f) => subs.filter((s) => s.q[0].f === f).length), backgroundColor: CB }] },
      options: { indexAxis: "y", plugins: { legend: { display: false } }, scales: { x: { beginAtZero: true, ticks: { precision: 0 }, title: { display: true, text: "Students using it as question 1" } } } } });
  }

  function notes() {
    const tr = window.TREE_TRAIN, on = M.stats([{ f: "online", c: 0.5 }, null, null], tr), c = computer();
    const share = (t) => DK.pct(t.n ? t.fr / t.n : 0);
    return DK.card("Teaching notes", `<ul class="notes">
      <li><b>The greedy trap.</b> On its own, "Online purchase?" looks weak: ${share(on.yes)} of online and ${share(on.no)} of in-person cases are fraud, so it alone gets only ${DK.pct(M.treeAcc(on, tr))} of the 200 right. The step-by-step (greedy) method picks the best single question first and never goes back, so it starts elsewhere: ${DK.pct(c.greedy.test)} on new cases. Yet "online?" is the right first question: the best follow-up differs for online and in-person fraud, giving ${DK.pct(c.best.test)}.</li>
      <li><b>Overfitting.</b> The fully grown tree explains ${DK.pct(c.full.train)} of the 200, but only ${DK.pct(c.full.test)} of new ones: it has memorized noise. Watch the two lines of the depth curve separate.</li>
      <li><b>Forests average many trees.</b> 200 trees, each grown on a random resample and allowed to look at 2 random features per split, vote together. Their individual quirks cancel out: ${DK.pct(c.forest.test)} on new cases. The price is that nobody can read a forest as a checklist.</li></ul>`);
  }
  function resultBody(rows) {
    const c = computer();
    const best = rows[0], peak = c.curve.reduce((a, b) => b.test > a.test ? b : a);
    let h = DK.kpis([["Students", rows.length], ["Class avg on the 200", DK.pct(DK.mean(rows.map((r) => r.train)))],
      ["Class avg on 1,000 new", DK.pct(DK.mean(rows.map((r) => r.test)))], ["Best student (new)", best ? DK.pct(best.test) + " " + DK.esc(best.nick) : "–"]]);
    h += DK.card("Accuracy: on the 200 studied vs on 1,000 new", DK.canvas("cCmp", 340));
    h += DK.card("Accuracy by number of question levels (greedy tree)", DK.canvas("cDepth", 280) +
      `<p class="small muted" style="margin:6px 0 0">Depth 2 = three questions. On new cases the best depth here is ${peak.depth} (${DK.pct(peak.test)}); beyond it the score on the 200 keeps rising while the score on new cases does not: overfitting.</p>`);
    const tree = (title, o) => DK.card(title, M.treeHtml(o.tree) + `<p class="small muted center" style="margin:8px 0 0">${DK.pct(o.train)} on the 200, ${DK.pct(o.test)} on the new 1,000</p>`);
    h += `<div class="grid2">` + tree("Best possible three questions (on the 200)", c.best) + tree("Computer: greedy, three questions", c.greedy) + `</div>`;
    h += DK.card("Students, sorted by accuracy on new cases", rows.length ? `<div class="stu">` + DK.table(["Student", "Checklist", "On the 200", "On 1,000 new"],
      rows.map((r) => [DK.esc(r.nick), DK.esc(listWords(r.q)), DK.pct(r.train), `<b>${DK.pct(r.test)}</b>`])) + `</div>` : `<p class="muted">No submissions.</p>`);
    return h + notes();
  }
  function drawResult(root, rows) {
    const c = computer(), $ = (id) => root.querySelector("#" + id), pc = (x) => x == null ? null : +(100 * x).toFixed(1);
    const best = rows[0] || {};
    const items = [["Class average", { train: DK.mean(rows.map((r) => r.train)), test: DK.mean(rows.map((r) => r.test)) }], ["Best student", best],
      ["Greedy, 3 questions", c.greedy], ["Fully grown tree", c.full], ["Best 3 questions", c.best], ["Random forest", c.forest]];
    const pctAxis = { min: 40, max: 100, ticks: { callback: (v) => v + "%" } };
    DK.chart($("cCmp"), { type: "bar", data: { labels: items.map((i) => i[0]), datasets: [
      { label: "On the 200 studied", data: items.map((i) => pc(i[1].train)), backgroundColor: CA },
      { label: "On 1,000 new", data: items.map((i) => pc(i[1].test)), backgroundColor: CB }] },
      options: { indexAxis: "y", scales: { x: pctAxis } } });
    DK.chart($("cDepth"), { type: "line", data: { labels: c.curve.map((x) => x.depth), datasets: [
      { label: "On the 200 studied", data: c.curve.map((x) => pc(x.train)), borderColor: CA, backgroundColor: CA, borderDash: [6, 4], pointStyle: "rect", pointRadius: 4 },
      { label: "On 1,000 new", data: c.curve.map((x) => pc(x.test)), borderColor: CB, backgroundColor: CB, pointRadius: 4 }] },
      options: { scales: { y: pctAxis, x: { title: { display: true, text: "Depth (levels of questions)" } } } } });
  }

  // ---------------------------------------------------------------- exports
  function csvRows(session, data) {
    return subsOf(data).map((s) => { const e = M.evaluate(s.q, window.TREE_TRAIN, window.TREE_TEST), r = { session: session.code, nickname: s.nick };
      s.q.forEach((q, i) => { r[`q${i + 1}_feature`] = q ? q.f : ""; r[`q${i + 1}_cut`] = q ? q.c : ""; });
      r.accuracy_200 = +e.train.toFixed(4); if (session.revealed) r.accuracy_new = +e.test.toFixed(4);
      r.submitted_at = s.created_at; r.updated_at = s.updated_at; return r; });
  }
  function csvSummary(session) {
    if (!session.revealed) return [{ note: "Reveal the results first to export the computer comparison." }];
    const c = computer();
    return [["greedy_3_questions", c.greedy], ["fully_grown_tree", c.full], ["best_3_questions", c.best], ["random_forest", c.forest]]
      .map(([method, o]) => ({ method, accuracy_200: +o.train.toFixed(4), accuracy_new: +o.test.toFixed(4) }));
  }

  // ---------------------------------------------------------------- demo
  function demo() {
    const n = 28, R = M.mulberry32(5150), players = DK.fakePlayers(n), now = Date.now();
    const pick = (a) => a[Math.floor(R() * a.length)];
    const rq = (f) => ({ f, c: f === "online" ? 0.5 : f === "amount" ? pick([50, 80, 120, 150, 200]) : f === "hour" ? pick([5, 6, 8, 20, 22]) : f === "age" ? pick([30, 90, 180, 365, 400, 700]) : pick([10, 30, 60, 90, 180, 600]) });
    const subs = players.map((p, i) => {
      const r = R(); let q;
      if (r < 0.3) q = [rq("online"), rq("age"), rq(R() < 0.8 ? "gap" : "hour")];
      else if (r < 0.6) q = [rq("gap"), rq(pick(["online", "age", "amount"])), rq(pick(["age", "online", "amount"]))];
      else if (r < 0.8) q = [rq("amount"), rq(pick(["online", "gap", "hour"])), R() < 0.7 ? rq(pick(["age", "gap"])) : null];
      else q = [rq(pick(M.F)), R() < 0.7 ? rq(pick(M.F)) : null, R() < 0.7 ? rq(pick(M.F)) : null];
      const t = new Date(now - (n - i) * 15000).toISOString();
      return { id: i + 1, player_id: p.id, kind: "main", data: { q }, label: null, guess: null, created_at: t, updated_at: t };
    });
    return { players, subs };
  }

  window.FRAUD_GAMES.tree = { key: "tree", title: "Three Questions", codePrefix: "TREE", defaults: {}, params: [], render, demo, csvRows, csvSummary };
})();
