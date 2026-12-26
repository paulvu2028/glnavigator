# Grand Line Navigator

An AI assistant for the One Piece Card Game (OPTCG). Ask questions about cards, rules
interactions, and effects, and get answers grounded in the real card database with
citations back to card IDs. Includes a live game tracker and odds drills to train
in-game card counting.

## Best Curve

Open `/#curve` and paste an OPlay v2 deck-builder URL or a list with one
`4xOP09-056` entry per line and a Leader. Imports stay in the browser.
Change a play to recalculate subsequent turns for that side. The planner
ranks plays by heuristics, with extra lines for Buggy, OP13 Luffy and ST38
Crocodile. It assumes ideal hands, surviving Characters, and normal DON!!
progression. It does not resolve a full game or validate tournament legality.
Draw percentages cover the cards in one play, independently of earlier plays.

`oplay.json` combines [OPlay's ranked leader results](https://oplaytcg.com/en/meta-stats)
and [deck statistics](https://oplaytcg.com/api/meta/decks/en) for the seven-day
window published December 25, 2026. Each opponent uses the first popular
50-card list available in the English catalog. Results store games, wins,
games going first and wins going first. Usage stores appearances and modal
copy count. The snapshot is static. AI reviews send both lists to the
configured model via `/api/curve`; check suggestions against card text.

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

## Local deck builder and drills

Install [uv](https://docs.astral.sh/uv/), then run:

```sh
uv run python -m glnavigator.ingest.official
uv run glnavigator serve
```

Open http://127.0.0.1:8000. Run the first command again for future releases.
It reads every product listed on the official English card list, groups alternate
printings by card number and updates SQLite and keyword search. The server caches
art under `data/art` when first viewed. The builder and drills work without Ollama.

## Chat setup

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

### Deck Builder and Drills

- **Build**: Search by name, number, type or effect. Filter by color, product,
  category, stats and more. Click artwork to inspect a card and its printings.
  Use + and - to build a list or import one using `Leader: OP18-001` and
  `4x OP18-002` on separate lines. Opening odds assume a finished 50-card deck.
  Leader color warnings and copy limits are basic checks, not tournament validation.
- **Live tracker**: Switch between your deck and the opponent. Use + and - to
  record seen copies, then adjust zone sizes. Your unknown pool is deck plus
  life. For your opponent, include their hand. Odds show the chance of at least
  one copy in the indicated sample, without replacement. Unlisted cards assume
  four copies. Both sides and their notes persist in browser local storage.
- **Drills**: The home page opens on Daily five. Each local date has the same
  five questions for every player. Progress and completion streaks stay in this
  browser. Copy the result after question five or select an unlimited practice
  mode. Opponent hands and Life stay face down. Tap either Trash pile to see
  the public cards. The two fields mirror the [official playsheet](https://en.onepiece-cardgame.com/pdf/playsheet.pdf).
  Rested cards appear sideways. Click a card for its effects or a player link
  for the source deck on Egman. Card odds mixes searches and opponent reads.
  For searches, count unknown Life in the pool and exclude
  known bottom cards. The example reveal highlights cards meeting the question's
  target, which may be narrower than the search effect.
- **Chat**: Open the right panel from any tab and close it with Escape.
  It streams answers with clickable citations. Run the snapshot ingest
  after the official refresh to update the optional semantic index.

### Drill sources and assumptions

The positions are original exercises built from four December 2026 OP18 lists
on [Egman's tournament page](https://deckbuilder.egmanevents.com/optcg/tournaments):
Monroeville winner Enel and runner-up Franky, Utrecht winner Rocks, and Montreal
Top 4 Buggy. `web/static/regionals.json` stores the lists locally. Refreshing the
card catalog does not change the drill pool. When updating the lists, review
[Standard rotation](https://en.onepiece-cardgame.com/topics/013.php) and
[restrictions](https://en.onepiece-cardgame.com/news/restriction.html). The checks
in `lethal.js` cover blocks 2-5 and X through March 2027 and the November 27
restrictions. These lists require no older reprint exceptions.

Lethal odds assumes a random unknown pool and optimal defense. The counter
puzzles have exactly one more attack than Life plus blockers, so stopping any
one attack with Counter saves the defender. The last-Life Trigger puzzle
separately accounts for Cross Guild searching the next four cards. These
calculations apply to the displayed conditions only. Run `node --test tests/*.test.cjs`
for the probability and eligibility checks.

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

- The builder uses the English product listings, including promotional products.
  The community snapshot supplies additional printing and market data for search.
- Market prices are community estimates and change often.
- The snapshot stores alternate-art printings as separate rows with suffixed IDs
  (`OP11-009_r1`, `ST12-005_p1`). The decklist resolver canonicalizes these to
  the base card number, since printings share a deckbuilding identity (max 4).

## Project structure

```
src/glnavigator/
  config.py            paths, model names, env overrides
  ingest/official.py   English catalog refresh and printing groups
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
- [Official English card list](https://en.onepiece-cardgame.com/cardlist/) (cards and images)
- [One Piece Top Decks](https://onepiecetopdecks.com) (tournament decklists, Phase 3)

This is a fan-made tool and is not affiliated with or endorsed by Bandai Namco.
