# Nashville Numbers — chord companion for FL Studio

A single-page Nashville Number System reference for producers. Pick a key and see the seven diatonic chords as large Nashville numbers, with chord names, Roman numerals, qualities, chord tones, inversions and a progression builder you can copy straight into your session notes.

The notation follows *Nashville Number System FINAL.pdf* in this folder: `-` for minor, `°` for diminished, superscript extensions (`5⁷`, `4Δ7`), `5sus` for sus4, and slash chords with the bass written as a number (`1/3`, `5-/♭7`).

## Run it

Requires Node 20+ (developed on Node 26).

```bash
npm install
npm run dev
```

Then open **http://localhost:5173**.

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm test` | Run the music theory test suite (Vitest) |
| `npm run typecheck` | TypeScript check |
| `npm run build` | Type check + production build into `dist/` |
| `npm run preview` | Serve the production build locally |

## Features

- **Keys:** all 12 tonics in major, natural minor, harmonic minor and melodic minor (ascending). You can switch enharmonic spellings (D♭/C♯, F♯/G♭, B/C♭, E♭m/D♯m, G♯m/A♭m, B♭m/A♯m). Spelling is correct letter by letter, so G♯ harmonic minor shows F𝄪 and C♭ major shows F♭.
- **Relative and parallel keys:** shown side by side and clickable. A scale-comparison table marks the notes that differ.
- **Seven chord cards:** each shows a big Nashville number, the chord symbol, the Roman numeral, the quality and a function dot (blue = tonic, violet = predominant, amber = dominant). Switch all cards between triads, 7ths and 9ths.
- **Chord detail panel:**
  - Notes with interval labels (R, ♭3, ♭5, 𝄫7…) and named intervals (major or minor third; perfect, diminished or augmented fifth…).
  - Notes outside the key are flagged.
  - A piano diagram of the voicing.
  - Modifiers: triad, 7th, 9th, add9, sus2 and sus4.
  - Every inversion as a slash chord, including fourth inversion for ninth chords, with Nashville slash notation and a copy button.
- **FL Studio helpers:**
  - **A♯ FL** spelling shows note labels as sharps only, the way FL's piano roll names notes. Key names, chord symbols, Nashville numbers and Roman numerals retain their theoretical spelling.
  - **Octave** turns on octave numbers in FL Studio's convention (C5 = middle C = MIDI 60).
  - The −/+ buttons set the octave of the bass note.
  - Copied note lists use the current spelling and octave settings; copied chord symbols retain theory spelling.
- **Progression builder:**
  - Add chords with **+**, a double-click or Enter. Remove, reorder or clear them.
  - Click a chord in the progression to edit its modifier or inversion.
  - The progression is shown three ways (Nashville, chord names, Roman) and each line can be copied. *Copy with notes* gives a `Key:` and `Numbering:` header, then one line per chord as `symbol | Nashville | notes` (bass note first). It comes in two versions:
    - **Theory**: notes spelled for the key, e.g. `Bbm | 4- | Bb Db F`.
    - **FL Studio**: sharps only, as in FL's piano roll, e.g. `Bbm | 4- | A# C# F`.

    The chord symbol and Nashville number (superscript extensions included) are the same in both versions. Octave numbers are included when *Octave* is on.

    ```
    Key: F harmonic minor
    Numbering: 1- = tonic (from parallel F major)

    Fm | 1- | F G# C
    Bbm | 4- | A# C# F
    ```
  - Changing the key transposes the progression and keeps the numbers.
  - You can type a progression as text, e.g. `1 6- 4 5`, `2-7 5⁷ 1Δ7` or `1- b6 b3 b7`.
  - Bare degrees infer their diatonic quality. Explicit suffixes must match the scale's chord; invalid input leaves the existing progression intact.
- **Starting points:** 10 presets across hip-hop, R&B, lo-fi, trap, drill and boom bap. A preset keeps your tonic and switches to the scale it needs.
- **Audio preview:** a simple Web Audio synth plays the chord or progression.
- **Keyboard shortcuts:** `1`–`7` select a chord · `Enter`/`A` add it · `Space` play · `I` next inversion · `Backspace` remove the last chord.
- Settings and the current progression are saved in the browser's localStorage.

## Numbering convention (minor keys)

Every Nashville number is measured against a **major scale**:

