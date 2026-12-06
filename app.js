/* Beyond Non-Collapse in Shared-Encoder JEPAs: companion page (public, static).
   Every number is read from assets/results.json (generated from the paper's result tables) or assets/precomputed.json
   (offline read-outs of the seed-0 encoders on 12 validation clips). No model, training feature or probe is shipped. */

const MODELS = ["vicreg", "vicreg_phys"];
const LABEL = { vicreg: "VICReg", vicreg_phys: "VICReg-Phys V2" };
const ARM_KEY = { vicreg: "vicreg", v2_direct: "vicreg_phys", v2_direct_shuffled: "shuf" };
const CHANNELS = ["concentration", "velocity x", "velocity y",
  "orientation D xx", "orientation D xy", "orientation D yx", "orientation D yy",
  "strain-rate E xx", "strain-rate E xy", "strain-rate E yx", "strain-rate E yy"];
const SEQ = ["#cde2fb", "#9ec5f4", "#6da7ec", "#3987e5", "#2a78d6", "#1c5cab", "#104281", "#0d366b"];
const DIV_NEG = ["#104281", "#2a78d6", "#86b6ef"], DIV_POS = ["#f3b1a5", "#e34948", "#9c1f1f"];

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const state = { clips: null, clipIdx: 0, channel: 0, colorBy: "alpha", reveal: false, revealed: new Set(),
  raw: new Map(), frames: null, map: {}, results: null, pre: null, shown: new Set(), hover: null };

const isDark = () => document.documentElement.dataset.theme === "dark" ||
  (document.documentElement.dataset.theme !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const fmt = (v, d = 2) => (v >= 0 ? "" : "−") + Math.abs(v).toFixed(d);
const f3 = (v) => v.toFixed(3);
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const sd = (a) => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };
function setStatus(t) { $("#status").textContent = t; }

/* ---------------------------------------------------------------- colour */
function hexToRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function lerpStops(stops, t) {
  t = Math.min(1, Math.max(0, t)); const x = t * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(x)), f = x - i;
  const a = hexToRgb(stops[i]), b = hexToRgb(stops[i + 1]);
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}
const rgb = (c) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
const seqStops = () => (isDark() ? [...SEQ].reverse().slice(1) : SEQ.slice(1));
const seqColor = (t) => lerpStops(seqStops(), t);
const divStops = () => [...DIV_NEG, isDark() ? "#383835" : "#f0efec", ...DIV_POS];
const divColor = (t) => lerpStops(divStops(), (t + 1) / 2);

async function fetchBytes(url) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 60000);
  try {
    const r = await fetch(url, { signal: ctl.signal, cache: "no-cache" });   // revalidate: data must match this code
    if (!r.ok) throw new Error(`HTTP ${r.status} for ${url.split("/").pop()}`);
    return new Uint8Array(await r.arrayBuffer());
  } finally { clearTimeout(timer); }
}
const getJSON = async (u) => JSON.parse(new TextDecoder().decode(await fetchBytes(u)));

/* ---------------------------------------------------------------- 1 · scale symmetry (schematic) */
const CLOUD = (() => {   // fixed illustrative 2-D cloud: three anisotropic clusters, deterministic
  let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const g = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
  const centres = [[-0.55, -0.3], [0.5, -0.35], [0.05, 0.55]];
  return Array.from({ length: 150 }, (_, i) => { const c = centres[i % 3]; return [c[0] + 0.16 * g(), c[1] + 0.12 * g()]; });
})();
function drawSymmetry(c) {
  $("#c-out").textContent = c.toFixed(2);
  const cv = $("#cloud"), dpr = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
  if (W) {
    cv.width = W * dpr; cv.height = H * dpr;
    const ctx = cv.getContext("2d"); ctx.scale(dpr, dpr); ctx.clearRect(0, 0, W, H);
    const R = Math.min(W, H) * 0.42, cx = W / 2, cy = H / 2;
    ctx.strokeStyle = css("--grid"); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy); ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R); ctx.stroke();
    ctx.fillStyle = css("--vicreg");
    for (const p of CLOUD) { ctx.beginPath(); ctx.arc(cx + p[0] * R * c, cy - p[1] * R * c, 3.2, 0, 2 * Math.PI); ctx.fill(); }
    ctx.fillStyle = css("--muted"); ctx.font = "11px system-ui, sans-serif"; ctx.textAlign = "left";
    ctx.fillText(c <= 0.05 ? `c = ${c.toFixed(2)}: approaching the constant encoder (limit c → 0, not attained)` : `exact symmetry: representation × ${c.toFixed(2)}`, 10, H - 10);
  }
  const v = 2.25, hinge = Math.max(0, 1 - Math.sqrt(c * c * v + 1e-4));   // implemented VICReg hinge, illustrative variance v
  const items = [
    ["Prediction loss (∝ c²)", c * c, 1, "var(--text-2)"],
    ["Invariant term (aux head, angular band)", 0.6, 1, "var(--vicreg_phys)"],
    ["VICReg variance hinge", hinge, 1, "var(--vicreg)"],
  ];
  $("#sym-bars").innerHTML = items.map(([n, v, mx, col]) => `<div class="bar-row"><span>${n}</span>
    <div class="bar-track" aria-hidden="true"><div class="bar-fill" style="width:${(v / mx) * 100}%;background:${col}"></div></div>
    <output>${v.toFixed(2)}</output></div>`).join("");
}
function bindSymmetry() {
  const sl = $("#c-slider"), upd = () => drawSymmetry(+sl.value / 100);
  sl.addEventListener("input", upd); addEventListener("resize", upd); upd();
}

