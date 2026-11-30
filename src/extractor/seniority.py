"""
Shared seniority and experience-level filtering helpers for Entry-level / Junior roles.
"""
from __future__ import annotations

import re
from typing import Optional, Sequence

EXCLUDE_SENIORITY_EN: tuple[str, ...] = (
    "senior", "sr", "staff", "principal", "architect", "lead",
    "tech lead", "team lead", "manager", "project manager",
    "engineering manager", "director", "head of", "head",
    "chief", "cto", "cio", "vp", "avp", "svp", "supervisor",
    "expert", "mid-senior", "mid to senior",
)
EXCLUDE_SENIORITY_TH: tuple[str, ...] = (
    "ผู้จัดการ", "หัวหน้า", "อาวุโส", "ผู้อำนวยการ", "ผู้เชี่ยวชาญ",
)
EXCLUDE_SENIORITY: list[str] = list(EXCLUDE_SENIORITY_EN) + list(EXCLUDE_SENIORITY_TH)
EXCLUDED_EXPERIENCE_LEVELS: frozenset[str] = frozenset({"non-tech", "senior", "lead"})


def _compile_ascii_pattern(term: str) -> re.Pattern[str]:
    lowered = term.strip().lower()
    if lowered == "sr":
        return re.compile(r"(?i)(?<![a-z0-9])sr(?:\.|(?![a-z0-9]))")
    return re.compile(r"(?i)(?<![a-z0-9])" + re.escape(lowered) + r"(?![a-z0-9])")


_DEFAULT_RULES: list[tuple[str, Optional[re.Pattern[str]]]] = [
    (term.lower(), _compile_ascii_pattern(term) if term.isascii() else None)
    for term in EXCLUDE_SENIORITY
]


def is_senior_title(title: str, exclude: Optional[Sequence[str]] = None) -> Optional[str]:
    """
    Returns the first matched seniority exclusion term (lowercased) if title indicates
    a senior/leadership role, or None if suitable for Entry-level / Junior roles.
    """
    if not title or not title.strip():
        return None

    title_lower = title.lower()
    if exclude is None:
        rules = _DEFAULT_RULES
    else:
        rules = [
            (str(t).strip().lower(), _compile_ascii_pattern(str(t)) if str(t).isascii() else None)
            for t in exclude
            if str(t).strip()
        ]

    for term_lower, pattern in rules:
        if pattern is None:
            if term_lower in title_lower:
                return term_lower
        elif pattern.search(title):
            return term_lower
    return None


def is_excluded_experience_level(level: Optional[str]) -> bool:
    """Returns True if an extracted experience level is excluded from Entry-level/Junior stats."""
    return (level or "").strip().lower() in EXCLUDED_EXPERIENCE_LEVELS
