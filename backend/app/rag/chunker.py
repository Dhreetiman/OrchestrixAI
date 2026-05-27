import threading

import tiktoken

_ENCODER = None
_ENCODER_LOCK = threading.Lock()


def _encoder():
    """Lazily fetch the tiktoken encoding. First call may hit the network,
    so do it only when chunking actually runs (not at app import time)."""
    global _ENCODER
    if _ENCODER is None:
        with _ENCODER_LOCK:
            if _ENCODER is None:
                _ENCODER = tiktoken.get_encoding("cl100k_base")
    return _ENCODER


def chunk_text(
    text: str,
    *,
    target_tokens: int = 500,
    overlap_tokens: int = 60,
) -> list[str]:
    """Split text into token-aware chunks with overlap."""
    if not text:
        return []
    if overlap_tokens >= target_tokens:
        overlap_tokens = max(0, target_tokens // 5)

    enc = _encoder()
    tokens = enc.encode(text)
    if not tokens:
        return []

    step = target_tokens - overlap_tokens
    chunks: list[str] = []
    for start in range(0, len(tokens), step):
        window = tokens[start : start + target_tokens]
        if not window:
            break
        chunks.append(enc.decode(window).strip())
        if start + target_tokens >= len(tokens):
            break
    return [c for c in chunks if c]
