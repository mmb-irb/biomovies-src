# biomovies — start here

Short on purpose: read this at the start of a session instead of the plan files. The roadmap
(`docs/plans/enhancements-roadmap.md`, ~120 KB) and the log (`docs/plans/melodic-frolicking-naur.md`, ~790 KB) are
references: read only the section you need (grep its heading), never whole.

**Last updated:** 2026-11-10: the in-app assistant done (9b, steps 1-4) and **tested by the user with Claude** (Anthropic credits: Sonnet, "The AlphaFold model of P69905 coloured by confidence, turning slowly" for $0.11), Ollama and OpenRouter; the tutorials' recorder made (item 47, a sample). Uncommitted on master: the credit message, the "Other apps (MCP)" tab, EPIPE on quitting, "Representation", the recorder; docs branch feature/0.11.4-assistant (uncommitted edits too).
**2026-11-12: after 0.11.4** (master pushed; since the tag: residue labels, the window keeps its size, one project per
saved script; the six tutorials and the gallery's twelve movies on YouTube and the website). **Next, in this order:**
1. ~~**0.11.5**~~ (released 2026-11-12, tag v0.11.5, pushed): the Windows connection fixes, coarse-grained models in
   describeStructure, the 0.12.0 container recognised, the residue labels, the window size, one project per script.
   **Tested on Windows 2026-11-13: the connection works** (Claude Code in VS Code, Claude Desktop, Copilot; the in-app
   assistant). Branch feature/0.11.6-windows (committed, not merged): Add says "Done" only when the entry is there
   (VS Code, Claude Code); for the next release.
1b. ~~**0.11.6**~~ (released 2026-11-23, tag v0.11.6).
2. **0.12.0 in progress** (branch feature/0.12.0-format-smooth, not committed, 2026-11-24): items 13 and 49 done
   (log of that day); next: the user's tests, then the release.
   **Item 13 in 0.12.0** (decided 2026-11-12, roadmap `## 13.`): the closed container for projects and templates,
   both formats read, old files converted on their first save after a notice, File > Export Project Contents...
   **Item 49 in 0.12.0 too** (the user, 2026-11-20, roadmap `## 49.`): smooth trajectories, frames in between (Mol*
   declares it but does not do it), a per-clip setting off by default.
3. Open checks (below).
4. Item 8 (several structures): not for now (the user, 2026-11-12).
2026-11-09: **0.11.3 released**; Linux / Windows first tests passed (item 41 done); the assistant panel's step 0 decided (9b, mockup); **next: the documentation rewrite (item 44)**, then the panel's step 1. 2026-11-06: **0.11.3 released** (master, tag v0.11.3), with items 40-43 (tests, Linux / Windows, shortcuts, "not" selections, Lipid, Licorice); next: the user's tests on real Linux / Windows machines (item 42), step 0 of the panel, the docs. Before it: item 40 (tests, layers 1 and 2) on `feature/0.11.3-tests`, then Linux / Windows, step 0 of the panel, the docs, tests layer 3, the panel (0.12.0); **0.11.2 released** (master, tag v0.11.2), with items 37-39 (licences in the app, Figtree, a smaller app, the cards' style); 0.11.1 released before it with items 29, 30-36; next 0.12.0, the in-app assistant panel; before it, item 36 (the repos moved to mmb-irb) and item 35 (pLDDT colours); before it, item 29 (copy a representation to other clips) for 0.11.1; then 0.12.0, the in-app assistant panel (plan in the roadmap, `## 9.`). **0.11.0 released** 2026-11-03 (master, tag v0.11.0).
Update this file when an item is done, the plan changes or a release is made.

