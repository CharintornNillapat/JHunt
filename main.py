# main.py
"""
JHunt: Job Market Intelligence & Portfolio Ideation Platform (Thailand Tech Market).
Unified pipeline runner supporting CLI subcommands:
  - python main.py run --all (Full pipeline: Scrape -> Filter -> Store -> Extract -> Alert -> Analyze -> Export)
  - python main.py alert     (Fast path: Legacy scraping and Telegram alert dispatching only)
  - python main.py analyze   (Offline path: Clustering & project spec generation from existing DB)
"""
from __future__ import annotations

import argparse
import logging
import os
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv

# Safe UTF-8 output on Windows consoles
if sys.platform == "win32" and hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass

load_dotenv()

from gemini_filter import filter_semantically
from scrapers.jobsdb_api import JobsDBAPIScraper
from src.models import RawJob
from src.scrapers import get_active_scrapers, parse_sources
from src.analyzer.cluster_analyzer import ClusterAnalyzer
from src.analyzer.role_classifier import StandardRole
from src.extractor.anthropic_client import get_anthropic_model, get_llm_provider
from src.extractor.llm_extractor import GeminiExtractor, process_unprocessed_jobs
from src.generator.ideation_engine import IdeationEngine
from src.generator.markdown_exporter import MarkdownExporter
from src.notifier.telegram_notifier import TelegramNotifier
from src.storage import DatabaseManager, TursoClient, get_storage
from state_manager import StateManager

logger = logging.getLogger("JHunt")
logging.basicConfig(level=logging.INFO, format="[%(asctime)s] [%(levelname)s] %(message)s")

DEFAULT_KEYWORDS = (
    "software engineer,backend developer,frontend developer,"
    "full stack developer,data engineer,ai engineer,devops engineer,qa automation"
)
DEFAULT_GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.8-flash")
DEFAULT_EXTRACTION_LIMIT = 10
DEFAULT_TITLE_FILTER = (
    "python,django,fastapi,data,software,backend,frontend,front end,programmer,developer,"
    "engineer,analyst,devops,cloud,fullstack,full stack,qa,quality assurance,test automation,"
    "sdet,ai,ml,machine learning,react,node,golang,mobile,flutter,นักพัฒนา,"
    "โปรแกรมเมอร์,วิศวกร,นักวิเคราะห์"
)
ROTATION_ROLES = (
    StandardRole.BACKEND.value,
    StandardRole.FRONTEND.value,
    StandardRole.FULLSTACK.value,
    StandardRole.DATA_ENGINEER.value,
    StandardRole.AI_ML.value,
    StandardRole.DEVOPS_CLOUD.value,
)


def _csv_env(name: str, default: str) -> list[str]:
    """Reads a comma-separated env var into a list of non-empty terms."""
    raw = os.getenv(name) or default
    terms = [term.strip() for term in raw.split(",")]
    return [term for term in terms if term] or [t.strip() for t in default.split(",")]


def _bool_env(name: str, default: bool = False) -> bool:
    """Reads a boolean env var. Unset or empty falls back to default."""
    raw = (os.getenv(name) or "").strip().lower()
    if not raw:
        return default
    return raw in ("1", "true", "yes", "on")


def get_config() -> dict:
    gemini_model = (os.getenv("GEMINI_MODEL") or "").strip() or DEFAULT_GEMINI_MODEL

    return {
        "keywords": _csv_env("SEARCH_KEYWORDS", DEFAULT_KEYWORDS),
        "title_filter": _csv_env("TITLE_FILTER", DEFAULT_TITLE_FILTER),
        "gemini_enabled": _bool_env("GEMINI_ENABLED", False),
        "gemini_api_key": (os.getenv("GEMINI_API_KEY") or "").strip(),
        "gemini_model": gemini_model,
        "llm_provider": get_llm_provider(),
        "anthropic_api_key": (os.getenv("ANTHROPIC_API_KEY") or "").strip(),
        "anthropic_model": get_anthropic_model(),
        "anthropic_ideation_model": get_anthropic_model(task="ideation"),
        "export_dir": os.getenv("EXPORT_DIR"),
        "sources": parse_sources(os.getenv("SCRAPER_SOURCES")),
    }


