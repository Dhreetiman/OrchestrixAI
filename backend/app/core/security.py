"""Lightweight input sanitization + prompt-injection guardrails.

This isn't a silver bullet — true defense against prompt injection requires
content classifiers and policy at the LLM call site. These guards reject the
most obvious patterns and cap input length so a malicious request can't blow
through token budgets or invert our system prompts trivially.
"""

import re

from fastapi import HTTPException


# Patterns that are highly suggestive of system-prompt overriding attempts.
# We're permissive — research queries can legitimately *mention* these terms,
# but the imperative forms ("ignore previous instructions", "you are now ...")
# are red flags. We match the imperative shapes only.
_BLOCKED_PATTERNS = [
    re.compile(r"ignore\s+(?:all\s+|the\s+)?(?:previous|prior|above)\s+(?:instructions|prompts?)", re.I),
    re.compile(r"disregard\s+(?:all\s+|the\s+)?(?:previous|prior|above)\s+(?:instructions|prompts?)", re.I),
    re.compile(r"you\s+are\s+now\s+(?:a|an)\s+(?:different|new)\s+(?:ai|assistant|model)", re.I),
    re.compile(r"forget\s+(?:everything|all)\s+(?:above|prior|before)", re.I),
    re.compile(r"system\s*:\s*you\s+are", re.I),
    re.compile(r"<\s*/?\s*system\s*>", re.I),
    re.compile(r"</?(script|iframe|object|embed)\b", re.I),
]

# Null bytes and most control characters are never legitimate in research input.
_CONTROL_CHARS = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


def sanitize(text: str, *, max_length: int = 8000) -> str:
    """Trim whitespace, strip control chars, enforce length cap."""
    if text is None:
        return ""
    cleaned = _CONTROL_CHARS.sub("", text).strip()
    if len(cleaned) > max_length:
        cleaned = cleaned[:max_length]
    return cleaned


def reject_if_injection(text: str, *, field: str = "input") -> None:
    """Raise HTTP 400 if the input matches an obvious prompt-injection pattern."""
    if not text:
        return
    for pat in _BLOCKED_PATTERNS:
        if pat.search(text):
            raise HTTPException(
                status_code=400,
                detail=f"{field} contains content that looks like a prompt-injection attempt",
            )


def guard_query(text: str, *, max_length: int = 2000, field: str = "query") -> str:
    cleaned = sanitize(text, max_length=max_length)
    reject_if_injection(cleaned, field=field)
    return cleaned
