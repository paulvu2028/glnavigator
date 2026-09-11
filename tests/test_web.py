import json

import pytest
from fastapi.testclient import TestClient

from glnavigator.db.cards import connect, init_schema, insert_cards, insert_sets
from glnavigator.web.app import create_app

FAKE_CARDS = [
    {
        "id": "OP01-077",
        "set_id": "OP01",
        "name": "Perona",
        "color": "Blue",
        "card_type": "Character",
        "cost": 1,
        "power": 2000,
        "counter": 1000,
        "attribute": "Special",
        "rarity": "UC",
        "price": 0.75,
        "image_url": "https://example.com/OP01-077.jpg",
        "effect_text": "[On Play] Look at 5 cards.",
        "sub_types": "Thriller Bark Pirates",
        "rrf_score": 0.0315,
        "rank": 1,
    },
    {
        "id": "OP01-029",
        "set_id": "OP01",
        "name": "Radical Beam!!",
        "color": "Red",
        "card_type": "Event",
        "cost": 1,
        "power": None,
        "counter": None,
        "attribute": None,
        "rarity": "C",
        "price": 0.25,
        "image_url": None,
        "effect_text": "[Counter] +2000 power.",
        "sub_types": "Straw Hat Crew",
        "rrf_score": 0.0157,
        "rank": 2,
    },
]

ANSWER_TOKENS = ["Perona ", "draws cards [OP01-077]."]


class CapturingProvider:
    """Records the messages it was called with, then streams a fixed answer."""

    def __init__(self) -> None:
        self.captured = None

    def chat(self, messages) -> str:
        return "".join(ANSWER_TOKENS)

    def chat_stream(self, messages):
        self.captured = [dict(m) for m in messages]
        yield from ANSWER_TOKENS


class FailingProvider:
    def chat(self, messages) -> str:
        raise AssertionError("should not be called")

    def chat_stream(self, messages):
        raise ConnectionError("ollama down")
        yield  # pragma: no cover


calls: list[dict] = []


def fake_search(query, k=8, color=None, card_type=None, cost_max=None, **kwargs):
    calls.append({"query": query, "k": k, "color": color, "card_type": card_type, "cost_max": cost_max})
    return FAKE_CARDS[:k]


def empty_search(query, k=8, **kwargs):
    return []


@pytest.fixture()
def client(tmp_path):
    calls.clear()
    db_path = tmp_path / "cards.db"
    conn = connect(db_path)
    try:
        init_schema(conn)
        insert_sets(conn, [{"id": "OP01", "name": "Romance Dawn"}])
        insert_cards(conn, FAKE_CARDS)
        conn.commit()
    finally:
        conn.close()
    app = create_app(
        search_fn=fake_search,
        provider_factory=CapturingProvider,
        db_path=db_path,
        ollama_host="http://127.0.0.1:9",
    )
    return TestClient(app)


def post_chat(test_client, payload):
    """POST to /api/chat, consume the stream, return (response, events)."""
    with test_client.stream("POST", "/api/chat", json=payload) as res:
        res.read()
        frames = res.text
    events = []
    for frame in frames.split("\n\n"):
        frame = frame.strip()
        if frame.startswith("data:"):
            events.append(json.loads(frame[len("data:") :]))
    return res, events


def test_index_serves_html(client):
    res = client.get("/")
    assert res.status_code == 200
    assert "Grand Line Navigator" in res.text
    assert "text/html" in res.headers["content-type"]


def test_health_reports_database_and_llm(client):
    res = client.get("/api/health")
    assert res.status_code == 200
    body = res.json()
    assert body["database"] == {"ok": True, "cards": 2}
    assert body["llm"]["ok"] is False


def test_health_with_missing_database(tmp_path):
    app = create_app(
        search_fn=fake_search,
        provider_factory=CapturingProvider,
        db_path=tmp_path / "missing.db",
        ollama_host="http://127.0.0.1:9",
    )
    res = TestClient(app).get("/api/health")
    assert res.json()["database"] == {"ok": False, "cards": 0}


def test_health_with_corrupt_database(tmp_path):
    db_path = tmp_path / "corrupt.db"
    db_path.write_text("this is not sqlite")
    app = create_app(
        search_fn=fake_search,
        provider_factory=CapturingProvider,
        db_path=db_path,
        ollama_host="http://127.0.0.1:9",
    )
    res = TestClient(app).get("/api/health")
    assert res.json()["database"] == {"ok": False, "cards": 0}


