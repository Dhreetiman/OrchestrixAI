from datetime import datetime
from html import escape

import markdown as md
from weasyprint import HTML

_CSS = """
@page {
  size: A4;
  margin: 22mm 18mm;
  @bottom-right {
    content: counter(page) " / " counter(pages);
    color: #6b7280;
    font-size: 9pt;
  }
}
html, body {
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI",
               Roboto, Helvetica, Arial, sans-serif;
  color: #0b1220;
  font-size: 11pt;
  line-height: 1.55;
}
.header {
  border-bottom: 1px solid #e5e7eb;
  padding-bottom: 10pt;
  margin-bottom: 18pt;
}
.header .label {
  text-transform: uppercase;
  letter-spacing: 0.12em;
  font-size: 8.5pt;
  color: #6b7280;
}
.header h1 {
  margin: 4pt 0 6pt;
  font-size: 18pt;
  letter-spacing: -0.01em;
}
.header .meta {
  color: #6b7280;
  font-size: 9pt;
}
article h1 { font-size: 16pt; margin-top: 14pt; }
article h2 { font-size: 13pt; margin-top: 12pt; }
article h3 { font-size: 11.5pt; margin-top: 10pt; }
article p { margin: 7pt 0; }
article ul, article ol { margin: 6pt 0 6pt 18pt; }
article code {
  background: #f3f4f6;
  padding: 1pt 4pt;
  border-radius: 3pt;
  font-size: 9.5pt;
}
article pre {
  background: #0f172a;
  color: #e2e8f0;
  padding: 9pt 11pt;
  border-radius: 6pt;
  font-size: 9pt;
  overflow: hidden;
  white-space: pre-wrap;
}
article pre code { background: transparent; color: inherit; padding: 0; }
article a { color: #2563eb; text-decoration: none; }
article blockquote {
  border-left: 3pt solid #2563eb;
  padding-left: 10pt;
  color: #475569;
  margin: 8pt 0;
}
.sources {
  margin-top: 22pt;
  padding-top: 12pt;
  border-top: 1px solid #e5e7eb;
}
.sources h2 {
  font-size: 12pt;
  letter-spacing: -0.005em;
  margin: 0 0 8pt;
}
.source {
  font-size: 9.5pt;
  margin: 4pt 0;
}
.source .idx {
  color: #6b7280;
  margin-right: 4pt;
}
.source .url {
  color: #6b7280;
  word-break: break-all;
}
"""


def _render_citations(citations: list[dict]) -> str:
    if not citations:
        return ""
    rows = []
    for i, c in enumerate(citations, start=1):
        title = escape(c.get("title") or "")
        url = escape(c.get("url") or "")
        rows.append(
            f'<div class="source"><span class="idx">[{i}]</span>'
            f'<strong>{title}</strong><br>'
            f'<span class="url">{url}</span></div>'
        )
    return f'<section class="sources"><h2>Sources</h2>{"".join(rows)}</section>'


def render_report_pdf(
    *,
    query: str,
    content_markdown: str,
    citations: list[dict],
    created_at: datetime,
) -> bytes:
    body_html = md.markdown(
        content_markdown or "",
        extensions=["fenced_code", "tables", "sane_lists"],
    )
    sources_html = _render_citations(citations or [])
    timestamp = created_at.strftime("%B %d, %Y · %H:%M UTC")
    page = f"""<!doctype html>
<html><head><meta charset="utf-8"><style>{_CSS}</style></head>
<body>
  <div class="header">
    <div class="label">OrchestrixAI Research Report</div>
    <h1>{escape(query)}</h1>
    <div class="meta">{timestamp}</div>
  </div>
  <article>{body_html}</article>
  {sources_html}
</body></html>"""
    return HTML(string=page).write_pdf()
