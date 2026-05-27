import { useAuthStore } from "@/store/authStore";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export type CreateSessionResponse = { session_id: string; status: string };
export type StartResearchResponse = { session_id: string; status: string };
export type ReportCitation = { url: string; title: string; snippet?: string };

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

export class AuthRequiredError extends Error {
  constructor() {
    super("authentication required");
    this.name = "AuthRequiredError";
  }
}

function authHeaders(): HeadersInit {
  const t = useAuthStore.getState().token;
  return t ? { Authorization: `Bearer ${t}` } : {};
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
      ...(init?.headers ?? {}),
    },
  });
  if (res.status === 401) {
    // Token is missing or invalid — kick the user out of the session.
    useAuthStore.getState().clear();
    throw new AuthRequiredError();
  }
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

// ---------- auth ----------

export type AuthResponse = {
  access_token: string;
  token_type: string;
  user: { id: string; email: string; created_at?: string };
};

export function authRegister(email: string, password: string) {
  return request<AuthResponse>("/auth/register", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export function authLogin(email: string, password: string) {
  return request<AuthResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export function authMe() {
  return request<{ id: string; email: string; created_at: string }>("/auth/me");
}

// ---------- research ----------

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

// ---------- documents ----------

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
    headers: authHeaders(),
    body: form,
  });
  if (res.status === 401) {
    useAuthStore.getState().clear();
    throw new AuthRequiredError();
  }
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

// ---------- stats ----------

export type DashboardStats = {
  totals: {
    total: number;
    completed: number;
    failed: number;
    running: number;
    completion_rate: number;
  };
  avg_duration_seconds: number;
  sessions_by_day: { date: string; count: number }[];
  agent_usage: { agent: string; count: number }[];
};

export function fetchStats() {
  return request<DashboardStats>("/stats");
}

// ---------- PDF download ----------
// Anchor tag with href= won't carry the Authorization header. So we fetch the
// PDF as a blob and trigger a download via createObjectURL.
export async function downloadReportPdf(sessionId: string, queryForFilename = "report"): Promise<void> {
  const res = await fetch(`${API_URL}/reports/${sessionId}/pdf`, {
    headers: authHeaders(),
  });
  if (res.status === 401) {
    useAuthStore.getState().clear();
    throw new AuthRequiredError();
  }
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(parseError(res.status, body));
  }
  const blob = await res.blob();
  const slug = queryForFilename
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `orchestrix-${slug || "report"}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
