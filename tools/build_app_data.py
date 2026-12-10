"""Build docs/data/papers.js, the question data of the site.

Inputs (under the project directory):
  content/extracted/<paper>.json   official-key papers: per-question records written by extract_paper.py
                                   (response-sheet PDFs) or extract_raster_key.py (answer-key sheets)
  content/explanations/*.json      explanations written for this site
  content/papers/<paper>.txt       papers written for this site (format below, "written papers")
  content/ocr-2023.tsv             OCR text of the 2023 questions that are images only (search, topic tags)
  <transcriptions dir>/*.json      transcribed papers, parsed by parse_ymt.py from saved pages of the
                                   third-party source. Those pages are not in the repository, so without
                                   this directory the transcribed papers are taken over unchanged from the
                                   current docs/data/papers.js (their explanations are still refreshed).

Usage: py -I tools/build_app_data.py <project dir> [<transcriptions dir>]
Writes docs/data/papers.js, and docs/data/extras.js (local only, git-ignored) when transcriptions are given.
"""
import glob
import html
import json
import os
import re
import sys
import urllib.request
from html.parser import HTMLParser

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
proj = sys.argv[1]
ymt_dir = sys.argv[2] if len(sys.argv) > 2 and os.path.isdir(sys.argv[2]) else None
app = os.path.join(proj, "docs")  # the site: GitHub Pages and Cloudflare Pages serve /docs
content = os.path.join(proj, "content")
extracted = os.path.join(content, "extracted")
# the data as last built: the source of transcribed papers when their parsed pages aren't available
PREV = {"papers": [], "questions": {}}
if os.path.exists(os.path.join(app, "data", "papers.js")):
    _s = open(os.path.join(app, "data", "papers.js"), encoding="utf-8").read()
    PREV = json.loads(_s[_s.index("=") + 1:].strip().rstrip(";"))

# --------------------------------------------------------------------------- papers
DOE = "Directorate of Education — same department as Post 41/26"
PAPERS = [
    # The 2026 exam itself, from DSSSB's own answer-key sheet for the shift (digialm, printed to PDF by
    # a candidate; tools/extract_raster_key.py). Kept as crops of that sheet with its key.
    dict(id="2026-12-02-s3", kind="crop", title="2 Dec 2026 · Shift 3", date="2026-12-02", time="5:00–7:00 PM",
         post="41/26", dept="Directorate of Education — Post 41/26, the 2026 exam itself", year=2026,
         badge="DSSSB answer key ✓", cs=0.72, explanations=False,
         source="DSSSB's own answer-key sheet for this shift, from its exam portal — every question shown exactly as printed there",
         keyNote="Official answer key: the green ✓ on DSSSB's answer-key sheet, read from the sheet itself and checked twice "
                 "(the tick and the option's colour agree for all 200 questions). Options are in the order of the sheet these "
                 "images come from: if your own sheet lists them in another order, match them by their text. "
                 "If DSSSB changes an answer after objections, its final key decides.",
         sectionNote="The sections and their order are the paper's own: General Awareness → Reasoning → Arithmetic → Hindi → "
                     "English → Discipline 1–5 → Teaching Methodology."),
    dict(id="2025-09-12-s1", kind="text", file="ymt_2025s1.json", title="12 Sep 2025 · Shift 1",
         date="2025-09-12", time="9:00–11:00 AM", post="56/24", dept=DOE, year=2025,
         source="Third-party transcription (yourmocktest.com) of the DSSSB paper",
         keyNote="Answer key as published by the source (site keys matched the official key in 71/71 checkable questions of the 1 Aug 2021 paper). Text may contain transcription slips, e.g. missing #include headers or tables.",
         sectionNote=""),
    dict(id="2023-06-24-s3", kind="crop", title="24 Jun 2023 · Shift 3", date="2023-06-24", time="4:30–6:30 PM",
         post="39/22", dept=DOE, year=2023, source="DSSSB response sheet (Adda247 copy) — questions shown exactly as printed",
         keyNote="Official answer key (green ✓ in the DSSSB response sheet).", sectionNote=""),
    dict(id="2023-06-25-s1", kind="crop", title="25 Jun 2023 · Shift 1", date="2023-06-25", time="8:30–10:30 AM",
         post="39/22", dept=DOE, year=2023, source="DSSSB response sheet (Adda247 copy) — questions shown exactly as printed",
         keyNote="Official answer key (green ✓ in the DSSSB response sheet).", sectionNote=""),
    dict(id="2023-06-25-s2", kind="crop", title="25 Jun 2023 · Shift 2", date="2023-06-25", time="12:30–2:30 PM",
         post="39/22", dept=DOE, year=2023, source="DSSSB response sheet (Adda247 copy) — questions shown exactly as printed",
         keyNote="Official answer key (green ✓ in the DSSSB response sheet).", sectionNote=""),
    dict(id="2021-08-01-s2", kind="text", file="ymt_2021-08-01-s2.json", title="1 Aug 2021 · Shift 2",
         date="2021-08-01", time="12:30–2:30 PM", post="91/20", dept=DOE, year=2021,
         source="Third-party transcription (yourmocktest.com) of the DSSSB paper",
         keyNote="Source key; cross-checked against the official ✓ key for 71 questions — all matched.",
         sectionNote="The official 2021 paper ordered sections GA → Reasoning → Arithmetic → Hindi → English and had Discipline 5 = 20 (incl. pedagogy); the source re-groups them as shown."),
    dict(id="2021-08-07-s1", kind="text", file="ymt_2021-08-07-s1.json", title="7 Aug 2021 · Shift 1",
         date="2021-08-07", time="8:30–10:30 AM", post="91/20", dept=DOE, year=2021,
         source="Third-party transcription (yourmocktest.com) of the DSSSB paper",
         keyNote="Answer key as published by the source.",
         sectionNote="The source re-groups the 2021 sections (official 2021 papers had Discipline 5 = 20 incl. pedagogy)."),
    dict(id="2021-08-07-s2", kind="text", file="ymt_2021-08-07-s2.json", title="7 Aug 2021 · Shift 2",
         date="2021-08-07", time="12:30–2:30 PM", post="91/20", dept=DOE, year=2021,
         source="Third-party transcription (yourmocktest.com) of the DSSSB paper",
         keyNote="Answer key as published by the source.",
         sectionNote="The source re-groups the 2021 sections (official 2021 papers had Discipline 5 = 20 incl. pedagogy). "
                     "Its English section (Q61–80) is a copy of 1 Aug 2021 Shift 2's, which the official 1 Aug PDF confirms; "
                     "this shift's real English section isn't available, so the mock uses those 20 questions, labelled as 1 Aug's."),
    dict(id="2024-02-07-s2", kind="crop", title="7 Feb 2024 · Shift 2 (NDMC)", date="2024-02-07", time="12:30–2:30 PM",
         post="70/23", dept="NDMC — different employer & CBSE-style syllabus; Section A is fully relevant",
         year=2024, source="DSSSB response sheet (Adda247 copy) — questions shown exactly as printed",
         keyNote="Official answer key (green ✓ in the DSSSB response sheet).", sectionNote=""),
]

