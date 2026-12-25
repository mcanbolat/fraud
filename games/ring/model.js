// Follow the Links (ring game): model.
// Red-flag score, link-based methods, a deterministic force layout and the network drawing.
// Works in the browser (window.RINGGAME) and in node. There is NO data or answer key here:
// claims, links and the ring are always passed in.
(function (root) {
  const K = 6, HUB = 5, MIN_COMPONENT = 4;
  const KINDS = [["Phone", "P", "#0072B2"], ["Bank account", "B", "#7a3e9d"], ["Address", "A", "#00704a"], ["Repair shop", "R", "#8a5a00"]];
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // strict validator: {picks:[6 distinct claim ids]} or null
  function clean(data, claims) {
    if (!data || typeof data !== "object" || !Array.isArray(data.picks) || data.picks.length !== K) return null;
    const ids = new Set(claims.map((c) => c.id));
    if (!data.picks.every((x) => Number.isInteger(x) && ids.has(x)) || new Set(data.picks).size !== K) return null;
    return { picks: data.picks.slice() };
  }
  const hits = (picks, key) => (picks || []).filter((id) => key.includes(id)).length;

  // shared items: [{name, kind, claims:[ids]}]
  function items(links) {
    const m = new Map();
    links.forEach(([id, kind, name]) => {
      const k = kind + "|" + name;
      if (!m.has(k)) m.set(k, { name, kind, claims: [] });
      if (!m.get(k).claims.includes(id)) m.get(k).claims.push(id);
    });
    return [...m.values()];
  }
  const score = (c) => c.amount / 16000 + (c.days < 90 ? 1 : 0) + 0.3 * c.prior - 0.3 * c.witness;
  const redFlag = (claims) => claims.slice().sort((a, b) => score(b) - score(a) || a.id - b.id).slice(0, K).map((c) => c.id);
  const degree = (links, id) => links.filter((l) => l[0] === id).length;
  const mostLinked = (claims, links) => claims.map((c) => c.id).sort((a, b) => degree(links, b) - degree(links, a) || a - b).slice(0, K);

  // drop items shared by more than HUB claims, then connected components among claims
  function components(claims, links) {
    const up = {}; claims.forEach((c) => { up[c.id] = c.id; });
    const find = (x) => { while (up[x] !== x) x = up[x] = up[up[x]]; return x; };
    items(links).filter((it) => it.claims.length <= HUB).forEach((it) => it.claims.forEach((id) => { up[find(id)] = find(it.claims[0]); }));
    const out = {}; claims.forEach((c) => (out[find(c.id)] = out[find(c.id)] || []).push(c.id));
    return Object.values(out).sort((a, b) => b.length - a.length);
  }
  const network = (claims, links) => [].concat(...components(claims, links).filter((c) => c.length >= MIN_COMPONENT)).sort((a, b) => a - b);

  // ---- layout: Fruchterman-Reingold, seeded, run once; unlinked claims go in a grid below ----
  function mulberry32(seed) {
    let s = seed >>> 0;
    return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function layout(claims, links, seed) {
    const W = 720, H = 640, GRAVITY = 0.8, R = mulberry32(seed || 3), its = items(links);
    const linked = new Set(links.map((l) => l[0]));
    const nodes = claims.filter((c) => linked.has(c.id)).map((c) => ({ key: "c" + c.id, type: "claim", id: c.id }))
      .concat(its.map((it, i) => ({ key: "i" + i, type: "item", name: it.name, kind: it.kind, claims: it.claims })));
    const at = Object.fromEntries(nodes.map((n, i) => [n.key, i]));
    const edges = [];
    its.forEach((it, i) => it.claims.forEach((id) => edges.push([at["c" + id], at["i" + i], it.claims.length])));
    nodes.forEach((n) => { n.x = R() * W; n.y = R() * H; });
    const k = 0.75 * Math.sqrt(W * H / nodes.length), ITER = 400;
    for (let it = 0; it < ITER; it++) {
      const dx = new Array(nodes.length).fill(0), dy = new Array(nodes.length).fill(0), temp = 40 * (1 - it / ITER) + 1;
      for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
        const x = nodes[i].x - nodes[j].x, y = nodes[i].y - nodes[j].y, d2 = Math.max(1, x * x + y * y), f = k * k / d2;
        dx[i] += x * f; dy[i] += y * f; dx[j] -= x * f; dy[j] -= y * f;
      }
      edges.forEach(([a, b, size]) => {
        const x = nodes[a].x - nodes[b].x, y = nodes[a].y - nodes[b].y, d = Math.sqrt(x * x + y * y) || 1, f = d / k * (size > HUB ? 0.5 : 1);
        dx[a] -= x * f; dy[a] -= y * f; dx[b] += x * f; dy[b] += y * f;
      });
      nodes.forEach((n, i) => {
        dx[i] += (W / 2 - n.x) * GRAVITY; dy[i] += (H / 2 - n.y) * GRAVITY;   // gravity keeps separate groups close
        const d = Math.sqrt(dx[i] * dx[i] + dy[i] * dy[i]) || 1, step = Math.min(d, temp);
        n.x += dx[i] / d * step; n.y += dy[i] / d * step;
      });
    }
    // stretch into the box, then push apart anything that still overlaps
    const stretch = (axis, lo, hi) => { const a = Math.min(...nodes.map((n) => n[axis])), b = Math.max(...nodes.map((n) => n[axis])); nodes.forEach((n) => { n[axis] = lo + (n[axis] - a) / (b - a || 1) * (hi - lo); }); };
    stretch("x", 50, W - 50); stretch("y", 30, H - 40);
    for (let it = 0; it < 200; it++) for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i], b = nodes[j], x = b.x - a.x, y = b.y - a.y, d = Math.sqrt(x * x + y * y) || 0.01;
      const min = a.type === "item" && b.type === "item" ? 92 : a.type === "item" || b.type === "item" ? 50 : 46;
      if (d >= min) continue;
      const push = (min - d) / 2 / d;
      a.x = Math.min(W - 24, Math.max(24, a.x - x * push)); a.y = Math.min(H - 30, Math.max(22, a.y - y * push));
      b.x = Math.min(W - 24, Math.max(24, b.x + x * push)); b.y = Math.min(H - 30, Math.max(22, b.y + y * push));
    }
    const alone = claims.filter((c) => !linked.has(c.id)), per = 10;
    alone.forEach((c, i) => nodes.push({ key: "c" + c.id, type: "claim", id: c.id, alone: true, x: 45 + (i % per) * 70, y: H + 56 + Math.floor(i / per) * 46 }));
    return { w: W, h: H + (alone.length ? 40 + Math.ceil(alone.length / per) * 46 : 0), split: alone.length ? H + 14 : null, nodes, items: its };
  }

  // ---- drawing. o: {hidden:Set(kinds), picks:[], ring:[], focus:key, width:px, click:bool} ----
  function neighbours(L, key, hidden) {
    const set = new Set([key]), its = L.items.map((it, i) => ({ it, key: "i" + i })).filter((x) => !hidden.has(x.it.kind));
    const own = key[0] === "c" ? its.filter((x) => x.it.claims.includes(+key.slice(1))) : its.filter((x) => x.key === key);
    own.forEach((x) => { set.add(x.key); x.it.claims.forEach((id) => set.add("c" + id)); });
    return set;
  }
  function svg(L, o) {
    o = o || {};
    const hidden = o.hidden || new Set(), picks = o.picks || [], ring = o.ring || [];
    const near = o.focus ? neighbours(L, o.focus, hidden) : null;
    const pos = Object.fromEntries(L.nodes.map((n) => [n.key, n]));
    const dim = (on) => on ? "" : ' opacity="0.14"';
    let e = "", g = "";
    L.items.forEach((it, i) => {
      if (hidden.has(it.kind)) return;
      const b = pos["i" + i], color = KINDS.find((k) => k[0] === it.kind), hub = it.claims.length > HUB;
      const bad = ring.length && !hub && it.claims.length > 1 && it.claims.every((id) => ring.includes(id));
      it.claims.forEach((id) => {
        const a = pos["c" + id], on = !near || (near.has("i" + i) && near.has("c" + id));
        e += `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="${bad ? "#c62828" : ring.length && hub ? "#c9cfcb" : color ? color[2] : "#888"}" stroke-width="${bad ? 4.5 : near && on ? 3 : 1.6}"${dim(on)}/>`;
      });
    });
    const attrs = (n, label) => o.click ? ` data-n="${n.key}" tabindex="0" role="button" aria-label="${esc(label)}" style="cursor:pointer"` : "";
    L.nodes.forEach((n) => {
      if (n.type === "item") {
        if (hidden.has(n.kind)) return;
        const k = KINDS.find((x) => x[0] === n.kind) || ["", "?", "#666"], hub = n.claims.length > HUB, muted = ring.length && hub;
        g += `<g${attrs(n, n.name + ", shared by " + n.claims.length + " claims")}${dim(!near || near.has(n.key))}><rect x="${n.x - 11}" y="${n.y - 11}" width="22" height="22" rx="3" fill="${muted ? "#aab2ad" : k[2]}" stroke="${o.focus === n.key ? "#18201d" : "#fff"}" stroke-width="${o.focus === n.key ? 3 : 1}"/>
          <text x="${n.x}" y="${n.y + 4.5}" text-anchor="middle" fill="#fff" font-weight="800" font-size="13">${k[1]}</text>
          <text x="${n.x}" y="${n.y + 24}" text-anchor="middle" font-size="11.5" font-weight="600" fill="${muted ? "#7d857f" : "#38423d"}" stroke="#fff" stroke-width="3" paint-order="stroke">${esc(n.name)}</text></g>`;
      } else {
        const sel = picks.includes(n.id), bad = ring.includes(n.id);
        g += `<g${attrs(n, "Claim " + n.id + (sel ? ", selected" : ""))}${o.click ? ` aria-pressed="${sel}"` : ""}${dim(!near || near.has(n.key))}>`;
        if (ring.length && sel) g += `<circle cx="${n.x}" cy="${n.y}" r="23" fill="none" stroke="#b07800" stroke-width="3" stroke-dasharray="5 3"/>`;
        g += `<circle cx="${n.x}" cy="${n.y}" r="17" fill="${bad ? "#c62828" : sel && !ring.length ? "#f2b632" : "#fff"}" stroke="${bad || sel && !ring.length || o.focus === n.key ? "#18201d" : "#6d7771"}" stroke-width="${bad ? 4 : sel && !ring.length ? 3.5 : o.focus === n.key ? 3 : 1.5}"/>
          <text x="${n.x}" y="${n.y + 4.5}" text-anchor="middle" font-size="13" font-weight="700" fill="${bad ? "#fff" : "#18201d"}">${Number(n.id)}</text></g>`;
      }
    });
    const sep = L.split ? `<line x1="10" y1="${L.split}" x2="${L.w - 10}" y2="${L.split}" stroke="#d8ddd8" stroke-dasharray="6 4"/><text x="12" y="${L.split + 16}" font-size="12.5" fill="#5d6762">Claims that share nothing</text>` : "";
    return `<svg viewBox="0 0 ${L.w} ${L.h}" ${o.width ? `width="${o.width}" height="${Math.round(o.width * L.h / L.w)}"` : `style="width:100%;height:auto"`} font-family="Inter,sans-serif" role="group" aria-label="Network of claims and the things they share">${sep}${e}${g}</svg>`;
  }

  const api = { K, HUB, MIN_COMPONENT, KINDS, esc, clean, hits, items, score, redFlag, degree, mostLinked, components, network, layout, neighbours, svg };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.RINGGAME = api;
})(typeof window !== "undefined" ? window : globalThis);
