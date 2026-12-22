// node --test tests/
const test = require("node:test"), assert = require("node:assert");
const P = require("../plan.js"), E = require("../engine.js");
const ok = { sleep: 4, energy: 4, legs: 4, mind: 4, tibia: 0, back: 0 };

test("chaque jour de la saison a une séance", () => {
  for (let k = P.BLOCKS[0].from; k <= "2027-05-08"; k = E.addDays(k, 1)) {
    assert.ok(E.planFor(k).length, k);
    E.planFor(k).forEach(s => { assert.ok(s.title, k); assert.ok(!s.template || P.TEMPLATES[s.template], k); });
  }
  P.BLOCKS.slice(1).forEach((b, i) => assert.equal(b.from, E.addDays(P.BLOCKS[i].to, 1)));
});
test("règles de calendrier", () => {
  assert.ok(E.planFor("2026-12-22").every(s => s.effort !== "dur"), "récupération = facile");
  assert.equal(E.planFor("2027-04-10")[0].race, true);
  assert.equal(E.planFor("2027-05-08")[0].race, true);
  P.RACES.forEach(r => { for (let i = 1; i <= 9; i++) {
    const k = E.addDays(r.iso, -i);
    E.planFor(k).forEach(s => assert.ok(s.template !== "forceA", "jambes lourdes à J-" + i + " " + k));
  }});
  for (let k = "2027-03-27"; k < "2027-04-10"; k = E.addDays(k, 1)) assert.ok(E.planFor(k).every(s => s.template !== "forceA"), k);
  for (let k = "2026-12-14"; k < "2027-05-08"; k = E.addDays(k, 7)) {
    assert.ok(E.weekKeys(k).flatMap(E.planFor).filter(s => s.effort === "dur").length <= 3, "3 dures max " + k);
  }
});
test("cibles kilométriques", () => {
  const t = k => E.weekTarget(k);
  assert.deepEqual([t("2026-12-28").lo, t("2027-01-04").lo, t("2027-01-11").lo], [28, 32, 35]);
  assert.deepEqual([t("2026-12-22").lo, t("2026-12-22").hi], [18, 25]);
  assert.deepEqual([t("2027-03-29").lo, t("2027-04-05").lo], [30, 20]);
});
test("décision", () => {
  const k = "2027-01-05"; // mardi, Hyrox club
  assert.equal(E.decide(k, null, []).status, "attente");
  assert.equal(E.decide(k, ok, []).status, "go");
  assert.equal(E.decide(k, { ...ok, tibia: 4 }, []).sessions[0].type, "velo");
  assert.equal(E.decide(k, { ...ok, tibia: 3 }, []).status, "go");
  assert.equal(E.decide(k, { ...ok, back: 7 }, []).status, "stop");
  assert.equal(E.decide(k, { sleep: 1, energy: 2, legs: 2, mind: 2 }, []).status, "stop");
  assert.equal(E.decide(k, { sleep: 3, energy: 3, legs: 3, mind: 2 }, []).sessions[0].dur, 45);
  assert.equal(E.decide("2027-01-04", { ...ok, back: 5 }, []).sessions[0].noLegs, true);
  const hard = ["2027-01-04", "2027-01-05", "2027-01-06"].map(date => ({ date, type: "course", rpe: 8, dur: 60, km: 10, dplus: 0 }));
  assert.equal(E.decide("2027-01-09", ok, hard).sessions[0].effort, "facile");
  assert.equal(E.decide("2027-01-01", { ...ok, back: 7 }, []).status, "stop");
});
test("GTG", () => {
  assert.equal(E.gtgPlan("2027-01-04").pull, 0);
  assert.equal(E.gtgPlan("2027-01-05").goal, 4);
  assert.equal(E.gtgPlan("2027-04-08").goal, 0);
});
test("temps, allures, projection", () => {
  assert.equal(E.parseTime("19:30"), 1170); assert.equal(E.parseTime("1:05:00"), 3900);
  assert.equal(E.parseTime("19:75"), null); assert.equal(E.parseTime("abc"), null);
  assert.equal(E.fmtTime(3600), "1:00:00");
  const p = E.paces(1200); assert.ok(p.vo2[0] < p.sub[0] && p.sub[1] < p.easy[0]);
  assert.equal(E.raceModel({}).target, P.RACE_GOAL_TOTAL);
  assert.equal(E.raceModel({ run: { cur: 250 } }).projection, 3680);
});
test("force", () => {
  assert.equal(Math.round(E.e1rm({ w: 100, r: 5 })), 117);
  const sq = P.TEMPLATES.forceA.exos[0];
  assert.equal(E.suggest(sq, [{ w: 100, r: 5, rpe: 7 }], 80), 100);
  assert.equal(E.suggest(sq, [{ w: 100, r: 5, rpe: 5 }], 80), 105);
  assert.ok(E.suggest(sq, [{ w: 100, r: 5, rpe: 9 }], 80) < 100);
  assert.equal(E.suggest(sq, null, 80), null);
  assert.equal(E.suggest(sq, [{ w: 100, r: 5 }], 80), 100);
  assert.equal(E.bestE1rm([{ w: 100, r: 5, rpe: 7 }], "Squat", 80), E.bestE1rm([{ w: 100, r: 5 }], "Squat", 80));
});
test("charge", () => {
  const es = []; for (let i = 0; i < 35; i++) es.push({ date: E.addDays("2027-02-28", -i), type: "course", dur: 60, rpe: 5, km: 10, dplus: 0 });
  assert.equal(E.loadRatio("2027-02-28", es), 1);
  assert.equal(E.loadRatio("2027-02-28", es.slice(0, 10)), null);
  assert.equal(E.longCap("2027-02-28", es), 11);
});