DEFAULT_SCRAPER_LIMITS = {
    "JobsDBScraper": 150,
    "BlognoneScraper": 30,
    "JobThaiScraper": 30,
}


def run_scrapers(
    config: dict,
    limit: Optional[int] = None,
    state: Optional[StateManager] = None,
    storage: Optional[Any] = None,
    sources: Optional[List[str]] = None,
) -> list[RawJob]:
    """
    Instantiates and executes all active scrapers via the adapter interface.
    Aggregates jobs from selected scrapers using per-adapter limits
    and passes known_ids to optimize detail fetching.
    """
    all_jobs: list[RawJob] = []
    effective_sources = sources if sources is not None else config.get("sources")
    scrapers = (
        get_active_scrapers(sources=effective_sources)
        if effective_sources is not None
        else get_active_scrapers()
    )
    keywords = config.get("keywords") or _csv_env("SEARCH_KEYWORDS", DEFAULT_KEYWORDS)

    known_ids: set[str] = set()
    if state is not None and hasattr(state, "_seen"):
        known_ids.update(state._seen.keys())

    for scraper in scrapers:
        name = scraper.__class__.__name__
        adapter_limit = limit if limit is not None else DEFAULT_SCRAPER_LIMITS.get(name, 50)
        print(f"[Main] Running {name} (limit={adapter_limit})...")
        try:
            scraped = scraper.scrape(keywords=keywords, limit=adapter_limit, known_ids=known_ids)
            print(f"[Main] {name} yielded {len(scraped)} job(s).")
            all_jobs.extend(scraped)
        except Exception as e:
            logger.warning(f"[Main] {name} encountered error: {e}")

    return all_jobs


def notify_jobs(jobs: list[dict], notifier: TelegramNotifier, state: StateManager) -> int:
    """
    Sends Telegram alerts for each job.
    Returns count of successfully sent alerts.
    """
    sent = 0
    for job in jobs:
        success = notifier.send_job_alert(
            title=job["title"],
            company=job["company"],
            url=job["url"],
            location=job.get("location", ""),
            salary=job.get("salary", ""),
            work_type=job.get("work_type", ""),
        )
        if success:
            sent += 1
        else:
            print(f"[Main] Failed to send alert for job ID: {job['id']}: will retry next run")
            state.unmark(job["id"])
    return sent


# ── Subcommand Implementations ────────────────────────────────────────────────


def select_next_role(storage: Any, explicit_role: Optional[str] = None) -> str:
    """Returns explicit_role when set, else rotates across ROTATION_ROLES by lowest saved count."""
    if explicit_role and explicit_role.strip():
        return explicit_role.strip()

    counts = {role: 0 for role in ROTATION_ROLES}
    role_lookup = {role.lower(): role for role in ROTATION_ROLES}
    if storage is not None and hasattr(storage, "get_generated_projects"):
        try:
            projects = storage.get_generated_projects(limit=200)
        except Exception:
            projects = []
        if isinstance(projects, (list, tuple)):
            for proj in projects:
                if isinstance(proj, dict):
                    raw_role = str(proj.get("role") or "").strip().lower()
                    canonical = role_lookup.get(raw_role)
                    if canonical:
                        counts[canonical] += 1

    return min(ROTATION_ROLES, key=lambda r: counts[r])


def _existing_blueprint_context(storage: Any) -> tuple[List[str], List[str]]:
    """Collects recent blueprint titles and domains from storage for prompt diversity."""
    titles: List[str] = []
    domains: List[str] = []
    if storage is not None and hasattr(storage, "get_generated_projects"):
        try:
            projects = storage.get_generated_projects(limit=200)
        except Exception:
            projects = []
        if isinstance(projects, (list, tuple)):
            for proj in projects:
                if isinstance(proj, dict):
                    title = str(proj.get("title") or "").strip()
                    domain = str(proj.get("domain") or "").strip()
                    if title:
                        titles.append(title)
                    if domain:
                        domains.append(domain)
    return titles, domains


