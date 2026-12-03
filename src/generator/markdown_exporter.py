# src/generator/markdown_exporter.py
"""
Markdown Exporter for Portfolio Project Blueprints.
Renders ProjectIdeaSpec models into Markdown with YAML Frontmatter via native formatting
and safely exports them to the target ideas repository directory.
"""
from __future__ import annotations

import json
import os
import re
from datetime import date
from difflib import SequenceMatcher
from pathlib import Path
from typing import Any, Iterable, List, Optional, Union

from src.extractor.schemas import ProjectIdeaSpec
from src.storage.db import DatabaseManager

# Default export path defined by project operational guardrails
DEFAULT_EXPORT_DIR = Path(
    r"C:\Users\MRmar\Desktop\Mid years projects\Ideas\Real-world-tech-industrial-insight-for-building-project"
)
POSIX_DEFAULT_EXPORT_DIR = Path("data/exported_blueprints")


def get_default_export_dir(os_name: Optional[str] = None) -> Path:
    """Returns the Windows vault path on Windows and a safe repo-local path on POSIX/CI."""
    effective_os = os_name if os_name is not None else os.name
    if effective_os == "nt":
        return DEFAULT_EXPORT_DIR
    return Path("data/exported_blueprints")


_FILLER_TITLE_WORDS = frozenset({
    "a", "an", "the", "for", "with", "in", "of", "and",
    "system", "service", "platform", "app", "application", "thailand",
})


def normalize_blueprint_title(title: str) -> str:
    """Normalizes blueprint title by stripping punctuation, filler words, and extra whitespace."""
    cleaned = re.sub(r"[^a-z0-9\s]", " ", (title or "").lower())
    tokens = [tok for tok in cleaned.split() if tok and tok not in _FILLER_TITLE_WORDS]
    return " ".join(tokens)


def is_duplicate_blueprint_title(
    candidate: str,
    existing_titles: Iterable[str],
    threshold: float = 0.82,
) -> bool:
    """Returns True if candidate matches or is fuzzy-similar to any existing title."""
    norm_cand = normalize_blueprint_title(candidate)
    if not norm_cand:
        return False
    cand_tokens = set(norm_cand.split())

    for existing in existing_titles:
        norm_exist = normalize_blueprint_title(str(existing))
        if not norm_exist:
            continue
        if norm_cand == norm_exist:
            return True
        if SequenceMatcher(None, norm_cand, norm_exist).ratio() >= threshold:
            return True
        exist_tokens = set(norm_exist.split())
        if len(cand_tokens) >= 2 and len(exist_tokens) >= 2:
            union = cand_tokens | exist_tokens
            if union and (len(cand_tokens & exist_tokens) / len(union)) >= 0.75:
                return True
    return False


def _slugify(text: str) -> str:
    """Creates a filesystem-safe lowercase slug from arbitrary text."""
    cleaned = re.sub(r'[\\/:*?"<>|]', "", text)
    slug = re.sub(r"[^\w\s-]", "", cleaned).strip().lower()
    slug = re.sub(r"[-\s]+", "-", slug)
    return slug or "untitled-project"


def _yaml_str(value: str) -> str:
    """A JSON string is a valid YAML double-quoted scalar, so quotes and colons in LLM output stay safe."""
    return json.dumps(value, ensure_ascii=False)


def _clean_step(step: str) -> str:
    """Strips duplicated leading step numbering like 'Step 1:', '1.', or '1. Step 1:'."""
    return re.sub(r"^(?:(?:step\s*\d+[:\.\s-]*)|(?:\d+[\.\)]\s*))+", "", step, flags=re.IGNORECASE).strip()


def render_spec_markdown(
    spec: ProjectIdeaSpec,
    target_role: str,
    generated_date: str,
    provenance: str = "llm",
) -> str:
    """Renders ProjectIdeaSpec into Markdown with YAML frontmatter. Every line comes from the spec."""
    stack_yaml = "\n".join(f"  - {_yaml_str(t)}" for t in spec.target_tech_stack)
    skeleton_md = "\n".join(f"{i}. {_clean_step(step)}" for i, step in enumerate(spec.walking_skeleton, 1))
    failures_md = "\n".join(f"- **{fm.failure.rstrip('.')}.** {fm.recovery}" for fm in spec.failure_modes)
    tests_list = spec.acceptance_tests or spec.verification or []
    acceptance_tests_md = "\n".join(f"- [ ] {check}" for check in tests_list)
    out_of_scope_md = "\n".join(f"- {item}" for item in spec.out_of_scope)
    prov_label = "Curated Archetype (Fallback)" if provenance == "fallback" else "Gemini 3.8 Flash (LLM)"

    return f"""---
title: {_yaml_str(spec.title)}
role: {_yaml_str(target_role)}
date: {_yaml_str(generated_date)}
difficulty: {_yaml_str(spec.difficulty)}
domain_industry: {_yaml_str(spec.domain_industry)}
tech_stack:
{stack_yaml}
provenance: {_yaml_str(provenance)}
tags:
  - portfolio-project
  - thailand-tech-market
  - {_slugify(target_role)}
---

# {spec.title}

> **Role:** {target_role}
> **Domain:** {spec.domain_industry}
> **Difficulty:** {spec.difficulty}
> **Stack:** {", ".join(spec.target_tech_stack)}
> **Provenance:** {prov_label}

## Core Problem

{spec.core_problem}

## System Boundary

{spec.system_boundary}

## Walking Skeleton

{skeleton_md}

## Contracts

{spec.contracts}

## Data Model

{spec.database_schema}

## Failure Modes & Recovery

{failures_md}

## Acceptance Tests

{acceptance_tests_md}

## Out of Scope

{out_of_scope_md}
"""


