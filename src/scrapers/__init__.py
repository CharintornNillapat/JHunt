# src/scrapers/__init__.py
"""
Scraper adapters package for JHunt.
Exposes uniform BaseScraper interface and factory function for active scrapers.
"""
from typing import Dict, List, Optional, Sequence, Type

from src.scrapers.base import BaseScraper
from src.scrapers.blognone import BlognoneScraper
from src.scrapers.jobsdb import JobsDBScraper
from src.scrapers.jobthai import JobThaiScraper

SCRAPER_REGISTRY: Dict[str, Type[BaseScraper]] = {
    "jobthai": JobThaiScraper,
    "blognone": BlognoneScraper,
    "jobsdb": JobsDBScraper,
}

# JobsDB returns HTTP 403 Cloudflare WAF on both CI and residential IPs; keep opt-in via --sources jobsdb.
DEFAULT_SOURCES: tuple[str, ...] = ("jobthai", "blognone")


def parse_sources(raw: Optional[str | Sequence[str]]) -> Optional[List[str]]:
    """
    Validates and normalizes a comma-separated string or sequence of scraper source names.
    Returns None when unset or blank, deduplicating while preserving order.
    Raises ValueError on any unsupported source name.
    """
    if raw is None:
        return None

    if isinstance(raw, str):
        tokens = [part.strip().lower() for part in raw.split(",")]
    else:
        tokens = [str(part).strip().lower() for part in raw]

    normalized = [tok for tok in tokens if tok]
    if not normalized:
        return None

    deduped: List[str] = []
    unknown: List[str] = []
    for name in normalized:
        if name not in SCRAPER_REGISTRY:
            if name not in unknown:
                unknown.append(name)
        elif name not in deduped:
            deduped.append(name)

    if unknown:
        raise ValueError(
            f"Unknown scraper source(s): {', '.join(unknown)}. "
            f"Supported sources: {', '.join(SCRAPER_REGISTRY.keys())}"
        )

    return deduped


def get_active_scrapers(
    sources: Optional[Sequence[str] | str] = None,
) -> List[BaseScraper]:
    """
    Factory function returning instances of active scraper adapters.
    Defaults to DEFAULT_SOURCES (JobThai, Blognone); JobsDB is opt-in via --sources jobsdb.
    """
    selected = parse_sources(sources)
    names = selected if selected is not None else list(DEFAULT_SOURCES)
    return [SCRAPER_REGISTRY[name]() for name in names]


__all__ = [
    "BaseScraper",
    "JobsDBScraper",
    "BlognoneScraper",
    "JobThaiScraper",
    "SCRAPER_REGISTRY",
    "DEFAULT_SOURCES",
    "parse_sources",
    "get_active_scrapers",
]
