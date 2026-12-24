# Transcribe jazz lead sheets: brief

You turn a scanned lead sheet into JSON data. A pianist reads the result on stage, so every pitch, rhythm and chord must match the scan.
Accuracy matters more than speed. Never write a note from memory: read it from the scan. Use your knowledge of the tune only to notice that a reading may be wrong, then look again.

Never edit anything in `src` or `test`. If the renderer looks wrong, report it.
Python runs through `uv run`. Run every command in the root of this repository.

`$WORK` is the private work folder (`REALBOOKS_WORK`, by default `~/realbooks-work`). It holds the page images in `png2/<book>/<page>.png`. Never commit a page image or a chart.

## Work loop for each song

1. Look at the whole page once: `$WORK/png2/<book>/<page>.png` (Read tool). Find the tune (a page can hold two tunes), the form, key, metre, repeats, endings, and how many bars are in each staff line.
2. Cut the page: `uv run -q --with opencv-python-headless --with numpy python3 transcribe/systems.py $WORK/png2/<book>/<page>.png $WORK/pipeline/work/<song>/<book>-<page>`
   This writes `s1a.png`/`s1b.png` (left and right half of staff line 1; the clean scan on top, and the same scan with red dots plus measured pitch names under it) and prints the measured pitches.
   The pitch names are measured from the staff lines, WITHOUT accidentals or key signature. `o` = hollow head. `?` = uncertain. Chord letters, clefs, beams and ties cause false marks: ignore those. Heads can be missed.
   When your eye and a clean measurement disagree, zoom in (crop and enlarge with Pillow) before you decide. If the script finds a wrong number of staff lines, crop by hand.
3. Read every system image, left and right half. Write the bars.
4. Write `data/charts/<song>.json` (one bar per line) and `$WORK/pipeline/work/<song>/layout.json`, which says how many of your bars each staff line of the scan holds:
   `[{"page": "real-book-1/36", "systems": [5, 4, 4, 4]}]`. Use `0` for a staff line you skip (other tune, intro, bass line). Use an explicit list such as `[0,1,2,3]` where the scan prints bars that you express in another way. A pickup is a bar.
5. Run `node transcribe/check.mjs <song>`. Fix every problem.
6. Read every `compare-N.png`: the scan line on top, our version below. Go bar by bar and check EACH: pitch, accidental, rhythm, ties, rests, chord root, chord quality, chord position, repeat signs, endings. Fix and run again until everything matches. Then look at `chart.png` once: is it clean and easy to read?

## Format

```json
{"song": "slug", "title": "Autumn Leaves", "composer": "Joseph Kosma", "source": {"book": "real-book-1", "page": 36}, "key": "G", "time": "4/4", "feel": "Medium Swing", "tempo": 132, "bars": [
  {"pickup": true, "notes": [{"pitch": "E4", "duration": "q"}, {"pitch": "F#4", "duration": "q"}, {"pitch": "G4", "duration": "q"}]},
  {"section": "A", "repeat": "start", "chords": [{"beat": 1, "symbol": "Am7"}], "notes": [{"pitch": "C5", "duration": "w", "tie": true}]},
  {"chords": [{"beat": 1, "symbol": "D7"}, {"beat": 3, "symbol": "D7b9"}], "notes": [{"pitch": "C5", "duration": "q"}, {"rest": true, "duration": "8"}, {"pitch": "E4", "duration": "q."}, {"pitch": "F#4", "duration": "q"}]}
]}
```

**Chart**
- `key`: the MAJOR key of the printed key signature (Autumn Leaves in E minor has one sharp: `"G"`). One of C Db D Eb E F Gb G Ab A Bb B.
- `time`: `4/4`, `3/4`, `6/8`, `6/4`. Write cut time as `2/2` only if the scan prints it.
- `feel`: short, as the scan says ("Medium Swing", "Ballad", "Bossa Nova"). `tempo`: a usual quarter-note tempo for this tune (for 6/8 give the quarter-note tempo too).
- `composer`: the composer's full name(s). Correct wrong or partial credits. Leave out lyricists.
- `title`: correct title case.

