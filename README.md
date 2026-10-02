# Grand Line Navigator

An AI assistant for the One Piece Card Game (OPTCG). Ask questions about cards, rules
interactions, and effects, and get answers grounded in the real card database with
citations back to card IDs. Includes a live game tracker and odds drills to train
in-game card counting.

Phase 1 of a three-phase project:

1. **Card knowledge base + RAG chat** (this phase): full card database, hybrid
   keyword + semantic search, retrieval-augmented chat with a local LLM
2. Agentic deck coach: paste a decklist, get analysis; describe a strategy, get a deck
3. Meta intelligence: tournament decklist ingestion, meta reports, matchup coach

## How it works

```
snapshot.json ──> ingest ──> SQLite (cards, FTS5 keyword index)
   (optcgapi.com)  │            │
                    └──> Ollama embeddings ──> ChromaDB (semantic index)
                                                   │
question ──> hybrid search (RRF fusion) ──> context ──> local LLM ──> cited answer
```

- **Hybrid retrieval**: exact card names and keywords are best found with full-text
  search (SQLite FTS5); conceptual questions like "cards that punish rested characters"
  need semantic search (vector embeddings). Results are merged with
  [reciprocal rank fusion](https://plg.uwaterloo.ca/~gvcormac/cormacksigir09-rrf.pdf).
- **Local first**: the LLM and embedding models run locally via Ollama, so there is no
  API key and no cost. The provider layer is swappable (`GLN_LLM_PROVIDER`) so a cloud
  model can be dropped in later without touching the rest of the code.

## Setup

Requirements: Linux/macOS, ~10 GB free disk, 8 GB+ RAM.

1. Install [uv](https://docs.astral.sh/uv/) and [Ollama](https://ollama.com)
2. Start the Ollama server (if not already running as a service):

   ```sh
   ollama serve &
   ```

3. Pull the models:

   ```sh
   ollama pull qwen2.5:7b
   ollama pull nomic-embed-text
   ```

3. Download the card snapshot from
   [optcg-data](https://github.com/Riccardo-Preto/optcg-data) (generated from
   [optcgapi.com](https://optcgapi.com)) into `data/raw/snapshot.json`
4. Build the database and vector index:

   ```sh
   uv run glnavigator ingest
   ```

## Usage

```sh
uv run glnavigator chat                          # interactive RAG chat (terminal)
uv run glnavigator serve                         # web UI at http://127.0.0.1:8000
uv run glnavigator search "cheap red blocker" -k 5
uv run glnavigator search "rush" --color red --type character --cost-max 3
uv run glnavigator ingest --no-embed             # rebuild SQLite only
uv run pytest                                    # run tests
```

The web UI (`serve`) offers the same RAG chat in the browser, with streamed
answers, clickable card-ID citations, and a card search view with filters
(color, type, max cost). It listens on localhost only by default; use
`--host`/`--port` to change that.

### Tracker and Drills

The web UI also has two gameplay tabs (both work with just the card database -
no Ollama needed):

- **Tracker**: a live seen-cards companion for both sides of the table. Paste a
  decklist when you know it (yours always, an opponent's meta list, open-list
  events); without a list, cards default to a 4-copy cap. Log cards you've
  seen with `+`/`-` steppers, keep rough zone sizes (deck/hand/life) current,
  and each tracked card shows live odds: chance they hold another copy right
  now, draw one within 2 turns, or have one sitting in life. Your own panel
  uses pool = deck + life (you know your hand); the opponent's pool is
  deck + hand + life. State persists in the browser via localStorage.
- **Drills**: random realistic scenarios ("they run 4 Ice Age, you've seen 2,
  ~34 unknown cards, hand of 4 - odds they're holding another?"). Answer with
  a rough-odds bucket, get instant feedback with the exact number plus the
  mental-math path (`2 in 34 ≈ 6% per card → 1−(0.94)⁴ ≈ 22%`), and build a
  streak. The point is internalizing the approximation so you can do it at
  the table without the tool.

Every odds question reduces to one hypergeometric sample: "at least one of K
remaining copies in a sample of S from the unknown pool of P" - a hand, the
next N draws, and a life area are all just different sample sizes over the
same pool, so the math stays exact mid-game.

Example questions for chat:

- "How does Kalgara's On Play ability interact with blockers?"
- "What events can I use to counter a 9000 power attack?"
- "Explain what Banish does"

## Configuration

| Environment variable | Default | Purpose |
|---|---|---|
| `GLN_DATA_DIR` | `<repo>/data` | Where the database and vector store live |
| `GLN_LLM_PROVIDER` | `ollama` | LLM backend (`ollama` today, cloud providers later) |
| `GLN_LLM_MODEL` | `qwen2.5:7b` | Chat model |
| `GLN_EMBED_MODEL` | `nomic-embed-text` | Embedding model |
| `OLLAMA_HOST` | `http://127.0.0.1:11434` | Ollama server address |

## Data notes and known limitations

- Cards come from a community API; DON!! cards are excluded (they carry no
  searchable rules text).
- The API represents multiple sub-types as a single space-separated string
  (for example `Animal Straw Hat Crew`). That raw string is searchable but not
  yet split into a structured list; that lands with the Phase 2 deck tooling.
- Leader cards lack a Life value in this data source; a future enrichment pass
  can pull that from the official Bandai cardlist.
- Market prices are community estimates and change often.
- The snapshot stores alternate-art printings as separate rows with suffixed IDs
  (`OP11-009_r1`, `ST12-005_p1`). The decklist resolver canonicalizes these to
  the base card number, since printings share a deckbuilding identity (max 4).

## Project structure

```
src/glnavigator/
  config.py            paths, model names, env overrides
  ingest/cards.py      snapshot parsing, cleaning, loading
  db/cards.py          SQLite schema, FTS5 keyword search, formatting
  db/vectors.py        ChromaDB vector store, Ollama embeddings, incremental sync
  retrieve/hybrid.py   reciprocal rank fusion over keyword + semantic results
  llm/provider.py      provider abstraction (Protocol) with Ollama implementation
  rag.py               shared prompt assembly (system prompt, context, history)
  odds.py              hypergeometric odds engine (exact + rough mental-math)
  decks.py             decklist parsing and card resolution (Phase 2 slice)
  web/app.py           FastAPI app: chat SSE stream, search, odds, decklist, health
  web/static/          browser UI (single page, no build step)
  cli.py               ingest / search / chat / serve commands
tests/                 unit tests for cleaning, fusion, formatting, odds, decks, web API
```

## Data sources

- [optcgapi.com](https://optcgapi.com) via the
  [optcg-data](https://github.com/Riccardo-Preto/optcg-data) snapshot (card database)
- Official Bandai cardlist and rulebook (rules reference; planned for rules ingestion)
- [One Piece Top Decks](https://onepiecetopdecks.com) (tournament decklists, Phase 3)

This is a fan-made tool and is not affiliated with or endorsed by Bandai Namco.