# Written for this site (content/papers/*.txt): two full papers in the 2026 pattern, and the
# questions candidates recalled from the 2026 shifts already held. They are mocks only: drills,
# topic counts and the PYQ totals use the real papers above.
FULL_2026 = {"General Awareness": 20, "Reasoning": 20, "Arithmetic": 20, "Hindi": 20, "English": 20,
             "Discipline 1": 20, "Discipline 2": 20, "Discipline 3": 20, "Discipline 4": 20,
             "Discipline 5": 10, "Teaching Methodology": 10}
SAMPLE_NOTE = ("Sections in the 2026 order that candidates report: General Awareness → Reasoning → Arithmetic → Hindi → "
               "English → Discipline 1–5 → Teaching Methodology. Section B follows the 2026 mix: about 40 core CS questions, "
               "plus programming (C, C++, Java), Visual Basic 6, PHP and web, business and accounting, physics and maths.")
PAPERS += [
    dict(id="2026-recalled", kind="recalled", file="2026-recalled.txt", title="2026 shifts · questions candidates recalled",
         date="2026-11-30", time="27, 28 and 30 Nov 2026", post="41/26", year=2026,
         dept="Memory-based: what candidates of the 2026 TGT CS shifts reported",
         source="Compiled from candidates' recollections in public exam-review videos and comments, 27–30 Nov 2026",
         keyNote="Not an official paper. Each question shows the shift it was reported from. A recalled question keeps the reported "
                 "question with its wording tidied; where only the topic was recalled, the question is our reconstruction. "
                 "Options and explanations are written for this site, and every answer was checked.",
         sectionNote="Grouped like the 2026 paper: Part A in its 2026 order, then the computer science topics, then teaching methodology."),
    dict(id="sample-1", kind="sample", file="sample-1.txt", title="Sample paper 1 · 2026 pattern", date="2026-12-01",
         time="120 min", post="41/26", year=2026, dept="Written for this site — not a DSSSB paper",
         source="Written for this site as a likely 2026 paper", keyNote="Key and explanations written for this site; every answer checked.",
         sectionNote=SAMPLE_NOTE, expect=FULL_2026),
    dict(id="sample-2", kind="sample", file="sample-2.txt", title="Sample paper 2 · 2026 pattern", date="2026-12-01",
         time="120 min", post="41/26", year=2026, dept="Written for this site — not a DSSSB paper",
         source="Written for this site as a likely 2026 paper", keyNote="Key and explanations written for this site; every answer checked.",
         sectionNote=SAMPLE_NOTE, expect=FULL_2026),
]
_only = os.environ.get("ONLY_PAPERS")  # build check while a written paper is still incomplete
if _only:
    PAPERS = [m for m in PAPERS if m["kind"] not in ("sample", "recalled") or m["id"] in _only.split(",")]

SECTION_MAP = [
    (r"reason|general ability|intelligence", "Reasoning", "A"),
    (r"awareness", "General Awareness", "A"),
    (r"arithm", "Arithmetic", "A"),
    (r"english", "English", "A"),
    (r"hindi", "Hindi", "A"),
    (r"discipline\s*1", "Discipline 1", "B"),
    (r"discipline\s*2", "Discipline 2", "B"),
    (r"discipline\s*3", "Discipline 3", "B"),
    (r"discipline\s*4", "Discipline 4", "B"),
    (r"discipline\s*5", "Discipline 5", "B"),
    (r"teaching", "Teaching Methodology", "B"),
]


def norm_section(name):
    s = (name or "").lower()
    for pat, label, part in SECTION_MAP:
        if re.search(pat, s):
            return label, part
    raise ValueError(f"unknown section {name!r}")


# --------------------------------------------------------------------------- sanitizer
ALLOWED = {"p", "br", "strong", "b", "em", "i", "u", "sub", "sup", "ul", "ol", "li", "table", "thead", "tbody",
           "tr", "td", "th", "pre", "code", "span", "div", "img", "blockquote", "hr", "h4", "h5", "h6"}
VOID = {"br", "img", "hr"}


class Sanitizer(HTMLParser):
    def __init__(self, img_rewrite):
        super().__init__(convert_charrefs=True)
        self.out, self.img_rewrite, self.skip = [], img_rewrite, 0

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style"):
            self.skip += 1
            return
        if tag not in ALLOWED:
            return
        a = dict(attrs)
        extra = ""
        if tag == "img":
            src = self.img_rewrite(a.get("src") or "")
            if not src:
                return
            extra = f' src="{html.escape(src)}" alt="{html.escape(a.get("alt") or "figure")}"'
        elif tag in ("td", "th"):
            for k in ("colspan", "rowspan"):
                if a.get(k, "").isdigit():
                    extra += f' {k}="{a[k]}"'
        self.out.append(f"<{tag}{extra}>")

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)

    def handle_endtag(self, tag):
        if tag in ("script", "style"):
            self.skip = max(0, self.skip - 1)
            return
        if tag in ALLOWED and tag not in VOID:
            self.out.append(f"</{tag}>")

    def handle_data(self, data):
        if not self.skip:
            self.out.append(html.escape(data, quote=False))


def sanitize(fragment, img_rewrite):
    s = Sanitizer(img_rewrite)
    s.feed(fragment or "")
    s.close()
    out = "".join(s.out)
    out = re.sub(r"^\s*<div>(.*)</div>\s*$", r"\1", out, flags=re.S)  # drop one wrapper div
    return out.strip()


