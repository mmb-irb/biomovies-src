# Scripts of the editor's commands

Each file here is a script of the editor's commands (roadmap item 9, `src/modules/commands/`), run from
**Assistant > Run Script...** on the start screen or in the editor. The format:

```json
{
    "biomoviesScript": 1,
    "title": "...",
    "commands": [
        { "name": "describeTimeline" },
        { "name": "addClip", "input": { "duration": 3, "copy": true } }
    ]
}
```

- The commands, what they do and what they take: `src/modules/commands/definitions.js` (also in the DevTools console:
  `biomovies.commands`; a single command: `biomovies.run('describeTimeline')`).
- A script stops at its first error. Its changes make one undo step.
- Its results are written next to it, as `<script>.results.json`, and its screenshots as
  `<script>.screenshot-<n>.png` (`n`: the command's number). In the console, a screenshot is shown there.
- A script that starts with `createProject` runs on the start screen: the project is created and opened, and the
  commands after it act on it (its undo step goes back to the new project). All the scripts here do, except
  `describe.json`, which describes the project open in the editor, and `undo.json`, which adds two clips to it.
- Structures come from `tests/files` (paths relative to the script), so the scripts need no network. They are meant to
  become the regression tests of roadmap item 8: the same script must give the same project before and after it.

## The scripts

- Tests of the commands, one group each: `timeline.json`, `representations.json`, `camera.json`,
  `descriptions.json`, `trajectory.json`, `scene.json`, `project.json`, `project-trajectory.json` (each says what it
  should give in its `description`).
- `preview.json`: the check of a movie (roadmap item 9, part 2): a movie with two planted flaws (a title over the
  protein, a close-up zoomed in until it is cut), previewMovie with each clip's focus listing them, the corrections,
  previewMovie again with none left.
- `assembly.json`: a PDB entry as deposited or as its biological assembly (roadmap item 21): describeEntry on 1HSG
  (the same), 1AKE (the assembly leaves out chain B) and 6LU7 (two copies), then 6LU7 made as its assembly, with its
  copies said by describeStructure and seen in a picture. Needs the network.
- `labels.json`: labels and measurements (roadmap item 9, part 3): on `2ci2.pdb`, a label on a residue (its atom
  nearest the centre) and on an atom, a distance between two residues (their closest atoms), an angle, changed,
  listed, removed, carried into a copied clip and faded by a transition; it ends on purpose with an angle given a
  residue (an error).
- `undo.json`: on the project open in the editor, two copies of its last clip added at the end: to check that the
  undo of a script puts the cursor back where it was before it (and redo where it ended).
- `examples/`: short complete movies, each made by one script, with pictures to check them (what the assistant of
  roadmap item 9 should be able to make from a request):
  - `mpro-n3.json`: the main protease of SARS-CoV-2 and the inhibitor N3 (`test.pdb`): the whole protein under a
    title that rises, a flight to N3 in its pocket, its interactions, a fade out (17.7 s);
  - `ci2.json`: chymotrypsin inhibitor 2 (`2ci2.pdb`): the inhibitor, then its reactive loop (10.8 s);
  - `protein-trajectory.json`: a small protein and its trajectory (`top.pdb`, `traj.netcdf`), played forwards and
    back (6.6 s).
- The ready-made templates (roadmap item 27) are in `src/templates/` (inside the app; Run Script runs them too, on a
  project just created, as they need no createProject):
  - `structure.json`: an overview, a close-up of the ligands, the whole again, a fade out (about 18 s); its ligand
    commands have `"needs": "ligand"` and are skipped on a structure without ligands (about 10 s then);
  - `trajectory.json`: a still overview, the trajectory played in at most 5 s (`"maxDuration": 5` chooses the step), an
    ending played backwards, a fade out.
