"""Refresh the playable English catalog from Bandai's public card list."""

import json
import re
from contextlib import closing
from urllib.parse import urljoin

import httpx
from bs4 import BeautifulSoup, SoupStrainer

from glnavigator.config import DB_PATH
from glnavigator.db.cards import connect, init_schema, insert_cards, rebuild_fts

SITE = "https://en.onepiece-cardgame.com/cardlist/"


def parse_series(html):
    soup = BeautifulSoup(
        html, "html.parser", parse_only=SoupStrainer("dl", class_="modalCol")
    )
    for node in soup.find_all("dl"):
        yield parse_card(node)


def parse_card(node):
    def field(key):
        tag = node.find("div", class_=key)
        if not tag:
            return ""
        if tag.h3:
            tag.h3.decompose()
        text = tag.get_text(" ", strip=True)
        return "" if text == "-" else text

    def number(key):
        value = field(key)
        return int(value) if value.isdecimal() else None

    cid, rarity, kind = [s.get_text(strip=True) for s in node.select(".infoCol span")]
    art = urljoin(SITE, node.select_one(".frontCol img")["data-src"])
    if not re.fullmatch(r"[A-Z0-9]+-\d+", cid) or not art.startswith(
        urljoin(SITE, "/images/cardlist/card/")
    ):
        raise ValueError(f"Unexpected official card: {cid} {art}")
    amount = number("cost")
    trigger = field("trigger")
    return {
        "id": cid,
        "set_id": cid.split("-")[0],
        "name": field("cardName"),
        "color": field("color").replace("/", " "),
        "card_type": kind.title(),
        "cost": None if kind == "LEADER" else amount or 0,
        "life": amount if kind == "LEADER" else None,
        "power": (number("power") or 0) if kind in ("CHARACTER", "LEADER") else None,
        "counter": number("counter"),
        "attribute": field("attribute"),
        "block": field("block"),
        "rarity": rarity,
        "price": None,
        "image_url": art,
        "effect_text": " ".join(filter(None, [field("text"), trigger])),
        "trigger": bool(trigger),
        "sub_types": field("feature"),
    }


def refresh(conn, fetch):
    index = BeautifulSoup(fetch(""), "html.parser")
    series = {
        o["value"]: re.sub("<[^>]+>", "", o.get_text(strip=True))
        for o in index.select('option[value^="569"]')
    }
    if not series:
        raise ValueError("No series found")
    catalog = {}
    for code in series:
        rows = list(parse_series(fetch(code)))
        if not rows:
            raise ValueError(f"Empty series: {code}")
        for card in rows:
            cid = card["id"]
            entry = catalog.setdefault(cid, dict(card, arts=[], series=[]))
            if card["image_url"].split("?")[0].endswith("/" + cid + ".png"):
                entry.update(card)
            if code not in entry["series"]:
                entry["series"].append(code)
            if card["image_url"] not in entry["arts"]:
                entry["arts"].append(card["image_url"])
    init_schema(conn)
    prices = dict(conn.execute("SELECT id, price FROM cards"))
    with conn:
        conn.execute("DELETE FROM official")
        conn.execute(
            "INSERT INTO official VALUES (?,?)", ("series", json.dumps(series))
        )
        for cid, card in catalog.items():
            card["price"] = prices.get(cid)
            conn.execute(
                "INSERT OR IGNORE INTO sets VALUES (?,?)",
                (card["set_id"], card["set_id"]),
            )
            conn.execute("INSERT INTO official VALUES (?,?)", (cid, json.dumps(card)))
        insert_cards(conn, list(catalog.values()))
        rebuild_fts(conn)
    print(
        f"{len(series)} products, {len(catalog)} playable IDs, {sum(len(c['arts']) for c in catalog.values())} images"
    )


if __name__ == "__main__":
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with (
        closing(connect()) as conn,
        httpx.Client(timeout=30, follow_redirects=True) as client,
    ):

        def fetch(code):
            response = client.get(SITE, params={"series": code} if code else {})
            return response.raise_for_status().text

        refresh(conn, fetch)
