"""Price rows for a project's page: the same homes, names and prices that js/site.js shows (applyPriceCheck, homeTitle, homeTypes)."""
import json
import re
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data"
_load = lambda name: json.loads((DATA / name).read_text())
INV, HOMES, TERMS = _load("inventory.json"), _load("homes.json"), _load("payment_terms.json")
PLANS = {ph["id"]: {**ph, "dest": d} for d in TERMS["destinations"] for ph in d["phases"]}


def title(x):
    t = re.sub(r"^Fully Finished\s+", "", x["type"] or "", flags=re.I)
    t = re.sub(r"^Dwellings\s+\d+\s+", "", t, flags=re.I)
    if re.fullmatch(r"apartment", t, re.I):
        return f'{x["beds"]}-bedroom apartment' if x.get("beds") else "Apartment"
    for rx, to, fl in ((r"\s+-\s+[GU]$", "", 0), (r"-[a-z]$", "", re.I), (r"^Semi Finished Stand Alone$", "Stand-alone villa, semi-finished", re.I),
                       (r"^Stand ?alone\b(?!\s+chalet)", "Stand-alone villa", re.I), (r"^Single Storey Attached", "Single-storey attached villa", re.I),
                       (r"^Fairscapes$", "Fairscapes villa", re.I), (r"Stand Alone Chalet", "stand-alone chalet", re.I), (r"^Twinchalet$", "Twin chalet", re.I),
                       (r"^Lakeside$", "Lakeside home", re.I), (r"\bWith Penthouse", "with penthouse", re.I), (r"\+ Penthouse", "with penthouse", re.I)):
        t = re.sub(rx, to, t, count=1, flags=fl)
    return t.strip()


def _units():
    """The unit sheets after the latest price check in data/homes.json."""
    units = [dict(zip(INV["fields"], u)) for u in INV["units"]]
    near = 0.06e6
    for x in units:
        seen = HOMES["seen"].get(x["project"], {})
        r = seen.get(f'{x["type"]}|{x["plan"]}') or seen.get(x["type"])
        x["checked"] = bool(r and x["price"] and r[0] * 1e6 - near <= x["price"] <= r[1] * 1e6 + near)
        x["plan"] = HOMES["phasePlans"].get(x["phase"], x["plan"])
    key = lambda x: (x["project"], x["plan"], title(x))
    current = {key(x) for x in units if x["checked"]}
    return [x for x in units if x["checked"] or key(x) not in current] + HOMES["added"]


UNITS = _units()


def short(n):
    s = f"{n / 1e6:.0f}" if n >= 1e8 else re.sub(r"(\.\d)0$", r"\1", re.sub(r"\.00$", "", f"{n / 1e6:.2f}"))
    return s + "M"


def rows(p):
    """[name, size, lowest price, plan id], cheapest first."""
    f = p.get("inventory")
    us = [x for x in UNITS if f and x["price"] and x["project"] == f["project"] and (not f.get("phases") or x["phase"] in f["phases"])]
    plans = {}
    for x in us:
        plans.setdefault(title(x), set()).add(x["plan"])
    types = {}
    for x in us:
        t = title(x)
        types.setdefault(f'{t}, {PLANS[x["plan"]]["name"]}' if len(plans[t]) > 1 and x["plan"] in PLANS else t, []).append(x)
    out = []
    for name, xs in types.items():
        sizes = [int(x["bua"] + 0.5) for x in xs if x["bua"]]
        size = f"{min(sizes):,}" + (f" – {max(sizes):,}" if max(sizes) > min(sizes) else "") + " m²" if sizes else ""
        out.append([name, size, min(x["price"] for x in xs), xs[0]["plan"]])
    if not us or p["id"] == "artlife":
        out += [[x["name"], x.get("size", ""), x["from"], ((p.get("payment") or {}).get("phases") or [None])[0]] for x in p.get("homes") or [] if x.get("from")]
    return sorted(out, key=lambda r: r[2])


def lowest(p):
    """As fromPrice in js/site.js."""
    f = p.get("inventory")
    xs = [x["price"] for x in UNITS if f and x["price"] and x["project"] == f["project"] and (not f.get("phases") or x["phase"] in f["phases"])]
    xs += [x["from"] for x in p.get("homes") or [] if x.get("from")]
    return min(xs) if xs else None
