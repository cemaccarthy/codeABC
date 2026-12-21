# codeABC · v3.23

Write **ABC music notation**, see clean sheet music, and hear it on a sampled concert grand piano. It's a sibling of mdnotes, with the same layout, themes and typefaces, built for music and made for iPad.

Your tunes live in **GitHub repositories you own** — up to three, each with a name you choose. Each one works exactly the way mdnotes keeps its notes: every folder in the repository is a folder in the app, and every `.abc` file is a tune. The app keeps a working copy so it opens quickly and works offline, and commits your changes back to GitHub automatically.

---

## Setting up

### 1. Create a repository for your music
On github.com, create a new **private** repository, for example `my-tunes`. It can be empty, or it can already contain `.abc` files and folders.

> Use a separate private repository for your music. The repository that hosts the app on GitHub Pages is public.

### 2. Create an access key
1. Go to **Settings → Developer settings → Personal access tokens → Fine-grained tokens**, then select **Generate new token**.
2. Under **Repository access**, choose **Only select repositories** and pick your music repository.
3. Under **Permissions → Repository permissions**, set **Contents** to **Read and write**. Nothing else is needed.
4. Generate the key and copy it. It starts with `github_pat_`.

### 3. Link it in the app
1. Open codeABC and tap **link github repository**. This opens **Settings → GitHub**.
2. Paste the **access key**, then enter the **repository** as `owner/name`. Suggestions appear once the key is pasted.
3. Optional: **Branch** sets which branch to use. Leave it empty for the default branch.
4. Optional: **Folder in repository** sets which folder acts as the master folder. Leave it empty to use the whole repository.
5. Tap **Link repository**.

If the repository is empty, the app offers to add the **guide tunes** (a welcome tune, an ABC field guide and three example pieces). You can also add them later from Settings → GitHub.

