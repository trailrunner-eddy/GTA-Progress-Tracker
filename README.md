# GTA VI Completion Hub

A small static site for tracking open-world progress in Grand Theft Auto VI with friends: stunt jumps, collectible cards, side quests (like the creepy-photos Missing Tourists questline), collectibles and a **Missables by Chapter** checklist. It leaves out the main story and named story missions.

- **Spoiler-light by default.** Each entry shows a short overview. The step-by-step guide stays hidden until you click "Show step-by-step guide".
- **Per-player progress.** Saved in your browser (localStorage). Add several players on one device.
- **Share and compare.** Copy a share code or link, paste a friend's code, and see a side-by-side comparison plus "things your friend has done that you haven't".
- **Backup.** Export and import your progress as a JSON file.
- **Interactive map.** Leaflet with your own map image. Click "Add a map pin" on any entry to drop a pin, then copy the coordinates into the data so everyone gets it.

Fan-made and not affiliated with Rockstar Games.

## Run it locally

The site loads JSON with `fetch`, so open it through a local web server rather than double-clicking `index.html`:

```bash
cd GTA-VI-Completion-Hub
python3 -m http.server 8000
# then open http://localhost:8000
```

## Put it on GitHub Pages

1. Push this folder to the repository (e.g. `trailrunner-eddy/GTA-Progress-Tracker`).
2. On GitHub: **Settings → Pages → Build and deployment → Deploy from a branch**, pick `main` and `/ (root)`, then Save.
3. After a minute the site is at `https://trailrunner-eddy.github.io/GTA-Progress-Tracker/`.

## The map

`assets/map.jpg` is the GTA VI in-game map of Leonida, from [GTADB.ORG](https://gtadb.org) (CC BY 4.0), artwork by Rockstar Games. It was cropped to the map area and the place-name labels and markers were removed (you may see faint smudges where they were). The site shows this credit on the map and in the footer.

To swap in a different image, replace `assets/map.jpg` and set `map.width` / `map.height` in `data/config.json` to its pixel size. Pin coordinates are **pixels on that image** (`0,0` = top-left), so pins need rescaling if the size changes. If the image is missing, the site falls back to a simple placeholder.

## Editing the data

Everything lives in `data/` as plain JSON, so friends can add things through a pull request or GitHub's web editor.

| File | What's in it |
| --- | --- |
| `completion.json` | The 100% checklist (every requirement except the story). Lines with `auto` fill in from other sections |
| `side-quests.json` | Strangers & Freaks style quests |
| `stunt-jumps.json` | Vehicle stunt jumps, grouped by county |
| `base-jumps.json` | All 25 BASE jumps |
| `collectible-cards.json` | The 18 card sets plus known individual cards |
| `waink.json` | 108 WAiNK scan spots (landmarks, curiosities, sculptures, No Flusher tags, billboards) |
| `animals.json` | Animals and fish for the study logbook |
| `activities.json` | Counters (flamingos, meditations, Knife Flights, Under the Bridge…) |
| `missables.json` | Missables by chapter, with each chapter's point of no return |
| `config.json` | Site title, map image settings, which data files to load |

### An entry looks like this

```json
{
  "id": "sq-alvan-gellhorn-s-missing-tourists",
  "name": "Gellhorn's Missing Tourists",
  "character": "Alvan",
  "chapter": 2,
  "area": "Port Gellhorn",
  "start": "Where/how it starts",
  "overview": "One or two spoiler-free sentences.",
  "guide": ["Step 1", "Step 2"],
  "missable": { "chapter": 2, "before": "Checking Out", "note": "optional" },
  "playable": "Jason",
  "map": { "x": 2065, "y": 2011 },
  "sources": ["https://…"]
}
```

Rules of thumb:

- **Never change an `id`.** Progress is saved against it, so renaming an id wipes that tick for everyone.
- Keep `overview` spoiler-free. Put the details in `guide`.
- Write guide steps in your own words and add the page you checked to `sources`. Don't paste text from other guides.
- Only add `map` coordinates you've checked in-game. Leave it as `null` if unsure.
- Counters use `"type": "counter"` with `total` (all that exist) and optional `target` (needed for 100%). Add `"auto"` to fill a counter from other ticks: `{"category": "animals"}`, `{"counter": "cnt-meditation-spots"}`, or lists with `categories` / `counters`.
- Use `group` to set the filter dropdown (and `groupLabel` on the file to name it).
- To add a new section, create another JSON file with the same shape (`category`, `title`, `icon`, `description`, `items`) and list it in `config.json` → `dataFiles`.

## About the data

The game is new and the numbers come from community guides that are still being filled in. Each entry links its sources. Known gaps:

- 129 of the 130 stunt jumps are named; one is still missing from the sources used.
- Only a few example cards per set are listed, not all 480.
- The animal list has 258 entries from community lists; the in-game logbook says 255, so a few names may differ.
- Many side quests have their start point but no step-by-step guide yet.
- Missables cover Chapters 1 to 5 only.
- No map coordinates are included yet.

Main sources: [GTA Bites 100% checklist](https://www.gtabites.com/guides/gta-6-100-percent-completion), [PowerPyx BASE jumps](https://www.powerpyx.com/gta-6-all-base-jump-locations/), [game-checklists.com WAiNK](https://game-checklists.com/gta6/waink-scans-checklist/) and [animals](https://game-checklists.com/gta6/animals-checklist/), [The Games Wiki wildlife](https://thegameswiki.com/gta6/wiki/wildlife), [gtadb.net stunt jumps](https://gtadb.net/articles/gta-6-stunt-jumps-stunts-locations-guide/), [gtadb.net collectibles](https://gtadb.net/articles/gta-6-collectibles-guide/), [gta.wiki card sets](https://gta.wiki/w/Collectible_Card_Sets), [Game Rant Strangers & Freaks](https://gamerant.com/gta-6-all-strangers-freaks-missions-locations/), [PowerPyx Strangers & Freaks](https://www.powerpyx.com/gta-6-all-strangers-freaks-side-missions/), [Windows Central creepy photos](https://www.windowscentral.com/gaming/how-to-start-and-complete-the-creepy-photos-missing-persons-side-mission-in-gta-6-chapter-2), [Power Up Gaming missables](https://powerupgaming.co.uk/2026/11/27/gta-6-all-missable-content-in-story-mode/), [GameRiv points of no return](https://gameriv.com/gta-6-all-points-of-no-return/).

## Project layout

```
index.html            page shell
css/style.css         styling
js/progress.js        localStorage, players, share codes, import/export
js/app.js             rendering, filters, map, missables, friends
data/*.json           all content
assets/               map image + placeholder
vendor/leaflet/       Leaflet 1.9.4 (BSD-2-Clause)
```
