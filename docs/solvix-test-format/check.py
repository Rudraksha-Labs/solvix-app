#!/usr/bin/env python3
"""Checks Tests against the Solvix Standard Test Format, version 2 (version 1 files are still read).
See README.md beside this file.

    python3 check.py examples/reading-express-rooftop-gardens/
    python3 check.py my-tests/                       every Test folder inside, at any depth
    python3 check.py my-tests.zip                    a zip, checked the way Solvix checks an upload

For each Test it prints every problem at once, naming the question, then says whether the Test would be
REFUSED, ACCEPTED AS A DRAFT, or ACCEPTED, and why. It also checks the files the way an upload is checked:
allowed files only, real file types, sizes and safe names. It changes nothing. Needs only Python 3.
"""
import json
import os
import re
import sys
import zipfile

MODULES = ("reading", "listening", "writing", "speaking")
# A time in a recording: 7:45, 12:05 or 1:02:05 (decision 204).
TIME = r"\d{1,2}:[0-5]\d(?::[0-5]\d)?"


def seconds(time):
    total = 0
    for part in time.split(":"):
        total = total * 60 + int(part)
    return total

KINDS = ("express", "module")
FIXED = {"true_false_not_given": ("TRUE", "FALSE", "NOT GIVEN"), "yes_no_not_given": ("YES", "NO", "NOT GIVEN")}
# Question Type -> (Modules that may use it, the Release from which Solvix can publish it).
# Matching information, matching features, diagram label completion and short answer were
# brought forward to Release 1 on 8 December 2026 (decision 187); table completion, flow chart
# completion and map labelling on 12 December 2026 (decision 204).
TYPES = {
    "multiple_choice": (("reading", "listening"), 1),
    "true_false_not_given": (("reading", "listening"), 1),
    "yes_no_not_given": (("reading", "listening"), 1),
    "matching_headings": (("reading",), 1),
    "sentence_completion": (("reading", "listening"), 1),
    "summary_completion": (("reading", "listening"), 1),
    "matching_information": (("reading",), 1),
    "matching_features": (("reading", "listening"), 1),
    "matching_sentence_endings": (("reading",), 3),
    "table_completion": (("reading", "listening"), 1),
    "flow_chart_completion": (("reading", "listening"), 1),
    "diagram_label_completion": (("reading", "listening"), 1),
    "map_labelling": (("listening",), 1),
    "short_answer": (("reading", "listening"), 1),
}
TYPED = ("sentence_completion", "summary_completion", "table_completion", "flow_chart_completion", "diagram_label_completion", "short_answer")
GAPS_IN_BODY = ("summary_completion", "table_completion", "flow_chart_completion")
WITH_OPTIONS = ("matching_features", "matching_sentence_endings", "map_labelling")
# Question Types whose questions may give "whyNot": a reason for each wrong letter (decision 188)
LETTER_REASONS = ("matching_information", "matching_features")
GAP = "____"
# What an upload accepts: extension -> (kind, size limit in bytes)
ALLOWED = {".json": ("json", 2_000_000), ".png": ("image", 2_000_000), ".jpg": ("image", 2_000_000), ".jpeg": ("image", 2_000_000),
           ".webp": ("image", 2_000_000), ".mp3": ("audio", 10_000_000), ".m4a": ("audio", 10_000_000)}
ZIP_MAX, ZIP_FILES_MAX, ZIP_UNPACKED_MAX = 10_000_000, 300, 10_000_000
SAFE_NAME = re.compile(r"[a-z0-9][a-z0-9._-]{0,99}")


def real_type(head):
    """The real kind of a file from its first bytes, whatever its name says."""
    if head.startswith(b"\x89PNG\r\n\x1a\n"):
        return ".png"
    if head.startswith(b"\xff\xd8\xff"):
        return ".jpg"
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return ".webp"
    if head.startswith(b"ID3") or (len(head) > 1 and head[0] == 0xFF and (head[1] & 0xE0) == 0xE0):
        return ".mp3"
    if head[4:8] == b"ftyp":
        return ".m4a"
    if head.lstrip()[:1] in (b"{", b"["):
        return ".json"
    return None


def words(text):
    return len(re.findall(r"[^\W_]+(?:['’-][^\W_]+)*", str(text), re.UNICODE))


def longest_form(answer):
    """'(the) library' counts as 'the library': the longest form a Student could type."""
    return re.sub(r"[()]", "", answer)


def number_runs(numbers):
    """Numbers as runs: [1, 2, 3, 5, 7, 8] reads "1–3, 5 and 7–8"."""
    runs = []
    for n in sorted(numbers):
        if runs and n == runs[-1][1] + 1:
            runs[-1][1] = n
        else:
            runs.append([n, n])
    said = [str(a) if a == b else f"{a}–{b}" for a, b in runs]
    return said[0] if len(said) == 1 else ", ".join(said[:-1]) + " and " + said[-1]


