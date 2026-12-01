import os
import sqlite3
import subprocess
import sys
from contextlib import closing
from pathlib import Path


def test_iban_checksum_migration_preserves_existing_transactions(tmp_path):
    backend = Path(__file__).resolve().parents[1]
    database = tmp_path / "migration.db"
    env = os.environ.copy()
    env["DATABASE_URL"] = f"sqlite:///{database.as_posix()}"

    def migrate(action, revision):
        subprocess.run(
            [sys.executable, "-m", "alembic", action, revision],
            cwd=backend,
            env=env,
            check=True,
        )

    migrate("upgrade", "521b740a3f4d")
    with closing(sqlite3.connect(database)) as db:
        db.execute("INSERT INTO flows (id, name) VALUES (1, 'existing flow')")
        db.execute(
            "INSERT INTO transactions (flow_id, instruction_id) VALUES (1, 'existing transaction')"
        )
        db.commit()

    migrate("upgrade", "a27c9f4b812e")
    with closing(sqlite3.connect(database)) as db:
        assert db.execute("SELECT iban_checksum_validation FROM flows WHERE id = 1").fetchone() == (0,)
        assert db.execute("SELECT COUNT(*) FROM transactions").fetchone() == (1,)

    migrate("downgrade", "521b740a3f4d")
    with closing(sqlite3.connect(database)) as db:
        assert "iban_checksum_validation" not in [
            column[1] for column in db.execute("PRAGMA table_info(flows)")
        ]
        assert db.execute("SELECT COUNT(*) FROM transactions").fetchone() == (1,)
