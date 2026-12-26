# Real Books

Search, read, write and practise jazz lead sheets on a phone or iPad. One Cloudflare Worker serves the app, the page scans from R2 and the charts from D1.

A song can have scans from several books and one **chart**: the tune as data, drawn in a Real Book hand. The app can transpose, analyse, accompany and reharmonise a chart. Anyone can also write a new song in the app.

There are two kinds of chart. A **clean chart** has the melody and opens first. A **chord chart** has only the chords; if the song also has a scan, the scan opens first.

## Modules

Each module only knows the ones above it.

| Folder | Job | Main entry |
| --- | --- | --- |
| `src/music` | The chart format, chords, keys, transposition, harmonic analysis, reharmonisation ideas, words under notes | `chart.ts` |
| `src/music/edit` | Every change to a chart as a function from one chart to the next: chords, notes, bars, signs, details | `chords.ts`, `notes.ts`, `form.ts` |
| `src/music/arrangement.ts` | How a song is played: blocks such as head, solos and ending, and the bars that each one plays | `blocks.ts`, `recommend.ts` |
| `src/sheet` | Turns a chart into an SVG page and keeps every symbol apart. `paper.ts` holds the two sorts of paper: staves with the melody, and boxes with only the chords | `engrave.ts`, `fit.ts` |
| `src/band` | Turns a chart into a bass line and drums, and plays them | `arrange.ts`, `player.ts` |
| `src/editor` | The editor: one desk with the chart and its history, and one pad for each of chords, melody and form | `editor.ts`, `desk.ts` |
| `src/stack.ts`, `src/controls.ts` | A sheet of stacked screens, and the rows, switches and sliders that every screen uses | `createStack` |
| `src/structure` | The timeline in the bottom bar and the screens that change the structure | `timeline.ts`, `screens.ts` |
| `src/playback` | The Playback screen, with one screen each for the bass and the drums | `playback-screen.ts` |
| `src/*.ts` | The app: home, viewer, chart screen, account, offline storage | `main.ts` |
| `worker` | Sign-in with Whop, sync, `/pages/…` from R2, `/api/charts/…` from D1 | `index.ts` |
| `scripts/import` | Reads public chord and melody collections and joins them to one library | `merge.ts`, `publish.ts` |
| `transcribe` | How to turn a scan into a chart, and the tools that check it | `BRIEF.md` |

`data/songs.csv` holds one row for each song: its title, its other names (`also`, split by `|`), the writer or artist (`by`), style, blues, rank and the kind of chart (`melody`, `chords` or empty). `data/master-index.csv` says on which page of which book the song starts.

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

A chord is a root, a set of parts and maybe a bass note. `src/music/parts.ts` holds the parts and writes the one symbol for each set, so `C7b9#5` always shows as `C7#5b9`.

Charts and lyrics are not in this repository. They live in D1, and `data/charts/` is a local copy that git ignores.

## The editor

The same editor writes new songs, corrects a chart and makes a variation. A variation only gets the chord pad.

- **Desk:** `desk.ts` holds the chart, the cursor and the undo history. A pad reads the desk and writes the next chart to it.
- **Pads:** `chord-pad.ts` builds a chord from a root and its parts. `note-pad.ts` writes the melody with a piano and note lengths. `form-pad.ts` adds, copies and marks bars.
- **Rules:** `src/music/edit` keeps every bar full and every tie correct after each change, so a pad cannot make a broken chart. `test/edit.test.ts` checks this with random edits.
- **Spelling:** `spelling.ts` names a piano key from the chord and the key of the bar.

## The structure

A chart is written once. A short list of blocks says how to play it:

```json
[{"play": "intro"}, {"play": "head"}, {"play": "solo", "times": 3},
 {"play": "head", "over": ["B", "C"]}, {"play": "ending"}]
```

- **`times`:** how often the block plays. `0` means until you move on.
- **`over`:** the sections to play, `{"last": 8}` for the last bars, or your own bars for an intro or ending. A section that comes back gets a number: A1, A2, B, A3.

`recommend.ts` makes the structure from the chart. Your own structure is saved in your account, next to your key and tempo. An admin or the author can save one in the chart as `arrangement`, and then everyone starts with it.