class MarkdownExporter:
    """
    Renders ProjectIdeaSpec instances into markdown using native formatting
    and writes them with safe Windows pathing to the destination directory.
    """

    def __init__(
        self,
        export_dir: Optional[Union[str, Path]] = None,
        db: Optional[DatabaseManager] = None,
        turso: Optional[Any] = None,
        storage: Optional[Any] = None,
    ):
        env_export_dir = (os.getenv("EXPORT_DIR") or "").strip()
        env_vault_path = (os.getenv("OBSIDIAN_VAULT_PATH") or "").strip()
        if export_dir is not None:
            self.export_dir = Path(export_dir)
        elif env_export_dir:
            self.export_dir = Path(env_export_dir)
        elif env_vault_path:
            self.export_dir = Path(env_vault_path)
        else:
            self.export_dir = get_default_export_dir()

        self.storage = storage or db or turso
        if self.storage is None:
            from src.storage import get_storage
            self.storage = get_storage()
        self.db = db or (self.storage if hasattr(self.storage, "_connection") else None)
        self.turso = turso or (self.storage if hasattr(self.storage, "sync_blueprint") else None)

    def render_spec(
        self,
        spec: ProjectIdeaSpec,
        target_role: str,
        generated_date: Optional[str] = None,
        provenance: Optional[str] = None,
    ) -> str:
        """Renders the ProjectIdeaSpec into a Markdown string with YAML frontmatter."""
        today_str = generated_date or date.today().isoformat()
        if provenance is None:
            from src.generator.ideation_engine import IdeationEngine
            provenance = "fallback" if IdeationEngine.is_fallback(spec) else "llm"
        return render_spec_markdown(
            spec=spec,
            target_role=target_role,
            generated_date=today_str,
            provenance=provenance,
        )

    def is_saved(self, title: str) -> bool:
        """True when an exact or fuzzy-duplicate blueprint title is already recorded."""
        if self.storage and hasattr(self.storage, "has_generated_project") and self.storage.has_generated_project(title):
            return True
        if self.db and hasattr(self.db, "has_generated_project") and self.db.has_generated_project(title):
            return True
        if self.turso and getattr(self.turso, "is_available", False) and hasattr(self.turso, "has_blueprint") and self.turso.has_blueprint(title):
            return True

        saved_titles: List[str] = []
        for provider in (self.storage, self.db, self.turso):
            if provider is None or not hasattr(provider, "get_generated_projects"):
                continue
            try:
                rows = provider.get_generated_projects(limit=200)
            except Exception:
                continue
            if isinstance(rows, (list, tuple)):
                for row in rows:
                    if isinstance(row, dict) and row.get("title"):
                        saved_titles.append(str(row["title"]))
        return bool(saved_titles and is_duplicate_blueprint_title(title, saved_titles))

    def export(
        self,
        spec: ProjectIdeaSpec,
        target_role: str,
        custom_date: Optional[str] = None,
        skip_if_saved: bool = False,
    ) -> Optional[Path]:
        """
        Renders, writes, and records the project blueprint.
        With skip_if_saved, a spec whose title is already recorded is not written
        again and None is returned (used for curated fallbacks on quota-exhausted days).
        """
        if skip_if_saved and self.is_saved(spec.title):
            return None

        self.export_dir.mkdir(parents=True, exist_ok=True)

        today_str = custom_date or date.today().isoformat()
        filename = f"{today_str}_{_slugify(target_role)}_{_slugify(spec.title)}.md"
        destination_path = self.export_dir / filename

        from src.generator.ideation_engine import IdeationEngine
        provenance = "fallback" if IdeationEngine.is_fallback(spec) else "llm"

        markdown_content = self.render_spec(
            spec=spec,
            target_role=target_role,
            generated_date=today_str,
            provenance=provenance,
        )
        destination_path.write_text(markdown_content, encoding="utf-8")

        record = {
            "title": spec.title,
            "role": target_role,
            "difficulty": spec.difficulty,
            "domain": spec.domain_industry,
            "tech_stack": spec.target_tech_stack,
            "spec_markdown": markdown_content,
            "provenance": provenance,
        }
        if self.storage and hasattr(self.storage, "record_generated_project"):
            self.storage.record_generated_project(**record)
        if self.turso and self.turso is not self.storage and hasattr(self.turso, "sync_blueprint"):
            self.turso.sync_blueprint(**record)
        if self.db and self.db is not self.storage and hasattr(self.db, "record_generated_project"):
            self.db.record_generated_project(**record)

        return destination_path
