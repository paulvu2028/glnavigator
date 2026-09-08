import argparse
from pathlib import Path
from typing import Sequence

from rich.console import Console
from rich.panel import Panel
from rich.table import Table

from glnavigator.config import DB_PATH, SNAPSHOT_PATH
from glnavigator.db.cards import connect, count_cards, format_card, keyword_search
from glnavigator.ingest.cards import ingest
from glnavigator.llm.provider import get_provider
from glnavigator.retrieve.hybrid import hybrid_search

SYSTEM_PROMPT = """You are Grand Line Navigator, an expert assistant for the One Piece Card Game (OPTCG) by Bandai.

Rules:
- Answer the player's question using the CARD CONTEXT provided below whenever it is relevant.
- Cite cards inline by their ID in square brackets, for example [OP01-077].
- If the context does not contain what you need, say what you do know and clearly state what is uncertain. Never invent card names, effects, or rulings.
- Be concise. When explaining rules interactions, go step by step.
- You are a fan-made tool and are not affiliated with Bandai."""

MAX_HISTORY_MESSAGES = 8


def require_database(console: Console) -> bool:
    if not Path(DB_PATH).exists():
        console.print("[red]No database found. Run 'glnavigator ingest' first.[/red]")
        return False
    conn = connect()
    try:
        if count_cards(conn) == 0:
            console.print("[red]Database is empty. Run 'glnavigator ingest' first.[/red]")
            return False
    finally:
        conn.close()
    return True


def build_context(cards: list[dict]) -> str:
    return "\n\n".join(format_card(card) for card in cards)


def trim_history(messages: list[dict]) -> list[dict]:
    system = [m for m in messages if m["role"] == "system"]
    rest = [m for m in messages if m["role"] != "system"]
    return system + rest[-MAX_HISTORY_MESSAGES:]


def cmd_ingest(args: argparse.Namespace) -> None:
    console = Console()

    def on_progress(done: int, total: int) -> None:
        console.print(f"  embedded {done}/{total} cards", highlight=False)

    console.print(f"[bold]Ingesting[/bold] {args.snapshot}")
    stats = ingest(snapshot_path=args.snapshot, embed=not args.no_embed, on_progress=on_progress)
    console.print(
        Panel(
            f"snapshot generated: {stats['snapshot_generated_at']}\n"
            f"cards in database:  {stats['cards']}\n"
            f"sets in database:   {stats['sets']}\n"
            f"vectors total:      {stats['total']}\n"
            f"vectors embedded:   {stats['embedded']}\n"
            f"vectors removed:    {stats['removed']}",
            title="Ingest complete",
        )
    )


def cmd_search(args: argparse.Namespace) -> None:
    console = Console()
    if not require_database(console):
        raise SystemExit(1)

    results = hybrid_search(
        args.query,
        k=args.top,
        color=args.color,
        card_type=args.type,
        cost_max=args.cost_max,
    )
    if not results:
        console.print("[yellow]No cards matched.[/yellow]")
        return

    table = Table(title=f"Hybrid search: {args.query}", show_lines=False)
    table.add_column("#", justify="right")
    table.add_column("Card ID")
    table.add_column("Name")
    table.add_column("Type")
    table.add_column("Color")
    table.add_column("Cost", justify="right")
    table.add_column("RRF", justify="right")
    for card in results:
        table.add_row(
            str(card["rank"]),
            card["id"],
            card["name"],
            card["card_type"],
            card["color"] or "-",
            str(card["cost"]) if card["cost"] is not None else "-",
            str(card["rrf_score"]),
        )
    console.print(table)

    conn = connect()
    try:
        keyword_hits = keyword_search(
            conn,
            args.query,
            limit=args.top,
            color=args.color,
            card_type=args.type,
            cost_max=args.cost_max,
        )
    finally:
        conn.close()
    if keyword_hits:
        kw_table = Table(title="Keyword-only hits (FTS5)")
        kw_table.add_column("Card ID")
        kw_table.add_column("Name")
        for card in keyword_hits:
            kw_table.add_row(card["id"], card["name"])
        console.print(kw_table)


def cmd_chat(args: argparse.Namespace) -> None:
    console = Console()
    if not require_database(console):
        raise SystemExit(1)

    provider = get_provider()
    console.print(
        Panel(
            "[bold]Grand Line Navigator[/bold] - your OPTCG assistant.\n"
            "Ask about cards, rules, and interactions. Type 'exit' to quit.",
        )
    )
    messages: list[dict] = [{"role": "system", "content": SYSTEM_PROMPT}]

    while True:
        try:
            question = console.input("[bold cyan]You >[/bold cyan] ").strip()
        except (EOFError, KeyboardInterrupt):
            console.print()
            break
        if not question:
            continue
        if question.lower() in {"exit", "quit", "q"}:
            break

        cards = hybrid_search(question, k=args.top)
        if cards:
            user_content = f"CARD CONTEXT:\n{build_context(cards)}\n\nQUESTION: {question}"
        else:
            user_content = (
                f"QUESTION: {question}\n\n"
                "(No matching cards were found in the database. Answer from general "
                "OPTCG rules knowledge if you can, and say clearly what is uncertain.)"
            )
        messages.append({"role": "user", "content": user_content})

        console.print("[bold green]Navigator >[/bold green] ", end="")
        answer_parts: list[str] = []
        try:
            for token in provider.chat_stream(messages):
                print(token, end="", flush=True)
                answer_parts.append(token)
        except ConnectionError:
            console.print(
                "\n[red]Could not reach the LLM server. Is Ollama running?[/red]"
            )
            messages.pop()
            continue
        print()

        messages.append({"role": "assistant", "content": "".join(answer_parts)})
        messages = trim_history(messages)

        if cards:
            table = Table(title="Sources", show_header=True)
            table.add_column("Card ID")
            table.add_column("Name")
            table.add_column("RRF", justify="right")
            for card in cards:
                table.add_row(card["id"], card["name"], str(card["rrf_score"]))
            console.print(table)


def main(argv: Sequence[str] | None = None) -> None:
    parser = argparse.ArgumentParser(
        prog="glnavigator",
        description="Grand Line Navigator: an AI assistant for the One Piece Card Game.",
    )
    subparsers = parser.add_subparsers(dest="command", required=True)

    p_ingest = subparsers.add_parser("ingest", help="Build the card database from the snapshot")
    p_ingest.add_argument("--snapshot", type=Path, default=SNAPSHOT_PATH)
    p_ingest.add_argument("--no-embed", action="store_true", help="Skip vector embedding")
    p_ingest.set_defaults(func=cmd_ingest)

    p_search = subparsers.add_parser("search", help="Search cards (hybrid keyword + semantic)")
    p_search.add_argument("query")
    p_search.add_argument("-k", "--top", type=int, default=10)
    p_search.add_argument("--color", help="Filter by color (e.g. red, black)")
    p_search.add_argument("--type", help="Filter by card type (Leader, Character, Event, Stage)")
    p_search.add_argument("--cost-max", type=int, help="Filter by maximum cost")
    p_search.set_defaults(func=cmd_search)

    p_chat = subparsers.add_parser("chat", help="Interactive RAG chat about OPTCG")
    p_chat.add_argument("-k", "--top", type=int, default=8, help="Cards retrieved per question")
    p_chat.set_defaults(func=cmd_chat)

    args = parser.parse_args(argv)
    args.func(args)
