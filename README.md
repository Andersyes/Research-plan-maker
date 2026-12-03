# Research Tree

A tool for planning and following a research project as a tree of hypotheses.

- Each card is a **hypothesis** (H) with the **test** (T) that will decide it.
- A test has three possible outcomes: **supported**, **refuted** or **inconclusive**. Each outcome opens a branch for the next hypothesis.
- When a test is done, the card takes the colour of its outcome and you write the **conclusion** (C).
- The path your results actually took is written out as the **research story**: what you learned, how you got there, what is open now. It can be copied or downloaded as Markdown, or printed to PDF.
- **History** compares the plan as it was (a snapshot) with what actually happened.

## Running it

### In a browser

Open `app/index.html`. There is nothing to install, no server and no account, and it works offline.

Plans are saved as `.research.json` files wherever you choose: a project folder, a shared drive, a git repository.

- **Chrome and Edge:** Save writes back to the file you opened. After a reload, the app still knows which file it was; the first Save asks the browser for permission again.
- **Firefox and Safari:** Open reads a file you pick, and Save downloads a new copy each time.

The current plan is also kept as a draft in the browser, so closing the tab does not lose work. The file is still the real copy.

To try it, click **Example** in the toolbar, or open `examples/greenhouse.research.json`.

### As a desktop app

