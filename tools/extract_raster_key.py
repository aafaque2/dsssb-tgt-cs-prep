"""Extract every question from a DSSSB answer-key page (digialm "AssessmentQPHTMLMode1") that was
printed to PDF as raster images (Microsoft Print to PDF), e.g. the 2026 per-candidate answer keys.

Such a PDF has each page twice: layer 1 is the clean page and layer 2 the same page with the
candidate's participant ID watermarked over it. Crops are cut from the clean layer, so the watermark
never reaches them. A page that only has the watermarked layer is cleaned by whitening its light,
unsaturated watermark pixels (the "pages" step reports which pages needed that).

Per question it records section, printed number, Question ID (OCR, read twice), the official key (the
green tick) and crops of the stem and each option. The crops have the tick/cross icons, option labels,
"Ans", "Q.n", "SubQuestion No" and the ID box removed, and red/green option ink turned grey, so
nothing in them reveals the answer.

Usage:
  py -I tools/extract_raster_key.py pages <pdf> <pages_dir>
  powershell -File tools/ocr_words.ps1 -ListFile <pages_dir>/list.txt -OutFile <pages_dir>/ocr.jsonl
  py -I tools/extract_raster_key.py crops <pages_dir> <paper_id> <out_dir> [--scale 0.75]
Outputs: <out_dir>/img/<paper_id>/<n>.png, <n>_1.png .. <n>_4.png and <out_dir>/raw/<paper_id>.json
"""
import json
import os
import re
import sys
from collections import Counter, OrderedDict

import numpy as np
import pymupdf as fitz
from PIL import Image

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
MODE = sys.argv[1]


def to_arr(pix):
    if pix.n not in (3, 4) or pix.colorspace is None or pix.colorspace.n != 3:
        pix = fitz.Pixmap(fitz.csRGB, pix)
    return np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)[:, :, :3]


def wm_like(a):
    """Pixels that look like the watermark: light and unsaturated (but not white)."""
    a = a.astype(np.int16)
    lum, sat = a.mean(2), a.max(2) - a.min(2)
    return (sat < 20) & (lum > 200) & (lum < 247)


def clean_watermark(a):
    """Whiten the light grey watermark. Text is dark (black) or saturated (red/green), so it survives."""
    b = a.astype(np.int16)
    lum, sat = b.mean(2), b.max(2) - b.min(2)
    out = a.copy()
    out[(sat < 40) & (lum >= 190)] = 255
    return out


# ============================================================================ step 1: pages
if MODE == "pages":
    pdf, pages_dir = sys.argv[2], sys.argv[3]
    os.makedirs(pages_dir, exist_ok=True)
    doc = fitz.open(pdf)
    info_out, paths = [], []
    for pno in range(doc.page_count):
        page = doc[pno]
        layers = sorted(page.get_image_info(xrefs=True), key=lambda i: i["number"])
        arrs = [to_arr(fitz.Pixmap(doc, i["xref"])) for i in layers]
        if len(arrs) == 2:
            # the clean layer has far fewer watermark-like pixels
            cnt = [int(wm_like(x).sum()) for x in arrs]
            k = int(np.argmin(cnt))
            a, how = arrs[k], f"clean layer {k + 1} (watermark-like px {cnt[k]} vs {cnt[1 - k]})"
            assert cnt[1 - k] > 1.4 * max(cnt[k], 1), (pno + 1, cnt)
        elif len(arrs) == 1:
            a, how = clean_watermark(arrs[0]), "single watermarked layer, watermark whitened"
        else:
            raise SystemExit(f"page {pno + 1}: {len(arrs)} images")
        path = os.path.join(pages_dir, f"p{pno + 1:02d}.png")
        Image.fromarray(np.ascontiguousarray(a)).save(path)
        info_out.append(dict(page=pno + 1, how=how, w=a.shape[1], h=a.shape[0]))
        paths.append(os.path.abspath(path))
        if "single" in how or pno == 0:
            print(f"page {pno + 1}: {how}")
    json.dump(info_out, open(os.path.join(pages_dir, "pages.json"), "w"), indent=1)
    open(os.path.join(pages_dir, "list.txt"), "w").write("\n".join(paths) + "\n")
    print(f"{doc.page_count} pages -> {pages_dir}")
    sys.exit(0)

