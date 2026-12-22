/* FORGE — moteur de décision. Fonctions pures : aucune lecture du DOM ni du stockage. */
(function (root) {
  "use strict";
  const P = root.PLAN || require("./plan.js");
  const pad = n => String(n).padStart(2, "0");
  const sum = a => a.reduce((x, y) => x + y, 0);

  /* ---- Dates (clés AAAA-MM-JJ, heure locale) ---- */
  const toKey = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const toDate = k => { const p = k.split("-").map(Number); return new Date(p[0], p[1] - 1, p[2]); };
  const addDays = (k, n) => { const d = toDate(k); return toKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };
  const diffDays = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5);
  const dow = k => (toDate(k).getDay() + 6) % 7;
  const monday = k => addDays(k, -dow(k));
  const weekKeys = k => { const m = monday(k); return [0, 1, 2, 3, 4, 5, 6].map(i => addDays(m, i)); };

  /* ---- Temps ---- */
  function fmtTime(s) {
    s = Math.round(s);
    const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), r = s % 60;
    return h ? h + ":" + pad(m) + ":" + pad(r) : m + ":" + pad(r);
  }
  function parseTime(v) {
    const p = String(v || "").trim().split(":");
    if (p.length < 2 || p.length > 3 || p.some(x => !/^\d{1,3}$/.test(x)) || p.slice(1).some(x => +x > 59)) return null;
    return p.reduce((a, x) => a * 60 + +x, 0) || null;
  }

  /* ---- Plan ---- */
  const blockOf = k => P.BLOCKS.find(b => k >= b.from && k <= b.to) || null;
  function planFor(k) {
    const b = blockOf(k);
    const ids = P.DATES[k] || (b ? P.WEEKS[b.week][dow(k)] : []);
    return ids.map(x => Object.assign({}, typeof x === "string" ? P.S[x] : x));
  }
  /* Une semaine appartient au bloc de son jeudi. */
  function weekTarget(k) {
    const thu = addDays(monday(k), 3), b = blockOf(thu);
    if (!b) return null;
    const n = Math.max(1, Math.round((diffDays(b.from, b.to) + 1) / 7));
    const i = Math.min(n - 1, Math.floor(diffDays(b.from, thu) / 7));
    if (!b.prog) return { lo: b.km[0], hi: b.km[1], block: b, i, n };
    const v = n > 1 ? b.km[0] + (b.km[1] - b.km[0]) * i / (n - 1) : b.km[0];
    return { lo: Math.round(v), hi: Math.round(v), block: b, i, n };
  }
  const nextRace = k => P.RACES.find(r => r.iso >= k) || null;

  /* ---- Journal unifié : séances saisies + musculation ---- */
  function allEntries(sessions, history) {
    return sessions.map(s => ({ src: "log", id: s.id, date: s.date, type: s.type, km: s.km || 0, dplus: s.dplus || 0, dur: s.dur || 0, rpe: s.rpe || 0, forDay: s.forDay, raw: s }))
      .concat(history.map((h, i) => ({ src: "force", id: i, date: h.date, type: "force", km: 0, dplus: 0, dur: h.dur || 0, rpe: h.rpe || 0, forDay: null, raw: h })))
      .sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
  }
  const load = e => e.dur * e.rpe;
  const isRun = e => e.type === "course" || e.type === "hyrox";
  const isHard = e => e.type !== "force" && e.rpe >= 7;
  const countsFor = e => (e.forDay === null || e.forDay === undefined) ? dow(e.date) : e.forDay;

  function weekStats(k, entries) {
    const keys = weekKeys(k), es = entries.filter(e => e.date >= keys[0] && e.date <= keys[6]);
    const required = [], done = [];
    keys.forEach((d, i) => {
      if (planFor(d).some(s => s.type !== "repos" && !s.optional)) required.push(i);
      if (es.some(e => countsFor(e) === i)) done.push(i);
    });
    return {
      keys, entries: es, km: sum(es.filter(isRun).map(e => e.km)), dplus: sum(es.map(e => e.dplus)), min: sum(es.map(e => e.dur)),
      load: sum(es.map(load)), noLoad: es.filter(e => !load(e)).length, hard: es.filter(isHard).length,
      required, done, doneRequired: required.filter(i => done.includes(i)).length, target: weekTarget(k)
    };
  }

  /* Charge des 7 derniers jours face à la moyenne hebdo des 28 jours précédents. null si l'historique est trop court. */
  function loadRatio(k, entries) {
    const scored = entries.filter(load);
    const w = scored.filter(e => { const d = diffDays(e.date, k); return d >= 0 && d < 7; });
    const prev = scored.filter(e => { const d = diffDays(e.date, k); return d >= 7 && d < 35; });
    if (prev.length < 6 || !prev.some(e => diffDays(e.date, k) >= 28)) return null;
    return sum(w.map(load)) / (sum(prev.map(load)) / 4);
  }

  /* Règle des 110 % sur la plus longue sortie des 30 jours précédents. */
  function longCap(k, entries) {
    const runs = entries.filter(e => e.type === "course" && e.km && diffDays(e.date, k) > 0 && diffDays(e.date, k) <= 30).map(e => e.km);
    return runs.length ? Math.max(...runs) * 1.1 : null;
  }

  /* ---- État du jour ---- */
  const CHECK = [["sleep", "Sommeil"], ["energy", "Énergie"], ["legs", "Jambes"], ["mind", "Envie"]];
  function readiness(c) {
    if (!c || CHECK.some(([id]) => !c[id])) return null;
    return Math.round((sum(CHECK.map(([id]) => c[id])) / CHECK.length - 1) / 4 * 100);
  }

  const bike = (s, hard) => ({ type: "velo", effort: hard ? "modere" : "facile", title: hard ? "Seuil sur le vélo" : "Vélo zone 2", dur: s.dur, swapped: s.title,
    items: [hard ? "Même durée d'effort que la séance prévue, sans impact" : "Durée égale à la séance prévue, cadence souple"] });

  /* Adapte la séance prévue à l'état du jour. Chaque changement porte sa raison. */
  function decide(k, check, entries) {
    const planned = planFor(k), score = readiness(check), why = [];
    if (score === null) return { status: "attente", label: "Fais ton check-in", score, sessions: planned, why: ["La séance s'ajuste à ton état du jour."] };
    const tib = check.tibia || 0, back = check.back || 0;
    let status = "go", sessions = planned;

    if (planned.some(s => s.race)) {
      if (tib > 3 || back > 3) why.push("Douleur au-dessus de 3/10 un jour de course : prends un avis médical avant de t'aligner.");
      return { status: why.length ? "adapte" : "go", label: why.length ? "Course à confirmer" : "Jour de course", score, sessions, why };
    }
    if (planned.length && planned.every(s => s.type === "repos") && Math.max(tib, back) < 6) return { status: "repos", label: "Repos prévu", score, sessions, why };
    if (Math.max(tib, back) >= 6) {
      return { status: "stop", label: "On s'arrête", score, sessions: [Object.assign({}, P.S.repos)],
        why: ["Douleur à " + Math.max(tib, back) + "/10 (" + (tib >= back ? "tibia" : "dos") + ") : repos, et avis médical si elle persiste."] };
    }
    if (score < 35) {
      return { status: "stop", label: "Repos", score, sessions: [Object.assign({}, P.S.repos)], why: ["État général à " + score + "/100 : cette séance te coûterait plus qu'elle ne rapporte."] };
    }
    const hardThisWeek = weekStats(k, entries).entries.filter(e => e.date < k && isHard(e)).length;
    sessions = planned.map(s => {
      if (s.type === "repos") return s;
      if (tib > 3 && s.run) { why.push("Tibia à " + tib + "/10 : pas de course, on passe sur le vélo."); return bike(s, s.effort === "dur" && score >= 55); }
      if (back > 3 && s.legs) {
        why.push("Dos à " + back + "/10 : aucune charge sur la colonne.");
        if (s.type === "force") return Object.assign({}, s, { title: "Force sans charge axiale", swapped: s.title, noLegs: true, light: true, effort: "facile", items: ["Squat, soulevé, bulgares et Nordic retirés", "Tractions et bench si indolores"] });
        return bike(s, false);
      }
      if (s.effort === "dur" && hardThisWeek >= 3) { why.push("Déjà 3 séances dures cette semaine."); return s.run ? Object.assign({}, P.S.footing, { swapped: s.title }) : bike(s, false); }
      if (score < 55 && s.effort !== "facile") {
        why.push("État à " + score + "/100 : on garde l'intensité, on coupe environ 40 % du volume.");
        return Object.assign({}, s, { title: s.title + ", version courte", swapped: s.title, light: true, dur: Math.round(s.dur * 0.6 / 5) * 5 });
      }
      return s;
    });
    const uniq = [...new Set(why)];
    if (uniq.length) status = "adapte";
    return { status, label: status === "go" ? "Feu vert" : "Séance adaptée", score, sessions, why: uniq };
  }

  /* ---- GTG ---- */
  function gtgPlan(k) {
    const race = P.RACES.find(r => { const d = diffDays(k, r.iso); return d >= 0 && d <= 3; });
    if (race) return { type: "upperHvy", goal: 0, push: 0, pull: 0, note: "Stop : " + race.short + " dans moins de 3 jours." };
    if (planFor(k).some(s => (P.TEMPLATES[s.template] || { exos: [] }).exos.some(e => /^Tractions/.test(e.n))))
      return { type: "upperHvy", goal: 2, push: 15, pull: 0, note: "Tractions lestées au programme : pompes seulement." };
    return { type: "normal", goal: 4, push: 18, pull: 7, note: k >= "2027-02-01" ? "Remplace un passage de tractions par 30-60 s de suspension." : "Jamais à l'échec." };
  }

  /* ---- Allures, à partir du 5 km (Riegel, exposant 1,06) ---- */
  function paces(t5k) {
    if (!t5k) return null;
    const p5 = t5k / 5, half = t5k * Math.pow(21.0975 / 5, 1.06) / 21.0975;
    return { vo2: [p5 - 2, p5 + 3], sub: [half - 3, half + 5], easy: [p5 * 1.25, p5 * 1.4] };
  }

  /* ---- Force ---- */
  /* 1RM estimé (Epley). La marge RPE ne sert qu'au conseil de charge : la courbe reste comparable
     aux séances v1, enregistrées sans RPE. */
  function e1rm(set, bw, rir) {
    if (!set.r || set.r > 12) return null;
    return (set.w + (bw || 0)) * (1 + (set.r + (rir && set.rpe ? 10 - set.rpe : 0)) / 30) - (bw || 0);
  }
  const usesBw = n => /^Tractions/.test(n);
  function bestE1rm(sets, name, bw, rir) {
    const v = sets.map(s => e1rm(s, usesBw(name) ? bw : 0, rir)).filter(x => x !== null && x > 0);
    return v.length ? Math.max(...v) : null;
  }
  function liftSeries(name, history, bwAt) {
    return history.map(h => {
      const ex = (h.exercises || []).find(e => e.name === name && e.sets.length);
      const v = ex && bestE1rm(ex.sets, name, bwAt(h.date));
      return v ? { date: h.date, v: Math.round(v * 10) / 10 } : null;
    }).filter(Boolean).sort((a, b) => a.date < b.date ? -1 : 1);
  }
  /* Charge conseillée : 1RM estimé ramené aux reps et au RPE prescrits, hausse plafonnée à 5 %. */
  function suggest(exo, lastSets, bw) {
    if (!lastSets || !lastSets.length || exo.unit === "m") return null;
    const add = usesBw(exo.n) ? bw || 0 : 0, rated = lastSets.filter(s => s.rpe), top = Math.max(...lastSets.map(s => s.w));
    if (!rated.length) return top || null; // séance v1 sans RPE : on reconduit la charge
    const best = bestE1rm(rated, exo.n, bw, true);
    if (!best || !top) return null;
    const w = (best + add) / (1 + (exo.reps[1] + 10 - exo.rpe) / 30) - add;
    return Math.max(0, Math.floor(Math.min(w, top + Math.max(2.5, (top + add) * 0.05)) / 2.5) * 2.5);
  }

  /* ---- Projection de course ---- */
  function raceModel(m) {
    m = m || {};
    const rows = P.SEGMENTS.map(s => {
      const v = m[s.id] || {}, k = s.mult || 1, target = v.target || s.target;
      return { id: s.id, label: s.label, unit: s.unit || "", mult: k, ref: v.ref || null, cur: v.cur || null, target,
        gap: v.cur ? (v.cur - target) * k : null };
    });
    const known = rows.filter(r => r.cur);
    return {
      rows, known: known.length, target: sum(rows.map(r => r.target * r.mult)),
      projection: known.length ? sum(rows.map(r => (r.cur || r.target) * r.mult)) : null,
      levers: known.filter(r => r.gap > 0).sort((a, b) => b.gap - a.gap)
    };
  }

  root.ENGINE = { toKey, toDate, addDays, diffDays, dow, monday, weekKeys, fmtTime, parseTime, blockOf, planFor, weekTarget, nextRace, allEntries, load, countsFor, weekStats,
    loadRatio, longCap, CHECK, readiness, decide, gtgPlan, paces, e1rm, usesBw, bestE1rm, liftSeries, suggest, raceModel, sum };
  if (typeof module !== "undefined") module.exports = root.ENGINE;
})(typeof window !== "undefined" ? window : globalThis);
