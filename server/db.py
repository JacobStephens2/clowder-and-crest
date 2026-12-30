"""Shared Postgres connection pool + idempotent schema bootstrap.

Adapted from the Quadrille sync service's db.py. The accounts/sessions/tokens
tables follow Quadrille so auth.py ports with only branding edits (Clowder
adds length CHECKs on auth_sessions.device_id/platform); the Quadrille
row-level sync tables (user_sync_state) and all Web Push
tables are dropped, and two Clowder-specific save tables are added:

  clowder_save_slots          — one authoritative cloud blob per (user, slot)
  clowder_save_slot_versions  — archive of every replaced blob (cross-device
                                recovery; the device that did the overwrite may
                                be gone, so a client-side .bak is not enough)
"""
import os
from contextlib import contextmanager

import psycopg2
import psycopg2.extras
from psycopg2.pool import SimpleConnectionPool

from settings import settings

DB_URL = os.environ["CLOWDER_SYNC_DB"]

_pool = SimpleConnectionPool(1, 8, dsn=DB_URL)


@contextmanager
def db_cursor(commit: bool = False, dict_rows: bool = False):
    conn = _pool.getconn()
    cur = conn.cursor(
        cursor_factory=psycopg2.extras.RealDictCursor if dict_rows else None
    )
    try:
        yield cur
        if commit:
            conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        cur.close()
        _pool.putconn(conn)


def init_db() -> None:
    """Create all tables (idempotent). Safe to call on every startup."""
    with db_cursor(commit=True) as cur:
        cur.execute("CREATE EXTENSION IF NOT EXISTS pgcrypto")
        cur.execute("CREATE EXTENSION IF NOT EXISTS citext")

        # --- accounts (identical to Quadrille) ---
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS users (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                email CITEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                email_verified_at TIMESTAMPTZ,
                disabled_at TIMESTAMPTZ,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )
            """
        )
        # The device_id/platform CHECKs mirror the auth models' max_length
        # caps, so a session row stays bounded even if a future writer
        # bypasses the API models.
        cur.execute(
            f"""
            CREATE TABLE IF NOT EXISTS auth_sessions (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                token_hash TEXT NOT NULL UNIQUE,
                device_id TEXT CONSTRAINT auth_sessions_device_id_len
                    CHECK (char_length(device_id) <= {settings.MAX_DEVICE_ID_LEN}),
                platform TEXT CONSTRAINT auth_sessions_platform_len
                    CHECK (char_length(platform) <= {settings.MAX_PLATFORM_LEN}),
                created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                idle_expires_at TIMESTAMPTZ NOT NULL,
                absolute_expires_at TIMESTAMPTZ NOT NULL,
                revoked_at TIMESTAMPTZ
            )
            """
        )
        # Databases whose auth_sessions predates the CHECKs above never
        # re-run the CREATE TABLE, so add the same constraints there.
        # Rows written through the previously unlimited API can exceed the
        # caps; device_id/platform are session-list metadata only, so
        # truncate them in place (keeping the session) before the ALTER,
        # or Postgres would reject the constraint and startup would fail.
        cur.execute(
            f"""
            DO $$
            BEGIN
                IF NOT EXISTS (
                    SELECT 1 FROM pg_constraint
                    WHERE conname = 'auth_sessions_device_id_len'
                      AND conrelid = 'auth_sessions'::regclass
                ) THEN
                    UPDATE auth_sessions
                        SET device_id = left(device_id, {settings.MAX_DEVICE_ID_LEN})
                        WHERE char_length(device_id) > {settings.MAX_DEVICE_ID_LEN};
                    ALTER TABLE auth_sessions ADD CONSTRAINT auth_sessions_device_id_len
                        CHECK (char_length(device_id) <= {settings.MAX_DEVICE_ID_LEN});
                END IF;
                IF NOT EXISTS (
                    SELECT 1 FROM pg_constraint
                    WHERE conname = 'auth_sessions_platform_len'
                      AND conrelid = 'auth_sessions'::regclass
                ) THEN
                    UPDATE auth_sessions
                        SET platform = left(platform, {settings.MAX_PLATFORM_LEN})
                        WHERE char_length(platform) > {settings.MAX_PLATFORM_LEN};
                    ALTER TABLE auth_sessions ADD CONSTRAINT auth_sessions_platform_len
                        CHECK (char_length(platform) <= {settings.MAX_PLATFORM_LEN});
                END IF;
            END $$;
            """
        )
        cur.execute(
            "CREATE INDEX IF NOT EXISTS auth_sessions_user_idx ON auth_sessions(user_id)"
        )
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS auth_tokens (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                purpose TEXT NOT NULL CHECK (purpose IN ('verify_email','password_reset')),
                token_hash TEXT NOT NULL UNIQUE,
                expires_at TIMESTAMPTZ NOT NULL,
                consumed_at TIMESTAMPTZ,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )
            """
        )
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS rate_limit_events (
                id BIGSERIAL PRIMARY KEY,
                key TEXT NOT NULL,
                action TEXT NOT NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )
            """
        )
        cur.execute(
            "CREATE INDEX IF NOT EXISTS rate_limit_idx ON rate_limit_events(key, action, created_at)"
        )

        # --- Clowder per-slot cloud saves ---
        # One authoritative blob per (user, slot). save_hash is the sha256 of
        # the canonicalized save JSON and is the optimistic-concurrency key:
        # the client sends the baseHash it last saw, and a mismatch is a 409,
        # never a silent overwrite. The summary columns (player_name/day/...)
        # are extracted in app code so the slot list can render without
        # shipping full blobs.
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS clowder_save_slots (
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                slot SMALLINT NOT NULL CHECK (slot BETWEEN 1 AND 3),
                save_json JSONB NOT NULL,
                save_hash TEXT NOT NULL,
                save_version INTEGER,
                player_name TEXT,
                day INTEGER,
                chapter INTEGER,
                cats_count INTEGER,
                last_played_ms BIGINT,
                client_device_id TEXT,
                server_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                PRIMARY KEY (user_id, slot)
            )
            """
        )
        # Archive of every replaced cloud blob. Written before any overwrite
        # (forced upload, download-replace, or delete). This is the cross-device
        # recovery net: the client .bak only protects the device that did the
        # write, but the destructive write may have come from a device that no
        # longer exists.
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS clowder_save_slot_versions (
                id BIGSERIAL PRIMARY KEY,
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                slot SMALLINT NOT NULL,
                save_json JSONB NOT NULL,
                save_hash TEXT NOT NULL,
                replaced_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                replaced_by_session UUID,
                reason TEXT NOT NULL CHECK (
                    reason IN ('overwrite','download-replaced','delete-cloud','admin')
                )
            )
            """
        )
        cur.execute(
            "CREATE INDEX IF NOT EXISTS clowder_slot_versions_idx "
            "ON clowder_save_slot_versions(user_id, slot, replaced_at DESC)"
        )
