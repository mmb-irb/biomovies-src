# Changelog

All notable changes to biomovies. Versions follow the policy in `docs/plans/enhancements-roadmap.md` ("Versioning policy"):
PATCH = fixes and UI, no project-file change; MINOR = features, project-file changes only additive or migrated (every 0.x
from 0.6.0 stays compatible); MAJOR = breaking project-file change, with a one-way migration.

## [0.7.0] - 2026-10-19

New way of making videos. No change to the project file: projects open in 0.6.x and 0.7.0 alike.

### Added
- Create Video (New Preview / New Movie / New GIF) opens an export window inside the editor: size (720p, Full HD, QHD
  and 4K for videos; 480 to 1024 px wide for GIFs, all 16:9), frame rate and quality, a live preview of the frames
  being made, progress and time left, Cancel, then a player and Save. Quitting during an export asks first.
- Videos are made frame by frame, off screen, at the chosen size: the result no longer depends on the window, the
  screen or the computer's speed (no more dropped frames), and no temporary image files are written.
- The video frame tool (formerly letterboxing) darkens the sides of the stage that a video leaves out; videos keep
  the full height of the stage whatever its shape.
- Timeline: new clip and cloned clip before the selected one (when there is room), from the New button and the
  Timeline menu.
- Timeline: align all the selected keyframes with the first one, the last one or the one under the cursor.
- Timeline: smoother Ctrl/⌘ + wheel zoom that keeps the time under the pointer in place; trackpad pinch zoom;
  sideways swipe scrolls the timeline.
- Status bar: hints for multiple selection (Shift + click), dragging a selection and zooming the timeline.

### Changed
- The recorder windows (screen recording for Preview and GIF, PNG files joined by ffmpeg for HD) are gone; the app
  no longer needs screen-recording permission and is about 55 MB smaller.

### Fixed
- Switching between the dark and light themes reset the timeline zoom.
- The stage hint described the mouse controls when a whole clip or several keyframes were selected (the stage only
  responds to a single clip keyframe).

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
