# FORGE

Pilotage personnel de la performance : état du jour, séance adaptée, mesure, écart à l'objectif.
Site statique sans compilation ni serveur. Les données restent dans le navigateur (`localStorage`).

| Fichier | Rôle |
|---|---|
| `plan.js` | Objectifs, blocs, séances, exercices, règles. À modifier quand le plan change. |
| `engine.js` | Décisions et calculs, sans interface. |
| `app.js`, `app.css`, `index.html` | Interface et stockage. |
| `sw.js`, `manifest.webmanifest`, `icon.png` | Installation et usage hors ligne. |

Tests : `node --test tests/engine.test.js`

Les fichiers doivent être publiés ensemble, à la même adresse que la version précédente pour conserver les données.
