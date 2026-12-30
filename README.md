# Research Tree

A tool for planning and following a research project as a tree of hypotheses. One file is one project: your PhD, your postdoc, a contract.

- A project holds one or more **research questions** (RQ), which can be grouped into **studies** or **papers**.
- Each card is a **hypothesis** (H) with the **test** (T) that will decide it.
- A test has three possible outcomes: **supported**, **refuted** or **inconclusive**. Each outcome opens a branch for the next hypothesis.
- When a test is done, the card takes the colour of its outcome and you write the **conclusion** (C). The conclusion can also be drawn as a **box of its own** between the hypothesis and the next ones, so they clearly follow from what the test showed.
- The path your results actually took is written out as the **research story**: what you learned, how you got there, what is open now. It can be copied or downloaded as Markdown, or printed to PDF.
- **History** compares the plan as it was (a snapshot) with what actually happened.
- Some pathways end with a definitive answer to the research question: a hypothesis at the end of a branch can be turned into a **final conclusion** (■), which ends the pathway there.
- At the end of each research question's tree, a **recap** lists what its tests found: the final conclusions the results have reached first, then each result and its conclusion, in tree order. In the Classic look, a bar closes it, and its head turns dark once there are results to read.
- The **Calendar** shows when each test runs and the other events of the plan (tasks, writing, presentations, meetings, deadlines), as a month or as a timeline with the links between them, for the whole project or only the studies and questions you choose.

## Running it

### In a browser