/* ---------------------------------------------------------------- generic dot chart (rows × MSE) */
function dotChart({ title, rows, metricLabel, xmax, legend }) {
  // rows: [{label, colorVar, values:[...], mean, emph}]
  const W = 520, L = 150, Rr = 54, T = 8, rowH = 34, B = 30, H = T + rows.length * rowH + B;
  const allv = rows.flatMap((r) => r.values.concat([r.mean]));
  const x0 = 0, x1 = xmax || Math.max(...allv) * 1.08;
  const X = (v) => L + (v - x0) / (x1 - x0) * (W - L - Rr);
  const ticks = []; for (let t = 0; t <= x1 + 1e-9; t += x1 > 0.3 ? 0.1 : 0.05) ticks.push(+t.toFixed(2));
  let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${title}; table view available below">`;
  svg += `<g class="axis">${ticks.map((t) => `<line x1="${X(t)}" x2="${X(t)}" y1="${T}" y2="${H - B}"/><text x="${X(t)}" y="${H - B + 14}" text-anchor="middle">${t.toFixed(2)}</text>`).join("")}
    <text x="${(L + W - Rr) / 2}" y="${H - 2}" text-anchor="middle">${metricLabel}</text></g>`;
  rows.forEach((r, i) => {
    const y = T + i * rowH + rowH / 2, col = `var(--${r.colorVar})`;
    svg += `<text class="mlab" x="${L - 10}" y="${y + 4}" text-anchor="end"${r.emph ? ' font-weight="600"' : ""}>${r.label}</text>`;
    svg += `<rect x="${X(0)}" y="${y - 6}" width="${Math.max(0, X(r.mean) - X(0))}" height="12" rx="2" fill="${col}" opacity=".18"/>`;
    svg += `<line x1="${X(r.mean)}" x2="${X(r.mean)}" y1="${y - 9}" y2="${y + 9}" stroke="${col}" stroke-width="2.5" stroke-linecap="round"/>`;
    r.values.forEach((v, s) => {
      svg += `<circle class="pt" cx="${X(v)}" cy="${y + (s - 2) * 1.6}" r="4.5" fill="${col}" stroke="var(--surface)" stroke-width="2" data-tip="${r.label} · seed ${s}: ${f3(v)}"/>`;
    });
    svg += `<text class="dlab" x="${W - Rr + 8}" y="${y + 4}">${f3(r.mean)}</text>`;
  });
  svg += "</svg>";
  const div = document.createElement("div"); div.className = "chart-wide";
  div.innerHTML = `<h3 style="margin-bottom:6px">${title}</h3>${legend || ""}${svg}<div class="tooltip" hidden></div>`;
  const tip = div.querySelector(".tooltip");
  div.querySelectorAll(".pt").forEach((c) => {
    const show = (e) => {
      tip.textContent = c.dataset.tip; tip.hidden = false;
      const dr = div.getBoundingClientRect(); let left = e.clientX - dr.left + 12;
      if (left + tip.offsetWidth > dr.width) left = e.clientX - dr.left - tip.offsetWidth - 12;
      tip.style.left = `${Math.max(4, left)}px`; tip.style.top = `${e.clientY - dr.top + 12}px`;
      c.setAttribute("r", 6.5);
    };
    c.addEventListener("pointermove", show); c.addEventListener("pointerdown", show);
    c.addEventListener("pointerleave", () => { tip.hidden = true; c.setAttribute("r", 4.5); });
  });
  return div;
}

