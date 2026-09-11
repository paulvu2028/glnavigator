"""Shared RAG prompt assembly used by both the CLI and the web app."""

from glnavigator.db.cards import format_card

SYSTEM_PROMPT = """You are Grand Line Navigator, an expert assistant for the One Piece Card Game (OPTCG) by Bandai.

Rules:
- Answer the player's question using the CARD CONTEXT provided below whenever it is relevant.
- Cite cards inline by their ID in square brackets, for example [OP01-077].
- If the context does not contain what you need, say what you do know and clearly state what is uncertain. Never invent card names, effects, or rulings.
- Be concise. When explaining rules interactions, go step by step.
- You are a fan-made tool and are not affiliated with Bandai."""

MAX_HISTORY_MESSAGES = 8


def build_context(cards: list[dict]) -> str:
    return "\n\n".join(format_card(card) for card in cards)


def build_user_content(question: str, cards: list[dict]) -> str:
    if cards:
        return f"CARD CONTEXT:\n{build_context(cards)}\n\nQUESTION: {question}"
    return (
        f"QUESTION: {question}\n\n"
        "(No matching cards were found in the database. Answer from general "
        "OPTCG rules knowledge if you can, and say clearly what is uncertain.)"
    )


def trim_history(messages: list[dict]) -> list[dict]:
    system = [m for m in messages if m["role"] == "system"]
    rest = [m for m in messages if m["role"] != "system"]
    return system + rest[-MAX_HISTORY_MESSAGES:]
