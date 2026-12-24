# Verify jazz chart transcriptions: brief

Another person transcribed these scans into `data/charts/<song>.json`. You are the second pair of eyes. A pianist reads the result on stage: every pitch, rhythm and chord must be right. Assume that each chart still has mistakes and find them.

Read `transcribe/BRIEF.md` first: it explains the data format, the tools and the scans. The same rules apply (never edit `src` or `test`). Only edit the charts that you were given.

For each song:

1. Run `node transcribe/check.mjs <song>` (fresh images, new renderer). Never run `systems.py` again on a folder that exists: some cuts were made by hand.
2. Read every `$WORK/pipeline/work/<song>/compare-N.png`: the scan line on top, our version below. Read the SCAN bar first, say to yourself what it holds, and only then look at ours. Check each bar for pitch, accidental, rhythm, ties, rests, chord root, chord quality, chord beat, repeats and endings.
3. Read `$WORK/pipeline/work/<song>/evidence.txt`. It has two lists:
   - NOTES: places where a script measured a notehead at another height than ours, or found no head. Most are heads that the script missed. Look at each "measured X" line in the scan. If the picture is too small, crop and enlarge it with Pillow.
   - CHORDS: bars where the chord differs from iReal Pro (another edition, so many differences are normal). Ours must match OUR SCAN. For each difference look at the scan again: did we misread the letter, the quality (- against △, ø against o, 7 against maj7) or the beat? When the scan itself is unclear or looks like a misprint, look at another scan of the song (`data/master-index.csv` lists them, page images in `$WORK/png2/<book>/<page>.png`) and at iReal, and choose the reading that most sources share.
4. Settle the open questions from the first reader that are listed in your task.
5. Fix the JSON, run `check.mjs` again and look at the changed bars. At the end look at `chart.png` as a pianist: is anything cramped, ugly or confusing?

The chart follows the scan. Correct an obvious misprint in the scan (a chord that contradicts the melody and all other sources), and report it.

Final report, short: for each song "OK" or the list of what you changed (bar, was, now, why); then only the readings that are still uncertain, each with your choice; then renderer problems. Bar numbers = 0-based index in `bars`.