- **Major keys:** the key's own scale.
- **Minor keys, `1- = tonic` (default):** the parallel major. The tonic is `1-` and lowered degrees take flats, e.g. C natural minor = `1- 2° ♭3 4- 5- ♭6 ♭7`. Harmonic minor gives `… 5 … 7°`, because the raised 7th is just `7`.
- **Minor keys, `6- = tonic`:** the relative major, the style many Nashville charts use for minor songs. C minor = `6- 7° 1 2- 3- 4 5`.

**Roman numerals** are always measured from the tonic, e.g. `i ii° ♭III iv v ♭VI ♭VII`.

For harmonic and melodic minor, the relative major shares the natural-minor key signature; the raised notes differ from that major scale. Scale-comparison columns show positions 1–7 from each row's own tonic, rather than Nashville numbers from the current key.

**Copied progressions** use `|` bar lines between chords, e.g. `1 | 6- | 4 | 5`. Dashes are avoided because they would collide with the minor `-` mark.

## Project structure

```
src/
  theory/            Framework-free music theory engine (reusable)
    keys.ts          Modes, key spellings, scales, relative/parallel keys, key signatures
    chords.ts        Chord building, qualities, intervals, Nashville + Roman naming, inversions, voicing
    progression.ts   Key-agnostic progressions, formatting, text parser, presets
    notation.ts      Accidental display (♭ ♯ 𝄪 𝄫), FL sharps-only names
    theory.test.ts   Original theory examples
    audit.test.ts    Minor-key regressions and exhaustive transposition/parser checks
  components/        React UI (KeyBar, ChordCards, ChordDetail, Piano, ProgressionBuilder, TheoryPanel, ui)
  lib/               Clipboard/toast, localStorage state, Web Audio preview, note formatting
```

The theory engine uses [Tonal](https://github.com/tonaljs/tonal) for note spelling and interval math. Chord qualities, the Nashville and Roman naming, and the minor-key conventions are this project's own code.

## Tests

`npm test` runs 161 tests, including hand-written expected values and exhaustive checks across all offered keys, modes, extensions and inversions:

- scale notes for all 12 major and all 12 natural minor keys, plus the enharmonic alternates
- harmonic and melodic minor
- relative and parallel keys, and key signatures
- triad and seventh qualities in every key
- thirds and fifths
- 9th, add9 and sus chords
- enharmonic spelling (E♯, C♭, F♭, F𝄪)
- Nashville degree conversion, and slash chords taken from the PDF's examples
- inversions
- progression transposition and the text parser
- octave voicing in FL Studio numbering
- explicit F/C natural minor and A♭/E♭ relative-major regressions, including FL labels and copied notes
- every chord's Nashville text round-trips through the parser with its extension and inversion intact
- server-rendered theory tables and fourth-inversion labels

## Known limitations

- **Diatonic chords only.** Borrowed and secondary chords (e.g. `♭7` in a major key, `3⁷` in major) can't be added to a progression yet. The parser rejects degrees that aren't in the current scale.
- **Changing the scale keeps scale steps.** If you switch from natural to harmonic minor, the `♭7` step becomes `7°`. Changing the tonic within the same scale transposes exactly.
- **Sus chords** always use a perfect 4th or major 2nd with a perfect 5th, so some (e.g. Fsus4 in C) include notes outside the key. These notes are flagged in the detail panel.
- **Typed numbers:** bare degrees infer their diatonic quality (`2` in C major gives `2-`). Explicit qualities must match: `2-7` is accepted, while `2+` and `5Δ7` are rejected in C major. Chromatic or borrowed qualities cannot be entered yet.
- **Melodic minor** is the ascending form only.
- **Audio preview** is a basic built-in synth. It is there to check voicings, not for sound quality.
- **No FL Studio integration:** no MIDI export or drag-and-drop yet.

## Possible next steps

- MIDI file export or drag-to-piano-roll for chords and progressions
- Borrowed chords, secondary dominants and free-form chord entry in progressions
- Bar and beat layout (split bars, pushes) as on the PDF's chart pages
- More modes (Dorian, Phrygian, Mixolydian)
- Voicing options (drop-2, spread, octave doubling) for the piano diagram and copied notes
- Interactive component tests for the UI (React Testing Library); current presentation checks use server rendering