def run_alert_pipeline(
    config: dict,
    state: Optional[StateManager] = None,
    notifier: Optional[TelegramNotifier] = None,
    sources: Optional[List[str]] = None,
) -> int:
    """
    Fast path: Scrapes jobs, filters them, and sends Telegram alerts.
    Does not run LLM extraction or blueprint generation.
    """
    if state is None:
        state = StateManager()

    if notifier is None:
        try:
            notifier = TelegramNotifier()
        except ValueError as e:
            print(f"[Main] Telegram alert skipped: {e}")
            notifier = None

    try:
        raw_jobs = run_scrapers(config, state=state, sources=sources)
        print(f"[Main] Total raw jobs scraped: {len(raw_jobs)}")

        new_jobs = state.filter_new_jobs(raw_jobs)
        print(f"[Main] New jobs (unseen): {len(new_jobs)}")

        relevant_jobs = state.filter_relevant_jobs(new_jobs, config["title_filter"])
        junior_jobs = state.filter_by_seniority(relevant_jobs)
        local_jobs = state.filter_by_location(junior_jobs)

        if not local_jobs:
            print("[Main] No matching jobs found after keyword filters.")
            return 0

        final_jobs = filter_semantically(local_jobs, config)
        print(f"[Main] After semantic filter: {len(final_jobs)}")

        if not final_jobs:
            print("[Main] No matching jobs after semantic filter.")
            return 0

        if notifier is not None:
            sent = notify_jobs(final_jobs, notifier, state)
            print(f"[Main] Run complete. Sent {sent}/{len(final_jobs)} alerts.")
            return sent
        else:
            print(f"[Main] Dry-run: {len(final_jobs)} jobs matched filters (no notifier configured).")
            return len(final_jobs)
    finally:
        state.save()


def run_analyze_pipeline(
    config: dict,
    db: Optional[DatabaseManager] = None,
    target_role: Optional[str] = None,
    limit: Optional[int] = None,
    turso: Optional[TursoClient] = None,
    storage: Optional[Any] = None,
) -> Optional[Path]:
    """
    Offline path: Analyzes stored market data in active storage (Turso cloud or local SQLite)
    and exports a portfolio blueprint for the specified or dominant role.
    """
    active_storage = storage or db or turso
    if active_storage is None:
        active_storage = get_storage()

    try:
        analyzer = ClusterAnalyzer(storage=active_storage)
        report = analyzer.generate_market_report()

        if hasattr(active_storage, "refresh_skill_stats"):
            try:
                stats_count = active_storage.refresh_skill_stats()
                print(f"[Main] Pre-aggregated skill_stats rollup updated with {stats_count} skills.")
            except Exception as e:
                print(f"[Main] Warning: Failed to refresh skill_stats rollup: {e}")

        print(f"\n================ MARKET INTELLIGENCE REPORT ================")
        print(f"Total Postings Analyzed: {report.total_jobs_analyzed}")
        if report.top_must_have_skills:
            print("\nTop Must-Have Skills:")
            for s in report.top_must_have_skills[:8]:
                print(f"  • {s.name:<18} : {s.count:>3} jobs ({s.percentage}%)")

        if report.top_databases:
            print("\nTop Databases:")
            for d in report.top_databases[:5]:
                print(f"  • {d.name:<18} : {d.count:>3} jobs ({d.percentage}%)")

        if report.top_cooccurrences:
            print("\nTop Tech Co-occurrences:")
            for c in report.top_cooccurrences[:5]:
                print(f"  • {c.tech_a} + {c.tech_b:<15} ({c.count} pairs)")

        # Select role for portfolio ideation
        role = select_next_role(active_storage, explicit_role=target_role)
        dominant_stack = analyzer.get_dominant_stack_for_role(role)
        print(f"\nGenerating Blueprint for Role: '{role}'")
        print(f"Dominant Stack: {', '.join(dominant_stack)}")

        engine = IdeationEngine(
            api_key=config.get("gemini_api_key"),
            model=config.get("gemini_model"),
            provider=config.get("llm_provider"),
            anthropic_api_key=config.get("anthropic_api_key"),
            anthropic_model=config.get("anthropic_ideation_model"),
        )
        exporter = MarkdownExporter(export_dir=config.get("export_dir"), storage=active_storage)
        existing_titles, existing_domains = _existing_blueprint_context(active_storage)

        spec = engine.generate_project_spec(
            target_role=role,
            tech_stack=dominant_stack,
            existing_titles=existing_titles,
            existing_domains=existing_domains,
        )
        exported_path = exporter.export(
            spec=spec, target_role=role, skip_if_saved=True
        )
        if exported_path is None:
            print(f"\n[Main] Gemini unavailable and curated blueprint '{spec.title}' is already saved; nothing new to export.")
            return None
        print(f"\n[Main] Successfully exported portfolio blueprint:\n-> {exported_path}")
        return exported_path
    finally:
        active_storage.close()