/* ---------------------------------------------------------------- 2 · record */
function drawRecord() {
  const F = state.results.full_data.methods;
  $("#pm").textContent = `MSE ${state.results.predict_mean_val.toFixed(3)}`;
  const xmax = Math.ceil(Math.max(...F.flatMap((m) => m.seeds_linear.concat(m.seeds_knn))) * 10 + 0.5) / 10;
  const wrap = $("#record-charts"); wrap.innerHTML = "";
  for (const [k, lab] of [["linear", "Linear probe"], ["knn", "kNN probe"]]) {
    wrap.appendChild(dotChart({
      title: `${lab} · validation MSE`, metricLabel: "MSE (lower is better)", xmax,
      rows: F.map((m) => ({ label: m.label, colorVar: m.key === "VICReg" ? "vicreg" : "other", values: m[`seeds_${k}`], mean: m[k][0], emph: m.key === "VICReg" })),
    }));
  }
  const pm = (v) => `${f3(v[0])}<span class="muted"> ± ${f3(v[1])}</span>`;
  $("#record-table").innerHTML = `<div class="table-wrap" tabindex="0"><table><caption class="sr-only">Full-data comparison, five seeds</caption>
    <thead><tr><th>Method</th><th></th><th>Linear</th><th>kNN</th><th>Linear per seed (0–4)</th></tr></thead><tbody>
    ${F.map((m) => `<tr><td>${m.label}</td><td></td><td>${pm(m.linear)}</td><td>${pm(m.knn)}</td><td>${m.seeds_linear.map(f3).join(" · ")}</td></tr>`).join("")}</tbody></table></div>`;
  const C = state.results.criteria;
  $("#criteria-table").innerHTML = `<caption class="sr-only">Criteria as tests (manuscript appendix Table 8)</caption>
    <thead><tr><th>Criterion</th><th>Tests</th><th class="wrap-cell">Constrains</th><th class="wrap-cell">Stage reached</th><th class="wrap-cell">Outcome</th></tr></thead><tbody>
    ${C.map((c) => `<tr class="${c.criterion === "VICReg-Phys V2" ? "hl" : ""}"><td>${c.criterion}</td><td>${c.tests}</td><td class="wrap-cell">${c.constrains}</td><td class="wrap-cell">${c.stage}</td><td class="wrap-cell">${c.outcome}</td></tr>`).join("")}</tbody>`;
}

