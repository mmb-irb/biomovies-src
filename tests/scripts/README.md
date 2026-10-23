# Scripts of the editor's commands

Each file here is a script of the editor's commands (roadmap item 9, `src/modules/commands/`), run from
**Debugging > Run Script...** on the start screen or in the editor. The format:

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
- Its results are written next to it, as `<script>.results.json`.
- Structures come from `tests/files` (paths relative to the script), so the scripts need no network. They are meant to
  become the regression tests of roadmap item 8: the same script must give the same project before and after it.