class Test:
    """One Test: its test.json and the files beside it (name -> bytes)."""

    def __init__(self, raw, files):
        self.raw, self.files = raw, files
        self.errors, self.warnings, self.numbers = [], [], []
        self.no_explanation = []   # numbers of the questions without an explanation, said in one line
        self.later, self.media_named, self.speaking_parts = set(), set(), []

    def err(self, where, msg):
        self.errors.append(f"{where}: {msg}" if where else msg)

    def warn(self, where, msg):
        self.warnings.append(f"{where}: {msg}" if where else msg)

    def only(self, obj, allowed, where):
        if not isinstance(obj, dict):
            self.err(where, "must be an object written in { }")
            return False
        for k in obj:
            if k not in allowed:
                self.err(where, f'unknown field "{k}" (allowed: {", ".join(allowed)})')
        return True

    def text(self, obj, key, where, required=True, max_len=20000):
        v = obj.get(key) if isinstance(obj, dict) else None
        if v is None or (isinstance(v, str) and not v.strip()):
            if required:
                self.err(where, f'"{key}" is missing or empty')
            return ""
        if not isinstance(v, str):
            self.err(where, f'"{key}" must be text in quotes')
            return ""
        if len(v) > max_len:
            self.err(where, f'"{key}" is longer than {max_len} characters')
        if re.search(r"<\s*/?\s*(script|iframe|style|img|a|div|span|p|b|i|br)\b|javascript:|on\w+\s*=", v, re.I):
            self.warn(where, f'"{key}" contains something that looks like HTML or a script; Solvix shows it as plain text, exactly as typed, so remove it')
        return v

    def media(self, name, kind, where, what):
        exts = tuple(e for e, (k, _) in ALLOWED.items() if k == kind)
        if not isinstance(name, str) or not name.strip():
            self.err(where, f"{what} must be a file name")
            return
        if not SAFE_NAME.fullmatch(name) or ".." in name:
            self.err(where, f'{what} "{name}" must be a plain file name: small letters, digits, hyphens and dots, no spaces, no folders, no web link')
            return
        if not name.lower().endswith(exts):
            self.err(where, f'{what} "{name}" must end in {" or ".join(exts)}')
            return
        self.media_named.add(name)
        if name not in self.files:
            self.warn(where, f'{what} "{name}" is not in the folder yet')

    def recording(self, rec, where, required=True):
        if rec is None and not required:
            return
        if not isinstance(rec, dict) or len(rec) != 1 or next(iter(rec)) not in ("youtube", "audio"):
            self.err(where, '"recording" must be exactly one of {"audio": "a-file-name.mp3"} or {"youtube": "the video id"}')
        elif "youtube" in rec:
            v = rec["youtube"]
            if v == "REPLACE_WITH_VIDEO_ID":
                self.warn(where, "the YouTube video id is still the placeholder")
                self.placeholder = True
            elif not (isinstance(v, str) and re.fullmatch(r"[A-Za-z0-9_-]{11}", v)):
                self.err(where, "the YouTube value must be the 11-character video id only (the part after v= in the link), not the whole link")
        else:
            self.media(rec["audio"], "audio", where, "the audio file")

    def options(self, ops, where, what, minimum, id_len, text_required=True):
        ids = []
        if not isinstance(ops, list) or len(ops) < minimum:
            self.err(where, f'"{what}" must list at least {minimum}')
            return ids
        for oi, o in enumerate(ops, 1):
            ow = f"{where}, {what} item {oi}"
            if self.only(o, ("id", "text", "whyNot"), ow):
                ids.append(self.text(o, "id", ow, max_len=id_len))
                self.text(o, "text", ow, required=text_required, max_len=2000)
                if "whyNot" in o:
                    self.text(o, "whyNot", ow)
        if len(set(ids)) != len(ids):
            self.err(where, f'two items in "{what}" have the same id')
        return ids

    # ---------- question groups (Reading and Listening) ----------
    def groups(self, gs, where, module, letters=None):
        if not isinstance(gs, list) or not gs:
            self.err(where, '"groups" must be a list with at least one question group')
            return
        for gi, g in enumerate(gs, 1):
            gw = f"{where}, group {gi}"
            if not self.only(g, ("type", "instruction", "wordLimit", "text", "table", "steps", "image", "headings", "options",
                                 "optionsReusable", "wordList", "choose", "questions"), gw):
                continue
            t = g.get("type")
            if t not in TYPES:
                self.err(gw, f'"type" must be one of: {", ".join(TYPES)}')
                continue
            mods, release = TYPES[t]
            if module not in mods:
                self.err(gw, f"{t} is for {' and '.join(mods)} only")
            if release > 1:
                self.later.add(f"{t} (Release {release})")
            self.text(g, "instruction", gw)
            belongs = {"text": ("summary_completion",), "table": ("table_completion",), "steps": ("flow_chart_completion",),
                       "image": ("diagram_label_completion", "map_labelling"), "headings": ("matching_headings",),
                       "options": WITH_OPTIONS, "optionsReusable": ("matching_features", "matching_information", "map_labelling"),
                       "wordList": GAPS_IN_BODY + ("sentence_completion",), "choose": ("multiple_choice",), "wordLimit": TYPED}
            for f, ok in belongs.items():
                if f in g and t not in ok:
                    self.err(gw, f'"{f}" does not belong to {t}')
            word_list = self.options(g["wordList"], gw, "wordList", 3, 3) if "wordList" in g else []
            limit = g.get("wordLimit")
            if t in TYPED and not word_list:
                if not isinstance(limit, int) or isinstance(limit, bool) or not 1 <= limit <= 5:
                    self.err(gw, '"wordLimit" is needed: a whole number from 1 to 5 (or give a "wordList" to choose from)')
                    limit = None
            elif word_list and "wordLimit" in g:
                self.err(gw, 'a group with a "wordList" has no "wordLimit": its answers are letters from the list')
            if "optionsReusable" in g and not isinstance(g["optionsReusable"], bool):
                self.err(gw, '"optionsReusable" must be true or false')
            choose = g.get("choose", 1)
            if t == "multiple_choice" and (not isinstance(choose, int) or isinstance(choose, bool) or not 1 <= choose <= 3):
                self.err(gw, '"choose" must be 1, 2 or 3: how many options the Student picks')
                choose = 1
            if "image" in g:
                self.media(g["image"], "image", gw, "the image")
            elif t in ("diagram_label_completion", "map_labelling"):
                self.err(gw, f'{t} needs an "image": the diagram, plan or map, by file name')
            ids = []
            if t == "matching_headings":
                ids = self.options(g.get("headings"), gw, "headings", 3, 6)
            elif t in WITH_OPTIONS:
                ids = self.options(g.get("options"), gw, "options", 3, 3, text_required=(t != "map_labelling"))
            elif t == "matching_information":
                ids = list(letters or [])
                if not ids:
                    self.err(gw, "matching_information needs the passage's paragraphs to have letters")
            qs = g.get("questions")
            if not isinstance(qs, list) or not qs:
                self.err(gw, '"questions" must be a list with at least one question')
                continue
            if t in ("matching_headings", "matching_sentence_endings") and ids and len(ids) <= len(qs):
                self.err(gw, f"there must be more {'headings' if t == 'matching_headings' else 'endings'} than questions ({len(ids)} for {len(qs)})")
            nums_here = []
            for q in qs:
                n = q.get("number") if isinstance(q, dict) else None
                qw = f"Question {n}" if isinstance(n, int) else f"{gw}, a question with no number"
                if not self.only(q, ("number", "prompt", "options", "answers", "explanation", "whyNot", "source"), qw):
                    continue
                if not isinstance(n, int) or isinstance(n, bool):
                    self.err(qw, '"number" must be a whole number')
                else:
                    span = choose if t == "multiple_choice" else 1
                    self.numbers.extend(range(n, n + span))   # a "choose two" question uses two numbers
                    nums_here.append(n)
                answers = q.get("answers")
                if not isinstance(answers, list) or not answers or not all(isinstance(a, str) and a.strip() for a in answers):
                    self.err(qw, 'no accepted answer: "answers" must be a list with at least one answer in quotes')
                    answers = []
                prompt = ""
                if t in GAPS_IN_BODY:
                    if q.get("prompt"):
                        self.err(qw, f'a {t} question has no "prompt"; its gap is written as {{{n}}} in the group\'s text, table or steps')
                else:
                    prompt = self.text(q, "prompt", qw)
                if t == "multiple_choice":
                    op_ids = self.options(q.get("options"), qw, "options", choose + 2, 2)
                    if len(answers) != choose:
                        self.err(qw, f"this question asks for {choose} option(s), so it needs exactly {choose} answer(s): option ids")
                    for a in answers:
                        if op_ids and a not in op_ids:
                            self.err(qw, f'the answer "{a}" is not one of the option ids ({", ".join(op_ids)})')
                elif "options" in q:
                    self.err(qw, '"options" on a question belongs only to multiple_choice')
                if t in FIXED:
                    if len(answers) != 1 or answers[0] not in FIXED[t]:
                        self.err(qw, f'the answer must be exactly one of {", ".join(FIXED[t])} (in capitals)')
                    wn = q.get("whyNot")
                    if wn is not None:
                        if not isinstance(wn, dict) or not all(k in FIXED[t] and isinstance(v, str) and v.strip() for k, v in wn.items()):
                            self.err(qw, f'"whyNot" must give, for a wrong choice ({", ".join(FIXED[t])}), why it is wrong, as text')
                        elif answers and answers[0] in wn:
                            self.err(qw, f'"whyNot" gives a reason for "{answers[0]}", which is the correct answer')
                elif t in LETTER_REASONS and "whyNot" in q:
                    wn = q.get("whyNot")
                    if not isinstance(wn, dict) or not all(k in ids and isinstance(v, str) and v.strip() for k, v in wn.items()):
                        self.err(qw, f'"whyNot" must give, for a wrong letter ({", ".join(ids)}), why it is wrong, as text')
                    elif answers and answers[0] in wn:
                        self.err(qw, f'"whyNot" gives a reason for "{answers[0]}", which is the correct answer')
                elif "whyNot" in q:
                    self.err(qw, '"whyNot" on a question belongs only to true_false_not_given, yes_no_not_given, matching_information and matching_features; for options put it on each wrong option')
                if ids:
                    if len(answers) != 1:
                        self.err(qw, "this question has exactly one answer: the id of the right item")
                    elif answers[0] not in ids:
                        self.err(qw, f'the answer "{answers[0]}" is not one of the ids ({", ".join(ids)})')
                if word_list:
                    for a in answers:
                        if a not in word_list:
                            self.err(qw, f'the answer "{a}" is not one of the word list\'s ids ({", ".join(word_list)})')
                elif t in TYPED and limit:
                    for a in answers:
                        if words(longest_form(a)) > limit:
                            self.err(qw, f'the accepted answer "{a}" is longer than the word limit of {limit}')
                if t == "sentence_completion" and prompt and prompt.count(GAP) != 1:
                    self.err(qw, f"the sentence must show its gap as four underscores, {GAP}, exactly once")
                src = q.get("source")
                if t == "matching_headings" and not src:
                    self.err(qw, '"source" is needed: the letter of the paragraph this question is about')
                if src is not None:
                    if module == "reading":
                        if letters is not None and src not in letters:
                            self.err(qw, f'"source" is "{src}", which is not a paragraph letter of this passage ({", ".join(letters) or "none have letters"})')
                    elif not (isinstance(src, str) and re.fullmatch(TIME, src)):
                        self.err(qw, '"source" must be a time in the recording, written like 0:42 or 12:05')
                if "explanation" in q:
                    self.text(q, "explanation", qw)
                elif isinstance(n, int) and not isinstance(n, bool):
                    self.no_explanation.extend(range(n, n + (choose if t == "multiple_choice" else 1)))
            if t in GAPS_IN_BODY:
                body = ""
                if t == "summary_completion":
                    body = self.text(g, "text", gw)
                elif t == "table_completion":
                    tb = g.get("table")
                    if not isinstance(tb, dict) or not isinstance(tb.get("head"), list) or not isinstance(tb.get("rows"), list) or not tb["rows"]:
                        self.err(gw, '"table" must be {"head": [column titles], "rows": [[cells], ...]}')
                    else:
                        width = len(tb["head"])
                        for ri, row in enumerate(tb["rows"], 1):
                            if not isinstance(row, list) or len(row) != width or not all(isinstance(c, str) for c in row):
                                self.err(gw, f"table row {ri} must have {width} cells of text, like the head")
                        body = " ".join([c for c in tb["head"] if isinstance(c, str)] + [c for r in tb["rows"] if isinstance(r, list) for c in r if isinstance(c, str)])
                else:
                    st = g.get("steps")
                    if not isinstance(st, list) or len(st) < 2 or not all(isinstance(x, str) and x.strip() for x in st):
                        self.err(gw, '"steps" must be a list of at least two steps of text, in order')
                    else:
                        body = " ".join(st)
                for n in nums_here:
                    c = body.count("{" + str(n) + "}")
                    if c != 1:
                        self.err(f"Question {n}", f"its gap must appear exactly once as {{{n}}} (found {c} times)")
                for found in re.findall(r"\{(\d+)\}", body):
                    if int(found) not in nums_here:
                        self.err(gw, f"there is a gap {{{found}}} but no question {found} in this group")

    # ---------- the Modules ----------
    def reading(self, r):
        if not self.only(r, ("passages",), "reading"):
            return 0
        ps = r.get("passages")
        if not isinstance(ps, list) or not ps:
            self.err("reading", '"passages" must be a list with at least one passage')
            return 0
        for pi, p in enumerate(ps, 1):
            pw = f"Passage {pi}"
            if not self.only(p, ("title", "paragraphs", "groups"), pw):
                continue
            self.text(p, "title", pw, max_len=160)
            letters = []
            paras = p.get("paragraphs")
            if not isinstance(paras, list) or not paras:
                self.err(pw, '"paragraphs" must be a list with at least one paragraph')
            else:
                for ai, a in enumerate(paras, 1):
                    aw = f"{pw}, paragraph {ai}"
                    if self.only(a, ("letter", "text"), aw):
                        self.text(a, "text", aw)
                        if "letter" in a:
                            if not (isinstance(a["letter"], str) and re.fullmatch(r"[A-Z]", a["letter"])):
                                self.err(aw, '"letter" must be one capital letter')
                            else:
                                letters.append(a["letter"])
                if len(set(letters)) != len(letters):
                    self.err(pw, "two paragraphs have the same letter")
                if letters and letters != [chr(65 + i) for i in range(len(letters))]:
                    self.err(pw, f"paragraph letters must run A, B, C with none skipped (found {', '.join(letters)})")
            self.groups(p.get("groups"), pw, "reading", letters)
        return len(ps)

    def time(self, value, key, where):
        if value is None:
            self.err(where, f'"{key}" is missing: a time in the recording, written like 7:45 or 1:02:05')
            return None
        if not (isinstance(value, str) and re.fullmatch(TIME, value)):
            self.err(where, f'"{key}" must be a time in the recording, written like 7:45 or 1:02:05')
            return None
        return seconds(value)

    def listening_recording(self, rec, where):
        shape = '"recording" must be exactly one of {"audio": "a-file-name.mp3"} or {"youtube": "the video id"}'
        if not isinstance(rec, dict) or not (set(rec) <= {"audio", "youtube"}) or len(rec) != 1:
            self.err(where, shape)
        elif "youtube" in rec:
            v = rec["youtube"]
            if v == "REPLACE_WITH_VIDEO_ID":
                self.warn(where, "the YouTube video id is still the placeholder")
                self.placeholder = True
            elif not (isinstance(v, str) and re.fullmatch(r"[A-Za-z0-9_-]{11}", v)):
                self.err(where, "the YouTube value must be the 11-character video id only (the part after v= in the link), not the whole link")
        else:
            self.media(rec["audio"], "audio", where, "the audio file")

    def part_times(self, p, pw, before):
        start = self.time(p.get("from"), "from", pw)
        end = self.time(p.get("to"), "to", pw)
        if start is not None and end is not None and end <= start:
            self.err(pw, '"to" must come after "from"')
        if start is not None and before is not None and start < before:
            self.err(pw, '"from" must not come before the part before\'s "to"')
        return start, end

    def listening(self, l):
        if isinstance(l, dict) and "checkMinutes" in l:
            self.err("listening", 'there is no "checkMinutes": Solvix gives 30 seconds to check answers after each part')
            l = {k: v for k, v in l.items() if k != "checkMinutes"}
        if not self.only(l, ("recording", "parts"), "listening"):
            return 0
        self.listening_recording(l.get("recording"), "listening")
        parts = l.get("parts")
        if not isinstance(parts, list) or not parts:
            self.err("listening", '"parts" must be a list with at least one part')
            return 0
        before, self.listening_seconds, self.part_lengths = None, 0, []
        for pi, p in enumerate(parts, 1):
            pw = f"Part {pi}"
            if isinstance(p, dict) and "recording" in p:
                self.err(pw, 'a part has no "recording" of its own: give one "recording" for the whole Test in "listening", and "from" and "to" on each part')
                p = {k: v for k, v in p.items() if k != "recording"}
            if not self.only(p, ("from", "to", "groups"), pw):
                continue
            start, end = self.part_times(p, pw, before)
            if start is not None and end is not None and end > start:
                self.listening_seconds += end - start
                self.part_lengths.append(end - start)
            else:
                self.part_lengths.append(0)
            before = end if end is not None else before
            self.groups(p.get("groups"), pw, "listening")
        return len(parts)

    def writing(self, w, kind):
        if not self.only(w, ("tasks",), "writing"):
            return 0
        tasks = w.get("tasks")
        if not isinstance(tasks, list) or not tasks:
            self.err("writing", '"tasks" must be a list with at least one task')
            return 0
        for ti, t in enumerate(tasks, 1):
            tw = f"Task {ti}"
            if not self.only(t, ("task", "text", "image", "minWords", "modelAnswer"), tw):
                continue
            if t.get("task") not in (1, 2):
                self.err(tw, '"task" must be 1 or 2: which set of Criteria applies')
            self.text(t, "text", tw)
            mw = t.get("minWords")
            if not isinstance(mw, int) or isinstance(mw, bool) or not 20 <= mw <= 400:
                self.err(tw, '"minWords" must be a whole number from 20 to 400')
                mw = None
            ma = self.text(t, "modelAnswer", tw)
            if ma and mw and words(ma) < mw:
                self.warn(tw, f"the Model Answer has {words(ma)} words, fewer than the minimum of {mw} it asks of Students")
            if "image" in t:
                self.media(t["image"], "image", tw, "the image")
            elif t.get("task") == 1 and kind == "module":
                self.warn(tw, "a Task 1 normally has an image: the chart, table, map, process or diagram")
        if kind == "module" and len(tasks) == 2 and [t.get("task") for t in tasks if isinstance(t, dict)] != [1, 2]:
            self.err("writing", "a Module Test's tasks must be Task 1 first, then Task 2")
        return len(tasks)

    def speaking(self, sp):
        if not self.only(sp, ("parts",), "speaking"):
            return 0
        self.later.add("Speaking (Release 2)")
        parts = sp.get("parts")
        if not isinstance(parts, list) or not parts:
            self.err("speaking", '"parts" must be a list with at least one part')
            return 0
        count = 0
        for pi, p in enumerate(parts, 1):
            pw = f"Speaking part {pi}"
            if not self.only(p, ("part", "questions", "cueCard", "prepSeconds", "talkSeconds", "recording", "modelAnswer", "followUp"), pw):
                continue
            num = p.get("part")
            if num not in (1, 2, 3):
                self.err(pw, '"part" must be 1, 2 or 3')
                continue
            self.speaking_parts.append(num)
            if num == 2:
                cc = p.get("cueCard")
                if self.only(cc, ("topic", "points", "closing"), f"{pw}, cueCard"):
                    self.text(cc, "topic", f"{pw}, cueCard")
                    pts = cc.get("points")
                    if not isinstance(pts, list) or not 2 <= len(pts) <= 5 or not all(isinstance(x, str) and x.strip() for x in pts):
                        self.err(f"{pw}, cueCard", '"points" must list 2 to 5 things to talk about')
                    self.text(cc, "closing", f"{pw}, cueCard", required=False)
                for f, lo, hi in (("prepSeconds", 30, 120), ("talkSeconds", 60, 180)):
                    if f in p and (not isinstance(p[f], int) or isinstance(p[f], bool) or not lo <= p[f] <= hi):
                        self.err(pw, f'"{f}" must be a whole number of seconds from {lo} to {hi}')
                self.recording(p.get("recording"), pw, required=False)
                if "modelAnswer" in p:
                    self.text(p, "modelAnswer", pw)
                else:
                    self.warn(pw, "no Model Answer for the talk")
                if "questions" in p:
                    self.err(pw, 'Part 2 has a "cueCard", not "questions" (put a rounding-off question in "followUp")')
                if "followUp" in p:
                    self.text(p, "followUp", pw, required=False)
                count += 1
            else:
                for f in ("cueCard", "prepSeconds", "talkSeconds", "followUp", "recording", "modelAnswer"):
                    if f in p:
                        self.err(pw, f'"{f}" does not belong to Part {num}; in Parts 1 and 3 each question has its own recording and Model Answer')
                qs = p.get("questions")
                if not isinstance(qs, list) or not qs:
                    self.err(pw, '"questions" must list the examiner\'s questions')
                    continue
                for qi, q in enumerate(qs, 1):
                    qw = f"{pw}, question {qi}"
                    if self.only(q, ("text", "recording", "modelAnswer"), qw):
                        self.text(q, "text", qw)
                        self.recording(q.get("recording"), qw)
                        if "modelAnswer" in q:
                            self.text(q, "modelAnswer", qw)
                        else:
                            self.warn(qw, "no Model Answer")
                    count += 1
        sp_parts = self.speaking_parts
        if len(set(sp_parts)) != len(sp_parts):
            self.err("speaking", "a part number appears twice")
        if sp_parts != sorted(sp_parts):
            self.err("speaking", "parts must be in order: 1, 2, 3")
        return count

    # ---------- the whole Test ----------
    def run(self):
        try:
            data = json.loads(self.raw.decode("utf-8"))
        except UnicodeDecodeError:
            self.err("", "test.json must be saved as UTF-8 text")
            return None
        except json.JSONDecodeError as e:
            self.err("", f"this is not valid JSON: {e.msg} at line {e.lineno}, column {e.colno}")
            return None
        if not self.only(data, ("format", "module", "kind", "title", "minutes") + MODULES, ""):
            return None
        fmt = data.get("format")
        if fmt not in (1, 2):
            self.err("", '"format" must be 2 (files written as 1 are still read)')
        module, kind = data.get("module"), data.get("kind")
        if module not in MODULES:
            self.err("", f'"module" must be one of: {", ".join(MODULES)}')
        if kind not in KINDS:
            self.err("", f'"kind" must be one of: {", ".join(KINDS)}')
        self.text(data, "title", "", max_len=120)
        minutes = data.get("minutes")
        several = isinstance(data.get("listening"), dict) and isinstance(data["listening"].get("parts"), list) and len(data["listening"]["parts"]) > 1
        if module == "listening" and kind == "express" and several and isinstance(data.get("title"), str) and re.search(r"(#\s*\d+|\(\s*part\s*\d+\s*\))\s*$", data["title"], re.I):
            self.err("", '"title" is written once, without a part: Solvix names each part\'s Express Mock "Title (Part 1)", "Title (Part 2)"…')
        if module == "listening":
            if "minutes" in data:
                self.err("", 'a Listening Test has no "minutes": Solvix works out its length from the parts\' "from" and "to", plus the checking time')
        elif not isinstance(minutes, int) or isinstance(minutes, bool) or not 1 <= minutes <= 180:
            self.err("", '"minutes" must be a whole number from 1 to 180')
        for m in MODULES:
            if m in data and m != module:
                self.err("", f'this is a {module} Test, so it must not have a "{m}" part')
        if module not in MODULES:
            return None
        if module not in data:
            self.err("", f'a {module} Test needs its "{module}" part')
            return None
        if fmt == 1 and module == "speaking":
            self.err("", 'a Speaking Test needs "format": 2')
        count = {"reading": lambda: self.reading(data["reading"]), "listening": lambda: self.listening(data["listening"]),
                 "writing": lambda: self.writing(data["writing"], kind), "speaking": lambda: self.speaking(data["speaking"])}[module]()
        if self.no_explanation:
            which = "Question" if len(self.no_explanation) == 1 else "Questions"
            self.warn("", f'{which} {number_runs(self.no_explanation)}: no "explanation", so Max Students will see only the correct answer')
        nums = self.numbers
        # A Listening Express keeps the numbers of its part of the recording (the recording says
        # "questions 21 to 24"), so it may start past 1; every other Test starts at 1.
        start = max(1, min(nums)) if nums and module == "listening" and kind == "express" else 1
        if nums and sorted(nums) != list(range(start, start + len(nums))):
            dup = sorted({n for n in nums if nums.count(n) > 1})
            if dup:
                self.err("", f"question number {', '.join(map(str, dup))} appears more than once (a \"choose two\" question uses two numbers)")
            else:
                self.err("", "question numbers must run 1, 2, 3 with none skipped" if start == 1 else f"question numbers must run on from {start} with none skipped")
        elif nums != sorted(nums):
            self.err("", "questions must be in number order")
        for f in self.files:
            if f != "test.json" and f not in self.media_named:
                self.warn("", f'the folder has "{f}", which test.json does not name; it would be ignored')
        todo, q = [], len(nums)
        if kind == "module":
            rules = {"reading": ("passages", 3, 40, 60), "listening": ("parts", 4, 40, None), "writing": ("tasks", 2, None, 60)}
            if module in rules:
                what, n_parts, n_q, mins = rules[module]
                if count != n_parts:
                    todo.append(f"a {module.capitalize()} Module Test has {n_parts} {what} (this has {count})")
                if n_q and q != n_q:
                    todo.append(f"it has {n_q} questions (this has {q})")
                if mins and minutes != mins:
                    todo.append(f"it lasts {mins} minutes")
            elif self.speaking_parts != [1, 2, 3]:
                todo.append("a Speaking Module Test has Parts 1, 2 and 3")
        elif kind == "express":
            if module == "speaking":
                if len(self.speaking_parts) != 1:
                    todo.append("a Speaking Express Test has one part")
            elif module == "listening":
                if count > 4:
                    todo.append(f"a Listening Express file has 1 to 4 parts (this has {count})")
                for pi, secs in enumerate(self.part_lengths, 1):
                    if secs > 14 * 60 + 30:
                        todo.append(f"Part {pi} is longer than 14 minutes 30 seconds; an Express Mock lasts 15 minutes at most, with its 30 seconds of checking time")
            elif count != 1:
                todo.append(f"an Express Test has one {'passage' if module == 'reading' else 'part' if module == 'listening' else 'task'} (this has {count})")
            if module != "listening" and isinstance(minutes, int) and minutes > 15:
                todo.append("an Express Test lasts 15 minutes at most")
        missing = sorted(n for n in self.media_named if n not in self.files)
        if missing:
            todo.append("these files are missing: " + ", ".join(missing))
        if getattr(self, "placeholder", False):
            todo.append("the YouTube video id is still the placeholder")
        if self.later:
            todo.append("it uses " + ", ".join(sorted(self.later)) + ", which Solvix can publish from that Release")
        size = f"{q} questions" if module in ("reading", "listening") else f"{count} task(s)" if module == "writing" else f"{count} speaking question(s)"
        return {"module": module, "kind": kind, "title": data.get("title"), "size": size, "todo": todo}


