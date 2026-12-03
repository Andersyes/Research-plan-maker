# Research Tree

A tool for planning and following a research project as a tree of hypotheses.

- Each card is a **hypothesis** (H) with the **test** (T) that will decide it.
- A test has three possible outcomes: **supported**, **refuted** or **inconclusive**. Each outcome opens a branch for the next hypothesis.
- When a test is done, the card takes the colour of its outcome and you write the **conclusion** (C).
- The path your results actually took is written out as the **research story**: what you learned, how you got there, what is open now. It can be copied or downloaded as Markdown, or printed to PDF.

## Running it

Open `index.html` in a browser. There is nothing to install, no server and no account, and it works offline.

Plans are saved as `.research.json` files wherever you choose: a project folder, a shared drive, a git repository.

- **Chrome and Edge:** Save writes back to the file you opened.
- **Firefox and Safari:** Open reads a file you pick, and Save downloads a new copy each time.

The current plan is also kept as a draft in the browser, so closing the tab does not lose work. The file is still the real copy.

To try it, click **Example** in the toolbar, or open `examples/greenhouse.research.json`.

## Using it

| Do this | How |
| --- | --- |
| Write the research question | Click the **RQ** card |
| Add a hypothesis | Click an empty branch (`✓ If supported → next hypothesis`), or **Next hypotheses** in the side panel |
| Add an alternative first hypothesis | **Add an alternative hypothesis** under the RQ |
| Lock a prediction before the test | **🔒 Lock prediction**: the test, prediction and criteria are frozen with the date. **Amend…** unlocks them, and the reason and old prediction are kept |
| Record a result | **Outcome**: supported, refuted or inconclusive |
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

IDs are computed, not stored, so they stay right when you add or delete hypotheses.

### Colours

Grey: planned. Blue: running. Green: supported. Red: refuted. Amber: inconclusive. Struck-through grey: abandoned. Cards on a branch that the results did not take are faded. The label above each column shows how many hypotheses at that level have a result.

## File format

A plan is one JSON file (`"format": "research-tree"`, `"version": 1`):

```jsonc
{
  "format": "research-tree",
  "version": 1,
  "title": "…",
  "question": "…",          // the research question
  "context": "…",
  "createdAt": "…", "updatedAt": "…",
  "seq": 6,                 // creation counter, used for ordering
  "nodes": {
    "h3-k2x9": {
      "id": "h3-k2x9",
      "parentId": "h1-a8f0",  // null for a first-level hypothesis
      "branch": "refuted",    // which outcome of the parent leads here
      "seq": 3,
      "hypothesis": "…",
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
      "collapsed": false,
      "createdAt": "…"
    }
  }
}
```

Hypotheses are stored flat, each pointing to its parent, so files stay easy to read and to compare in git. A file edited by hand still opens: missing fields are filled in and broken links are repaired.

## Code

Plain HTML, CSS and JavaScript, with no dependencies and no build step.

| File | Role |
| --- | --- |
| `index.html` | The page |
| `css/style.css` | Styles, light and dark, print |
| `js/model.js` | Data model: IDs, outcomes, path state, loading and repairing files |
| `js/tree.js` | Tree view: layout, edges, pan and zoom |
| `js/panel.js` | Side panel editor |
| `js/story.js` | Research story, as HTML and Markdown |
| `js/files.js` | Open, save, download |
| `js/example.js` | The example plan |
| `js/app.js` | State, undo, draft autosave, shortcuts |

## Not built yet

- Export the tree as an image (SVG or PNG) for slides
- Snapshots of the plan, to compare the plan with what happened
- One hypothesis with several parents (a graph instead of a tree)
- A confidence level per hypothesis
- Remember the open file after a reload (Chrome and Edge)
- Comments for supervisors and co-authors
- A desktop version (Tauri) that can write files in every browser engine
