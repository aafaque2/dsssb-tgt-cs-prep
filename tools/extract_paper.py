"""Extract every question from a DSSSB/TCS response-sheet style PDF (Adda247 copies).

Per question it records section, printed number, Question ID and the official key (read
from the green-tick icon images). It writes separate crops for the stem and each option.
The crops have the tick/cross icons, option labels, Question-ID box and Adda247 watermark
removed, and red/green option ink normalised to black, so nothing in the images reveals
the answer.

Usage:
  py -I extract_paper.py <pymupdf_lib_dir> <pdf> <paper_id> <out_dir> [--zoom 2.0]
Outputs:
  <out_dir>/img/<paper_id>/<n>.png, <n>_1.png .. <n>_4.png  and  <out_dir>/raw/<paper_id>.json
"""
import json
import os
import re
import sys
from collections import Counter, OrderedDict

sys.path.insert(0, sys.argv[1])
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
import numpy as np  # noqa: E402
import pymupdf as fitz  # noqa: E402

pdf_path, paper_id, out_dir = sys.argv[2], sys.argv[3], sys.argv[4]
zoom = float(sys.argv[sys.argv.index("--zoom") + 1]) if "--zoom" in sys.argv else 2.0
COLOR_MIN = 60  # connected very-saturated pixels marking a colour figure (charts here: 210-20k, JPEG noise: <=14)

BOX_STROKE = (0.6, 0.6, 0.608)
img_dir = os.path.join(out_dir, "img", paper_id)
raw_dir = os.path.join(out_dir, "raw")
os.makedirs(img_dir, exist_ok=True)
os.makedirs(raw_dir, exist_ok=True)

doc = fitz.open(pdf_path)
q_re = re.compile(r"^Q\.\s*(\d+)$")
qid_re = re.compile(r"Question I[dD]\s*:\s*(\d+)")
sec_re = re.compile(r"^Section\s*:\s*(.+)$")
label_re = re.compile(r"^([1-4]|[A-D])\.$")


def close(c1, c2, tol=0.03):
    return c1 is not None and all(abs(a - b) <= tol for a, b in zip(c1, c2))


icon_kind = {}


def classify(xref):
    """'tick' (green) or 'cross' (red) for a small icon image."""
    if xref in icon_kind:
        return icon_kind[xref]
    kind = None
    try:
        pix = fitz.Pixmap(doc, xref)
        if pix.alpha:
            pix = fitz.Pixmap(pix, 0)
        if pix.n < 3:
            pix = fitz.Pixmap(fitz.csRGB, pix)
        a = np.frombuffer(pix.samples, dtype=np.uint8).reshape(-1, pix.n)[:, :3].astype(int)
        sat = a.max(1) - a.min(1) > 60
        if sat.sum() >= 20:
            kind = "tick" if a[sat, 1].sum() > a[sat, 0].sum() else "cross"
    except Exception:
        kind = None
    icon_kind[xref] = kind
    return kind


def inside(b, r, tol=1.0):
    return r.x0 >= b.x0 - tol and r.x1 <= b.x1 + tol and r.y0 >= b.y0 - tol and r.y1 <= b.y1 + tol