# ---------- the upload checks, on folders and zips ----------
def allowed_name(base):
    ext = os.path.splitext(base)[1].lower()
    return base == "test.json" or (ext in ALLOWED and ext != ".json")


def collect_folder(root):
    tests, problems = {}, []
    for d, dirs, names in os.walk(root):
        dirs[:] = [x for x in dirs if not x.startswith(".") and x != "__pycache__"]
        for name in names:
            path = os.path.join(d, name)
            rel = os.path.relpath(path, root)
            if os.path.islink(path):
                problems.append(f"{rel}: a link, not a file (an upload refuses it)")
            elif name.startswith("."):
                problems.append(f"{rel}: a hidden file; remove it (an upload refuses it)")
            elif not allowed_name(name):
                if name not in ("check.py", "README.md", "HOW-TO-PREPARE.md", "AI-INSTRUCTIONS.md", "test.schema.json"):
                    problems.append(f"{rel}: not an allowed file (only test.json, PNG, JPG, WebP, MP3 and M4A; an upload refuses anything else)")
            else:
                with open(path, "rb") as f:
                    tests.setdefault(d, {})[name] = f.read()
    return tests, problems


def collect_zip(path):
    tests, problems = {}, []
    if os.path.getsize(path) > ZIP_MAX:
        return {}, [f"the zip is larger than {ZIP_MAX // 1_000_000} MB; the whole zip is refused"]
    try:
        z = zipfile.ZipFile(path)
    except zipfile.BadZipFile:
        return {}, ["this is not a readable zip file"]
    with z:
        infos = [i for i in z.infolist() if not i.is_dir()]
        if len(infos) > ZIP_FILES_MAX:
            return {}, [f"the zip holds {len(infos)} files, more than {ZIP_FILES_MAX}; the whole zip is refused"]
        if sum(i.file_size for i in infos) > ZIP_UNPACKED_MAX:
            return {}, [f"the zip would unpack to more than {ZIP_UNPACKED_MAX // 1_000_000} MB; the whole zip is refused"]
        for i in infos:
            n = i.filename
            if n.startswith("/") or "\\" in n or ".." in n.split("/") or re.match(r"^[A-Za-z]:", n):
                return {}, [f"{n}: an unsafe path inside the zip; the whole zip is refused"]
            if (i.external_attr >> 16) & 0o170000 == 0o120000:
                return {}, [f"{n}: a link inside the zip; the whole zip is refused"]
            base = n.rsplit("/", 1)[-1]
            if base.startswith(".") or n.startswith("__MACOSX/"):
                continue  # clutter some zip tools add; ignored
            if not allowed_name(base):
                problems.append(f"{n}: not an allowed file (only test.json, PNG, JPG, WebP, MP3 and M4A); it is refused")
                continue
            limit = ALLOWED[os.path.splitext(base)[1].lower()][1]
            with z.open(i) as f:
                data = f.read(limit + 1)
            tests.setdefault(n.rsplit("/", 1)[0] if "/" in n else ".", {})[base] = data
    return tests, problems


