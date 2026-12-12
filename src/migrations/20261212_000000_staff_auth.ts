import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

/**
 * Staff identity and security tables (Phase 1). Additive: everything lives in its own `staff_auth` schema, so it never
 * touches the newsroom content tables, and Payload (whose schema is `public`) cannot manage or drop it.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  CREATE SCHEMA IF NOT EXISTS staff_auth;

  CREATE TABLE staff_auth.users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email text NOT NULL CHECK (email = lower(email) AND length(email) BETWEEN 3 AND 254),
    name text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
    role text NOT NULL CHECK (role IN ('SUPER_ADMIN', 'EDITOR', 'JOURNALIST')),
    department text NOT NULL DEFAULT '',
    status text NOT NULL CHECK (status IN ('invited', 'active', 'suspended', 'archived')),
    mfa_required boolean NOT NULL DEFAULT false,
    password_hash text,
    password_changed_at timestamptz,
    email_verified_at timestamptz,
    totp_secret_enc text,
    totp_enabled_at timestamptz,
    totp_last_step bigint,
    totp_pending_enc text,
    totp_pending_at timestamptz,
    last_login_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    created_by uuid REFERENCES staff_auth.users (id)
  );
  CREATE UNIQUE INDEX users_email_key ON staff_auth.users (email);

  CREATE TABLE staff_auth.access_keys (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
    digest bytea NOT NULL UNIQUE,
    scope jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now(),
    created_by uuid REFERENCES staff_auth.users (id),
    expires_at timestamptz,
    revoked_at timestamptz,
    revoked_by uuid REFERENCES staff_auth.users (id),
    revoked_reason text,
    rotated_from uuid REFERENCES staff_auth.access_keys (id),
    last_used_at timestamptz
  );

  CREATE TABLE staff_auth.gate_grants (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    token_hash bytea NOT NULL UNIQUE,
    key_id uuid NOT NULL REFERENCES staff_auth.access_keys (id),
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    consumed_at timestamptz,
    revoked_at timestamptz,
    attempts integer NOT NULL DEFAULT 0
  );
  CREATE INDEX gate_grants_key ON staff_auth.gate_grants (key_id) WHERE consumed_at IS NULL;

  CREATE TABLE staff_auth.challenges (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    token_hash bytea NOT NULL UNIQUE,
    user_id uuid NOT NULL REFERENCES staff_auth.users (id),
    key_id uuid REFERENCES staff_auth.access_keys (id),
    kind text NOT NULL CHECK (kind IN ('mfa', 'enroll')),
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    consumed_at timestamptz,
    revoked_at timestamptz,
    attempts integer NOT NULL DEFAULT 0
  );
  CREATE INDEX challenges_user ON staff_auth.challenges (user_id) WHERE consumed_at IS NULL;

  CREATE TABLE staff_auth.sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    token_hash bytea NOT NULL UNIQUE,
    user_id uuid NOT NULL REFERENCES staff_auth.users (id),
    key_id uuid REFERENCES staff_auth.access_keys (id),
    mfa_verified boolean NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    last_seen_at timestamptz NOT NULL DEFAULT now(),
    fresh_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    revoked_at timestamptz,
    revoked_reason text,
    ip_masked text NOT NULL DEFAULT '',
    agent text NOT NULL DEFAULT ''
  );
  CREATE INDEX sessions_user ON staff_auth.sessions (user_id) WHERE revoked_at IS NULL;
  CREATE INDEX sessions_key ON staff_auth.sessions (key_id) WHERE revoked_at IS NULL;

  CREATE TABLE staff_auth.recovery_codes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES staff_auth.users (id) ON DELETE CASCADE,
    code_hash bytea NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    used_at timestamptz,
    UNIQUE (user_id, code_hash)
  );

  CREATE TABLE staff_auth.tokens (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    purpose text NOT NULL CHECK (purpose IN ('reset', 'invite')),
    token_hash bytea NOT NULL UNIQUE,
    user_id uuid NOT NULL REFERENCES staff_auth.users (id),
    bootstrap boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    created_by uuid REFERENCES staff_auth.users (id),
    expires_at timestamptz NOT NULL,
    consumed_at timestamptz,
    revoked_at timestamptz
  );
  CREATE INDEX tokens_user ON staff_auth.tokens (user_id, purpose) WHERE consumed_at IS NULL AND revoked_at IS NULL;

  CREATE TABLE staff_auth.rate_limits (
    bucket text PRIMARY KEY,
    window_start timestamptz NOT NULL,
    count integer NOT NULL
  );

  CREATE TABLE staff_auth.settings (
    id integer PRIMARY KEY CHECK (id = 1),
    require_mfa_all boolean NOT NULL DEFAULT false,
    updated_at timestamptz NOT NULL DEFAULT now(),
    updated_by uuid REFERENCES staff_auth.users (id)
  );
  INSERT INTO staff_auth.settings (id) VALUES (1) ON CONFLICT DO NOTHING;

  CREATE TABLE staff_auth.email_outbox (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    recipient text NOT NULL,
    subject text NOT NULL,
    kind text NOT NULL,
    body text NOT NULL
  );
  CREATE INDEX email_outbox_recipient ON staff_auth.email_outbox (recipient, created_at DESC);

  CREATE TABLE staff_auth.security_events (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    at timestamptz NOT NULL DEFAULT now(),
    type text NOT NULL,
    outcome text NOT NULL CHECK (outcome IN ('success', 'failure', 'info')),
    actor_id uuid,
    target_id uuid,
    ip_masked text NOT NULL DEFAULT '',
    agent text NOT NULL DEFAULT '',
    metadata jsonb NOT NULL DEFAULT '{}'::jsonb
  );
  CREATE INDEX security_events_at ON staff_auth.security_events (at DESC);
  CREATE INDEX security_events_target ON staff_auth.security_events (target_id, at DESC);

  -- The audit trail is append-only: no edits ever, and nothing younger than a year can be deleted.
  CREATE FUNCTION staff_auth.security_events_guard() RETURNS trigger LANGUAGE plpgsql AS $$
  BEGIN
    IF TG_OP = 'UPDATE' THEN RAISE EXCEPTION 'security events are append-only'; END IF;
    IF TG_OP = 'TRUNCATE' THEN RAISE EXCEPTION 'security events cannot be truncated'; END IF;
    IF OLD.at > now() - interval '365 days' THEN RAISE EXCEPTION 'security events are kept for 365 days'; END IF;
    RETURN OLD;
  END $$;
  CREATE TRIGGER security_events_no_change BEFORE UPDATE OR DELETE ON staff_auth.security_events
    FOR EACH ROW EXECUTE FUNCTION staff_auth.security_events_guard();
  CREATE TRIGGER security_events_no_truncate BEFORE TRUNCATE ON staff_auth.security_events
    FOR EACH STATEMENT EXECUTE FUNCTION staff_auth.security_events_guard();
  `);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  // Removes staff identities and the security audit trail. Only for rolling back an unreleased schema.
  await db.execute(sql`DROP SCHEMA IF EXISTS staff_auth CASCADE;`);
}