Open `app/index.html`. There is nothing to install, no server and no account, and it works offline. Once a day, it asks GitHub whether a newer version is out (see [New versions](#new-versions)).

Projects are saved as `.research.json` files wherever you choose: a project folder, a shared drive, a git repository.

- **Chrome and Edge:** Save writes back to the file you opened, and **Autosave** (on by default) saves it two seconds after each change. After a reload the app still knows which file it was; the first Save asks the browser for permission again.
- **Firefox and Safari:** Open reads a file you pick, and Save downloads a new copy each time (no Autosave).

The first time it opens, a welcome offers a **guided tour**: the greenhouse example grows in a few short steps, from the question to the story it tells, to show the logic of a research tree: hypotheses and tests, plots as proofs, papers and studies, the Simple and Full views, the exports. **Example → Guided tour** brings it back at any time; your own project is set aside meanwhile and comes back as it was.

To try it, click **Example** in the toolbar and pick one, or open a file from `examples/`:

- **Slow tomatoes in greenhouse B** (`greenhouse.research.json`): a short horticulture project with a paper and a study, small enough to see how everything works.
- **Aerosol effects on marine stratocumulus** (`aerosol-clouds.research.json`): a PhD plan on aerosol–cloud–radiation interactions, with satellite analyses, ship tracks and large-eddy simulations, conclusion boxes, final conclusions, requirements, plots, a calendar of papers and talks, and a snapshot of the thesis proposal. Its numbers are made up.

You can also drop a plan file on the window to open it.

### As a desktop app

The same app in its own window, for **macOS** (Apple silicon and Intel), **Windows** and **Linux**, with native open and save dialogs, Autosave on every system, and a check when you close the window with unsaved changes.

**Download:** the installers are on the repository's [Releases](../../releases) page:

| System | File |
| --- | --- |
| macOS, Apple silicon (M1 and later) | `Research.Tree_…_aarch64.dmg` |
| macOS, Intel | `Research.Tree_…_x64.dmg` |
| Windows | `Research.Tree_…_x64-setup.exe` or `.msi` |
| Linux | `.AppImage` (any distribution), `.deb` (Debian, Ubuntu), `.rpm` (Fedora) |

The apps are not signed with a paid developer certificate yet, so the first launch needs one extra step:

- **macOS:** right-click the app, choose **Open**, then **Open** again. If macOS says the app is damaged, run `xattr -cr "/Applications/Research Tree.app"` in Terminal once.
- **Windows:** in the blue SmartScreen window, click **More info**, then **Run anyway**.
- **Linux (AppImage):** make it executable (`chmod +x Research.Tree_*.AppImage`), then run it.

**Making a release:** the installers are built by GitHub Actions (`.github/workflows/desktop.yml`) on macOS, Windows and Linux machines. Bump the version in `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` and `app/js/update.js` (the build stops if they differ), then push a tag:

```bash
git tag v0.3.0
```

```bash
git push origin v0.3.0
```

The workflow can also be run by hand from the Actions tab. It makes a draft release with every installer attached; check it, then publish it.

**Building it yourself:** it needs [Rust](https://www.rust-lang.org/tools/install) and Node.js (on Linux, also the [WebKitGTK libraries](https://v2.tauri.app/start/prerequisites/#linux)). Then, in this folder:

```bash
npm install
```

```bash
npm run desktop
```

`npm run desktop:build` makes the installers for the system you are on in `src-tauri/target/release/bundle/`.

### New versions

When a newer version of Research Tree is published, a notice under the top bar says so, with **What’s new and download** (the release page, in your browser), **Skip this version**, and **✕** (remind me in a week). Your projects open in the new version as they are.

To know, the app asks GitHub for the latest published release when it opens, once a day at most. It is one plain request, like opening a web page: nothing about you or your projects is sent, and GitHub sees only what any web page sees (your computer's address). Offline, nothing is shown, and it tries again later.

Click **Research Tree** (top left) to see your version, check now, open the list of all versions, or turn the daily check off (the app then never goes online by itself).

## Saving and sharing

**The file is the real copy.** A project is one `.research.json` file: plain text, readable, small, and fine in git, Dropbox, OneDrive, Google Drive or an email attachment. File names made from the title use only letters, digits and dashes, so they work on every system.

**Saving is safe.** The new version is written next to the old one, read back and checked, and only then replaces it. A save that fails (a full disk, a lost network drive) leaves the old file whole, and says so. If the file was moved or deleted, Save asks where to put it.

**Nothing is lost between saves.** After every change, a draft of the plan is kept on this computer, and it comes back the next time you open Research Tree if it was not saved.

**Saved versions.** Each time a plan is opened or saved, a copy is kept on this computer (the last 30 of each file, every 10 minutes at most while Autosave runs). **History → Saved versions on this computer** lists them: open one as a copy, or download it. This is how you get back a version after a bad save, a co-author's overwrite or a damaged file.

**Co-authors.** Before saving, the app checks that nobody changed the file since you opened it. If someone did, it asks before replacing their version, and Autosave pauses until you decide. When you come back to the window, it tells you if the file changed and offers to reload it (your version is kept in Saved versions).

**Share page.** Makes one `.html` file of the plan: the tree and the research story, readable in any web browser on any device, with nothing to install. Send it to a supervisor, a committee or a co-author. The page also carries the whole plan, so Research Tree opens it (Open…, or drop it on the window) to edit or comment; saving then makes a new `.research.json` file.

## Using it

| Do this | How |
| --- | --- |
| See what the app is for | **Example → Guided tour**: a few short steps on a small study |
| Write the research question | Click the **RQ** card |
| Keep only the essentials on screen | **Simple** at the top (next to the tabs); **Full** brings everything back. See [Simple and Full](#simple-and-full) |
| Add a hypothesis | Click an empty branch (`✓ If supported → next hypothesis`), or **Next hypotheses** in the side panel |
| See what a research question has found | The **recap** box at the end of its tree lists each result with its conclusion, and how many hypotheses are tested. It updates by itself; write the conclusions in each hypothesis. Click it to open the question |
| Put a conclusion between two hypotheses | Point at a hypothesis and click **+ C1** on the side its follow-ups leave from, or **+ Show as a box in the tree** under Conclusion in the side panel. The box shows the outcome and the conclusion; click it to write the conclusion, ✕ to take the box away (the conclusion stays with the hypothesis) |
| End a pathway with an answer to the question | Select a hypothesis at the end of a branch → **■ Make it a final conclusion** (under Next hypotheses). Its text becomes the conclusion; write the answer it gives. **Turn back into a hypothesis** brings back its hypothesis, test and result. See [Final conclusions](#final-conclusions) |
| Add an alternative first hypothesis | **Add an alternative hypothesis** under the RQ |
| Study several research questions at once | **Add a parallel research question**, under the last tree or in the project panel. Each question has its own tree |
| Group questions into a study or a paper | **+ Study** or **+ Paper** in the project panel (click the background of the tree). The first one takes the questions already there. See [Studies and papers](#studies-and-papers) |
| Move a question to another study or paper | **Part of**, under the question in the project panel |
| Change how the app looks | **Theme** at the top: the normal look, or one of five themes. See [Themes](#themes) |
| Change the tree's font | The font menu at the bottom left of the tree: serif (the default), sans serif, rounded or monospace. Saved with the plan and used in exports |
| Turn the tree | The direction menu next to the font: left to right (the default), top to bottom, right to left or bottom to top. Saved with the plan and used in exports |
| Make the side panel's text larger or smaller | **A−** / **A+** at the top of the panel (click the percentage for 100 %) |
| Make the side panel wider | Drag its left edge (double-click: back to the default width) |
| Say how likely you think it is | **Confidence before testing**: a slider from 0 to 100 % |
| Lock a prediction before the test | **🔒 Lock prediction**: the test, prediction, criteria and confidence are frozen with the date. **Amend…** unlocks them, and the reason and old prediction are kept |
| Record a result | **Outcome**: supported, refuted or inconclusive |
| Say a hypothesis also follows from another result | **Follows from** → pick the hypothesis and the outcome → **Add**. Drawn as a dashed line |
| Change which outcome a hypothesis follows | **Follows from** → the menu after its parent: if supported, if refuted or if inconclusive |
| Say a hypothesis needs something first | **Requirements** → pick a test, a hypothesis or an event and what it needs (done, supported, refuted) → **Add**. Drawn as a dotted purple line; the card shows ⚠ if it runs before its requirement is met |
| Attach a plot | **Evidence** → **+ Add a plot**, or drop or paste an image on the Evidence section. Click the thumbnail to see it large |
| Plan when a test runs | **When**: a start and an end date. **◆ Milestone** puts it in the calendar as a milestone |
| See the calendar | **Calendar** → **Month** or **Timeline** (days, weeks or months). Drag a bar to move it, its ends to change its dates; click an undated item to schedule it |
| Take something off the calendar | Select it and press Delete, click the **✕** at the end of its timeline row, or **Remove from the calendar** / **Clear dates** in the panel. Only the dates go: a hypothesis stays in the tree, an event stays without dates |
| Show only some of the planning | **Show** in the calendar's toolbar: tick the studies, papers, research questions and project events to show, or **Only** for one of them. Pointing at a heading of the timeline also gives **Hide** |
| Say what an event is for | **Part of** in the event's panel: the whole project, a study or paper, or a research question. **+ event** on a heading of the timeline adds one there |
| Choose the colours of the events | **Colours** in the calendar's toolbar: a colour for each kind (task, writing, presentation, meeting, deadline, other), or a set (Default, Colour-blind safe, Bright, Soft). They are yours, kept in this browser for every project, and the exports use them |
| Export the calendar | **SVG**, **PNG** or **PPTX** in the calendar's toolbar: the month shown, or the whole timeline at its scale. See [Exporting the calendar](#exporting-the-calendar) |
| Add a task, a presentation, a writing session… | **Calendar** → **+ Event**, or double-click a day in the month. An event has a kind, dates, notes, requirements, and can be a milestone |
| Copy part of the tree | Select a hypothesis and ⌘C (copies it with its follow-ups) or ⌘X; select where it goes and ⌘V. On a hypothesis you pick the branch, on an RQ it becomes a first-level hypothesis, with nothing selected it goes to a new or existing question. The buttons in the panel do the same |
| Copy a whole research question | **Copy the tree** in the question's panel, then ⌘V |
| Comment | **Comments**, on a hypothesis or on the whole plan. Comments are signed with your name and can be resolved |
| Take a snapshot of the plan | **History** → name it → **Take a snapshot** |
| Compare the plan with what happened | **History** → pick a snapshot |
| Export the tree as an image | **SVG** or **PNG** at the bottom left of the tree |
| Put the tree in a presentation | **PPTX**: one PowerPoint slide with editable cards |
| Hide a branch | The **−** button on a card |
| Move around | Drag the background; scroll to pan; ⌘/Ctrl + scroll (or pinch) to zoom; **Fit** |
| Read a box when the tree is zoomed out | Click it: below 80 % zoom, the selected box is enlarged in place, over its neighbours. Click between the boxes (or press Esc) to close it |
| See all that follows from a box | Click it: everything that grows from it is highlighted, down to the recaps for a question, a study or a paper (on screen only, not in the exports) |
| Undo, redo | ⌘Z, ⇧⌘Z (outside text fields) |
| Open, save, save as | ⌘O, ⌘S, ⇧⌘S, or drop a file on the window |
| Share with someone who does not use Research Tree | **Share page**: one `.html` file that opens in any browser |
| Get back an earlier version | **History** → **Saved versions on this computer** |

### Numbering

IDs follow the path through the tree, so you can tell where a hypothesis sits from its ID:

- `H1`, `H2` are alternative first hypotheses.
- `H1.1` follows if H1 is supported, `H1.2` if it is refuted, `H1.3` if it is inconclusive.
- Two hypotheses on the same outcome get letters: `H1.2.1a`, `H1.2.1b`.
- The test and conclusion of `H1.2` are `T1.2` and `C1.2`.
- With several research questions, each is numbered from H1, and the hypotheses of the second question and after carry its number: `Q2·H1`, `Q2·H1.2`, `Q2·T1.2`. The first question's hypotheses stay `H1`, `H1.2`.

IDs are computed, not stored, so they stay right when you add or delete hypotheses. A hypothesis with several parents is numbered from its first one (its main parent); the others are listed on the card ("also after H2 ✗").

### Themes

**Theme**, at the top, changes how the app, the tree, the calendar and the exports look. **Classic**, the normal look, is the default, light or dark like your computer. The five others are optional, and nothing in the project changes with them:

- **Sea chart**: the question is land and each level of hypotheses is deeper water. Results are buoys (green, red, yellow); the path taken is a ship's track.
- **Transit map**: hypotheses are stations, levels are zones, and a line takes the colour of the result that opened it. What is not tested yet is under construction.
- **Cyanotype**: a botanical sun print. The path taken is in leaf. The text is dark blue on paper, with the results tinted by hand.
- **Patch bay**: hypotheses are synthesiser modules, patched with cables from the socket of each outcome. A lamp shows the status, a knob the confidence, and the timeline is a step sequencer.
- **Two-ink print**: blue and pink posters, where every status has its own pattern, so you can read it without telling the colours apart.

A theme has its own font for the tree; the font menu still lets you choose another. The fonts are free ones that come with the app (Cabin and Libre Baskerville, Nunito Sans, Charis SIL, Barlow, Jost), so a theme looks the same on every computer. They are also put inside the SVG, PNG and shared-page exports. A PowerPoint slide cannot carry them: it names a similar font that comes with Office. The choice is kept on this computer, not in the project file. The themes have one set of colours each: they do not follow the computer's dark mode. Their code is in `app/js/themes.js` and `app/css/themes.css`.

### Simple and Full

**Simple** is for framing what matters most: only the studies and papers, the research questions and the hypotheses, with their status and outcome, and which outcome of one leads to the next. Cards hold just the hypothesis and its status or outcome, in larger type and with more room between them; level labels drop their progress. Tests, conclusions and conclusion boxes, recaps, extra parents ("Follows from"), requirements, dates, milestones, confidence, plots, notes and comments are hidden, as are the Calendar and History tabs; the panel keeps the hypothesis, its status and outcome, its next hypotheses, copy and paste, and Delete. **Full** shows everything. Switching never deletes anything: what Simple hides is still in the plan and comes back in Full. The choice is kept on this computer, not in the project file. Exports (SVG, PNG, PPTX, Share page) show the tree as the current view shows it.

### Calendar and timeline

Give a test a start and end date (**When**, in its panel) and it shows in the **Calendar** tab. Other things the plan depends on, such as an ethics form, a conference talk or a chapter to write, are **events**, added with **+ Event**. **Month** lays them out on a month grid; **Timeline** puts one row per item, in the order of the tree and under its study and research question, with the tree's links and the requirements drawn as arrows between the bars, and a line for today, so you can see where you are and what waits on what. Its rows stretch to fill the window's height, with bigger bars and text when there are few of them; with many, they keep a minimum height and the timeline scrolls. Overdue items (past their end and not done) are outlined in red. Items without dates are listed under the calendar: click one to give it dates. Tests and events marked **◆ Milestone** are drawn as diamonds. Each kind of event has its colour; **Colours** lets you pick your own, or a colour-blind-safe set. Your colours are kept in this browser (not in the file), apply to every project, and are used by the exports; on a filled bar the text turns dark when the colour is light.

**Show** chooses whose planning is on the calendar: each study or paper, each research question, the events a study has of its own, and the events of the whole project. It applies to the month, the timeline and their exports, whose subtitle says what they show. The button tells when something is hidden. The choice is kept on this computer for each project, not in the file, and hides nothing anywhere else. An event belongs to the whole project unless you say otherwise under **Part of**; when only one study or question is shown, **+ Event** adds the event to it.

The calendar only changes dates. Taking a hypothesis off the calendar (Delete, **✕**, **Remove from the calendar**) clears its test's dates and leaves the hypothesis in the tree; hypotheses can't be deleted or cut from the Calendar tab, only from the Tree. Events can be taken off the calendar the same way, or deleted with **Delete this event**.

### Requirements

A hypothesis or an event can **require** something else first: that a test is done, that a hypothesis is supported or refuted, or that an event is done. Unlike **Follows from**, a requirement does not change where the hypothesis sits in the tree. Requirements show as "needs …" on the card and as dotted purple lines in the tree and the timeline. If the hypothesis is running or done while a requirement is not met, the card shows ⚠; if the requirement can no longer be met (the hypothesis it needs supported was refuted), the line turns red and the card shows ⚠ too.

### Final conclusions

Some pathways do not need another hypothesis: their result answers the research question. Select the hypothesis at the end of such a branch and click **■ Make it a final conclusion** under Next hypotheses (in Simple too). It becomes a box closed by a bar on its far side, like the end of a railway line (in the Classic look; each theme has its own way to show it), labelled like a conclusion (C1.2 instead of H1.2), holding the answer: its conclusion, or its hypothesis to start from, which you then rewrite.

- **Reached** (a solid box in the accent colour) when the results on the way lead to it; **Pending** while a test on the way has no result; faded and **Not reached** when the results went another way.
- It ends the pathway: no test, no dates, no follow-ups, and nothing can require it or follow from it. It can still follow from several results (**Follows from**, in Full).
- Only a hypothesis with nothing after it can become one: no follow-ups, no hypothesis following from it, and no requirement on it.
- The **recap** of its question lists the final conclusions reached first; the **research story** opens with them (**The answer**) and ends each line of inquiry with its final conclusion. They are left out of the calendar and of the "tested" counts.
- **Turn back into a hypothesis** restores its hypothesis, test and result, which were kept; ⌘Z undoes either way.

### Copy and paste

⌘C on a hypothesis copies it with all its follow-ups (and their conclusions, requirements, plots and dates); **Copy the tree** in a research question's panel copies the whole question. Paste with ⌘V on a hypothesis (you choose the branch), on a research question, or with nothing selected (a new research question). The copy gets new IDs; links and requirements inside the copied part point to the copies, those to the rest of the plan are kept. You can paste into another project: the clip goes through the system clipboard as JSON.

### Studies and papers

A file is meant for one researcher's project: a PhD, a postdoc, a contract. Above its research questions there can be one more level, the **study** or **paper**, each with one or more questions. It is optional: without it, the tree starts at the questions as before.

- Add one with **+ Study** or **+ Paper** in the project panel, or **Add a study or paper** in the tree once there is one. The first one takes the questions already there; a question can also stay in none.
- Each is a dark card before its questions in the tree, in the image and slide exports, and a heading in the research story and the timeline. With several of a kind they are numbered: Paper 1, Paper 2.
- In the project panel, give it a title, switch it between study and paper, move it up or down with its questions, or remove it. Its questions and hypotheses stay (⌘Z undoes it), and its events become the whole project's.
- Questions are numbered from top to bottom, so RQ numbers, and the `Q2·` of their hypotheses, can change when a question or a study moves.

### Parallel research questions

A project can hold several research questions studied at the same time, such as the chapters of a thesis or the work packages of a contract. Each question has its own tree, stacked under the first, and the progress, comments, research story and History cover all of them. A first-level hypothesis can be moved to another question (**Follows from** in its panel), and a hypothesis can follow from results under another question. Removing a question removes its hypotheses (⌘Z undoes it), except those also linked from another question.

### Colours

Grey: planned. Blue: running. Green: supported. Red: refuted. Amber: inconclusive. Struck-through grey: abandoned. Cards on a branch that the results did not take are faded. The label for each level (above its column, or beside its row when the tree grows up or down) shows how many hypotheses at that level have a result.

### Several parents

Sometimes two lines of inquiry lead to the same hypothesis, for example "if the emitters are not clogged, *or* if the nitrogen is low, check for leaching". Add the second parent under **Follows from**. A hypothesis is on the path as soon as any of its parents' results leads to it, and the story says which ones did ("Because H1 was refuted and H2 was supported"). Links that would make a loop are refused. Deleting a hypothesis keeps the follow-ups that are also linked from elsewhere: they move under that other parent.

### Confidence

The confidence is how likely you think the hypothesis is before testing it. It is locked with the prediction. The research story compares confidence with results ("Confident (70 % or more): 3 of 4 supported"), which shows over time whether your hunches are well calibrated.

### Working with a supervisor or co-authors

Comments are stored in the project file, so they travel with it: share the file (by email, a shared drive, git), and each person comments under their own name. Mark a comment **Resolve** once it is dealt with. The project panel lists the open comments on all hypotheses.

To share with someone who does not use Research Tree, use **Share page** (see [Saving and sharing](#saving-and-sharing)). If the file is changed outside the app while you have it open, for example by a co-author in a shared folder, the app says so and offers to reload it; it never overwrites their version without asking.

### Snapshots and History

A snapshot keeps the plan as it is now: hypotheses, tests, predictions, confidence, results. Take one when you commit to a plan, such as a proposal or a committee meeting. **History** then lists what changed since: new results, hypotheses added, changed (with the old and new text), moved and removed. The comparison can be copied as Markdown, for a progress report.

### Exporting the tree

**PPTX** gives one 16:9 PowerPoint slide drawn with editable shapes: each card is a box with its text, joined to its parent by a connector, so you can move cards, edit text or restyle them in PowerPoint, Keynote or Google Slides. The tree is scaled to fit the slide; a large tree gets small, so for a long thesis plan you may want to hide branches (**−**) before exporting. With a theme, the slide has its colours, font and links; its drawings (buoys, leaves, patterns…) are only in the SVG and PNG.

**SVG** gives an image you can resize without losing quality, for slides or editing (Inkscape, Illustrator). **PNG** gives a high-resolution picture. Cards show their dates, ◆ milestones and requirements; the plots are in the research story and the shared page. All three use the light colours or the [theme](#themes) chosen, the tree's font and its direction, leave out the empty-branch placeholders, and show the title, the research questions and a legend.

### Exporting the calendar

The **SVG**, **PNG** and **PPTX** buttons in the Calendar tab export what it shows, without the studies and questions hidden with **Show**: in **Month**, the month on screen; in **Timeline**, the whole timeline (not just the part scrolled into view), with its rows, bars, milestones, the links and requirements between them, and the line for today. Items without dates are left out (the subtitle says how many). All three use the light colours or the theme's, and the tree's font, with the project's title and a legend. **PPTX** gives one 16:9 slide drawn with editable shapes; a timeline is narrowed to fit the slide, and labels near its end go before their bar.

## File format

A project is one JSON file (`"format": "research-tree"`, `"version": 6`), UTF-8, with the hypotheses in the order they were created so that changes read well in a diff. Plots are stored in the file, once each, under `assets`. Files from versions 1 to 5 open without changes (the one `question` of versions 1 and 2 becomes the first of `questions`). Version 5 added `final`, and version 6 `studies`, the `study` of a question and the `about` of an event; Research Tree 0.6.1 and earlier cannot open version 6. A shared page carries the same JSON in `<script type="application/json" id="research-tree-plan">`.

```jsonc
{
  "format": "research-tree",
  "version": 6,
  "title": "…",
  "studies": [ { "id": "s-a1b2", "kind": "study | paper", "title": "…" } ],   // optional: may be empty
  "questions": [ { "id": "q1", "text": "…", "study": "s-a1b2" }, { "id": "q-k3x0", "text": "…", "study": null } ],  // studied in parallel, in the order of their studies
  "context": "…",
  "font": "serif",          // the tree's font: serif, sans, rounded or mono
  "direction": "lr",        // which way the tree grows: lr, tb, rl or bt
  "createdAt": "…", "updatedAt": "…",
  "seq": 6,                 // creation counter, used for ordering
  "comments": [ { "id": "…", "author": "…", "at": "…", "text": "…", "resolved": false } ],  // on the whole plan
  "snapshots": [ { "id": "…", "name": "Thesis proposal", "at": "…",
                   "data": { "title": "…", "studies": [ … ], "questions": [ … ], "context": "…", "nodes": { … } } } ],
  "events": [ { "id": "e-k3x1", "kind": "task | writing | presentation | meeting | deadline | other",
                "title": "…", "start": "2026-10-01", "end": "2026-10-03",   // YYYY-MM-DD, or ""
                "done": false, "milestone": false, "notes": "…",
                "about": null,             // a study's or a question's id, or null for the whole project
                "requires": [ … ] } ],   // as for a hypothesis
  "nodes": {
    "h3-k2x9": {
      "id": "h3-k2x9",
      "parentId": "h1-a8f0",  // main parent; null for a first-level hypothesis
      "branch": "refuted",    // which outcome of the main parent leads here
      "rq": null,             // first-level hypotheses only: the id of their research question
      "links": [ { "from": "h2-x0c1", "branch": "supported" } ],  // other parents
      "seq": 3,
      "hypothesis": "…",
      "confidence": 70,       // 0–100, or null
      "test": {
        "method": "…", "prediction": "…",
        "supportedIf": "…", "refutedIf": "…", "estimate": "…",
        "start": "2026-09-10", "end": "2026-09-23",   // when the test runs: YYYY-MM-DD, or ""
        "lockedAt": "2026-09-10T09:05:00.000Z",   // null until locked
        "amendments": [ { "at": "…", "reason": "…", "previous": { … } } ]
      },
      "status": "planned | running | done | abandoned",
      "outcome": "supported | refuted | inconclusive | null",
      "conclusion": "…", "concludedAt": "…",
      "evidence": [ { "label": "…", "url": "link, DOI or file path", "image": "img-…" } ],  // image: a plot in assets
      "requires": [ { "id": "h1-a8f0", "need": "done | supported | refuted" } ],  // a hypothesis or an event
      "milestone": false,       // shown as a milestone in the calendar
      "notes": "…",
      "comments": [ … ],
      "collapsed": false,
      "conclusionBox": false,   // the conclusion drawn as a box between this hypothesis and its follow-ups
      "final": false,           // a final conclusion: the pathway ends here; its text is "conclusion"
      "createdAt": "…"
    }
  },
  "assets": { "img-k3x2": "data:image/png;base64,…" }   // plots, by id
}
```

Hypotheses are stored flat, each pointing to its parents, so files stay easy to read and to compare in git. A file edited by hand still opens: missing fields are filled in, and broken parents, loops and links are repaired.

## Code

Plain HTML, CSS and JavaScript, with no dependencies and no build step. The desktop app wraps the same `app/` folder.

| File | Role |
| --- | --- |
| `app/index.html` | The page |
| `app/css/style.css` | Styles, light and dark, print |
| `app/css/themes.css`, `app/js/themes.js` | The optional themes: their colours, and the drawings shared by the tree and its exports |
| `app/fonts/` | The themes' fonts, one script per theme, loaded only when the theme is used. All are under the SIL Open Font License (`*-LICENSE.txt`) |
| `app/js/model.js` | Data model: IDs, outcomes, parents and links, final conclusions, requirements, events, plots, copy and paste, path state, comments, snapshots and comparison, loading and repairing files |
| `app/js/tree.js` | Tree view: layout, edges, pan and zoom |
| `app/js/panel.js` | Side panel editor, its text size and width |
| `app/js/story.js` | Research story, as HTML and Markdown |
| `app/js/history.js` | Snapshots and the comparison with now |
| `app/js/calendar.js` | The calendar: month grid and timeline, dragging dates, events |
| `app/js/calexport.js` | The calendar as SVG, PNG and a PowerPoint slide |
| `app/js/export.js` | The tree as SVG and PNG |
| `app/js/pptx.js` | The tree as a PowerPoint slide with editable shapes (writes the .pptx itself, no library) |
| `app/js/files.js` | Open, safe save, remember the file, notice outside changes: desktop, Chrome/Edge, other browsers |
| `app/js/store.js` | What is kept on this computer: the draft, the open file, saved versions (IndexedDB) |
| `app/js/share.js` | The shared page: one `.html` file with the tree, the story and the plan |
| `app/js/ui.js` | Dialogs, menus, the image viewer, reading images, and the commenter's name |
| `app/js/tour.js` | The welcome of the first opening, and the guided tour: its steps and texts |
| `app/js/update.js` | The app's version, and the notice when a newer one is out (asks GitHub once a day) |
| `app/js/example.js` | The examples offered by **Example**, and the greenhouse one, which the tour uses |
| `app/js/example-aci.js` | The aerosol–cloud–radiation example |
| `app/js/app.js` | State, undo, drafts, saving and Autosave, opening files and drops, shortcuts |
| `src-tauri/` | The desktop app: window, dialogs, file access, and opening the project's pages on GitHub in the browser (`tauri.conf.json`, `capabilities/default.json`) |
| `.github/workflows/desktop.yml` | Builds the desktop installers for macOS, Windows and Linux |

## License

Copyright © 2026 Anderson Da Silva.

Research Tree is free software: you can redistribute it and/or modify it under the terms of the [GNU General Public License](LICENSE) as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version. It is distributed in the hope that it will be useful, but without any warranty; see the license for details.

In short: anyone may use, study, change and share Research Tree, including for work and teaching. Whoever distributes a changed version must share its source code under the same license.

**Your plans are yours.** The license covers the program, not what you make with it: plan files, shared pages, exported images and research stories belong to their authors, who can share or publish them under any terms.

The desktop app is built with [Tauri](https://tauri.app) and its plugins (MIT or Apache 2.0), whose licenses allow this. The themes' fonts are under the SIL Open Font License 1.1 (see `app/fonts/`).
