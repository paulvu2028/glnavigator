import hashlib
from collections.abc import Callable
from pathlib import Path

import chromadb
import ollama

from glnavigator.config import CHROMA_DIR, EMBED_BATCH_SIZE, EMBED_MODEL, OLLAMA_HOST

COLLECTION_NAME = "cards"


def embedding_text(card: dict) -> str:
    stats = []
    if card.get("color"):
        stats.append(card["color"])
    stats.append(card["card_type"])
    if card.get("cost") is not None:
        stats.append(f"cost {card['cost']}")
    if card.get("power") is not None:
        stats.append(f"power {card['power']}")
    if card.get("counter") is not None:
        stats.append(f"counter {card['counter']}")
    if card.get("attribute"):
        stats.append(card["attribute"])
    parts = [f"{card['name']} ({', '.join(stats)})"]
    if card.get("sub_types"):
        parts.append(f"Types: {card['sub_types']}")
    if card.get("effect_text"):
        parts.append(f"Effect: {card['effect_text']}")
    return ". ".join(parts)


class VectorStore:
    def __init__(self, persist_dir: str | Path = CHROMA_DIR, host: str = OLLAMA_HOST) -> None:
        self._ollama = ollama.Client(host=host)
        self._chroma = chromadb.PersistentClient(
            path=str(persist_dir),
            settings=chromadb.config.Settings(anonymized_telemetry=False),
        )
        self._collection = self._chroma.get_or_create_collection(
            COLLECTION_NAME,
            metadata={"hnsw:space": "cosine"},
        )

    def _embed(self, texts: list[str]) -> list[list[float]]:
        response = self._ollama.embed(model=EMBED_MODEL, input=texts)
        return [list(e) for e in response.embeddings]

    @staticmethod
    def _metadata(card: dict, text_hash: str) -> dict:
        return {
            "name": card["name"],
            "card_type": card["card_type"],
            "color": card["color"] or "",
            "cost": card["cost"] if card["cost"] is not None else -1,
            "text_hash": text_hash,
        }

    def sync(
        self,
        cards: list[dict],
        on_progress: Callable[[int, int], None] | None = None,
    ) -> dict:
        existing: dict[str, str] = {}
        if self._collection.count():
            current = self._collection.get(include=["metadatas"])
            for card_id, meta in zip(current["ids"], current["metadatas"]):
                existing[card_id] = meta.get("text_hash", "")

        desired: dict[str, tuple[dict, str, str]] = {}
        for card in cards:
            text = embedding_text(card)
            text_hash = hashlib.sha256(text.encode("utf-8")).hexdigest()
            desired[card["id"]] = (card, text, text_hash)

        to_embed = [
            (card_id, desired[card_id][1])
            for card_id in desired
            if existing.get(card_id) != desired[card_id][2]
        ]
        removed = [card_id for card_id in existing if card_id not in desired]

        for start in range(0, len(to_embed), EMBED_BATCH_SIZE):
            batch = to_embed[start : start + EMBED_BATCH_SIZE]
            embeddings = self._embed([text for _, text in batch])
            self._collection.upsert(
                ids=[card_id for card_id, _ in batch],
                embeddings=embeddings,
                documents=[text for _, text in batch],
                metadatas=[
                    self._metadata(desired[card_id][0], desired[card_id][2])
                    for card_id, _ in batch
                ],
            )
            if on_progress:
                on_progress(min(start + EMBED_BATCH_SIZE, len(to_embed)), len(to_embed))

        if removed:
            self._collection.delete(ids=removed)

        return {"total": len(desired), "embedded": len(to_embed), "removed": len(removed)}

    def search(self, query: str, limit: int = 20) -> list[dict]:
        if not self._collection.count():
            return []
        embedding = self._embed([query])[0]
        result = self._collection.query(
            query_embeddings=[embedding],
            n_results=limit,
            include=["metadatas", "documents", "distances"],
        )
        hits = []
        for card_id, meta, document, distance in zip(
            result["ids"][0],
            result["metadatas"][0],
            result["documents"][0],
            result["distances"][0],
        ):
            hit = {
                "id": card_id,
                "text": document,
                "similarity": round(1.0 - distance, 4),
            }
            for key, value in meta.items():
                if key != "text_hash":
                    hit[key] = value
            hits.append(hit)
        return hits


_STORE: VectorStore | None = None


def get_vector_store() -> VectorStore:
    global _STORE
    if _STORE is None:
        _STORE = VectorStore()
    return _STORE
