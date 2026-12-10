# Builds docs/data/resources.js: the study resources for each topic.
#
# Every pick below is checked live when this runs. YouTube videos must be public and playable,
# and their length, channel and title come from YouTube itself. Playlists must load, and their
# video counts come from the playlist page. Web pages must answer 200. The build stops if any
# YouTube item fails. A web link that fails is reported, and kept only on a slow host
# (ncert.nic.in), whose book codes were checked by hand against the chapter PDFs.
#
#   py -I tools/build_resources.py <project dir>
# The results of earlier checks are kept in content/resources-verified.json.
import sys, os, re, json, html, time, urllib.request, urllib.parse, concurrent.futures as cf

PROJ = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "..")
OUT = os.path.join(PROJ, "docs", "data", "resources.js")
CACHE = os.path.join(PROJ, "content", "resources-verified.json")
UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
      "Accept-Language": "en-US,en;q=0.9", "Cookie": "CONSENT=YES+1; SOCS=CAI"}
SLOW_OK = ("ncert.nic.in",)
# eGyanKosh answers 500 or drops the connection under load. A failure there is accepted only
# when the same link passed an earlier check (kept in CACHE with the date it passed).
FLAKY = ("egyankosh.ac.in",)

YT, PL = "https://www.youtube.com/watch?v=", "https://www.youtube.com/playlist?list="
EG = "https://egyankosh.ac.in/handle/123456789/"
NC, NCP = "https://ncert.nic.in/textbook.php?", "https://ncert.nic.in/textbook/pdf/"
GFG = "https://www.geeksforgeeks.org/"
IGNOU = "IGNOU · eGyanKosh"

# ---------------------------------------------------------------- the picks
# t: "one" (one-shot) | "quick" (quick revision) | "full" (complete study)
# A "more" entry is (label, "v:ID" | "p:ID" | url): extra links shown under the item.
def v(t, vid, name, note=None, exam=False, more=None, lang=None):
    return {"t": t, "f": "video", "yt": vid, "name": name, "note": note, "exam": exam, "more": more, "lang": lang}
def p(t, pid, name, note=None, exam=False, more=None, lang=None):
    return {"t": t, "f": "video", "pl": pid, "name": name, "note": note, "exam": exam, "more": more, "lang": lang}
def w(t, url, name, by, meta, note=None, more=None, lang="en"):
    return {"t": t, "f": "text", "url": url, "name": name, "by": by, "meta": meta, "note": note, "more": more, "lang": lang}
def b(name, by, note=None, lang=None):  # print books: no language tag unless the book is in one language only
    return {"t": "full", "f": "text", "book": True, "name": name, "by": by, "meta": "print book", "note": note, "lang": lang}

