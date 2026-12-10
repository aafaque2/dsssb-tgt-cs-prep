"""Parse a yourmocktest.com PYQ page (server-rendered HTML) into question records.

Usage: py -I parse_ymt.py <page.html> <paper_id> <out.json>
Each record: section, n, stem_html, options_html[4], key (1-based, the site's marked answer),
explanation_html, images (absolute URLs referenced).
"""
import json
import re
import sys
from html.parser import HTMLParser

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}


class Node:
    __slots__ = ("tag", "attrs", "children", "parent")

    def __init__(self, tag, attrs, parent):
        self.tag, self.attrs, self.children, self.parent = tag, dict(attrs), [], parent

    def cls(self):
        return (self.attrs.get("class") or "").split()

    def find_all(self, pred):
        out = []
        for c in self.children:
            if isinstance(c, Node):
                if pred(c):
                    out.append(c)
                out.extend(c.find_all(pred))
        return out

    def find(self, pred):
        r = self.find_all(pred)
        return r[0] if r else None

    def text(self):
        return "".join(c if isinstance(c, str) else c.text() for c in self.children)

    def html(self):
        parts = []
        for c in self.children:
            if isinstance(c, str):
                parts.append(c.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;"))
            else:
                attrs = "".join(f' {k}="{(v or "").replace(chr(34), "&quot;")}"' for k, v in c.attrs.items()
                                if k in ("src", "alt", "href", "colspan", "rowspan"))
                if c.tag in VOID:
                    parts.append(f"<{c.tag}{attrs}>")
                else:
                    parts.append(f"<{c.tag}{attrs}>{c.html()}</{c.tag}>")
        return "".join(parts)


class Builder(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = Node("root", {}, None)
        self.cur = self.root

    def handle_starttag(self, tag, attrs):
        n = Node(tag, attrs, self.cur)
        self.cur.children.append(n)
        if tag not in VOID:
            self.cur = n

    def handle_startendtag(self, tag, attrs):
        self.cur.children.append(Node(tag, attrs, self.cur))

    def handle_endtag(self, tag):
        n = self.cur
        while n is not None and n.tag != tag:
            n = n.parent
        if n is not None and n.parent is not None:
            self.cur = n.parent

    def handle_data(self, data):
        self.cur.children.append(data)


src, paper_id, dst = sys.argv[1], sys.argv[2], sys.argv[3]
b = Builder()
b.feed(open(src, encoding="utf-8", errors="replace").read())

# Comprehension passages sit in a separate box (div.rounded-2xl.bg-slate-50) *before* the
# questions that use them, outside their <article>. Those questions carry a "Based on Passage"
# note. Map each such article to the latest box above it in document order.
PASSAGE_OF = {}


def _walk(n, state):
    for c in n.children:
        if not isinstance(c, Node):
            continue
        if "rounded-2xl" in c.cls() and "bg-slate-50" in c.cls():
            state["box"] = c.html().strip()
        elif c.tag == "article" and "pyq-q" in c.cls():
            mark = c.find(lambda x: "text-slate-500" in x.cls() and "mb-3" in x.cls() and "passage" in x.text().lower())
            if mark is not None:
                assert state["box"], ("passage question without a passage box", c.attrs.get("id"))
                PASSAGE_OF[id(c)] = state["box"]
        else:
            _walk(c, state)


_walk(b.root, {"box": None})

records = []
for sec in b.root.find_all(lambda n: n.tag == "section" and (n.attrs.get("aria-labelledby") or "").startswith("round-")):
    h = sec.find(lambda n: n.tag == "h3" and n.attrs.get("id", "").startswith("round-"))
    sec_name = re.sub(r"\s*\(\s*\d+\s*questions\)\s*$", "", h.text().strip()) if h else None
    for art in sec.find_all(lambda n: n.tag == "article" and "pyq-q" in n.cls()):
        m = re.search(r"-q(\d+)$", art.attrs.get("id", ""))
        qn = int(m.group(1)) if m else None
        body = art.find(lambda n: "pyq-q-text" in n.cls())
        opts_ol = art.find(lambda n: n.tag == "ol" and "pyq-opts" in n.cls())
        opts, key = [], []
        if opts_ol:
            for i, li in enumerate([c for c in opts_ol.children if isinstance(c, Node) and c.tag == "li"], 1):
                t = li.find(lambda n: "pyq-opt-text" in n.cls())
                opts.append(t.html().strip() if t else li.text().strip())
                if li.attrs.get("data-pyq-option") == "correct":
                    key.append(i)
        # Hindi version: <div class="pyq-hi"> holds the stem (.pyq-md) and option texts (.pyq-hi-text)
        hi = art.find(lambda n: "pyq-hi" in n.cls())
        stem_hi, opts_hi = "", []
        if hi:
            for c in hi.children:
                if isinstance(c, Node) and "pyq-md" in c.cls() and not stem_hi:
                    stem_hi = c.html().strip()
            opts_hi = [t.html().strip() for t in hi.find_all(lambda n: "pyq-hi-text" in n.cls())]
        # Solution: content after <p class="pyq-expl-title"> inside the answer <details>
        expl = ""
        for det in art.find_all(lambda n: n.tag == "details"):
            kids = [c for c in det.children if isinstance(c, Node)]
            title_idx = next((i for i, c in enumerate(kids) if "pyq-expl-title" in c.cls()), None)
            if title_idx is None:
                inner = det.find(lambda n: "pyq-expl-title" in n.cls())
                if inner is not None:
                    kids = [c for c in inner.parent.children if isinstance(c, Node)]
                    title_idx = kids.index(inner)
            if title_idx is not None:
                expl = "".join(c.html() for c in kids[title_idx + 1:])
        imgs = [n.attrs.get("src") for n in art.find_all(lambda n: n.tag == "img") if n.attrs.get("src")]
        records.append(dict(section=sec_name, n=qn, stem_html=body.html().strip() if body else "",
                            options_html=opts, key=key, stem_hi_html=stem_hi, options_hi_html=opts_hi,
                            explanation_html=expl.strip(), images=imgs, passage_html=PASSAGE_OF.get(id(art), "")))

json.dump({"paper": paper_id, "questions": records}, open(dst, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
from collections import OrderedDict, Counter
secs = OrderedDict()
for r in records:
    secs[r["section"]] = secs.get(r["section"], 0) + 1
print(paper_id, len(records), "questions")
for k, v in secs.items():
    print(f"  {v:3d}  {k}")
print("  options per q:", dict(Counter(len(r["options_html"]) for r in records)), "| keys per q:", dict(Counter(len(r["key"]) for r in records)))
print("  passage-based questions:", [r["n"] for r in records if r["passage_html"]])
print("  questions with images:", sum(1 for r in records if r["images"]), "| numbers:", records[0]["n"] if records else None, "..", records[-1]["n"] if records else None)
