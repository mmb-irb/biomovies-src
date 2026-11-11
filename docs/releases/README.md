# Release notes

The text of each GitHub release of biomovies (github.com/mmb-irb/biomovies-app/releases), one file per version
(`vX.Y.Z.md`), pasted as the release's description. `CHANGELOG.md` keeps the detailed record; these are the short,
user-facing version of it.

## Style (decided 2026-10-21)

- **Release title** (on GitHub): `biomovies vX.Y.Z`. While the version is 0.x, the release is marked as a pre-release
  and called a *Beta release* (from 0.11.4; an *Alpha release* before it).
- **First line**, no heading (the release title is already one):
  `**Beta release** — <what the release is about, in one sentence>. Please report anything that goes wrong.`
  A bug-fix release says `bug fixes for X.Y.Z`.
- **Sections**, in this order, only those with something in them: `### New`, `### Changed`, `### Fixed`, `### Notes`.
- **Bullets** with `-`. In *New* and *Changed*, each bullet starts with a bold lead-in: `- **Feature name:** what it
  does.` In *Fixed*, a plain sentence saying what went wrong (past tense).
- Menu paths, buttons and other names in the app in *italics* (*Project > Load Trajectory*, *Explore*). `Mol\*` with
  the star escaped.
- **Only what users notice:** a feature, a visible change, a bug they could have met in a previous release. No small
  tweaks (tooltips, hints, sizes, wording), no internal changes, no fixes of things that never reached a release, no
  keyboard shortcuts unless they are the point.
- **Notes**, always: project compatibility, then
  - `Projects created with versions older than 0.6.0 are not supported.`
  - the systems, while true: `macOS Apple silicon (arm64), Windows (x64) and Linux (x64, .deb).`
  - the first launch, word for word, while the app is not signed (updated 2026-11-10: right-click > *Open* no longer
    works from macOS 15):
    `The app is not signed with a paid certificate, so the first time your computer asks you to confirm: on macOS, open
    it, click *Done*, then *System Settings > Privacy & Security > Open Anyway* (on macOS 12 to 14: right-click the app
    and choose *Open*); on Windows, click *More info* and then *Run anyway*; on Linux, open the .deb file and click
    *Install*. Step by step: [Installation](https://biomovies-documentation.readthedocs.io/en/latest/installation.html).`
  - and anything specific to the release.
- **Last line**: the release date, `[DD/MM/YYYY]`.
