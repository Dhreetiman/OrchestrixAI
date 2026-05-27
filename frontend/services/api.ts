const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export type CreateSessionResponse = {
  session_id: string;
  status: string;
};

export type StartResearchResponse = {
  session_id: string;
  status: string;
};

export type ReportCitation = {
  url: string;
  title: string;
  snippet?: string;
};

export type ReportPayload = {
  id: string;
  session_id: string;
  query: string;
  content: string;
  citations: ReportCitation[];
  created_at: string;
};

export type IngestedDocument = {
  id: string;
  title: string;
  source: string;
  kind: "text" | "url" | "pdf";
  chunk_count: number;
  char_count: number;
  created_at: string;
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(parseError(res.status, body));
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

function parseError(status: number, body: string): string {
  try {
    const parsed = JSON.parse(body);
    if (parsed?.detail) return String(parsed.detail);
  } catch {}
  return `${status} ${body || "error"}`;
}

export function createSession() {
  return request<CreateSessionResponse>("/research/sessions", {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export function startResearch(query: string, sessionId?: string) {
  return request<StartResearchResponse>("/research", {
    method: "POST",
    body: JSON.stringify({ query, session_id: sessionId }),
  });
}

export function fetchReport(sessionId: string) {
  return request<ReportPayload>(`/reports/${sessionId}`);
}

export function fetchReports() {
  return request<Array<Omit<ReportPayload, "content" | "citations">>>("/reports");
}

export function listDocuments(sessionId: string) {
  return request<IngestedDocument[]>(`/research/${sessionId}/documents`);
}

export function ingestText(sessionId: string, title: string, text: string) {
  return request<IngestedDocument>(`/research/${sessionId}/documents/text`, {
    method: "POST",
    body: JSON.stringify({ title, text }),
  });
}

export function ingestUrl(sessionId: string, url: string) {
  return request<IngestedDocument>(`/research/${sessionId}/documents/url`, {
    method: "POST",
    body: JSON.stringify({ url }),
  });
}

export async function ingestPdf(sessionId: string, file: File): Promise<IngestedDocument> {
  const form = new FormData();
  form.append("file", file);
  form.append("title", file.name);
  const res = await fetch(`${API_URL}/research/${sessionId}/documents/pdf`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(parseError(res.status, body));
  }
  return (await res.json()) as IngestedDocument;
}

export function deleteDocument(sessionId: string, documentId: string) {
  return request<void>(`/research/${sessionId}/documents/${documentId}`, {
    method: "DELETE",
  });
}