/* ---------------------------------------------------------------- 3 · VICReg-Phys */
function drawVicregPhys() {
  const V = state.results.vicreg_phys, A = V.arms, order = ["vicreg", "v2_direct", "v2_direct_shuffled"];
  const legend = `<div class="legend small">${order.map((a) => `<span><span class="swatch s-${ARM_KEY[a]}" aria-hidden="true"></span>${A[a].label}</span>`).join("")}</div>`;
  const xmax = Math.ceil(Math.max(...order.flatMap((a) => A[a].linear.concat(A[a].knn))) * 20 + 0.5) / 20;
  const wrap = $("#vp-charts"); wrap.innerHTML = "";
  for (const [k, lab] of [["linear", "Linear probe"], ["knn", "kNN probe"]]) {
    wrap.appendChild(dotChart({
      title: `${lab} · validation MSE, 5 seeds`, metricLabel: "MSE (lower is better)", xmax, legend,
      rows: order.map((a) => ({ label: A[a].label, colorVar: ARM_KEY[a], values: A[a][k], mean: mean(A[a][k]), emph: a === "v2_direct" })),
    }));
  }
  const cell = (a, k, s) => {
    const v = A[a][k][s], worse = a === "v2_direct" && v > A.vicreg[k][s];
    return `<td${worse ? ' style="font-weight:600"' : ""}>${f3(v)}${worse ? ' <span class="st fail">✗ worse than VICReg</span>' : ""}</td>`;
  };
  $("#vp-table").innerHTML = `<div class="table-wrap" tabindex="0"><table><caption class="sr-only">Per-seed validation MSE</caption>
    <thead><tr><th>Seed</th><th></th>${order.map((a) => `<th>${A[a].label} linear</th>`).join("")}${order.map((a) => `<th>${A[a].label} kNN</th>`).join("")}</tr></thead><tbody>
    ${[0, 1, 2, 3, 4].map((s) => `<tr><td>${s}</td><td></td>${order.map((a) => cell(a, "linear", s)).join("")}${order.map((a) => cell(a, "knn", s)).join("")}</tr>`).join("")}
    <tr><td>mean ± sd</td><td></td>${["linear", "knn"].flatMap((k) => order.map((a) => `<td>${f3(mean(A[a][k]))} ± ${f3(sd(A[a][k]))}</td>`)).join("")}</tr></tbody></table></div>`;
  const P = (b, m) => V.paired.find((p) => p.candidate === "VICReg-Phys V2" && p.baseline === b && p.metric === m);
  const lin = P("VICReg (matched)", "linear"), knn = P("VICReg (matched)", "knn");
  const pct = (p) => `${(Math.abs(p.rel_change) * 100).toFixed(1)}%`;
  $("#vp-verdict").innerHTML = `<strong>Result: better mean error, but the locked gate failed.</strong> Against matched VICReg,
    mean validation MSE was ${pct(lin)} lower on the linear probe (better on ${lin.n_better} of 5 seeds, sign-flip p = ${lin.signflip_p})
    and ${pct(knn)} lower with kNN (${knn.n_better} of 5 seeds, p = ${knn.signflip_p}, the smallest value possible with five seeds).
    ${V.gate.filter((g) => !g.pass).map((g) => `Criterion ${g.id} (${g.definition}) failed: ${g.detail.split("; ").find((x) => x.includes("+")) || g.detail}.`).join(" ")}
    The result is therefore reported as promising but unconfirmed.`;
  $("#gate-table").innerHTML = `<caption class="sr-only">Locked gate criteria</caption><thead><tr><th>Criterion</th><th class="wrap-cell">Definition</th><th>Result</th><th class="wrap-cell">Detail</th></tr></thead><tbody>
    ${V.gate.map((g) => `<tr><td>${g.id}</td><td class="wrap-cell">${g.definition}</td><td><span class="st ${g.pass ? "pass" : "fail"}">${g.pass ? "✓ pass" : "✗ fail"}</span></td><td class="wrap-cell small">${g.detail}</td></tr>`).join("")}</tbody>`;
}