def plain(fragment):
    t = html.unescape(re.sub(r"<[^>]+>", " ", fragment or ""))
    return re.sub(r"\s+", " ", t).strip()


# --------------------------------------------------------------------------- topic tagging (Section B)
TOPICS = [
    ("Python", r"\bpython|\bdef \w+\(|print\s*\(|\btuple|\bdictionar|\bpandas|\bnumpy|matplotlib|dataframe|\.py\b|\bindentation|\blist comprehension|\bidle\b"),
    ("C / C++ & programming basics", r"#include|\bin c\b|\bloops?\b|\bwhile\s*\(|\bfor\s*\(|\bbreak\b|\bprecedence|\bstring\b|\bvariable|data type|\bidentifier|\bkeyword|\boperators?\b|\bint\s+[a-z]|actual parameter|formal parameter|function call|\bcall by|\bprintf|\bscanf|\bint main|\bc\+\+|\bcout\b|\bcin\b|\bpointer|\bmalloc|\bcalloc|\bstruct\b|\bstorage class|\bheader file|\bpreprocessor|\bc language|\bc program|\bswitch\s*\(|\bdo-?while|\bsizeof"),
    ("Java", r"\bjava\b|\bjvm\b|system\.out|\bpublic static void|\bextends\b|\bimplements\b|\bjdbc\b|\bapplet|\bservlet|\bjsp\b|\bswing\b|\bawt\b"),
    ("OOP concepts", r"object.oriented|access (modifier|specifier)|\bprotected\b|\bprivate\b|\bpublic\b|\bclassloader|\bencapsulation|\binheritance|\bpolymorphism|\babstraction|\bconstructor|\bdestructor|\boverload|\boverrid|\bvirtual function|\bfriend function"),
    (".NET / C# / VB", r"\.net\b|\.net collection|\bc#|\bvb\.net|\basp\b|\bclr\b|\bado\.net|\bvisual basic|\bcli\b"),
    ("Web technologies", r"\bhtml|\bcss\b|\bjavascript|\bjquery|\bphp\b|\bxml\b|\bdtd\b|\bdhtml|\bajax\b|web ?(page|site|browser|server)|\bhyperlink|\burl\b|\bhttps?\b|\bdom\b|\bcookie|<\s*[a-z]+\s*>|\btag\b"),
    ("DBMS & SQL", r"\bsql\b|serializab|\bschedules?\b|concurrency|two.phase locking|\block(s|ing)\b|file organi[sz]ation|sequential file|indexed file|\bolap\b|\boltp\b|data warehouse|data mining|data definition language|log-based recovery|recovery scheme|\bdatabase|\bdbms|\brdbms|normal form|normali[sz]|primary key|foreign key|candidate key|super ?key|\bselect\b.+\bfrom\b|\bjoin\b|\brelational|\ber diagram|\berd\b|\bentit(y|ies)|\btransaction|\bacid\b|\bmysql|\bschema|functional dependenc|\btuple|\bcardinality|\bdml\b|\bddl\b|\bindex(ing)?\b|\bb\+? ?tree"),
    ("Data structures & algorithms", r"\bstack\b|subset problem|sum of subset|knapsack|backtracking|branch and bound|\bqueue|linked list|binary tree|\btree\b|\bgraph\b|\bsort(ing|ed)?\b|\bsearch(ing)?\b|\bhash|\bheap\b|complexity|\bbig.?o\b|o\(n|o\(log|\balgorithm|\barray|\brecursi|divide and conquer|\bgreedy|dynamic programming|\bavl\b|spanning tree|\btraversal|\bpostfix|\bprefix|\binfix|\bdequeue|\benqueue"),
    ("Operating systems & Linux", r"operating system|\bprocess(es)?\b|\bthread|\bscheduling|\bdeadlock|\bsemaphore|\bpaging|page (fault|replacement|frame)|virtual memory|mutual exclusion|critical section|\blinux|\bunix|\bshell\b|\bchmod|\bkernel|file system|\bfork\b|getpid|system call|disk scheduling|seek time|\bthrashing|\bfragmentation|\bspooling|\bdispatcher|context switch"),
    ("Networks & security", r"\bnetwork|(public|private|secret|session) key|symmetric|asymmetric|end systems|data link|automatic repeat|repeat request|data communication|analog signal|digital signal|sine wave|\bsignals?\b|\bamplitude|\bfrequency|\bserver|\bclient|\bintranet|\bextranet|\binternet\b|\bosi\b|\btcp|\budp\b|ip address|\bipv[46]|\bsubnet|\bprotocol|\brouter|\bswitch(es|ing)\b|\bhub\b|\bbridge\b|\bgateway|\brepeater|\bethernet|\blan\b|\bwan\b|\btopology|\bencrypt|\bdecrypt|\bcipher|cryptograph|\bfirewall|\bvirus|\bmalware|\bphishing|\bcyber|\bdns\b|\bftp\b|\bsmtp|\bmodulation|\bmultiplex|\bbandwidth|transmission media|\bfib(er|re)|\bcoaxial|\bwireless|\bbluetooth|\bwi-?fi|\bgsm\b|\bcdma|mobile computing|\barq\b|sliding window|\bcrc\b|\bparity|\bmac address|\bssl\b|\btls\b|\bvpn\b|digital signature|\bauthentication|\bpki\b|\barp\b"),
    ("Digital logic & number systems", r"logic gate|distributive law|de ?morgan|absorption law|three.variable|\bmultivibrator|\bdecimal\b|place value|logic family|\bgates?\b|\bboolean|k-?map|karnaugh|flip.?flop|multiplexer|\bdecoder|\bencoder|\bcounter\b|\bbinary\b|\boctal|hexadecimal|complement|number system|\bbcd\b|gray code|\bascii\b|\bunicode|\bnand\b|\bnor\b|\bxor\b|\bxnor\b|\badder\b|\bsubtractor|sum of products|product of sums|\bminterm|\bmaxterm|\blatch"),
    ("Computer organisation", r"\bcpu\b|\bdram\b|\bsram\b|semiconductor memory|\bmemory\b|\barchitecture\b|\balu\b|control unit|\bregisters?\b|addressing mode|instruction (cycle|set|format|register)|\bcache|\bram\b|\brom\b|\beprom|\beeprom|memory hierarchy|\bpipelin|\brisc\b|\bcisc\b|\bdma\b|\binterrupt|\bbus\b|micro.?operation|microprogram|von neumann|\baccumulator|program counter|\bmar\b|\bmdr\b|\bopcode|\bi/o\b"),
    ("Software engineering", r"software engineering|\breliability|\bmttf|\bmtbf|\bfailure|\bsdlc|\bwaterfall|\bspiral|\bprototyp|\bagile|\bscrum|\btesting|white.?box|black.?box|unit test|integration test|\bregression test|\bcohesion|\bcoupling|\bcocomo|function point|\bcyclomatic|\brequirement|\bsrs\b|\bdebugging|\bpert\b|\bgantt|project management|\buml\b|use case|data flow diagram|\bdfd\b|\bverification|\bvalidation|\bmaintenance|\bsoftware metric|\bquality assurance|\brad\b"),
    ("Graphics & multimedia", r"\bgraphics|emissive|\bdisplays?\b|\brgb\b|\bcmy\b|color model|colour model|\braster|\bpixel|\bclipping|\btransformation|\brotation|\bscaling|\bcrt\b|display device|\bmultimedia|\banimation|\bphotoshop|\bjpeg|\bgif\b|\bpng\b|\bmpeg|\baudio|\bvideo|\bbezier|\bspline|\bbresenham|\bdda\b|\bshading|\brender|\bviewport|\bwindowing|aspect ratio"),
    ("Physics & electronics", r"\bwavelength|\bled\b|phase shift|\bpolari[sz]|\bretardation|\bsemiconductor|\bdiode|\btransistor|\bemf\b|\bresist(or|ance)|\bcapacit|\binductor|\bmagnet|\bsolenoid|\bvoltage|\bohm\b|\boptic|\blens\b|\bmirror|\brefracti|\bphoton|\belectrons?\b|cells? in series|\bev\b|\bphysics|\bforce\b|\bvelocity|\bacceleration|\bjoule|\bwatt\b|\bmomentum|\bgravit|\bthermal|\bwave\b|\binterference|\bdiffraction|pn junction|\bamplifier|\boscillator"),
    ("Maths & statistics", r"\bmatri(x|ces)|minimum value|maximum value|\bfunction y\b|\binterval\b|\bdeterminant|\beigen|\bderivative|differential|\bintegra(l|tion)|\blimit\b|∂|∫|\bprobabilit|\bmean\b|\bmedian\b|\bvariance|standard deviation|\bcorrelation|\bregression\b|chi.?square|\bdistribution|\bquartile|\bdeviation|\binterpolation|numerical|\bnewton|\bsimpson|\btrapezoid|\bbisection|\bpermutation|\bcombination|\bvertices|\bvertex|\bdegree of|\bset (a|b)\b|\bsets?\b.*\bunion|\bpoisson|\bbinomial|\bnormal curve|\bsampling|\bhypothesis|\brange of the data"),
    ("Accounting, business & management", r"\baccount|\bkm\b|\bknowledge\b|\btacit|decision making|\bbusiness|\bbank|\brbi\b|\binformation system|office automation|\bledger|journal entry|\bdebit|\bcredit|balance sheet|\bdepreciation|\bstock\b|\bgoodwill|profit and loss|trial balance|gross profit|\bcapital\b|\bassets?\b|\bliabilit|\beconomic|\bdemand\b|\bsupply\b|\bmarginal|\belasticity|\bmarket|\brevenue|\bmanagement\b|\borgani[sz]ation|\bdelegation|\bcontrolling|business communication|\be-?commerce|\bmis\b|management information|knowledge management|\berp\b|\bcrm\b|\bentrepreneur|\btertiary|\bsales\b|\bpurchases"),
    ("IT fundamentals & applications", r"ms[ -]?(word|excel|powerpoint|access)|\bwhatsapp|founded by|\bfounder|\bgoogle|\bmicrosoft|\bfacebook|\bsmiley|\bemoticon|picosecond|nanosecond|millisecond|\bcomputers?\b|\bvolatility|\bhadoop|\bntfs\b|\bfat32|\bspreadsheet|word processor|ctrl\s*\+|\bshortcut|input device|output device|\bprinter|\bscanner|\bkeyboard|\bmouse\b|\bmonitor\b|generation of computer|\bgeneration\b|\babacus|\beniac|\bedvac|artificial intelligence|machine learning|\biot\b|internet of things|\bcloud|big data|\bblockchain|\brobot|\bai\b|open source|\bproprietary|\bfreeware|\bshareware|\blicen[cs]e|\bcopyright|\bipr\b|intellectual property|\bpatent|\btrademark|e-?waste|digital footprint|\bnetiquette|\bit act|\bcompiler|\binterpreter|\bassembler|language translator|\boperating\b.*\bsoftware|\bemail|\be-mail|\bemoji|\bfull form|\bbit\b|\bbyte\b|\bkilobyte|\bmegabyte|\bomr\b|\bmicr\b|\bocr\b|\bdata protection|\bprivacy"),
]
PEDAGOGY = r"\bteach|\blearn|\bpedagog|\bstudent|\bclassroom|\bcurriculum|\bassessment|\bevaluation|\bpiaget|\bvygotsky|\bbloom|\bkohlberg|\bgardner|\berikson|\bskinner|\bpavlov|\bthorndike|\bnep\b|\bncf\b|\bncert\b|\brte\b|\binclusive|\bdisabilit|\bgifted|\bchild|\bschool|\blesson|\bmotivation|\bintelligence quotient|\biq\b|\bcognitive|\bconstructiv"
TOPIC_RES = [(name, re.compile(rx, re.I)) for name, rx in TOPICS]
PED_RE = re.compile(PEDAGOGY, re.I)
WEAK_RE = re.compile(r"(algorithms?|variables?|loops?|strings?|computers?|search(ing)?|sort(ing|ed)?|arrays?|servers?|clients?|internet|signals?|frequency|public|private|protected|keywords?|identifiers?|operators?|data type|generation|bit|byte|process(es)?|tags?|knowledge|business|bank|information system|decimal|architecture|failure|reliability|interval|minimum value|maximum value|account(s|ing)?|market|cost|revenue|sales|assets?|capital|stock)")


