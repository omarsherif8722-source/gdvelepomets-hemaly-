"""Turns a finished English page into its Arabic page, using data/ar.json.

data/ar.json: "text" maps an English string to Arabic; "patterns" are [regex, replacement] pairs for strings with
numbers or names in them ($1, $2... are translated too). js/ar.js uses the same file for what the script draws,
so a string has to be added only once. Brand names and anything in "keep" stay as they are.
"""
import html
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
AR = json.loads((ROOT / "data/ar.json").read_text())
TEXT = AR["text"]
PATTERNS = [(re.compile(f"^(?:{a})$"), b) for a, b in AR["patterns"]]
KEEP = re.compile(AR["keep"])
ATTRS = ("alt", "aria-label", "title", "placeholder", "data-caption", "content")
missing = {}


def tr(s):
    """Arabic for one string, or None when there is none."""
    s = re.sub(r"\s+", " ", s).strip()
    if s in TEXT:
        return TEXT[s]
    for rx, to in PATTERNS:
        m = rx.match(s)
        if m:
            return re.sub(r"\$(\d)", lambda g: (tr(m[int(g[1])]) or m[int(g[1])]) if m[int(g[1])] else "", to)
    return None


def _swap(raw, where):
    s = html.unescape(raw)
    if not re.search(r"[A-Za-z]", s) or KEEP.fullmatch(s.strip()):
        return raw
    out = tr(s)
    if out is None:
        if not re.search(r"[\u0600-\u06ff]", s):
            missing.setdefault(re.sub(r"\s+", " ", s).strip(), where)
        return raw
    lead, trail = re.match(r"\s*", s)[0], re.search(r"\s*$", s)[0]
    return lead + html.escape(out, quote=True) + trail


def _tag(tag, where):
    name = re.match(r"</?([\w-]+)", tag)
    name = name[1].lower() if name else ""
    if name == "a" or name == "form":
        tag = re.sub(r'(href|action)="/(?!/|ar/|assets/|data/|js/|css/)', r'\1="/ar/', tag)
    for a in ATTRS:
        if a == "content" and not re.search(r'(?:name="description"|property="og:(?:title|description)"|name="apple-mobile-web-app-title")', tag):
            continue
        tag = re.sub(rf'(\s{a}=")([^"]*)(")', lambda m: m[1] + _swap(m[2], where) + m[3], tag)
    return tag


def to_ar(page, where):
    parts = re.split(r"(<!--.*?-->|<(?:script|style)\b.*?</(?:script|style)>|<[^>]+>)", page, flags=re.S)
    out, option = [], False
    for x in parts:
        if x.startswith("<!--") or re.match(r"<(script|style)\b", x):
            out.append(x)
        elif x.startswith("<"):
            option = bool(re.match(r"<option\b", x))
            out.append(_tag(x, where))
        elif x.strip():
            if option and "value=" not in out[-1]:  # the form keeps its English value
                out[-1] = out[-1][:-1] + f' value="{x.strip()}">'
            out.append(_swap(x, where))
        else:
            out.append(x)
    return "".join(out)
