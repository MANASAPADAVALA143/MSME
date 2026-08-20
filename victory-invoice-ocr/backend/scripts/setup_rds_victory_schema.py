"""
One-time setup script: creates the victory_app Postgres user + victory schema on the
shared estatecfo RDS instance, with explicit isolation from EstateCFO's public schema.

Reads master credentials from backend/.env.rds-admin (gitignored, never committed,
delete it after this runs successfully). Never prints any password.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import psycopg2

ADMIN_ENV_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".env.rds-admin")

RDS_HOST = "estatecfo.c3ma0ssuch0u.us-west-1.rds.amazonaws.com"
RDS_PORT = 5432
RDS_DB = "estatecfo"


def load_admin_env():
    values = {}
    with open(ADMIN_ENV_PATH, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            values[k.strip()] = v.strip()
    missing = [k for k in ("RDS_MASTER_USER", "RDS_MASTER_PASSWORD", "VICTORY_APP_PASSWORD") if not values.get(k)]
    if missing:
        print(f"ERROR: missing/empty values in .env.rds-admin: {', '.join(missing)}")
        sys.exit(1)
    return values


def main():
    creds = load_admin_env()

    print(f"Connecting to {RDS_HOST}:{RDS_PORT}/{RDS_DB} as master user...")
    try:
        conn = psycopg2.connect(
            host=RDS_HOST, port=RDS_PORT, dbname=RDS_DB,
            user=creds["RDS_MASTER_USER"], password=creds["RDS_MASTER_PASSWORD"],
            sslmode="require", connect_timeout=10,
        )
    except Exception as e:
        print("ERROR: could not connect as master user.")
        print(f"  {type(e).__name__}: {e}")
        sys.exit(1)

    print("Connected. Running setup statements...")
    conn.autocommit = True
    cur = conn.cursor()

    statements = [
        ("Check if victory_app already exists",
         "SELECT 1 FROM pg_roles WHERE rolname = 'victory_app'"),
    ]

    exists = None
    for label, sql in statements:
        cur.execute(sql)
        exists = cur.fetchone() is not None
        print(f"  [{label}] -> {'already exists' if exists else 'does not exist yet'}")

    try:
        if exists:
            print("  victory_app already exists — updating its password instead of creating it.")
            cur.execute("ALTER USER victory_app WITH PASSWORD %s", (creds["VICTORY_APP_PASSWORD"],))
            print("  [ALTER USER victory_app ... PASSWORD ...] -> OK")
        else:
            cur.execute("CREATE USER victory_app WITH PASSWORD %s", (creds["VICTORY_APP_PASSWORD"],))
            print("  [CREATE USER victory_app] -> OK")

        # RDS's master user isn't a true Postgres superuser — it must hold (temporary)
        # membership in a role before it can AUTHORIZATION a schema to that role.
        cur.execute(f'GRANT victory_app TO "{creds["RDS_MASTER_USER"]}"')
        print(f"  [GRANT victory_app TO {creds['RDS_MASTER_USER']}] -> OK")

        cur.execute("CREATE SCHEMA IF NOT EXISTS victory AUTHORIZATION victory_app")
        print("  [CREATE SCHEMA IF NOT EXISTS victory AUTHORIZATION victory_app] -> OK")

        cur.execute("GRANT CONNECT ON DATABASE estatecfo TO victory_app")
        print("  [GRANT CONNECT ON DATABASE estatecfo TO victory_app] -> OK")

        cur.execute("GRANT USAGE, CREATE ON SCHEMA victory TO victory_app")
        print("  [GRANT USAGE, CREATE ON SCHEMA victory TO victory_app] -> OK")

        cur.execute("REVOKE ALL ON SCHEMA public FROM victory_app")
        print("  [REVOKE ALL ON SCHEMA public FROM victory_app] -> OK")

        # Every role is implicitly a member of the PUBLIC pseudo-role, so revoking from
        # victory_app by name doesn't touch a privilege actually granted to PUBLIC. This
        # revokes the blanket default for the whole database — does not remove any role's
        # own explicit grants or table ownership (confirmed acceptable by the user; this
        # is also the Postgres 15+ default going forward, not a novel restriction).
        cur.execute("REVOKE ALL ON SCHEMA public FROM PUBLIC")
        print("  [REVOKE ALL ON SCHEMA public FROM PUBLIC] -> OK")
    except Exception as e:
        print(f"ERROR running setup: {type(e).__name__}: {e}")
        sys.exit(1)

    # Verify isolation: connect AS victory_app and confirm it can use its own schema
    # but is denied access to the public schema.
    print()
    print("Verifying isolation as victory_app...")
    try:
        vconn = psycopg2.connect(
            host=RDS_HOST, port=RDS_PORT, dbname=RDS_DB,
            user="victory_app", password=creds["VICTORY_APP_PASSWORD"],
            sslmode="require", connect_timeout=10,
        )
        vconn.autocommit = True
        vcur = vconn.cursor()

        vcur.execute("CREATE TABLE IF NOT EXISTS victory._setup_probe (id int)")
        vcur.execute("DROP TABLE victory._setup_probe")
        print("  victory_app CAN create/drop tables in the victory schema -> OK")

        try:
            vcur.execute("CREATE TABLE public._should_fail (id int)")
            print("  UNEXPECTED: victory_app was able to create a table in public schema — isolation FAILED")
            vcur.execute("DROP TABLE IF EXISTS public._should_fail")
            sys.exit(1)
        except Exception as e:
            print(f"  victory_app CANNOT touch the public schema -> OK ({type(e).__name__})")

        vconn.close()
    except Exception as e:
        print(f"ERROR verifying as victory_app: {type(e).__name__}: {e}")
        sys.exit(1)

    conn.close()
    print()
    print("SUCCESS: victory_app user + victory schema created and isolation verified.")


if __name__ == "__main__":
    main()