def tag_topic(section, text):
    if section == "Teaching Methodology":
        return "Teaching methodology"
    # generic words count half, so a specific term ("semaphore", "disk scheduling") beats them
    scores = []
    for i, (name, rx) in enumerate(TOPIC_RES):
        sc = sum(0.5 if WEAK_RE.fullmatch(m.group(0).strip().lower()) else 1.0 for m in rx.finditer(text))
        scores.append((sc, i, name))
    scores.sort(key=lambda z: (-z[0], z[1]))
    ped = len(PED_RE.findall(text))
    if ped >= 2 and ped > scores[0][0]:
        return "Teaching methodology"
    return scores[0][2] if scores[0][0] > 0 else "Other CS / general"


OCR = {}  # "<paper>_<n>" -> OCR text of the composite (stem + 4 options) image
ocr_file = os.path.join(content, "ocr-2023.tsv")
if os.path.exists(ocr_file):
    for line in open(ocr_file, encoding="utf-8"):
        if "\t" in line:
            pth, txt = line.rstrip("\n").split("\t", 1)
            OCR[os.path.splitext(os.path.basename(pth))[0]] = txt.strip()
print("OCR texts available:", len(OCR))


def ocr_text(pid, n):
    return OCR.get(f"{pid}_{n}", "")


# --------------------------------------------------------------------------- explanations
# Original explanations written for this site for every official-key (crop) question:
# content/explanations/<paper>__<from>-<to>.json = {"<n>": "markdown-lite text"}.
def md_lite(s):
    """Markdown-lite -> safe HTML: **bold**, *italic*, \\* for a literal asterisk, newlines."""
    s = html.escape(html.unescape(s), quote=False).replace("\\*", "\x00")
    codes = []  # `code` spans: kept verbatim (asterisks inside them are literal)

    def keep(m):
        codes.append(m.group(1).replace("\x00", "*"))
        return f"\x01{len(codes) - 1}\x01"
    s = re.sub(r"`([^`\n]+)`", keep, s)
    assert "`" not in s, "unbalanced backtick: " + s
    s = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", s)
    s = re.sub(r"(?<![\w*])\*(?=\S)(.+?)(?<=\S)\*(?![\w*])", r"<i>\1</i>", s)
    assert "*" not in s, "unbalanced/literal asterisk (escape it as \\*): " + s
    s = re.sub("\x01(\\d+)\x01", lambda m: "<code>" + codes[int(m.group(1))] + "</code>", s)
    return s.replace("\x00", "*").replace("\n", "<br>")


