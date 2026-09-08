import os
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]

DATA_DIR = Path(os.environ.get("GLN_DATA_DIR", str(PROJECT_ROOT / "data")))
RAW_DIR = DATA_DIR / "raw"
DB_PATH = DATA_DIR / "glnavigator.db"
CHROMA_DIR = DATA_DIR / "chroma"
SNAPSHOT_PATH = RAW_DIR / "snapshot.json"

LLM_PROVIDER = os.environ.get("GLN_LLM_PROVIDER", "ollama")
LLM_MODEL = os.environ.get("GLN_LLM_MODEL", "qwen2.5:7b")
EMBED_MODEL = os.environ.get("GLN_EMBED_MODEL", "nomic-embed-text")
OLLAMA_HOST = os.environ.get("OLLAMA_HOST", "http://127.0.0.1:11434")

EMBED_BATCH_SIZE = 64
LLM_CONTEXT_WINDOW = 8192