DEEPER = [  # general and university-level material, shown under 'Go deeper' in each topic
 {"id": "teaching", "items": [
   v("one", "aUWvkU9R9uk", "Child development & pedagogy: complete marathon"),
   v("one", "QsA6z4mpmxs", "National Education Policy 2020, with practice questions"),
   v("quick", "5nMW46kzdfs", "Child development & pedagogy in one-liners"),
   w("quick", "https://pib.gov.in/PressReleasePage.aspx?PRID=1642049", "NEP 2020: the Cabinet's official summary",
     "Press Information Bureau, 29 Jul 2020", "one page"),
   p("full", "PLydk8qNdwOVS4epvURgNU95TClQtNX-o8", "Child development & pedagogy: full course"),
   w("full", EG + "2318", "IGNOU B.Ed. course books", IGNOU, "free PDFs",
     note="Child development (BES-121), learning and teaching (BES-123), assessment (BES-127), inclusion (BES-128), education policy (BES-122).",
     more=[("BES-121 Childhood and Growing Up", EG + "46388"), ("BES-123 Learning and Teaching", EG + "46554"),
           ("BES-127 Assessment for Learning", EG + "46033"), ("BES-128 Creating an Inclusive School", EG + "46059"),
           ("BES-122 Contemporary India and Education", EG + "46453")]),
 ]},
 {"id": "accounting", "items": [
   v("one", "LJAISiOgVQ4", "Journal entry to balance sheet in one hour", note="Start here if you never studied commerce."),
   v("one", "WVt8fZ4M73A", "Accountancy theory in one shot (Class 11)"),
   v("one", "Nb_UvwGd5Xg", "Principles of management in one shot (Class 12)"),
   v("quick", "YLd2Kbe2TPs", "Basic accounting terms: rapid revision"),
   v("full", "Bw110tpVNJY", "All of Class 11 accountancy in one video"),
   w("full", NC + "keac1=0-7", "NCERT Accountancy XI: Financial Accounting I", "NCERT", "free textbook",
     more=[("Business Studies XII Part I: management", NC + "lebs1=0-8"),
           ("Business Studies XI Ch 2: forms of business", NCP + "kebs102.pdf"),
           ("Business Studies XI Ch 5: e-business", NCP + "kebs105.pdf"),
           ("Microeconomics XII: demand", NC + "leec2=0-5")]),
   w("full", EG + "116693", "IGNOU BCOC-131 Financial Accounting", IGNOU, "free PDFs",
     more=[("BCOS-184 E-Commerce", EG + "116704")]),
 ]},
 {"id": "networks", "items": [
   v("one", "q3Z3Qa1UNBA", "Computer networks in one shot"),
   w("quick", GFG + "computer-networks/last-minute-notes-computer-network/", "Last Minute Notes: Computer Networks", "GeeksforGeeks", "one page"),
   p("full", "PLxCzCOWd7aiGFBD2-2joCpWOLUrDLvVV_", "Computer networks: full course"),
   p("full", "PLZvdNGtLex6o", "Computer networks for DSSSB TGT CS 2026", exam=True),
   p("full", "PLBlnK6fEyqRgMCUAG0XRw78UA8qnv6jEx", "Computer networks: full course"),
   w("full", EG + "116657", "IGNOU BCS-041 Fundamentals of Computer Networks", IGNOU, "free PDFs",
     more=[("MSEI-023 Cyber Security", EG + "116710")]),
   b("Data Communications and Networking", "Behrouz A. Forouzan (McGraw Hill)"),
 ]},
 {"id": "digital", "items": [
   v("one", "pHNbm-4reIc", "Digital electronics in one shot"),
   v("quick", "MxjJqq3B6JU", "Number system conversions in one shot"),
   p("full", "PLxCzCOWd7aiGmXg4NoX6R31AsC5LeCPHe", "Digital logic: full course"),
   p("full", "PLBlnK6fEyqRjMH3mWf6kwqiTbT798eAOm", "Digital electronics: full course"),
   w("full", EG + "106418", "IGNOU MCS-202 Block 1: Data Representation and Logic Circuit", IGNOU, "free PDFs"),
   b("Digital Logic and Computer Design", "M. Morris Mano (Pearson)"),
 ]},
 {"id": "c", "items": [
   v("one", "vY9HNEqDr7s", "C programming in one shot for DSSSB TGT CS 2026", exam=True),
   v("one", "oi1ffu6lBXE", "C++ basics in one shot"),
   p("quick", "PLYsRNJEF42b0", "C programming PYQs for DSSSB, in 5 parts", exam=True,
     note="Mostly output-tracing questions. The playlist starts with the one-shot above."),
   v("full", "irqbmMNs2Bo", "C language: full course with notes"),
   p("full", "PLBlnK6fEyqRggZZgYpPMUxdY1CYkZtARR", "C programming: full course",
     more=[("The same course in Hindi", "p:PLWFj7JdiY3oFPclfV2ffB9jFwIpuPQGA0")]),
   w("full", EG + "106436", "IGNOU MCS-201 Programming in C and Python", IGNOU, "free PDFs",
     more=[("BCS-131 Programming in C++", EG + "116605")]),
   b("Let Us C", "Yashavant Kanetkar (BPB)"),
   b("Object Oriented Programming with C++", "E. Balagurusamy (McGraw Hill)"),
 ]},
 {"id": "dsa", "items": [
   v("one", "MdG0Vw9f1A4", "Data structures in one shot"),
   v("one", "J0OvDNmAWNw", "Data structures in one shot (shorter)"),
   p("full", "PLxCzCOWd7aiEwaANNt3OqJPVIxwp2ebiT", "Data structures: full course"),
   p("full", "PLdo5W4Nhv31bbKJzrsKfMpo_grxuLl8LU", "Data structures and algorithms: full course"),
   p("full", "PLDN4rrl48XKpZkf03iYFl-O29szjTrs_O", "Algorithms: full course"),
   w("full", EG + "116579", "IGNOU MCS-208 Data Structures and Algorithms", IGNOU, "free PDFs",
     more=[("BCS-042 Introduction to Algorithm Design", EG + "116695")]),
   b("Data Structures (Schaum's Outlines)", "Seymour Lipschutz (McGraw Hill)"),
 ]},
 {"id": "os", "items": [
   v("one", "xw_OuOhjauw", "Operating systems in one shot"),
   v("quick", "KlwNyagHWuk", "Operating systems in 100 minutes"),
   v("quick", "l32UR9DcjLg", "50 Linux commands"),
   w("quick", GFG + "operating-systems/last-minute-notes-operating-systems/", "Last Minute Notes: Operating Systems", "GeeksforGeeks", "one page"),
   p("full", "PLxCzCOWd7aiGz9donHRrE9I3Mwn6XdP8p", "Operating systems: full course"),
   p("full", "PLY4UFiDsb0fU", "Operating systems for DSSSB TGT CS 2026", exam=True),
   p("full", "PLBlnK6fEyqRiVhbXDGLXDk_OQAeuVcp2O", "Operating systems: full course"),
   v("full", "Byx4sgLR88E", "Linux: 100 commands in one video"),
   w("full", EG + "106429", "IGNOU MCS-203 Operating Systems", IGNOU, "free PDFs",
     more=[("MCSL-204 Windows and Linux Lab", EG + "106434")]),
   w("full", "https://linuxcommand.org/tlcl.php", "The Linux Command Line", "William Shotts", "free book (PDF)"),
   b("Operating System Concepts", "Silberschatz, Galvin & Gagne (Wiley)"),
 ]},
 {"id": "dbms", "items": [
   v("one", "YRnjGeQbsHQ", "DBMS in one shot"),
   v("one", "hlGoQC332VM", "SQL in 3 hours (MySQL)"),
   v("one", "JKnMw3HPk48", "DBMS theory and PYQs for computer-teacher exams"),
   w("quick", GFG + "dbms/last-minute-notes-dbms/", "Last Minute Notes: DBMS", "GeeksforGeeks", "one page"),
   w("quick", "https://www.w3schools.com/sql/", "SQL tutorial with runnable examples", "W3Schools", "web tutorial"),
   p("full", "PLxCzCOWd7aiFAN6I8CuViBuCdJgiOkT2Y", "DBMS: full course"),
   w("full", EG + "116597", "IGNOU MCS-207 Database Management Systems", IGNOU, "free PDFs"),
   b("Database System Concepts", "Silberschatz, Korth & Sudarshan (McGraw Hill)"),
 ]},
 {"id": "itfund", "items": [
   v("one", "agaLaSafbwc", "Computer fundamentals in one hour"),
   v("one", "KaHwJ-1Txt8", "Computer literacy marathon for KVS / NVS"),
   p("full", "PLxCzCOWd7aiGPUtEXMqeQcHYH7ACCJvz7", "Class XI computer science: full syllabus"),
   w("full", NC + "kecs1=0-11", "NCERT Computer Science XI", "NCERT", "free textbook",
     more=[("Computer Science XII", NC + "lecs1=0-13")]),
   w("full", EG + "106446", "IGNOU BCS-111 Computer Basics and PC Software", IGNOU, "free PDFs"),
   b("Computer Fundamentals", "Pradeep K. Sinha & Priti Sinha (BPB)"),
 ]},
 {"id": "maths", "items": [
   v("one", "4r-0JSfGez4", "Differential equations in one shot (Class 12)",
     more=[("Matrices", "v:QRblOWCxDdg"), ("Probability", "v:I4WvS7_rk8k")]),
   v("one", "MyPx7y2LQKA", "Mean, median and mode in one shot",
     more=[("Correlation", "v:-hHEUp57DBE"), ("Chi-square test", "v:YN4kZOnhePE")]),
   v("one", "LQOWZqNCKJo", "Numerical methods, including interpolation"),
   v("quick", "mTX9oEsrz2E", "Matrices: rapid revision (Class 12)",
     more=[("Differential equations", "v:FU4OVw05BCc"), ("Probability", "v:SRJ1B8XOP4Y")]),
   w("quick", GFG + "maths/last-minute-notes-lmns-probability-and-statistics/", "Last Minute Notes: Probability and Statistics", "GeeksforGeeks", "one page",
     more=[("Engineering Mathematics", GFG + "engineering-mathematics/last-minute-notes-engineering-mathematics/")]),
   w("full", NC + "lemh2=0-7", "NCERT Mathematics XII Part II: differential equations, probability", "NCERT", "free textbook",
     more=[("XII Part I: matrices, determinants", NC + "lemh1=0-6"), ("XI: statistics (Ch 13)", NC + "kemh1=0-14")]),
   w("full", EG + "106424", "IGNOU BCS-012 Mathematics", IGNOU, "free PDFs",
     more=[("BCS-040 Statistical Techniques", EG + "116624"), ("BCS-054 Numerical Techniques", EG + "51889")]),
 ]},
 {"id": "web", "items": [
   v("one", "QrFlM4czYnk", "HTML, CSS, XML and JavaScript in one shot", note="Made for computer-teacher exams."),
   v("one", "HcOc7P5BMi4", "HTML: complete tutorial"),
   v("quick", "nKB4OMmLxZ4", "PHP: quick revision"),
   w("quick", "https://www.w3schools.com/html/", "W3Schools: HTML", "W3Schools", "web tutorials",
     more=[("CSS", "https://www.w3schools.com/css/"), ("JavaScript", "https://www.w3schools.com/js/"),
           ("PHP", "https://www.w3schools.com/php/"), ("XML", "https://www.w3schools.com/xml/")]),
   v("full", "ESnrn1kAD4E", "CSS: complete tutorial", more=[("JavaScript: complete tutorial", "v:VlPiVmYuoqw")]),
   v("full", "1SnPKhCdlsU", "PHP tutorial with a MySQL project"),
   w("full", EG + "116731", "IGNOU BCS-053 Web Programming", IGNOU, "free PDFs"),
 ]},
 {"id": "oop", "items": [
   v("one", "bSrm9RXwBaI", "Java OOP in one shot"),
   v("one", "mlIUKyZIUUU", "OOP in C++ in one shot"),
   v("one", "vLqTf2b6GZw", "Python in 1.5 hours"),
   v("one", "hcNDHI-bVwM", "Java in one shot for DSSSB TGT CS 2026, part 1", exam=True,
     more=[("Part 2: OOP, files, exceptions", "v:3eN1ENKsefU")]),
   v("quick", "t5SN7ulOxs8", ".NET Framework architecture: CLR, CTS, CLS"),
   w("quick", "https://learn.microsoft.com/en-us/dotnet/framework/get-started/overview", "Overview of .NET Framework", "Microsoft Learn", "official docs"),
   v("full", "UrsmFxEIp5k", "Python: complete course"),
   v("full", "SuLiu5AK9Ps", "C# tutorial"),
   w("full", "https://docs.python.org/3/tutorial/", "The Python Tutorial", "Python Software Foundation", "official docs"),
   w("full", EG + "116652", "IGNOU MCS-206 Object Oriented Programming Using Java", IGNOU, "free PDFs"),
 ]},
 {"id": "coa", "items": [
   v("one", "DsK35f8wyUw", "Computer organisation and architecture in one shot"),
   w("quick", GFG + "computer-organization-architecture/last-minute-notes-computer-organization/", "Last Minute Notes: Computer Organization", "GeeksforGeeks", "one page"),
   p("full", "PLxCzCOWd7aiHMonh3G6QNKq53C6oNXGrX", "Computer organisation and architecture: full course"),
   p("full", "PLBlnK6fEyqRgLLlzdgiTUKULKJPYc0A4q", "Computer organisation and architecture: full course"),
   w("full", EG + "106417", "IGNOU MCS-202 Computer Organisation", IGNOU, "free PDFs"),
   b("Computer System Architecture", "M. Morris Mano (Pearson)"),
 ]},
 {"id": "se", "items": [
   v("one", "NlLM3sVF8wY", "Software engineering in one shot"),
   v("one", "Wnk_pArBylM", "Software engineering in one shot (shorter)"),
   v("quick", "quE7PiQoesg", "Software engineering MCQ marathon (UGC NET)"),
   p("full", "PLxCzCOWd7aiEed7SKZBnC6ypFDWYLRvB2", "Software engineering: full course"),
   w("full", EG + "116762", "IGNOU BCS-051 Introduction to Software Engineering", IGNOU, "free PDFs"),
   b("Software Engineering: A Practitioner's Approach", "Roger S. Pressman (McGraw Hill)"),
   b("Fundamentals of Software Engineering", "Rajib Mall (PHI)"),
 ]},
 {"id": "graphics", "items": [
   v("one", "ufafNJAXSnA", "Computer graphics in one shot"),
   v("one", "ou5YYKDXk9Y", "Multimedia fundamentals in one shot"),
   v("quick", "M2kBAPnr51U", "Computer graphics revision (UGC NET)"),
   p("full", "PLxCzCOWd7aiH2neELedJ9eXc8iR49oNVV", "Computer graphics: full course"),
   p("full", "PLYwpaL_SFmcAtxMe7ahYC4ZYjQHun_b-T", "Computer graphics: full course"),
   w("full", EG + "1066", "IGNOU MCS-053 Computer Graphics and Multimedia", IGNOU, "free PDFs"),
   b("Computer Graphics (C Version)", "Donald Hearn & M. Pauline Baker (Pearson)"),
 ]},
 {"id": "physics", "items": [
   v("one", "nD3TyfZploU", "Lasers, optical fibre and semiconductors in one shot"),
   v("one", "YGWiJ3xcxCA", "Semiconductor electronics in one shot (Class 12)"),
   v("quick", "58Kv2797ff4", "Polarisation: polaroids, Malus's law, Brewster's law"),
   v("quick", "Xy67j-KZytY", "Lasers in 30 minutes"),
   w("full", NC + "leph2=0-6", "NCERT Physics XII Part II", "NCERT", "free textbook",
     note="Ch 10 Wave optics (polarisation) and Ch 14 Semiconductor electronics."),
 ]},
 {"id": "arithmetic", "items": [
   v("one", "9Av7nFC1aYA", "Complete arithmetic in one class"),
   v("one", "R8k6doL6OcM", "DSSSB maths marathon (PRT / TGT / PGT)", exam=True),
   v("quick", "4wEqfieLcjs", "DSSSB maths PYQs, topic by topic", exam=True),
   w("quick", "https://www.indiabix.com/aptitude/questions-and-answers/", "Aptitude practice questions", "IndiaBIX", "practice with solutions"),
   p("full", "PLOIVkOjhZ1iFbqifq3GD3L2OBsvrqSOdZ", "SSC maths: one full class per topic"),
   b("Fast Track Objective Arithmetic", "Rajesh Verma (Arihant)"),
   b("Quantitative Aptitude for Competitive Examinations", "R.S. Aggarwal (S. Chand)"),
 ]},
 {"id": "reasoning", "items": [
   v("one", "26qqC-Q3Y3g", "Complete reasoning in one shot"),
   v("one", "B15FX8Pdf8o", "Reasoning in one shot for teacher exams (EMRS)"),
   v("quick", "7psEs3XG4VQ", "DSSSB reasoning PYQs, 2011–2024", exam=True),
   w("quick", "https://www.indiabix.com/logical-reasoning/questions-and-answers/", "Logical reasoning practice", "IndiaBIX", "practice with solutions",
     more=[("Verbal reasoning", "https://www.indiabix.com/verbal-reasoning/questions-and-answers/"),
           ("Non-verbal reasoning", "https://www.indiabix.com/non-verbal-reasoning/questions-and-answers/")]),
   p("full", "PLXTyt_wUBqQ5Yn2X5yWYxvm5OM3umkvCV", "Complete reasoning, concept by concept"),
   b("A Modern Approach to Verbal & Non-Verbal Reasoning", "R.S. Aggarwal (S. Chand)"),
 ]},
 {"id": "hindi", "items": [
   v("one", "nrYr7lpwqqs", "सम्पूर्ण हिंदी व्याकरण (complete Hindi grammar)"),
   v("one", "EiCDNKSvrYs", "DSSSB 2026 complete Hindi crash course", exam=True),
   v("quick", "kQSIRuaeAiM", "हिंदी व्याकरण एक वीडियो में (2 hours)"),
   p("full", "PLoZP2WsNfBSGhlHCoMz3TQVbD_Vyf1Dkb", "हिंदी व्याकरण: chapter by chapter"),
   b("Samanya Hindi", "Lucent Publications", lang="hi"),
 ]},
 {"id": "english", "items": [
   v("one", "OBGS4We9Ybw", "120 rules of English grammar"),
   v("one", "-jQ_EOxENdg", "English grammar marathon"),
   w("quick", "https://www.indiabix.com/verbal-ability/questions-and-answers/", "Verbal ability practice", "IndiaBIX", "practice with solutions"),
   p("full", "PLM9OY0jASMM10ePBTt_zgNSKYXDY0qHvV", "60 important rules of grammar"),
   p("full", "PLmrfuXtxLLHN5R1JprKmvacY_7RftGxXy", "Complete English course, basic to advanced"),
   b("Objective General English", "S.P. Bakshi (Arihant)"),
   b("High School English Grammar and Composition", "Wren & Martin (S. Chand)"),
 ]},
 {"id": "ga", "items": [
   v("one", "TkY_E0h5qyQ", "DSSSB GK/GS PYQs 2011–2024: marathon", exam=True),
   v("one", "OGZkdQXdbaM", "Current affairs January–September 2026: marathon"),
   v("one", "CqYa4p8PC9c", "Complete static GK in one shot"),
   v("quick", "B1uUH8zrtNU", "Current affairs January–November 2026 in one hour"),
   v("quick", "h7NbwF49ZjM", "DSSSB GK/GS: top 100 questions", exam=True),
   v("quick", "fzqAMRG-jhk", "Delhi GK for DSSSB", exam=True, note="One part of a multi-part Delhi GK series."),
   b("Lucent's General Knowledge", "Lucent Publications"),
 ]},
]