EXPL = {}
for f in sorted(glob.glob(os.path.join(content, "explanations", "*__*.json"))):
    _pid = os.path.basename(f).split("__")[0]
    for _n, _t in json.load(open(f, encoding="utf-8")).items():
        assert int(_n) not in EXPL.setdefault(_pid, {}), ("duplicate explanation", _pid, _n)
        EXPL[_pid][int(_n)] = md_lite(_t)

# Characters broken into U+FFFD in the saved source pages (Hindi versions only), restored by hand.
GARBLED = {
    ("2021-08-01-s2", 119): [("सॉ�+्टवेयर", "सॉफ्टवेयर")],
    ("2021-08-01-s2", 152): [("स�+फ्टवेयर", "सॉफ्टवेयर")],
    ("2021-08-07-s1", 105): [("मैट�+रिसेस", "मैट्रिसेस")],
    ("2021-08-07-s1", 108): [("लैं�+्वेजेज", "लैंग्वेजेज")],
    ("2021-08-07-s1", 144): [("ह�+\\?", "है?")],
    ("2021-08-07-s1", 195): [("मि�+्टी", "मिट्टी")],
}


# "the underlined word / segment" questions whose underline the source lost. The segment follows
# from the options and the source's own answer notes; it is underlined in the question's last paragraph.
UNDERLINED = {
    ("2025-09-12-s1", 66): "impeccable",
    ("2025-09-12-s1", 81): "हस्ताक्छर",
    ("2021-08-01-s2", 63): "interest field",
    ("2021-08-01-s2", 67): "when",
    ("2021-08-07-s1", 68): "in regards to",
    ("2021-08-07-s1", 69): "comes to",
    ("2021-08-07-s2", 63): "interest field",  # copy of 1 Aug S2 Q63 (copied English section)
    ("2021-08-07-s2", 67): "when",            # copy of 1 Aug S2 Q67
    ("2021-08-07-s2", 81): "हाय",
    ("2021-08-07-s2", 83): "बुढ़ापा",  # precomposed ढ़ as in the source
}


# Questions the source transcribed incompletely. The app shows the note above the question.
SOURCE_NOTES = {
    ("2025-09-12-s1", 175): "Incomplete in the source: the amounts for Purchases, Sales, Wages, Opening Stock and Gross Profit are missing, so this question can't be solved as given.",
    ("2021-08-01-s2", 60): "The source lost the exponents: the expression is 7^29 − 7^30 − 7^31 + 7^32.",
    ("2021-08-07-s2", 52): "The pie chart in the source is badly drawn: the hatch patterns are lost and the 32% label sits outside M's black slice. The explanation reads M = 32%.",
    ("2021-08-07-s2", 15):"Damaged in the source: the answer options are unrelated pictures, not figures from the series.",
    ("2021-08-07-s1", 137):"Symbol (i) is a blank image in the source. Going by the key, it is the ellipse (oval) used for attributes.",
    ("2025-09-12-s1", 177):"Incomplete in the source: the right-hand side of the equation is missing. With the keyed answer it must be 72e^(3x).",
    # shown during the test too, so it must not give the answer away (the explanation has the rest)
    ("2026-12-02-s3", 43): "Part of this question is cut off. On DSSSB's answer-key sheet it sits in a scroll box, and only its "
                           "first and last lines (and a stray \"2570\") made it into the print. The hidden line gives how much "
                           "the class average went up because of the wrong entry.",
}


