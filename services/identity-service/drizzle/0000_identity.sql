CREATE EXTENSION IF NOT EXISTS btree_gist;
--> statement-breakpoint
-- After deletion only the ID and the deletion time remain (PRV-07).
CREATE TABLE citizen (
  id uuid PRIMARY KEY,
  email text,
  email_verified_at timestamptz,
  password_hash text,
  locale text CHECK (locale IN ('uk', 'en')),
  created_at timestamptz,
  deleted_at timestamptz,
  CHECK (
    (deleted_at IS NULL AND email IS NOT NULL AND locale IS NOT NULL AND created_at IS NOT NULL)
    OR (deleted_at IS NOT NULL AND num_nonnulls(email, email_verified_at, password_hash, locale, created_at) = 0)
  )
);
--> statement-breakpoint
CREATE UNIQUE INDEX citizen_email ON citizen (email);
--> statement-breakpoint
CREATE TABLE citizen_identity (
  provider text NOT NULL,
  subject text NOT NULL,
  citizen_id uuid NOT NULL REFERENCES citizen (id),
  PRIMARY KEY (provider, subject)
);
--> statement-breakpoint
CREATE INDEX citizen_identity_citizen ON citizen_identity (citizen_id);
--> statement-breakpoint
CREATE TABLE staff (
  id uuid PRIMARY KEY,
  email text NOT NULL UNIQUE,
  password_hash text,
  name text NOT NULL,
  status text NOT NULL CHECK (status IN ('ACTIVE', 'BLOCKED')),
  locale text NOT NULL CHECK (locale IN ('uk', 'en')),
  -- Encrypted. Set but not enrolled while 2FA setup is in progress.
  totp_secret text,
  totp_key_id text,
  totp_enrolled_at timestamptz,
  totp_last_step bigint,
  created_at timestamptz NOT NULL,
  CHECK (totp_enrolled_at IS NULL OR (totp_secret IS NOT NULL AND totp_key_id IS NOT NULL))
);
--> statement-breakpoint
-- One row per unit for an executor, one row for any other role.
CREATE TABLE staff_role (
  staff_id uuid NOT NULL REFERENCES staff (id),
  role text NOT NULL CHECK (role IN ('EXECUTOR', 'CONTROLLER', 'PORTAL_ADMIN', 'PLATFORM_ADMIN')),
  city_id uuid,
  unit_id uuid,
  CHECK ((role = 'EXECUTOR') = (unit_id IS NOT NULL)),
  CHECK ((role = 'PLATFORM_ADMIN') = (city_id IS NULL)),
  -- One role and one city per person (D-06, DF-15).
  EXCLUDE USING gist (staff_id WITH =, role WITH <>),
  EXCLUDE USING gist (staff_id WITH =, city_id WITH <>)
);
--> statement-breakpoint
CREATE UNIQUE INDEX staff_role_unit ON staff_role (staff_id, unit_id) NULLS NOT DISTINCT;
--> statement-breakpoint
CREATE INDEX staff_role_scope ON staff_role (city_id, role);
--> statement-breakpoint
CREATE TABLE recovery_code (
  staff_id uuid NOT NULL REFERENCES staff (id),
  code_hash text NOT NULL,
  used_at timestamptz,
  PRIMARY KEY (staff_id, code_hash)
);
--> statement-breakpoint
CREATE TABLE access_request (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  email text NOT NULL,
  city_id uuid,
  role text NOT NULL CHECK (role IN ('EXECUTOR', 'CONTROLLER', 'PORTAL_ADMIN', 'PLATFORM_ADMIN')),
  unit_ids uuid[] NOT NULL,
  locale text NOT NULL CHECK (locale IN ('uk', 'en')),
  status text NOT NULL CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  reason text,
  decided_by uuid REFERENCES staff (id),
  decided_at timestamptz,
  created_at timestamptz NOT NULL,
  CHECK ((status = 'PENDING') = (decided_at IS NULL)),
  CHECK ((status = 'PENDING') = (decided_by IS NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX access_request_pending ON access_request (email) WHERE status = 'PENDING';
--> statement-breakpoint
CREATE INDEX access_request_list ON access_request (status, id);
--> statement-breakpoint
CREATE TABLE session (
  id uuid PRIMARY KEY,
  token_hash text NOT NULL UNIQUE,
  account_id uuid NOT NULL,
  account_type text NOT NULL CHECK (account_type IN ('RESIDENT', 'STAFF')),
  created_at timestamptz NOT NULL,
  last_seen_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);
--> statement-breakpoint
CREATE INDEX session_account ON session (account_id) WHERE revoked_at IS NULL;
--> statement-breakpoint
CREATE TABLE auth_challenge (
  id uuid PRIMARY KEY,
  token_hash text NOT NULL UNIQUE,
  staff_id uuid NOT NULL REFERENCES staff (id),
  kind text NOT NULL CHECK (kind IN ('SETUP', 'SETUP_CONFIRMED', 'VERIFY')),
  attempts integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz
);
--> statement-breakpoint
CREATE INDEX auth_challenge_staff ON auth_challenge (staff_id) WHERE consumed_at IS NULL;
--> statement-breakpoint
-- Every requested email. For kinds with a link, the row is also the state of that link.
CREATE TABLE email_request (
  id uuid PRIMARY KEY,
  kind text NOT NULL,
  account_type text NOT NULL CHECK (account_type IN ('RESIDENT', 'STAFF')),
  account_id uuid,
  access_request_id uuid REFERENCES access_request (id),
  -- Only when there is no account to take the address from.
  recipient text,
  locale text NOT NULL CHECK (locale IN ('uk', 'en')),
  return_to text,
  link_hours integer,
  expires_at timestamptz,
  used_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz NOT NULL,
  CHECK (num_nonnulls(account_id, recipient) = 1)
);
--> statement-breakpoint
CREATE INDEX email_request_account ON email_request (account_id);
--> statement-breakpoint
CREATE INDEX email_request_access ON email_request (access_request_id);
--> statement-breakpoint
CREATE TABLE staff_audit_log (
  id uuid PRIMARY KEY,
  -- Empty for a command run on the server.
  actor_id uuid,
  subject_type text NOT NULL CHECK (subject_type IN ('STAFF', 'ACCESS_REQUEST')),
  subject_id uuid NOT NULL,
  action text NOT NULL,
  old jsonb NOT NULL,
  new jsonb NOT NULL,
  created_at timestamptz NOT NULL
);
--> statement-breakpoint
CREATE FUNCTION refuse_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only', TG_TABLE_NAME;
END $$;
--> statement-breakpoint
CREATE TRIGGER staff_audit_log_append_only
  BEFORE UPDATE OR DELETE OR TRUNCATE ON staff_audit_log
  FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();
--> statement-breakpoint
CREATE TABLE outbox (
  id uuid PRIMARY KEY,
  type text NOT NULL,
  payload jsonb NOT NULL,
  correlation_id uuid NOT NULL,
  occurred_at timestamptz NOT NULL,
  published_at timestamptz
);
--> statement-breakpoint
CREATE INDEX outbox_unpublished ON outbox (occurred_at) WHERE published_at IS NULL;
