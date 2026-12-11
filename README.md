# DSSSB TGT Computer Science: real PYQ practice

A free practice platform for the **DSSSB TGT Computer Science** exam (Post Code **41/26**, Advt. **03/2026**), built **from real DSSSB papers**.

- **1,778 unique questions** from **9 actual DSSSB shifts**. That includes **the 2026 exam itself (2 Dec 2026 · Shift 3), taken straight from DSSSB's own answer-key sheet**.
- **Full mock tests in an exam-style CBT interface**, where sections open in order and lock when you submit them.
- **Practice:** topic drills, a mistakes notebook, and explanations for every question of the earlier papers.
- **Study material:** 21 ranked cheat sheets, and hand-picked videos and notes for every topic.
- **More for 2026,** all clearly labelled: the questions candidates recalled from the 27–30 Nov 2026 shifts, and two full sample papers in the 2026 pattern.

There's no sign-up and it works offline.

### ▶ **Live site: https://dsssb-tgt-cs-prep.pages.dev/**

![Full mock test on an official DSSSB paper](screenshots/mock-test.png)

**Contents:**
- For students: [Why](#why) · [Features](#features) · [Question bank](#question-bank-1778-unique-questions) · [How the keys were checked](#how-the-answer-keys-were-checked) · [What Section B asks](#what-section-b-actually-asks) · [Exam at a glance](#exam-at-a-glance-post-4126) · [Using the site](#using-the-site) · [Known limitations](#known-limitations)
- For developers: [Repository layout](#repository-layout) · [How the site is built](#how-the-site-is-built) · [Development](#development) · [What isn't in this repository](#what-isnt-in-this-repository)
- [Reporting errors and contributing](#reporting-errors-and-contributing) · [License and disclaimer](#license-and-disclaimer)

## Why

Many TGT CS "PYQ" collections are re-typed with errors, attributed to the wrong shift, or partly invented. Here every question comes from an actual DSSSB TGT Computer Science paper, and every paper says where it came from. For five of the papers, the 2026 one included, the answer key is read directly from DSSSB's own sheets.

## Features

- **Full mock tests**
  - Exam-style setup: 200 questions, 120 minutes, +1 / −0.25 marking, in the paper's original section order.
  - Two modes, chosen when you start:
    - **Exam mode (CBT)** follows the section lock reported for DSSSB's 2026 exams.
      - The paper's 11 sections open one at a time, in order.
      - You submit a section, after a summary of it, to lock it and open the next. A locked section can't be reopened.
      - One 120-minute clock covers the whole paper, and the palette shows only the open section.
    - **Practice mode** lets you move freely between all 200 questions.
  - Both modes have a Pause button, though the real exam can't be paused.
  - CBT-style question palette with five states (not visited, not answered, answered, marked, answered & marked), a count for each, and section tabs.
  - Auto-submit when time runs out. A test in progress survives a page reload, including the sections already locked.
- **The real 2026 paper: 2 Dec 2026 · Shift 3** (first under Mock tests, highlighted).
  - All 200 questions are crops of DSSSB's own answer-key sheet for that shift, shown exactly as printed, and marked with DSSSB's key.
  - Took that shift? Answer as you did in the exam to see your likely score.
  - Its questions also count as real PYQs in drills.
- **Other 2026 mocks**, kept out of drills and the PYQ counts because they are not DSSSB papers.
  - **2026 shifts: questions candidates recalled** (189 questions, 113 minutes): what candidates of the 27, 28 and 30 Nov 2026 shifts reported in public exam-review videos and comments.
    - Each question shows the shift it was reported from.
    - It is marked either as a recalled question (wording tidied), or as one where only the topic was recalled and the question was rebuilt here.
    - The options, answers and explanations are written for this site and checked.
  - **Sample papers 1 and 2**: two full 200-question papers written for this site as a likely 2026 paper.
    - They use the 2026 section order and the 2026 Section B mix: about 40 core CS questions, plus C/C++/Java, Visual Basic 6, PHP and web, business and accounting, physics and maths.
- **Result analysis**
  - Score and time for each section, plus Section A and Section B totals.
  - Qualifying check from Advt. 03/2026: 40 / 35 / 30 % applied to Section B *and* to the total.
  - Comparison with the last Directorate of Education cut-off.
- **Practice drills**
  - Pick questions by section, by Section B topic (auto-tagged) or by search term.
  - Get instant feedback, or set a timer.
  - "Unseen first" and "wrong before" modes.
- **Explanations for every question of the earlier papers** (all 1,600), written for this site. They appear in drill feedback and in mock reviews.
  - The answer shown is always the paper's key: DSSSB's official key, or the source's key for the transcribed papers.
  - When an explanation argues that the key is wrong or ambiguous, it is flagged **key disputed ⚠** and gives the correct working. 32 questions are flagged.
  - The 2026 paper's explanations are still to come.
- **Cheat sheets: 21 of them, ranked by importance.**
  - The 16 Section B sheets are ordered by how many questions each topic had per paper in the DoE papers. The top 8 are *Must do*, the rest *If time permits*.
  - Each sheet has three parts: **Must do** (core facts, tables, formulas), **Most probable questions** and **If time permits**.
  - Purple year tags mark facts that were actually asked in that year's paper.
  - Every sheet has a one-click drill of its questions, and sheets print cleanly or save as PDF.
- **Study resources for every topic**: about 290 hand-picked videos, notes and books, with the most useful for this exam first.
  - Each topic page opens with **Start here** picks, then **PYQ practice**, **one-shots** and **classes** made for DSSSB TGT CS. General courses and textbooks, including free IGNOU and NCERT books, are under **Go deeper**.
  - Separate tabs list **solved papers**, **final-week series** and **full DSSSB courses**, with a search box over every link.
  - Every link was checked live when the list was built (see [Development](#development)).
- **History, mistakes and plan**
  - **History**: reopen any result as it looked when you submitted, and review your answers with the exam's palette.
  - You can resume unfinished tests, or delete attempts one at a time or in bulk.
  - **Mistakes notebook**: every question you last got wrong, ready to re-attempt.
  - **Day-by-day plan**, if you set an exam date under Settings.
- **Readable pages for every paper, cheat sheet and topic**: [papers](https://dsssb-tgt-cs-prep.pages.dev/papers/), [cheat sheets](https://dsssb-tgt-cs-prep.pages.dev/cheat-sheets/), [resources](https://dsssb-tgt-cs-prep.pages.dev/resources/), [exam pattern](https://dsssb-tgt-cs-prep.pages.dev/exam-pattern).
  - A paper page has every question with its answer and explanation folded underneath, and a button that opens the paper as a CBT mock.
- **Comfort**: keyboard shortcuts (`1`–`4`, `Enter`, `←`/`→`, `M`, `C`), dark mode, a phone layout, and a Hindi toggle for the transcribed papers.

| Practice by topic | Instant feedback with explanation |
|---|---|
| ![Topic drills](screenshots/practice-topics.png) | ![Drill feedback with an explanation](screenshots/drill-feedback.png) |

![A cheat sheet: must-do facts with year tags for what was actually asked](screenshots/cheat-sheet.png)

## Question bank: 1,778 unique questions

| Paper | Post code | Department | Format | Answer key |
|---|---|---|---|---|
| **2 Dec 2026 · Shift 3** | **41/26** | Directorate of Education | Original crops | **Official ✓ (DSSSB answer key)** |
| 12 Sep 2025 · Shift 1 | 56/24 | Directorate of Education | Text (transcribed) | Source key |
| 24 Jun 2023 · Shift 3 | 39/22 | Directorate of Education | Original crops | **Official ✓** |
| 25 Jun 2023 · Shift 1 | 39/22 | Directorate of Education | Original crops | **Official ✓** |
| 25 Jun 2023 · Shift 2 | 39/22 | Directorate of Education | Original crops | **Official ✓** |
| 1 Aug 2021 · Shift 2 | 91/20 | Directorate of Education | Text (transcribed) | Source key, cross-checked |
| 7 Aug 2021 · Shift 1 | 91/20 | Directorate of Education | Text (transcribed) | Source key |
| 7 Aug 2021 · Shift 2 | 91/20 | Directorate of Education | Text (transcribed) | Source key |
| 7 Feb 2024 · Shift 2 | 70/23 | NDMC | Original crops | **Official ✓** |

Post 41/26 is a Directorate of Education post, so those papers come first. The 2024 paper was for NDMC, which uses a CBSE-style syllabus, though its Section A is in the same style.

The 9 papers have 1,800 question slots but 1,778 unique questions:
- **7 Aug 2021 · Shift 2, English (Q61–80).** The source's English section is a copy of the one from 1 Aug 2021 · Shift 2, and the official 1 Aug response sheet confirms the questions belong to 1 Aug.
  - That shift's real English section isn't available, so its mock shows the 1 Aug questions, clearly labelled.
- **Two Section B questions** in the same paper (Q117, Q118) are identical to 1 Aug 2021 · Shift 2 Q160 and Q159. DSSSB does reuse questions within an exam cycle, so these stay in the mock.
- Copies are left out of drills and counts, so you never practise the same question twice.

## How the answer keys were checked

- **The 2026 paper (official ✓, DSSSB answer key).**
  - It comes from DSSSB's answer-key sheet for 2 Dec 2026 · Shift 3, from DSSSB's exam portal, which prints a green ✓ next to the correct option and a red ✗ next to the others.
  - Every key was read from the ✓ and checked against the colour of the option's text: the two agree for all 200 questions. Each Question ID was read twice, and both readings match.
  - The crops have the icons, option numbers, ID box and the candidate watermark removed, and the option colouring is turned grey, so nothing on screen gives the answer away.
  - Options keep the order of the sheet the crops come from. If your own sheet lists them in a different order, match them by their text.
- **Response-sheet papers (official ✓).**
  - DSSSB response sheets also print a green ✓ by the correct option. The extractor reads those icons straight from the PDF, so every question has exactly one ✓; hand spot-checks matched.
  - The crops have the icons, labels, ID box and watermark removed, and the option colouring is turned black.
- **Transcribed papers (source key).**
  - Keys are as published by the transcription source.
  - For 1 Aug 2021, the source's keys were compared with the official response-sheet key: they matched in all 71 questions that could be compared.

## What Section B actually asks

From 8 Directorate of Education papers: 798 unique questions, auto-tagged.

| Topic | Share | | Topic | Share |
|---|---|---|---|---|
| Teaching methodology | 10% | | DBMS & SQL | 6% |
| Accounting, business & management | 9% | | Operating systems & Linux | 6% |
| Networks & security | 8% | | Web technologies | 5% |
| C / C++ & programming basics | 8% | | Maths & statistics | 5% |
| Digital logic & number systems | 8% | | IT fundamentals & applications | 4% |
| Data structures & algorithms | 7% | | Computer organisation | 4% |

About 7% of questions fit no single topic. Software engineering, graphics, physics/electronics, Java, OOP and .NET make up the rest. Python appears in only 2 of these 798 questions.

## Exam at a glance (Post 41/26)

| Item | Details |
|---|---|
| Vacancies | 675: UR 416 · EWS 116 · SC 104 · ST 39 · OBC 0 (PwBD 22, horizontal) |
| Pay | Level 7 |
| CBT dates | 27, 28, 30 Nov and 1–4 Dec 2026, in three shifts |
| Pattern | One tier, 200 MCQs, 2 hours, +1 / −0.25 |
| Section A (100) | GA, Reasoning, Arithmetic, Hindi, English, 20 each |
| Section B (100) | Computer Science, including teaching methodology |
| Section order (2026) | GA → Reasoning → Arithmetic → Hindi → English → Discipline 1–4 (20 each) → Discipline 5 (10) → Teaching Methodology (10), as printed on DSSSB's answer-key sheet for 2 Dec 2026 · Shift 3 |
| Minimum marks | General/EWS 40 %, OBC (Delhi) 35 %, SC/ST/PwBD 30 %. They apply to Section B **and** the total; Section A has no minimum. |
| Ties | Higher Section B marks win, then the older candidate |

Always confirm details on **[dsssb.delhi.gov.in](https://dsssb.delhi.gov.in)**.

## Using the site

- **Online**: open the live site. Nothing to install, no account.
- **Offline**: download the repository (**Code → Download ZIP**), unzip it and open `docs/index.html` in Chrome or Edge.
- **Privacy**: there are no accounts, cookies, analytics or third-party requests, because the site is plain static files.
  - Your progress is stored only in your own browser (`localStorage`). Clearing site data erases it, so use **Settings → Export backup** now and then; **Import backup** restores it, on any device.

## Known limitations

- **Transcribed papers** can contain transcription slips (e.g. a missing `#include` header or a missing comma in code). They are labelled **Source key**.
  - The comprehension passages (English Q76–80, Hindi Q96–100) and lost underlines have been restored from the source pages.
  - 6 questions whose source is incomplete or damaged carry a note above the question: 12 Sep 2025 Q175 and Q177; 1 Aug 2021 Q60; 7 Aug 2021 Shift 1 Q137; 7 Aug 2021 Shift 2 Q15 and Q52.
- **In the 2026 paper, Q43 (Arithmetic Q3) is cut off.** On DSSSB's answer-key sheet it sits in a scroll box, and only its first and last lines were printed. It carries a note, and its explanation works out the missing figure.
- **The 2026 recalled questions are memory-based**: candidates rarely remember exact wording, options or numbers. Treat them as a guide to what is asked, not as the official paper.
- **Topic tags and cheat-sheet rankings** come from keyword rules on the question text, so they are approximate: a guide, not a guarantee.
- **Not included yet:** 24 Jun 2023 Shift 2, 12 Sep 2025 Shifts 2–3, 13 Sep 2025 Shift 3, and the 2017 paper.

## Repository layout

```
docs/                        the website: GitHub Pages and Cloudflare Pages serve this folder as it is
  index.html                 the whole app: HTML + CSS + vanilla JavaScript, no dependencies
  data/papers.js             questions, answer keys, sections, topics, explanations    (built)
  data/sheets-a.js, sheets-b.js, sheets-b2.js
                             the 21 cheat sheets                                      (written by hand)
  data/resources.js          study resources for each topic                           (built)
  img/<paper>/               question and option crops of the official-key papers, formula images
  papers/ cheat-sheets/ resources/ exam-pattern.html 404.html
                             readable pages for search engines                        (built)
  site.css, sitemap.xml, robots.txt
                             their stylesheet (taken from index.html), the sitemap and the crawler file (built)
  og.png                     the image shown when a link to the site is shared
content/                     source material the build turns into the site
  explanations/              explanations, one JSON file per paper and question range
  papers/                    papers written for this site: 2026-recalled, sample-1, sample-2
  extracted/                 per-question records of the official-key papers: section, Question ID, key, crop sizes, OCR text
  ocr-2023.tsv               OCR text of the 2023 questions that exist only as images (for search and topic tags)
  resources-verified.json    results of earlier link checks, used by the resources build
tools/                       the build pipeline
  build_app_data.py          content/ (+ crops)  →  docs/data/papers.js
  build_seo.mjs              the app  →  the readable pages, sitemap, site.css, and the app's <head>
  build_resources.py         the picks in the script, checked live  →  docs/data/resources.js
  extract_raster_key.py      a 2026 answer-key sheet (PDF of images)  →  crops + content/extracted/<paper>.json
  extract_paper.py           a response-sheet PDF (text and vector)  →  crops + content/extracted/<paper>.json
  parse_ymt.py               a saved transcription page  →  parsed records for build_app_data.py
  ocr_words.ps1, ocr_images.ps1, ocr_pdf.ps1, render_page.ps1
                             Windows' built-in OCR and PDF rendering, from PowerShell
tests/                       browser tests: Node drives Chrome through the DevTools Protocol, no packages
  run_all.mjs                runs every suite and prints a summary
screenshots/                 images used in this README
.github/                     issue forms (wrong key, broken question, bug, resource, new paper) and the pull-request checklist
README.md, CONTRIBUTING.md, CODE_OF_CONDUCT.md, LICENSE
```

## How the site is built

**The app** (`docs/index.html`) is a single page.
- Its views are behind `#/` links: `#/mocks`, `#/exam/<attempt>`, `#/sheet/<topic>`, `#/resources/<topic>` and so on.
- It loads its data from `docs/data/*.js` with plain `<script>` tags, so it also works from the file system.
- Progress lives in `localStorage` under the key `tgtcs41.v1` (schema version 1). Changes must stay compatible with it, so nobody loses their history.
- Two deep links serve the readable pages and sharing: `#/start/<paper>` opens a paper's mode chooser, and `#/drill/<sheet>` starts a 20-question drill on a cheat sheet's topic.

**The data** comes from three builds:
1. `tools/build_app_data.py` writes `docs/data/papers.js`. It takes the official-key papers from `content/extracted/` and their crops in `docs/img/`, the written papers from `content/papers/`, and the explanations from `content/explanations/`.
   - It checks every paper as it goes: one key per question, the section sizes the paper must have, no duplicate options, an explanation where one is required.
2. `tools/build_resources.py` writes `docs/data/resources.js` from the picks listed in the script. It checks every link live first: each video must be public and playable, and lengths, titles and channels come from YouTube itself.
3. The cheat sheets in `docs/data/sheets-*.js` are written by hand.

**The readable pages** come from `tools/build_seo.mjs`.
- It opens the app in headless Chrome, renders each paper, cheat sheet, resource topic and the exam facts with the app's own code, and saves them as plain HTML.
- Each page gets its own title, description, canonical address and breadcrumbs, and links back into the app for anything interactive.
- It also writes `sitemap.xml`, `404.html`, `site.css`, and the app's `<head>` between its `site:start`/`site:end` markers.
- The site's public address is the `SITE` setting at the top of that script. If the site moves, list the old address in `SITE.old`:
  - its pages then send visitors to the same page at the new address;
  - the app there offers a one-click **Move my progress**, because `localStorage` belongs to one address.

## Development

**You need:**
- Node 22 or newer and Google Chrome, for `build_seo.mjs` and the tests. Set `CHROME` if Chrome isn't in its usual place.
- Python 3.11 or newer, for the data builds. The extractors also need `pymupdf`, `numpy` and `pillow`.
- Windows 10/11 only for the OCR helpers.

**Rebuild and test:**

```
py -I tools/build_app_data.py .        # docs/data/papers.js from content/
node tools/build_seo.mjs .             # the readable pages, sitemap, site.css, the app's head
py -I tools/build_resources.py .       # docs/data/resources.js (checks every link live: a few minutes)
node tests/run_all.mjs                 # all test suites against docs/index.html; pass a URL to test a server
```

- Rebuild the readable pages after any change to the app or its data.
- The four transcribed papers come from saved pages of the third-party source, which are not in the repository (see below). Without them, `build_app_data.py` keeps those papers exactly as last built and still refreshes their explanations.

**Content formats:**
- **Explanations** (`content/explanations/<paper>__<from>-<to>.json`) map a question number to text in a small markdown subset:
  - `**bold**`, `*italic*`, `` `code` ``, and `\*` for a literal asterisk;
  - start with ⚠ when the explanation disputes the key.
- **Written papers** (`content/papers/<paper>.txt`) are plain text:

  | Line | Meaning |
  |---|---|
  | `@section <name>` | starts a section |
  | `@passage … @end` | a comprehension passage, used by the questions after it |
  | `Q:` | the question (it can run over several lines) |
  | `- ` / `* ` | the four options; `*` marks the correct one |
  | `E:` | the explanation |
  | `R: <shift> \| r` or `R: <shift> \| t` | recalled paper only: where the question was reported, and whether it was recalled (r) or only its topic (t) |

  The build shuffles the options with a fixed seed, so the keys spread over 1–4.

**Adding an official answer-key sheet (2026 format):**

```
py -I tools/extract_raster_key.py pages <sheet.pdf> research/<work>/pages
powershell -File tools/ocr_words.ps1 -ListFile research/<work>/pages/list.txt -OutFile research/<work>/pages/ocr.jsonl
py -I tools/extract_raster_key.py crops research/<work>/pages <paper id> research/<work>/stage
```

1. Check the crops before anything else.
   - The extractor reports anything unusual, such as a question cut off in the print, a missing label, or a wrong count of options or IDs.
   - It reads every key twice, from the ✓ and from the option's colour, and reports any question where the two disagree.
2. Copy `stage/img/<paper id>/` to `docs/img/` and `stage/raw/<paper id>.json` to `content/extracted/`.
3. Add the paper to `PAPERS` in `tools/build_app_data.py`, rebuild and test.

A candidate's sheet shows their name, roll number and test centre, and every page carries a watermark of their ID. The crops come from a clean copy of each page that the sheet also holds, so the watermark never reaches them. **Keep the sheet itself under `research/`**: that folder is never committed.

**Deploying:** every push to `main` is live within a minute or two.
- **Cloudflare Pages** serves `docs/` at **https://dsssb-tgt-cs-prep.pages.dev**, with no build command and `docs` as the output directory.
- **GitHub Pages** still serves the old address, https://aafaque2.github.io/dsssb-tgt-cs-prep/, from the same files:
  - its pages send visitors on to the same page at the new address;
  - the app there offers a one-click **Move my progress** to anyone who has saved progress.

## What isn't in this repository

These stay on the maintainer's machine, in the git-ignored `research/` folder:

| Kept out | Why |
|---|---|
| Candidates' answer-key and response sheets | They carry personal details |
| The saved transcription pages, and that source's own explanations | They are a third party's work |
| Raw text extracted from third-party PDFs, and audit notes | Working material only |

Those explanations appear only in a local add-on file (`docs/data/extras.js`), never on the site.

## Reporting errors and contributing

Found a wrong key, a broken question or a bug? Please [open an issue](https://github.com/aafaque2/dsssb-tgt-cs-prep/issues/new/choose).
- The forms ask for the paper and the question number shown in the app (e.g. *12 Sep 2025 · Shift 1 · Q110*).
- Have an answer-key sheet for a shift that isn't here? Please open an issue **without** attaching it: it shows your name and roll number.

See [CONTRIBUTING.md](CONTRIBUTING.md) for how changes are made and checked, and the [code of conduct](CODE_OF_CONDUCT.md) for how we talk to each other.

## License and disclaimer

Copyright © 2026 aafaque2. **All rights reserved**: see [LICENSE](LICENSE). The code and the original content are published so they can be read and the site can be used. They may not be copied or reused without permission.

This is an independent study aid. It is **not affiliated with DSSSB** or the Government of NCT of Delhi.
- The questions belong to DSSSB and are reproduced here for exam practice.
- Linked videos, notes and books belong to their creators.

Sources:
- **The 2026 paper** comes from DSSSB's answer-key sheet for 2 Dec 2026 · Shift 3. If DSSSB changes an answer after objections, its final key decides.
- **The response-sheet papers** come from freely available PDF copies published by Adda247.
- **The transcribed papers** come from yourmocktest.com (questions and answer keys only).
- **The 2026 recalled questions** are compiled from candidates' recollections shared publicly after their exams. Their wording, options and explanations are this site's.

If you hold rights to any of this material and want it removed, please open an issue.