## Where things are
- `master` = **v0.11.6** (tag `v0.11.6`, 2026-11-23): tours (item 48), chains with no name, labels in transitions, the
  Fade checkbox (a saved `transitions: false`, in this patch by the user's choice), Run Script's missing files.
  Pushed: see the log's last entry (the docs and the website wait for it).
- **Item 9, released in 0.10.0** (the in-app panel, part 4, postponed; history below). Its phases: 0 the commands (done), 1 the assistant panel, 2
  self-checks with screenshots, 3 an MCP adapter (optional); each explained in the roadmap, `## 9.`, "Phases". Phase 0
  decided (roadmap `## 9.`, "Phase 0 as decided"; log 2026-10-23). Done so far:
  - the selection fixes found while exploring (bugs 2, 3, 4, 6 of the log's list; committed);
  - labels and measurements with the cursor over a clip, labels following the cursor (user request; committed);
  - phase 0, first part: definitions of the 19 commands (`src/modules/commands/definitions.js`), validator, history
    batch, script runner (Debugging > Run Script..., results next to the script; `tests/scripts/`), console handle
    `biomovies`, describeStructure and describeTimeline (tested by the user; committed);
  - phase 0, second part: the timeline commands (addClip, addTransition, addFade, setDuration, removeItem) with
    ripple (`src/modules/timeline/ripple.js`), on cores split from the buttons (insertClip, insertTransition,
    insertFade); `tests/scripts/timeline.json` (tested by the user; committed; the `moved` fix of the end of that day
    not re-tested);
  - phase 0, third part (2026-10-26): the representation commands (addRepresentation, updateRepresentation,
    removeRepresentation) on cores split from the panel (useRepresentations.js addRepresentationToClip,
    changeRepresentation, removeRepresentationFromClip); a command moves the cursor to its clip first;
    `tests/scripts/representations.json` (tested by the user; committed);
  - phase 0, fourth part (2026-10-26): the camera commands (frameSelection, orbit, zoom), computed on the stored
    keyframe cameras (commands/cameraMath.js); on a trajectory, frameSelection frames the atoms in the frame each
    keyframe shows; `tests/scripts/camera.json` (tested by the user; committed). With it, the timeline's view
    scrolls to the cursor when a command or New Clip / Transition / a fade moves it off the screen.
  - phase 0, fifth part (2026-10-26): the description commands (addDescription, updateDescription) on functions shared
    with the panel and the New description button (useCaptions.js insertCaption, selectCaption, changeCaption);
    `tests/scripts/descriptions.json` (tested by the user; committed).
  - descriptions that move or grow (2026-10-27): `atLastKeyframe { position, size, opacity }`, `null` to stop,
    `easing`, on captionAnimation.js changeCaptionProps (also the panel's Animate switch and easing menu). With it, the
    Animate switch turned off keeps the last keyframe, and gives it back when turned on (lost since 0.9.0). Tested by
    the user; committed.
  - phase 0, sixth part (2026-10-27): the trajectory and scene commands (setTrajectory, setScene) on functions shared
    with the panel's Play trajectory switch, the trajectory window and the tools strip (timeline/clipTrajectory.js,
    trajectoryFrames.js trajectoryPlayback, structure/scene.js); with it, undo / redo of a background change also
    reaches Mol*'s canvas; `tests/scripts/trajectory.json`, `scene.json` (tested by the user; committed). With it
    (log, fourth entry of 2026-10-27, tested by the user): the frame counter and the shared model of a clip that does not
    play its trajectory show its frame; undo with the panel on a clip it removes no longer throws.
  - phase 0, seventh part (2026-10-28): createProject (from the start screen: a code, MDposit, a file and its
    trajectory; it waits for the editor; a script's undo goes back to the new project) and screenshot (a frame as the
    video draws it; next to the script as a PNG, or shown in the console); with it, bug 9 (a structure that fails to
    load left the loader on) fixed; `tests/scripts/project.json`, `project-trajectory.json`; a file Mol* cannot read gets a
    clear message, and a file plainly not a structure is not given to Mol* (tested by the user; committed).
  - phase 0, eighth part (2026-10-28): the example scripts, `tests/scripts/examples/` (mpro-n3, ci2,
    protein-trajectory: short movies made by one script, with pictures); the test scripts start with createProject
    (tested by the user; committed). **Phase 0 is done.**
  - after phase 0 (2026-10-28, log third entry): bugs 1 (Rotations tool one click behind; with it, one undo step per
    Center), 5 (Hide all / Show all reach the stage), 7 (label copies with their own properties; label removal undoable)
    and 10 (Close Project / quit > Save waits for the save; cancelled, the project stays open); Center in this
    representation greyed out without a clip keyframe or explore mode (tested by the user; committed).
  - undo / redo taking the cursor to where the change was made (option A, decided 2026-10-26; log, fourth entry of
    2026-10-28): when the cursor is elsewhere, the first undo / redo only moves it there, the next one acts; not for
    the scene-wide changes (tested by the user). With it (log, fifth entry): after the undo the cursor goes back to
    where it was before the change (a new clip, a split, a transition...), after a redo where it was after it; removing
    a transition leaves the cursor where it is; the remove button follows the selection alone (a stale flag kept it
    off); `tests/scripts/undo.json` (log, fifth to seventh entries; tested by the user; committed, `b57c2ed`).
  - **Order changed (2026-10-28, user):** the Claude Code connection (MCP, the former phase 3) first, since the user
    has a Claude Enterprise seat and no API key (roadmap `## 9.`, "Order changed" and "The Claude Code connection as
    decided"). Then the in-app panel, for users with an API key or a local model (an OpenAI-compatible server, e.g.
    the user's DeepSeek).
  - **Part 1, the connection** (log, ninth entry of 2026-10-28 and first to fifth of 2026-10-29; tested by the user;
    committed): Assistant > Claude Code Connection... (`ModalClaudeCode.vue`: a switch and the sessions connected; the
    setup only while Claude Code lacks the tools, read from `~/.claude.json`); the helper `src/mcp/biomovies-mcp.js`
    (one name, `biomovies`, for the packaged app and the sources; reconnects every 5 s; passes Claude Code's
    cancellations); the tools: the commands + getGuide, beginRequest, endRequest, runScript (`definitions.js`,
    `guide.js`); one undo step per request (structureHistory.js openGroup); the editor and its menu locked while Claude
    works (`ClaudeCodeWorking.vue`, `main-process/menuLock.js`: until endRequest, a stop in Claude Code, Esc in
    biomovies while it waits, or a minute without a call; a message says why it ended); Debugging > Save Claude Code's
    Commands as Script....
  - **Part 2, Claude checks what it built** (log, seventh to tenth entries of 2026-10-29; tested by the user;
    committed): previewMovie (the key moments in one picture; with each clip's focus, how it sits in each frame and the
    issues in words: cut, small, under a description; `commands/framing.js`), screenshot with a focus, the guide's
    check step (at most two rounds), the guide's example now 1HSG; `tests/scripts/preview.json`; the card says what
    Claude just did while it waits ("Checked the movie: 2 issues found").
  - **Part 3, labels and measurements** (log, third and fourth entries of 2026-10-30; tested by the user; committed):
    addLabel / updateLabel / removeLabel, addMeasurement (a distance or an angle; two groups: their closest atoms) /
    updateMeasurement / removeMeasurement, on `molstar/labelsAndMeasurements.js`, shared with the Alt-clicks and the
    Labels and Measurements windows; describeTimeline lists them; the guide and its example; `tests/scripts/labels.json`.
  - **Part 3, the prompts** (log, fifth to seventh entries of 2026-10-30; tested by the user; committed): Claude Code's
    commands /biomovies:movie <structure> and /biomovies:paper <PDF or link> (`guide.js` PROMPTS, served by the
    helper): a plan or a storyboard first, the build when the user agrees. One word per argument (Claude Code splits
    on spaces and drops the rest; in VS Code's panel, Enter on the menu runs it at once and Claude asks, Tab waits for the
    word).
  - **A second assistant, opencode** (log, eighth and ninth entries of 2026-10-30; tested by the user; committed): the same
    helper, set up from the window (Add to opencode writes `mcp.biomovies` into `~/.config/opencode/opencode.json`, with
    a backup); one window, Assistant > Connection..., with the sessions by assistant; opencode gets the measurements
    without the pictures unless the Pictures switch is on (its models often read text only).
  - **A third assistant, VS Code's Copilot** (log, tenth and eleventh entries of 2026-10-30; committed;
    **works**: tested by the user on 2026-11-09 after updating macOS, log fourth entry of 2026-11-09): Add to VS Code in the window (`code --add-mcp`); its sessions and card say "Copilot"; it gets pictures.
    Claude Desktop added and tested since (0.11.1, log 2026-11-04). Other assistants (LM Studio, a generic "other app"
    with the standard lines, Gemini CLI, Codex) left for later by the user.
  Next: item 26 (sequences): step 1 done 2026-11-03 (the strip, selecting a card, the lane, hover, Go to; tested by the user, committed); step 2 done 2026-11-03 (editing from the strip; `water:A`, `ligand:B`, negative numbers and insertion codes in the selection text; tested by the user, committed): item 26 is done; 22, 23, 24, 25 and 28 done; Copilot tested and working (2026-11-09). The in-app panel (part 4: Anthropic's API or an
  OpenAI-compatible server) is postponed by the user.
- GitHub releases (binaries and notes) are published by the user on `github.com/mmb-irb/biomovies-app` (`gbayarri/biomovies-app` until 2026-11-06); the text of
  each is `docs/releases/vX.Y.Z.md`.
- Release plan (roadmap, "Release plan"): **0.10.0** = items 9, 21 (option 2) and the user's list of 2026-10-30 (22-26);
  **0.11.0** = 7 updates and 27 templates (released 2026-11-03); **0.12.0** = the in-app assistant panel (9, part 4); **1.0.0** = 8 + 13 (the one break of the project file); then 1.x minors: 14,
  12, and 9 on several structures.
- `master` was fast-forwarded to `feature/0.10.0-assistant` (2026-10-30, `bbcb906`; not pushed): the assistant work is on
  master, unreleased.

## Left to do (in this order)
| # | What | Release | Read in the roadmap |
|---|---|---|---|
| 25 | **Project > Load Trajectory from MDposit removed** (the editor's menu only). Done 2026-10-30 (tested). | 0.10.0 | `## 25.` |
| 22 | **A clip selected with a double click**; Cmd+click on macOS. Done 2026-10-30 (tested). | 0.10.0 | `## 22.` |
| 23 | **Fit to the trajectory pushing what follows**, after asking. Done 2026-10-30 (tested). | 0.10.0 | `## 23.` |
| 24 | **Labels set apart from their atom, with a line** (placed by themselves out of the structure, or where dragged; one colour; travelling with the atom). Done 2026-11-02 (tested). | 0.10.0 | `## 24.` |
| 26 | **Sequences**: a strip under the stage (Sequence button); a representation selected in the panel shows its residues in a lane and is edited from it (its selection becomes a custom list; `water:A`, `ligand:B`, negative numbers in the text). Done 2026-11-03 (tested). | 0.10.0 | `## 26.` |
| 28 | **A template opened with a downloaded structure** (PDBe code or MDposit, besides local files; only the two sources that fit the template; missing atoms in one notice). Done 2026-10-30 (tested). | 0.10.0 | `## 28.` |
| 27 | **Ready-made templates** (scripts, inside the app) and a template applied to the open project. Step 1 done 2026-11-03 (on `feature/0.11.0-templates`, committed): the two scripts, `needs` on script commands, setTrajectory `maxDuration`. Step 2a done 2026-11-03 (tested, committed): the templates window with previews, the scripts in `src/templates/`, file templates' contents and warnings. Step 2b done 2026-11-03 (tested, committed): Project > Apply Template.... **Item 27 done.** | 0.11.0 | `## 27.` |
| 29 | **Copy a representation to other clips**: a card's "Copy to other clips" and a paste button next to + (biomovies' clipboard; an identical one is skipped with a warning). Done 2026-11-04 (tested, committed). | 0.11.1 | `## 29.` |
| 30 | **Claude Desktop in the connection**: Add to Claude Desktop (its chats, Cowork and Code tab; claude_desktop_config.json, written with Claude Desktop closed, a backup kept). Done 2026-11-04 (tested, committed). The /biomovies:movie and /biomovies:paper shortcuts are not offered by Claude Desktop (its Code tab does not list MCP prompts; its chats have no slash commands): left as they are (the user: nothing for now; options A and B in the log's third entry of 2026-11-04). | 0.11.1 | log 2026-11-04, second and third entries |
| 31 | **Callout labels: no jump when two meet** (moved round each other, continuously), **dropped inside the structure, fixed there** (with a notice), **the text still in its box** (boxes on whole pixels). Done 2026-11-04 (cbd11b6). | 0.11.1 | log 2026-11-04, fourth and fifth entries |
| 32 | **Clips named as the assistant names them** ("Clip 3", "Transition 2 (clip 2 → clip 3)", "Fade 1 (into clip 1)": their number in time order) in the timeline tooltip (before the trajectory text) and the right panel; **the frame counter on a transition with trajectory: N / M** (its place among the frames it goes through, over how many). Done 2026-11-04 (cb0463d). | 0.11.1 | log 2026-11-04, sixth entry |
| 33 | **Export a part of the movie**: behind a switch in the export window (off by default), the clips' row in small with two handles (snapping to the clips' edges, Alt free; the stage shows the moment while dragged), click / Shift+click on blocks, zoom (wheel, pinch) with an overview bar, From / To fields taking a clip number or seconds. Kept while the project is open, not saved. Done 2026-11-04 (b32b5fb). | 0.11.1 | log 2026-11-04, seventh entry |
| 34 | **Only the clips near the cursor on the stage**: the item at the cursor, the one before and the two after have their representations (and own models) on the stage, the others are drawn when the cursor comes near; the playback waits for an item not ready (a note on the stage), the right panel too; export, previews and commands wait for it. A 100-clip project opened in 7 s instead of 9 min; a structure of a million atoms keeps only those copies in memory. Also the saving dialog's bold in a serif (fonts loaded at start, fallbacks). Then only for big projects ("memory saving mode", said when it switches on), the memory of a closed project freed (it stayed until the next one), the first frame of a video with the right camera, the tools strip lower. Done 2026-11-05 (1d18f2e). | 0.11.1 | log 2026-11-05, first and second entries |
| 35 | **pLDDT colours** (AlphaFold's confidence: very high dark blue, confident light blue, low yellow, very low orange): "pLDDT (confidence)" in the colour list, greyed out (with why) when the file says it is experimental (_exptl.method, EXPDTA, or Mol*'s methodology) or has no B-factors; the assistant too (an error naming why; describeStructure says when it is not available). Done 2026-11-05 (f30609e). | 0.11.1 (by the policy a minor: a new colour scheme in the file; the user chose 0.11.1) | log 2026-11-05, third entry |
| 36 | **The repos moved to mmb-irb**: every address of the app (Help menu, error reports, Check for Updates, website) and the README to mmb-irb (repos) and mmb-irb.github.io/biomovies (website); old versions find the releases through GitHub's redirect. Done 2026-11-06 (edc06ac). | 0.11.1 | log 2026-11-06 |
| 37 | **Licences shipped with the app**: THIRD_PARTY_LICENSES.txt written at build time (every package of the production tree and of the helper, the fonts with the OFL), in Resources/licenses with the GPL text and Electron's and Chromium's; Help > License and Help > Third-Party Licenses; the no-warranty line in About. Done 2026-11-06 (5ae4cef). | 0.11.2 | log 2026-11-06, third entry |
| 38 | **Figtree instead of Avenir** (a commercial font), in the interface and the descriptions, old projects migrated; **only the run-time packages in the app** (499 MB -> 320 MB), the bundled ones in the licences file. Done 2026-11-06 (62e62cb). | 0.11.2 | log 2026-11-06, fourth entry |
| 39 | **The representation cards' style back** (lost in 0.11.1: a stray `<style>` tag from the pLDDT change dropped the `.block-repr` rule). Done 2026-11-06 (62e62cb). | 0.11.2 | log 2026-11-06, fifth entry |
| 40 | **Tests, layers 1 and 2**: stylelint in `npm run lint` (only the rules finding mistakes; it refuses the 0.11.1 cards' bug), Vitest in `npm test` (tests/unit: 58 tests, ~1.5 s: scripts and examples against the commands, ripple, stage window, migrations, command inputs, camera maths, pLDDT on real files); both in the linting workflow; CLAUDE.md's cycle. Next: layer 3 (the app, in GitHub Actions) after the docs. Done 2026-11-06 (dd83eda). | 0.11.3 | log 2026-11-06, seventh entry |
| 41 | **Linux and Windows, phase A**: building.yaml builds the .deb and the .exe on GitHub with lint, logic tests and a smoke test of each packaged app (tests/smoke/smoke.mjs: start, menus, licences, a script, the movie's frames), the installers as artifacts; a file on the command line no longer confused with a flag; Windows paths in the build scripts. Then phase B / C (what the runs show, the code that differs by system). Committed 2026-11-06 (64f1271), released in 0.11.3; **first tests on real machines passed** (the user, 2026-11-09: Ubuntu 22 and Windows 10 on one old machine). Done. | 0.11.3 | log 2026-11-06, eighth entry |
| 42 | **Linux and Windows, later: more intensive tests, on other systems if possible** (the user, 2026-11-09: the first tests on Ubuntu 22 and Windows 10 passed; to come back to), and then: the assistants' connection on Windows (Claude Desktop's, VS Code's and opencode's settings there, `claude.exe`, `code`), a .biomovies double-clicked with the app open (a second instance on Windows / Linux: no single-instance lock), the update window downloading the .exe / .deb (now the release page off macOS), Windows signing (the "Windows protected your PC" warning), a Linux store (Snap / Flathub: no browser warning on the .deb). The shortcuts per system done (0.11.3, log 2026-11-06, tenth entry). | 0.11.x | log 2026-11-06, eighth to tenth entries |
| 43 | **"not" selections fast** (2.7 s per frame on a 79 000-atom membrane: Mol*'s "all" subtracted from atom by atom), **"Lipid"** in the selections, **"Licorice"** in the representations (0.25 Å tubes), the unused workflows and the old Playwright tests removed. Done 2026-11-06 (c939ad3). | 0.11.3 | log 2026-11-06, eleventh entry |
| 44 | **The documentation rewrite** (/Users/gbayarri/projects/biomovies/docs, its own branch, commit only when asked): the structure agreed 2026-11-09 (log, third entry: 12 pages, the editor split into several), written as if nothing existed before 0.6.0 (the app is not public yet: only the user's team uses it), every address to mmb-irb, pictures retaken in the DARK theme by a script driving the app. Order: quick fixes, then page by page for review, then the pictures. Next after it: the assistant panel (9b), step 1. Progress 2026-11-09: Introduction, Installation, Getting started done (docs branch feature/docs-rewrite); the website and the biomovies-app README fixed (own branches, uncommitted); at the end, regenerate public/manual.pdf (Help > Offline Documentation) from the new docs. **Rewrite done 2026-11-09** (all pages, the pictures by scripts/docs-pictures.mjs, the shortcuts by scripts/docs-shortcuts.mjs, the offline manual by scripts/docs-manual.mjs into public/manual.pdf); left: merge the docs branch and push (Read the Docs publishes main), when the user says. | docs | log 2026-11-09, third entry |
| 45 | ~~**Help links from the app to the new docs**~~ (done in 0.11.4: the (?) of a custom selection opens representations.html#custom-selections, the start screen's links updated; the only other one, Fit trajectory in Timeline.vue, is commented out) (the user, 2026-11-09; to do when back on the app, after the docs rewrite): the (?) next to *Selection* on a representation card, in custom mode, opens the browser at the docs' representations.html#custom-selections (now a tooltip only, DynamicRepresentation.vue tselection). Look at the other (?) that could do the same (the Fit trajectory one in Timeline.vue already says "Click for more information" with href="#"), and update the start screen's Help links (Home.vue: get-started.html, create-videos.html) when the pages settle. | 0.11.x | log 2026-11-09, fifth entry |
| 46 | **The Debugging menu at the beta** (the user, 2026-11-09): it stays through the alpha (probably until the in-app assistant is finished). Before the beta: *Run Script…* and *Save the Assistant's Commands as Script…* move to the *Assistant* menu (they are for users: making a movie again, sharing how it was made), and the docs' AI assistants page (Scripts) then names *Assistant > ...*. At the beta: the Debugging menu (Throw error, the developer tools) out of the menu, reachable by a hidden shortcut (e.g. Cmd+Alt+Shift+D / Ctrl+Alt+Shift+D; on macOS a hidden item's accelerator may not fire: a before-input-event handler instead). | beta | log 2026-11-09, fifth entry |
| 47 | **Tutorials for the website** (the user, 2026-11-10: short, as few as possible): six videos made by a script driving the app (plan and storyboards: docs/plans/tutorials.md): your first movie, point at what matters, a simulation from a template, ask the assistant (OpenRouter qwen or Claude), the representation options and the timeline at a glance (both done again: the old ones are NGL). On YouTube (the team's channel), with .srt. The recorder made 2026-11-10 (scripts/tutorial-videos.mjs, a 40 s sample of tutorial 1); all of them after the 0.11.4 release. | after 0.11.4 | docs/plans/tutorials.md |
| 48 | **Tours inside the app** (the user, 2026-11-17): Help > Tours…, the start screen's Tours, offered once at the first launch; one per video tutorial, *The timeline at a glance* and *A simulation movie from a template* written first, the four others with their video only. Each step lights its target and waits for the user (Show me does it); a step done is ticked and waits for Next, never goes on by itself; started from the start screen (a project open is closed first), its project made from files shipped with the app (resources/tours: 1HSG, TRA000005). Every tour played to the end in GitHub Actions (tests/smoke/tours.mjs). All six written (2026-11-18); the docs and the website's line written (2026-11-18), both committed, **pushed only with the 0.11.6 release**. | 0.11.6 | log 2026-11-17 |
| 49 | **Smooth trajectories: frames in between** (the user, 2026-11-20; as NGL / MDsrv): a clip that holds each trajectory frame for several movie frames shows the atoms between two frames instead (straight lines), per clip in its trajectory settings, off by default. Mol* 5.6 declares an 'interpolate' frame type but no trajectory implements it: built in biomovies (the frame's fraction kept in trajectoryFrames.js, the blended coordinates). Limits for the docs: periodic boundaries, straight lines, large systems. A new saved field with its default: minor. | 0.12.0 | roadmap `## 49.` |
| 9b | **The in-app assistant panel** (item 9, part 4), 0.12.0, to start 2026-11-04: step 0 the design and a mockup (mockup 2026-11-09: https://claude.ai/artifact/5KHqE1hCHFb3T3cnfkEQ4J, log of that day, second entry; decided the same day: a tab in the right column, settings in the Connection window, ⌘L, pictures off), then the OpenAI-style client in the main process (key in safeStorage), the loop on the assistants' runner, the panel, tested with Gemini Flash on a free Google AI Studio key; Anthropic's API when the user has credits. Plan: roadmap `## 9.`, "Part 4, the in-app panel, planned for 0.12.0". **Step 1 done 2026-11-10** (feature/0.11.4-fixes, to go in 0.11.4 by the user's choice): providers, the streamed client with tools, keys in safeStorage, the "In biomovies" settings tab with Test (checked against a stand-in server and the user's Ollama). Next: step 2, the loop. Docs of the panel (step 3): say that macOS asks to let biomovies use its keychain item (the key) once per new version, and to choose Always Allow; the dev app asks as "Electron". Anthropic added to step 1 (2026-11-10, SDK 1.7.0). **Steps 2 and 3 done 2026-11-10** (the loop; the panel: Clips Docs written 2026-11-10 (docs branch feature/0.11.4-assistant, to merge at the release, then npm run docs:manual). | Assistant tab, the start screen, Cmd/Ctrl+L, Undo all of it, Preview, tokens, Stop); step 4 (Anthropic) done within step 1. Left: the docs (AI assistants page: the assistant in biomovies, its settings, the keychain question), the user's tests, then release 0.11.4. | 0.12.0 | `## 9.` |
| 9 | **LLM assistant in the app.** Phase 0: a command layer in the renderer (createProject, describeStructure, describeTimeline, addClip, setRepresentation, addTransition, addFadeIn/Out, addCaption, frameSelection, orbit, zoom, setTrajectory, screenshot) calling the editor's own functions, each validated, JSON-schema definitions, an optional `structure` argument from the start; scripts of commands build movies (and become item 8's regression tests). Phase 1: assistant panel, Anthropic Messages API in the main process, the API key in `safeStorage` (or an OpenAI-compatible local model). Phase 2: screenshots for self-checks. Phase 3: MCP adapter, **now first** (the Claude Code connection, 2026-10-28). | 0.10.0 | `## 9.` |
| 7 | **Updates** (now 0.11.0). **Done** 2026-11-03 on `feature/0.11.0-templates` (tested, committed): the public API, Check for Updates..., the update window with download and Quit and install, the status bar pill; `.env` deleted by the user. In-app check of the GitHub releases (public API, no token), download the asset, open it, quit; no macOS auto-update without an Apple Developer ID. Also: revoke the GitHub token in `.env` (used by `main-process/updates.js`). | 0.11.0 | `## 7.` and "Separate finding (security)" |
| 8 | **Several structures per project.** Data-model refactor (per-structure rows, `structureId` on entities, one Mol* model per structure), project JSON v1.0 with a one-way migration from 0.x. The largest item. | 1.0.0 | `## 8.` (and its brainstorm) |
| 13 | **Project file v1:** an own container, as light as possible. | 1.0.0 | `## 13.` |
| 14 | **Descriptions with several structures** (description tracks recommended). | 1.x | `## 14.` |
| 12 | **VR player:** the movie played live in a headset (WebXR, Mol*'s xr-manager). | 1.x | `## 12.` |
| 21 | **Copies of a biological assembly.** Option 2 built (2026-10-30, tested, committed): a PDB entry as deposited by default, the start screen's "Biological assembly" box, createProject `assembly`, describeEntry (Claude asks when the two differ), describeStructure says the copies. Then option B (2026-11-03): labels and distances keep their copy (`145:A.SG/0@ASM_2`), which fixes the label / distance bug; a selection naming a copy (option 1) not built. | 0.10.0 | `## 21.` |
| 20 | ~~**Fades inside the clips**~~, as the descriptions' (proposal written 2026-10-22). **Discarded** by the user 2026-11-12. | discarded | `## 20.` |

## Open checks and known issues
- Labels and distances on a structure with several copies: fixed 2026-11-03 (they keep their copy; old ones take the
  first), checked in node on 6LU7, to be tested in the app (roadmap `## 21.`).
- Item 11: 3D videos not yet watched on a VR headset (anaglyph checked; no 3D TV at hand).
- Item 5: the warning for a trajectory with the same atom count but another system is untested (roadmap "TODO").
- From the Mol* migration (2026-10-09, may be stale; check before relying on them): the "Show interactions" overlay does
  not fade when two clips differ only in that switch; free-running trajectory playback (without fitting the clip) is not
  supported; the `keepHaze` transition mode is untested.

## Recent work worth knowing (0.9.0)
- 3D videos: `src/modules/videos/stereo.js`, `useExport.js` (eyes rendered by the export's image pass).
- Descriptions: `src/modules/captions/` — `captionAnimation.js` (place, size, opacity per keyframe, easing, split / join),
  `captionEffects.js` (appear / disappear effects), `captionDom.js` (the stage), `useCaptions.js`; placed by CSS
  variables (`main.css` `.caption`); the export draws them from the same state.