# ---------------------------------------------------------------- made for this exam
# Videos made for DSSSB TGT CS first, then close teacher-exam matches (KVS/NVS/EMRS, BPSC TRE, STET).
# t in a topic: "pyq" (PYQ practice) | "one" (one-shot) | "class" (classes and concepts) | "read".
# In a collection, t is the sub-heading. star=True puts the item under "Start here".
# site = the id of a paper on this site that the video solves ("2021" = one of the 2021 papers).
def x(t, ref, name, note=None, star=False, site=None, by=None, meta=None):
    return {"t": t, "ref": ref, "name": name, "note": note, "star": star, "site": site, "by": by, "meta": meta}
def xp(t, parts, name, note=None, star=False, site=None):  # several parts, all equal: [(label, "v:ID"), ...]
    return {"t": t, "parts": parts, "name": name, "note": note, "star": star, "site": site}

EXAM = {
 "teaching": [
   xp("pyq", [("Part 1", "v:7av9w-8GyGs"), ("Part 2", "v:AHPBger6zSQ"), ("Part 3", "v:EZ1qI0e6kmo")], "Pedagogy PYQs for DSSSB TGT CS", star=True),
   x("pyq", "v:WeGXjmUTgcA", "Teaching methodology & pedagogy PYQs (TGT CS)"),
   x("pyq", "v:fM_pnPC1qRY", "Teaching aptitude & pedagogy: every question in one video"),
   x("one", "v:S4gmYWZFRa8", "Teaching methodology for DSSSB TGT CS", star=True),
   x("one", "v:R8HwWbJYBQ0", "DSSSB 2026 teaching methodology marathon"),
   x("read", "w:https://pib.gov.in/PressReleasePage.aspx?PRID=1642049", "NEP 2020: the Cabinet's official summary",
     by="Press Information Bureau, 29 Jul 2020", meta="one page"),
 ],
 "accounting": [
   xp("pyq", [("Part 1", "v:aTf97BXGlH0"), ("Part 2", "v:lrX2ny1FTcg")], "Business, economics & accounting PYQs", star=True),
   x("pyq", "v:f6-YllZOxw4", "E-commerce & MIS PYQs"),
   x("pyq", "v:y0-PFh3gyZU", "Business computing PYQs"),
   x("class", "p:PLEUfD9BH69Fo", "Business computing, financial accounting & MIS classes for DSSSB TGT CS", star=True),
   x("class", "v:tDwVD2OiBAE", "Business economics marathon for DSSSB TGT CS"),
   x("class", "v:LJAISiOgVQ4", "Journal entry to balance sheet in one hour", note="generic; the quickest start if you never studied commerce"),
 ],
 "networks": [
   xp("pyq", [("Part 1", "v:xNoUhU9urlg"), ("Part 2", "v:ShFIeuhjy50")], "Computer networks PYQs, rapid revision", star=True),
   xp("pyq", [("Part 1", "v:eweb2JrJgXk"), ("Part 2", "v:j5vUv9Yr-m0")], "Computer networks PYQs, exam-level MCQs"),
   x("pyq", "v:NYzmtC7ivP8", "All computer networks PYQs in one video"),
   x("pyq", "v:cFgFZ2rtc50", "50 rapid-fire networking PYQs"),
   x("pyq", "v:1TUY9DGOTKQ", "Networking PYQs in one shot"),
   x("pyq", "v:YRTe5VFkPqc", "Computer networks previous year questions"),
   x("pyq", "v:6Fa6edPxk3s", "All DSSSB computer networks questions explained", note="2020"),
   x("one", "v:GO4LISTbzaQ", "Important computer network topics for DSSSB TGT CS", star=True),
   x("one", "v:3xoNS5xA-WE", "DSSSB computer networks: important topics", note="2020"),
   x("one", "v:G7DSs7wyUdk", "Computer network for DSSSB"),
   x("one", "p:PLZvdNGtLex6o", "Computer networks for DSSSB TGT CS 2026", note="8 parts"),
 ],
 "digital": [
   xp("pyq", [("Part 1", "v:9xyifT4kvl0"), ("Part 2", "v:feZAUB1yrWE"), ("Part 3, hard", "v:hk3lNL8qDww")], "Digital electronics PYQs", star=True),
   xp("pyq", [("Part 1", "v:do5CSl0jn7g"), ("Part 2", "v:bCmwW7J9UeQ")], "Digital electronics PYQs, exam-level MCQs"),
   xp("pyq", [("Part 1", "v:bfESq6Vc9U8"), ("Part 2", "v:A-CGlImZibw")], "Digital logic & number system PYQs"),
   x("pyq", "v:yvSqTPkZD5o", "Digital electronics previous year questions"),
   x("pyq", "v:3ZRage_j240", "Digital logic PYQs (DSSSB TGT)"),
   xp("pyq", [("Lecture 4", "v:Yq1wLSIBbzg"), ("Lecture 5", "v:Q-BKM8IDH_A")], "DSSSB digital & number-system PYQs explained", note="2020"),
   x("one", "v:MSTqBa3rvJM", "Digital electronics one shot for DSSSB TGT CS", star=True),
   x("one", "v:2un9FPNwTp4", "Digital electronics marathon (DSSSB TGT/PGT CS)"),
 ],
 "c": [
   x("pyq", "v:eHlS5lrYzGo", "C, C++ & Java coding PYQs (part 3)", star=True),
   x("pyq", "v:9cxHRLD2a7g", "C++ & Java coding PYQs"),
   x("pyq", "v:13Lz5COHtAo", "Data structures, C++, programming & Java PYQs: 50 MCQs"),
   xp("pyq", [("Part 1", "v:CHmMPyfvo50"), ("Part 2", "v:zDV58vBm2K0")], "C programming PYQs, 100+"),
   x("pyq", "p:PLYsRNJEF42b0", "C programming PYQs for DSSSB in 5 parts, with a one-shot"),
   x("pyq", "v:P2HT9T-XXdI", "C++ most expected MCQs"),
   x("one", "v:toZsEbnHLkw", "C/C++ programming marathon (DSSSB TGT)", star=True),
   x("one", "v:uzgtK8xWfH0", "Programming in C: last-10-days class 1"),
   x("one", "v:IF0cH_iRYrg", "C, Java & Python marathon (DSSSB TGT/PGT CS)"),
   x("one", "v:vY9HNEqDr7s", "Complete C in one shot for DSSSB TGT CS 2026"),
 ],
 "dsa": [
   xp("pyq", [("Part 1", "v:3xw2_gEQw9E"), ("Part 2", "v:WanFBam_lkU")], "Data structures & algorithms PYQs, exam-level", star=True),
   x("pyq", "v:uPQS5OViMXQ", "Data structures PYQs"),
   x("pyq", "v:e-6BpJWGRF8", "Data structure PYQ marathon"),
   x("pyq", "v:nynSw3NrJP8", "Data structure PYQs (DSSSB TGT)"),
   x("one", "v:eyCojd4s3-M", "Data structure one shot for DSSSB TGT CS", star=True),
   x("one", "v:ZRO2XHLVY1I", "Algorithms one shot for DSSSB TGT CS"),
   x("one", "v:aquOhq-9J-w", "Data structures & algorithms: last-10-days class 2"),
   x("one", "v:hc9mP-x-xNc", "Complete DSA in one shot (BPSC TRE & DSSSB)"),
 ],
 "os": [
   x("pyq", "v:EpiL9bAPpRQ", "Operating system PYQs, rapid revision", star=True),
   x("pyq", "v:XWP3G76bqGs", "Operating system & Linux PYQs"),
   x("pyq", "v:BiGJigrxBGk", "Operating system & Linux numericals: all PYQs"),
   x("pyq", "v:aLI6EjOUYs8", "Operating system PYQs, exam-level (part 3)"),
   x("pyq", "v:JNvULvDKi0I", "Operating system MCQs: chapter 1"),
   x("pyq", "v:556qrm4Umb8", "Operating system important MCQs", note="2020"),
   x("pyq", "v:0rh5GapS6Bs", "DSSSB operating system questions & important topics", note="2020"),
   x("one", "v:a0LlXlgJAyI", "Operating system in 50 minutes, for DSSSB TGT CS", star=True),
   x("one", "v:mMbXcNIxX_8", "Operating system important concepts in 10 minutes"),
   x("one", "v:ANmEml-dDn8", "Operating system one shot in 6 hours (DSSSB TGT)"),
   x("one", "p:PLY4UFiDsb0fU", "Operating system for DSSSB TGT CS 2026", note="9 parts"),
 ],
 "dbms": [
   xp("pyq", [("Part 1", "v:V4pihmEGKak"), ("Part 2", "v:IL34OhPsm7c")], "DBMS PYQs: 100 MCQs in 25 minutes", star=True),
   xp("pyq", [("Part 1", "v:2d13fhhRGRg"), ("Part 2", "v:GT-n16Vulh0")], "DBMS PYQs, exam-level"),
   xp("pyq", [("Unique PYQs", "v:jQh6tfoTVyw"), ("DBMS + SQL PYQs", "v:3igqHOg3P-U")], "DBMS & SQL PYQs"),
   x("pyq", "v:2rdXveAFmLE", "DBMS top 100 MCQs"),
   x("pyq", "v:RcRyzix_V98", "DSSSB database questions & important topics", note="2020"),
   x("one", "v:WhpNSco-Ics", "DBMS + SQL in 50 minutes, for DSSSB TGT CS", star=True),
   x("one", "v:zVbaUI8qoEo", "DBMS & SQL: last-10-days class 3"),
   x("one", "v:VmH-qSDsDMA", "Database management for DSSSB"),
 ],
 "itfund": [
   x("pyq", "v:GV8hgIxH1-o", "Computer fundamentals & IT basics PYQs: 55+ questions in 15 minutes", star=True),
   x("pyq", "v:S-RoBNfiBnQ", "MS Office & basic IT PYQs", star=True),
   x("pyq", "v:BqOOUAiDsWc", "Computer architecture & IT PYQs"),
   x("one", "v:WzVAiLZFlYw", "TGT computer marathon: ICT, content + MCQs", note="made for UP TGT"),
   x("one", "v:iN9xnuMsmhs", "Emerging trends for DSSSB"),
 ],
 "maths": [
   xp("pyq", [("Part 1", "v:YLVcyD7yEgA"), ("Part 2", "v:2z7ViZHpXO4")], "Maths, statistics & numerical methods: all DSSSB TGT CS PYQs", star=True),
   xp("class", [("Matrices", "v:mTX9oEsrz2E"), ("Differential equations", "v:FU4OVw05BCc"), ("Probability", "v:SRJ1B8XOP4Y")], "Class 12 rapid revisions", note="generic, for a topic you haven't studied"),
   x("class", "v:LQOWZqNCKJo", "Numerical methods, including interpolation", note="generic"),
 ],
 "web": [
   x("pyq", "v:wTylkGt-hsw", "Internet & web technology PYQs: 50+ MCQs", star=True),
   xp("pyq", [("Part 1", "v:CqFfdxtB6HM"), ("Part 2", "v:qAFuzOy-rQo")], "Web technology & PHP PYQs"),
   x("one", "v:_psnvc2Xx_Y", "Web technology marathon: HTML, CSS, JavaScript (DSSSB TGT)", star=True),
   x("one", "v:4IZ1uV7Slbw", "Web programming revision: HTML, CSS, JS & XML in 50 MCQs"),
   x("one", "v:tacrm8J4ADI", "Internet technology & web design for DSSSB"),
 ],
 "oop": [
   xp("pyq", [("Session 1", "v:vs_UVrEtE-c"), ("Session 2", "v:e1up_VGQU3M"), ("Session 3", "v:oT8FyVjHqmg"), ("Session 4", "v:nt98qdLoh9Y")],
      ".NET Framework top MCQs", note="the only .NET material made for this exam", star=True),
   xp("pyq", [("Set 1", "v:L0iHWgWLADk"), ("Set 2", "v:Psj3KyrYNSs")], "Java MCQs with explanation (DSSSB TGT)"),
   x("pyq", "v:4kGZGHXspo0", "C++ OOP: top 20 conceptual MCQs (PYQ pattern)"),
   x("pyq", "v:WeSgdoaKEBo", "Python PYQs"),
   xp("one", [("Java 1", "v:ZEOIVgkD28o"), ("Java 2", "v:smf1HscHYkU"), ("OOPS", "v:UjCF97FBu-g")], "Java & OOPS: concept + MCQs (BPSC TRE / DSSSB TGT)", star=True),
   xp("one", [("Part 1", "v:hcNDHI-bVwM"), ("Part 2", "v:3eN1ENKsefU")], "Java in one shot for DSSSB TGT CS 2026"),
   x("one", "v:vD1sbCqIl-U", "Python & C++ MCQ class (TGT/PGT CS)"),
 ],
 "coa": [
   x("pyq", "v:BqOOUAiDsWc", "Computer architecture & IT PYQs", star=True),
   xp("pyq", [("Set 1", "v:vRxwILE-roQ"), ("Set 2", "v:OaNmgPXsBi8"), ("Set 3", "v:e3LR0k9U0Zg"), ("Set 4", "v:LoSAh2WXi7o"), ("Set 5", "v:-f7LJr8u0xE")],
      "Computer organisation & architecture MCQ sets (DSSSB TGT)", star=True),
   x("pyq", "v:jYjfUAbxHvo", "DSSSB digital electronics & computer architecture: important topics", note="2020"),
 ],
 "se": [
   x("pyq", "v:TDKQTtD_yZc", "Software engineering PYQs with explanations", star=True),
   x("pyq", "v:WSJ-o_4ZPEE", "Software engineering PYQs", star=True),
   xp("pyq", [("Basics", "v:ucyFvkY4SkA"), ("Introduction", "v:sZHw5DN1UIw"), ("Planning", "v:T3Iwkue-cR8"), ("Testing", "v:6dmgkGOgeFE")], "Software engineering MCQ sets (DSSSB TGT)"),
 ],
 "graphics": [
   x("pyq", "v:HGoS7eCBfYM", "Computer graphics PYQs", star=True),
   x("class", "v:M2kBAPnr51U", "Computer graphics revision (UGC NET)", note="no DSSSB-specific one-shot exists"),
   x("class", "v:ou5YYKDXk9Y", "Multimedia fundamentals in one shot"),
 ],
 "physics": [
   x("pyq", "v:L33hYb5adjM", "Physics & optics PYQs (DSSSB TGT CS)", star=True),
   x("class", "v:Xy67j-KZytY", "Lasers in 30 minutes", note="generic"),
   x("class", "v:58Kv2797ff4", "Polarisation: polaroids, Malus's law, Brewster's law", note="generic"),
   x("class", "v:YGWiJ3xcxCA", "Semiconductor electronics (Class 12)", note="generic"),
 ],
 "compiler": [
   x("pyq", "v:pIWGWtlxb88", "Compiler design PYQs", star=True),
 ],
 "arithmetic": [
   xp("one", [("Class 1", "v:xOB0-Bm42WY"), ("Class 2", "v:wampC0SF8TA"), ("Class 3", "v:M2jdZXahwQg")], "DSSSB arithmetical & numerical ability revision", star=True),
   x("pyq", "v:MpgPJqaSKoo", "DSSSB 2026 maths: most important PYQs", star=True),
   xp("pyq", [("1 Aug 2021, Shift 2", "v:wmLwuiz7HLs"), ("1 Aug 2021, Shift 1", "v:vtDANz6p3HA")], "TGT CS papers: the maths questions solved", site="2021-08-01-s2"),
   x("pyq", "v:JhGwFw3ne10", "All 2026 DSSSB maths papers solved (class 1)"),
   x("pyq", "v:4wEqfieLcjs", "DSSSB maths PYQs, topic by topic"),
   x("one", "v:R8k6doL6OcM", "DSSSB PRT/TGT/PGT maths marathon"),
 ],
 "reasoning": [
   x("pyq", "v:5m-z5ReX9NQ", "DSSSB reasoning marathon: every 2026 question", star=True),
   x("pyq", "v:1pNwFBuzZX8", "Top 40 DSSSB reasoning questions (Oct–Nov 2026 exams)", star=True),
   x("pyq", "v:5fk2lHdugIc", "TGT CS paper of 7 Feb 2024: the reasoning questions solved", site="2024-02-07-s2"),
   x("pyq", "v:7psEs3XG4VQ", "All DSSSB reasoning PYQs, 2011–2024"),
 ],
 "hindi": [
   x("pyq", "v:EE1JKIU1Kxw", "DSSSB 2026 Hindi: most important PYQs", star=True),
   x("pyq", "v:-I_i3E546Ys", "DSSSB Hindi: 500 most important PYQs", star=True),
   x("pyq", "v:Y8HpPNV7_Lg", "DSSSB general paper Hindi PYQs 2020–2026 (part 1)"),
   x("pyq", "v:P_iwMa4P_SI", "DSSSB 2026 Hindi marathon: February 2026 papers solved"),
   x("one", "v:LuSkTGBIsOs", "DSSSB 2026 Hindi marathon: all of Hindi in one shot"),
   x("one", "v:EiCDNKSvrYs", "DSSSB 2026 complete Hindi crash course"),
 ],
 "english": [
   x("pyq", "v:zgrJcxDP2aU", "DSSSB 2026 English: repeated PYQs", star=True),
   x("pyq", "v:tmxJcadkHSg", "DSSSB general paper English PYQs (part 1)", star=True),
   x("pyq", "v:-jPW3F-qbzs", "All DSSSB English PYQs, 2011–2024"),
   x("one", "v:PEE0rxYKDmw", "DSSSB 2026 general paper English marathon"),
 ],
 "ga": [
   xp("one", [("Class 1", "v:NUM-RUUDtRw"), ("Class 2", "v:Q34iXPwYDJs")], "DSSSB general awareness revision", star=True),
   x("one", "v:B1uUH8zrtNU", "Current affairs January–November 2026 in one hour", star=True),
   x("pyq", "v:TkY_E0h5qyQ", "All DSSSB GK/GS PYQs, 2011–2024"),
   x("pyq", "v:toeWeQjhMeI", "DSSSB 2026 static GK: repeated PYQs"),
   x("pyq", "v:h7NbwF49ZjM", "DSSSB GK/GS: top 100 questions"),
   x("one", "v:cksmNKf5-Zg", "DSSSB 2026 current affairs, January–June 2026: top 100+"),
   x("one", "v:r_WbbHEHdrY", "Recent DSSSB ASO paper: high-weightage Part-A topics"),
   x("one", "v:QaO7UBr5VEE", "Complete GK + current affairs one shot for DSSSB"),
   x("one", "v:fzqAMRG-jhk", "Delhi GK for DSSSB", note="one part of a series"),
 ],
}
SECA = [  # the whole of Section A
   x(None, "v:5e-Mu2qHA6o", "DSSSB 2026 complete general paper: 10-hour marathon"),
   x(None, "v:JWFvDpfo-14", "DSSSB Part A strategy: how I scored 80/100"),
]
PAPERS = [
   xp("cs", [("Part 1", "v:9CpU_WuGTqA"), ("Part 2", "v:SiWJhTToyFk")], "12 Sep 2025, Shift 2", note="this paper isn't on the site"),
   xp("cs", [("Session 1", "v:4hbGTOkLkaA"), ("Session 2", "v:rKf4ba_bCOI")], "A 2025 paper, explained live", note="shift not stated"),
   xp("cs", [("Part 1", "v:rwLijBAq3HM"), ("Part 2", "v:pm3K2f_HnPM")], "A 2023 Shift 1 paper", note="date not stated"),
   xp("cs", [("Part 1", "v:EjBQQHlS3TY"), ("Part 2", "v:axrl_IfyfYk")], "24 Jun 2023, Shift 3", site="2023-06-24-s3"),
   x("cs", "v:kQuP3M7rbMk", "24 Jun 2023, Shift 3 (a second solution)", site="2023-06-24-s3"),
   x("cs", "v:JCm1W8ru9K0", "7 Feb 2024, Shift 2 (NDMC), part 1", note="its questions match the site's 7 Feb 2024 paper", site="2024-02-07-s2"),
   x("cs", "v:j64ZdHkePD4", "A 2021 paper, full walkthrough", site="2021"),
   xp("cs", [("Part 1", "v:H8v-7fyOKSk"), ("Part 2", "v:I4Ag9x22-JE"), ("Part 3", "v:U2PoWVBcOBQ")], "A DSSSB TGT CS previous-year paper", note="paper not named"),
]
SERIES = [
   xp("daily", [("Day 1", "v:M9KwNmYq104"), ("Day 2", "v:hqLLva-xdg0"), ("Day 3", "v:T0iDdBjYFHw"), ("All days", "p:PLZd49gbd_phk")],
      "10 Days Special Session: revision + PYQ MCQs", star=True),
   xp("daily", [("C", "v:uzgtK8xWfH0"), ("DSA", "v:aquOhq-9J-w"), ("DBMS & SQL", "v:zVbaUI8qoEo")], "Last 10 Days – 10 Classes", star=True),
   xp("daily", [("Day 1", "v:EaWfmEGPSEU"), ("Day 2", "v:5N5MvgqAub4"), ("Day 3", "v:BZwKKSbQ3uM"), ("Day 4", "v:fhymaOucX2Q"), ("Day 5", "v:uwkCdmY2he0"), ("Day 6", "v:MWW2Ft5e9Tw")],
      "DSSSB TGT CS 2026: complete revision"),
   xp("mcq", [("Part 1", "v:EhsfplkMaLQ"), ("Part 2", "v:18tfdu3BrYQ")], "Top 100 MCQs for DSSSB TGT CS"),
   x("mcq", "v:ELbAPfDs4IU", "Top 100 MCQs for DSSSB TGT CS: solve them yourself"),
   x("mcq", "v:Px7qBOJT1IY", "Important 100 MCQs (STET / BPSC TRE / DSSSB TGT)"),
   x("mcq", "v:0EzdI21qsCQ", "DSSSB computer science PYQ marathon"),
   x("strategy", "v:DvjOGUg0jZ0", "How to prepare in the last 7 days"),
   x("strategy", "v:bd0ng9zV_gA", "Last-15-days checklist"),
   x("strategy", "v:iuCY4o3v_88", "The 10 most important subjects and topics"),
   x("strategy", "v:D9G0rTYr9ok", "Part B previous-year analysis: the most important topics"),
]
COURSES = [
   x("dsssb", "p:PLUxFaHMKkZGM", "DSSSB TGT CS PYQs, topic by topic", note="every Section B topic, including physics, graphics, maths, accounting and pedagogy", star=True),
   x("dsssb", "p:PLNzQuZfPHkCi42n6jevravMZv4iD2y8q8", "DSSSB TGT CS complete course 2026", note="classes, plus exam-level PYQ videos for each subject"),
   x("dsssb", "p:PLUxKztgpsBxA", "DSSSB TGT CS course 2026", note="topic-wise MCQ sets, including .NET, COA and software engineering"),
   x("dsssb", "p:PLLyp-iJkSDFc", "DSSSB TGT CS 2026", note="short one-shots and PYQ parts"),
   x("dsssb", "p:PLaYWPqgF1OCc", "DSSSB TGT CS 2026: Part B free batch", note="C, Java, operating systems, networks"),
   x("dsssb", "p:PLZd49gbd_phk", "DSSSB TGT/PGT CS: marathons, concepts, MCQs & PYQs"),
   x("dsssb", "p:PLrQ2RNQI__dZC9FgIucB1YSwdCLpDkOII", "DSSSB computer science PYQ mock series (mocks 1–24)"),
   x("dsssb", "p:PLxCzCOWd7aiE2QyOiD3XTC0gWPag2UZmE", "DSSSB TGT & PGT CS: important topics + PYQ explanations", note="2020, short videos"),
   x("dsssb", "p:PLjkF8dsAOFIPOzE1uYL0eIhWbnu_pKCq0", "TGT/PGT computer science for DSSSB, HSSC, KVS & NVS", note="includes the last-10-days classes"),
   x("deeper", "w:" + EG + "106391", "IGNOU BCA course books (every subject)", by=IGNOU, meta="free PDFs",
     note="The Directorate of Education syllabus for TGT CS is a BCA-style list (with maths, accounting and statistics); "
          "these official BCA books follow it closely. Each topic links its matching course under Go deeper."),
]
TOPIC_TITLES = {"compiler": "Compiler design"}  # topics without a cheat sheet