# ------------------------------------------------------------------ 1. scan pages
items, sections = [], []
for pno, page in enumerate(doc):
    boxes, qid_boxes, rules = [], [], []
    for d in page.get_drawings():
        r = d["rect"]
        if close(d.get("color"), BOX_STROKE):
            if d.get("fill") is None and r.width > 400 and r.height > 20:
                boxes.append(fitz.Rect(r))
            elif 150 < r.width < 260 and r.height > 15:
                qid_boxes.append(fitz.Rect(r))
        elif r.height < 2.5 and r.width > 4 and d.get("fill") and max(d["fill"]) < 0.5:
            rules.append(fitz.Rect(r))  # thin dark rules: underlines ("substitute the underlined word")
    boxes.sort(key=lambda r: r.y0)

    icons, images = [], []
    for info in page.get_image_info(xrefs=True):
        b = fitz.Rect(info["bbox"])
        if (b.width < 23 and b.height < 16 and b.x0 < 88 and info["xref"]
                and (info["width"], info["height"]) in ((31, 21), (16, 16))):
            kind = classify(info["xref"])
            if kind:
                icons.append((b, kind, info["xref"]))
                continue
        images.append(b)

    words = [(fitz.Rect(w[:4]), w[4]) for w in page.get_text("words")]
    lines = []
    for blk in page.get_text("dict")["blocks"]:
        for line in blk.get("lines", []):
            t = "".join(s["text"] for s in line["spans"]).strip()
            if t:
                lines.append((fitz.Rect(line["bbox"]), t))
                m = sec_re.match(t)
                if m:
                    sections.append((pno, line["bbox"][1], m.group(1).strip()))

    for b in boxes:
        qnum = qid = None
        qlabel = None
        junk_lines = []  # "SubQuestion No : n" lines inside comprehension boxes
        for r, t in lines:
            if not inside(b, r):
                continue
            m = qid_re.search(t)
            if m:
                qid = m.group(1)
            if t.startswith("SubQuestion"):
                junk_lines.append(r)
        # the "Q.n" label is its own word; it may share a line with the question text
        for wr, t in sorted(((wr, t) for wr, t in words if inside(b, wr)), key=lambda z: (z[0].y0, z[0].x0)):
            m = q_re.match(t)
            if m and wr.x0 < b.x0 + 40:
                qnum, qlabel = int(m.group(1)), wr
                break
        my_icons = sorted([(r, k, x) for r, k, x in icons if inside(b, r)], key=lambda z: z[0].y0)
        my_qidb = [q for q in qid_boxes if inside(b, q)]
        my_words = [(r, t) for r, t in words if inside(b, r)]
        my_imgs = [r for r in images if inside(b, r, tol=2)]
        items.append(dict(page=pno, box=b, qnum=qnum, qid=qid, qlabel=qlabel, icons=my_icons,
                          qid_boxes=my_qidb, words=my_words, imgs=my_imgs, junk=junk_lines,
                          rules=[r for r in rules if inside(b, r)]))

questions = [it for it in items if it["qid"]]
orphans = len(items) - len(questions)
sections.sort()


def section_for(it):
    best = None
    for p, y, name in sections:
        if (p, y) <= (it["page"], it["box"].y0 + 2):
            best = name
        else:
            break
    return best


# ------------------------------------------------------------------ 2. hide icons + watermark
for it in items:
    for _, _, x in it["icons"]:
        try:
            doc[it["page"]].delete_image(x)
        except Exception:
            pass
wm = 0
for x in range(1, doc.xref_length()):
    try:
        if doc.xref_get_key(x, "Subtype")[1] != "/Form":
            continue
        nums = [round(float(v)) for v in doc.xref_get_key(x, "BBox")[1].strip("[]").split()]
        if nums == [0, 0, 834, 719]:
            doc.update_stream(x, b" ")
            wm += 1
    except Exception:
        pass


# ------------------------------------------------------------------ 3. rendering helpers
def neutralize(pix):
    a = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)[:, :, :3].astype(np.int32)
    mn, mx = a.min(2), a.max(2)
    out = (a[:, :, 0] * 299 + a[:, :, 1] * 587 + a[:, :, 2] * 114) // 1000
    colored = (mx - mn) > 30
    if colored.any():
        ink = 255 - mn
        for mask in (colored & (a[:, :, 0] >= a[:, :, 1]), colored & (a[:, :, 0] < a[:, :, 1])):
            if mask.any():
                full = max(int(np.percentile(ink[mask], 99)), 1)
                scaled = 255 - np.clip(ink * 255 // full, 0, 255)
                out[mask] = scaled[mask]
    return out.clip(0, 255).astype(np.uint8)


def render(page, rect, pad=6, options=True):
    """Render rect trimmed to its ink (+pad); None if blank.
    Option crops: red/green answer ink normalised to black (grayscale).
    Stem crops: never answer-coloured, so keep true colour when present (charts, legends)."""
    rect = fitz.Rect(rect) & page.rect
    if rect.is_empty or rect.width < 2 or rect.height < 2:
        return None
    pix = page.get_pixmap(matrix=fitz.Matrix(zoom, zoom), clip=rect, colorspace=fitz.csRGB, alpha=False)
    rgb = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, 3)
    lum = (rgb[:, :, 0].astype(np.int32) * 299 + rgb[:, :, 1].astype(np.int32) * 587 + rgb[:, :, 2].astype(np.int32) * 114) // 1000
    if options:
        arr = neutralize(pix)
        ink = arr < 200
    else:
        # Keep true colour for colour figures. Pie/bar charts have >3% strongly saturated
        # pixels, but a line chart is mostly white and its coloured series lines (which the
        # legend refers to) cover <0.1%, as little as JPEG chroma noise around text. They differ
        # in structure: lines are connected runs, noise is scattered. So count saturated
        # pixels that have >= 4 saturated neighbours.
        sat = (rgb.max(2).astype(int) - rgb.min(2).astype(int)) > 90
        p = np.pad(sat, 1)
        nb = sum(p[1 + dy:1 + dy + sat.shape[0], 1 + dx:1 + dx + sat.shape[1]]
                 for dy in (-1, 0, 1) for dx in (-1, 0, 1)) - sat
        supported = int((sat & (nb >= 4)).sum())
        arr = rgb if supported >= COLOR_MIN else lum.astype(np.uint8)
        if "--colordebug" in sys.argv and supported:
            print(f"   colordebug n={CURRENT} supported={supported} -> {'RGB' if arr is rgb else 'gray'}")
        ink = lum < 200
    if not ink.any():
        return None
    ys, xs = np.where(ink)
    y0, y1 = max(ys.min() - pad, 0), min(ys.max() + pad + 1, ink.shape[0])
    x0, x1 = max(xs.min() - pad, 0), min(xs.max() + pad + 1, ink.shape[1])
    return np.ascontiguousarray(arr[y0:y1, x0:x1])


