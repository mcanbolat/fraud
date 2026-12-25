// Instructor dashboard: Follow the Links.
// Before the reveal: submission counts for both rounds, optional (hidden by default) most-picked claims.
// After the reveal: average hits per round, distribution of hits, the network with the ring, votes,
// strategies, per-student table. Submissions are only used after RINGGAME.clean() accepts them.
(function () {
  const M = RINGGAME, C1 = "#9aa5a0", C2 = "#00533e", RED = "#c62828";
  const showVotes = {};                          // session id -> bool (toggle, default hidden)
  const claims = () => window.RING_CLAIMS.claims;
  let L = null;
  const lay = () => L || (L = M.layout(claims(), window.RING_LINKS));

  const css = document.createElement("style");
  css.textContent = `.gdash{contain:inline-size}.gdash .grid2>*{min-width:0}.ringnet{overflow:auto}.ringnet svg{display:block;max-width:900px;min-width:620px;margin:0 auto}
  .notes li{margin-bottom:8px}.lg{display:flex;gap:14px;flex-wrap:wrap;font-size:12.5px;color:var(--muted);margin-top:6px}`;
  document.head.appendChild(css);

  // one row per student with at least one valid submission
  function students(data) {
    const P = Object.fromEntries((data.players || []).map((p) => [p.id, p])), by = new Map();
    (data.subs || []).slice().sort((a, b) => (a.id > b.id) - (a.id < b.id)).forEach((s) => {
      if (s.kind !== "table" && s.kind !== "graph") return;
      const c = M.clean(s.data, claims()); if (!c) return;
      if (!by.has(s.player_id)) by.set(s.player_id, { id: s.player_id, nick: (P[s.player_id] || {}).nickname || "", table: null, graph: null, updated_at: s.updated_at });
      const r = by.get(s.player_id); r[s.kind] = c.picks; r.updated_at = s.updated_at;
    });
    return [...by.values()];
  }
  function votesOf(list, round) {
    const v = {}; list.forEach((s) => (s[round] || []).forEach((id) => { v[id] = (v[id] || 0) + 1; })); return v;
  }
  const topVoted = (v, n) => Object.keys(v).map(Number).sort((a, b) => v[b] - v[a] || a - b).slice(0, n);

  let last = null;
  function render(el, session, data, act) {
    last = { el, session, data, act };
    const list = students(data), revealed = !!session.revealed, show = revealed || !!showVotes[session.id];
    const sig = JSON.stringify([session.id, revealed, show, (data.players || []).length, list.map((s) => [s.id, s.nick, s.table, s.graph])]);
    const root0 = el.firstElementChild;
    if (root0 && root0.__sig === sig) return;
    DK.reset();
    const root = document.createElement("div"); root.__sig = sig; root.className = "gdash";
    root.innerHTML = head(session, data, list, revealed, show) + (revealed ? resultBody(list) : show && list.length ? votesBody() : "");
    el.innerHTML = ""; el.appendChild(root);
    if (revealed) drawResult(root, list); else if (show) drawVotes(root, list);
    const $ = (id) => root.querySelector("#" + id);
    const tb = $("btnVotes"); if (tb) tb.onclick = () => { showVotes[session.id] = !showVotes[session.id]; render(last.el, last.session, last.data, last.act); };
    const rb = $("btnReveal");
    if (rb) rb.onclick = async () => {
      if (!list.length) { alert("No submissions yet."); return; }
      const n1 = list.filter((s) => s.table).length, n2 = list.filter((s) => s.graph).length;
      if (!confirm(`Reveal now? Round 1: ${n1} submitted. Round 2: ${n2} submitted. Students can no longer submit or change their picks after the reveal.`)) return;
      rb.disabled = true;
      try { await act.setRevealed(true); } catch (e) { alert(e.message); rb.disabled = false; }
    };
    const hb = $("btnHide");
    if (hb) hb.onclick = async () => { try { await act.setRevealed(false); } catch (e) { alert(e.message); } };
  }

  function head(session, data, list, revealed, show) {
    if (revealed) return `<div class="card"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><h2 style="margin:0;flex:1">Results</h2>
        <span class="pill open">Revealed</span><button class="ghost sm" id="btnHide">Hide results again</button></div></div>`;
    return DK.kpis([["Joined", (data.players || []).length], ["Round 1 (table)", list.filter((s) => s.table).length], ["Round 2 (links)", list.filter((s) => s.graph).length]]) +
      `<div class="card"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
        <h2 style="margin:0;flex:1">Follow the Links</h2>
        <button class="ghost sm" id="btnVotes">${show ? "Hide most picked claims" : "Show most picked claims"}</button>
        <button class="gold" id="btnReveal" ${list.length ? "" : "disabled"}>Reveal</button></div>
       <p class="small muted" style="margin:8px 0 0">Students pick ${M.K} of 40 claims twice: first from a table, then with the links between claims. Wait for round 2 before you press <b>Reveal</b>, which shows the ring (and scores on student phones) and locks submissions.</p>
       ${list.length ? "" : `<p class="muted" style="margin:10px 0 0">Waiting for submissions. Students join with code <b>${DK.esc(session.code)}</b>.</p>`}</div>`;
  }
  const votesBody = () => `<div class="grid2">` + DK.card("Round 1: most picked (table)", DK.canvas("cV1", 340)) + DK.card("Round 2: most picked (links)", DK.canvas("cV2", 340)) + `</div>`;
  function drawVotes(root, list) {
    [["cV1", "table", C1], ["cV2", "graph", C2]].forEach(([cid, round, color]) => {
      const cv = root.querySelector("#" + cid); if (!cv) return;
      const v = votesOf(list, round), top = topVoted(v, 12);
      DK.chart(cv, { type: "bar", data: { labels: top.map((id) => "#" + id), datasets: [{ label: "Votes", data: top.map((id) => v[id]), backgroundColor: color }] },
        options: { indexAxis: "y", plugins: { legend: { display: false } }, scales: { x: { beginAtZero: true, ticks: { precision: 0 } } } } });
    });
  }

  // ---------------------------------------------------------------- after reveal
  function strategies(list) {
    const key = window.RING_KEY, C = claims(), links = window.RING_LINKS;
    const out = [["Red-flag score (table only)", M.redFlag(C)], ["Most connected claims (number of links)", M.mostLinked(C, links)],
      ["Network method: drop big hubs, keep chains of 4+", M.network(C, links)],
      ["Class vote, round 1", topVoted(votesOf(list, "table"), M.K)], ["Class vote, round 2", topVoted(votesOf(list, "graph"), M.K)]];
    return out.map(([name, ids]) => ({ name, ids, hits: M.hits(ids, key) }));
  }
  const avgHits = (list, round) => DK.mean(list.filter((s) => s[round]).map((s) => M.hits(s[round], window.RING_KEY)));
  function resultBody(list) {
    const key = window.RING_KEY, a1 = avgHits(list, "table"), a2 = avgHits(list, "graph");
    const hubs = M.items(window.RING_LINKS).filter((it) => it.claims.length > M.HUB);
    let h = DK.kpis([["Students", list.length], ["Avg hits, round 1", DK.f(a1, 2) + " / " + M.K], ["Avg hits, round 2", DK.f(a2, 2) + " / " + M.K], ["Ring claims", key.map((i) => "#" + i).join(" ")]]);
    h += DK.card("How many of the 6 did students find?", DK.canvas("cHist", 280));
    h += DK.card("The network, with the ring", `<div class="ringnet">${M.svg(lay(), { ring: key })}</div>
      <div class="lg"><span><b style="color:${RED}">Red circles and thick red lines</b>: the ring and the rare items it shares</span><span>Grey: repair shops shared by many claims</span><span>P phone · B bank account · A address · R repair shop</span></div>`);
    h += DK.card("Votes per claim, round 1 vs round 2 (top 15)", DK.canvas("cVotes", 320) + `<p class="small muted" style="margin:6px 0 0">★ = member of the ring.</p>`);
    h += DK.card("Strategies: hits out of " + M.K, DK.table(["Strategy", "Claims chosen", "Hits"],
      strategies(list).map((s) => [s.name, `<span style="display:block;text-align:left">${s.ids.map((id) => key.includes(id) ? `<b style="color:${RED}">${id}★</b>` : id).join(", ") || "–"}</span>`, `<b>${s.hits}</b>`])));
    const rows = list.slice().sort((a, b) => M.hits(b.graph, key) - M.hits(a.graph, key) || M.hits(b.table, key) - M.hits(a.table, key) || (a.nick < b.nick ? -1 : 1));
    const cell = (p) => p ? `<b>${M.hits(p, key)}/${M.K}</b> <span class="small muted">(${p.join(", ")})</span>` : "–";
    h += DK.card("Students", rows.length ? DK.table(["Student", "Round 1: table", "Round 2: links"], rows.map((s) => [DK.esc(s.nick), cell(s.table), cell(s.graph)])) : `<p class="muted">No submissions.</p>`);
    h += DK.card("Teaching notes", `<ul class="notes">
      <li><b>Guilt by association</b> finds what no single row shows. It also carries a fairness risk: an innocent person who shares an address, a phone or a mechanic with a fraudster gets flagged too. A link is a reason to investigate, not proof.</li>
      <li><b>Hubs.</b> ${hubs.map((it) => `${DK.esc(it.name)} links ${it.claims.length} claims`).join(" and ")}. Sharing a popular thing says little; a chain of rarely shared things says a lot. Counting links alone is not enough: the ${M.K} most linked claims include ${M.K - M.hits(M.mostLinked(claims(), window.RING_LINKS), key)} honest ones.</li>
      <li><b>Camouflage.</b> The ring files modest claims on long-held policies, so a score built from each claim's own fields does not see it. Real rings also adapt: burner phones, several shops, new accounts.</li>
      <li><b>Features from the network.</b> Turn links into columns a model can use: number of claims sharing a phone or account, size of the connected group, or the <i>share of neighbours known to be fraud</i>.</li></ul>`);
    return h;
  }
  function drawResult(root, list) {
    const key = window.RING_KEY, $ = (id) => root.querySelector("#" + id), bins = [0, 1, 2, 3, 4, 5, 6];
    const hist = (round) => bins.map((h) => list.filter((s) => s[round] && M.hits(s[round], key) === h).length);
    DK.chart($("cHist"), { type: "bar", data: { labels: bins, datasets: [{ label: "Round 1: table", data: hist("table"), backgroundColor: C1 }, { label: "Round 2: links", data: hist("graph"), backgroundColor: C2 }] },
      options: { scales: { x: { title: { display: true, text: "Ring claims found (of 6)" } }, y: { beginAtZero: true, ticks: { precision: 0 }, title: { display: true, text: "Students" } } } } });
    const v1 = votesOf(list, "table"), v2 = votesOf(list, "graph"), sum = {};
    claims().forEach((c) => { const n = (v1[c.id] || 0) + (v2[c.id] || 0); if (n) sum[c.id] = n; });
    const top = topVoted(sum, 15);
    DK.chart($("cVotes"), { type: "bar", data: { labels: top.map((id) => (key.includes(id) ? "★ " : "") + "#" + id), datasets: [
      { label: "Round 1 votes", data: top.map((id) => v1[id] || 0), backgroundColor: C1 }, { label: "Round 2 votes", data: top.map((id) => v2[id] || 0), backgroundColor: C2 }] },
      options: { scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } } });
  }

  // ---------------------------------------------------------------- exports
  function csvRows(session, data) {
    const rows = [];
    students(data).forEach((s) => ["table", "graph"].forEach((round) => {
      if (!s[round]) return;
      const r = { session: session.code, nickname: s.nick, round: round === "table" ? 1 : 2 };
      s[round].forEach((id, i) => { r["pick" + (i + 1)] = id; });
      if (session.revealed) r.hits = M.hits(s[round], window.RING_KEY);
      rows.push(r);
    }));
    return rows;
  }
  function csvSummary(session, data) {
    if (!session.revealed) return [{ note: "Reveal the results first to export the summary." }];
    const v = students(data), v1 = votesOf(v, "table"), v2 = votesOf(v, "graph");
    return claims().map((c) => ({ claim: c.id, amount: c.amount, days: c.days, prior: c.prior, witness: c.witness,
      links: M.degree(window.RING_LINKS, c.id), votes_round1: v1[c.id] || 0, votes_round2: v2[c.id] || 0, in_ring: window.RING_KEY.includes(c.id) ? 1 : 0 }));
  }

  // ---------------------------------------------------------------- demo
  function demo() {
    const n = 28; let s = 909;
    const R = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const C = claims(), players = DK.fakePlayers(n), now = Date.now(), key = window.RING_KEY;
    const flashy = C.slice().sort((a, b) => M.score(b) - M.score(a)).slice(0, 10).map((c) => c.id), all = C.map((c) => c.id);
    const linked = M.mostLinked(C, window.RING_LINKS);
    const add = (out, pool, m) => { let tries = 0; while (out.length < m && tries++ < 200) { const id = pool[Math.floor(R() * pool.length)]; if (!out.includes(id)) out.push(id); } return out; };
    const subs = [];
    players.forEach((p, i) => {
      const t = new Date(now - (n - i) * 15000).toISOString();
      const table = add(add([], flashy, R() < 0.8 ? 5 : 3), all, 6);
      const r = R();
      const graph = r < 0.3 ? key.slice() : r < 0.65 ? add(add([], key, 3 + Math.floor(R() * 3)), all, 6) : r < 0.85 ? add(add([], linked, 4), key.concat(flashy), 6) : add(table.slice(0, 3), all, 6);
      const row = (kind, picks) => ({ id: subs.length + 1, player_id: p.id, kind, data: { picks }, label: null, guess: null, created_at: t, updated_at: t });
      subs.push(row("table", table));
      if (i % 14 !== 13) subs.push(row("graph", graph));
    });
    return { players, subs };
  }

  window.FRAUD_GAMES.ring = { key: "ring", title: "Follow the Links", codePrefix: "RING", defaults: {}, params: [], render, demo, csvRows, csvSummary };
})();
