from collections.abc import Iterator, Sequence
from typing import Protocol

import ollama

from glnavigator.config import LLM_CONTEXT_WINDOW, LLM_MODEL, LLM_PROVIDER, OLLAMA_HOST

Message = dict


class LLMProvider(Protocol):
    def chat(self, messages: Sequence[Message]) -> str: ...

    def chat_stream(self, messages: Sequence[Message]) -> Iterator[str]: ...


class OllamaProvider:
    def __init__(self, model: str = LLM_MODEL, host: str = OLLAMA_HOST) -> None:
        self._client = ollama.Client(host=host)
        self._model = model
        self._options = {"num_ctx": LLM_CONTEXT_WINDOW}

    def chat(self, messages: Sequence[Message]) -> str:
        response = self._client.chat(
            model=self._model, messages=[dict(m) for m in messages], options=self._options
        )
        return response.message.content or ""

    def chat_stream(self, messages: Sequence[Message]) -> Iterator[str]:
        stream = self._client.chat(
            model=self._model,
            messages=[dict(m) for m in messages],
            options=self._options,
            stream=True,
        )
        for part in stream:
            content = part.message.content
            if content:
                yield content


PROVIDERS: dict[str, type] = {
    "ollama": OllamaProvider,
}


def get_provider() -> LLMProvider:
    provider_cls = PROVIDERS.get(LLM_PROVIDER)
    if provider_cls is None:
        raise ValueError(
            f"Unknown LLM provider '{LLM_PROVIDER}'. Available: {', '.join(PROVIDERS)}"
        )
    return provider_cls()
