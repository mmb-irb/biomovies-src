# Tutorials for the website (plan, 2026-11-10)

The website's six tutorials (YouTube videos with subtitles, made with NGL and the old interface) are replaced by **six
short ones**, each about 1 to 2.5 minutes, one task each: the four below plus the two overviews done again (the user,
2026-11-10). They go on the team's YouTube channel, where the old ones are, with their .srt. Recorded after the 0.11.4
release; a sample of tutorial 1's opening made 2026-11-10 (videos/tutorials/first-movie.mp4, 40 s).

| # | Title | Length | Shows |
|---|---|---|---|
| 1 | Your first movie | ~2:30 | a structure code, clips, representations, camera keyframes, a cloned clip, a transition, a fade, the export |
| 2 | Point at what matters | ~1:30 | atoms around a ligand, interactions, a label, a distance, a description, a part of the movie as a GIF |
| 3 | A simulation movie from a template | ~1:30 | a ready-made template, an MDposit simulation, the trajectory window, fit the clip |
| 4 | Ask the assistant | ~1:30 | the settings, a request, Preview, a follow-up, Undo all of it, the other apps (MCP) |
| 5 | The representation options | ~1:45 | the selections (custom ones, atoms around), opacity, the styles, the colours, interactions, copying to other clips, the sequences |
| 6 | The timeline at a glance | ~1:30 | moving and zooming, selecting, moving and resizing, + New, the toolbar's buttons |

## How they are made

A script drives the packaged app, as the docs pictures do (scripts/docs-pictures.mjs: its own user folder, ended with
SIGKILL): `scripts/tutorial-videos.mjs [names...]`, one storyboard per tutorial in `scripts/tutorials/`. Each step of a
storyboard is a caption and what happens (clicks, typing, drags, menu entries, commands).

- **The picture**: a 1280×720 window drawn at 1.5× (`--force-device-scale-factor`), so 1920×1080 frames with a
  readable interface, from Chromium's screencast (JPEG), encoded to MP4 as the app's own exports are (mediabunny,
  WebCodecs H.264: QuickTime and YouTube play it), by scripts/tutorial-encode.cjs in a hidden Electron window.
  (Playwright's recordVideo was soft, VP8; h264-mp4-encoder's file did not open in QuickTime.)
- **A visible pointer**: the automated mouse is invisible, so a pointer drawn over the page moves to each target and
  rings on a click. Shortcuts show as a key badge (⌘L). The native menus and file dialogs are not in the window's
  picture: a menu entry shows as a breadcrumb (*Create Video > New Movie*) while it is opened; no tutorial needs a file
  dialog (structure codes, MDposit, Recent projects).
- **Captions** burned in (readable without turning subtitles on), in a band at the top of the stage, plus an .srt file
  for YouTube.
- **Waiting cut short**: downloads and the assistant's work are sped up, with a "sped up" badge.
- **Thumbnails**: one frame each, for the website (assets/img/tutorials/tutorialNN.png).
- Recorded **after the 0.11.4 release**, so the version in the status bar is the released one.

## 1. Your first movie (~2:30)

The Getting started walkthrough (get-started.md, Your first movie), cut short. 1HSG, the HIV protease and its inhibitor.

1. Start screen, *New project from structure code*, type 1HSG, Open. — "Start from a PDB code."
2. The editor. — "One clip of 1 second, every atom in ball and stick."
3. Drag the clip's last keyframe to 5 s. — "Drag the last keyframe to make the clip longer."
4. The card: Selection *Protein*, *Cartoon*, colour *Chain id*. — "The right panel: what the clip shows."
5. + : *Ligand*, *Ball and stick*, an orange. — "+ adds a representation: the inhibitor."
6. Click the first keyframe, turn and zoom the stage. — "The first keyframe: the view the clip starts with."
7. Click the last keyframe, a quarter turn. — "The last keyframe: where the camera ends."
8. Shift+P. — "Play: the camera goes from one view to the other."
9. Double-click the clip, *+ New > Cloned Clip After*, drag it 0.4 s to the right. — "A copy after it, with a small gap."
10. On its keyframes, a close view of the inhibitor; the protein's opacity at 30. — "A close-up; the protein as context."
11. Last keyframe of clip 1, Shift+click the first of clip 2, *+ New > Transition*. — "A transition: the camera flies
    from one clip to the other."
12. Last keyframe of clip 2, *+ New > Fade Out*. — "A fade to end."
13. Play the whole movie, at its real speed. — "The movie so far."
14. *Create Video > New Movie*, 1080p, Create video, the video playing in the window. — "Export: MP4 up to 4K, 3D, or a
    GIF." End card: "Next: Point at what matters. Docs: biomovies-documentation.readthedocs.io".

## 2. Point at what matters (~1:30)

Starts from tutorial 1's project, opened from *Recent projects* (the script saves it first, unseen).

1. Recent projects, the 1HSG movie. — "The movie from tutorial 1."
2. Cursor on clip 2, + : *Atoms around* the ligand, 5 Å, *Ball and stick*. — "The residues within 5 Å of the inhibitor."
3. On the ligand's card, *Show interactions*. — "Hydrogen bonds and other contacts, drawn for you."
4. Alt+Shift+click Asp25's atom: the label says "ASP 25 A". — "Alt+Shift+click: a label with the name of its residue."
5. Alt+click two atoms (the inhibitor and Asp25). — "Alt+click two atoms: a distance."
6. *+ New > Description* over clip 2, "Asp25 holds the inhibitor", placed at the bottom; drag its keyframes to the clip's.
   — "A text, for as long as you want it."
