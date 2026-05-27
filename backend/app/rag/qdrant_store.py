import uuid

from qdrant_client import AsyncQdrantClient
from qdrant_client.http import models as qm

from app.core.config import get_settings
from app.core.logging import get_logger
from app.rag.embeddings import EMBEDDING_DIM

log = get_logger("rag.qdrant")
_client: AsyncQdrantClient | None = None


def _get_client() -> AsyncQdrantClient:
    global _client
    if _client is None:
        s = get_settings()
        _client = AsyncQdrantClient(url=s.qdrant_url)
    return _client


def collection_for(session_id: str | uuid.UUID) -> str:
    return f"session_{str(session_id).replace('-', '')}"


async def ensure_collection(session_id: str | uuid.UUID) -> str:
    name = collection_for(session_id)
    c = _get_client()
    existing = await c.collection_exists(collection_name=name)
    if not existing:
        await c.create_collection(
            collection_name=name,
            vectors_config=qm.VectorParams(size=EMBEDDING_DIM, distance=qm.Distance.COSINE),
        )
        log.info("qdrant.collection_created", name=name)
    return name


async def upsert_chunks(
    session_id: str | uuid.UUID,
    *,
    document_id: str,
    document_title: str,
    document_source: str,
    chunks: list[str],
    embeddings: list[list[float]],
) -> int:
    if not chunks:
        return 0
    name = await ensure_collection(session_id)
    points = [
        qm.PointStruct(
            id=str(uuid.uuid4()),
            vector=emb,
            payload={
                "document_id": document_id,
                "title": document_title,
                "source": document_source,
                "chunk_index": idx,
                "text": chunk,
            },
        )
        for idx, (chunk, emb) in enumerate(zip(chunks, embeddings, strict=True))
    ]
    await _get_client().upsert(collection_name=name, points=points, wait=True)
    return len(points)


async def query(
    session_id: str | uuid.UUID,
    query_vector: list[float],
    top_k: int = 5,
) -> list[dict]:
    name = collection_for(session_id)
    c = _get_client()
    if not await c.collection_exists(collection_name=name):
        return []
    hits = await c.query_points(collection_name=name, query=query_vector, limit=top_k)
    out = []
    for h in hits.points:
        payload = h.payload or {}
        out.append(
            {
                "text": payload.get("text", ""),
                "title": payload.get("title", ""),
                "source": payload.get("source", ""),
                "document_id": payload.get("document_id"),
                "chunk_index": payload.get("chunk_index"),
                "score": h.score,
            }
        )
    return out


async def delete_document(session_id: str | uuid.UUID, document_id: str) -> None:
    name = collection_for(session_id)
    c = _get_client()
    if not await c.collection_exists(collection_name=name):
        return
    await c.delete(
        collection_name=name,
        points_selector=qm.FilterSelector(
            filter=qm.Filter(
                must=[qm.FieldCondition(key="document_id", match=qm.MatchValue(value=document_id))]
            )
        ),
    )
