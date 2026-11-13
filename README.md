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
| `npm test` | Run the unit and component test suite (Vitest) |
| `npm run test:e2e` | Run the browser tests in Chrome (starts its own dev server; needs Google Chrome, or set `CHROME_PATH`) |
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
- **MIDI export:** download the current progression as a `.mid` file for FL Studio's piano roll. See [MIDI export](#midi-export).
- **Voice leading (optional, off by default):** voices the progression so consecutive chords move as little as possible. See [Voice leading](#voice-leading).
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

## MIDI export

The **MIDI export** section sits in the Progression panel. It exports exactly the progression shown, in the current key: chord order, qualities, 7ths and 9ths, add9 and sus chords, and each chord's selected inversion. Change the key and export again to get the transposed progression.

1. Build a progression (cards, presets or typed numbers).
2. Adjust the settings below if needed.
3. Click **Export MIDI**. The browser downloads a file such as `F_harmonic_minor_120bpm.mid`. No account or server is involved.

| Setting | Default | Options |
| --- | --- | --- |
| BPM | 120 | 20–300 (stored as the file's tempo) |
| Time | 4/4 | 4/4, 3/4, 6/8 |
| Bars / chord | 1 | ½, 1, 2 or 4 bars; every chord gets the same length |
| Velocity | 90 | 1–127 |
| Octave | 5 | 2–7. The octave of each chord's bass note, shared with the header's Octave setting |

Under the settings, the panel shows the file name, chord count, total bars and play length. With an empty progression the button is disabled and the panel explains why.

**What's in the file:**
- A Standard MIDI File, format 0, with one track on MIDI channel 1 at 480 ticks per quarter note.
- Tempo, time signature and key signature are written at the start.
- Each chord's notes start together, and every note ends exactly when the next chord starts, so there are no overlaps or hanging notes.
- Pitches are close-position voicings from the theory engine, bass note first. They are the same notes the piano diagram and audio preview use.

**Pitch numbers and octave labels:** the file stores MIDI note numbers, which don't depend on how a note is spelled or how a DAW labels octaves.
- MIDI 60 is middle C in every DAW. FL Studio labels it **C5**; some other DAWs call it C4 or C3.
- The app uses FL's labels, so octave 5 puts the bass note in FL's C5 octave.
- A theoretically spelled note such as B♯ is exported at its sounding pitch (C).

### Importing into FL Studio (macOS)

1. Drag the downloaded `.mid` file from Finder onto a channel in the Channel Rack, or onto the Piano roll.
2. Alternatively, in the Piano roll menu, choose *File → Import MIDI file…* and select the file.
3. If FL asks, choose whether to apply the file's tempo. The notes are placed in bars either way.

**Confirmed in FL Studio:** exported files, including voice-led ones, have been manually imported into FL Studio on macOS and the import works correctly. The steps above are FL's standard MIDI import.

## Voice leading

**Voice leading** is a switch in the Progression panel, **off by default**. With it off, every voicing, playback and MIDI file is exactly what version 1.1 produced. This is checked against recorded v1.1 output (see Tests).

With it on, the app picks an inversion and octave for each chord so that the notes move as little as possible from the previous chord, keeping common tones and using small steps. For example, in C major `1 – 6- – 4 – 5`:

| | Original voicings | Voice leading |
| --- | --- | --- |
| C | C E G | C E G (first chord is always the same) |
| Am | A C E (above) | C E A (C and E held) |
| F | F A C | C F A (C and A held) |
| G | G B D | D G B |
| Total movement | 43 semitones | 9 semitones |

**Using it**
1. Build a progression, then switch **Voice leading** on. The panel states `ON`, says that optimized voicings are active, and shows the total movement against the original voicings.
2. Click a chord in the progression to see its voice-led notes in the piano diagram (marked with a **Voice-led** badge). The Play buttons, *Copy with notes* and *Export MIDI* all use the same notes.
3. Switch it off again at any time to return to the original voicings. The setting is remembered between sessions.

**Confirmed in FL Studio:** voice-led MIDI export has been manually tested in FL Studio on macOS. The MIDI import, playback and the voice leading ON/OFF comparison all work correctly.

All other settings still apply: the Octave, BPM, time signature, bars per chord and velocity. Changing the key re-voices the progression for the new key.

**What it changes and what it doesn't**
- Every voicing contains each chord tone exactly once. No notes are dropped, doubled or added, so a chord's quality, extensions and spelling are untouched. Chord symbols and Nashville numbers always name the harmony, not the voicing.
- **Chords with an inversion you chose** (a slash chord such as `G/B`) keep that bass note. Only their octave is chosen.
- **Root-position chords** mean "no preference": they may be voiced with the root, 3rd or 5th in the bass. A 7th or 9th is never put in the bass automatically.
- **The first chord is the anchor.** It keeps its original voicing, so the Octave setting still decides where the progression starts. A progression of one chord is identical either way.
- Clicking an inversion for a chord in the progression locks its bass. The *Root position* row can't be locked while voice leading is on, because root position means "no preference".
- *Copy with notes* gains a `Voicing: voice leading` header line and lists the voice-led notes, bass first.

### How the algorithm works

The optimizer is deterministic, so the same progression always gives the same result. It is dynamic programming over every chord's candidate voicings, and finds the best path through the whole progression rather than choosing chord by chord.

1. **Candidates.** For each chord: every allowed bass note × every octave that keeps the notes inside the register bounds. Upper notes are stacked in tertian order, with notes below the bass moved up an octave. For triads, 7ths and sus chords this is the same shape as the original voicing. The chord's original voicing is also a candidate when it fits the bounds. Voicings that pack four or more notes into a run of seconds (e.g. `D F G A B`) are rejected as muddy clusters.
2. **Register bounds** (relative to the C of the Octave setting, `A`; at octave 5 this is MIDI 60): the lowest note must be between `A−5` and `A+11`, and the highest at most `A+28`. All notes always stay inside MIDI 0–127. The bounds stop the progression drifting up or down and keep any chord from reaching an extreme range.
3. **Cost of a move.** Voices are matched in pitch order, which is the cheapest way to match them. Each matched voice costs its distance in semitones, and moves wider than a major third cost double beyond that. Voices never cross, because they are matched in order. When a triad changes to a 7th chord, each voice of the triad is matched to a different voice of the larger chord, and the extra voice enters or leaves for free.
4. **Choosing the best path.** Costs are compared in this order, and a later rule only matters when all earlier ones tie:
   1. Fewest weighted semitones of movement.
   2. Most common tones (voices that stay on the same pitch).
   3. Fewest plain semitones of movement.
   4. Lowest note closest to the register centre (`A+3`).
   5. Lowest bass inversion (root position is preferred).
   6. Lowest bass pitch.

   Remaining ties go to the first candidate in a fixed order (bass note, then pitch), so results never vary.

**Tradeoffs.** The approach is exact for the measure it uses, and fast: each chord has at most 5 candidate voicings (3.6 on average), and a 500-chord progression resolves in about 15 ms. Its limits are musical rather than computational:
- **Distance is not harmony.** It measures semitones. It doesn't know that a leading tone should rise or a 7th should resolve down, so it can pick a smooth voicing that ignores those habits.
- **The bass line can look odd.** The lowest note moves in small steps because the whole chord does, and chords may appear in inversions you didn't ask for. Lock a bass with an explicit inversion when you need a specific one.
- **Close position only.** It never uses open, drop-2 or spread voicings, doubled roots or an omitted fifth. Because clusters are skipped, some chords (certain 9th-chord inversions) have fewer choices than others.
- **No rhythm or style awareness.** It optimizes the progression as a list of equal chords.

### Developer notes: how voicings flow through the app

- The **single integration point** is `resolveVoicings(chords, baseOctave, mode)` in `src/theory/voiceLeading.ts`. It returns one list of voiced notes per chord. `App.tsx` calls it once and hands the result to the piano diagram, the audio preview, *Copy with notes* and the MIDI exporter. Nothing else decides pitches for a progression, so the four views can't disagree.
- In `'original'` mode it returns exactly `voice(chord.notes, baseOctave)` for every chord, the same function v1.1 used. A chord that isn't part of the progression (a card you haven't added) has no neighbours, so it keeps its original voicing.
- **Octaves:** MIDI note 60 is middle C everywhere. FL Studio labels it C5, so the Octave setting means the octave of each chord's bass note in FL's numbering. The register bounds above are relative to that setting.
- **v1.1 behaviour worth knowing:** the original voicing stacks the notes of an inversion in order, so inversions of 9th and add9 chords can wrap a note up an extra octave (e.g. `Cmaj9/G` spans 21 semitones). That is left unchanged in the original mode. Voice-led candidates for those chords use a tighter shape.

## Project structure

```
src/
  theory/            Framework-free music theory engine (reusable)
    keys.ts          Modes, key spellings, scales, relative/parallel keys, key signatures
    chords.ts        Chord building, qualities, intervals, Nashville + Roman naming, inversions, voicing
    progression.ts   Key-agnostic progressions, formatting, text parser, presets
    voiceLeading.ts  Voice-leading optimizer and `resolveVoicings` (the single source of voicings)
    notation.ts      Accidental display (♭ ♯ 𝄪 𝄫), FL sharps-only names
    theory.test.ts   Original theory examples
    audit.test.ts    Minor-key regressions and exhaustive transposition/parser checks
    voiceLeading.test.ts  Optimizer invariants, hand-checked results, exhaustive-search cross-check
  midi/
    export.ts        Standard MIDI File writer, scheduling, settings and file naming
    export.test.ts   Parses generated files with an independent parser (midi-file)
    voiceLeading.test.ts  Voice-leading MIDI round trips and played/shown/exported consistency
  components/        React UI (KeyBar, ChordCards, ChordDetail, Piano, ProgressionBuilder, VoiceLeadingToggle, MidiExport, TheoryPanel, ui)
  lib/               Clipboard/toast, localStorage state, Web Audio preview, note formatting, file download
  testUtils.ts       Shared test helpers (MIDI parsing, hashing)
e2e/
  voice-leading.e2e.mjs  Browser tests (Chrome via playwright-core)
```

The theory engine uses [Tonal](https://github.com/tonaljs/tonal) for note spelling and interval math. Chord qualities, the Nashville and Roman naming, and the minor-key conventions are this project's own code.

## Tests

`npm test` runs all 240 tests (Vitest). They include hand-written expected values and exhaustive checks across all offered keys, modes, extensions and inversions.

Run `npx vitest run src/midi` for just the MIDI tests, or `npm run test:watch` while developing. The tests cover:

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
- **MIDI export:** each generated file is parsed back with the independent [`midi-file`](https://github.com/carter-thaxton/midi-file) parser, and the tests check:
  - the file structure and the tempo, time signature and key signature data
  - that note-ons and note-offs pair up, with no hanging notes
  - bar lengths for ½, 1, 2 and 4 bars in 4/4, 3/4 and 6/8
  - hand-computed pitches for F harmonic minor (Fm → B♭m → D♭ → C), inversions, and 7th, 9th and add9 chords
  - octave settings, key transposition, and enharmonic independence
  - empty progressions, file naming, clamping of out-of-range settings, and the 0–127 pitch limits
  - the export panel's empty state
- **Voice leading:**
  - **Voice leading OFF is exactly v1.1:** every original voicing (27,720 key, mode, chord, inversion and octave combinations), the F harmonic minor MIDI file, and all 450 preset exports in every key and at octaves 3, 5 and 7 are compared against SHA-256 digests and bytes recorded from the v1.1.0 code before voice leading existed.
  - **Invariants** over every preset in every key, at octaves 2, 5 and 7, and over 600 pseudo-random progressions with mixed extensions and inversions: notes ascending; chord tones all present exactly once with their spelling; bass requirements kept; inside the register bounds and inside MIDI 0–127; no clusters; the first chord unchanged; never costlier than the original voicings; deterministic.
  - **Hand-checked results** for major, natural, harmonic and melodic minor progressions, repeated chords, 7ths, 9ths, add9, sus chords, explicit inversions, and transposition to all 12 keys.
  - **Exhaustive search:** the optimizer's result is compared with brute force over every candidate path for 16 progressions.
  - **Mutation checks** during development confirmed the tests fail when the optimizer is deliberately broken.
  - **Round trips:** voice-led MIDI files are parsed back with `midi-file` and compared with the resolved voicings, including timing, tempo, time signature, velocity, octave and note-off ordering.
  - **Shared data:** for the piano diagram, the audio preview's note numbers and the exported MIDI, the three are checked to match note for note, with voice leading on and off.
  - **Interface:** the toggle's states and wording, the Voice-led badge and the MIDI panel note.

`npm run test:e2e` runs 20 checks in a real Chrome. It builds a progression through the interface, flips voice leading on and off, downloads the MIDI files and parses them, hooks the Web Audio API to record the pitches the Play button sounds, and checks the piano diagram's highlighted keys. It also checks that the settings, persistence and key changes behave, that the layout fits at 760px and 390px without horizontal scrolling, and that nothing is logged to the console. It saves screenshots of the layouts.

## Known limitations

- **Diatonic chords only.** Borrowed and secondary chords (e.g. `♭7` in a major key, `3⁷` in major) can't be added to a progression yet. The parser rejects degrees that aren't in the current scale.
- **Changing the scale keeps scale steps.** If you switch from natural to harmonic minor, the `♭7` step becomes `7°`. Changing the tonic within the same scale transposes exactly.
- **Sus chords** always use a perfect 4th or major 2nd with a perfect 5th, so some (e.g. Fsus4 in C) include notes outside the key. These notes are flagged in the detail panel.
- **Typed numbers:** bare degrees infer their diatonic quality (`2` in C major gives `2-`). Explicit qualities must match: `2-7` is accepted, while `2+` and `5Δ7` are rejected in C major. Chromatic or borrowed qualities cannot be entered yet.
- **Melodic minor** is the ascending form only.
- **Voice leading** measures distance in semitones only, uses close-position voicings, and can pick inversions you didn't ask for (see [Voice leading](#voice-leading)). Voice-led MIDI export has been manually tested in FL Studio on macOS, and the voice leading ON/OFF comparison works correctly there.
- **Audio preview** is a basic built-in synth. It is there to check voicings, not for sound quality.
- **MIDI export:**
  - **Tested in FL Studio on macOS only:** the import was confirmed by hand there. Other DAWs and operating systems haven't been tried, though the file is a standard MIDI file.
  - **Fixed voicing and timing:** every chord has the same length, and notes use close-position voicings with one fixed velocity. Rhythms, per-chord lengths and strums aren't supported.
  - **Single track:** there's no separate bass-note track, and no drag-and-drop straight into FL Studio.

## Possible next steps

- Drag-to-piano-roll for chords and progressions
- Per-chord lengths (the PDF's split bars), rhythm patterns and an optional separate bass-note track in the MIDI export
- Voice-leading extras: open and drop-2 voicings, a per-chord bass lock that includes root position, and keeping the bass on the root
- Borrowed chords, secondary dominants and free-form chord entry in progressions
- Bar and beat layout (split bars, pushes) as on the PDF's chart pages
- More modes (Dorian, Phrygian, Mixolydian)
- Voicing options (drop-2, spread, octave doubling) for the piano diagram and copied notes
- Interactive component tests for the UI (React Testing Library); current presentation checks use server rendering