7. *Create Video > New Movie*, *A part of the movie* on, clip 2 only, GIF. — "Only the close-up, as a GIF for slides."

## 3. A simulation movie from a template (~1:30)

1. Start screen, *New project from template*: the two ready-made templates, *Structure and trajectory* with its preview
   playing. — "Ready-made templates: a whole movie in one go."
2. Use this template, MDposit, an accession (to choose: a small simulation that downloads fast), Open (the download
   sped up). — "Any simulation of the MDposit database."
3. The movie built: play it. — "A title, the trajectory while the camera turns, an ending played backwards, a fade."
4. Click the title, type a real one. — "The texts are placeholders: write yours."
5. Cursor on the trajectory clip, the trajectory window: drag the Range handles, Step 2. — "Which frames it plays, and how
   fast."
6. *Fit the clip to the trajectory*. — "The clip as long as the frames need."
7. Play. End card: "Trajectories in the docs: through transitions, splitting a clip."

## 4. Ask the assistant (~1:30)

1. *Assistant > Connection…*, *In biomovies*: the providers; *Anthropic* chosen, the key already saved (its hint
   "saved (…1234)" masked as "saved (…••••)" by the recorder), Claude Sonnet 5.5 from the list. — "Set it up once: your
   provider, your key."
2. Start screen, ⌘L, type "Make a 15-second movie of 1HSG: the protein turning, then a close-up of the inhibitor with the
   residues around it, and a title", Send. — "Ask for a movie in your words."
3. **Before your first request** comes up (a fresh user folder: never seen); a pause on it, then Continue. — "First, what
   is sent to the provider, and what is not."
4. It works (sped up ×8): the steps in the panel, the editor building. — "It builds the movie as you watch."
5. The reply, *Preview the movie*. — "It checks its work; preview it yourself."
6. A follow-up: "Colour the protein by chain and make the close-up slower." — "Ask for changes."
7. *Undo all of it*. — "A whole request is one undo."
8. End card: "Claude Code, Claude Desktop, opencode, VS Code's Copilot: Assistant > Connection…, Other apps (MCP)."

**The key** (decided 2026-11-11): the user's Anthropic key never goes through Claude Code's chat or a file. The user
runs this one tutorial in their own terminal, the key in an environment variable typed without echo:
`read -s BIOMOVIES_TUTORIAL_KEY && export BIOMOVIES_TUTORIAL_KEY && node scripts/tutorial-videos.mjs ask-the-assistant`.
The recorder hands it to the app through its own settings call ('assistant-save', provider anthropic) before the first
frame, so it is kept like any key (encrypted, in the recording's own user folder, deleted with it at the end); macOS may
ask once to let this build use the "biomovies Safe Storage" keychain item (Always Allow). The model: Claude Sonnet 5.5
(about $0.10-0.30 a take).

## 5. The representation options (~1:30)

1HSG, one clip, the card in the right panel (representations.md).

1. The Selection list: Protein, Ligand, Water... — "What it shows: a ready selection..."
2. Custom: `25:A,25:B` — "...or your own (residues, chains, atoms)." The (?) opens the docs.
3. Atoms around the ligand, 5 Å, whole residues. — "Everything near a selection."
4. Opacity down. — "See through it."
5. The styles one after the other (Cartoon, Surface, Spacefill, Licorice). — "Eight styles."
6. The colours (Chain id, Element, Hydrophobicity, a uniform colour). — "And the colours."
7. Show interactions on the ligand. — "The contacts, drawn for you."
8. Copy to other clips, then paste. — "The same card in another clip."
9. The **sequences** (the user, 2026-11-11: to be shown): the Sequence button of the tools strip, the strip under the
   stage; a card selected, its residues lit in its lane; a click on residues, Shift+click for a range: the card's
   selection becomes that list. — "The sequence: see and pick the residues a card draws."

## 6. The timeline at a glance (~1:30)

A two-clip project (made unseen by commands), the timeline (editor-timeline.md).

1. Wheel and pinch: zoom; the scroll bar. — "Move around the timeline."
2. Click a keyframe, Shift+click another, a double click on a clip. — "Select keyframes, clips."
3. Drag a clip, drag a keyframe. — "Move and resize."
4. + New: a clip, a transition, a description, a fade. — "Add items."
5. The toolbar: delete, split, join, undo, the hand and the zoom, the play buttons. — "The toolbar, button by button."

## The recorder (made 2026-11-10)

`node scripts/tutorial-videos.mjs <name...>` after a build (one storyboard per tutorial in scripts/tutorials/; only
first-movie, point-at-what-matters, simulation-from-template so far): videos/tutorials/<name>.mp4 and .srt (git ignores videos/). The app with a user
folder of its own, always ended with SIGKILL (also when the script is stopped). What a storyboard has: title, caption,
click (shift, alt, double), drag, wheel, moveTo, type, key (a badge), choose (a dropdown), menu (a badge with the path),
answerDialog (a native message box answered, a badge with its question), fast (a wait sped up), prepare (commands run
before the first frame), script, atomPoint (where an atom is drawn),
keyframes / timelineX (window.biomovies.timelinePoints / timelineX, commands/runner.js), run (a command),
editorReady, fitWindow.

## Then

- The website's Tutorials section: four entries (new thumbnails and texts), the six old ones out; the docs' Getting
  started links stay.
- Hosting: YouTube (the user uploads each MP4 with its .srt to the team's channel); the website embeds them as now.
