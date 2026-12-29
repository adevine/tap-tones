# Tap Tones app for violin makers - project guide for Claude

Tap Tones is a static website app, hosted on Github Pages, which allows a user to check for different tap tone frequencies of free plates for Mode 1, Mode 2 and Mode 5 resonances.

**Read the relevant section of [CLAUDE-DECISIONS.md](CLAUDE-DECISIONS.md) before changing how any of these work:** what is measured, finding the frequency, or the look of the page.

## Structure of the project and architectural principles

- Project is hosted at git@github.com:adevine/tap-tones.git
- Project is deployed through Github Pages. Every commit and push to main results in a new deployment. A sister repo, adevine.github.io, is the root project for the Github Pages account. Note that project uses a CNAME of www.alexdevine.com, so when this repo is deployed it becomes accessible at https://www.alexdevine.com/tap-tones.
- There are sister projects practice-log, practice-roulette, violin-tuner and call-and-response (and potentially others as they are added). The general structure, style themes and layout should match the sister projects.
- It only contains static content. index.html holds the page, its styles and its script, which should be simple, easy-to-read HTML, basic Javascript and CSS. The sound has its own script files: microphone.js, spectrum-analysis.js, spectrum-graph.js, and (from step 3, see Status) tap-analysis.js. At some point a manifest.webmanifest and service-worker.js make it installable as an app. Since this app will need to display sound analysis graphs, it will also likely need to make use of canvas, but am open to approaches here.

## Principles

- Again, simple, static structure. HTML content is 4-spaced indented, with appropriate comments.
- **The code must be easy for humans to read, and descriptive names matter most for that.** This goes for functions, their arguments, globals and constants. Someone who sees only a call, without the function's comment or the code around it, should be able to tell what it does and to what.
    - If something is saved or loaded, say where: localStorage, IndexedDB, file, etc. So not `save`, but `saveToLocalStorage`.
    - Say which thing or part of the page it's about. `showTime` could be any time, and `startPage` doesn't say what happens. The same goes for arguments: `clickedButton` instead of `button`, or `routineId` instead of `id`, if it isn't obvious.
    - Keep a balance: about 2 to 5 words are usually enough. Leave out what adds nothing, and explain the details in the comment.
    - Short names are fine where the context is always visible: the functions of an object, as in `googleDrive.findFiles()`, and variables that are only used within a few lines.
    - A name that was clear can become too generic when something similar is added, e.g. a second place for saving. Rename the old one then too.
- No build step. Pushing to Github alone is enough to trigger a deploy.
- No new dependencies, frameworks or services without asking first. However, since we are doing some relativelyl complicated sound analysis here, we may need some helper dependencies.
- Tests are in the `tests` folder, and use only Node's built-in test runner and Chrome (and potentially Safari, too). Run them all with `node --test` after every change to index.html or any of the scripts, and add tests for new features. See tests/README.md.
- `scratch` is the folder we use for experiments, brainstorming and tests. It is in .gitignore.
- No special dashes anywhere (i.e. endash or emdash). Just use hyphens instead.
- Files that shouldn't be on the website (tests and these notes) are listed in `_config.yml`.
- Browser storage is shared with the sister apps. localStorage, IndexedDB and the Cache API belong to the whole origin (https://www.alexdevine.com), not to a path, so /violin-tuner/, /practice-roulette/ and /call-and-response/, etc. see the same data. Therefore, if we end up using storage:
    - Prefix all NEW storage names with `tapTones`, e.g. a localStorage key `tapTones.someKey`.
    - Never clear storage wholesale (e.g. `localStorage.clear()`), as that would delete the other apps' data too.

## Status

Keep this section short: only what is in progress, and ideas for later. The plan for a larger feature gets its own file while it's being built (`CLAUDE-PLAN-<feature>.md`, also listed in `_config.yml`). When it's finished, move the decisions worth keeping to CLAUDE-DECISIONS.md, without the steps and commits, and delete the plan.

In progress: rebuilding the finished app in three steps, so that each can be reviewed by itself. Commit b3aa80f has the finished version, and step 3 should end up working the same. Every step is one commit, and nothing is pushed until step 3 is done. CLAUDE-DECISIONS.md already describes the finished version. Tests for later steps are commented out until then.

1. The page and its layout, with a start button that only pretends, and "TODO" for the graph. Done.
2. The microphone, and showing the spectrum in the graph. Done. The graph moves live while listening, only shows the frequencies around the current mode, and can fill the browser tab, which the finished version didn't have. In step 3 it should freeze at each tap.
3. Finding taps, and the frequency of the mode in them.

Ideas for later:

- Checking the analysis with recordings of real plates (nothing has been tested on one yet), and using them in the tests.
- To confirm at violin making school: the back plate's targets, which may be about a whole step above the front plate's (roughly 101, 168 and 393 Hz), and whether the hold and tap positions match what is taught there.
- Saving the tap tones of each plate, e.g. with its weight and stage, to follow it while it's being thinned.
- Viola and cello.
- Installing the page as an app (manifest.webmanifest, service-worker.js and icons), as in the sister apps.