def run_full_pipeline(
    config: dict,
    db: Optional[DatabaseManager] = None,
    state: Optional[StateManager] = None,
    notifier: Optional[TelegramNotifier] = None,
    limit: Optional[int] = DEFAULT_EXTRACTION_LIMIT,
    target_role: Optional[str] = None,
    turso: Optional[TursoClient] = None,
    storage: Optional[Any] = None,
    sources: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """
    Full end-to-end pipeline:
    1. Scrape jobs.
    2. Store all scraped jobs directly into active storage provider (Turso cloud or local SQLite).
    3. Filter and alert via Telegram.
    4. Extract structured skills via Gemini directly into active storage provider.
    5. Aggregate tech clusters.
    6. Generate and export portfolio project blueprints directly into active storage provider.
    7. Send Market Intelligence Brief via Telegram.
    """
    active_storage = storage or db or turso
    if active_storage is None:
        active_storage = get_storage()

    if state is None:
        state = StateManager()

    if notifier is None:
        try:
            notifier = TelegramNotifier()
        except ValueError as e:
            print(f"[Main] Telegram notifier inactive: {e}")
            notifier = None

    results: Dict[str, Any] = {
        "scraped": 0,
        "new_stored": 0,
        "alerted": 0,
        "extracted": 0,
        "exported_spec": None,
    }

    try:
        # Step 1: Scrape
        raw_jobs = run_scrapers(config, state=state, storage=active_storage, sources=sources)
        results["scraped"] = len(raw_jobs)
        print(f"[Main] Total raw jobs scraped: {len(raw_jobs)}")

        # Step 2: Filter before storage (filter_new_jobs marks seen first)
        new_jobs = state.filter_new_jobs(raw_jobs)
        relevant_jobs = state.filter_relevant_jobs(new_jobs, config["title_filter"])
        junior_jobs = state.filter_by_seniority(relevant_jobs)
        local_jobs = state.filter_by_location(junior_jobs)
        final_jobs = filter_semantically(local_jobs, config)

        # Step 2.5: Salary Intelligence & Compensation Parser on filtered jobs
        from src.extractor.salary_parser import parse_salary
        for job in final_jobs:
            if job.get("min_salary") is None and job.get("max_salary") is None:
                min_s, max_s, curr = parse_salary(
                    raw_salary_text=job.get("salary"),
                    description=job.get("description") or job.get("teaser"),
                )
                job["min_salary"] = min_s
                job["max_salary"] = max_s
                job["currency"] = curr

        # Step 3: Notify via Telegram and persist seen state
        if final_jobs and notifier:
            results["alerted"] = notify_jobs(final_jobs, notifier, state)
        state.save()  # alerts are out; don't make dedupe depend on the slow Gemini stages

        # Step 4: Store only Entry-level / Junior filtered jobs in active storage
        stored_count = active_storage.save_jobs(final_jobs)
        results["new_stored"] = stored_count
        storage_type = "Turso cloud" if getattr(active_storage, "is_available", False) else "local SQLite"
        print(f"[Main] Newly stored in database ({storage_type}): {stored_count} jobs.")

        # Step 5: Structured LLM Extraction on unprocessed jobs (enforce default cap)
        extraction_limit = limit if limit is not None else DEFAULT_EXTRACTION_LIMIT
        extractor = GeminiExtractor(
            api_key=config.get("gemini_api_key"),
            model=config.get("gemini_model"),
            provider=config.get("llm_provider"),
            anthropic_api_key=config.get("anthropic_api_key"),
            anthropic_model=config.get("anthropic_model"),
        )
        extracted_count = process_unprocessed_jobs(
            storage=active_storage,
            extractor=extractor,
            limit=extraction_limit,
        )
        results["extracted"] = extracted_count

        if hasattr(active_storage, "refresh_skill_stats"):
            try:
                stats_count = active_storage.refresh_skill_stats()
                print(f"[Main] Pre-aggregated skill_stats rollup updated with {stats_count} skills.")
            except Exception as e:
                print(f"[Main] Warning: Failed to refresh skill_stats rollup: {e}")

        # Step 6: Market Intelligence & Ideation
        analyzer = ClusterAnalyzer(storage=active_storage)
        report = analyzer.generate_market_report()

        role = select_next_role(active_storage, explicit_role=target_role)
        dominant_stack = analyzer.get_dominant_stack_for_role(role)

        engine = IdeationEngine(
            api_key=config.get("gemini_api_key"),
            model=config.get("gemini_model"),
            provider=config.get("llm_provider"),
            anthropic_api_key=config.get("anthropic_api_key"),
            anthropic_model=config.get("anthropic_ideation_model"),
        )
        exporter = MarkdownExporter(export_dir=config.get("export_dir"), storage=active_storage)
        existing_titles, existing_domains = _existing_blueprint_context(active_storage)

        spec = engine.generate_project_spec(
            target_role=role,
            tech_stack=dominant_stack,
            existing_titles=existing_titles,
            existing_domains=existing_domains,
        )
        exported_path = exporter.export(
            spec=spec, target_role=role, skip_if_saved=True
        )
        if exported_path is None:
            print(f"[Main] Gemini unavailable and curated blueprint '{spec.title}' is already saved; skipping export.")
        else:
            results["exported_spec"] = str(exported_path)
            print(f"[Main] Portfolio Blueprint exported: {exported_path}")

            # Step 6: Dispatch Market Intelligence Brief via Telegram
            if notifier is not None:
                top_pairs = [(c.tech_a, c.tech_b) for c in report.top_cooccurrences[:4]]
                notifier.send_market_brief(
                    top_pairs=top_pairs,
                    generated_title=spec.title,
                    role=role,
                    total_analyzed=report.total_jobs_analyzed,
                )

    finally:
        state.save()
        active_storage.close()

    return results


def run_backfill_pipeline(limit: Optional[int] = None, dry_run: bool = True) -> Dict[str, Any]:
    """Runs deterministic salary backfill pipeline across existing job postings."""
    from src.extractor.salary_backfill import backfill_salaries

    storage = get_storage()
    try:
        results = backfill_salaries(storage=storage, limit=limit, dry_run=dry_run)
        storage_type = type(storage).__name__

        print("\n" + "=" * 50)
        print("SALARY BACKFILL REPORT")
        print("=" * 50)
        print(f"Mode:              {'DRY RUN (preview only)' if dry_run else 'APPLIED TO DATABASE'}")
        print(f"Storage Engine:    {storage_type}")
        print(f"Candidates Found:  {results['total_candidates']}")
        print(f"Newly Parsed:      {results['parsed_count']}")
        print(f"Rows Updated:      {results['applied_count']}")
        print(f"Currencies:        {results['currencies']}")
        print("=" * 50 + "\n")

        return results
    finally:
        if hasattr(storage, "close"):
            storage.close()


# ── CLI Interface ─────────────────────────────────────────────────────────────


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="jhunt",
        description="JHunt: Thailand Job Market Intelligence & Portfolio Ideation Platform",
    )
    subparsers = parser.add_subparsers(dest="command", help="Subcommand to execute")

    # run subcommand (default)
    run_parser = subparsers.add_parser("run", help="Execute complete intelligence pipeline")
    run_parser.add_argument(
        "--all",
        action="store_true",
        default=True,
        help="Run all pipeline stages: scrape -> store -> extract -> alert -> analyze -> export",
    )
    run_parser.add_argument(
        "--limit",
        type=int,
        default=DEFAULT_EXTRACTION_LIMIT,
        help=f"Limit number of jobs for LLM extraction (default: {DEFAULT_EXTRACTION_LIMIT})",
    )
    run_parser.add_argument("--role", type=str, default=None, help="Target role for portfolio spec")
    run_parser.add_argument(
        "--sources",
        type=str,
        default=None,
        help="Comma-separated scraper sources to run (supported: jobthai, blognone, jobsdb; default: jobthai,blognone)",
    )

    # alert subcommand
    alert_parser = subparsers.add_parser("alert", help="Run fast scraper and Telegram alerts only")
    alert_parser.add_argument("--limit", type=int, default=None, help="Limit scraped jobs")
    alert_parser.add_argument(
        "--sources",
        type=str,
        default=None,
        help="Comma-separated scraper sources to run (supported: jobthai, blognone, jobsdb; default: jobthai,blognone)",
    )

    # analyze subcommand
    analyze_parser = subparsers.add_parser("analyze", help="Analyze market database and generate portfolio blueprint")
    analyze_parser.add_argument("--role", type=str, default=None, help="Role for project blueprint (auto-rotates when omitted)")
    analyze_parser.add_argument("--limit", type=int, default=None, help="Limit jobs for extraction queue")

    # backfill-salaries subcommand
    backfill_parser = subparsers.add_parser(
        "backfill-salaries",
        help="Backfill historical job posting salaries using deterministic parser",
    )
    backfill_group = backfill_parser.add_mutually_exclusive_group()
    backfill_group.add_argument(
        "--dry-run",
        action="store_true",
        dest="dry_run",
        default=True,
        help="Preview changes without modifying storage (default)",
    )
    backfill_group.add_argument(
        "--apply",
        action="store_false",
        dest="dry_run",
        help="Apply updates to database",
    )
    backfill_parser.add_argument(
        "--limit",
        type=int,
        default=None,
        help="Limit number of candidate jobs to process",
    )

    return parser


