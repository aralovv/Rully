# RULLY 2.0 — Safe Legacy Code Elimination & Repository Cleanup Audit

**Audit Date:** 2026-11-29  
**Platform Version:** RULLY 2.0 (Commit: `e807d33`)  
**Auditor:** Principal Software Engineer & Antigravity Agent  
**Scope:** Entire Repository (Frontend, Backend, Database, Infrastructure, Tests, Assets)  
**Status:** PHASE 1–4 COMPLETE (READ-ONLY AUDIT & VERIFICATION) — AWAITING EXPLICIT USER APPROVAL

---

## 1. Executive Summary & Audit Overview

A complete forensic audit of the RULLY 2.0 codebase was conducted in accordance with the **Absolute Rules** to identify all legacy components, obsolete scripts, redundant deliverables, dead code, and historical technical debt without touching or breaking any active production functionality.

### Key Audit Findings:
1. **Active Core Integrity:** All modern RULLY 2.0 components (5-tab navigation, Focus Mode test player, 67 biletlar, 30 mavzular, 5–100 questions constructor, Shpargalka full page, 10 amaliyot driving modules, YIM penalty calculator, AI Ustoz streaming, Humo 1–3s automated matching, Telegram Stars, MTProto 24/7 worker, 14-subsystem admin panel, and Turso cloud database) are **100% active, clean, and zero-defect**.
2. **Prior Purges Verified:** The legacy 4C Avtodrom 2D/3D simulator, `cobalt_wheel.webp`, checklist, scenarios, and 6-tab bottom navigation were already purged in previous phases and are verified by test assertions.
3. **Legacy Clusters Identified for Safe Elimination:**
   - **24 obsolete Python files in `src/`** (~108 KB): Early one-off web crawlers, reverse-engineering scratch scripts (`inspect_*.py`, `test_*.py`), raw extractors (`src/extractors/`), and obsolete monolithic unifier/verification engines that have been fully superseded by `src/sync/` and `src/db/`.
   - **1 legacy raw source dump in `data/sources/`** (1.2 MB): `propdd_data.js`, a raw JS bundle dump from the initial crawl, not used by any active system.
   - **1 empty legacy directory in `static/`**: `static/img/` (empty folder left over from the `cobalt_wheel.webp` purge).
   - **35 untracked scratch/debug scripts in `scripts/`**: One-off operational utilities from earlier migrations already excluded by `.gitignore`.
4. **Critical Safety Finding (Rule 3 Contract Dependency):**
   - 7 files in the repository root (`questions.csv`, `questions.json`, `questions.xlsx`, `source_registry.json`, `duplicate_report.csv`, `source_coverage_report.csv`, `verification_report.csv` — totaling **17.5 MB**) are duplicate export deliverables. However, **`tests/test_master_database.py::test_exports_row_count_and_content_consistency` explicitly asserts their existence and exact row counts in root**!
   - Deleting these files without safely migrating the test assertions to check `data/exports/` and `data/reports/` would immediately break `test_master_database.py`. They are classified as **`SHARED_DEPENDENCY / CONTRACT_FIXTURE`** and must NOT be removed without a synchronized test update.
5. **Test Baseline:** The complete test suite contains **28 test files and 222 tests**. Every single test passes (`222 passed, 0 failed in 56s`).

---

## 2. Legacy Classification Taxonomy

Every audited component across the codebase has been classified according to the following strict criteria:

| Status | Definition | Recommended Action |
| :--- | :--- | :--- |
| **`ACTIVE`** | In active production use by Mini App, Bot, Admin, or Background Workers | **RETAIN** (Do not touch) |
| **`LEGACY_UNUSED`** | From early v1 versions, completely uncalled and unimported | **SAFE REMOVAL** (Approved batch) |
| **`DUPLICATE`** | Exact replica or supersession of an existing modern module | **CONSOLIDATE / REMOVE** |
| **`DEAD_CODE`** | Standalone script or function with zero inbound references | **SAFE REMOVAL** (Approved batch) |
| **`OBSOLETE`** | Architecture superseded by Phase 2/3/4 modern modules | **SAFE REMOVAL** (Approved batch) |
| **`SHARED_DEPENDENCY`** | Required by tests, build pipeline, or runtime contracts | **RETAIN** (Preserve contract) |
| **`NEEDS_VERIFICATION`** | Inconclusive utility requiring user direction | **HOLD** (Awaiting decision) |

---

## 3. Detailed Component Inventory & Forensic Analysis

### 3.1. Legacy Python Files in `src/` (Ready for Elimination)

The following 24 files in `src/` were created during early Phase 1 prototype acquisition, competitor reverse-engineering, and initial schema bootstrapping. They have **zero imports**, **zero runtime callers**, and **zero references in tests, configs, or CI**:

| # | File Path | Size | What It Did | Why It Is Obsolete in RULLY 2.0 | Status |
| :---: | :--- | :---: | :--- | :--- | :--- |
| 1 | `src/acquire_all.py` | 9.3 KB | Early multithreaded YesPrava/ProPDD scraper | Fully superseded by `src/sync/service.py` and modular adapters | **`LEGACY_UNUSED`** |
| 2 | `src/audit_sources.py` | 3.1 KB | Early CLI network ping for YesPrava & ProPDD | Superseded by `QuestionSyncService.get_all_source_statuses()` | **`LEGACY_UNUSED`** |
| 3 | `src/cache_propdd.py` | 880 B | One-off raw downloader for ProPDD HTML | Dead scratch script | **`DEAD_CODE`** |
| 4 | `src/compare_sources.py` | 733 B | One-off text comparison between two websites | Dead scratch script | **`DEAD_CODE`** |
| 5 | `src/database.py` | 5.8 KB | Initial toy SQLite schema pointing to `data/` | Superseded by `database_migrations.py` & `db_adapter.py` | **`OBSOLETE`** |
| 6 | `src/deduplication_engine.py` | 9.9 KB | Monolithic raw question deduplication script | Superseded by `src/sync/incremental_unifier.py` & staging | **`OBSOLETE`** |
| 7 | `src/deep_inspect.py` | 3.4 KB | One-off inspection of 15 candidate questions | Dead scratch script | **`DEAD_CODE`** |
| 8 | `src/exporter.py` | 8.3 KB | Old export script copying files to root | Superseded by `src/db/catalog_bundle.py` & `export_canonical.py` | **`OBSOLETE`** |
| 9 | `src/extractors/propdd_extractor.py` | 4.4 KB | Old ProPDD HTML scraper class | Superseded by `src/sync/adapters/propdd_adapter.py` | **`OBSOLETE`** |
| 10 | `src/extractors/yesprava_extractor.py` | 4.5 KB | Old YesPrava JSON scraper class | Superseded by `src/sync/adapters/yesprava_adapter.py` | **`OBSOLETE`** |
| 11 | `src/fix_category.py` | 323 B | 10-line one-off script fixing a category ID typo | Dead scratch script | **`DEAD_CODE`** |
| 12 | `src/inspect_avtotestpdd.py` | 509 B | 12-line scrape test on avtotestpdd.uz | Dead scratch script | **`DEAD_CODE`** |
| 13 | `src/inspect_js_bundles.py` | 2.2 KB | One-off JS bundle regex parser | Dead scratch script | **`DEAD_CODE`** |
| 14 | `src/inspect_osonprava.py` | 1.6 KB | One-off scrape test on osonprava.uz | Dead scratch script | **`DEAD_CODE`** |
| 15 | `src/inspect_other_sites.py` | 1.5 KB | One-off network test on external sites | Dead scratch script | **`DEAD_CODE`** |
| 16 | `src/inspect_propdd_data.py` | 942 B | One-off dump check on propdd_data.js | Dead scratch script | **`DEAD_CODE`** |
| 17 | `src/inspect_yhq_biletlar.py` | 1.0 KB | One-off scrape test on yhq.uz | Dead scratch script | **`DEAD_CODE`** |
| 18 | `src/inspect_yhq_page.py` | 1.8 KB | One-off parser for yhq articles | Dead scratch script | **`DEAD_CODE`** |
| 19 | `src/migrate_miniapp_tables.py` | 1.4 KB | Standalone migration script for bookmarks | Fully integrated into `database_migrations.py` (M-003) | **`DUPLICATE`** |
| 20 | `src/run_phase1_prototype.py` | 4.9 KB | Prototype script demonstrating tickets 1 & 2 | Dead demo script | **`DEAD_CODE`** |
| 21 | `src/test_restricted_sources.py` | 1.2 KB | One-off network test for rate limits | Dead scratch script | **`DEAD_CODE`** |
| 22 | `src/test_yesprava_api.py` | 1.5 KB | One-off test for YesPrava ticket endpoint | Dead scratch script | **`DEAD_CODE`** |
| 23 | `src/unification_engine.py` | 27.2 KB | Monolithic 800-line initial data unifier | Superseded by modern incremental `src/sync/` pipeline | **`OBSOLETE`** |
| 24 | `src/verification_engine.py` | 19.0 KB | Monolithic early legal matching script | Superseded by `src/db/provenance_classifier.py` & `vmq172_law.py` | **`OBSOLETE`** |

---

### 3.2. Legacy Static Assets & Data Dumps

| Item | Location | Size | Status | Notes |
| :--- | :--- | :---: | :--- | :--- |
| `data/sources/propdd_data.js` | `data/sources/` | 1.22 MB | **`LEGACY_UNUSED`** | Raw JS dump of ProPDD questions from early scraping. Canonical questions live in SQLite. |
| `static/img/` | `static/img/` | 0 B | **`OBSOLETE`** | Empty directory left over from the `cobalt_wheel.webp` purge. Not tracked by Git. |