# ---------------------------------------------------------------- YouTube + web checks
def get(url, timeout=40):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout).read().decode("utf-8", "replace")
def blob(page, name):
    m = re.search(r"(?:var |window\[\")" + re.escape(name) + r"(?:\"\])?\s*=\s*", page)
    return json.JSONDecoder().raw_decode(page, m.end())[0] if m else None
def video(i):
    pr = blob(get(YT + i), "ytInitialPlayerResponse") or {}
    vd = pr.get("videoDetails", {}); mf = pr.get("microformat", {}).get("playerMicroformatRenderer", {})
    tracks = pr.get("captions", {}).get("playerCaptionsTracklistRenderer", {}).get("captionTracks", [])
    asr = [t.get("languageCode", "") for t in tracks if t.get("kind") == "asr"]
    return {"ok": pr.get("playabilityStatus", {}).get("status") == "OK" and not vd.get("isPrivate"),
            "title": vd.get("title"), "by": vd.get("author"), "sec": int(vd.get("lengthSeconds") or 0),
            "views": int(vd.get("viewCount") or 0), "date": (mf.get("uploadDate") or "")[:10], "asr": asr}
def playlist(i):
    page = get(PL + i)
    m = re.search(r"(\d[\d,]*) (?:videos|lessons)", page)
    t = re.search(r'<meta property="og:title" content="([^"]*)"', page)
    first = re.search(r'"videoId":"([\w-]{11})"', page)
    try:  # oEmbed gives the owner; it refuses a few playlists, so fall back to the first video's channel
        o = json.loads(get("https://www.youtube.com/oembed?format=json&url=" + urllib.parse.quote(PL + i)))
        by = o.get("author_name")
    except Exception:
        by = video(first.group(1))["by"] if first else None
    asr = video(first.group(1))["asr"] if first else []
    return {"ok": bool(m and t), "title": html.unescape(t.group(1)) if t else None, "by": by,
            "count": int(m.group(1).replace(",", "")) if m else None, "asr": asr}
