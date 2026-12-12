"""Tiny database helper for the end-to-end tests (never used by the app).

    python e2e/db_tool.py create-schema
    python e2e/db_tool.py drop-schema
    python e2e/db_tool.py query "SELECT ..."   -> JSON rows on stdout

Reads DATABASE_URL (and, for PostgreSQL, E2E_PG_SCHEMA) from the environment,
exactly as e2e/db.mjs sets them for the E2E backend. Schema commands only
accept throwaway schemas named ``tripzy_e2e_*``; ``query`` only runs SELECTs.
Credentials are never printed.
"""

import json
import os
import re
import sys
from datetime import date, datetime, time
from decimal import Decimal
from uuid import UUID

from sqlalchemy import create_engine, text


def _url() -> str:
    url = os.environ["DATABASE_URL"]
    if url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://"):]
    return url


def _schema() -> str:
    schema = os.environ.get("E2E_PG_SCHEMA", "")
    if not re.fullmatch(r"tripzy_e2e_[a-z0-9_]{1,40}", schema):
        sys.exit("E2E_PG_SCHEMA must look like tripzy_e2e_<suffix>")
    return schema


def _json(value):
    if isinstance(value, (datetime, date, time)):
        return value.isoformat()
    if isinstance(value, (UUID, Decimal)):
        return str(value) if isinstance(value, UUID) else int(value) if value == int(value) else str(value)
    return value


def main() -> None:
    command = sys.argv[1]
    engine = create_engine(_url())
    try:
        if command == "create-schema":
            with engine.begin() as conn:
                conn.execute(text(f'CREATE SCHEMA IF NOT EXISTS "{_schema()}"'))
        elif command == "drop-schema":
            with engine.begin() as conn:
                conn.execute(text(f'DROP SCHEMA IF EXISTS "{_schema()}" CASCADE'))
        elif command == "query":
            sql = sys.argv[2]
            if not re.match(r"^\s*select\b", sql, re.IGNORECASE):
                sys.exit("Only SELECT statements are allowed")
            with engine.connect() as conn:
                rows = [{k: _json(v) for k, v in row._mapping.items()} for row in conn.execute(text(sql))]
            print(json.dumps(rows))
        else:
            sys.exit(f"Unknown command {command}")
    finally:
        engine.dispose()


if __name__ == "__main__":
    main()