def underline(pid, rec):
    seg = UNDERLINED.get((pid, rec["n"]))
    if not seg:
        return
    head, sep, last = rec["html"].rpartition("<p>")
    import unicodedata  # Devanagari nukta letters (ढ़) can be stored precomposed or decomposed
    seg = next((s for s in (seg, unicodedata.normalize("NFD", seg), unicodedata.normalize("NFC", seg)) if s in last), seg)
    assert sep and last.count(seg) == 1, ("underline target not unique in last paragraph", pid, rec["n"], seg)
    rec["html"] = head + sep + last.replace(seg, f"<u>{seg}</u>")


def fix_garbled(pid, rec):
    for pat, good in GARBLED.get((pid, rec["n"]), []):
        hits = 0
        for k in ("html", "hi"):
            if k in rec:
                rec[k], n = re.subn(pat, good, rec[k])
                hits += n
        for k in ("oh", "ohi"):
            for i, o in enumerate(rec.get(k, [])):
                rec[k][i], n = re.subn(pat, good, o)
                hits += n
        assert hits, ("garbled fix did not apply", pid, rec["n"], pat)
    assert "�" not in json.dumps(rec, ensure_ascii=False), ("broken character left", pid, rec["n"])


# --------------------------------------------------------------------------- written papers
# Papers written for this site (kind "sample") and the 2026 recalled-question paper (kind "recalled")
# are kept as plain text in content/papers/<id>.txt:
#   @section <name>       start a section (names as in SECTION_MAP)
#   @passage ... @end     a comprehension passage (blank line = new paragraph); the questions that
#                         follow use it until the next @section or @nopassage
#   Q: text               question; following lines continue it (``` fences = code, | rows = table,
#                         __x__ = underlined, **x** = bold, `x` = code)
#   - option / * option   four options, the correct one marked with *
#   E: text               explanation (markdown-lite, may continue on following lines)
#   R: <shift> | r|t      recalled paper only: where it was reported; r = question recalled,
#                         t = only the topic was recalled (the question is a reconstruction)
#   ;; comment
def _inline(s):
    s = md_lite(s)
    return re.sub(r"__(.+?)__", r"<u>\1</u>", s)


def _qhtml(lines):
    out, code, table = [], None, []

    def flush_table():
        if table:
            rows = []
            for k, r in enumerate(table):
                cells = [c.strip() for c in r.strip().strip("|").split("|")]
                tag = "th" if k == 0 else "td"
                rows.append("<tr>" + "".join(f"<{tag}>{_inline(c)}</{tag}>" for c in cells) + "</tr>")
            out.append("<table>" + "".join(rows) + "</table>")
            table.clear()
    for ln in lines:
        if ln.strip().startswith("```"):
            if code is None:
                flush_table()
                code = []
            else:
                out.append("<pre>" + html.escape("\n".join(code), quote=False) + "</pre>")
                code = None
            continue
        if code is not None:
            code.append(ln.rstrip())
            continue
        if ln.strip().startswith("|"):
            table.append(ln)
            continue
        flush_table()
        if ln.strip():
            out.append("<p>" + _inline(ln.strip()) + "</p>")
    assert code is None, ("unclosed code fence", lines)
    flush_table()
    return "".join(out)


def parse_qtxt(path):
    passages, qs = [], []
    sec = cur = None
    pg = None
    mode = None  # "q", "e", "passage"
    buf = []
    lines = open(path, encoding="utf-8").read().split("\n")

    def finish():
        nonlocal cur
        if cur is None:
            return
        n = len(qs) + 1
        assert len(cur["opts"]) == 4, (path, n, "needs 4 options", cur["opts"])
        assert sum(1 for c, _ in cur["opts"] if c) == 1, (path, n, "needs exactly one correct option")
        texts = [t for _, t in cur["opts"]]
        assert len(set(t.lower() for t in texts)) == 4, (path, n, "duplicate options", texts)
        assert cur["ex"].strip(), (path, n, "missing explanation")
        rec = {"n": n, "sec": cur["sec"], "qlines": cur["qlines"], "opts": texts,
               "key": 1 + [c for c, _ in cur["opts"]].index(True), "ex": cur["ex"].strip()}
        if cur["pg"] is not None:
            rec["pg"] = cur["pg"]
        if cur.get("rep"):
            rec["rep"], rec["how"] = cur["rep"]
        qs.append(rec)
        cur = None
    for raw in lines + ["@eof"]:
        ln = raw.rstrip("\r")
        if mode == "passage":
            if ln.strip() == "@end":
                paras = [" ".join(p.split("\n")).strip() for p in "\n".join(buf).split("\n\n") if p.strip()]
                passages.append("".join("<p>" + _inline(p) + "</p>" for p in paras))
                pg, mode, buf = len(passages) - 1, None, []
            else:
                buf.append(ln)
            continue
        if ln.startswith(";;"):
            continue
        if cur is not None and mode == "q" and cur["opts"] == [] and not re.match(r"^[-*] |^@|^Q:|^E:|^R:", ln):
            cur["qlines"].append(ln)  # question text continues (code, tables, more lines)
            continue
        if ln.startswith("@"):
            finish()
            word = ln.split()[0]
            if word == "@section":
                sec = ln[len("@section"):].strip()
                norm_section(sec)
                pg = None
            elif word == "@passage":
                mode, buf = "passage", []
            elif word == "@nopassage":
                pg = None
            elif word == "@eof":
                pass
            else:
                raise ValueError((path, "unknown directive", ln))
            if word != "@passage":
                mode = None
            continue
        if ln.startswith("Q:"):
            finish()
            assert sec, (path, "question before any @section")
            cur = {"sec": sec, "qlines": [ln[2:].strip()], "opts": [], "ex": "", "pg": pg}
            mode = "q"
        elif re.match(r"^[-*] ", ln) and cur is not None and mode == "q":
            cur["opts"].append((ln[0] == "*", ln[2:].strip()))
        elif ln.startswith("E:") and cur is not None:
            cur["ex"] = ln[2:].strip()
            mode = "e"
        elif ln.startswith("R:") and cur is not None:
            rep, _, how = ln[2:].partition("|")
            assert how.strip() in ("r", "t"), (path, "R: needs | r or | t", ln)
            cur["rep"] = (rep.strip(), how.strip())
        elif mode == "e" and cur is not None and ln.strip():
            cur["ex"] += "\n" + ln.strip()
        elif not ln.strip():
            if mode == "e":
                mode = None
        else:
            raise ValueError((path, "stray line", ln))
    return passages, qs


