"""Minimal decklist parsing and card resolution against the card database."""

import re
import sqlite3

from glnavigator.db.cards import keyword_search

STANDARD_DECK_SIZE = 50
MAX_COPIES = 4

_COMMENT = re.compile(r"^\s*#")
_TOTAL_LINE = re.compile(r"^\s*total\b", re.IGNORECASE)
_LEADER_LINE = re.compile(r"^\s*leader\b[:\s]*", re.IGNORECASE)
_COUNT_LEAD = re.compile(r"^(\d+)\s*[xX*]?\s*")
_COUNT_TRAIL = re.compile(r"\s+[xX*]\s*(\d+)\s*$")
_CARD_ID = re.compile(r"\b([A-Za-z]{1,4}\d{0,2}-\d{2,3}(?:_(?:r|p|alt)\d+)?)\b")
_ALT_SUFFIX = re.compile(r"_(?:r|p|alt)\d+$")
MAX_NAME_CANDIDATES = 8


def normalize_id(card_id: str) -> str:
    return _ALT_SUFFIX.sub("", card_id.strip()).upper()


def normalize_name(name: str) -> str:
    return re.sub(r"\s+", " ", name.replace(".", " ").strip().lower())


def parse_decklist(text: str) -> list[dict]:
    entries = []
    for raw in text.splitlines():
        line = raw.strip()
        if not line or _COMMENT.match(line) or _TOTAL_LINE.match(line):
            continue
        kind, body = "card", line
        if _LEADER_LINE.match(line):
            kind, body = "leader", _LEADER_LINE.sub("", line)
        count = 1
        if match := _COUNT_LEAD.match(body):
            count = int(match.group(1))
            body = _COUNT_LEAD.sub("", body)
        elif match := _COUNT_TRAIL.search(body):
            count = int(match.group(1))
            body = _COUNT_TRAIL.sub("", body)
        if kind == "leader":
            count = 1
        card_id = None
        if match := _CARD_ID.search(body):
            card_id = match.group(1)
            body = _CARD_ID.sub("", body, count=0)
        name = re.sub(r"\s+", " ", body.replace(",", " ")).strip()
        if not card_id and not name:
            continue
        entries.append(
            {
                "kind": kind,
                "count": count,
                "name": name,
                "card_id": card_id,
                "line": raw,
            }
        )
    return entries


def _row(conn: sqlite3.Connection, card_id: str) -> dict | None:
    for candidate in (normalize_id(card_id), card_id.strip()):
        row = conn.execute(
            "SELECT id, name, image_url FROM cards WHERE id = ?", (candidate,)
        ).fetchone()
        if row:
            return {"id": row["id"], "name": row["name"], "image_url": row["image_url"]}
    return None


def _name_index(conn: sqlite3.Connection) -> dict[str, list[dict]]:
    index: dict[str, list[dict]] = {}
    for row in conn.execute("SELECT id, name, card_type, cost FROM cards").fetchall():
        index.setdefault(normalize_name(row["name"]), []).append(
            {
                "id": row["id"],
                "name": row["name"],
                "card_type": row["card_type"],
                "cost": row["cost"],
            }
        )
    for candidates in index.values():
        candidates.sort(key=lambda c: c["id"])
    return index


def _name_candidates(index: dict, name: str) -> list[dict]:
    seen = set()
    unique = []
    for candidate in index.get(normalize_name(name), []):
        key = normalize_id(candidate["id"])
        if key in seen:
            continue
        seen.add(key)
        unique.append(candidate)
    return unique[:MAX_NAME_CANDIDATES]


def _fts_candidates(conn: sqlite3.Connection, name: str) -> list[dict]:
    try:
        rows = keyword_search(conn, name, limit=5)
    except sqlite3.OperationalError:
        return []
    seen = []
    for row in rows:
        candidate = {
            "id": row["id"],
            "name": row["name"],
            "card_type": row["card_type"],
            "cost": row.get("cost"),
        }
        if candidate not in seen:
            seen.append(candidate)
    return seen


def _add_card(cards: dict, row: dict, count: int, warnings: list) -> None:
    key = normalize_id(row["id"])
    if key in cards:
        cards[key]["count"] += count
    else:
        cards[key] = {
            "id": row["id"],
            "name": row["name"],
            "count": count,
            "image_url": row.get("image_url"),
        }
    if cards[key]["count"] > MAX_COPIES:
        warnings.append(
            f"{cards[key]['name']} ({cards[key]['id']}): {cards[key]['count']} copies"
            f" (max {MAX_COPIES} per card)"
        )


def resolve_decklist(conn: sqlite3.Connection, text: str) -> dict:
    cards: dict = {}
    unmatched: list = []
    warnings: list = []
    leader = None
    index = _name_index(conn)

    for entry in parse_decklist(text):
        row = None
        candidates = []
        if entry["card_id"]:
            row = _row(conn, entry["card_id"])
        elif entry["name"]:
            candidates = _name_candidates(index, entry["name"])
            if len(candidates) == 1:
                row = _row(conn, candidates[0]["id"])
            elif not candidates:
                candidates = _fts_candidates(conn, entry["name"])

        if row is None:
            unmatched.append(
                {
                    "line": entry["line"],
                    "count": entry["count"],
                    "candidates": candidates,
                }
            )
            continue
        if entry["kind"] == "leader":
            leader = {"id": row["id"], "name": row["name"]}
        else:
            _add_card(cards, row, entry["count"], warnings)

    card_list = sorted(cards.values(), key=lambda c: (-c["count"], c["id"]))
    total = sum(c["count"] for c in card_list)
    if total != STANDARD_DECK_SIZE:
        warnings.append(f"Total is {total} cards (standard is {STANDARD_DECK_SIZE})")
    return {
        "cards": card_list,
        "leader": leader,
        "unmatched": unmatched,
        "warnings": warnings,
        "total": total,
    }