def file_problems(files):
    out = []
    for name, data in files.items():
        ext = os.path.splitext(name)[1].lower()
        if name != "test.json" and not SAFE_NAME.fullmatch(name):
            out.append(f'"{name}": file names use small letters, digits, hyphens and dots only, no spaces')
        limit = ALLOWED[ext][1]
        if len(data) > limit:
            out.append(f'"{name}" is larger than {limit // 1_000_000} MB')
        real = real_type(data[:16])
        if real is None or (real != ext and not (real == ".jpg" and ext == ".jpeg")):
            out.append(f'"{name}" is not really a {ext[1:].upper()} file (its contents say {real[1:].upper() if real else "something else"}); an upload refuses it')
    return out


def main(args):
    if not args:
        print(__doc__)
        return 2
    groups, upload = {}, []
    for a in args:
        if a.lower().endswith(".zip") and os.path.isfile(a):
            t, p = collect_zip(a)
            groups.update({f"{a} > {k}": v for k, v in t.items()})
            upload += [f"{a}: {x}" for x in p]
        elif os.path.isdir(a):
            t, p = collect_folder(a)
            groups.update(t)
            upload += p
        elif os.path.isfile(a):
            t, p = collect_folder(os.path.dirname(os.path.abspath(a)))
            d = os.path.dirname(os.path.abspath(a))
            groups[d] = t.get(d, {})
        else:
            upload.append(f"{a}: not found")
    if upload:
        print("\nUpload checks")
        for p in upload:
            print(f"  PROBLEM  {p}")
    found = bad = 0
    for folder, files in sorted(groups.items()):
        if "test.json" not in files:
            if files:
                print(f"\n{folder}\n  PROBLEM  files with no test.json beside them: {', '.join(sorted(files))}")
                bad += 1
            continue
        found += 1
        t = Test(files["test.json"], files)
        for p in file_problems(files):
            t.err("", p)
        info = t.run()
        print(f"\n{folder}")
        if info and info.get("title"):
            print(f"  {info['module'].capitalize()} {info['kind'].capitalize()} Test: \"{info['title']}\", {info['size']}")
        for e in t.errors:
            print(f"  PROBLEM  {e}")
        for w in t.warnings:
            print(f"  note     {w}")
        if t.errors:
            bad += 1
            print(f"  Result: REFUSED. {len(t.errors)} problem(s) to fix. Nothing in this Test would be imported.")
        elif info and info["todo"]:
            print("  Result: ACCEPTED AS A DRAFT. It cannot be published yet because: " + "; ".join(info["todo"]) + ".")
        else:
            print("  Result: ACCEPTED. Ready to publish once previewed" + (" (after the notes above are dealt with)." if t.warnings else "."))
    print(f"\n{found} Test(s) checked, {bad} refused." + (" Fix the upload problems above as well." if upload else ""))
    return 1 if bad or upload else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
