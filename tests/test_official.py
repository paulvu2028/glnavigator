import sqlite3
from contextlib import closing

import httpx
import pytest
from fastapi.testclient import TestClient

from glnavigator.db.cards import keyword_search
from glnavigator.ingest.cards import ingest
from glnavigator.ingest.official import refresh
from glnavigator.retrieve import hybrid
from glnavigator.web.app import create_app

INDEX = '<option value="569118">OP18</option><option value="569901">Promo</option>'
CARD = """<dl class="modalCol"><div class="infoCol"><span>OP18-001</span>
<span>L</span><span>LEADER</span></div><div class="cardName">Karoo</div>
<div class="frontCol"><img data-src="../images/cardlist/card/OP18-001.png?261124"></div>
<div class="cost"><h3>Life</h3>4</div><div class="color"><h3>Color</h3>Red/Blue</div>
<div class="text"><h3>Effect</h3>Gain [Rush].</div>
<div class="block"><h3>Block<br>icon</h3>5</div></dl>"""


def test_sync_and_partial_failure(tmp_path, monkeypatch):
    db = tmp_path / "test.db"
    pages = {"": INDEX, "569118": CARD, "569901": CARD.replace(".png", "_p1.png")}
    with closing(sqlite3.connect(db)) as conn:
        conn.row_factory = sqlite3.Row
        refresh(conn, pages.__getitem__)
        assert keyword_search(conn, "rush")[0]["id"] == "OP18-001"
        pages["569901"] = ""
        with pytest.raises(ValueError, match="Empty series"):
            refresh(conn, pages.__getitem__)
    snapshot = tmp_path / "snapshot.json"
    snapshot.write_text('{"cards": [], "sets": []}')
    ingest(snapshot, db, embed=False)

    def offline():
        raise ConnectionError

    monkeypatch.setattr(hybrid, "get_vector_store", offline)
    assert hybrid.hybrid_search("Karoo", db_path=db)[0]["id"] == "OP18-001"
    with TestClient(create_app(db_path=db)) as client:
        result = client.get("/api/catalog").json()
        (card,) = result["cards"]
        assert card["series"] == ["569118", "569901"]
        assert len(card["arts"]) == 2
        assert card["life"] == 4 and card["cost"] is None
        assert card["color"] == "Red Blue" and card["block"] == "5"
        deck = client.post("/api/decklist", json={"text": "Leader: OP18-001"}).json()
        assert deck["leader"]["name"] == "Karoo"


def test_art_validation_and_cache(tmp_path, monkeypatch):
    calls = []

    def fetch(url, **kwargs):
        calls.append(url)
        return httpx.Response(200, content=b"\x89PNG\r\n\x1a\n")

    monkeypatch.setattr(httpx, "get", fetch)
    with TestClient(create_app(db_path=tmp_path / "test.db")) as client:
        assert client.get("/api/art/invalid.png").status_code == 404
        for _ in range(2):
            response = client.get("/api/art/OP18-001_p1.png?v=261124")
            assert response.headers["content-type"] == "image/png"
        assert calls == [
            "https://en.onepiece-cardgame.com/images/cardlist/card/OP18-001_p1.png?261124"
        ]