import threading
HOST_LOCK = {}  # one request at a time per host: eGyanKosh answers 500 to bursts
def web(u):
    host = urllib.parse.urlsplit(u).hostname
    lock = HOST_LOCK.setdefault(host, threading.Lock())
    err = None
    with lock:
        for attempt in range(4):
            try:
                r = urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=90)
                r.read(2048)
                return {"ok": r.status == 200, "status": r.status}
            except Exception as e:
                err = str(e)[:80]
                time.sleep(4 * (attempt + 1))
    return {"ok": False, "status": err}

def refs(items):
    for it in items:
        if "yt" in it: yield "v:" + it["yt"]
        if "pl" in it: yield "p:" + it["pl"]
        if "url" in it: yield "w:" + it["url"]
        if "ref" in it: yield it["ref"]
        for _, target in (it.get("more") or []) + (it.get("parts") or []):
            yield target if target[:2] in ("v:", "p:", "w:") else "w:" + target
def check(ref):
    kind, key = ref[:1], ref[2:]
    try: return ref, (video if kind == "v" else playlist if kind == "p" else web)(key)
    except Exception as e: return ref, {"ok": False, "status": str(e)[:80]}

def dur(s):
    h, m = s // 3600, round(s % 3600 / 60)
    if m == 60: h, m = h + 1, 0
    return f"{h} h {m} min" if h and m else f"{h} h" if h else f"{m} min"