### More than one repository
- Up to **three** repositories can be linked at once — for example practice pieces, choir music and arrangements.
- When adding one (the launch screen's **add another repository**, or Settings → GitHub), give it a **name**. It starts as the repository's name; change it then or later with **Rename** in Settings → GitHub (also reachable from **rename or remove repositories** on the launch screen).
- Leave the access key empty when adding another: the saved key is used (one fine-grained key can cover several repositories).
- Switching (Settings → GitHub → **Open**) saves the repository you leave first. Each repository keeps its own offline copy, places and voice mixes. **Remove** forgets a repository on this device; its tunes stay on GitHub.

### Starting the app
- **No repository yet:** a single **link github repository** button.
- **One repository:** **connect to *name***, and below it, in a quieter style, **add another repository**.
- **Two or three:** “Which repository?” with a **connect to *name*** button for each (and **add another repository** while there are fewer than three).
- **A fresh launch**, after the app has been fully closed, shows the launch screen above. Your repositories and key are remembered.
- **Switching back** to the app while it's still running goes straight to your tunes.

## How tunes map to the repository

| In the app | In the repository |
|---|---|
| A folder or subfolder | A folder. An empty one gets a hidden `.gitkeep` file, because Git can't store empty folders. |
| A tune | An `.abc` file. New tunes ask for a file name first, and the name becomes the tune's `T:` title. |
| Rename a tune (⋯ → *Rename file…*) | The file is renamed. |
| Move a tune | The file moves to the other folder. |
| Delete a tune or folder | The file is removed. It can still be recovered from the repository's history. |
| Pins, manual order, created/edited dates | `.codeabc.json` at the top of the master folder. |

Other files in the repository, such as a `README.md` or PDFs, are left untouched and aren't shown. Folders whose names start with `.` are hidden from the sidebar.

## Saving and syncing
- **Automatic (default):** changes are committed a few seconds after you stop typing, or when you leave the app. Several changes made close together become a single commit. **Settings → GitHub → After a pause of** sets the delay, from 2 to 30 seconds.
- **Manual:** turn off **Save to GitHub automatically**. Changes then wait until you press **⌘S** or tap **Save to GitHub now**.
- **Pulling changes:** edits made elsewhere are picked up when the app opens, when you return to it, every two minutes while it's open, and whenever you save.
- **Offline:** keep writing. The status bar shows `offline · N waiting`, and the changes upload once you're back online.
- **Conflicts:** if the same tune was changed in the app and elsewhere before syncing, both versions are kept. Yours is saved alongside as `Name (conflict).abc`.

The status bar shows the state: `saved to GitHub 14:32`, `waiting to save…`, `saving to GitHub…`, `N unsaved · ⌘S`, `offline · N waiting` or `GitHub error`.

Tunes stored inside the app by earlier versions are no longer shown. If any are still on the device, **Settings → GitHub → Tunes from earlier versions** can upload them to the repository, download a `.json` backup, or delete them.

The access key is stored only on your device and can reach only the repository you chose; revoke it on GitHub at any time. The app talks directly to `api.github.com` — there's no server in between.

## Moving around
- Each tune remembers whether you last had it in **Write** or **Score**, and for 20 minutes after you leave it (even across app restarts) **exactly where you were**: the score's scroll position, or the code's scroll position and cursor. After that it opens at the top.
- Tap the **open tune** in the sidebar again to close it.
- On the Score page, **Space** plays and pauses (⌘↵ works everywhere).
- Interface sounds are modelled on real ones: a wooden tap, a switch, a ceramic tick, a page turn, two marimba notes, crumpling paper, wooden knocks and mechanical keys, in a small soft room.

---

## Features
- **Write** page: ABC code with syntax highlighting in every theme's colours, line numbers, an insert bar of ABC symbols, auto-closing `[ ]` `{ }` `" "`, and red line numbers on lines with errors.
- **Score** page: engraved sheet music (abcjs) with play / pause, stop, a timeline you can drag, tempo from 40 to 200%, loop, a count-in, and notes that light up as they play. Tap any note — in any voice, the bass included — to select it, hear it on its own voice's instrument and play from there; then ← and → step through that voice, playing only its notes. Pressing play clears the selected note. Switch to Write while the music plays and the notes being played are marked in the ABC text — one soft box per voice that glides from note to note (v2.7). Selecting or stepping through notes plays only the notes themselves, with no interface click (v2.8).
- **Instruments** (switch with the ♫ button in the top bar, or ⌘⇧O): a grand piano (Salamander Grand Piano V3, a Yamaha C5 recorded in 3 velocity layers), harpsichord, clavichord, electric piano, classical and steel-string guitars, pizzicato strings, vibraphone, marimba, xylophone and a synthesizer. All are stereo 44.1 kHz and play through a concert-hall reverb.
- **New in v3.23** — on a grand staff (voices braced with `{ }` in `%%score`), dynamics and hairpins always stand midway between the two staves, whichever voice they are written in, in one row across the system. The same dynamic in several voices is drawn once, hairpins stop short of the letters at their ends, and the lower staff moves down when there isn't room. The version number in the sidebar and Settings is now always the current one.
- **New in v3.22** — on a grand staff, staccatos, other articulations and slurs between the staves no longer run into the other staff's notes. Each one now stays next to its own voice's beam, even when the next staff's beam is close by, and the lower staff moves down when the marks need more room (on the Score page, in performance mode and in PDFs).
- **New in v3.21** — when two voices share a staff, the lower voice's accents and other articulations no longer land on the upper voice's rests. The upper voice is now the one with its stems up, even when it is written lower than the other voice or only rests, and ties and slurs under a resting voice keep to their own side too.
- **New in v3.20** — parts move into the page layout editor: a row of tabs under its top bar switches between the **Score**, each **part** and **All parts**, with a Multi-bar rests switch and an *Each part as a PDF* button beside them. (The Parts entry in the Export menu is gone.)
- **New in v3.19** — **parts**. The page layout editor makes a PDF for each player from a score: tabs under its top bar switch between the score, each part and all the parts: every voice is a part, or every group in `%%score` (voices in `( )` or `{ }` — a piano's grand staff — stay together). Export one part, all of them in one PDF (each starting on a new page), or each part as a PDF of its own. Each part has its name under the title and keeps its clef, key and transposition; empty bars in a row become multi-bar rests (never across a repeat, an ending or a double bar), and the lines are spread afresh. Each part's layout is fine-tuned on its tab and remembered for that part.
- **New in v3.18** — slurs and articulations no longer collide. Staccatos, tenutos and wedges stay next to their notes, inside the slur, and the slur runs over them (starting and ending beyond them on the first and last notes); accents, marcatos, fermatas and ornaments move outside the slur, and over a tie every mark does. In performance mode, a repeat no longer holds and then slides back: the line runs on to the repeat sign and jumps straight to the start of the repeat as the music goes back. The control bar has a second row with the **sound** (instrument) and **mute / solo** buttons for each voice, and a **hide** button (or H) that hides every control until you touch the screen or move the pointer. The music now sits above the control bar, so the bar never covers it.
- **New in v3.17** — articulations and slurs are placed more carefully. When two voices share a staff (with `%%score (1 2)` or `&`), the higher voice's marks go above the staff and the lower voice's go below, even for whole notes and notes whose stems point the "wrong" way; fermatas, marcatos and wedges flip to match. Tenutos, staccatos and wedges no longer sit on a staff or ledger line, and `!staccato!` now works as well as `.`. On a grand staff, a slur under the upper staff and a slur over the lower staff no longer collide: they flatten slightly, and the lower staff moves down just enough to make room, on the Score page, in performance mode and in PDFs (on top of any spacing you set yourself).
- **New in v3.16** — in performance mode the playhead now stays in one place on the screen: the line moves along a smooth curve that brings each note under it exactly as it sounds, with no sudden changes of speed. Pausing, and leaving the app and coming back, keep the music where it was heard, and the view is measured again on return. The Neuro-Chroma colours are written straight onto the noteheads in this view, so they always show.
- **New in v3.15** — in the Neuro-Chroma themes the coloured noteheads are drawn over their ledger lines and stems, so neither cuts across the colour (on screen, in the page layout editor and in PDFs). Performance mode now shows the pitch colours too.
- **New in v3.14** — in performance mode the playhead is exactly as tall as the staves on screen, from the top line of the highest staff to the bottom line of the lowest (tablature included), and it resizes with the size and spacing settings.
- **New in v3.13 — smoother performance mode.** The line now glides at a gently changing speed instead of speeding up and slowing down from note to note, and it follows the sound as you hear it. The noteheads are no longer coloured as they play: a bold playhead stands on the note being played instead. A repeat that ends one line and starts the next (`:|` then `|:`) is now drawn as one double repeat sign, without the gap that used to open between them.
- **New in v3.12 — performance mode.** The new button beside Loop on the Score page (or ⌘⇧F) shows the tune full screen as **one long line**, with every staff of the system kept together, and slides it past a fixed playhead as it plays. The note being played always stays in the same place, with the music ahead in view. The line is timed from the same clock as the sound, so it follows swing, fermatas and tempo changes, and at a repeat it slides back to where the repeat starts. Notes, chord symbols and lyrics light up as they sound, and tablature scrolls with the staff. Tap to play or pause (when the controls have faded, a tap just brings them back), drag or scroll to move through the tune, and use ← → or a Bluetooth page-turner pedal to go back or on a bar. **Size** and **spacing** are remembered, the tempo can be changed without leaving, and the screen stays awake. Esc or ✕ leaves.
- **New in v3.11 — many more page styling options.** The page layout editor's panel is now arranged in sections that open and close (and stay as you left them), with **quick styles** (Classic, Modern, Lead sheet, Large print, Compact, Vintage, Portfolio) at the top. New options: **page** — A3, B4, B5, Tabloid, Executive and 9×12 paper, ivory, parchment, green, rose or any custom paper colour, a page border (hairline, thin, thick, double), a fixed number of systems per page; **margins & binding** — separate top, bottom, left and right margins, a binding gutter and mirrored margins; **header & footer** — their own text with placeholders ({title}, {composer}, {date}, {year}, {page}, {pages}), position, header on the first page, grey or black ink; **page numbers** — eight positions (including outside corners) and six styles (including roman numerals), and a starting number; **title page** — an optional cover with instrumentation, dedication and a note, the copyright going on it; **music layout** — bars per system, stretch the last system, title, music and lyric spacing; **lines & ink** — ink colour, staff line and stem/bar line weight, coloured noteheads; **show on the page** — hide titles, composer, tempo, chord symbols, lyrics, dynamics, fingerings, part names and more, with the music closing up the space; **chords & transposition** — chord style, German note names, and transposing the printed part (B♭, E♭, F instruments or any interval); bar numbers from any starting bar; a **watermark** (text, strength, size, angle, colour); and **export** settings — file name, page range, print-friendly (white paper, black ink), author, subject and keywords in the PDF.
- **New in v3.10 — engraved pedal marks.** `!ped!` and `!ped-up!` are now drawn with the script *Ped.* and the round release star of the Bravura music font (SIL Open Font License), sized to the staff. They sit on one line under the staff, and at a pedal change the star goes just before the note with *Ped.* starting on it, as in published piano scores. This applies on screen, in the page layout editor and in PDFs.
- **New in v3.9 — a much better MusicXML import.** codeABC now converts .musicxml, .xml and .mxl files with its own converter. It keeps exact rhythms (tuplets, including long and nested groups, odd durations, pickups and partial bars), keeps every voice of every staff in step bar by bar, and handles key, time and clef changes anywhere. It also brings across slurs, ties, articulations, ornaments, fingerings, hairpins, tempo and rehearsal marks, the source's line breaks, multiple lyric verses, part names, staff groups and each part's instrument. Hidden and cue notes stay silent, transposing parts are written at concert pitch, and files with faulty durations are repaired from their written note values. Willem Vree's xml2abc remains as a fallback. MusicXML export now writes the right octave for notes on octave clefs (treble-8, bass+8 …).
- **New in v3.8** — tenuto notes play at full length without sounding accented: they no longer get a velocity boost, which could tip them into the piano's louder sample layer.
- **New in v3.7** — every PDF now goes through the page layout editor: the PDF button (⌘⇧P) opens it, and *Export PDF* there (⌘⇧P again) makes the file; several tunes open as a preview of the one PDF. Undo and redo (⌘Z, ⌘⇧Z) cover every change. The scroll wheel scrolls the pages and ⇧ + scroll zooms. New engraving options: size or hide a single mark, apply a mark's position to every mark like it, slur thickness (per slur and overall), boxed part labels, page-number position and style, a running header, a copyright line, *Fill each page* (vertical justification), and a house style every tune starts from.
- **New in v3.6** — the page layout editor has its own scroll bars (always visible, also on iPad; drag the thumb or tap the track, and the scroll wheel scrolls over them), nothing in it can be accidentally selected as text, and spreading the two staves of a grand staff now stretches the bar lines and the brace with them.
- **New in v3.5 — the page layout editor.** The page button in the top bar (⌘⇧E) shows the PDF page by page, exactly as it will print, and lets you engrave it: tap any text to set its font (41 typefaces — engraving serifs such as Garamond, Baskerville, Caslon and Bodoni, sans serifs, typewriter and handwritten faces), size, bold and italic, or set all text in one font at once; tap a slur or tie to bend it with handles (arch, peak, flip); drag accents, dynamics, hairpins and text where you want them; drag the handles in the margin to space staves and systems, or add a page break; add bar numbers (each system, every bar, every 2–10 bars, plain or boxed); choose paper size, portrait or landscape, margins, staff size, text size and footer text. Zoom with scrolling, pinching or ⌘+/−. Everything is for the PDF only — the Score view and the ABC code are unchanged — and is kept per tune on this device; **Revert** puts the original engraving back. The fonts are embedded in the PDF, and ♭ ♮ ♯ in chord symbols always print.
- **New in v3.4 — 23 more sounds**, the most yet alongside v2.5. **Electronic** (a new group in ♫): rave stab, house organ, electro bass, trance gate, 808 bass, crushed bass, laser lead, echo pluck and orchestra hit; **synths**: vox lead, FM mallet, dark pad and space lead; and recorded **church organ**, **accordion**, **harmonica**, **piccolo**, **recorder**, **pan flute**, **ocarina**, **English horn**, **choir** and **string ensemble** (a new **Ensembles** group), all with seamless sustain. Use them with ♫ or `%%instrument` (e.g. `%%instrument 808`, `%%instrument accordion`); General MIDI programs such as 21 (accordion), 48 (strings) and 52 (choir) now map to them too.
- **New in v3.3**: **ten new themes**: five dark — **Deep Sea** (teal on blue-black), **Ember** (warm orange on charcoal), **Pine** (green on forest night), **Plum** (orchid on wine) and **Slate** (coral on cool grey) — and five light — **Peach**, **Sage**, **Glacier**, **Citrus** and **Stone**. Pick them in Settings → Look. The tenor ukulele is back to sounding as written, like every ukulele.
- **New in v3.0 — play alongside other audio** (Settings → Score → Sound, on by default): on iPhone and iPad, codeABC's sound mixes with a picture-in-picture video or music from another app instead of stopping it, or being stopped by it. While it's on, the ring/silent switch mutes codeABC; turn it off to have codeABC take over the audio and ignore the switch.
- **New in v2.9**: dynamics carry much more weight in playback, on every instrument: `!p!` now sounds about 11 dB under `!f!` (it was about 5), `!pp!` about 17 and `!ppp!` about 25, with hairpins and accents scaled to match. Forte, the level of unmarked music, is unchanged. WAV export no longer lifts a quiet piece up to full volume.
- **New in v2.6**: dynamics belong to the staff — a `!p!` or a hairpin in any voice applies to every voice on its staff, or on both staves of a braced grand staff (`%%score {(1 2) | (3 4)}`), and never to other staves.
- **New in v2.5 — 32 more sounds**: a plucked jazz **upright bass** (soft and hard plucks, 4-string tablature); **percussion**: music box, kalimba, celesta, glockenspiel, tubular bells, steel drums, hammered dulcimer, timpani, wood block, taiko drum, melodic toms and agogô bells; **world**: banjo, sitar, koto and shamisen; **synthesizers**: hoover, wobble bass, 80s poly synth, choir pad (vowel formants), FM bass, lo-fi keys and pulsing pad; and **8-bit**: octave and power arpeggios, duty-cycle sweep, 8-bit bass, handheld echo lead, 8-bit bell, slide lead and 8-bit pluck. Use them with ♫ or `%%instrument` (e.g. `%%instrument kalimba`); real General MIDI programs map to them too (e.g. `%%MIDI program 108` is the kalimba).
- **Sustain pedal** (a codeABC extension to ABC): `!ped!` presses the pedal and `!ped-up!` lifts it. The marks are engraved as *Ped.* and *\**, played on the piano, electric piano, vibraphone and synth, and exported to MIDI as CC64.
- **Guitar tablature**: with either guitar chosen, a TAB button shows six-line tab under every staff, as tall and wide as the staff. Set the strings with `%%tuning DADGAD`, `%%tuning D2 A2 D3 G3 A3 D4` or `%%tuning drop-d`, and add `%%capo 2` for a capo. Without them, the tab uses standard tuning.
- **Voices panel** (VOICES in the top bar): every voice, grouped by staff, with its name, clef, stem direction and instrument; a volume slider, Mute and Solo for each, and Reset. Applies to playback and WAV export, remembered per tune.
- **Export**: `.abc`, vector **PDF** sheet music, `.midi` (with the chosen instrument and the pedal), and `.wav` (a 16-bit stereo recording of the chosen instrument).
- Folders (mirroring the repository), search, pinning, multi-select, a tunebook export, JSON backup, transposition (semitone and octave).
- 46 themes and 32 monospaced typefaces, carried over from mdnotes.
- **Neuro-Chroma Light / Dark** (v2.4): themes built from one red, one yellow and one blue, where each notehead — and only the noteheads — is coloured by its pitch class: C red, C♯/D♭ red-orange, D orange, D♯/E♭ yellow-orange, E yellow, F light green, F♯/G♭ forest green, G cyan-blue, G♯/A♭ blue, A indigo, A♯/B♭ violet, B magenta-violet. The pitch follows the key signature, bar accidentals and ties. Light uses slightly deeper colours on a black staff; Dark uses slightly brighter ones on a white staff. PDF export keeps the colours.
- Works offline once loaded (service worker). Installs to the iPad Home Screen with its own icon.
- ⓘ opens a full guide: getting started, an ABC reference, playback and export, and keyboard shortcuts.

## Install on iPad
1. Repo → Settings → Pages → Deploy from branch → `main` / root.
2. Open `https://<you>.github.io/codeABC/` in Safari.
3. Share → **Add to Home Screen**.

## Files
| Path | What |
| --- | --- |
| `index.html` | The whole app |
| `sw.js`, `manifest.webmanifest` | Offline cache and install manifest |
| `icons/` | App icon (`icon.svg` is the source) |
| `vendor/` | abcjs (with a small tablature-spacing patch), jsPDF, svg2pdf.js and their licences |
| `vendor/fonts/` | The page layout editor's fonts (Latin subsets), loaded when first used; see `vendor/licenses/fonts-NOTICE.txt` |
| `piano/v5`, `v10`, `v14` | Soft, medium and loud piano samples, named by MIDI note |
| `sounds/` | The other instruments' samples (see `sounds/CREDITS.txt`) |

## Credits
- [abcjs](https://github.com/paulrosen/abcjs) by Paul Rosen and Gregory Dyke, MIT licence.
- Salamander Grand Piano V3 by Alexander Holm, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). The MP3 conversions by Jan Forst ([samples-piano-mp3](https://github.com/darosh/samples-piano-mp3)) are MIT-licensed. For codeABC they were trimmed and faded (3.5 to 10 s per note) and re-encoded at 128 kbps.
- Guitar recordings come from [tonejs-instruments](https://github.com/Makefully-Studios/tonejs-instruments) (MIT). The harpsichord, electric piano, pizzicato, vibraphone, marimba and xylophone come from GeneralUser GS by S. Christian Collins (licence in `sounds/`), rendered to samples with spessasynth. The upright bass, percussion (music box, kalimba, celesta, glockenspiel, tubular bells, steel drums, dulcimer, timpani, wood block, taiko, toms, agogô) and world instruments (banjo, sitar, koto, shamisen) are rendered from GeneralUser GS the same way. The clavichord is a physical model written for codeABC.
- [jsPDF](https://github.com/parallax/jsPDF) and [svg2pdf.js](https://github.com/yWorks/svg2pdf.js), MIT licence.
- Page layout fonts from [Google Fonts](https://fonts.google.com), each under the SIL Open Font License 1.1 or the Apache License 2.0; the accidentals come from Noto Music (SIL OFL). See `vendor/licenses/fonts-NOTICE.txt`.

## If it won't open
codeABC shows a **Loading codeABC…** screen from the very first moment instead of a blank page. If it takes longer than 5 seconds, a **Reload** link appears; if the app still hasn't started after 8 seconds, a screen explains what went wrong with **Reload** and **Start fresh** buttons. When you open it, codeABC waits at most 4 seconds for GitHub before using the copy saved on your device, so a slow connection no longer leaves the screen stuck; with no connection and no saved copy you get a **Retry** button.

If it still won't open, clear only these apps' saved data rather than everything: Settings → Apps → Safari → Advanced → Website Data, search for **github.io** and delete it. Your files are in GitHub, so only the offline copies and any changes not yet synced are lost.
