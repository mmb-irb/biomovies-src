# Changelog

All notable changes to biomovies. Versions follow the policy in `docs/plans/enhancements-roadmap.md` ("Versioning policy"):
PATCH = fixes and UI, no project-file change; MINOR = features, project-file changes only additive or migrated (every 0.x
from 0.6.0 stays compatible); MAJOR = breaking project-file change, with a one-way migration.

## [0.6.1] - 2026-10-16

### Fixed
- A keyframe dragged alone kept its old time internally when another keyframe had been selected before: nothing shown
  on the stage at that keyframe, errors when editing its representations. Projects saved with the problem are repaired
  when opened.
- A trajectory clip could show its last frame for one frame when the cursor entered it (in playback and in videos).

## [0.6.0] - 2026-10-15

First release on the Mol* (Molstar) viewer. Baseline of the project file format: projects from versions older than 0.6.0
are not supported.

### Changed
- 3D viewer migrated from NGL to Mol* (representations, measurements, labels, captions, transitions and fades,
  trajectories, camera, video export); NGL removed.
- Start screen inside the editor window (new / open / recent projects, help), instead of a separate home page.
- Opening a project whose version is newer than the app's warns; unsupported older versions are refused.
- The timeline can be made much taller; a corner handle resizes stage, representations and timeline at once.

### Added
- New project from a PDB code (downloaded from the PDBe).
- New project from an MDposit simulation, and Project > Load Trajectory from MDposit (frames, replica and atom
  selection; estimated download size).
- Project > Load Trajectory / Remove Trajectory for an open project, with a topology/trajectory consistency check.
- Keyframe glyphs for transitions and fades in the timeline.
- Timeline: multiple selection and dragging of keyframes, multiple removal, keyboard shortcuts; "Associate transition
  to clip" checks; Align keyframes works with fades.
- Recent projects list; release check once per session.

### Fixed
- Many fixes found during the migration (see `docs/plans/melodic-frolicking-naur.md`), among them: projects zipped with
  Finder, closing a project while playing, editing after undo/redo, video preview quality, template camera fitting,
  measurements/labels of trajectory projects not redrawn on reopening, fit-to-trajectory growing a clip over a fade.