`arrangement.ts` is the only file that turns blocks into bars. `stage` puts your own intro and ending around the chart. `passAt` gives the bars and sections of one time through a block, and `after` says what comes next. The player, the band and the timeline all read the same pass.

## The controls

- **Menu:** a short list of choices or switches. It has one level.
- **Sheet:** everything longer. The first screen shows the common settings, and a row opens the next screen.
- **Glass:** only controls that float over the music use it. The strip behind the clock stays solid, because iOS blurs what is under it.

## The band

One small neural network writes the bass and the drums together. It learned everything from recordings and MIDI files: there are no chance tables, no planner and no style rules in the code. At each step it first chooses the drum hit, then the bass note. Each player hears everything that both have played before. The network runs in the browser, in a worker, and works offline.

- **Scene:** `src/band/arrange.ts` turns one pass into cells: a bar with its chords, its section and how far the solos have built.
- **Grooves:** `grooves.ts` lists every groove, from Swing to Rock, Soul, Shuffle, Country, Reggae and Disco. A chart whose `feel` is the name of a groove starts with it; other charts use the groove of their style.
- **Taste:** eight controls that the network learned from the data, such as how busy the bass is or how much the drummer talks. The two strongest of each player make a pad. `taste.ts` holds the characters. A slider that you do not move stays with the network.
- **Roots:** for every bar and every new chord, `compose.ts` rolls dice whether the bass lands on the root. The odds are the habit of real players in that style, and they come with the network. The centre of the bass pad copies the most rooted quarter of them, the left edge the most rooted few. The network learned how players prepare a root and how they play around it.

`src/duo` holds the network and everything around it:

- **Frames:** `frames.ts` says what the players can see at each beat: this chord and the next with the bass note as written, the melody, the place in the bar, the section and the bars that are left.
- **Duet:** `duet.ts` draws one step after the other from `net.ts`, with the odds that the network gives. The network only accompanies: you play the solos.
- **Limits:** `playable.ts` keeps the drums inside two hands and two feet, and the network has only the notes of a bass. One rule of taste is left: a half step never jumps an octave, because the network did that more often than real players do.
- **Touch:** `touch.ts` is a second, tiny network. It says how hard and how early or late each drum hit is. `render.ts` turns steps into notes.
- **Stream:** `compose.ts` gives one phrase at a time. The players remember the last 128 beats, a whole chorus of 32 bars. A change of settings keeps what is playing and writes the rest again.

`test/band.test.ts` proves what must hold for any network: every chart plays in every meter, the bass stays in range, and two hands and two feet can play the drums. How good the band is gets measured outside the repository, against real players, and never blocks a change.

The file in `public/band` is the network. It is made outside this repository, from the data in `public/band/CREDITS.md`. The repository holds only what was learned, not the recordings or the transcriptions. Some of that data is for non-commercial use only, so the network is too.

### The sound

`src/sound` plays what the band decides. `createEngine` has one method for each thing that can sound: `bass`, `drum` and `tone`.

- **Packs:** each kit and each bass is one MP3 with many takes and loudness layers, and a list of where each take starts. A short pulse at the start of the file shows how far a decoder moved the audio, so each attack is on time in every browser. Only one kit and one bass are in memory.
- **Takes:** `takes.ts` picks the take that is nearest in pitch and force. It never plays the same take twice in a row.
- **Fingers:** `fingers.ts` turns bass notes into plucks: which string, which fret, and which notes are hammered, slid, muted or left to ring. A note can also ask for a `touch` of its own. `bassist.ts` then plays four strings, one note on each.
- **Drummer:** `drummer.ts` lets cymbals build up, closes the open hi-hat, and stirs the brushes in time.
- **Room:** `room.ts` computes the echo of one small club, with a place for each player.

## Accounts

People sign in with Whop. `worker/whop.ts` is the only file that talks to Whop.