# --------------------------------------------------------------------------- build
data = {"version": 1, "papers": [], "questions": {}}
REUSED = []  # transcribed papers taken over from the last build
EXTRAS = {}  # paper -> {question number: explanation html}  (local-only, never published)
stats = []
for meta in PAPERS:
    pid = meta["id"]
    qs_out = []
    if meta["kind"] == "crop":
        raw = json.load(open(os.path.join(extracted, pid + ".json"), encoding="utf-8"))
        for q in raw["questions"]:
            sec, part = norm_section(q["section"])
            assert len(q["key"]) == 1 and q["stem"] and all(q["options"]), (pid, q["n"])
            stem_txt = (q.get("stem_text") or "").strip()
            opt_txt = " ".join(q.get("option_text") or [])
            if len(stem_txt) < 15:  # image-based question: use OCR of the composite (stem + options)
                stem_txt = ocr_text(pid, q["n"])
                opt_txt = ""
            rec = {
                "n": q["n"], "sec": sec, "part": part, "qno": q["qno"], "qid": q["qid"], "key": q["key"][0],
                "stem": [q["stem"]["w"], q["stem"]["h"]], "opts": [[o["w"], o["h"]] for o in q["options"]],
                "txt": stem_txt[:400],
            }
            if part == "B":
                rec["tp"] = tag_topic(sec, stem_txt + " " + opt_txt)
            ex = EXPL.get(pid, {}).get(q["n"])
            assert ex or not meta.get("explanations", True), ("missing explanation", pid, q["n"])
            if ex:
                rec["ex"] = ex
                if "⚠" in ex:
                    rec["kw"] = 1  # explanation disputes the official key
            if (pid, q["n"]) in SOURCE_NOTES:
                rec["note"] = SOURCE_NOTES[(pid, q["n"])]
            qs_out.append(rec)
    elif meta["kind"] in ("sample", "recalled"):
        passages, written = parse_qtxt(os.path.join(content, "papers", meta["file"]))
        import random
        for q in written:
            # The text files list the correct option wherever it was written; shuffle every question
            # (seeded, so each build is identical) so the answers spread evenly over 1–4. "Only I /
            # Both / Neither"-style option sets keep their order.
            if not any(re.match(r"(only|both|neither|all of|none of)\b", o, re.I) for o in q["opts"]):
                order = list(range(4))
                random.Random(f"{pid}#{q['n']}").shuffle(order)
                q["opts"] = [q["opts"][i] for i in order]
                q["key"] = 1 + order.index(q["key"] - 1)
            sec, part = norm_section(q["sec"])
            body = _qhtml(q["qlines"])
            rec = {"n": q["n"], "sec": sec, "part": part, "key": q["key"], "html": body,
                   "oh": [_inline(o) for o in q["opts"]], "txt": plain(body)[:400], "ex": md_lite(q["ex"])}
            if "⚠" in q["ex"]:
                rec["kw"] = 1
            if "pg" in q:
                rec["pg"] = q["pg"]
            if "rep" in q:
                rec["rep"], rec["how"] = q["rep"], q["how"]
            if part == "B":
                rec["tp"] = tag_topic(sec, plain(body) + " " + " ".join(q["opts"]))
            qs_out.append(rec)
        want = meta.get("expect")  # section sizes the paper must have, e.g. a full 200-question paper
        if want:
            got = {}
            for q in qs_out:
                got[q["sec"]] = got.get(q["sec"], 0) + 1
            assert got == want, (pid, "section sizes", got)
    elif not ymt_dir or not os.path.exists(os.path.join(ymt_dir, meta["file"])):
        # transcribed paper without its parsed source pages: keep the questions as last built,
        # with explanations refreshed from content/explanations
        old = next((p for p in PREV["papers"] if p["id"] == pid), None)
        assert old, (pid, "no parsed transcription and no earlier build of this paper")
        passages = old.get("passages", [])
        for q in PREV["questions"][pid]:
            rec = {k: v for k, v in q.items() if k not in ("dup", "borrowed")}  # both are worked out again below
            own = EXPL.get(pid, {}).get(q["n"])
            if own:  # assigning an existing key keeps its place, so an unchanged paper builds identically
                rec["ex"] = own
                if "⚠" in own:
                    rec["kw"] = 1
                else:
                    rec.pop("kw", None)
            else:  # no explanation of its own: a copy gets its original's again below
                rec.pop("ex", None)
                rec.pop("kw", None)
            qs_out.append(rec)
        REUSED.append(pid)
    else:
        raw = json.load(open(os.path.join(ymt_dir, meta["file"]), encoding="utf-8"))
        img_dir = os.path.join(app, "img", pid, "x")
        os.makedirs(img_dir, exist_ok=True)

        def rewrite(src, _pid=pid, _dir=img_dir):
            if not src.startswith("https://storage.googleapis.com/yourmocktest-papers/"):
                return ""
            name = re.sub(r"[^0-9a-f]", "", src.rsplit("/", 1)[-1].split(".")[0])[:64] + ".png"
            dst = os.path.join(_dir, name)
            if not os.path.exists(dst):
                req = urllib.request.Request(src, headers={"User-Agent": "Mozilla/5.0"})
                with urllib.request.urlopen(req, timeout=30) as r:
                    body = r.read()
                if not body.startswith(b"\x89PNG"):
                    return ""
                open(dst, "wb").write(body)
            return f"img/{_pid}/x/{name}"

        # Comprehension passages, stored once per paper (meta "passages"). The source repeats the
        # box above several questions of a section, and some saved copies have a character broken
        # into U+FFFD. All passage questions of one section share the passage: keep the cleanest copy.
        passages, psec = [], {}
        for q in raw["questions"]:
            if q.get("passage_html"):
                ph = sanitize(q["passage_html"], rewrite)
                if q["section"] not in psec or ph.count("�") < passages[psec[q["section"]]].count("�"):
                    if q["section"] in psec:
                        passages[psec[q["section"]]] = ph
                    else:
                        psec[q["section"]] = len(passages)
                        passages.append(ph)
        assert not any("�" in p for p in passages), (pid, "no clean copy of a passage")
        for q in raw["questions"]:
            sec, part = norm_section(q["section"])
            assert len(q["key"]) == 1 and len(q["options_html"]) == 4, (pid, q["n"])
            pg = psec[q["section"]] if q.get("passage_html") else None
            rec = {
                "n": q["n"], "sec": sec, "part": part, "key": q["key"][0],
                "html": sanitize(q["stem_html"], rewrite),
                "oh": [sanitize(o, rewrite) for o in q["options_html"]],
                "txt": plain(q["stem_html"])[:400],
            }
            if pg is not None:
                rec["pg"] = pg
            own = EXPL.get(pid, {}).get(q["n"])  # explanation written for this site
            if own:
                rec["ex"] = own
                if "⚠" in own:
                    rec["kw"] = 1  # explanation disputes the source key
            # Explanations are the source site's own writing: keep them out of the public data
            # file and write them to a local-only extras file (git-ignored) instead.
            ex = sanitize(q["explanation_html"], rewrite)
            if ex:
                EXTRAS.setdefault(pid, {})[str(q["n"])] = ex
            if q.get("stem_hi_html"):
                rec["hi"] = sanitize(q["stem_hi_html"], rewrite)
                if len(q.get("options_hi_html") or []) == 4:
                    rec["ohi"] = [sanitize(o, rewrite) for o in q["options_hi_html"]]
            if part == "B":
                rec["tp"] = tag_topic(sec, plain(q["stem_html"]) + " " + " ".join(plain(o) for o in q["options_html"]))
            fix_garbled(pid, rec)
            underline(pid, rec)
            if (pid, q["n"]) in SOURCE_NOTES:
                rec["note"] = SOURCE_NOTES[(pid, q["n"])]
            qs_out.append(rec)

    # section layout in paper order
    sections = []
    for q in qs_out:
        if not sections or sections[-1]["name"] != q["sec"]:
            sections.append({"name": q["sec"], "part": q["part"], "start": q["n"], "count": 0})
        sections[-1]["count"] += 1
    m = {k: v for k, v in meta.items() if k not in ("file", "expect", "explanations")}
    m["sections"] = sections
    if meta["kind"] != "crop" and passages:
        m["passages"] = passages
        print(f"{pid}: {len(passages)} passages for questions", [q["n"] for q in qs_out if "pg" in q])
    m["count"] = len(qs_out)
    data["papers"].append(m)
    data["questions"][pid] = qs_out
    stats.append((pid, len(qs_out), " | ".join(f"{s['name']}:{s['count']}" for s in sections)))

