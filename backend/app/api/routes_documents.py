import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import get_current_user
from app.core.logging import get_logger
from app.core.metrics import DOCUMENTS_INGESTED
from app.core.rate_limit import limiter
from app.core.security import sanitize
from app.db.models import Document, ResearchSession, User
from app.db.session import get_db
from app.rag import qdrant_store
from app.rag.ingest import IngestError, ingest_pdf, ingest_text, ingest_url

router = APIRouter(prefix="/research/{session_id}/documents", tags=["documents"])
log = get_logger("api.documents")

_MAX_PDF_BYTES = 15 * 1024 * 1024  # 15 MB


class TextIngest(BaseModel):
    title: str = Field(default="Pasted text", max_length=512)
    text: str = Field(min_length=1, max_length=200_000)


class UrlIngest(BaseModel):
    url: str = Field(min_length=4, max_length=2048)


class DocumentOut(BaseModel):
    id: uuid.UUID
    title: str
    source: str
    kind: str
    chunk_count: int
    char_count: int
    created_at: str


async def _require_session(
    session_id: uuid.UUID, db: AsyncSession, user: User
) -> ResearchSession:
    row = await db.get(ResearchSession, session_id)
    if row is None or row.user_id != user.id:
        raise HTTPException(status_code=404, detail="session not found")
    return row


def _to_out(d: Document) -> DocumentOut:
    return DocumentOut(
        id=d.id,
        title=d.title,
        source=d.source,
        kind=d.kind,
        chunk_count=d.chunk_count,
        char_count=d.char_count,
        created_at=d.created_at.isoformat(),
    )


async def _record(
    db: AsyncSession,
    *,
    session_id: uuid.UUID,
    result: dict,
    kind: str,
) -> Document:
    doc = Document(
        id=uuid.UUID(result["document_id"]),
        session_id=session_id,
        title=result["title"],
        source=result["source"],
        kind=kind,
        chunk_count=result.get("chunk_count", 0),
        char_count=result.get("char_count", 0),
    )
    db.add(doc)
    await db.commit()
    await db.refresh(doc)
    return doc


@router.get("", response_model=list[DocumentOut])
async def list_documents(
    session_id: uuid.UUID,
    current: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[DocumentOut]:
    await _require_session(session_id, db, current)
    rows = (
        await db.execute(
            select(Document)
            .where(Document.session_id == session_id)
            .order_by(Document.created_at.asc())
        )
    ).scalars().all()
    return [_to_out(d) for d in rows]


@router.post("/text", response_model=DocumentOut, status_code=status.HTTP_201_CREATED)
@limiter.limit("30/minute")
async def ingest_text_endpoint(
    request: Request,
    session_id: uuid.UUID,
    payload: TextIngest,
    current: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> DocumentOut:
    await _require_session(session_id, db, current)
    cleaned_title = sanitize(payload.title, max_length=512) or "Pasted text"
    cleaned_text = sanitize(payload.text, max_length=200_000)
    if len(cleaned_text) < 1:
        raise HTTPException(status_code=400, detail="text is empty after sanitization")
    try:
        result = await ingest_text(session_id, title=cleaned_title, text=cleaned_text)
    except IngestError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    doc = await _record(db, session_id=session_id, result=result, kind="text")
    DOCUMENTS_INGESTED.labels("text").inc()
    log.info("ingest.text", session_id=str(session_id), chunks=doc.chunk_count)
    return _to_out(doc)


@router.post("/url", response_model=DocumentOut, status_code=status.HTTP_201_CREATED)
@limiter.limit("20/minute")
async def ingest_url_endpoint(
    request: Request,
    session_id: uuid.UUID,
    payload: UrlIngest,
    current: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> DocumentOut:
    await _require_session(session_id, db, current)
    try:
        result = await ingest_url(session_id, payload.url)
    except IngestError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    doc = await _record(db, session_id=session_id, result=result, kind="url")
    DOCUMENTS_INGESTED.labels("url").inc()
    log.info("ingest.url", session_id=str(session_id), url=payload.url, chunks=doc.chunk_count)
    return _to_out(doc)


@router.post("/pdf", response_model=DocumentOut, status_code=status.HTTP_201_CREATED)
@limiter.limit("10/minute")
async def ingest_pdf_endpoint(
    request: Request,
    session_id: uuid.UUID,
    file: UploadFile = File(...),
    title: str | None = Form(default=None),
    current: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> DocumentOut:
    await _require_session(session_id, db, current)
    if file.content_type and "pdf" not in file.content_type.lower():
        raise HTTPException(status_code=400, detail="Expected a PDF upload")
    data = await file.read()
    if len(data) > _MAX_PDF_BYTES:
        raise HTTPException(status_code=413, detail="PDF too large (max 15 MB)")
    filename = title or file.filename or "uploaded.pdf"
    try:
        result = await ingest_pdf(session_id, filename=filename, data=data)
    except IngestError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    doc = await _record(db, session_id=session_id, result=result, kind="pdf")
    DOCUMENTS_INGESTED.labels("pdf").inc()
    log.info("ingest.pdf", session_id=str(session_id), file=filename, chunks=doc.chunk_count)
    return _to_out(doc)


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_document(
    session_id: uuid.UUID,
    document_id: uuid.UUID,
    current: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    await _require_session(session_id, db, current)
    row = await db.get(Document, document_id)
    if row is None or row.session_id != session_id:
        raise HTTPException(status_code=404, detail="document not found")
    await qdrant_store.delete_document(session_id, str(document_id))
    await db.delete(row)
    await db.commit()