def save(arr, path):
    h, w = arr.shape[:2]
    cs = fitz.csRGB if arr.ndim == 3 else fitz.csGRAY
    fitz.Pixmap(cs, w, h, arr.tobytes(), False).save(path)
    return w, h


def white(page, r, grow=1.5):
    page.draw_rect(fitz.Rect(r.x0 - grow, r.y0 - grow, r.x1 + grow, r.y1 + grow), color=None, fill=(1, 1, 1), overlay=True)


# ------------------------------------------------------------------ 4. per question
out, problems = [], []
CURRENT = None
for seq, q in enumerate(questions, 1):
    CURRENT = seq
    page, b = doc[q["page"]], q["box"]
    icons = q["icons"]
    rec = dict(n=seq, section=section_for(q), qno=q["qnum"], qid=q["qid"], page=q["page"] + 1)
    # official key from tick position among the 4 option icons
    rec["key"] = [i + 1 for i, (_, k, _) in enumerate(icons) if k == "tick"] if len(icons) == 4 else []
    if len(icons) != 4 or len(rec["key"]) != 1:
        problems.append(f"n={seq} icons={len(icons)} key={rec['key']}")

    # option labels: the word right after each icon
    labels = []
    for r, _, _ in icons:
        cand = [(wr, t) for wr, t in q["words"]
                if label_re.match(t) and r.x1 - 3 <= wr.x0 <= r.x1 + 10 and wr.y1 > r.y0 - 2 and wr.y0 < r.y1 + 2]
        labels.append(min(cand, key=lambda z: z[0].x0)[0] if cand else fitz.Rect(r.x1, r.y0, r.x1 + 9, r.y1))

    # blank out everything that is not question content
    for qb in q["qid_boxes"]:
        white(page, qb, grow=2.5)
    for wr, t in q["words"]:
        if t in ("Ans",) or (q["qlabel"] is not None and wr.intersects(q["qlabel"])) or t.startswith("SubQuestion"):
            white(page, wr, grow=0.8)
    for lr in labels:
        white(page, lr, grow=0.6)
    for jr in q["junk"]:
        white(page, jr, grow=0.8)
    junk_words = {id(w) for w in q["words"] if any(jr.intersects(w[0]) for jr in q["junk"])}
    q["words"] = [w for w in q["words"] if id(w) not in junk_words]

    # stem: from box top to just above the first option row
    top_opt = min([r.y0 for r, _, _ in icons] + [lr.y0 for lr in labels]) if icons else b.y1
    stem_rect = fitz.Rect(b.x0 + 2, b.y0 + 2, b.x1 - 2, top_opt - 2.5)
    # Underlines are the target of "substitute the underlined word" questions. In at least one
    # copy (25 Jun 2023 S2 Q.1, 'widespread') the underline is in the PDF but painted over, so
    # it doesn't show: redraw any stem underline that doesn't render.
    for ul in q["rules"]:
        if stem_rect.contains(ul):
            g = page.get_pixmap(matrix=fitz.Matrix(zoom, zoom), clip=fitz.Rect(ul.x0, ul.y0 - 0.3, ul.x1, ul.y1 + 0.3),
                                colorspace=fitz.csGRAY, alpha=False)
            dark = np.frombuffer(g.samples, dtype=np.uint8).reshape(g.height, g.width) < 140
            if dark.mean(1).max() < 0.5:
                page.draw_rect(ul, color=None, fill=(0.145, 0.145, 0.145), overlay=True)
                print(f"   restored hidden underline in n={seq} at y={ul.y0:.1f}")
    arr = render(page, stem_rect, options=False)
    rec["stem"] = None
    if arr is not None:
        w, h = save(arr, os.path.join(img_dir, f"{seq}.png"))
        rec["stem"] = dict(src=f"img/{paper_id}/{seq}.png", w=w, h=h)
    rec["stem_text"] = " ".join(t for wr, t in q["words"] if inside(stem_rect, wr, tol=0.5)
                                and not (q["qlabel"] is not None and wr.intersects(q["qlabel"]))
                                and t != "Ans" and not t.startswith("SubQuestion")).strip()

    # options: content objects whose vertical centre falls in the option's band
    rec["options"], rec["option_text"] = [], []
    rows = sorted(zip([r for r, _, _ in icons], labels), key=lambda z: z[0].y0)
    grown_qidb = [fitz.Rect(r.x0 - 3, r.y0 - 3, r.x1 + 3, r.y1 + 3) for r in q["qid_boxes"]]

    def is_content_word(wr, t):
        if t in ("Ans",) or t.startswith("SubQuestion") or label_re.match(t):
            return False
        if q["qlabel"] is not None and wr.intersects(q["qlabel"]):
            return False
        return not any(g.contains(wr) for g in grown_qidb)

    content = [r for r in q["imgs"] if not any(g.contains(r) for g in grown_qidb)]
    content += [wr for wr, t in q["words"] if is_content_word(wr, t)]
    for k, (ir, lr) in enumerate(rows):
        y_top = min(ir.y0, lr.y0) - 2.5
        y_bot = (min(rows[k + 1][0].y0, rows[k + 1][1].y0) - 2.5) if k + 1 < len(rows) else b.y1 - 2
        x_left = lr.x1 + 0.6
        band = fitz.Rect(x_left, y_top, b.x1 - 2, y_bot)
        objs = fitz.Rect()
        for r in content:
            cy = (r.y0 + r.y1) / 2
            if r.x0 >= b.x0 + 15 and y_top <= cy <= y_bot:
                objs |= r
        if not objs.is_empty:
            # Crop exactly to this option's objects: they may start under the label (wrapped
            # options) or be taller than their row (images), so the plain band is not enough.
            band = fitz.Rect(objs.x0 - 1, objs.y0 - 1, objs.x1 + 1, objs.y1 + 1)
        arr = render(page, band)
        if arr is None:
            rec["options"].append(None)
            problems.append(f"n={seq} option {k + 1} blank")
        else:
            w, h = save(arr, os.path.join(img_dir, f"{seq}_{k + 1}.png"))
            rec["options"].append(dict(src=f"img/{paper_id}/{seq}_{k + 1}.png", w=w, h=h))
        rec["option_text"].append(" ".join(t for wr, t in q["words"] if inside(band, wr, tol=0.5)).strip())
    out.append(rec)

json.dump({"paper": paper_id, "questions": out, "orphan_boxes": orphans, "watermarks_hidden": wm},
          open(os.path.join(raw_dir, paper_id + ".json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)

# ------------------------------------------------------------------ 5. report
secs = OrderedDict()
for r in out:
    secs[r["section"]] = secs.get(r["section"], 0) + 1
print(f"{paper_id}: {len(out)} questions | orphan boxes {orphans} | watermark forms hidden {wm}")
for k, v in secs.items():
    print(f"   {v:3d}  {k}")
print("   keys per question:", dict(Counter(len(r["key"]) for r in out)))
print("   missing stem:", sum(1 for r in out if not r["stem"]), "| blank options:", sum(1 for r in out for o in r["options"] if o is None))
for p in problems[:15]:
    print("   CHECK", p)
total = 0
for root, _, files in os.walk(img_dir):
    total += sum(os.path.getsize(os.path.join(root, f)) for f in files)
print("   images: %.1f MB" % (total / 1048576))