# ============================================================================ step 2: crops
pages_dir, paper_id, out_dir = sys.argv[2], sys.argv[3], sys.argv[4]
SCALE = float(sys.argv[sys.argv.index("--scale") + 1]) if "--scale" in sys.argv else 0.75
PAD = 8           # px of white kept around a crop (at page resolution)
COLOR_MIN = 120   # connected saturated pixels that make a stem a colour figure (kept in colour)
img_dir = os.path.join(out_dir, "img", paper_id)
raw_dir = os.path.join(out_dir, "raw")
os.makedirs(img_dir, exist_ok=True)
os.makedirs(raw_dir, exist_ok=True)

pinfo = json.load(open(os.path.join(pages_dir, "pages.json")))
OCR = {}
for line in open(os.path.join(pages_dir, "ocr.jsonl"), encoding="utf-8-sig"):
    r = json.loads(line)
    m = re.search(r"p(\d+)\.png$", r["path"])
    lines = []
    for ln in r["lines"] or []:
        ws = ln["w"] if isinstance(ln["w"][0], list) else [ln["w"]]
        x0 = min(w[0] for w in ws); y0 = min(w[1] for w in ws)
        x1 = max(w[0] + w[2] for w in ws); y1 = max(w[1] + w[3] for w in ws)
        lines.append(dict(t=ln["t"], box=(x0, y0, x1, y1), words=ws))
    OCR[int(m.group(1))] = lines


def runs(idx, gap=1):
    if len(idx) == 0:
        return []
    return [(int(r[0]), int(r[-1])) for r in np.split(idx, np.nonzero(np.diff(idx) > gap)[0] + 1)]


SECTION_NAMES = ["General Awareness", "General Intelligence and Reasoning Ability", "Arithmetical and Numerical Ability",
                 "Hindi Language and Comprehension", "English Language and Comprehension", "Teaching Methodology"]


def canon_section(t, disc_seen):
    name = re.sub(r"^Section\s*:\s*", "", t).strip()
    if re.match(r"(?i)discipl", name):
        return f"Discipline{disc_seen + 1}", True  # OCR reads "Discipline1" as "Disciplinel": number by order
    best = max(SECTION_NAMES, key=lambda s: len(set(s.lower().split()) & set(name.lower().split())))
    assert set(best.lower().split()) & set(name.lower().split()), ("unknown section", t)
    return best, False


