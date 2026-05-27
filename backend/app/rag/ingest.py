import asyncio
import io
import uuid
from urllib.parse import urlparse

import httpx
import trafilatura
from pypdf import PdfReader

from app.core.logging import get_logger
from app.rag import qdrant_store
from app.rag.chunker import chunk_text
from app.rag.embeddings import Embedder

log = get_logger("rag.ingest")


class IngestError(Exception):
    pass


async def ingest_text(
    session_id: str | uuid.UUID,
    *,
    title: str,
    text: str,
    source: str = "text",
) -> dict:
    cleaned = (text or "").strip()
    if not cleaned:
        raise IngestError("Text is empty")
    document_id = str(uuid.uuid4())
    chunks = chunk_text(cleaned)
    if not chunks:
        raise IngestError("Nothing to chunk")
    embedder = Embedder()
    embeddings = await embedder.embed(chunks)
    count = await qdrant_store.upsert_chunks(
        session_id,
        document_id=document_id,
        document_title=title.strip() or "Untitled",
        document_source=source,
        chunks=chunks,
        embeddings=embeddings,
    )
    return {
        "document_id": document_id,
        "title": title.strip() or "Untitled",
        "source": source,
        "chunk_count": count,
        "char_count": len(cleaned),
    }


async def ingest_url(session_id: str | uuid.UUID, url: str) -> dict:
    parsed = urlparse(url)
    if parsed.scheme not in {"http", "https"}:
        raise IngestError("URL must use http or https")
    try:
        async with httpx.AsyncClient(timeout=20.0, follow_redirects=True) as client:
            resp = await client.get(url, headers={"User-Agent": "OrchestrixAI/0.1 (+ingest)"})
            resp.raise_for_status()
            html = resp.text
    except httpx.HTTPError as exc:
        raise IngestError(f"Failed to fetch URL: {exc}") from exc

    # trafilatura is sync; offload
    extracted = await asyncio.to_thread(
        trafilatura.extract, html, include_comments=False, include_tables=False
    )
    if not extracted or not extracted.strip():
        raise IngestError("Could not extract readable text from URL")

    title = await asyncio.to_thread(_extract_title, html, url)
    return await ingest_text(session_id, title=title, text=extracted, source=url)


def _extract_title(html: str, fallback: str) -> str:
    try:
        meta = trafilatura.extract_metadata(html)
        if meta and meta.title:
            return meta.title.strip()
    except Exception:
        pass
    return fallback


async def ingest_pdf(
    session_id: str | uuid.UUID, *, filename: str, data: bytes
) -> dict:
    try:
        reader = await asyncio.to_thread(PdfReader, io.BytesIO(data))
        pages: list[str] = []
        for page in reader.pages:
            try:
                pages.append(page.extract_text() or "")
            except Exception:
                pages.append("")
        text = "\n\n".join(p for p in pages if p.strip())
    except Exception as exc:
        raise IngestError(f"Failed to read PDF: {exc}") from exc

    if not text.strip():
        raise IngestError("PDF contained no extractable text")

    return await ingest_text(
        session_id,
        title=filename or "Untitled PDF",
        text=text,
        source=f"pdf:{filename}",
    )
