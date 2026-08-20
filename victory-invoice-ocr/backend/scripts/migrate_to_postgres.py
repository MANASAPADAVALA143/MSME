"""
One-time migration: local SQLite (backend/storage/app.db) -> AWS RDS PostgreSQL.

Requires DATABASE_URL to be set in backend/.env (see .env.example) — this script
refuses to run without it, since it would otherwise silently do nothing useful.

Usage (from backend/, with the venv active):
    python scripts/migrate_to_postgres.py            # migrate, verify, report only
    python scripts/migrate_to_postgres.py --delete-source-on-success
                                                       # also deletes the SQLite file,
                                                       # but ONLY if every table's row
                                                       # count matches exactly post-copy

Never deletes the source file unless every single table's copied row count matches the
source row count exactly — if even one table is off, nothing is deleted and the
mismatch is printed so it can be investigated.
"""
import argparse
import os
import sqlite3
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.db import DATABASE_URL, SQLITE_PATH, PG_SCHEMA, init_db, engine  # noqa: E402
from sqlalchemy import text  # noqa: E402

TABLES = ["invoices", "bank_transactions", "categorization_rules"]

# SQLite has no native boolean type — it stores True/False as integer 0/1. Postgres
# boolean columns reject a raw int, so these columns need an explicit cast on the way
# across. Keyed by table -> set of column names.
BOOL_COLUMNS = {
    "invoices": set(),
    "bank_transactions": {"bank_account_flagged", "function_matched", "is_personal", "manually_edited"},
    "categorization_rules": {"is_recurring", "active"},
}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--delete-source-on-success", action="store_true")
    args = parser.parse_args()

    if not DATABASE_URL:
        print("ERROR: DATABASE_URL is not set in backend/.env. Refusing to run — "
              "there would be nothing to migrate TO.")
        sys.exit(1)

    if not os.path.exists(SQLITE_PATH):
        print(f"No SQLite file found at {SQLITE_PATH} — nothing to migrate. "
              "If this is a brand-new deployment, that's expected: init_db() will "
              "just create empty tables in Postgres.")

    print(f"Target: Postgres, schema '{PG_SCHEMA}'")
    print(f"Source: {SQLITE_PATH}")
    print()

    print("Creating schema + tables in Postgres (idempotent, safe to re-run)...")
    init_db()

    if not os.path.exists(SQLITE_PATH):
        print("No source data to copy. Done — empty schema created in Postgres.")
        return

    sqlite_conn = sqlite3.connect(SQLITE_PATH)
    sqlite_conn.row_factory = sqlite3.Row

    results = {}
    with engine.begin() as pg_conn:
        for table in TABLES:
            src_rows = sqlite_conn.execute(f"SELECT * FROM {table}").fetchall()
            if not src_rows:
                results[table] = {"source": 0, "copied": 0}
                print(f"  {table}: 0 rows in source, nothing to copy")
                continue

            columns = src_rows[0].keys()
            col_list = ", ".join(columns)
            placeholders = ", ".join(f":{c}" for c in columns)

            # Clear any partial prior attempt for idempotent re-runs.
            pg_conn.execute(text(f"DELETE FROM {PG_SCHEMA}.{table}"))

            bool_cols = BOOL_COLUMNS.get(table, set())
            for row in src_rows:
                params = {}
                for c in columns:
                    v = row[c]
                    params[c] = bool(v) if c in bool_cols and v is not None else v
                pg_conn.execute(
                    text(f"INSERT INTO {PG_SCHEMA}.{table} ({col_list}) VALUES ({placeholders})"),
                    params,
                )

            copied = pg_conn.execute(text(f"SELECT COUNT(*) FROM {PG_SCHEMA}.{table}")).scalar()
            results[table] = {"source": len(src_rows), "copied": copied}
            status = "OK" if copied == len(src_rows) else "MISMATCH"
            print(f"  {table}: source={len(src_rows)} copied={copied}  [{status}]")

    sqlite_conn.close()

    all_match = all(r["source"] == r["copied"] for r in results.values())
    print()
    if all_match:
        print("VERIFIED: every table's row count matches exactly between SQLite and Postgres.")
        if args.delete_source_on_success:
            os.remove(SQLITE_PATH)
            print(f"Deleted source file: {SQLITE_PATH}")
        else:
            print("Source SQLite file left in place (pass --delete-source-on-success to remove it).")
    else:
        print("MISMATCH DETECTED — source file NOT deleted. Investigate before re-running.")
        sys.exit(1)


if __name__ == "__main__":
    main()