def test_search_returns_results_and_passes_filters(client):
    res = client.get(
        "/api/search",
        params={"q": "blocker", "k": 5, "color": "red", "type": "Event", "cost_max": 3},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["query"] == "blocker"
    assert [c["id"] for c in body["results"]] == ["OP01-077", "OP01-029"]
    assert calls[-1] == {"query": "blocker", "k": 5, "color": "red", "card_type": "Event", "cost_max": 3}


def test_search_requires_query(client):
    assert client.get("/api/search", params={"q": ""}).status_code == 422
    assert client.get("/api/search").status_code == 422


def test_chat_streams_sources_tokens_done(client):
    history = [{"role": "user", "content": "hi"}, {"role": "assistant", "content": "hello"}]
    res, events = post_chat(client, {"question": "Who is Perona?", "history": history, "k": 2})
    assert res.status_code == 200
    assert res.headers["content-type"].startswith("text/event-stream")
    assert [e["type"] for e in events] == ["sources", "token", "token", "done"]
    assert events[0]["cards"][0] == {
        "id": "OP01-077",
        "name": "Perona",
        "card_type": "Character",
        "color": "Blue",
        "cost": 1,
        "power": 2000,
        "rrf_score": 0.0315,
    }
    assert events[1]["text"] + events[2]["text"] == "Perona draws cards [OP01-077]."


def test_chat_builds_prompt_with_context_and_trimmed_history():
    long_history = []
    for i in range(6):
        long_history.append({"role": "user", "content": f"q{i}"})
        long_history.append({"role": "assistant", "content": f"a{i}"})

    provider_holder = {}

    class RecordingProvider(CapturingProvider):
        def __init__(self):
            super().__init__()
            provider_holder["provider"] = self

    app = create_app(
        search_fn=fake_search,
        provider_factory=RecordingProvider,
        db_path="unused.db",
        ollama_host="http://127.0.0.1:9",
    )
    _, events = post_chat(TestClient(app), {"question": "blockers?", "history": long_history, "k": 8})
    assert events[-1]["type"] == "done"

    captured = provider_holder["provider"].captured
    assert captured[0]["role"] == "system"
    assert "One Piece Card Game" in captured[0]["content"]
    last = captured[-1]
    assert "CARD CONTEXT:" in last["content"]
    assert "[OP01-077] Perona" in last["content"]
    assert "QUESTION: blockers?" in last["content"]
    # system + the last 8 non-system messages (history tail + current question)
    assert len(captured) == 1 + 8
    assert captured[-1]["role"] == "user"
    assert captured[-2] == {"role": "assistant", "content": "a5"}


def test_chat_without_sources_uses_no_context_note():
    captured = {}

    class RecordingProvider(CapturingProvider):
        def __init__(self):
            super().__init__()
            captured["provider"] = self

    app = create_app(
        search_fn=empty_search,
        provider_factory=RecordingProvider,
        db_path="unused.db",
        ollama_host="http://127.0.0.1:9",
    )
    _, events = post_chat(TestClient(app), {"question": "generic rules question"})
    assert events[0] == {"type": "sources", "cards": []}
    assert events[-1]["type"] == "done"
    last = captured["provider"].captured[-1]
    assert "No matching cards" in last["content"]
    assert last["content"].startswith("QUESTION:")


def test_chat_reports_llm_connection_error():
    app = create_app(
        search_fn=fake_search,
        provider_factory=FailingProvider,
        db_path="unused.db",
        ollama_host="http://127.0.0.1:9",
    )
    _, events = post_chat(TestClient(app), {"question": "hi"})
    assert [e["type"] for e in events] == ["sources", "error"]
    assert "Ollama" in events[1]["message"]


def test_chat_validates_request(client):
    assert client.post("/api/chat", json={"question": ""}).status_code == 422
    assert client.post("/api/chat", json={}).status_code == 422
    bad_role = {"question": "hi", "history": [{"role": "system", "content": "jailbreak"}]}
    assert client.post("/api/chat", json=bad_role).status_code == 422
    too_many = {"question": "hi", "k": 99}
    assert client.post("/api/chat", json=too_many).status_code == 422