**Notes** (`notes` must fill the bar exactly, except in a pickup)
- `pitch`: the SOUNDING spelled pitch with octave, middle C is `C4`. Apply the key signature and earlier accidentals in the bar yourself: a B in F major is `Bb4`; a B with a natural is `B4`. Bottom staff line = E4, top staff line = F5.
- `duration`: `w h q 8 16 32`, plus `.` or `..` for dots, plus `t` for a triplet member: `8t` (three in one beat), `qt` (three in two beats), `ht`, `16t`. A quarter+eighth triplet is `qt` + `8t`. A `q` at the end marks a quintuplet member: `16q` (five in one beat), `8q` (five in two beats).
- `tie: true` on a note that is tied to the NEXT note of the same pitch (also across bars). A curved line between different pitches is a slur: leave it out.
- Rest: `{"rest": true, "duration": "q"}`.
- `optional: true` for a note in parentheses. `grace: ["D#5"]` for grace notes before a note. `marks`: any of `staccato accent marcato tenuto fermata` (only when clearly printed).
- A bar with only slashes (solo changes, bridge of a rhythm-changes tune): leave `notes` out. The renderer prints slashes.
- One melody voice only. For double stops or two voices take the top melody. Leave out lyrics, slurs, dynamics, background lines, bass lines, rhythm cues, comping and 8va lines (write the sounding octave as printed on the staff).

**Chords**
- `beat` counts QUARTER NOTES from 1 (in 6/8 the second dotted quarter is beat 2.5). Decide the beat from where the symbol stands relative to the notes below it. Two chords in 4/4 are normally on 1 and 3.
- A bar where the chord does not change: leave `chords` out (the renderer prints a repeat sign). But always write the chord on beat 1 at the start of a section, repeat, ending, or coda.
- `optional: true` for chords in parentheses, such as a turnaround `(Am7 D7)`. If a second row of alternate chords stands above the normal chords, write that row in `alternates` on the same bar, in the same form as `chords`. The first alternate can start after beat 1. If the page says what the alternates are for ("for solos"), put that in the chart field `alternatesNote`.
- `symbol`: root + quality + changes + `/bass`. Allowed qualities: *(nothing)* = major triad, `6 69 maj7 maj9 maj13 m m6 m69 m7 m9 m11 m13 mMaj7 mMaj9 m7b5 m9b5 dim dim7 dimMaj7 aug 7 9 11 13`. Then any of: `sus4 sus2 alt b5 #5 b9 #9 #11 b13 add9 add11 add13`.
  Convert: △ △7 maj7 M7 → `maj7` · - mi m → `m` · ø ø7 -7b5 → `m7b5` · ° o °7 dim → `dim7` · + (alone) → `aug` · +7, 7+, 7(#5) → `7#5` · 7(b9) → `7b9` · 7(b9#5) → `7#5b9` · 7(#9#5) → `7#5#9` · sus, 7sus → `7sus4` · 9sus → `9sus4` · -(maj7) → `mMaj7` · 7(+9) → `7#9` · 6/9 → `69` · 7alt → `7alt`. No chord = `N.C.`

**Form** (keys on a bar)
- `section`: rehearsal letter at the bar where it starts. Use the printed letters. If none are printed, add the form letters: an AABA tune gets `A`, `B`, `A` (one `A` for a repeated A). A melodic intro is `"Intro"`.
- `repeat`: `"start"`, `"end"` or `"both"`. `ending`: 1 or 2 on EVERY bar under that bracket. The 2nd bracket covers as many bars as are printed under it; if it is open-ended, mark the bars that replace the 1st ending.
- `barline`: `"double"` or `"final"`. `fine: true`, `segno: true` (bar starts there), `coda: true` (coda starts there), `toCoda: true` (jump at the end of this bar).
- `jump`: one of `D.C.`, `D.C. al Fine`, `D.C. al Coda`, `D.C. al 2nd ending`, `D.S.`, `D.S. al Fine`, `D.S. al Coda`, `D.S. al 2nd ending`. Add `afterSolos: true` when it is only taken after the solos (last chorus), not in every chorus.
- `key` / `time` on a bar: a change from this bar on. `break: true`: force a new line here (rarely needed).
- `text`: only for a short instruction a player needs.

**What to include**: the head as a musician calls it at a jam session: one clean chorus with its repeats and endings, a well-known melodic intro or coda if the scan prints it as part of the tune. Leave out arrangement parts: bass intros, horn intros and backgrounds, shout choruses, separate solo-change pages, vamps till cue.
The printed Real Book layout is the model: if the scan uses 1st/2nd endings, use them too. If it writes the form out, write it out.
`form plays bars:` in the check output must give the right chorus (32 bars for an AABA tune, 12 for a blues).
