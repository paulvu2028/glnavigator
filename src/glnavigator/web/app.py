"""FastAPI application exposing card search and RAG chat over HTTP."""

import json
import re
import sqlite3
from collections.abc import Callable, Iterator
from contextlib import closing
from pathlib import Path
from tempfile import NamedTemporaryFile
from typing import Annotated

import httpx
from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import FileResponse, HTMLResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from starlette.middleware.gzip import GZipMiddleware

from glnavigator.config import DB_PATH, LLM_MODEL, OLLAMA_HOST
from glnavigator.db.cards import connect, count_cards, keyword_search, official_catalog
from glnavigator.decks import resolve_decklist
from glnavigator.llm.provider import LLMProvider, get_provider
from glnavigator.odds import odds_for_samples
from glnavigator.rag import SYSTEM_PROMPT, build_user_content, trim_history
from glnavigator.retrieve.hybrid import hybrid_search

STATIC_DIR = Path(__file__).parent / "static"
LLM_TIMEOUT_SECONDS = 2.0
CHAT_QUESTION_MAX = 2000
SEARCH_QUERY_MAX = 200
DECKLIST_TEXT_MAX = 8000
ODDS_SAMPLES_MAX = 8
ODDS_VALUE_MAX = 60


class ChatMessage(BaseModel):
    role: str = Field(pattern="^(user|assistant)$")
    content: str


class ChatRequest(BaseModel):
    question: str = Field(min_length=1, max_length=CHAT_QUESTION_MAX)
    history: list[ChatMessage] = Field(default_factory=list)
    k: int = Field(default=8, ge=1, le=25)


class OddsRequest(BaseModel):
    copies: int = Field(ge=0, le=8)
    pool: int = Field(ge=0, le=ODDS_VALUE_MAX)
    samples: dict[
        Annotated[str, Field(pattern=r"^[a-z0-9_]{1,24}$")],
        Annotated[int, Field(ge=0, le=ODDS_VALUE_MAX)],
    ] = Field(min_length=1, max_length=ODDS_SAMPLES_MAX)


class DecklistRequest(BaseModel):
    text: str = Field(min_length=1, max_length=DECKLIST_TEXT_MAX)


class CurveRequest(BaseModel):
    leader: str
    opponent: str
    cards: dict[str, Annotated[int, Field(ge=1, le=4)]] = Field(max_length=50)
    first: bool
    focus: str | None = None


def sse(payload: dict) -> str:
    return f"data: {json.dumps(payload)}\n\n"


def source_card(card: dict) -> dict:
    return {
        "id": card["id"],
        "name": card["name"],
        "card_type": card["card_type"],
        "color": card.get("color"),
        "cost": card.get("cost"),
        "power": card.get("power"),
        "rrf_score": card.get("rrf_score"),
    }