# ---------------------------------------------------------------- scan pages: boxes, icons, sections
questions, sections, problems = [], [], []
disc = 0
PAGES = {}
for pi in pinfo:
    pg = pi["page"]
    a = np.asarray(Image.open(os.path.join(pages_dir, f"p{pg:02d}.png")).convert("RGB"))
    PAGES[pg] = a
    b = a.astype(np.int16)
    R, G, B = b[..., 0], b[..., 1], b[..., 2]
    lum, sat = b.mean(2), b.max(2) - b.min(2)
    H, W = lum.shape
    gray = (sat < 25) & (lum > 110) & (lum < 215)
    vl = runs(np.nonzero(gray.mean(0) > 0.5)[0])
    L = vl[0][1] if vl and vl[0][0] < 300 else None   # left box border (end)
    RB = vl[-1][0] if vl and vl[-1][0] > W - 300 else None
    assert L is not None and RB is not None, (pg, vl)
    hl = runs(np.nonzero(gray[:, L + 20:RB - 20].mean(1) > 0.85)[0])
    for ln in OCR[pg]:
        if re.match(r"^Section\s*:", ln["t"]):
            name, was_disc = canon_section(ln["t"], disc)
            disc += was_disc
            sections.append((pg, ln["box"][1], name))
    # icons: red cross / green tick in the icon column
    red = (sat > 80) & (R - G > 60) & (R - B > 60)
    grn = (sat > 50) & (G - R > 40) & (G - B > 20)
    zx0, zx1 = L + 115, L + 178  # icons end by L+175; the label digit starts after L+183
    zone = red[:, zx0:zx1] | grn[:, zx0:zx1]
    icons = []
    for y0, y1 in runs(np.nonzero(zone.sum(1) >= 3)[0], gap=4):
        if not 18 <= y1 - y0 + 1 <= 48:
            problems.append(f"p{pg} odd icon-zone run y={y0}-{y1}")
            continue
        nr, ng = int(red[y0:y1 + 1, zx0:zx1].sum()), int(grn[y0:y1 + 1, zx0:zx1].sum())
        cols = np.nonzero(zone[y0:y1 + 1].any(0))[0] + zx0
        # A long option wraps onto lines that start at L+110, under the icon column: those rows have
        # ink left of where an icon starts (L+134), so they are text, not an icon.
        if cols.min() < L + 125 or int((lum[y0:y1 + 1, L + 100:L + 125] < 175).sum()) >= 3:
            continue
        icons.append(dict(y0=y0, y1=y1, x0=int(cols.min()), x1=int(cols.max()), kind="tick" if ng > nr else "cross",
                          red=nr, grn=ng))
    # boxes between consecutive grey rules; questions = boxes with icons
    edges = [(-1, -1)] + hl + [(H, H)]
    for (a0, a1), (b0, b1) in zip(edges, edges[1:]):
        top, bot = a1 + 1, b0 - 1
        mine = [ic for ic in icons if top <= ic["y0"] and ic["y1"] <= bot]
        if not mine:
            continue
        questions.append(dict(page=pg, top=top, bot=bot, L=L, RB=RB, icons=mine))

sections.sort()
print("sections:", [(p, y, n) for p, y, n in sections])


def section_for(pg, y):
    best = None
    for p, yy, name in sections:
        if (p, yy) <= (pg, y):
            best = name
    return best


# ---------------------------------------------------------------- helpers for one question
def ink_mask(b):
    lum, sat = b.mean(2), b.max(2) - b.min(2)
    return (lum < 200) | (sat > 60)


def blank_gap(ink_rows, start, step, min_len, limit):
    """From row `start` move by `step` until a run of >= min_len blank rows; return (first, last) of it."""
    y, run0 = start, None
    while (step < 0 and y >= limit) or (step > 0 and y <= limit):
        if not ink_rows[y]:
            if run0 is None:
                run0 = y
            if abs(y - run0) + 1 >= min_len:
                # extend to the end of this blank run
                while (step < 0 and y - 1 >= limit and not ink_rows[y - 1]) or (step > 0 and y + 1 <= limit and not ink_rows[y + 1]):
                    y += step
                return (min(run0, y), max(run0, y))
        else:
            run0 = None
        y += step
    return None


def neutralize(rgb):
    """Answer ink (red/green) and black text -> clean grey on white, the same for every colour.

    Grey comes from luma, which JPEG keeps at full resolution, so red and green text end up equally
    sharp (the chroma channels are subsampled and smeared, which made red options look speckled).
    Ink is normalised to the crop's darkest text, and faint halos (JPEG ringing, icon glow) are cut."""
    a = rgb.astype(np.int32)
    ink = 255 - (a[:, :, 0] * 299 + a[:, :, 1] * 587 + a[:, :, 2] * 114) // 1000
    txt = ink[ink > 25]
    full = max(int(np.percentile(txt, 98)), 60) if txt.size else 255
    lo = 0.22 * full
    v = np.clip((ink - lo) * 255 / max(full - lo, 1), 0, 255)
    return (255 - v).astype(np.uint8)


def colour_figure(rgb):
    b = rgb.astype(np.int16)
    sat = (b.max(2) - b.min(2)) > 90
    p = np.pad(sat, 1)
    nb = sum(p[1 + dy:1 + dy + sat.shape[0], 1 + dx:1 + dx + sat.shape[1]] for dy in (-1, 0, 1) for dx in (-1, 0, 1)) - sat
    return int((sat & (nb >= 4)).sum())