The same app in its own window ([Tauri](https://tauri.app)), with native open and save dialogs. Save writes back to the file on every system, the last file is remembered, and exports are saved where you choose.

It needs [Rust](https://www.rust-lang.org/tools/install) and Node.js. Then, in this folder:

```bash
npm install
```

```bash
npm run desktop
```

`npm run desktop:build` makes an installable app (`.app`/`.dmg` on macOS, `.msi` on Windows, `.deb`/`.AppImage` on Linux) in `src-tauri/target/release/bundle/`.

## Using it

| Do this | How |
| --- | --- |
| Write the research question | Click the **RQ** card |
| Add a hypothesis | Click an empty branch (`✓ If supported → next hypothesis`), or **Next hypotheses** in the side panel |
| Add an alternative first hypothesis | **Add an alternative hypothesis** under the RQ |
| Say how likely you think it is | **Confidence before testing**: a slider from 0 to 100 % |
| Lock a prediction before the test | **🔒 Lock prediction**: the test, prediction, criteria and confidence are frozen with the date. **Amend…** unlocks them, and the reason and old prediction are kept |
| Record a result | **Outcome**: supported, refuted or inconclusive |
| Say a hypothesis also follows from another result | **Follows from** → pick the hypothesis and the outcome → **Add**. Drawn as a dashed line |
| Comment | **Comments**, on a hypothesis or on the whole plan. Comments are signed with your name and can be resolved |
| Take a snapshot of the plan | **History** → name it → **Take a snapshot** |
| Compare the plan with what happened | **History** → pick a snapshot |
| Export the tree as an image | **SVG** or **PNG** at the bottom left of the tree |
| Hide a branch | The **−** button on a card |
| Move around | Drag the background; scroll to pan; ⌘/Ctrl + scroll (or pinch) to zoom; **Fit** |
| Undo, redo | ⌘Z, ⇧⌘Z (outside text fields) |
| Open, save, save as | ⌘O, ⌘S, ⇧⌘S |

### Numbering

IDs follow the path through the tree, so you can tell where a hypothesis sits from its ID:

- `H1`, `H2` are alternative first hypotheses.
- `H1.1` follows if H1 is supported, `H1.2` if it is refuted, `H1.3` if it is inconclusive.
- Two hypotheses on the same outcome get letters: `H1.2.1a`, `H1.2.1b`.
- The test and conclusion of `H1.2` are `T1.2` and `C1.2`.

IDs are computed, not stored, so they stay right when you add or delete hypotheses. A hypothesis with several parents is numbered from its first one (its main parent); the others are listed on the card ("also after H2 ✗").

### Colours

Grey: planned. Blue: running. Green: supported. Red: refuted. Amber: inconclusive. Struck-through grey: abandoned. Cards on a branch that the results did not take are faded. The label above each column shows how many hypotheses at that level have a result.

### Several parents

Sometimes two lines of inquiry lead to the same hypothesis, for example "if the emitters are not clogged, *or* if the nitrogen is low, check for leaching". Add the second parent under **Follows from**. A hypothesis is on the path as soon as any of its parents' results leads to it, and the story says which ones did ("Because H1 was refuted and H2 was supported"). Links that would make a loop are refused. Deleting a hypothesis keeps the follow-ups that are also linked from elsewhere: they move under that other parent.

### Confidence

The confidence is how likely you think the hypothesis is before testing it. It is locked with the prediction. The research story compares confidence with results ("Confident (70 % or more): 3 of 4 supported"), which shows over time whether your hunches are well calibrated.

### Working with a supervisor or co-authors

Comments are stored in the plan file, so they travel with it: share the file (by email, a shared drive, git), and each person comments under their own name. Mark a comment **Resolve** once it is dealt with. The plan panel lists the open comments on all hypotheses.

If the file is changed outside the app while you have it open, for example by a co-author in a shared folder, the app says so when you come back to it and offers to reload it. If you save over a newer version, it asks first.

### Snapshots and History

A snapshot keeps the plan as it is now: hypotheses, tests, predictions, confidence, results. Take one when you commit to a plan, such as a proposal or a committee meeting. **History** then lists what changed since: new results, hypotheses added, changed (with the old and new text), moved and removed. The comparison can be copied as Markdown, for a progress report.

### Exporting the tree

**SVG** gives an image you can resize without losing quality, for slides (PowerPoint, Keynote) or editing (Inkscape, Illustrator). **PNG** gives a high-resolution picture. Both use the light colours, leave out the empty-branch placeholders, and show the title, the research question and a legend.

## File format

A plan is one JSON file (`"format": "research-tree"`, `"version": 2`). Files from version 1 open without changes.

```jsonc
{
  "format": "research-tree",
  "version": 2,
  "title": "…",
  "question": "…",          // the research question
  "context": "…",
  "createdAt": "…", "updatedAt": "…",
  "seq": 6,                 // creation counter, used for ordering
  "comments": [ { "id": "…", "author": "…", "at": "…", "text": "…", "resolved": false } ],  // on the whole plan
  "snapshots": [ { "id": "…", "name": "Thesis proposal", "at": "…",
                   "data": { "title": "…", "question": "…", "context": "…", "nodes": { … } } } ],
  "nodes": {
    "h3-k2x9": {
      "id": "h3-k2x9",
      "parentId": "h1-a8f0",  // main parent; null for a first-level hypothesis
      "branch": "refuted",    // which outcome of the main parent leads here
      "links": [ { "from": "h2-x0c1", "branch": "supported" } ],  // other parents
      "seq": 3,
      "hypothesis": "…",
      "confidence": 70,       // 0–100, or null
      "test": {
        "method": "…", "prediction": "…",
        "supportedIf": "…", "refutedIf": "…", "estimate": "…",
        "lockedAt": "2026-09-10T09:05:00.000Z",   // null until locked
        "amendments": [ { "at": "…", "reason": "…", "previous": { … } } ]
      },
      "status": "planned | running | done | abandoned",
      "outcome": "supported | refuted | inconclusive | null",
      "conclusion": "…", "concludedAt": "…",
      "evidence": [ { "label": "…", "url": "link, DOI or file path" } ],
      "notes": "…",
      "comments": [ … ],
      "collapsed": false,
      "createdAt": "…"
    }
  }
}
```

Hypotheses are stored flat, each pointing to its parents, so files stay easy to read and to compare in git. A file edited by hand still opens: missing fields are filled in, and broken parents, loops and links are repaired.

## Code

Plain HTML, CSS and JavaScript, with no dependencies and no build step. The desktop app wraps the same `app/` folder.

| File | Role |
| --- | --- |
| `app/index.html` | The page |
| `app/css/style.css` | Styles, light and dark, print |
| `app/js/model.js` | Data model: IDs, outcomes, parents and links, path state, comments, snapshots and comparison, loading and repairing files |
| `app/js/tree.js` | Tree view: layout, edges, pan and zoom |
| `app/js/panel.js` | Side panel editor |
| `app/js/story.js` | Research story, as HTML and Markdown |
| `app/js/history.js` | Snapshots and the comparison with now |
| `app/js/export.js` | The tree as SVG and PNG |
| `app/js/files.js` | Open, save, remember the file, notice outside changes: desktop, Chrome/Edge, other browsers |
| `app/js/ui.js` | Dialogs and the commenter's name |
| `app/js/example.js` | The example plan |
| `app/js/app.js` | State, undo, draft autosave, shortcuts |
| `src-tauri/` | The desktop app: window, dialogs and file access (`tauri.conf.json`, `capabilities/default.json`) |