def create_app(
    search_fn: Callable[..., list[dict]] = hybrid_search,
    provider_factory: Callable[[], LLMProvider] = get_provider,
    db_path: str | Path = DB_PATH,
    ollama_host: str = OLLAMA_HOST,
) -> FastAPI:
    app = FastAPI(title="Grand Line Navigator", version="0.1.0")
    app.mount("/static", StaticFiles(directory=STATIC_DIR))
    app.add_middleware(GZipMiddleware, minimum_size=1024)

    @app.post("/api/curve")
    def curve(request: CurveRequest) -> StreamingResponse:
        with closing(connect(db_path)) as conn:
            db = official_catalog(conn)
        meta = json.loads((STATIC_DIR / "oplay.json").read_text())["leaders"]
        enemy = meta.get(request.opponent)
        own = meta.get(request.leader, {})
        if (
            not enemy
            or request.leader not in db
            or db[request.leader]["card_type"] != "Leader"
            or sum(request.cards.values()) != 50
            or not request.cards.keys() <= db.keys()
            or request.focus
            and (
                request.focus not in db
                or request.focus not in request.cards
                and request.focus not in own.get("usage", {})
            )
        ):
            raise HTTPException(422, "Invalid matchup or card")

        def describe(card_id: str, owner: str = "MINE") -> str:
            c = db[card_id]
            cost = c["cost"]
            leader = request.leader if owner == "MINE" else request.opponent
            if (
                leader == "OP09-042"
                and c["card_type"] == "Character"
                and "Cross Guild" in (c["sub_types"] or "")
            ):
                cost = f"{cost} (or 5 DON!! + discard via Buggy)"
            return (
                f"{card_id} {c['name']} {c['card_type']} {c['sub_types']} "
                f"cost {cost} power {c['power']} counter {c['counter']}: "
                f"{c['effect_text']}"
            )

        def deck(leader: str, cards: dict, owner: str) -> str:
            return "\n".join(
                [
                    f"{owner}: {describe(leader, owner)}",
                    *(f"{owner} {n}x {describe(i, owner)}" for i, n in cards.items()),
                ]
            )

        task = (
            "Name two main-deck cards to look for in the opening five, early and late plays, attack order, "
            "a fallback if disrupted and two specific tech choices with tradeoffs."
        )
        if own and not request.focus:
            alternatives = [
                f"{describe(i)} ({g} of {own['results'][0]} appearances, typically {n} copies)"
                for i, (g, n) in own["usage"].items()
                if i in db and i not in request.cards
            ][:5]
            task += "\nPossible additions outside my list:\n" + "\n".join(alternatives)
        if request.focus:
            usage = own.get("usage", {}).get(request.focus)
            sample = (
                f"{usage[0]} of {own['results'][0]} ranked appearances"
                if usage
                else "unlisted"
            )
            task = (
                f"Evaluate MY card: {describe(request.focus)}. Usage: {sample}. "
                f"I run {request.cards.get(request.focus, 0)} copies. "
                "Write exactly three short lines: verdict (keep/cut/test, 0-4 copies); "
                "one reason based on its printed effect; one matchup tradeoff. "
                "Do not speculate about turn numbers or effects outside the text."
            )
        prompt = (
            f"My deck going {'first' if request.first else 'second'}:\n"
            f"{deck(request.leader, request.cards, 'MINE')}\nOpponent:\n"
            f"{deck(request.opponent, enemy['cards'], 'ENEMY')}\n{task}"
        )
        messages = [
            {
                "role": "system",
                "content": "Coach One Piece Card Game in under 180 words. "
                "Use only supplied card effects and lists. Respect costs and conditions. "
                "DON!! is a separate resource deck. It cannot be drawn or kept in hand. "
                "A mulligan replaces all five opening cards. Leaders start on the field. "
                "First starts with 1 DON!!, second with 2, add 2 to cap 10. Neither player "
                "attacks on their first turn. New Characters need Rush to attack. "
                "Distinguish suggestions from measured usage. Plain text.",
            },
            {"role": "user", "content": prompt},
        ]

        def tokens() -> Iterator[str]:
            try:
                yield from provider_factory().chat_stream(messages)
            except (ConnectionError, httpx.HTTPError):
                yield "\nLocal AI unavailable. Check Ollama and try again."

        return StreamingResponse(tokens(), media_type="text/plain")

    @app.get("/api/catalog")
    def catalog() -> dict:
        with closing(connect(db_path)) as conn:
            rows = official_catalog(conn)
            if rows:
                return {"series": rows.pop("series"), "cards": list(rows.values())}
            cards = [
                dict(row)
                for row in conn.execute("SELECT * FROM cards WHERE instr(id,'_')=0")
            ]
            return {"series": {}, "cards": cards}

    @app.get("/api/art/{filename}")
    def art(filename: str, v: str = Query("", pattern=r"^\d{0,12}$")) -> FileResponse:
        if not re.fullmatch(r"[A-Z0-9]+-\d+(?:_[a-z]\d+)?\.png", filename):
            raise HTTPException(404)
        folder = Path(db_path).parent / "art"
        folder.mkdir(exist_ok=True)
        path = folder / f"{v}-{filename}"
        if not path.exists():
            url = f"https://en.onepiece-cardgame.com/images/cardlist/card/{filename}"
            for src in (f"{url}?{v}", url):
                try:
                    response = httpx.get(src, timeout=12)
                except httpx.HTTPError:
                    continue
                if response.is_success and response.content.startswith(
                    b"\x89PNG\r\n\x1a\n"
                ):
                    with NamedTemporaryFile(dir=folder, delete=False) as tmp:
                        tmp.write(response.content)
                    Path(tmp.name).replace(path)
                    break
            else:
                raise HTTPException(502, "Artwork unavailable")
        return FileResponse(path, headers={"Cache-Control": "public, max-age=604800"})

    @app.get("/")
    def index() -> HTMLResponse:
        # A new page must never reuse an older script with incompatible globals.
        def versioned(match: re.Match[str]) -> str:
            asset = STATIC_DIR / match[1]
            return f"{match[0]}?v={asset.stat().st_mtime_ns}"

        html = (STATIC_DIR / "index.html").read_text(encoding="utf-8")
        html = re.sub(r'/static/([\w-]+\.(?:js|css))(?=")', versioned, html)
        return HTMLResponse(html, headers={"Cache-Control": "no-cache"})

    @app.get("/api/health")
    def health() -> dict:
        db_ok = Path(db_path).exists()
        cards = 0
        if db_ok:
            try:
                conn = connect(db_path)
                try:
                    cards = count_cards(conn)
                finally:
                    conn.close()
            except sqlite3.Error:
                cards = 0
        db_ok = db_ok and cards > 0

        llm_ok = False
        try:
            httpx.get(
                f"{ollama_host.rstrip('/')}/api/tags", timeout=LLM_TIMEOUT_SECONDS
            )
            llm_ok = True
        except httpx.HTTPError:
            llm_ok = False

        return {
            "database": {"ok": db_ok, "cards": cards},
            "llm": {"ok": llm_ok, "model": LLM_MODEL},
        }

    @app.get("/api/search")
    def search(
        q: str = Query(min_length=1, max_length=SEARCH_QUERY_MAX),
        k: int = Query(default=10, ge=1, le=25),
        color: str | None = None,
        type: str | None = None,
        cost_max: int | None = Query(default=None, ge=0, le=15),
    ) -> dict:
        results = search_fn(q, k=k, color=color, card_type=type, cost_max=cost_max)
        return {"query": q, "results": results}

    @app.post("/api/odds")
    def odds(request: OddsRequest) -> dict:
        try:
            return odds_for_samples(request.copies, request.pool, request.samples)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    @app.get("/api/cards/quick")
    def quick_search(
        q: str = Query(min_length=1, max_length=SEARCH_QUERY_MAX),
        k: int = Query(default=5, ge=1, le=10),
    ) -> dict:
        conn = connect(db_path)
        try:
            rows = keyword_search(conn, q, limit=k)
        finally:
            conn.close()
        return {
            "query": q,
            "results": [
                {
                    "id": row["id"],
                    "name": row["name"],
                    "card_type": row["card_type"],
                    "cost": row["cost"],
                    "image_url": row["image_url"],
                }
                for row in rows
            ],
        }

    @app.post("/api/decklist")
    def decklist(request: DecklistRequest) -> dict:
        conn = connect(db_path)
        try:
            return resolve_decklist(conn, request.text)
        finally:
            conn.close()

    @app.post("/api/chat")
    def chat(request: ChatRequest) -> StreamingResponse:
        provider = provider_factory()
        history = [{"role": m.role, "content": m.content} for m in request.history]

        def event_stream() -> Iterator[str]:
            cards = search_fn(request.question, k=request.k)
            yield sse({"type": "sources", "cards": [source_card(c) for c in cards]})

            messages = (
                [{"role": "system", "content": SYSTEM_PROMPT}]
                + history
                + [
                    {
                        "role": "user",
                        "content": build_user_content(request.question, cards),
                    }
                ]
            )
            try:
                for token in provider.chat_stream(trim_history(messages)):
                    yield sse({"type": "token", "text": token})
            except ConnectionError:
                yield sse(
                    {
                        "type": "error",
                        "message": "Could not reach the LLM server. Is Ollama running?",
                    }
                )
                return
            yield sse({"type": "done"})

        return StreamingResponse(
            event_stream(),
            media_type="text/event-stream",
            headers={"Cache-Control": "no-cache"},
        )

    return app