- **Access:** a member of the Whop product can open the app. Other people join the waitlist of its plan and wait. The Worker asks Whop again every 10 minutes, with the refresh token that it stores for each session.
- **Rights:** everyone sees every variation, and only its author can change it. Anyone can create a song, and everyone sees it with the name of its author. Only its author and the admins of the Whop business can change or delete it. Only admins can correct the songs from the books.
- **Authors:** `charts.created_by` is the author of a created song, and empty for a song from the books. `charts.edited_by` is the last person who changed the chart or the lyrics in the app.
- **Saved things:** `src/saved.ts` keeps favourites, places, practice settings, layers and band settings. The device copy is a cache. `src/sync.ts` sends changes to the account, and the last change wins. Only the page layout stays on the device, because it depends on the screen.
- **Songs:** `src/drafts.ts` keeps a changed song on the device until the server has it, and `src/outbox.ts` does the same for variations and lyrics. A save names the version it started from, so two devices cannot overwrite each other without a question.

To add something new to the account, use `savedGroup` for a set of settings or `savedFolder` for one value for each song.

## Lyrics

The app stores the words of a song as plain text, one phrase on each line. `lyrics.ts` puts one syllable under each note. In the text, `-` splits a word and `_` holds a word for one more note.

## Commands

```sh
npm install
npm test                                     # accounts, music, band, editor, and overlap checks in every key
npm run dev                                  # app only, no pages and no charts
npm run preview                              # app and Worker, local R2 and D1
node test/fake-whop.ts 8799                  # a Whop with test people; set WHOP_API="http://127.0.0.1:8799" in .dev.vars
npm run deploy                               # build and publish
npm run migrate                              # update the D1 tables
npm run charts -- pull --remote              # copy the book charts from D1 to data/charts
npm run charts -- push --remote              # check the charts and send them to D1; pull first if someone changed one in the app
npm run convert-pages -- <jpeg-dir> <png-dir>  # scans to 4-level grey PNG
npm run upload-pages -- <png-dir>            # PNG pages to R2
```

## Add a clean chart

1. Write `data/charts/<song>.json` as `transcribe/BRIEF.md` says.
2. Run `node transcribe/check.mjs <song>` and compare each line with the scan.
3. Let a second reader follow `transcribe/VERIFY.md`.
4. Run `npm test`, then `npm run charts -- push --remote`.
5. Set `chart` to `melody` for the song in `data/songs.csv` and deploy.

## The imported library

About 21,600 charts come from public collections. They are in `data/imported.jsonl`, which git ignores, and in D1.

```sh
node scripts/import/collect.ts <sources> <out/tunes> <source>…     # every collection to one format
node scripts/import/merge.ts <out> <scan texts> <hits.json>        # copies of a song to one song, and songs to their book page
node scripts/import/publish.ts <out/merged.jsonl> <rank sources>   # ranks, data/songs.csv and data/imported.jsonl
npm test
node scripts/import/push.ts --remote                               # only sends charts that changed
```

A push never replaces a transcribed chart, a chart that somebody edited in the app, or a chart with a variation.

`merge.ts` compares titles, writers and the movement of the chords in any key. It takes the chart that most copies agree on. `known.ts` lists the few songs that a person had to decide.

| Collection | Gives | Licence |
| --- | --- | --- |
| [ChoCo 1.0](https://zenodo.org/records/7706751): iReal Pro, Wikifonia, Jazz Corpus and others (de Berardinis et al., 2023) | chords, and the melodies of Wikifonia | CC BY 4.0; some parts have their own terms |
| [iReal Pro playlists](https://www.irealpro.com/main-playlists) | chords of jazz standards and pop songs | shared by iReal Pro for its app |
| [McGill Billboard](https://ddmal.music.mcgill.ca/research/The_McGill_Billboard_Project_(Chord_Analysis_Dataset)/) | chords of chart hits | CC0 |
| [Impro-Visor Imaginary Book](https://www.cs.hmc.edu/~keller/jazz/improvisor/) | chords of jazz standards | see its site |
| [Sheet Sage](https://github.com/chrisdonahue/sheetsage) with annotations from Hooktheory | melodies and chords of parts of pop songs | CC BY-NC-SA 3.0, not for commercial use |

The sounds are public domain (CC0); see `public/sounds/CREDITS.md`. The fonts Petaluma and Petaluma Script use the SIL Open Font License.