# --------------------------------------------------------------------------- duplicates
# Identical questions (same stem, options and key) across the transcribed papers. Each later
# copy gets dup = ref of the first occurrence. The app keeps copies in their own paper's mock
# but leaves them out of drills and counts, so nobody practises the same question twice.
def _norm(h):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", h or ""))).strip().lower()


_first = {}
for meta in PAPERS:
    if meta["kind"] != "text":  # only the transcribed papers can contain copies
        continue
    for q in data["questions"][meta["id"]]:
        if "html" not in q:
            continue
        sig = (_norm(q["html"]), tuple(_norm(o) for o in q["oh"]), q["key"])
        if sig in _first:
            q["dup"] = _first[sig]
        else:
            _first[sig] = f"{meta['id']}#{q['n']}"

# Whole sections that the source copied from another paper. That shift's real section is
# missing, so its mock uses the original questions instead, labelled with their true paper.
COPIED_SECTIONS = [("2021-08-07-s2", "English", "2021-08-01-s2")]
for _pid, _sec, _src in COPIED_SECTIONS:
    _qs = [q for q in data["questions"][_pid] if q["sec"] == _sec]
    assert len(_qs) == 20 and all(q.get("dup") == f"{_src}#{q['n']}" for q in _qs), (_pid, _sec, "not a positional copy of", _src)
    for q in _qs:
        q["borrowed"] = 1
# A copy shows the explanation of the question it copies (they are written once).
_byref = {f"{pid}#{q['n']}": q for pid, qs in data["questions"].items() for q in qs}
for pid, qs in data["questions"].items():
    for q in qs:
        if "dup" in q and "ex" not in q and "ex" in _byref[q["dup"]]:
            q["ex"] = _byref[q["dup"]]["ex"]
            if _byref[q["dup"]].get("kw"):
                q["kw"] = 1
_noex = [f"{pid}#{q['n']}" for pid, qs in data["questions"].items() for q in qs if "ex" not in q]
print("questions without an explanation: %d %s" % (len(_noex), _noex[:12]))
_dups = [(f"{pid}#{q['n']}", q) for pid, qs in data["questions"].items() for q in qs if "dup" in q]
print("duplicates: %d, of which %d in copied sections; others: %s" % (
    len(_dups), sum(1 for _, q in _dups if q.get("borrowed")),
    ", ".join(f"{r} = {q['dup']}" for r, q in _dups if not q.get("borrowed"))))

os.makedirs(os.path.join(app, "data"), exist_ok=True)
js = "window.DSSSB_DATA = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n"
open(os.path.join(app, "data", "papers.js"), "w", encoding="utf-8").write(js)
if REUSED:
    print("transcribed papers taken over from the last build (no parsed pages given):", ", ".join(REUSED))
if not REUSED:  # the source's own explanations: a local-only add-on file, never published
    xjs = "window.DSSSB_EXTRAS = " + json.dumps({"explanations": EXTRAS}, ensure_ascii=False, separators=(",", ":")) + ";\n"
    open(os.path.join(app, "data", "extras.js"), "w", encoding="utf-8").write(xjs)
    print("extras.js (local only): %d explanations, %.2f MB" % (sum(len(v) for v in EXTRAS.values()), len(xjs.encode("utf-8")) / 1048576))
for s in stats:
    print(f"{s[0]}: {s[1]} questions — {s[2]}")
_ex = [q for qs in data["questions"].values() for q in qs if "ex" in q]
print("explanations in papers.js: %d (%d dispute the official key)" % (len(_ex), sum(1 for q in _ex if q.get("kw"))))
print("papers.js: %.2f MB" % (len(js.encode("utf-8")) / 1048576))
from collections import Counter
tc = Counter(q["tp"] for qs in data["questions"].values() for q in qs if "tp" in q)
print("Section B topics:", ", ".join(f"{k} {v}" for k, v in tc.most_common()))