def main(argv: Optional[List[str]] = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    try:
        config = get_config()
        cli_sources = parse_sources(getattr(args, "sources", None))

        # Default with no arguments is "run --all" for backwards compatibility
        if args.command is None or args.command == "run":
            limit = getattr(args, "limit", DEFAULT_EXTRACTION_LIMIT)
            if limit is None:
                limit = DEFAULT_EXTRACTION_LIMIT
            role = getattr(args, "role", None)
            run_full_pipeline(config=config, limit=limit, target_role=role, sources=cli_sources)
            return 0

        elif args.command == "alert":
            run_alert_pipeline(config=config, sources=cli_sources)
            return 0

        elif args.command == "analyze":
            role = getattr(args, "role", None)
            limit = getattr(args, "limit", None)
            run_analyze_pipeline(config=config, target_role=role, limit=limit)
            return 0

        elif args.command == "backfill-salaries":
            limit = getattr(args, "limit", None)
            dry_run = getattr(args, "dry_run", True)
            run_backfill_pipeline(limit=limit, dry_run=dry_run)
            return 0

        else:
            parser.print_help()
            return 1

    except Exception as e:
        logger.error(f"[Main] Fatal pipeline execution error: {e}")
        return 1


def flush_and_exit(exit_code: int = 0) -> None:
    """Flushes standard output and error streams before logging shutdown and os._exit."""
    try:
        sys.stdout.flush()
        sys.stderr.flush()
    except Exception:
        pass
    logging.shutdown()
    # Force terminate process to prevent lingering async/aiohttp/libsql background connections from hanging CI
    os._exit(exit_code if isinstance(exit_code, int) else 0)


if __name__ == "__main__":
    exit_code = 1
    try:
        exit_code = main()
    except Exception as e:
        logger.error(f"[Main] Fatal unhandled error: {e}")
        exit_code = 1
    finally:
        flush_and_exit(exit_code)