def trim(arr, ink):
    rows = np.nonzero(ink.sum(1) >= 2)[0]
    cols = np.nonzero(ink.sum(0) >= 2)[0]
    if not len(rows) or not len(cols):
        return None
    y0, y1 = max(rows.min() - PAD, 0), min(rows.max() + PAD + 1, ink.shape[0])
    x0, x1 = max(cols.min() - PAD, 0), min(cols.max() + PAD + 1, ink.shape[1])
    return np.ascontiguousarray(arr[y0:y1, x0:x1])


def save(arr, path):
    im = Image.fromarray(arr)
    if SCALE != 1:
        im = im.resize((max(1, round(im.width * SCALE)), max(1, round(im.height * SCALE))), Image.LANCZOS)
    im.save(path, optimize=True)
    return im.width, im.height


def ocr_text_in(pg, x0, y0, x1, y1, skip=(), hide=()):
    """OCR words whose centre lies in the region, in reading order. Words of lines matching `skip`
    and words whose centre falls in a `hide` rect (icons, "k." labels) are left out."""
    out = []
    for ln in OCR[pg]:
        if any(s(ln["t"]) for s in skip):
            continue
        for wx, wy, ww, wh, wt in ln["words"]:
            cx, cy = wx + ww / 2, wy + wh / 2
            if x0 <= cx <= x1 and y0 <= cy <= y1 and not any(h[0] <= cx <= h[2] and h[1] <= cy <= h[3] for h in hide):
                out.append((ln["box"][1], wx, wt))
    return " ".join(t for _, _, t in sorted(out)).strip()


