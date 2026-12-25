CREATE TABLE media (
  id uuid PRIMARY KEY,
  owner_type text NOT NULL CHECK (owner_type IN ('RESIDENT', 'STAFF')),
  -- Empty after the account was deleted, and for a removed file whose permission has expired.
  owner_id uuid,
  city_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('PHOTO', 'VIDEO')),
  status text NOT NULL CHECK (status IN ('UPLOADING', 'PROCESSING', 'READY', 'FAILED')),
  reason text CHECK (reason IN (
    'TOO_LARGE', 'UNSUPPORTED_FORMAT', 'TOO_LONG', 'DAMAGED', 'UNSAFE', 'PROCESSING_FAILED'
  )),
  size bigint NOT NULL CHECK (size > 0),
  limit_bytes bigint NOT NULL,
  checksum text,
  original_key text,
  file_key text,
  preview_key text,
  complaint_id uuid,
  purpose text CHECK (purpose IN ('REPORT', 'EVIDENCE')),
  resolution_no integer CHECK (resolution_no > 0),
  attempts integer NOT NULL DEFAULT 0,
  lease_token uuid,
  lease_until timestamptz,
  next_attempt_at timestamptz,
  created_at timestamptz NOT NULL,
  upload_expires_at timestamptz NOT NULL,
  -- Empty for an attached file, which is never cleaned up.
  expires_at timestamptz,
  completed_at timestamptz,
  finished_at timestamptz,
  deleted_at timestamptz,
  CHECK ((reason IS NOT NULL) = (status = 'FAILED')),
  CHECK ((file_key IS NOT NULL) = (status = 'READY' AND deleted_at IS NULL)),
  CHECK ((preview_key IS NOT NULL) = (file_key IS NOT NULL)),
  CHECK ((complaint_id IS NULL) = (purpose IS NULL)),
  CHECK ((resolution_no IS NOT NULL) = (purpose IS NOT DISTINCT FROM 'EVIDENCE')),
  -- An attached file is never removed, and an unattached one always has an end.
  CHECK (complaint_id IS NULL OR deleted_at IS NULL),
  CHECK (deleted_at IS NOT NULL OR (expires_at IS NULL) = (complaint_id IS NOT NULL)),
  CHECK ((lease_token IS NULL) = (lease_until IS NULL))
);
CREATE INDEX media_owner ON media (owner_id, owner_type) WHERE owner_id IS NOT NULL;
CREATE INDEX media_waiting ON media (kind, completed_at)
  WHERE status = 'PROCESSING' AND deleted_at IS NULL;
CREATE INDEX media_expiry ON media (expires_at) WHERE deleted_at IS NULL;

CREATE TABLE outbox (
  id uuid PRIMARY KEY,
  type text NOT NULL,
  payload jsonb NOT NULL,
  correlation_id uuid NOT NULL,
  occurred_at timestamptz NOT NULL,
  published_at timestamptz
);
CREATE INDEX outbox_unpublished ON outbox (occurred_at) WHERE published_at IS NULL;

CREATE TABLE processed_event (
  event_id uuid PRIMARY KEY,
  processed_at timestamptz NOT NULL
);