/* ---------------------------------------------------------------- 4 · clips */
async function clipRaw(i) {
  if (!state.raw.has(i)) { state.raw.set(i, await fetchBytes(`assets/clips/${state.clips[i].file}`)); if (state.raw.size > 2) state.raw.delete(state.raw.keys().next().value); }
  return state.raw.get(i);
}
const labelsVisible = (i) => state.reveal || state.revealed.has(i);
function buildClipGrid() {
  const g = $("#clip-grid"); g.innerHTML = "";
  state.clips.forEach((c, i) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "clip"; b.dataset.idx = i; b.setAttribute("aria-pressed", i === state.clipIdx);
    const lab = labelsVisible(i) ? `α ${fmt(c.labels.alpha, 0)} · ζ ${fmt(c.labels.zeta, 0)}` : "";
    b.setAttribute("aria-label", `Clip ${i + 1}${lab ? `, ${lab}` : ""}`);
    b.innerHTML = `<img src="assets/clips/thumb_${String(i).padStart(2, "0")}.png" alt="" loading="lazy"><span>Clip ${i + 1}${lab ? `<br>${lab}` : ""}</span>`;
    b.addEventListener("click", () => selectClip(i));
    g.appendChild(b);
  });
}
async function selectClip(i) {
  state.clipIdx = i;
  $$(".clip").forEach((b) => b.setAttribute("aria-pressed", +b.dataset.idx === i));
  $("#frames-clip").textContent = `· clip ${i + 1}`;
  setStatus(state.shown.has(i) ? `Showing precomputed predictions for clip ${i + 1}.` : `Clip ${i + 1} selected. Press Reveal predictions.`);
  renderResults(); drawMaps();
  await drawFrames();
}
function frameCanvases(idx, ch, T, W, H) {
  const wrap = $("#frames"); wrap.innerHTML = "";
  return Array.from({ length: T }, (_, t) => {
    const fig = document.createElement("figure"), cv = document.createElement("canvas");
    cv.width = W; cv.height = H; cv.setAttribute("role", "img");
    cv.setAttribute("aria-label", `Clip ${idx + 1}, ${CHANNELS[ch]}, context frame ${t + 1}`);
    fig.appendChild(cv);
    const cap = document.createElement("figcaption"); cap.textContent = `t = ${t + 1}`; fig.appendChild(cap);
    wrap.appendChild(fig);
    return cv;
  });
}
function colorbar(ch, l, h, diverging) {
  const stops = (diverging ? divStops() : seqStops()).join(",");
  $("#colorbar").innerHTML = `<span>${l.toPrecision(3)}</span><span class="bar" style="background:linear-gradient(90deg,${stops})"></span><span>${h.toPrecision(3)}</span>
    <span class="muted">${CHANNELS[ch]} · ${diverging ? "diverging, zero-centred" : "sequential"} · scaled per clip and channel</span>`;
}
async function drawFrames() {
  const idx = state.clipIdx, ch = state.channel, c = state.clips[idx], [, T, H, W] = c.shape;
  if (ch === 0 && !state.raw.has(idx) && state.frames) {
    const img = new Image(); img.src = `assets/clips/frames_${String(idx).padStart(2, "0")}_${isDark() ? "dark" : "light"}.png`;
    try { await img.decode(); } catch { setStatus(`Could not load the preview for clip ${idx + 1}.`); return; }
    if (idx !== state.clipIdx || ch !== state.channel) return;
    frameCanvases(idx, ch, T, W, H).forEach((cv, t) => cv.getContext("2d").drawImage(img, t * W, 0, W, H, 0, 0, W, H));
    const f = state.frames[idx]; colorbar(ch, f.lo, f.hi, false);
    return;
  }
  let u8;
  try { u8 = await clipRaw(idx); } catch (e) { setStatus(`Could not load clip ${idx + 1}: ${e.message}`); return; }
  if (idx !== state.clipIdx || ch !== state.channel) return;
  const per = T * H * W, o = ch * per, lo = c.lo[ch], sc = c.scale[ch];
  let qmin = 255, qmax = 0;
  for (let j = 0; j < per; j++) { const q = u8[o + j]; if (q < qmin) qmin = q; if (q > qmax) qmax = q; }
  const vlo = lo + qmin * sc, vhi = lo + qmax * sc, diverging = ch !== 0, amax = Math.max(Math.abs(vlo), Math.abs(vhi)) || 1;
  const lut = new Uint8ClampedArray(256 * 3);
  for (let q = 0; q < 256; q++) {
    const col = diverging ? divColor((lo + q * sc) / amax) : seqColor((q - qmin) / ((qmax - qmin) || 1));
    lut[3 * q] = col[0]; lut[3 * q + 1] = col[1]; lut[3 * q + 2] = col[2];
  }
  frameCanvases(idx, ch, T, W, H).forEach((cv, t) => {
    const ctx = cv.getContext("2d"), img = ctx.createImageData(W, H), d = img.data, base = o + t * H * W;
    for (let p = 0; p < H * W; p++) { const q = 3 * u8[base + p]; d[4 * p] = lut[q]; d[4 * p + 1] = lut[q + 1]; d[4 * p + 2] = lut[q + 2]; d[4 * p + 3] = 255; }
    ctx.putImageData(img, 0, 0);
  });
  if (diverging) colorbar(ch, -amax, amax, true); else colorbar(ch, vlo, vhi, false);
}
function reveal() {
  const i = state.clipIdx; state.shown.add(i); state.revealed.add(i);
  buildClipGrid(); renderResults(); drawMaps();
  setStatus(`Showing precomputed predictions for clip ${i + 1}.`);
}
function renderResults() {
  const idx = state.clipIdx, c = state.clips[idx], wrap = $("#results"), show = labelsVisible(idx), truth = [c.labels.alpha, c.labels.zeta];
  const on = state.shown.has(idx);
  wrap.innerHTML = "";
  for (const m of MODELS) {
    const r = on ? state.pre.clips[idx].models[m] : null, meta = state.pre.models[m], card = document.createElement("div");
    card.className = "result-card";
    const row = (name, v) => `<span>${name}</span><span>${v ? fmt(v[0]) : "—"}</span><span>${v ? fmt(v[1]) : "—"}</span>` +
      `<span class="err">${v && show ? `${fmt(Math.abs(v[0] - truth[0]))} · ${fmt(Math.abs(v[1] - truth[1]))}` : ""}</span>`;
    card.innerHTML = `<h3><span class="swatch s-${m}" aria-hidden="true"></span>${LABEL[m]}</h3>
      <div class="kv"><span class="h"></span><span class="h">α</span><span class="h">ζ</span><span class="h">|error| α · ζ</span>
        <span>true</span><span>${show ? fmt(truth[0]) : "hidden"}</span><span>${show ? fmt(truth[1]) : "hidden"}</span><span></span>
        ${row("linear probe", r && r.linear)}${row(`kNN (k=${meta.knn_k})`, r && r.knn)}</div>
      <p class="meta">seed 0 · ${meta.checkpoint.replace(".pth", "")} · validation linear MSE ${f3(meta.val_reproduced.linear_mean)} (reported ${f3(meta.val_paper.linear_mean)})<br>
        ${on ? `8-bit storage changes this embedding by at most ${c.quantization_impact[m].toExponential(1)}` : "not revealed for this clip yet"}</p>`;
    wrap.appendChild(card);
  }
}