# ---------------------------------------------------------------- per question
out = []
for n, q in enumerate(questions, 1):
    pg, L, RB = q["page"], q["L"], q["RB"]
    a = PAGES[pg]
    b = a.astype(np.int16)
    ink = ink_mask(b)
    icons = sorted(q["icons"], key=lambda i: i["y0"])
    if len(icons) != 4:
        problems.append(f"n={n} p{pg} box {q['top']}-{q['bot']}: {len(icons)} icons " +
                        str([(i['y0'], i['y1'], i['x0'], i['x1'], i['kind']) for i in icons]))
        print("SKIPPED", problems[-1])
        continue
    rec = dict(n=n, page=pg, section=section_for(pg, icons[0]["y0"]))
    keys = [k + 1 for k, ic in enumerate(icons) if ic["kind"] == "tick"]
    rec["key"] = keys
    if len(icons) != 4 or len(keys) != 1:
        problems.append(f"n={n} p{pg}: {len(icons)} icons, key {keys}")
    x_stem0, x_r = L + 98, RB - 4
    work = a.copy()

    # labels "k." right of each icon: the digit (full height), then the dot (a few px, on the baseline)
    strong = b.mean(2) < 175  # red, green and black text are all darker; JPEG colour bleed is lighter
    label_end = []
    for k, ic in enumerate(icons):
        yy0, yy1 = ic["y0"] - 3, ic["y1"] + 3
        x_from = ic["x1"] + 3
        band = strong[yy0:yy1 + 1, x_from:x_from + 90]
        rs = []
        for c0, c1 in runs(np.nonzero(band.any(0))[0], gap=1):
            hh = np.nonzero(band[:, c0:c1 + 1].any(1))[0]
            rs.append((c0, c1, int(hh.max() - hh.min() + 1)))
        le = None
        while rs and rs[0][2] < 10 and rs[0][0] <= 6:  # specks left of the digit (the icon's edge)
            rs = rs[1:]
        if len(rs) >= 2 and rs[0][2] >= 15 and rs[0][0] <= 30:
            for c0, c1, hgt in rs[1:3]:
                if c1 - c0 + 1 <= 8 and hgt <= 8 and c0 - rs[0][1] <= 15:
                    le = x_from + c1
                    break
        if le is None:
            problems.append(f"n={n} option {k + 1}: no 'k.' label found, runs {rs[:4]}")
            le = x_from + (rs[0][1] + 8 if rs else 30)
        label_end.append(le)
        work[yy0 - 2:yy1 + 3, ic["x0"] - 6:le + 3] = 255

    # stem / option boundaries: blank row gaps (ink measured from the label column rightwards)
    ink_rows = ink[:, x_stem0:x_r].sum(1) >= 1
    g = blank_gap(ink_rows, icons[0]["y0"] - 1, -1, 6, q["top"])
    stem_bot = (g[0] + g[1]) // 2 if g else icons[0]["y0"] - 8
    bounds = [stem_bot]
    for k in range(1, 4):
        g = blank_gap(ink_rows, icons[k]["y0"] - 1, -1, 5, icons[k - 1]["y1"] + 1)
        bounds.append((g[0] + g[1]) // 2 if g else icons[k]["y0"] - 6)
        if not g:
            problems.append(f"n={n}: no blank gap above option {k + 1}")
    g = blank_gap(ink_rows, icons[3]["y1"] + 1, 1, 12, q["bot"])
    opt_end = g[0] + 2 if g else icons[3]["y1"] + 12
    if not g:
        problems.append(f"n={n}: no blank gap below option 4")
    bounds.append(opt_end)

    # A long option wraps: its later lines start at the left of the option cell, its first line after
    # the (now blank) icon and label. The correct option's label sits a few px further right, so that
    # indent would give the key away: move every wrapped option's first line to the cell's left edge.
    wink = ink_mask(work.astype(np.int16))
    for k, ic in enumerate(icons):
        f0, f1 = ic["y0"] - 5, ic["y1"] + 7
        below = wink[f1:bounds[k + 1], x_stem0:x_r]
        first = wink[f0:f1, x_stem0:x_r]
        if not below.any() or not first.any():
            continue
        w0 = int(np.nonzero(below.any(0))[0].min()) + x_stem0
        c0 = int(np.nonzero(first.any(0))[0].min()) + x_stem0
        if c0 - w0 > 20:
            seg = work[f0:f1, c0:x_r].copy()
            work[f0:f1, w0:x_r] = 255
            work[f0:f1, w0:w0 + seg.shape[1]] = seg
            rec.setdefault("unindented", []).append(k + 1)

    # QID box: everything after the options; the IDs are OCR'd numbers right of x = L + 1400
    idl = [ln for ln in OCR[pg] if opt_end - 5 <= (ln["box"][1] + ln["box"][3]) / 2 <= q["bot"] and ln["box"][0] > L + 1350]
    nums = []
    for ln in sorted(idl, key=lambda z: (z["box"][1], z["box"][0])):
        for w in ln["words"]:
            d = re.sub(r"[^0-9]", "", w[4])
            if len(d) >= 10:
                nums.append(((w[1] + w[3] / 2), d))
    nums.sort()
    rec["qid"] = nums[0][1] if nums else None
    rec["option_ids"] = [d for _, d in nums[1:5]]
    if len(nums) != 5:
        problems.append(f"n={n}: {len(nums)} ID numbers OCR'd")

    # white out "SubQuestion No : n" (comprehension boxes) and keep the stem's OCR text
    is_sub = lambda t: t.startswith("SubQuestion")
    for ln in OCR[pg]:
        x0, y0, x1, y1 = ln["box"]
        if is_sub(ln["t"]) and q["top"] <= y0 <= stem_bot:
            work[y0 - 4:y1 + 5, max(x0 - 6, 0):x1 + 8] = 255
            rec["sub"] = True

    # stem crop
    reg = work[q["top"] + 2:stem_bot, x_stem0:x_r]
    regb = reg.astype(np.int16)
    sup = colour_figure(reg)
    arr = reg if sup >= COLOR_MIN else neutralize(reg)
    t = trim(arr, ink_mask(regb))
    rec["stem"] = None
    if t is not None:
        w, h = save(t, os.path.join(img_dir, f"{n}.png"))
        rec["stem"] = dict(src=f"img/{paper_id}/{n}.png", w=w, h=h)
    rec["colour_stem"] = sup >= COLOR_MIN
    # a horizontal scroll bar in the stem means the print cut off part of the question
    sb = (np.abs(regb.mean(2) - 168) < 30) & ((regb.max(2) - regb.min(2)) < 15)
    rows = [y for y in range(sb.shape[0]) if any(r1 - r0 >= 150 for r0, r1 in runs(np.nonzero(sb[y])[0]))]
    if any(r1 - r0 + 1 >= 8 for r0, r1 in runs(np.array(rows, dtype=int))):
        rec["scrollbar"] = True
        problems.append(f"n={n}: scroll bar in the stem (content cut off in the print?)")
    rec["stem_text"] = ocr_text_in(pg, x_stem0, q["top"], x_r, stem_bot, skip=(is_sub, lambda t: t.startswith("Comprehension")))

    # option crops
    rec["options"], rec["option_text"] = [], []
    for k, ic in enumerate(icons):
        y0, y1 = bounds[k], bounds[k + 1]
        reg = work[y0:y1, x_stem0:x_r]  # wrapped lines start under the icon; icon and label are whited out
        g2 = neutralize(reg)
        t = trim(g2, g2 < 200)
        if t is None:
            rec["options"].append(None)
            problems.append(f"n={n}: option {k + 1} blank")
        else:
            w, h = save(t, os.path.join(img_dir, f"{n}_{k + 1}.png"))
            rec["options"].append(dict(src=f"img/{paper_id}/{n}_{k + 1}.png", w=w, h=h))
        ot = ocr_text_in(pg, x_stem0, y0, x_r, y1, hide=[(ic["x0"] - 8, ic["y0"] - 8, label_end[k] + 4, ic["y1"] + 8)])
        rec["option_text"].append(re.sub(rf"^{k + 1}\s*[.,]\s*", "", ot))  # a label the OCR glued to a short option
    # second, independent reading of the key: the correct option's text is printed green, the others red
    R, G, B = b[..., 0], b[..., 1], b[..., 2]
    sat = b.max(2) - b.min(2)
    red_px = (sat > 80) & (R - G > 60) & (R - B > 60)
    grn_px = (sat > 50) & (G - R > 40) & (G - B > 20)
    colour_key = []
    for k, ic in enumerate(icons):
        y0, y1, x0 = ic["y0"] - 3, ic["y1"] + 4, ic["x1"] + 3  # the option's first line with its "k." label
        # (the label is coloured too, which matters when the option itself is a black formula image)
        if int(grn_px[y0:y1, x0:x_r].sum()) > int(red_px[y0:y1, x0:x_r].sum()):
            colour_key.append(k + 1)
    if colour_key != keys:
        problems.append(f"n={n}: key from the tick {keys} but from the option colour {colour_key}")
    rec["key_by_colour"] = colour_key == keys
    if rec["section"].startswith("Hindi"):  # the Windows OCR has no Devanagari: its reading would be noise
        rec["stem_text"], rec["option_text"] = "", ["", "", "", ""]
    rec["box"] = [q["top"], q["bot"]]
    out.append(rec)

# printed question numbers restart in every section
cnt = Counter()
for r in out:
    cnt[r["section"]] += 1
    r["qno"] = cnt[r["section"]]

json.dump({"paper": paper_id, "questions": out, "problems": problems},
          open(os.path.join(raw_dir, paper_id + ".json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)

secs = OrderedDict()
for r in out:
    secs[r["section"]] = secs.get(r["section"], 0) + 1
print(f"{paper_id}: {len(out)} questions")
for k, v in secs.items():
    print(f"   {v:3d}  {k}")
print("   keys per question:", dict(Counter(len(r["key"]) for r in out)), "| key spread:", dict(sorted(Counter(r["key"][0] for r in out if r["key"]).items())),
      "| confirmed by the option colour:", sum(1 for r in out if r.get("key_by_colour")), "of", len(out))
print("   colour stems:", [r["n"] for r in out if r["colour_stem"]])
print("   missing stem:", sum(1 for r in out if not r["stem"]), "| blank options:", sum(1 for r in out for o in r["options"] if o is None))
for p in problems:
    print("   CHECK", p)
total = sum(os.path.getsize(os.path.join(img_dir, f)) for f in os.listdir(img_dir))
print("   images: %.1f MB in %d files" % (total / 1048576, len(os.listdir(img_dir))))
