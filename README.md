# Real Books

Search, read and practise jazz lead sheets on a phone or iPad. One Cloudflare Worker serves the app, the page scans from R2 and the clean charts from D1.

A song can have scans from several books and one **clean chart**: the tune as data, drawn in a Real Book hand. The app can transpose, analyse, accompany and reharmonise a clean chart.

## Modules

Each module only knows the ones above it.

| Folder | Job | Main entry |
| --- | --- | --- |
| `src/music` | The chart format, chords, keys, transposition, harmonic analysis, reharmonisation ideas, words under notes | `chart.ts` |
| `src/sheet` | Turns a chart into an SVG page and keeps every symbol apart | `engrave.ts`, `fit.ts` |
| `src/band` | Turns a chart into a bass line and drums, and plays them | `arrange.ts`, `player.ts` |
| `src/*.ts` | The app: home, viewer, chart screen, editor, offline storage | `main.ts` |
| `worker` | Password, `/pages/…` from R2, `/api/charts/…` from D1 | `index.ts` |
| `transcribe` | How to turn a scan into a chart, and the tools that check it | `BRIEF.md` |

`data/master-index.csv` lists every song, book and page. `data/songs.csv` holds the style and the rank of each song.

## A chart

```json
{"song": "example", "title": "Example", "composer": "Nobody", "source": {"book": "real-book-1", "page": 1},
 "key": "C", "time": "4/4", "feel": "Medium Swing", "tempo": 132, "bars": [
  {"section": "A", "chords": [{"beat": 1, "symbol": "Dm7"}, {"beat": 3, "symbol": "G7b9"}],
   "notes": [{"pitch": "F4", "duration": "q."}, {"pitch": "E4", "duration": "8"}, {"pitch": "D4", "duration": "h"}]},
  {"chords": [{"beat": 1, "symbol": "Cmaj7"}], "barline": "final", "notes": [{"pitch": "E4", "duration": "w"}]}
]}
```

`transcribe/BRIEF.md` describes every field. A variation stores only the bars whose chords changed, always in the original key.

Charts and lyrics are not in this repository. They live in D1, and `data/charts/` is a local copy that git ignores.

## Lyrics

The app stores the words of a song as plain text, one phrase on each line. `lyrics.ts` puts one syllable under each note. In the text, `-` splits a word and `_` holds a word for one more note.

## Commands

```sh
npm install
npm test                                     # music, analysis, band, and overlap checks in every key
npm run dev                                  # app only, no pages and no charts
npm run preview                              # app and Worker, local R2 and D1
npm run deploy                               # build and publish
npm run migrate                              # update the D1 tables
npm run charts -- pull --remote              # copy the charts from D1 to data/charts
npm run charts -- push --remote              # check the charts and send them to D1
npx wrangler secret put PASSWORD             # change the password
npm run convert-pages -- <jpeg-dir> <png-dir>  # scans to 4-level grey PNG
npm run upload-pages -- <png-dir>            # PNG pages to R2
```

## Add a clean chart

1. Write `data/charts/<song>.json` as `transcribe/BRIEF.md` says.
2. Run `node transcribe/check.mjs <song>` and compare each line with the scan.
3. Let a second reader follow `transcribe/VERIFY.md`.
4. Run `npm test`, then `npm run charts -- push --remote`. No deploy is necessary.

The sounds are public domain (CC0); see `public/sounds/CREDITS.md`. The fonts Petaluma and Petaluma Script use the SIL Open Font License.