def lang_of(asr):
    return "hi" if any(a.startswith("hi") for a in asr) else "en" if any(a.startswith("en") for a in asr) else "hi"

def main():
    exam_lists = list(EXAM.values()) + [SECA, PAPERS, SERIES, COURSES]
    all_items = [it for g in DEEPER for it in g["items"]] + [it for lst in exam_lists for it in lst]
    all_refs = sorted(set(refs(all_items)))
    with cf.ThreadPoolExecutor(8) as ex: got = dict(ex.map(check, all_refs))
    prev = json.load(open(CACHE, encoding="utf-8")) if os.path.exists(CACHE) else {"refs": {}}
    today = time.strftime("%Y-%m-%d")
    for r, m in got.items():
        old = prev["refs"].get(r) or {}
        if m.get("ok"): m["passed"] = today
        elif r.startswith("w:") and any(h in r for h in FLAKY) and old.get("ok"):
            m.update(ok=True, passed=old.get("passed") or prev.get("checked"), note="server busy now: " + str(m.get("status")))
            print("busy " + r, "(passed on " + m["passed"] + ")")
    bad = [(r, m) for r, m in got.items() if not m.get("ok")]
    hard = [(r, m) for r, m in bad if not (r.startswith("w:") and any(h in r for h in SLOW_OK))]
    for r, m in bad: print(("FAIL " if (r, m) in hard else "slow ") + r, m.get("status"))
    if hard: sys.exit("Some links failed; fix the picks before publishing.")
    os.makedirs(os.path.dirname(CACHE), exist_ok=True)
    json.dump({"checked": today, "refs": got}, open(CACHE, "w", encoding="utf-8"), ensure_ascii=False, indent=1)

    def en(asr): return lang_of(asr) == "en"
    def link(label, target):  # an extra link of a deeper item
        if target.startswith("v:"):
            m = got[target]; return {"name": label, "url": YT + target[2:], "meta": dur(m["sec"]), "raw": m["title"]}
        if target.startswith("p:"):
            m = got[target]; return {"name": label, "url": PL + target[2:], "meta": f"{m['count']} videos", "raw": m["title"]}
        return {"name": label, "url": target}
    def exam_item(it):
        o = {"name": it["name"]}
        if it["t"]: o["t"] = it["t"]
        if "ref" in it:
            r, m = it["ref"], got[it["ref"]]
            if r[0] == "v":
                o.update(f="video", url=YT + r[2:], by=m["by"], meta=dur(m["sec"]), date=m["date"], raw=m["title"])
                if en(m["asr"]): o["lang"] = "en"
            elif r[0] == "p":
                o.update(f="video", list=1, url=PL + r[2:], by=m["by"], meta=f"{m['count']} videos", raw=m["title"])
                if en(m["asr"]): o["lang"] = "en"
            else:
                o.update(f="text", url=r[2:], by=it["by"], meta=it["meta"], lang="en")
        else:
            parts = []
            for label, r in it["parts"]:
                m = got[r]
                parts.append({"n": label, "url": (YT if r[0] == "v" else PL) + r[2:],
                              "meta": dur(m["sec"]) if r[0] == "v" else f"{m['count']} videos", "raw": m["title"]})
            first = got[it["parts"][0][1]]
            dates = [got[r]["date"] for _, r in it["parts"] if r[0] == "v"]
            o.update(f="video", parts=parts, by=first["by"], date=max(dates) if dates else "")
            if en(first["asr"]): o["lang"] = "en"
        for k in ("note", "site"):
            if it.get(k): o[k] = it[k]
        if it.get("star"): o["star"] = 1
        return o
    def deeper_item(it):
        o = {"t": it["t"], "f": it["f"], "name": it["name"]}
        if "yt" in it:
            m = got["v:" + it["yt"]]
            o.update(url=YT + it["yt"], by=m["by"], meta=dur(m["sec"]), raw=m["title"])
            if (it["lang"] or lang_of(m["asr"])) == "en": o["lang"] = "en"
        elif "pl" in it:
            m = got["p:" + it["pl"]]
            o.update(url=PL + it["pl"], by=m["by"], meta=f"{m['count']} videos", raw=m["title"], list=1)
            if (it["lang"] or lang_of(m["asr"])) == "en": o["lang"] = "en"
        else:
            o.update(by=it["by"], meta=it["meta"])
            if it["lang"] == "en": o["lang"] = "en"
            if it.get("url"): o["url"] = it["url"]
            if it.get("book"): o["book"] = 1
        if it.get("note"): o["note"] = it["note"]
        if it.get("more"): o["more"] = [link(*x) for x in it["more"]]
        return o

    exam_refs = set(refs([it for lst in exam_lists for it in lst]))
    topics, dropped = [], []
    deeper_by_id = {g["id"]: g["items"] for g in DEEPER}
    for tid, items in EXAM.items():
        if not any(it.get("star") for it in items): sys.exit(f"topic {tid} has no start-here pick")
        names = [it["name"] for it in items]
        if len(set(names)) != len(names): sys.exit(f"topic {tid} lists an item twice")
        deeper = []
        for it in deeper_by_id.get(tid, []):
            if set(refs([it])) & exam_refs: dropped.append(it["name"]); continue  # already in a made-for-the-exam list
            deeper.append(deeper_item(it))
        t = {"id": tid}
        if tid in TOPIC_TITLES: t["title"] = TOPIC_TITLES[tid]
        t["exam"] = [exam_item(it) for it in items]
        t["deeper"] = deeper
        topics.append(t)
    missing = set(deeper_by_id) - set(EXAM)
    if missing: sys.exit(f"deeper lists without a topic: {missing}")
    out = {"secA": [exam_item(it) for it in SECA], "papers": [exam_item(it) for it in PAPERS],
           "series": [exam_item(it) for it in SERIES], "courses": [exam_item(it) for it in COURSES]}

    def dump_list(lst, ind): return "[\n" + ",\n".join(ind + json.dumps(i, ensure_ascii=False) for i in lst) + "\n" + ind[:-2] + "]"
    body = ",\n".join('    {"id": "%s"' % t["id"] + (', "title": %s' % json.dumps(t["title"]) if "title" in t else "")
                      + ', "exam": ' + dump_list(t["exam"], "      ") + ', "deeper": ' + dump_list(t["deeper"], "      ") + "}" for t in topics)
    n_exam = sum(len(t["exam"]) for t in topics) + sum(len(v) for v in out.values())
    n_deep = sum(len(t["deeper"]) for t in topics)
    js = ("/* Study resources, picked for this site. Each topic lists material made for this exam first (PYQ practice,\n"
          "   one-shots, classes), then general and university-level material under \"deeper\". Solved papers,\n"
          "   final-week series and full courses are separate collections.\n"
          "   Every link was checked on %s: each video was public and playable, and lengths,\n"
          "   video counts and channel names are as YouTube showed them that day. */\n" % time.strftime("%d %b %Y")
          + "window.DSSSB_RESOURCES = {\n"
          + '  "checked": "%s",\n' % today
          + '  "topics": [\n' + body + "\n  ],\n"
          + ",\n".join('  "%s": ' % k + dump_list(out[k], "    ") for k in ("secA", "papers", "series", "courses"))
          + "\n};\n")
    open(OUT, "w", encoding="utf-8", newline="\n").write(js)
    print(f"wrote {OUT}: {len(topics)} topics, {n_exam} exam items, {n_deep} deeper items "
          f"({len(dropped)} deeper items dropped as duplicates: {dropped}), {len(all_refs)} links checked ({len(bad)} slow/failed)")

if __name__ == "__main__":
    main()
