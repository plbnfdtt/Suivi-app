/* FORGE — contenu d'entraînement : objectifs, blocs, séances, règles.
   C'est le fichier à modifier quand le plan change. Aucune logique ici. */
(function (root) {
  "use strict";

  const RACES = [
    { id: "hyrox", name: "Hyrox Pro Doubles", short: "Hyrox", iso: "2027-04-10", place: "Grand Palais", goal: "Objectif A : 1h00 (réf. 1h05 en avril 2026)" },
    { id: "beast", name: "Spartan Beast", short: "Beast", iso: "2027-05-08", place: "Carcassonne", goal: "Objectif B : finir propre, 21 km / 30 obstacles" }
  ];

  /* km : [début, fin]. progressif = on passe de l'un à l'autre semaine après semaine ; sinon c'est une fourchette. */
  const BLOCKS = [
    { from: "2026-12-14", to: "2026-12-27", title: "Récupération", km: [18, 25], week: "recup", focus: "Que du facile, pas de squat lourd. Voir le médecin du sport." },
    { from: "2026-12-28", to: "2027-01-17", title: "Base et seuil", km: [28, 35], prog: true, week: "base", focus: "Installer la semaine type." },
    { from: "2027-01-18", to: "2027-01-24", title: "Décharge et tests", km: [24, 24], week: "decharge", focus: "Test 5 km samedi 23 janvier : toutes les allures en découlent." },
    { from: "2027-01-25", to: "2027-02-14", title: "Développement", km: [36, 42], prog: true, week: "base", focus: "Séance en duo une semaine sur deux." },
    { from: "2027-02-15", to: "2027-02-21", title: "Décharge", km: [28, 28], week: "decharge", focus: "Demi-simulation en duo samedi 20 février." },
    { from: "2027-02-22", to: "2027-03-14", title: "Spécifique Pro Doubles", km: [42, 45], prog: true, week: "base", focus: "Le Hyrox club devient la séance n°1. Simulation complète samedi 13 mars." },
    { from: "2027-03-15", to: "2027-03-28", title: "Affûtage spécifique", km: [40, 38], prog: true, week: "affutageSpe", focus: "Plus de jambes lourdes après le 26 mars." },
    { from: "2027-03-29", to: "2027-04-10", title: "Affûtage final", km: [30, 20], prog: true, week: "affutage", focus: "Volume -40 à -60 %, intensité gardée." },
    { from: "2027-04-11", to: "2027-04-17", title: "Récupération post-Hyrox", km: [15, 20], week: "postCourse", focus: "Vélo, marche, grip léger." },
    { from: "2027-04-18", to: "2027-05-01", title: "Spécifique Spartan", km: [30, 35], week: "spartan", focus: "Descentes, D+, obstacles, 30 burpees par semaine." },
    { from: "2027-05-02", to: "2027-05-08", title: "Affûtage Beast", km: [15, 18], week: "affutageBeast", focus: "Plus de descente lourde." }
  ];

  /* type : course | force | hyrox | boxe | velo | repos
     effort : repos | facile | modere | dur | course
     run : la séance comporte de la course (impact tibia) · legs : jambes ou dos chargés
     dur : minutes prévues */
  const S = {
    repos: { type: "repos", effort: "repos", title: "Repos complet", dur: 0, items: ["Sommeil, marche si envie."] },
    forceA: { type: "force", effort: "modere", title: "Force A : jambes et tirage", dur: 70, legs: true, template: "forceA", items: ["Tout à RPE 7, jamais à l'échec", "Seule séance jambes lourde de la semaine"] },
    forceAlight: { type: "force", effort: "modere", title: "Force A allégée", dur: 50, legs: true, template: "forceA", light: true, items: ["Mêmes charges, une série de moins par exercice"] },
    forceB: { type: "force", effort: "modere", title: "Force B : haut du corps", dur: 60, template: "forceB", items: ["Bench à RPE 8, le reste propre"] },
    forceBlight: { type: "force", effort: "facile", title: "Force B allégée", dur: 40, template: "forceB", light: true, items: ["Une série de moins par exercice, aucune série dure"] },
    hyrox: { type: "hyrox", effort: "dur", title: "Hyrox club", dur: 75, run: true, legs: true, items: ["Course et stations aux charges Pro : sled 202/153 kg, lunges 30 kg, wall balls 9 kg", "Relais avec ton partenaire dès que possible", "Effort 7-8/10"] },
    hyroxLight: { type: "hyrox", effort: "modere", title: "Hyrox technique", dur: 50, run: true, legs: true, items: ["Transitions et relais, charges Pro, volume réduit de moitié", "Allure course, jamais au-dessus"] },
    vo2: { type: "course", effort: "dur", title: "Fractionné court", dur: 60, run: true, pace: "vo2", items: ["Ex. 10 × 400 m ou 6 × 800 m", "Finir avec 1-2 répétitions de réserve"] },
    vo2short: { type: "course", effort: "modere", title: "Rappel de vitesse", dur: 40, run: true, pace: "vo2", items: ["5 × 400 m, récup complète"] },
    footing: { type: "course", effort: "facile", title: "Footing facile", dur: 45, run: true, pace: "easy", items: ["Allure conversation"] },
    footingShort: { type: "course", effort: "facile", title: "Footing court", dur: 30, run: true, pace: "easy", items: ["Très facile, tu dois en sortir plus frais"] },
    seuil: { type: "course", effort: "dur", title: "Long au sous-seuil", dur: 75, run: true, pace: "sub", items: ["Ex. 3 × 10 min ou 5 × 6 min, récup 1 min", "12-14 km au total"] },
    seuilShort: { type: "course", effort: "modere", title: "Sous-seuil court", dur: 50, run: true, pace: "sub", items: ["2 × 10 min, récup 2 min"] },
    long: { type: "course", effort: "facile", title: "Sortie longue vallonnée", dur: 90, run: true, pace: "easy", long: true, items: ["75-110 min au parc de Saint-Cloud", "3-6 descentes contrôlées de 1-3 min"] },
    longShort: { type: "course", effort: "facile", title: "Sortie longue réduite", dur: 60, run: true, pace: "easy", long: true, items: ["50-60 min faciles, sans descente appuyée"] },
    boxe: { type: "boxe", effort: "facile", title: "Boxe technique ou repos", dur: 60, optional: true, items: ["Shadow, pattes d'ours. Pas de sparring dur", "Sommeil court ou jambes lourdes : repos"] },
    velo: { type: "velo", effort: "facile", title: "Vélo facile", dur: 45, items: ["Zone 2, cadence souple"] },
    grip: { type: "force", effort: "facile", title: "Grip et haut du corps léger", dur: 35, template: "libre", items: ["Suspensions, farmer carry léger, gainage"] },
    obstacles: { type: "force", effort: "modere", title: "Obstacles et grip", dur: 60, template: "libre", items: ["Corde, rig, lancer de javelot", "30 burpees fractionnés"] },
    spartanForce: { type: "force", effort: "modere", title: "Force A allégée et portés", dur: 55, legs: true, template: "forceA", light: true, items: ["Une série de moins par exercice", "Finir par 4 × 40 m de farmer carry"] },
    trail: { type: "course", effort: "dur", title: "Sortie 18 km D+", dur: 130, run: true, pace: "easy", long: true, items: ["Montées en marche active, descentes contrôlées", "Matériel et ravitaillement de course"] },
    activation: { type: "course", effort: "facile", title: "Activation", dur: 20, run: true, items: ["15 min faciles, 4 lignes droites, mobilité", "Sac prêt la veille"] }
  };

  /* Lundi → dimanche */
  const WEEKS = {
    base: [["forceA"], ["hyrox"], ["vo2"], ["footing", "forceB"], ["boxe"], ["seuil"], ["long"]],
    recup: [["velo"], ["footingShort"], ["forceBlight"], ["velo"], ["repos"], ["footing"], ["longShort"]],
    decharge: [["forceAlight"], ["hyroxLight"], ["footing"], ["forceBlight"], ["repos"], ["seuilShort"], ["longShort"]],
    affutageSpe: [["forceAlight"], ["hyrox"], ["vo2"], ["footing", "forceBlight"], ["repos"], ["seuil"], ["long"]],
    affutage: [["forceBlight"], ["hyroxLight"], ["vo2short"], ["footingShort"], ["repos"], ["seuilShort"], ["longShort"]],
    postCourse: [["repos"], ["velo"], ["repos"], ["velo"], ["grip"], ["footingShort"], ["repos"]],
    spartan: [["spartanForce"], ["obstacles"], ["footing"], ["forceB"], ["repos"], ["seuilShort"], ["trail"]],
    affutageBeast: [["footingShort"], ["grip"], ["footingShort"], ["repos"], ["activation"], ["repos"], ["longShort"]]
  };

  /* Une date précise l'emporte sur la semaine du bloc. */
  const DATES = {
    "2027-01-23": [{ type: "course", effort: "dur", key: true, test: "t5k", title: "Test 5 km", dur: 50, run: true, items: ["Piste ou tapis à 1 %", "Échauffement 15 min, puis 5 km régulier à fond", "Enregistre le chrono dans Performance : les allures se recalculent"] }],
    "2027-02-20": [{ type: "hyrox", effort: "dur", key: true, title: "Demi-simulation en duo", dur: 60, run: true, legs: true, items: ["4 runs et 4 stations, charges Pro", "Tester le partage du travail"] }],
    "2027-03-13": [{ type: "hyrox", effort: "dur", key: true, title: "Simulation complète en duo", dur: 90, run: true, legs: true, items: ["Vrai partage des stations, allure de départ bridée", "Chronomètre chaque segment et saisis-le dans Performance"] }],
    "2027-04-09": ["activation"],
    "2027-04-10": [{ type: "hyrox", effort: "course", key: true, race: true, title: "Hyrox Pro Doubles", dur: 60, run: true, legs: true, items: ["Runs 1-2 : 15-20 s/km plus lents que la cible", "Accélération seulement après le run 6", "Partenaire : majorité du rameur et des burpees"] }],
    "2027-04-18": ["longShort"],
    "2027-05-08": [{ type: "course", effort: "course", key: true, race: true, title: "Spartan Beast", dur: 240, run: true, legs: true, items: ["Départ bridé, marche active en montée", "Vague Age Group conseillée"] }]
  };

  /* sets × reps à un RPE. bw : le poids du corps s'ajoute à la charge. heavyLegs : retiré si le dos ou l'échéance l'impose. */
  const E = (n, sets, lo, hi, rpe, x) => Object.assign({ n, sets, reps: [lo, hi], rpe }, x);
  const TEMPLATES = {
    forceA: { name: "Force A", sub: "Jambes et tirage", exos: [
      E("Squat", 3, 4, 5, 7, { heavyLegs: true }), E("Trap bar deadlift", 3, 5, 5, 7, { heavyLegs: true }),
      E("Split squat bulgare", 2, 6, 6, 7, { heavyLegs: true }), E("Nordic hamstring", 2, 4, 4, 7, { heavyLegs: true, zero: true }),
      E("Tractions lestées", 4, 4, 5, 7, { bw: true }), E("Bench Press", 3, 5, 5, 7)] },
    forceB: { name: "Force B", sub: "Haut du corps", exos: [
      E("Bench Press", 4, 4, 6, 8), E("Landmine Press", 3, 6, 8, 7), E("Rowing poitrine appuyée", 3, 8, 10, 7),
      E("Tractions lestées", 3, 5, 5, 7, { bw: true }), E("Farmer Carry", 4, 40, 40, 7, { unit: "m" }), E("Mollets", 3, 12, 15, 7), E("Pallof press", 3, 10, 10, 6)] },
    hautA: { name: "Haut A", sub: "Sans matériel", exos: [
      E("Tractions lestées (sac)", 4, 5, 8, 8, { bw: true }), E("Pompes lestées (sac)", 4, 8, 12, 8, { zero: true }), E("Dips entre chaises", 3, 8, 12, 8, { zero: true }),
      E("Face pull élastique", 3, 15, 20, 7, { zero: true }), E("Split squat bulgare", 3, 8, 10, 7), E("Mollets", 3, 15, 20, 7)] },
    hautB: { name: "Haut B", sub: "Volume, sans matériel", exos: [
      E("Pompes élastique", 4, 10, 15, 8, { zero: true }), E("Tractions prise serrée tempo", 4, 5, 8, 8, { bw: true, zero: true }), E("Pike push-ups", 3, 6, 10, 8, { zero: true }),
      E("Rowing élastique", 3, 12, 15, 8, { zero: true }), E("Curl élastique", 3, 12, 15, 8, { zero: true }), E("Extension triceps élastique", 3, 12, 15, 8, { zero: true })] },
    libre: { name: "Libre", sub: "Ajoute tes exercices", exos: [] }
  };
  const EXO_POOL = ["Squat", "Front Squat", "Deadlift", "Trap bar deadlift", "RDL", "Bench Press", "Strict Press", "Landmine Press", "Tractions lestées", "Dips", "Rowing barre",
    "Rowing poitrine appuyée", "Fentes chargées", "Hip Thrust", "Step-up lesté", "Split squat bulgare", "Nordic hamstring", "Ab Wheel", "Farmer Carry", "Zercher Carry", "Burpees",
    "Good Morning", "Mollets", "Tibial raises", "Pallof press", "Suspension barre", "Tractions lestées (sac)", "Pompes lestées (sac)", "Dips entre chaises", "Face pull élastique",
    "Pompes élastique", "Tractions prise serrée tempo", "Pike push-ups", "Rowing élastique", "Rowing inversé", "Curl élastique", "Extension triceps élastique"];

  /* Budget de course : hypothèse de départ qui somme à 1h00, à remplacer par tes vrais temps. */
  const SEGMENTS = [
    { id: "run", label: "Course, 8 × 1 km", target: 240, mult: 8, unit: "/km" },
    { id: "ski", label: "SkiErg 1 000 m", target: 205 },
    { id: "push", label: "Sled push 50 m", target: 120 },
    { id: "pull", label: "Sled pull 50 m", target: 180 },
    { id: "bbj", label: "Burpees broad jump 80 m", target: 165 },
    { id: "row", label: "Rameur 1 000 m", target: 205 },
    { id: "farmers", label: "Farmers carry 200 m", target: 80 },
    { id: "lunges", label: "Lunges 100 m", target: 170 },
    { id: "wb", label: "Wall balls × 100", target: 195 },
    { id: "rox", label: "Transitions (roxzone)", target: 360 }
  ];
  const RACE_REF_TOTAL = 3900, RACE_GOAL_TOTAL = 3600;

  const TESTS = [
    { id: "t5k", label: "5 km", kind: "time", better: "down", every: 42 },
    { id: "pullups", label: "Tractions max", kind: "reps", better: "up", every: 28 },
    { id: "pushups", label: "Pompes max", kind: "reps", better: "up", every: 28 },
    { id: "hang", label: "Suspension barre", kind: "time", better: "up", every: 28 },
    { id: "weight", label: "Poids de corps", kind: "kg", better: null, every: 7 }
  ];
  const LIFTS = ["Squat", "Trap bar deadlift", "Bench Press", "Tractions lestées"];

  const GUIDE = [
    { title: "Règles", items: [
      "Runs 1-2 : 15-20 s/km plus lents que la cible, accélération seulement après le run 6.",
      "Maximum 3 séances dures par semaine. Le reste est facile, ou de la force à RPE 7.",
      "Aucune course officielle avant le 10 avril.",
      "Une séance perdue ne se rattrape pas en doublant le lendemain.",
      "Pas de squat lourd, Nordic ni descentes dans les 7-10 jours avant une course.",
      "En duo, ton partenaire prend la majorité du rameur et des burpees."] },
    { title: "Priorités de la semaine", items: [
      "1. Samedi, long au sous-seuil", "2. Dimanche, sortie longue facile", "3. Mardi, Hyrox club (n°1 à partir de fin février)", "4. Lundi, Force A", "5. Mercredi, fractionné court", "6. Jeudi, boxe et vélo sautent en premier"] },
    { title: "Semaine chargée au boulot", items: [
      "Garder : samedi sous-seuil, dimanche sortie longue, mardi Hyrox club.",
      "Lundi ou jeudi, force compacte en 45 min : squat 3×4, bench 3×5, tractions lestées 3×5.",
      "Le fractionné du mercredi, le footing du jeudi et la boxe sautent."] },
    { title: "Lundi raté", items: [
      "Force A le jeudi, allégée : squat 2×4 à RPE 7, sans Nordic ni bulgares, plus le haut du corps.",
      "Jeudi raté aussi : pas de jambes cette semaine, ça ne coûte rien."] },
    { title: "Jambes cuites ou tibia au-dessus de 3/10", items: [
      "Footing et sortie longue deviennent du vélo zone 2 à durée égale, 5 à 7 jours.",
      "Samedi : seulement si tu cours sans douleur, sinon effort au seuil sur le vélo."] },
    { title: "Grease the groove", items: [
      "Jamais à l'échec : une rep qui ralentit arrête le passage.",
      "Zéro traction les jours de tractions lestées.",
      "Stop 3 jours avant une course ou un test de force.",
      "Dès février, remplacer un passage de tractions par 30-60 s de suspension."] },
    { title: "Pourquoi ce plan", items: [
      "La course pèse environ la moitié du chrono, et en duo vous courez à l'allure du plus lent.",
      "Une séance de jambes lourde par semaine maintient la force si l'intensité reste là (Spiering 2021).",
      "Crampes : les facteurs solides sont l'antécédent et une allure plus rapide que prévu (Schwellnus 2011).",
      "Dépasser de plus de 10 % ta plus longue sortie des 30 derniers jours augmente le risque de blessure (Frandsen 2025).",
      "Le vélo interfère moins avec la force que la course (Wilson 2012).",
      "Boxe anglaise uniquement, pas de travail au sol à cause des hernies L4-L5 / L5-S1."] },
    { title: "Nutrition", items: [
      "Protéines : environ 1,6 g/kg/j, soit 130 g en 4 prises.",
      "Pas d'alcool les soirs de force ni dans les 72 h avant une course ou une simulation.",
      "Créatine 3-5 g/j : on continue."] }
  ];

  root.PLAN = { RACES, BLOCKS, S, WEEKS, DATES, TEMPLATES, EXO_POOL, SEGMENTS, RACE_REF_TOTAL, RACE_GOAL_TOTAL, TESTS, LIFTS, GUIDE };
  if (typeof module !== "undefined") module.exports = root.PLAN;
})(typeof window !== "undefined" ? window : globalThis);
