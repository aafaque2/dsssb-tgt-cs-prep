# Contributing

Thanks for helping make this a reliable place to practise for DSSSB TGT Computer Science. The most useful contributions are corrections: a wrong answer key, a broken question, a dead link.

- [Reporting a problem](#reporting-a-problem)
- [Sharing an answer-key sheet](#sharing-an-answer-key-sheet)
- [The accuracy rules](#the-accuracy-rules)
- [Making a change](#making-a-change)
- [Rights](#rights)

## Reporting a problem

Use the [issue forms](https://github.com/aafaque2/dsssb-tgt-cs-prep/issues/new/choose):

| Form | Use it for |
|---|---|
| **Wrong answer key** | The key or an explanation is wrong. Say which paper and which question number the app shows, and give your reasoning or a source (a textbook page, an official document, a worked solution). |
| **Broken question** | A question, option or image is missing, cut off or unreadable. |
| **Something doesn't work** | A bug in the site. Say what you did, what happened, and your device and browser. |
| **Suggest a resource** | A video, note or book that helps with a topic, and why it's good for this exam. |
| **New paper** | You have an answer-key sheet for a shift that isn't on the site. |

## Sharing an answer-key sheet

DSSSB's answer-key and response sheets show the candidate's **name, roll number and test centre**, and every page carries a watermark of their ID. **Never attach one to an issue, a pull request or a commit.** Anything posted here is public.

Open a **New paper** issue saying which date and shift you have, and the maintainer will reply with a private way to send it.

The site never shows anything personal from a sheet:
- The question crops come from a clean copy of each page that the PDF also holds, so the watermark never reaches them.
- The sheet itself is kept only on the maintainer's machine.

## The accuracy rules

People prepare for an exam with this, so a wrong fact costs marks.

- **Every question must come from a real DSSSB paper, and say which one.** Material written for the site is labelled as such:
  - the sample papers;
  - the questions rebuilt from a recalled topic.
- **Primary sources win.** A DSSSB answer key or response sheet beats a solved paper or a coaching site's key. Exam facts come from DSSSB's notices.
- **Never present something unverified as official.** If a source can't be checked, say so on the page.
- **Explanations show their working.**
  - If an explanation disagrees with the official key, start it with ⚠ and say why. The site then flags the question as *key disputed*.
  - The key shown stays the official one.

## Making a change

See [README → Development](README.md#development) for the tools, the commands and the content formats.

**Edit the sources, not the generated files.** The builds overwrite these:

| Generated file | Built by | From |
|---|---|---|
| `docs/data/papers.js` | `tools/build_app_data.py` | `content/` and the crops in `docs/img/` |
| `docs/data/resources.js` | `tools/build_resources.py` | the picks listed in that script |
| `docs/papers/`, `docs/cheat-sheets/`, `docs/resources/`, `docs/exam-pattern.html`, `docs/404.html`, `docs/site.css`, `docs/sitemap.xml`, `docs/robots.txt`, and the `<head>` block of `docs/index.html` between `site:start` and `site:end` | `tools/build_seo.mjs` | the app and its data |

The cheat sheets (`docs/data/sheets-*.js`) and the app itself (`docs/index.html`) are edited by hand.

**Before you commit:**

```
py -I tools/build_app_data.py .    # if you changed content/ or a paper
node tools/build_seo.mjs .         # after any change to the app or its data
node tests/run_all.mjs             # every suite must pass
```

**Conventions for the app:**
- Plain HTML, CSS and JavaScript in `docs/index.html`: no framework, no dependencies, no build step. It has to keep working when opened straight from the file system.
- Progress is stored in `localStorage` under `tgtcs41.v1`. A change must keep reading what earlier versions saved: nobody should lose their history.
- Check every change on a phone-sized screen and in dark mode. The tests cover both.
- Write interface text plainly: short sentences, the reader's words, no jargon.

**Privacy:**
- `research/` is git-ignored. Personal sheets and third-party material stay there.
- Before a push, check that nothing staged contains personal details or local paths.
- `tests/seo.mjs` scans every page and data file for the personal details listed in `research/private-patterns.txt`, one term per line. The check runs wherever that file exists.

## Rights

This repository is **all rights reserved** (see [LICENSE](LICENSE)). By sending a correction, a pull request or any other contribution, you agree that it may be used in this project under those terms.