/* ---------------------------------------------------------------- maps */
const mapGeom = {};
function drawMaps() {
  if (!MODELS.every((m) => state.map[m])) return;
  const key = state.colorBy === "alpha" ? 0 : 1;
  const all = MODELS.flatMap((m) => state.map[m].labels.map((l) => l[key]));
  const lo = Math.min(...all), hi = Math.max(...all), traj = state.clips[state.clipIdx].trajectory;
  const PAL = Array.from({ length: 64 }, (_, i) => rgb(seqColor(i / 63)));
  const colorOf = (v) => PAL[Math.round((v - lo) / ((hi - lo) || 1) * 63)];
  const showTraj = labelsVisible(state.clipIdx), on = state.shown.has(state.clipIdx);
  for (const m of MODELS) {
    const cv = $(`.map[data-model="${m}"] canvas`), dpr = devicePixelRatio || 1;
    const W = cv.clientWidth, H = cv.clientHeight; if (!W) continue;
    cv.width = W * dpr; cv.height = H * dpr;
    const ctx = cv.getContext("2d"); ctx.scale(dpr, dpr); ctx.clearRect(0, 0, W, H);
    const mp = state.map[m], pts = mp.xy, live = on ? state.pre.clips[state.clipIdx].models[m] : null;
    const xs = pts.map((p) => p[0]).concat(live ? [live.xy[0]] : []), ys = pts.map((p) => p[1]).concat(live ? [live.xy[1]] : []);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], pl = 26, pr = 12, pt = 12, pb = 24;
    const sx = (v) => pl + (v - x0) / ((x1 - x0) || 1) * (W - pl - pr), sy = (v) => H - pb - (v - y0) / ((y1 - y0) || 1) * (H - pt - pb);
    mapGeom[m] = { sx, sy, pts, mp };
    ctx.fillStyle = css("--muted"); ctx.font = "11px system-ui, sans-serif";
    ctx.textAlign = "center"; ctx.fillText("PC1 →", W / 2, H - 6);
    ctx.save(); ctx.translate(11, H / 2); ctx.rotate(-Math.PI / 2); ctx.fillText("PC2 →", 0, 0); ctx.restore();
    const surf = css("--surface");
    pts.forEach((p, i) => {
      if (showTraj && mp.traj[i] === traj) return;
      ctx.beginPath(); ctx.arc(sx(p[0]), sy(p[1]), 2.6, 0, 2 * Math.PI); ctx.fillStyle = colorOf(mp.labels[i][key]); ctx.fill();
    });
    if (showTraj) {
      ctx.lineWidth = 1.5; ctx.strokeStyle = css("--text-2");
      pts.forEach((p, i) => { if (mp.traj[i] !== traj) return; ctx.beginPath(); ctx.arc(sx(p[0]), sy(p[1]), 3.4, 0, 2 * Math.PI); ctx.fillStyle = surf; ctx.fill(); ctx.stroke(); });
    }
    if (live) {
      const X = sx(live.xy[0]), Y = sy(live.xy[1]);
      ctx.beginPath(); ctx.arc(X, Y, 8, 0, 2 * Math.PI); ctx.lineWidth = 4; ctx.strokeStyle = surf; ctx.stroke();
      ctx.lineWidth = 2.5; ctx.strokeStyle = css("--ring"); ctx.stroke();
    }
    if (state.hover && state.hover.m === m) {
      const p = pts[state.hover.i]; ctx.beginPath(); ctx.arc(sx(p[0]), sy(p[1]), 5, 0, 2 * Math.PI); ctx.lineWidth = 2; ctx.strokeStyle = css("--ring"); ctx.stroke();
    }
  }
  const stops = Array.from({ length: 8 }, (_, i) => rgb(seqColor(i / 7))).join(",");
  $("#ramp-legend").innerHTML = `<span>${state.colorBy === "alpha" ? "α" : "ζ"} ${fmt(lo, 0)}</span><span class="bar" style="background:linear-gradient(90deg,${stops})"></span><span>${fmt(hi, 0)}</span>`;
}
function spearman(a, b) {
  const rank = (v) => { const o = v.map((x, i) => [x, i]).sort((p, q) => p[0] - q[0]), r = new Array(v.length); let i = 0;
    while (i < o.length) { let j = i; while (j + 1 < o.length && o[j + 1][0] === o[i][0]) j++; for (let k = i; k <= j; k++) r[o[k][1]] = (i + j) / 2; i = j + 1; } return r; };
  const ra = rank(a), rb = rank(b), n = a.length, ma = mean(ra), mb = mean(rb);
  let num = 0, da = 0, db = 0; for (let i = 0; i < n; i++) { num += (ra[i] - ma) * (rb[i] - mb); da += (ra[i] - ma) ** 2; db += (rb[i] - mb) ** 2; }
  return num / Math.sqrt(da * db);
}
function mapSummaries() {
  for (const m of MODELS) {
    const mp = state.map[m], pc1 = mp.xy.map((p) => p[0]), pc2 = mp.xy.map((p) => p[1]);
    const a = mp.labels.map((l) => l[0]), z = mp.labels.map((l) => l[1]);
    const txt = `PC1 explains ${(mp.explained[0] * 100).toFixed(0)}% and PC2 ${(mp.explained[1] * 100).toFixed(0)}% of the variance. ` +
      `Rank correlation with α: PC1 ${fmt(spearman(pc1, a))}, PC2 ${fmt(spearman(pc2, a))}; with ζ: PC1 ${fmt(spearman(pc1, z))}, PC2 ${fmt(spearman(pc2, z))}.`;
    $(`[data-summary="${m}"]`).textContent = txt;
    $(`.map[data-model="${m}"] canvas`).setAttribute("aria-label", `${LABEL[m]} validation embedding map, 1,776 points. ${txt}`);
  }
  const n = Math.max(...state.map.vicreg.traj) + 1; let rows = "";
  const byTraj = Object.fromEntries(MODELS.map((m) => { const b = Array.from({ length: n }, () => []); state.map[m].traj.forEach((t, i) => b[t].push(i)); return [m, b]; }));
  for (let t = 0; t < n; t++) {
    const cells = MODELS.map((m) => { const mp = state.map[m], idx = byTraj[m][t]; const c = [0, 1].map((d) => mean(idx.map((i) => mp.xy[i][d]))); return `<td>${fmt(c[0])}</td><td>${fmt(c[1])}</td>`; });
    const l = state.map.vicreg.labels[state.map.vicreg.traj.indexOf(t)];
    rows += `<tr><td>${t + 1}</td><td>${fmt(l[0], 0)}</td><td>${fmt(l[1], 0)}</td>${cells.join("")}</tr>`;
  }
  $("#map-table").innerHTML = `<div class="table-wrap" tabindex="0"><table><caption class="sr-only">Centroid of each validation trajectory in each map</caption><thead><tr><th>Trajectory</th><th>α</th><th>ζ</th>${MODELS.map((m) => `<th>${LABEL[m]} PC1</th><th>${LABEL[m]} PC2</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div>`;
}
function bindMapPointer() {
  const tip = $("#tooltip"), panel = $(".map-panel");
  $$(".map canvas").forEach((cv) => {
    const m = cv.closest(".map").dataset.model;
    const show = (e) => {
      const g = mapGeom[m]; if (!g) return;
      const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
      let bi = -1, bd = e.pointerType === "touch" ? 400 : 144;
      g.pts.forEach((p, i) => { const d = (g.sx(p[0]) - mx) ** 2 + (g.sy(p[1]) - my) ** 2; if (d < bd) { bd = d; bi = i; } });
      if (bi < 0) { tip.hidden = true; state.hover = null; drawMaps(); return; }
      state.hover = { m, i: bi }; drawMaps();
      const l = g.mp.labels[bi], pr = panel.getBoundingClientRect(), xy = g.pts[bi];
      tip.innerHTML = `<strong>${LABEL[m]}</strong><br>α ${fmt(l[0], 0)} · ζ ${fmt(l[1], 0)}<br>PC1 ${fmt(xy[0])} · PC2 ${fmt(xy[1])}<br><span class="muted">trajectory ${g.mp.traj[bi] + 1} of 24</span>`;
      tip.hidden = false;
      let left = e.clientX - pr.left + 14; const top = e.clientY - pr.top + 14;
      if (left + tip.offsetWidth > pr.width - 8) left = e.clientX - pr.left - tip.offsetWidth - 14;
      tip.style.left = `${Math.max(4, left)}px`; tip.style.top = `${top}px`;
    };
    cv.addEventListener("pointermove", show); cv.addEventListener("pointerdown", show);
    cv.addEventListener("pointerleave", (e) => { if (e.pointerType !== "touch") { tip.hidden = true; state.hover = null; drawMaps(); } });
  });
}

/* ---------------------------------------------------------------- wiring */
function bindControls() {
  const sel = $("#channel-select");
  CHANNELS.forEach((n, i) => { const o = document.createElement("option"); o.value = i; o.textContent = `${i} · ${n}`; sel.appendChild(o); });
  sel.addEventListener("change", () => { state.channel = +sel.value; drawFrames(); });
  $$(".color-btn").forEach((b) => b.addEventListener("click", () => {
    state.colorBy = b.dataset.color; $$(".color-btn").forEach((x) => x.setAttribute("aria-pressed", x === b)); drawMaps();
  }));
  $("#reveal").addEventListener("change", (e) => { state.reveal = e.target.checked; buildClipGrid(); renderResults(); drawMaps(); });
  $("#run-btn").addEventListener("click", reveal);
  addEventListener("resize", () => drawMaps());
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { drawMaps(); drawFrames(); drawSymmetry(+$("#c-slider").value / 100); });
}

window.__demoState = state; // read-only hook for automated checks

(async function main() {
  bindControls(); bindSymmetry();
  try {
    const [results, man] = await Promise.all([getJSON("assets/results.json"), getJSON("assets/MANIFEST.json").catch(() => null)]);
    state.results = results; drawRecord(); drawVicregPhys();
    if (man) $("#version-line").textContent = `Built ${man.built_utc}. Every file is listed with its SHA-256 in assets/MANIFEST.json.`;
  } catch (e) { console.error(e); return; }
  // clip explorer: shown only when its precomputed read-outs for both encoders are present
  try {
    const [clips, pre, frames] = await Promise.all([getJSON("assets/clips/clips.json"), getJSON("assets/precomputed.json"),
      getJSON("assets/clips/frames.json").catch(() => null)]);
    if (!MODELS.every((m) => pre.models && pre.models[m]) || !clips.clips.every((c) => c.quantization_impact)) return;
    state.frames = frames; state.clips = clips.clips; state.pre = pre;
    $("#live").hidden = false;
    buildClipGrid(); renderResults();
    $("#frames-clip").textContent = "· clip 1";
    await drawFrames();
  } catch (e) { console.error(e); return; }
  await Promise.all(MODELS.map(async (m) => {
    try { state.map[m] = await getJSON(`assets/${m}/val_map.json`); $(`[data-ev="${m}"]`).textContent = `· PC1 ${(state.map[m].explained[0] * 100).toFixed(0)}% · PC2 ${(state.map[m].explained[1] * 100).toFixed(0)}%`; }
    catch (e) { $(`[data-summary="${m}"]`).textContent = `Map unavailable: ${e.message}`; }
  }));
  if (MODELS.every((m) => state.map[m])) { drawMaps(); bindMapPointer(); (window.requestIdleCallback || setTimeout)(() => mapSummaries()); }
  $("#run-btn").disabled = false;
  setStatus("Ready. Pick a clip and press Reveal predictions.");
})();
