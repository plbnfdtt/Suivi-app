/* FORGE — interface et stockage local. */
(function () {
  "use strict";
  const P = window.PLAN, E = window.ENGINE, $ = s => document.querySelector(s);

  /* ================= STOCKAGE =================
     Les 7 premières clés datent de la v1 : même format, données existantes conservées. */
  const K = { gtg: "gtg-log-v1", active: "strength-active-v1", history: "strength-history-v1", weight: "bodyweight-log-v1", max: "maxtest-log-v1", sessions: "session-log-v1", notes: "exo-notes-v1",
    check: "readiness-v1", tests: "tests-v1", targets: "targets-v1", race: "race-model-v1" };
  const EMPTY = { gtg: {}, active: null, history: [], weight: [], max: { pushups: [], pullups: [] }, sessions: [], notes: {}, check: {}, tests: {}, targets: {}, race: {} };
  const get = n => { try { const r = localStorage.getItem(K[n]); const v = r ? JSON.parse(r) : null; return v === null ? structuredClone(EMPTY[n]) : v; } catch (e) { return structuredClone(EMPTY[n]); } };
  const put = (n, v) => { try { localStorage.setItem(K[n], JSON.stringify(v)); } catch (e) { toast("Stockage plein : la saisie n'est pas enregistrée"); } };

  /* ================= OUTILS ================= */
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
  const today = () => E.toKey(new Date());
  const DAYS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"], LONG = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
  const TYPES = { course: "Course", force: "Force", hyrox: "Hyrox", boxe: "Boxe", velo: "Vélo", emom: "EMOM", autre: "Autre" };
  const EFF = { repos: "Repos", facile: "Facile", modere: "Modéré", dur: "Dur", course: "Course" };
  const fd = (k, o) => E.toDate(k).toLocaleDateString("fr-FR", o || { day: "numeric", month: "short" });
  const n1 = v => String(Math.round(v * 10) / 10).replace(".", ",");
  const num = v => { const n = parseFloat(String(v || "").replace(",", ".")); return n > 0 ? n : 0; };
  const dur = m => m >= 60 ? Math.floor(m / 60) + "h" + String(Math.round(m % 60)).padStart(2, "0") : Math.round(m) + " min";
  const pace = r => E.fmtTime(r[0]) + " à " + E.fmtTime(r[1]) + " /km";
  const eff = e => `<span class="eff ${e}">${EFF[e]}</span>`;
  const entries = () => E.allEntries(get("sessions"), get("history"));
  const bwAt = d => { const w = get("weight"), b = w.filter(x => x.date <= d).pop() || w[0]; return b ? b.weight : 0; };
  let tt; function toast(m) { const t = $("#toast"); t.textContent = m; t.className = "on"; clearTimeout(tt); tt = setTimeout(() => t.className = "", 2600); }

  /* Tests : pompes, tractions et poids gardent leur emplacement v1. */
  function series(id) {
    if (id === "weight") return get("weight").map(x => ({ date: x.date, v: x.weight }));
    if (id === "pushups" || id === "pullups") return (get("max")[id] || []).map(x => ({ date: x.date, v: x.reps }));
    if (P.LIFTS.includes(id)) return E.liftSeries(id, get("history"), bwAt);
    return get("tests")[id] || [];
  }
  function saveSeries(id, arr) {
    arr = arr.slice().sort((a, b) => a.date < b.date ? -1 : 1);
    if (id === "weight") put("weight", arr.map(x => ({ date: x.date, weight: x.v })));
    else if (id === "pushups" || id === "pullups") { const m = get("max"); m[id] = arr.map(x => ({ date: x.date, reps: x.v })); put("max", m); }
    else { const t = get("tests"); t[id] = arr; put("tests", t); }
  }
  const last = a => a[a.length - 1];
  const metric = id => P.TESTS.find(t => t.id === id) || { id, label: id, kind: "kg", better: "up", lift: true };
  const show = (m, v) => m.kind === "time" ? E.fmtTime(v) : m.kind === "reps" ? v + " reps" : n1(v) + " kg";

  const ui = { tab: "jour", week: today(), check: false, draft: {}, q: "", loadSel: 0 };

  /* ================= GRAPHIQUES ================= */
  function line(pts, m, target) {
    if (pts.length < 2) return "";
    const W = 340, H = 110, vals = pts.map(p => p.v).concat(target || []), lo = Math.min(...vals), hi = Math.max(...vals), r = hi - lo || 1;
    const t0 = E.toDate(pts[0].date), T = E.toDate(last(pts).date) - t0 || 1;
    const x = p => 6 + (E.toDate(p.date) - t0) / T * (W - 12), y = v => 24 + (1 - (v - lo) / r) * (H - 54);
    const e = last(pts);
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(m.label)} : de ${show(m, pts[0].v)} à ${show(m, e.v)}">
      ${target ? `<line x1="0" x2="${W}" y1="${y(target)}" y2="${y(target)}" stroke="#93A1AE" stroke-dasharray="4 4"/><text x="0" y="${y(target) - 5}">Cible ${show(m, target)}</text>` : ""}
      <path d="${pts.map((p, i) => (i ? "L" : "M") + x(p).toFixed(1) + " " + y(p.v).toFixed(1)).join("")}" fill="none" stroke="#FF7A3D" stroke-width="2" stroke-linejoin="round"/>
      ${pts.map(p => `<circle cx="${x(p)}" cy="${y(p.v)}" r="4" fill="#FF7A3D" stroke="#192027" stroke-width="2"><title>${fd(p.date)} : ${show(m, p.v)}</title></circle>`).join("")}
      <text x="0" y="${H - 4}">${fd(pts[0].date)}</text><text x="${W}" y="${H - 4}" text-anchor="end">${fd(e.date)}</text></svg>`;
  }
  /* Barres hebdo : réalisé devant, cible en fond. Un appui sélectionne la semaine. */
  function bars(rows, act, label) {
    const W = 340, H = 130, base = H - 20, max = Math.max(1, ...rows.map(r => Math.max(r.v, r.t || 0))), bw = W / rows.length, w = Math.min(24, bw - 2);
    const bar = (x, v, fill) => { const h = v / max * (base - 18), r = Math.min(4, h, w / 2); return h > 0 ? `<path fill="${fill}" d="M${x} ${base}v${-(h - r)}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}v${h - r}z"/>` : ""; };
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="group" aria-label="${label}"><line x1="0" x2="${W}" y1="${base}" y2="${base}" stroke="#2A343E"/>
      ${rows.map((r, i) => { const x = i * bw + (bw - w) / 2; return `<g data-act="${act}" data-v="${r.key}" role="button" tabindex="0" aria-label="${r.title}"><title>${r.title}</title><rect x="${i * bw}" y="0" width="${bw}" height="${H}" fill="transparent"/>
        ${r.t ? bar(x, r.t, "#34414D") : ""}${bar(x, r.v, "#FF7A3D")}${r.sel ? `<rect x="${x}" y="${base + 3}" width="${w}" height="3" rx="1.5" fill="#EEF2F5"/>` : ""}${r.lab ? `<text x="${x}" y="${H}" >${r.lab}</text>` : ""}</g>`; }).join("")}</svg>`;
  }

  function season() {
    const a = P.BLOCKS[0].from, z = last(P.BLOCKS).to, len = E.diffDays(a, z) + 1, t = today(), pos = k => (E.diffDays(a, k) + .5) / len * 100;
    const r = P.RACES.map(x => { const d = E.diffDays(t, x.iso); return `<span>${x.short} <b>${d > 0 ? "J-" + d : d ? "couru" : "aujourd'hui"}</b></span>`; }).join("");
    return `<div class="season"><div class="track">${P.BLOCKS.map(b => `<i class="${t > b.to ? "past" : t >= b.from ? "now" : ""}" style="flex:${E.diffDays(b.from, b.to) + 1}"></i>`).join("")}
      ${P.RACES.map(x => `<span class="pin" style="left:${pos(x.iso)}%"></span>`).join("")}</div><div class="lab">${r}</div></div>`;
  }
  const gear = `<button class="icon" data-act="settings" aria-label="Données et sauvegarde"><svg viewBox="0 0 24 24"><path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/></svg></button>`;

  /* ================= AUJOURD'HUI ================= */
  function sessionCard(s, i, k, done) {
    const p = E.paces((last(series("t5k")) || {}).v), cap = s.long && E.longCap(k, entries());
    const items = s.items.slice();
    if (s.pace) items.unshift(p ? "Allure : " + pace(p[s.pace]) : "Allure : à calculer après ton test 5 km");
    if (cap) items.push("Plafond du jour : " + n1(cap) + " km (110 % de ta plus longue sortie des 30 derniers jours)");
    const run = s.type !== "repos";
    return `<div class="card sess"><div class="sec" style="margin:0">${eff(s.effort)}<span class="small muted">${done ? '<span class="good">Fait</span>' : s.dur ? "≈ " + dur(s.dur) : ""}</span></div>
      <h2>${esc(s.title)}</h2>${s.swapped ? `<p class="small muted">Remplace : ${esc(s.swapped)}</p>` : ""}<ul>${items.map(x => `<li>${esc(x)}</li>`).join("")}</ul>
      ${run && !done ? (s.template ? `<button class="btn" data-act="startPlan" data-v="${i}">Démarrer la séance</button>` : s.test ? `<button class="btn" data-act="metric" data-v="${s.test}">Saisir le chrono</button>` : `<button class="btn" data-act="logPlan" data-v="${i}">Enregistrer la séance</button>`) : ""}</div>`;
  }
  const isDone = (s, k, es) => es.some(e => e.date === k && (e.type === s.type || (s.type === "force" && e.src === "force")));

  function checkCard(c) {
    return `<div class="card">${E.CHECK.map(([id, l]) => `<div class="scale"><span>${l}</span>${[1, 2, 3, 4, 5].map(v => `<button data-act="check" data-id="${id}" data-v="${v}" class="${c[id] === v ? "on" : ""}" aria-pressed="${c[id] === v}" aria-label="${l} ${v} sur 5">${v}</button>`).join("")}</div>`).join("")}
      <p class="small muted" style="margin:0 0 8px">1 = mauvais, 5 = excellent</p>
      ${[["tibia", "Tibia"], ["back", "Dos"]].map(([id, l]) => `<div class="pain"><label for="p-${id}">${l}</label><input id="p-${id}" type="range" min="0" max="10" value="${c[id] || 0}" data-change="pain" data-id="${id}"><output class="${(c[id] || 0) > 3 ? "bad" : ""}">${c[id] || 0}/10</output></div>`).join("")}
      <p class="small muted">Douleur : au-dessus de 3, la séance change.</p></div>`;
  }

  function signals(k, es) {
    const out = [], w = E.weekStats(k, es), ratio = E.loadRatio(k, es);
    if (ratio !== null && ratio > 1.3) out.push(["warn", `Charge des 7 derniers jours : ${Math.round((ratio - 1) * 100)} % au-dessus de ta moyenne sur 4 semaines. Garde le reste de la semaine facile.`]);
    if (w.target && w.km > w.target.hi * 1.1) out.push(["warn", `${n1(w.km)} km courus pour ${w.target.hi} prévus cette semaine.`]);
    const pains = [0, 1, 2].map(i => (get("check")[E.addDays(k, -i)] || {}).tibia || 0);
    if (pains.every(x => x > 3)) out.push(["bad", "Tibia au-dessus de 3/10 trois jours de suite : parles-en au médecin du sport."]);
    const cr = get("sessions").filter(s => s.cramps && E.diffDays(s.date, k) < 30).length;
    if (cr) out.push(["warn", `Crampes sur ${cr} séance${cr > 1 ? "s" : ""} en 30 jours : à montrer au médecin, avec l'allure tenue.`]);
    const x = localStorage.getItem("last-export-v1"); let age = null; try { age = x ? E.diffDays(JSON.parse(x), k) : null; } catch (e) { /* date illisible */ }
    if (es.length && (age === null || age > 7)) out.push(["muted", `Sauvegarde : ${age === null ? "jamais faite" : "il y a " + age + " jours"}. <button class="link" data-act="settings">Exporter</button>`]);
    return out;
  }

  function vJour() {
    const k = today(), es = entries(), c = get("check")[k] || {}, d = E.decide(k, c, es), b = E.blockOf(k), w = E.weekStats(k, es), act = get("active");
    const open = d.score === null || ui.check, g = E.gtgPlan(k), gl = get("gtg")[k] || { pushups: [], pullups: [], passes: 0 }, sig = signals(k, es);
    return `<header class="head"><div><h2>${esc(fd(k, { weekday: "long", day: "numeric", month: "long" }))}</h2><p class="small muted">${b ? esc(b.title) : "Hors saison"}</p></div>${gear}</header>${season()}
      ${act ? `<section class="card row"><div style="flex:1"><h3>Séance en cours</h3><p class="small muted">${esc((P.TEMPLATES[act.template] || { name: "Force" }).name)}, ${fd(act.date)}</p></div><button class="link" data-act="tab" data-v="seances">Reprendre</button></section>` : ""}
      <div class="verdict"><h1 class="${{ go: "good", adapte: "warn", stop: "bad" }[d.status] || ""}">${d.label}</h1><ul>${d.why.map(x => `<li>${esc(x)}</li>`).join("")}</ul>
      ${d.score !== null ? `<button class="link" data-act="toggleCheck">${open ? "Masquer le check-in" : "État " + d.score + "/100, modifier"}</button>` : ""}</div>
      ${open ? `<div style="margin:12px 0 10px">${checkCard(c)}</div>` : ""}
      <div style="margin-top:12px">${d.sessions.length ? d.sessions.map((s, i) => sessionCard(s, i, k, isDone(s, k, es))).join("") : `<div class="card">Aucune séance prévue : la saison planifiée est terminée.</div>`}</div>
      <button class="link" data-act="log" data-v="${k}">Enregistrer une autre séance</button>
      <section><div class="sec"><h2>Grease the groove</h2>${gl.passes ? `<button class="link" style="padding:0" data-act="gtgUndo">Annuler le dernier</button>` : ""}</div>
      <div class="card gtg"><div><span class="num">${gl.passes}<small class="muted" style="font-size:22px"> / ${g.goal}</small></span><p class="small muted">${E.sum(gl.pushups)} pompes, ${E.sum(gl.pullups)} tractions</p></div>
      <button class="btn" data-act="gtg" ${g.goal ? "" : "disabled"}>${g.goal ? g.push + " pompes" + (g.pull ? " + " + g.pull + " tractions" : "") : "Pause"}</button></div><p class="small muted" style="margin-top:8px">${esc(g.note)}</p></section>
      <section><div class="sec"><h2>Cette semaine</h2><span class="small muted">${w.doneRequired} jour${w.doneRequired > 1 ? "s" : ""} sur ${w.required.length}</span></div>${strip(w, k)}
      <div class="stats" style="margin-top:18px">${weekNums(w)}</div></section>
      ${sig.length ? `<section><h2>À surveiller</h2><div class="list">${sig.map(([c, t]) => `<div class="${c}"><p>${t}</p></div>`).join("")}</div></section>` : ""}`;
  }
  const RANK = ["repos", "facile", "modere", "dur", "course"];
  const top = k => E.planFor(k).map(s => s.effort).sort((a, b) => RANK.indexOf(b) - RANK.indexOf(a))[0] || "repos";
  function strip(w, k) {
    return `<div class="week">${w.keys.map((d, i) => `<button data-act="goWeek" data-v="${d}" class="${top(d)} ${d === k ? "now" : ""}" aria-label="${LONG[i]} : ${EFF[top(d)]}${w.done.includes(i) ? ", fait" : ""}">${DAYS[i]}<i class="${w.done.includes(i) ? "ok" : ""}"></i></button>`).join("")}</div>
      <div class="legend">${RANK.slice(0, 4).map(eff).join("")}<span class="eff" style="--c:transparent;gap:0">plein = fait</span></div>`;
  }
  const tgt = w => w.target ? (w.target.lo === w.target.hi ? w.target.lo : w.target.lo + "-" + w.target.hi) : null;
  function weekNums(w) {
    return `<div><span class="num">${n1(w.km)}<small>${tgt(w) ? " / " + tgt(w) : ""}</small></span><p>km courus</p></div><div><span class="num">${w.hard}<small> / 3 max</small></span><p>séances dures</p></div><div><span class="num">${w.load}</span><p>charge (durée × RPE)</p></div>`;
  }

  /* ================= PLAN ================= */
  function vPlan() {
    const t = today(), es = entries(), w = E.weekStats(ui.week, es), b = w.target && w.target.block, rows = [];
    for (let k = P.BLOCKS[0].from; k <= last(P.BLOCKS).to; k = E.addDays(k, 7)) {
      const x = E.weekStats(k, es), prev = E.addDays(k, -7);
      rows.push({ key: k, v: x.km, t: x.target && x.target.hi, sel: k === w.keys[0], title: `Semaine du ${fd(k)} : ${n1(x.km)} km courus, ${tgt(x)} prévus`, lab: rows.length && k.slice(5, 7) !== prev.slice(5, 7) ? fd(k, { month: "short" }) : "" });
    }
    return `<header class="head"><h1>Plan</h1>${gear}</header>${season()}
      <section><h2>Kilomètres par semaine</h2><div class="card" style="margin-top:12px">${bars(rows, "goWeek", "Kilomètres par semaine")}<div class="key"><span><i style="background:#FF7A3D"></i>Courus</span><span><i style="background:#34414D"></i>Prévus</span></div></div></section>
      <section><div class="sec" style="align-items:center"><button class="icon" data-act="goWeek" data-v="${E.addDays(ui.week, -7)}" aria-label="Semaine précédente"><svg viewBox="0 0 24 24"><path d="m15 5-7 7 7 7"/></svg></button>
        <div style="text-align:center"><h2>${fd(w.keys[0])} – ${fd(w.keys[6])}</h2><p class="small muted">${b ? esc(b.title) + (w.target.n > 1 ? `, semaine ${w.target.i + 1}/${w.target.n}` : "") : "Hors saison"}</p></div>
        <button class="icon" data-act="goWeek" data-v="${E.addDays(ui.week, 7)}" aria-label="Semaine suivante"><svg viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg></button></div>
      ${b ? `<p style="margin-bottom:14px;color:var(--soft)">${esc(b.focus)}</p>` : ""}<div class="stats">${weekNums(w)}</div>
      ${w.noLoad ? `<p class="small muted" style="margin-top:8px">${w.noLoad} séance${w.noLoad > 1 ? "s" : ""} sans durée ou RPE, absente${w.noLoad > 1 ? "s" : ""} de la charge.</p>` : ""}
      <div class="list" style="margin-top:12px">${w.keys.map((d, i) => `<div class="day ${d === t ? "now" : ""}"><div class="d"><b>${E.toDate(d).getDate()}</b>${DAYS[i]}</div><div class="grow">
        ${E.planFor(d).map(s => `<div style="margin-bottom:4px"><h3>${esc(s.title)}</h3>${eff(s.effort)}${s.dur ? `<span class="small muted"> · ${dur(s.dur)}</span>` : ""}</div>`).join("") || `<span class="muted">Rien de prévu</span>`}
        ${w.entries.filter(e => e.date === d).map(entryBtn).join("")}${w.done.includes(i) && !w.entries.some(e => e.date === d) ? `<p class="small good">Validé par une autre séance de la semaine</p>` : ""}</div>
        ${d <= t ? `<button class="icon" data-act="log" data-v="${d}" aria-label="Ajouter une séance le ${fd(d)}"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button>` : ""}</div>`).join("")}</div></section>
      <section class="guide"><h2 style="margin-bottom:10px">Repères</h2>${P.GUIDE.map(g => `<details><summary>${esc(g.title)}</summary><ul>${g.items.map(x => `<li>${esc(x)}</li>`).join("")}</ul></details>`).join("")}</section>`;
  }
  const entryTitle = e => e.src === "force" ? (P.TEMPLATES[e.raw.template] || { name: "Force" }).name : TYPES[e.type] || "Séance";
  const entryMeta = e => [e.km && n1(e.km) + " km", e.dplus && e.dplus + " m D+", e.dur && dur(e.dur), e.rpe && "RPE " + e.rpe].filter(Boolean).join(", ");
  const entryBtn = e => `<button class="entry" data-act="open" data-src="${e.src}" data-v="${esc(e.id)}"><b>${esc(entryTitle(e))}</b> ${entryMeta(e)}</button>`;

  /* ================= SÉANCES ================= */
  const exoDef = (act, ex) => ex.p || (P.TEMPLATES[act.template] || { exos: [] }).exos.find(x => x.n === ex.name) || null;
  const lastSets = name => { for (const h of get("history")) { const x = (h.exercises || []).find(e => e.name === name && e.sets.length); if (x) return { date: h.date, sets: x.sets }; } return null; };
  const setTxt = s => (s.w ? n1(s.w) + " kg × " : "") + s.r + (s.rpe ? " @" + s.rpe : "");
  function draft(act, ex) {
    if (!ui.draft[ex.name]) {
      const l = lastSets(ex.name), p = exoDef(act, ex), sg = p && l && E.suggest(p, l.sets, bwAt(today())), ls = l && last(l.sets);
      ui.draft[ex.name] = { w: sg || (ls ? ls.w : p && !p.zero ? 20 : 0), r: p ? p.reps[1] : ls ? ls.r : 8, rpe: p ? p.rpe : 7 };
    }
    return ui.draft[ex.name];
  }
  const bestW = name => Math.max(0, ...get("history").flatMap(h => (h.exercises || []).filter(e => e.name === name).flatMap(e => e.sets.map(s => s.w))));

  function vSeances() {
    const act = get("active");
    if (act) return vActive(act);
    const es = entries();
    return `<header class="head"><h1>Séances</h1>${gear}</header>
      <section style="margin-top:20px"><button class="btn" data-act="log" data-v="${today()}">Enregistrer course, Hyrox, vélo, boxe</button></section>
      <section><h2>Démarrer une séance de force</h2><div class="list" style="margin-top:6px">${Object.entries(P.TEMPLATES).map(([k, t]) => `<button data-act="start" data-v="${k}"><span class="grow"><h3>${t.name}</h3><span class="small muted">${t.sub}</span></span><span class="muted">${t.exos.length ? t.exos.length + " exos" : ""}</span></button>`).join("")}</div></section>
      <section><h2>Historique</h2>${es.length ? `<div class="list" style="margin-top:6px">${es.slice(0, ui.all ? undefined : 20).map(e => `<button data-act="open" data-src="${e.src}" data-v="${esc(e.id)}"><span class="grow"><h3>${esc(entryTitle(e))}</h3><span class="small muted">${entryMeta(e) || (e.src === "force" ? (e.raw.exercises || []).filter(x => x.sets.length).map(x => esc(x.name)).join(", ") : esc(e.raw.note))}</span></span><span class="small muted">${fd(e.date)}</span></button>`).join("")}</div>${es.length > 20 && !ui.all ? `<button class="link" data-act="all">Tout afficher (${es.length})</button>` : ""}` : `<p class="muted" style="margin-top:8px">Ta première séance apparaîtra ici.</p>`}</section>`;
  }
  function vActive(act) {
    const t = P.TEMPLATES[act.template] || { name: "Force" }, notes = get("notes");
    const pool = P.EXO_POOL.filter(e => !act.exercises.some(x => x.name === e) && e.toLowerCase().includes(ui.q.toLowerCase())).slice(0, 8);
    const step = (i, f, v, u, s) => `<div class="step"><button data-act="step" data-i="${i}" data-f="${f}" data-v="${-s}" aria-label="Moins, ${u}">−</button><div><b>${n1(v)}</b><span>${u}</span></div><button data-act="step" data-i="${i}" data-f="${f}" data-v="${s}" aria-label="Plus, ${u}">+</button></div>`;
    return `<header class="head"><div><h1>${t.name}</h1><p class="small muted">${fd(act.date)}${act.light ? ", version allégée" : ""}</p></div><button class="link bad" data-act="cancel">Abandonner</button></header><section style="margin-top:20px">
      ${act.exercises.map((ex, i) => { const p = exoDef(act, ex), l = lastSets(ex.name), d = draft(act, ex), u = p && p.unit || "reps", sg = p && l && E.suggest(p, l.sets, bwAt(today())), best = bestW(ex.name);
        return `<div class="card exo"><div class="sec" style="margin:0"><h2>${esc(ex.name)}</h2><span class="muted small">${ex.sets.length}${p ? " / " + p.sets : ""} séries</span></div>
          ${p ? `<p style="color:var(--soft)">${p.sets} × ${p.reps[0] === p.reps[1] ? p.reps[0] : p.reps.join("-")} ${u === "m" ? "m" : ""} à RPE ${p.rpe}${sg ? `, essaie <b>${n1(sg)} kg</b>` : ""}</p>` : ""}
          <p class="small muted">${l ? "Le " + fd(l.date) + " : " + l.sets.map(setTxt).join(", ") : "Première fois sur cet exercice"}</p>
          <textarea rows="1" data-input="note" data-n="${esc(ex.name)}" placeholder="Note pour la prochaine fois" aria-label="Note ${esc(ex.name)}">${esc(notes[ex.name])}</textarea>
          ${ex.sets.length ? `<div class="chips">${ex.sets.map(s => `<span class="chip ${best && s.w > best ? "pr" : ""}">${setTxt(s)}${best && s.w > best ? " record" : ""}</span>`).join("")}</div>` : ""}
          <div class="steps">${step(i, "w", d.w, "kg", 2.5)}${step(i, "r", d.r, u, u === "m" ? 10 : 1)}${step(i, "rpe", d.rpe, "RPE", .5)}</div>
          <button class="btn alt" data-act="addSet" data-v="${i}">Valider la série</button>${ex.sets.length ? `<button class="link" data-act="undoSet" data-v="${i}">Annuler la dernière série</button>` : ""}</div>`; }).join("")}</section>
      <section><label><h2>Ajouter un exercice</h2><input id="q" data-input="q" value="${esc(ui.q)}" placeholder="Rechercher"></label><div class="chips">${pool.map(e => `<button class="chip" data-act="addExo" data-v="${esc(e)}">${esc(e)}</button>`).join("")}</div></section>
      <section><button class="btn" data-act="finish">Terminer la séance</button></section>`;
  }

  /* ================= PERFORMANCE ================= */
  function vPerf() {
    const t = today(), es = entries(), m = E.raceModel(get("race")), p5 = last(series("t5k")), p = E.paces(p5 && p5.v), rows = [], T = v => v ? E.fmtTime(v) : "–", goal = P.RACE_GOAL_TOTAL;
    for (let i = 7; i >= 0; i--) { const k = E.monday(E.addDays(t, -7 * i)), w = E.weekStats(k, es); rows.push({ key: i, v: w.load, sel: i === ui.loadSel, k, w, title: `Semaine du ${fd(k)} : charge ${w.load}`, lab: i % 2 ? fd(k, { day: "2-digit", month: "2-digit" }) : "" }); }
    const sel = rows.find(r => r.key === ui.loadSel), ratio = E.loadRatio(t, es), mrow = id => {
      const x = metric(id), s = series(id), l = last(s), tg = get("targets")[id], age = l && E.diffDays(l.date, t), late = x.every && (!l || age > x.every);
      return `<button data-act="metric" data-v="${esc(id)}"><span class="grow"><h3>${esc(x.label)}</h3><span class="small ${late ? "warn" : "muted"}">${l ? (age ? "Il y a " + age + " j" : "Aujourd'hui") + (late ? ", à refaire" : "") : x.lift ? "Aucune série enregistrée" : "Jamais testé"}${tg ? " · cible " + show(x, tg) : ""}</span></span>
        <span style="text-align:right"><span class="num">${l ? show(x, l.v) : "–"}</span>${s.length > 1 ? `<br><span class="small ${x.better && l.v !== s[0].v ? ((l.v > s[0].v) === (x.better === "up") ? "good" : "warn") : "muted"}">${l.v > s[0].v ? "+" : l.v < s[0].v ? "−" : "="}${l.v === s[0].v ? "" : x.kind === "time" ? E.fmtTime(Math.abs(l.v - s[0].v)) : n1(Math.abs(l.v - s[0].v))} depuis ${fd(s[0].date)}</span>` : ""}</span></button>`; };
    return `<header class="head"><h1>Performance</h1>${gear}</header>
      <section style="margin-top:20px"><h2>Hyrox Pro Doubles, 10 avril</h2><div class="card" style="margin-top:12px">
        ${m.projection ? `<div class="hero">${T(m.projection)}</div><p class="muted">Projection. ${m.projection > goal ? `Encore <b class="warn">${T(m.projection - goal)}</b> à gagner pour l'heure.` : `<b class="good">Objectif couvert.</b>`}</p><p class="small muted">${m.known} segment${m.known > 1 ? "s" : ""} sur ${m.rows.length} mesuré${m.known > 1 ? "s" : ""}, les autres comptés à leur cible.</p>`
          : `<div class="hero">1:00:00</div><p class="muted">Objectif, contre 1:05:00 en avril 2026. Saisis tes temps par segment pour obtenir une projection.</p>`}
        ${m.levers.length ? `<p style="margin-top:12px">Où gagner : ${m.levers.slice(0, 3).map(r => `<b>${esc(r.label.split(/,| ×| \d/)[0])}</b> ${T(r.gap)}`).join(", ")}.</p>` : ""}</div>
        <div style="margin-top:14px"><div class="seg hd"><span>Segment</span><span>2026</span><span>Actuel</span><span>Cible</span></div>
        ${m.rows.map(r => `<button class="seg" data-act="segment" data-v="${r.id}"><span>${esc(r.label)}</span><span class="num muted">${T(r.ref)}</span><span class="num ${r.gap === null ? "muted" : r.gap > 0 ? "warn" : "good"}">${T(r.cur)}</span><span class="num">${T(r.target)}</span></button>`).join("")}
        <div class="seg"><b>Total</b><span class="num muted">1:05:00</span><span class="num">${T(m.projection)}</span><span class="num ${m.target > goal ? "warn" : ""}">${T(m.target)}</span></div></div>
        <p class="small muted">1 s/km gagnée vaut 8 s à l'arrivée. Les cibles par segment sont une hypothèse de départ à corriger avec tes temps.</p></section>
      <section><h2>Allures</h2>${p ? `<div class="list"><div><span class="grow">Facile</span><span class="num">${pace(p.easy)}</span></div><div><span class="grow">Sous-seuil (semi)</span><span class="num">${pace(p.sub)}</span></div><div><span class="grow">Fractionné (5 km)</span><span class="num">${pace(p.vo2)}</span></div></div><p class="small muted">Calculées sur ton 5 km du ${fd(p5.date)} en ${T(p5.v)}.</p>` : `<p class="muted" style="margin:8px 0">Un chrono sur 5 km suffit à calculer tes trois allures. Test prévu le 23 janvier.</p><button class="btn alt" data-act="metric" data-v="t5k">Saisir un 5 km</button>`}</section>
      <section><h2>Tests</h2><div class="list" style="margin-top:6px">${P.TESTS.map(x => mrow(x.id)).join("")}</div></section>
      <section><h2>Force, 1RM estimé</h2><div class="list" style="margin-top:6px">${P.LIFTS.map(mrow).join("")}</div></section>
      <section><h2>Charge d'entraînement</h2><div class="card" style="margin-top:12px">${bars(rows, "loadSel", "Charge hebdomadaire")}<p style="margin-top:12px"><b>Semaine du ${fd(sel.k)}</b> : charge ${sel.w.load}, ${dur(sel.w.min)}, ${n1(sel.w.km)} km</p>
        <p class="small muted">${ratio === null ? "La comparaison à ta moyenne démarre après 5 semaines de séances avec durée et RPE." : `7 derniers jours : ${Math.round(ratio * 100)} % de ta moyenne sur 4 semaines.`}</p></div></section>`;
  }

  /* ================= FEUILLES ================= */
  const sheet = $("#sheet");
  function openSheet(html) { sheet.innerHTML = html; if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; }
  const close = () => sheet.close();
  sheet.addEventListener("click", e => { if (e.target === sheet) { const r = sheet.getBoundingClientRect(); if (e.clientY < r.top) close(); } });
  const sheetHead = (t, sub) => `<div class="head"><div><h2>${t}</h2>${sub ? `<p class="small muted">${sub}</p>` : ""}</div><button class="link" data-act="close">Fermer</button></div>`;
  const rpeRow = v => `<div class="full"><span class="small" style="font-weight:600;color:var(--soft)">Difficulté ressentie (RPE)</span><div class="rpe" id="rpe" data-v="${v || ""}">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => `<button type="button" data-act="rpe" data-v="${n}" class="${Math.round(v) === n ? "on" : ""}">${n}</button>`).join("")}</div></div>`;

  function logSheet(s, edit) {
    openSheet(`${sheetHead(edit ? "Modifier la séance" : "Enregistrer une séance")}<div class="f" id="form" data-id="${edit ? esc(s.id) : ""}">
      <label>Date<input type="date" id="f-date" value="${s.date}" max="${today()}"></label><label>Type<select id="f-type">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}" ${k === s.type ? "selected" : ""}>${v}</option>`).join("")}</select></label>
      <label>Durée (min)<input id="f-dur" inputmode="numeric" value="${s.dur || ""}"></label><label>Distance courue (km)<input id="f-km" inputmode="decimal" value="${s.km ? n1(s.km) : ""}"></label>${rpeRow(s.rpe)}
      <label>Dénivelé + (m)<input id="f-dplus" inputmode="numeric" value="${s.dplus || ""}"></label><label>Compte pour<select id="f-for"><option value="">Le jour même</option>${LONG.map((d, i) => `<option value="${i}" ${s.forDay === i ? "selected" : ""}>${d}</option>`).join("")}</select></label>
      <label class="full">Note<input id="f-note" value="${esc(s.note)}" placeholder="Allure tenue, sensations"></label><label class="full check"><input type="checkbox" id="f-cramps" ${s.cramps ? "checked" : ""}>Crampes pendant la séance</label></div>
      <button class="btn" data-act="saveLog">Enregistrer</button>${edit ? `<button class="link bad" data-act="delLog" data-v="${esc(s.id)}">Supprimer la séance</button>` : ""}`);
  }
  function metricSheet(id) {
    const m = metric(id), s = series(id), tg = get("targets")[id], ph = m.kind === "time" ? (id === "hang" ? "1:15" : "20:30") : m.kind === "kg" ? "80,5" : "12", val = v => v ? (m.kind === "time" ? E.fmtTime(v) : n1(v)) : "";
    openSheet(`${sheetHead(esc(m.label), m.lift ? "1RM estimé depuis tes séances (Epley, sans tenir compte du RPE)" : "")}<div style="margin-top:14px">${line(s, m, tg)}</div>
      <div class="f">${m.lift ? "" : `<label>Résultat${m.kind === "time" ? " (min:s)" : m.kind === "kg" ? " (kg)" : " (reps)"}<input id="m-v" placeholder="${ph}" inputmode="${m.kind === "time" ? "text" : "decimal"}"></label><label>Date<input type="date" id="m-d" value="${today()}" max="${today()}"></label>`}
      <label class="full">Ta cible<input id="m-t" value="${val(tg)}" placeholder="Facultatif"></label></div><button class="btn" data-act="saveMetric" data-v="${esc(id)}">Enregistrer</button>
      ${s.length ? `<div class="list" style="margin-top:14px">${s.slice().reverse().map(x => `<div><span class="grow">${fd(x.date, { day: "numeric", month: "long", year: "numeric" })}</span><span class="num">${show(m, x.v)}</span>${m.lift ? "" : `<button class="link bad" data-act="delMetric" data-id="${id}" data-v="${x.date}">Supprimer</button>`}</div>`).join("")}</div>` : ""}`);
  }
  function segSheet(id) {
    const r = E.raceModel(get("race")).rows.find(x => x.id === id), T = v => v ? E.fmtTime(v) : "";
    openSheet(`${sheetHead(esc(r.label), r.id === "run" ? "Allure moyenne par km, en condition Hyrox" : "Temps en min:s")}<div class="f"><label class="full">Actuel, dernière mesure<input id="s-cur" value="${T(r.cur)}" placeholder="4:10"></label><label>Avril 2026<input id="s-ref" value="${T(r.ref)}" placeholder="Facultatif"></label><label>Cible<input id="s-target" value="${T(r.target)}"></label></div><button class="btn" data-act="saveSeg" data-v="${id}">Enregistrer</button>`);
  }
  function openEntry(src, id) {
    if (src === "log") { const s = get("sessions").find(x => String(x.id) === id); if (s) logSheet(s, true); return; }
    const h = get("history")[+id]; if (!h) return;
    openSheet(`${sheetHead((P.TEMPLATES[h.template] || { name: "Force" }).name, fd(h.date, { day: "numeric", month: "long", year: "numeric" }))}<div class="list" style="margin:12px 0">${(h.exercises || []).filter(x => x.sets.length).map(x => `<div><span class="grow"><h3>${esc(x.name)}</h3><span class="small muted">${x.sets.map(setTxt).join(", ")}</span></span></div>`).join("") || `<p class="muted">Aucune série.</p>`}</div>
      <div class="f"><label class="full">Durée (min)<input id="h-dur" inputmode="numeric" value="${h.dur || ""}"></label>${rpeRow(h.rpe)}</div><button class="btn" data-act="saveForce" data-v="${id}">Enregistrer</button><button class="link bad" data-act="delForce" data-v="${id}">Supprimer la séance</button>`);
  }
  function settings() {
    openSheet(`${sheetHead("Données")}<p style="margin:14px 0;color:var(--soft)">Tout reste sur ce téléphone. Exporte chaque semaine vers iCloud Drive : si tu effaces les données du navigateur, seule cette sauvegarde te restera.</p>
      <div class="row"><button class="btn" data-act="export">Exporter</button><button class="btn alt" data-act="import">Importer</button></div><input type="file" id="file" accept="application/json,.json" hidden>
      <h2 style="margin-top:28px">Bilan à partager</h2><p style="margin:8px 0 14px;color:var(--soft)">Un résumé texte de tes 4 dernières semaines, à coller à ton coach ou à Claude. Il contient tes douleurs et ton poids.</p><button class="btn alt" data-act="brief">Copier le bilan</button>`);
  }
  function brief() {
    const t = today(), es = entries(), b = E.blockOf(t), m = E.raceModel(get("race")), out = [`FORGE, bilan du ${fd(t, { day: "numeric", month: "long", year: "numeric" })}`, ""];
    P.RACES.forEach(r => out.push(`${r.name} : J-${E.diffDays(t, r.iso)}. ${r.goal}`));
    if (b) out.push(`Bloc : ${b.title}. ${b.focus}`);
    out.push("", "4 dernières semaines");
    for (let i = 3; i >= 0; i--) { const w = E.weekStats(E.addDays(t, -7 * i), es); out.push(`- ${fd(w.keys[0])} : ${w.doneRequired}/${w.required.length} jours prévus faits, ${n1(w.km)} km (prévu ${tgt(w) || "–"}), ${w.hard} dures, charge ${w.load}`); }
    const cs = Object.entries(get("check")).filter(([d, c]) => E.diffDays(d, t) < 14 && E.readiness(c) !== null).sort();
    if (cs.length) out.push("", "État, 14 jours", ...cs.map(([d, c]) => `- ${fd(d)} : ${E.readiness(c)}/100, tibia ${c.tibia || 0}, dos ${c.back || 0}`));
    out.push("", "Mesures", ...P.TESTS.map(x => x.id).concat(P.LIFTS).map(id => { const l = last(series(id)); return l && `- ${metric(id).label} : ${show(metric(id), l.v)} (${fd(l.date)})`; }).filter(Boolean));
    if (m.projection) out.push("", `Projection Hyrox : ${E.fmtTime(m.projection)} (${m.known}/${m.rows.length} segments mesurés)`);
    const nt = get("sessions").filter(s => s.note && E.diffDays(s.date, t) < 28); if (nt.length) out.push("", "Notes", ...nt.map(s => `- ${fd(s.date)} : ${s.note}`));
    return out.join("\n");
  }

  /* ================= ACTIONS ================= */
  function startSession(key, mod) {
    if (get("active") && !confirm("Une séance est déjà en cours. La remplacer ?")) return;
    const t = P.TEMPLATES[key]; ui.draft = {}; ui.q = "";
    put("active", { date: today(), template: key, startedAt: Date.now(), light: !!(mod && mod.light), exercises: t.exos.filter(e => !(mod && mod.noLegs && e.heavyLegs)).map(e => ({ name: e.n, sets: [], p: Object.assign({}, e, mod && mod.light ? { sets: Math.max(1, e.sets - 1) } : {}) })) });
    ui.tab = "seances"; render(true);
  }
  const todaySessions = () => E.decide(today(), get("check")[today()], entries()).sessions;
  const val = id => ($(id) || {}).value || "";
  function readKind(m, v) { return m.kind === "time" ? E.parseTime(v) : num(v) || null; }
  const editActive = f => { const a = get("active"); f(a); put("active", a); render(); };
  const rpeVal = () => +($("#rpe").dataset.v || 0);

  const A = {
    tab(v) { ui.tab = v; if (v === "plan") ui.week = today(); ui.check = false; render(true); },
    close, settings,
    all() { ui.all = true; render(); },
    toggleCheck() { ui.check = !ui.check; render(); },
    check(v, d) { const c = get("check"), k = today(); c[k] = Object.assign({ tibia: 0, back: 0 }, c[k], { [d.id]: +v }); const before = ui.check; put("check", c); ui.check = before || E.readiness(c[k]) === null; render(); },
    goWeek(v) { ui.week = v; if (ui.tab !== "plan") { ui.tab = "plan"; render(true); } else render(); },
    loadSel(v) { ui.loadSel = +v; render(); },
    log(v) { const s = E.planFor(v).find(x => x.type !== "repos"); logSheet({ date: v, type: s ? s.type : "course" }); },
    logPlan(v) { const s = todaySessions()[+v]; logSheet({ date: today(), type: s.type, dur: s.dur }); },
    open(v, d) { openEntry(d.src, v); }, metric: metricSheet, segment: segSheet,
    rpe(v, d, el) { const r = $("#rpe"); r.dataset.v = v; r.querySelectorAll("button").forEach(b => b.classList.toggle("on", b === el)); },
    saveLog() {
      const date = val("#f-date"), id = $("#form").dataset.id, list = get("sessions");
      if (!date || date > today()) return toast("Choisis une date passée ou aujourd'hui");
      const old = list.find(s => String(s.id) === id), fo = val("#f-for");
      const e = Object.assign({}, old, { id: old ? old.id : "s" + Date.now(), date, type: val("#f-type"), km: num(val("#f-km")), dplus: Math.round(num(val("#f-dplus"))), dur: Math.round(num(val("#f-dur"))), rpe: rpeVal(), forDay: fo === "" ? null : +fo, note: val("#f-note").trim(), cramps: $("#f-cramps").checked });
      if (old) list[list.indexOf(old)] = e; else list.push(e);
      put("sessions", list); close(); render(); toast(e.dur && e.rpe ? "Séance enregistrée, charge " + e.dur * e.rpe : "Séance enregistrée");
    },
    delLog(v) { if (!confirm("Supprimer cette séance ?")) return; put("sessions", get("sessions").filter(s => String(s.id) !== v)); close(); render(); },
    start(v) { startSession(v); }, startPlan(v) { const s = todaySessions()[+v]; startSession(s.template, s); },
    cancel() { if (confirm("Abandonner cette séance ? Les séries saisies seront perdues.")) { put("active", null); render(true); } },
    step(v, d) { const a = get("active"), x = draft(a, a.exercises[+d.i]), lim = { w: [0, 500], r: [1, 500], rpe: [5, 10] }[d.f]; x[d.f] = Math.min(lim[1], Math.max(lim[0], Math.round((x[d.f] + +v) * 10) / 10)); render(); },
    addSet(v) { editActive(a => { const x = a.exercises[+v], d = draft(a, x); x.sets.push({ w: d.w, r: d.r, rpe: d.rpe }); }); },
    undoSet(v) { editActive(a => a.exercises[+v].sets.pop()); },
    addExo(v) { ui.q = ""; editActive(a => a.exercises.push({ name: v, sets: [] })); },
    finish() {
      const a = get("active"), sets = a.exercises.flatMap(x => x.sets), min = a.startedAt ? Math.round((Date.now() - a.startedAt) / 6e4) : 0;
      openSheet(`${sheetHead("Terminer la séance", sets.length + " série" + (sets.length > 1 ? "s" : ""))}<div class="f"><label class="full">Durée (min)<input id="h-dur" inputmode="numeric" value="${min >= 5 && min <= 180 ? min : ""}"></label>${rpeRow(0)}</div><button class="btn" data-act="saveFinish">Enregistrer</button>`);
    },
    saveFinish() { const a = get("active"), h = get("history"); a.dur = Math.round(num(val("#h-dur"))); a.rpe = rpeVal(); delete a.startedAt; h.unshift(a); put("history", h); put("active", null); ui.draft = {}; close(); render(true); toast("Séance enregistrée"); },
    saveForce(v) { const h = get("history"); h[+v].dur = Math.round(num(val("#h-dur"))); h[+v].rpe = rpeVal(); put("history", h); close(); render(); },
    delForce(v) { if (!confirm("Supprimer cette séance ?")) return; const h = get("history"); h.splice(+v, 1); put("history", h); close(); render(); },
    saveMetric(id) {
      const m = metric(id), raw = val("#m-v").trim(), rt = val("#m-t").trim(), v = raw ? readKind(m, raw) : null, t = rt ? readKind(m, rt) : null, bad = "Format attendu : " + (m.kind === "time" ? "min:s, par exemple 20:30" : "un nombre");
      if ((raw && !v) || (rt && !t)) return toast(bad);
      const d = val("#m-d"); if (raw && (!d || d > today())) return toast("Choisis une date passée ou aujourd'hui");
      if (v) saveSeries(id, series(id).filter(x => x.date !== d).concat({ date: d, v }));
      const tg = get("targets"); if (t) tg[id] = t; else delete tg[id]; put("targets", tg);
      render(); metricSheet(id); toast("Enregistré");
    },
    delMetric(v, d) { if (!confirm("Supprimer cette mesure ?")) return; saveSeries(d.id, series(d.id).filter(x => x.date !== v)); render(); metricSheet(d.id); },
    saveSeg(id) {
      const o = {}, r = get("race");
      for (const f of ["cur", "ref", "target"]) { const raw = val("#s-" + f).trim(); if (!raw) continue; const v = E.parseTime(raw); if (!v) return toast("Format attendu : min:s, par exemple 4:10"); o[f] = v; }
      r[id] = o; put("race", r); close(); render();
    },
    gtg() { const g = E.gtgPlan(today()), l = get("gtg"), k = today(), e = l[k] || { pushups: [], pullups: [], passes: 0 }; e.pushups.push(g.push); if (g.pull) e.pullups.push(g.pull); e.passes++; e.lastTs = Date.now(); e.dayType = g.type; l[k] = e; put("gtg", l); render(); },
    gtgUndo() { const l = get("gtg"), e = l[today()]; if (!e || !e.passes) return; if (e.pullups.length === e.pushups.length) e.pullups.pop(); e.pushups.pop(); e.passes--; put("gtg", l); render(); },
    export() {
      const data = { exportedAt: new Date().toISOString() }; Object.keys(K).forEach(n => data[K[n]] = get(n));
      const u = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })), a = document.createElement("a");
      a.href = u; a.download = "forge-backup-" + today() + ".json"; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 1000);
      localStorage.setItem("last-export-v1", JSON.stringify(today())); render();
    },
    import() { $("#file").click(); },
    brief() { const t = brief(), ok = () => toast("Bilan copié"), ko = () => openSheet(`${sheetHead("Bilan")}<textarea rows="16" readonly>${esc(t)}</textarea>`); navigator.clipboard ? navigator.clipboard.writeText(t).then(ok, ko) : ko(); }
  };
  function importFile(file) {
    file.text().then(t => {
      const d = JSON.parse(t), names = Object.keys(K).filter(n => d[K[n]] !== undefined && (n === "active" || (d[K[n]] && Array.isArray(d[K[n]]) === Array.isArray(EMPTY[n]) && typeof d[K[n]] === "object")));
      if (!names.some(n => n !== "active")) throw new Error("vide");
      if (!confirm("Restaurer cette sauvegarde ? Elle remplacera les données actuelles.")) return;
      names.forEach(n => put(n, d[K[n]])); close(); render(true); toast("Sauvegarde restaurée");
    }).catch(() => toast("Ce fichier n'est pas une sauvegarde FORGE"));
  }

  document.addEventListener("click", e => { const b = e.target.closest("[data-act]"); if (b && !b.disabled) A[b.dataset.act](b.dataset.v, b.dataset, b); });
  document.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.matches("g[data-act]")) { e.preventDefault(); A[e.target.dataset.act](e.target.dataset.v, e.target.dataset, e.target); } });
  document.addEventListener("input", e => {
    const t = e.target;
    if (t.dataset.input === "note") { const n = get("notes"); if (t.value.trim()) n[t.dataset.n] = t.value; else delete n[t.dataset.n]; put("notes", n); }
    if (t.dataset.input === "q") { ui.q = t.value; render(); const q = $("#q"); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
    if (t.dataset.change === "pain") t.nextElementSibling.textContent = t.value + "/10";
  });
  document.addEventListener("change", e => {
    const t = e.target;
    if (t.dataset.change === "pain") { const c = get("check"), k = today(); c[k] = Object.assign({ tibia: 0, back: 0 }, c[k], { [t.dataset.id]: +t.value }); put("check", c); render(); }
    if (t.id === "file" && t.files[0]) importFile(t.files[0]);
  });

  const V = { jour: vJour, plan: vPlan, seances: vSeances, perf: vPerf };
  function render(top) {
    $("#view").innerHTML = V[ui.tab]();
    document.querySelectorAll(".tabs button").forEach(b => b.dataset.v === ui.tab ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current"));
    if (top) scrollTo(0, 0);
  }
  /* L'app reste ouverte d'un jour à l'autre sur iPhone : on se recale au retour. */
  let day = today();
  document.addEventListener("visibilitychange", () => { if (!document.hidden && today() !== day) { day = today(); ui.week = day; ui.check = false; render(); } });
  render();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js");
})();
