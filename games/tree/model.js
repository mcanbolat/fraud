// Three Questions (tree game): model.
// A checklist of up to three yes/no questions, exact greedy CART, an exhaustive best-three-questions
// search and a small random forest. Works in the browser (window.TREEGAME) and in node.
// Rows: [amount, hour, online, account age days, minutes since previous purchase, fraud].
// There is NO data or answer key here: rows are always passed in.
(function (root) {
  const F = ["amount", "hour", "online", "age", "gap"];          // index = column in a row
  const Y = 5;                                                   // label column
  const FEAT = {
    amount: { label: "Amount ($)", short: "Amount", log: true, fmt: (c) => "$" + num(c) },
    hour: { label: "Hour of day (0–23)", short: "Hour", log: false, fmt: (c) => num(c) + ":00" },
    online: { label: "Online purchase?", short: "Online", log: false, fmt: () => "" },
    age: { label: "Account age (days)", short: "Account age", log: true, fmt: (c) => num(c) + " days" },
    gap: { label: "Minutes since previous purchase", short: "Since previous purchase", log: true, fmt: (c) => num(c) + " min" }
  };
  function num(c) { return Number(c).toLocaleString("en-US", { maximumFractionDigits: 1 }); }

  // question text built only from the fixed labels and a finite number
  function words(q) {
    if (!q) return "(no question)";
    if (q.f === "online") return "Online purchase?";
    if (q.f === "hour") return "Hour before " + FEAT.hour.fmt(q.c) + "?";
    return FEAT[q.f].short + " under " + FEAT[q.f].fmt(q.c) + "?";
  }
  const yes = (q, r) => q.f === "online" ? r[2] >= 0.5 : r[F.indexOf(q.f)] < q.c;

  // strict validator: returns a clean copy {q:[q1, q2|null, q3|null]} or null
  function clean(data) {
    if (!data || typeof data !== "object" || !Array.isArray(data.q) || data.q.length !== 3) return null;
    const out = [];
    for (let i = 0; i < 3; i++) {
      const x = data.q[i];
      if (x === null) { if (i === 0) return null; out.push(null); continue; }
      if (!x || typeof x !== "object" || Array.isArray(x) || !F.includes(x.f)) return null;
      if (typeof x.c !== "number" || !isFinite(x.c)) return null;
      if (x.f === "online" ? x.c !== 0.5 : (x.c < 0 || x.c > 1e7)) return null;
      out.push({ f: x.f, c: x.c });
    }
    return { q: out };
  }

  // ---- the checklist: counts and verdicts come from the training rows ----
  function node(rows, parentVerdict) {
    const n = rows.length; let fr = 0; for (const r of rows) fr += r[Y];
    return { n, fr, verdict: n ? (2 * fr > n ? 1 : 0) : parentVerdict, q: null, yes: null, no: null };
  }
  function stats(q, train) {
    const top = node(train, 0);
    if (!q[0]) return top;
    top.q = q[0];
    [["yes", q[1], train.filter((r) => yes(q[0], r))], ["no", q[2], train.filter((r) => !yes(q[0], r))]].forEach(([side, qq, rows]) => {
      const b = top[side] = node(rows, top.verdict);
      if (!qq) return;
      b.q = qq;
      b.yes = node(rows.filter((r) => yes(qq, r)), b.verdict);
      b.no = node(rows.filter((r) => !yes(qq, r)), b.verdict);
    });
    return top;
  }
  function predictTree(t, r) { while (t.q) t = yes(t.q, r) ? t.yes : t.no; return t.verdict; }
  const accuracy = (pred, rows) => rows.length ? rows.reduce((s, r) => s + (pred(r) === r[Y] ? 1 : 0), 0) / rows.length : 0;
  const treeAcc = (t, rows) => accuracy((r) => predictTree(t, r), rows);
  function evaluate(q, train, test) {
    const t = stats(q, train);
    return { tree: t, train: treeAcc(t, train), test: test ? treeAcc(t, test) : null };
  }

  // ---- best split of a set of rows on one feature, by sweeping the sorted values ----
  // calls visit(cut, nBelow, fraudBelow) for every midpoint between neighbouring distinct values
  function sweep(sorted, j, visit) {
    let fb = 0;
    for (let i = 0; i + 1 < sorted.length; i++) {
      fb += sorted[i][Y];
      const a = sorted[i][j], b = sorted[i + 1][j];
      if (a !== b) visit((a + b) / 2, i + 1, fb);
    }
  }
  const gini = (n, f) => n ? 2 * f * (n - f) / n : 0;            // n * Gini impurity

  // ---- greedy CART (Gini, midpoints, min leaf = minLeaf) ----
  // mtry/rand are used by the forest only.
  function cart(rows, maxDepth, minLeaf, mtry, rand) {
    minLeaf = minLeaf || 1;
    function grow(set, depth, parentVerdict) {
      const t = node(set, parentVerdict); t.p = set.length ? t.fr / set.length : 0;
      if (depth >= maxDepth || t.fr === 0 || t.fr === t.n || t.n < 2 * minLeaf) return t;
      let order = [0, 1, 2, 3, 4];
      if (mtry) for (let i = 4; i > 0; i--) { const k = Math.floor(rand() * (i + 1)); [order[i], order[k]] = [order[k], order[i]]; }
      let best = null, tried = 0;
      for (const j of order) {
        if (mtry && tried >= mtry && best) break;
        const s = set.slice().sort((a, b) => a[j] - b[j]);
        if (s[0][j] === s[s.length - 1][j]) continue;            // constant here: does not count as tried
        tried++;
        sweep(s, j, (c, nb, fb) => {
          if (nb < minLeaf || t.n - nb < minLeaf) return;
          const g = gini(nb, fb) + gini(t.n - nb, t.fr - fb);
          if (!best || g < best.g - 1e-12) best = { g, j, c };
        });
      }
      if (!best) return t;
      t.q = { f: F[best.j], c: best.j === 2 ? 0.5 : best.c };
      t.yes = grow(set.filter((r) => yes(t.q, r)), depth + 1, t.verdict);
      t.no = grow(set.filter((r) => !yes(t.q, r)), depth + 1, t.verdict);
      return t;
    }
    return grow(rows, 0, 0);
  }
  const qOf = (t) => [t.q, t.yes && t.yes.q || null, t.no && t.no.q || null].map((q) => q ? { f: q.f, c: q.c } : null);

  // ---- exhaustive search: every first question, then the best single question on each side ----
  function bestThree(rows) {
    const sorted = F.map((_, j) => rows.slice().sort((a, b) => a[j] - b[j]));
    function side(inSide) {                                      // best leaf-or-split for the rows passing inSide
      const sets = sorted.map((s) => s.filter(inSide));
      const n = sets[0].length; let fr = 0; for (const r of sets[0]) fr += r[Y];
      let best = { ok: Math.max(fr, n - fr), g: gini(n, fr), q: null };
      for (let j = 0; j < 5; j++) sweep(sets[j], j, (c, nb, fb) => {
        const na = n - nb, fa = fr - fb;
        const ok = Math.max(fb, nb - fb) + Math.max(fa, na - fa), g = gini(nb, fb) + gini(na, fa);
        if (ok > best.ok || (ok === best.ok && best.q && g < best.g - 1e-12)) best = { ok, g, q: { f: F[j], c: j === 2 ? 0.5 : c } };
      });
      return best;
    }
    let best = null;
    for (let j = 0; j < 5; j++) sweep(sorted[j], j, (c) => {
      const q = { f: F[j], c: j === 2 ? 0.5 : c };
      const a = side((r) => yes(q, r)), b = side((r) => !yes(q, r));
      const ok = a.ok + b.ok, g = a.g + b.g;                     // ties: purer end groups win
      if (!best || ok > best.ok || (ok === best.ok && g < best.g - 1e-12)) best = { ok, g, q: [q, a.q, b.q] };
    });
    return { q: best.q, correct: best.ok };
  }

  // ---- random forest (reference) ----
  function mulberry32(seed) {
    let s = seed >>> 0;
    return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function forest(rows, o) {
    o = Object.assign({ trees: 200, mtry: 2, minLeaf: 3, seed: 7 }, o || {});
    const R = mulberry32(o.seed), trees = [];
    for (let k = 0; k < o.trees; k++) {
      const boot = rows.map(() => rows[Math.floor(R() * rows.length)]);
      trees.push(cart(boot, Infinity, o.minLeaf, o.mtry, R));
    }
    return (r) => {                                              // average the trees' fraud shares
      let p = 0; for (let t of trees) { while (t.q) t = yes(t.q, r) ? t.yes : t.no; p += t.p; }
      return p / trees.length > 0.5 ? 1 : 0;
    };
  }

  // the computer's numbers, once the new rows exist
  function computer(train, test) {
    const g = cart(train, 2), full = cart(train, Infinity), best = bestThree(train), rf = forest(train);
    const b = stats(best.q, train);
    const acc = (t) => ({ train: treeAcc(t, train), test: treeAcc(t, test) });
    const curve = [];
    for (let d = 1; d <= 10; d++) curve.push(Object.assign({ depth: d }, acc(cart(train, d))));
    return {
      greedy: Object.assign({ tree: g, q: qOf(g) }, acc(g)), full: acc(full),
      best: Object.assign({ tree: b, q: best.q }, acc(b)),
      forest: { train: accuracy(rf, train), test: accuracy(rf, test) }, curve
    };
  }

  // ---- drawing of a three-question checklist (only numbers and fixed labels go into it) ----
  const pctf = (t) => t.n ? Math.round(100 * t.fr / t.n) : 0;
  function leafHtml(t) {
    const p = pctf(t);
    return `<div class="leaf ${t.verdict ? "isf" : "isok"}"><div class="ln"><b>${t.n}</b> cases</div><div class="lp">${t.n ? p + "% fraud" : "empty"}</div>
      <div class="lbar" aria-hidden="true"><i style="width:${t.n ? p : 0}%"></i><u style="width:${t.n ? 100 - p : 0}%"></u></div>
      <div class="lv">${t.verdict ? "FRAUD" : "OK"}</div></div>`;
  }
  function treeHtml(t, o) {
    o = o || {};
    const box = (node, i) => `<button type="button" class="qbox ${o.cur === i ? "cur" : ""}" data-qi="${i}" ${o.click ? "" : "disabled"}><span class="qn">Q${i + 1}</span> ${words(node.q)}<span class="qs">${node.n} cases, ${pctf(node)}% fraud</span></button>`;
    if (!t.q) return `<div class="tg"><div class="qbox empty">Choose question 1 to start</div>${leafHtml(t)}</div>`;
    const branch = (b, i, name) => `<div class="br"><div class="edge">${name}</div>${b.q
      ? `${box(b, i)}<div class="lv2"><div><div class="edge">Yes</div>${leafHtml(b.yes)}</div><div><div class="edge">No</div>${leafHtml(b.no)}</div></div>`
      : `<div class="noq">no question</div><div class="solo">${leafHtml(b)}</div>`}</div>`;
    return `<div class="tg">${box(t, 0)}<div class="lv1">${branch(t.yes, 1, "Yes")}${branch(t.no, 2, "No")}</div></div>`;
  }
  const CSS = `.tg{text-align:center;font-size:12.5px;line-height:1.3;max-width:520px;margin:0 auto}
  .tg .qbox{display:block;width:100%;background:#fff;color:var(--ink);border:2px solid var(--green);border-radius:9px;padding:6px 4px;font-size:12.5px;font-weight:700;line-height:1.3;opacity:1}
  .tg button.qbox:disabled{cursor:default;opacity:1}.tg button.qbox:hover:not(:disabled){background:var(--soft)}
  .tg .qbox.cur{background:var(--goldsoft);border-color:var(--gold);box-shadow:0 0 0 2px var(--gold)}
  .tg .qbox.empty{border-style:dashed;color:var(--muted);margin-bottom:8px}
  .tg .qn{font-size:10.5px;background:var(--green);color:#fff;border-radius:4px;padding:0 4px}
  .tg .qs{display:block;font-weight:500;font-size:11px;color:var(--muted)}
  .tg .lv1,.tg .lv2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px;align-items:start}.tg .lv2{gap:4px}
  .tg .edge{font-weight:700;font-size:12px;color:var(--muted);padding:3px 0}
  .tg .noq{border:1px dashed var(--rule);border-radius:9px;color:var(--muted);padding:6px 2px}
  .tg .solo{max-width:50%;min-width:74px;margin:6px auto 0}
  .tg .leaf{border:1px solid var(--rule);border-radius:8px;background:#fff;padding:5px 2px;font-size:11.5px}
  .tg .leaf.isf{border:2px solid #D55E00}.tg .leaf.isok{border:2px solid #0072B2}
  .tg .lp{white-space:nowrap}
  .tg .lbar{display:flex;height:7px;margin:3px 4px;background:#eee;border-radius:3px;overflow:hidden}
  .tg .lbar i{background:repeating-linear-gradient(45deg,#D55E00 0 3px,#a94a00 3px 5px)}.tg .lbar u{background:#0072B2}
  .tg .lv{font-weight:800;border-radius:5px;margin:0 3px;color:#fff;font-size:12px}
  .tg .isf .lv{background:#D55E00}.tg .isok .lv{background:#0072B2}`;

  const api = { F, FEAT, words, yes, clean, stats, predictTree, accuracy, treeAcc, evaluate, cart, qOf, bestThree, forest, mulberry32, computer, treeHtml, CSS };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.TREEGAME = api;
})(typeof window !== "undefined" ? window : globalThis);