---

### 3.3. Root Export Deliverables vs Test Contract Fixtures (CRITICAL AUDIT)

In the repository root directory, there are 7 large data and report files:

| Root File | Size | Equivalent File in `data/` | Status | Forensic Finding |
| :--- | :---: | :--- | :--- | :--- |
| `questions.csv` | 3.87 MB | `data/exports/questions.csv` | **`SHARED_DEPENDENCY`** | Asserted by `tests/test_master_database.py:214` |
| `questions.json` | 8.66 MB | `data/exports/questions.json` | **`SHARED_DEPENDENCY`** | Asserted by `tests/test_master_database.py:207` |
| `questions.xlsx` | 1.55 MB | `data/exports/questions.xlsx` | **`SHARED_DEPENDENCY`** | Asserted by `tests/test_master_database.py:218` |
| `duplicate_report.csv` | 458 KB | `data/reports/duplicate_report.csv` | **`SHARED_DEPENDENCY`** | Asserted by `tests/test_master_database.py:224` |
| `verification_report.csv` | 3.00 MB | `data/reports/verification_report.csv` | **`SHARED_DEPENDENCY`** | Asserted by `tests/test_master_database.py:228` |
| `source_coverage_report.csv` | 344 B | `data/reports/source_coverage_report.csv` | **`SHARED_DEPENDENCY`** | Asserted by `tests/test_master_database.py:233` |
| `source_registry.json` | 1.54 KB | `data/exports/source_registry.json` | **`SHARED_DEPENDENCY`** | Baseline source provenance registry |

---

## 4. Proposed Elimination Action Plan (Phased & Controlled)

Following your explicit approval, cleanup will proceed in strict sequential phases with immediate test verification and rollback safety at each step:

### Planned Batches:

#### Batch 1: Remove Dead Python Scripts in `src/` (Safe — Zero Dependencies)
- `src/acquire_all.py`
- `src/audit_sources.py`
- `src/cache_propdd.py`
- `src/compare_sources.py`
- `src/database.py`
- `src/deduplication_engine.py`
- `src/deep_inspect.py`
- `src/exporter.py`
- `src/extractors/propdd_extractor.py`
- `src/extractors/yesprava_extractor.py`
- `src/fix_category.py`
- `src/inspect_avtotestpdd.py`
- `src/inspect_js_bundles.py`
- `src/inspect_osonprava.py`
- `src/inspect_other_sites.py`
- `src/inspect_propdd_data.py`
- `src/inspect_yhq_biletlar.py`
- `src/inspect_yhq_page.py`
- `src/migrate_miniapp_tables.py`
- `src/run_phase1_prototype.py`
- `src/test_restricted_sources.py`
- `src/test_yesprava_api.py`
- `src/unification_engine.py`
- `src/verification_engine.py`
*Validation:* Run `pytest tests/` (all 222 tests must pass).

#### Batch 2: Remove Obsolete Data & Folder Remnants (Safe — Zero Dependencies)
- `data/sources/propdd_data.js`
- `static/img/` (empty folder)
*Validation:* Run `pytest tests/` (all 222 tests must pass).

#### Batch 3: Root Export Deliverables Decision
- **Option A (Default & Safest):** Keep the 7 root export files as test contract fixtures to ensure zero modification to `tests/test_master_database.py`.
- **Option B (Clean Root):** Update `tests/test_master_database.py` lines 205-236 to point to `data/exports/` and `data/reports/`, run `pytest`, and if all 222 tests pass, delete the 7 duplicate files from root (freeing 17.5 MB in repository root).

---

## 5. Rollback & Recovery Strategy

1. **Clean Git State:** The current branch is `main` at commit `e807d33`. The working tree is 100% clean.
2. **Pre-Cleanup Tag / Branch:** Before executing Phase 5, a dedicated Git tag will be created:
   `git tag rully-pre-cleanup-checkpoint-e807d33`
3. **Reversion Protocol:** If any unexpected issue arises at any step:
   `git restore .` or `git checkout rully-pre-cleanup-checkpoint-e807d33` immediately returns the repository to the current verified state.

---

## 6. Action Items Awaiting User Approval

Please review this audit and choose your preferred approach for the Root Export Deliverables:
1. **Approve Batch 1 & 2** (Remove 24 dead Python files + `propdd_data.js` + empty `static/img/`).
2. **Select Option for Root Deliverables (Batch 3):**
   - **Option A (Recommended):** Retain root deliverables as test contract fixtures (zero test modification).
   - **Option B:** Safely update `test_master_database.py` to point to `data/exports/` and `data/reports/`, and remove the 17.5 MB of duplicates from root.

*Destructive operations are held until your explicit confirmation.*
