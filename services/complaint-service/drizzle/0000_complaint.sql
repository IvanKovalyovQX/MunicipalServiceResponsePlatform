-- Copy of the public city list of geo-service.
CREATE TABLE city (
  id uuid PRIMARY KEY,
  published boolean NOT NULL,
  timezone text NOT NULL,
  synced_at timestamptz NOT NULL
);

CREATE SEQUENCE complaint_number AS integer START 100001;

CREATE TABLE complaint (
  id uuid PRIMARY KEY,
  number integer NOT NULL UNIQUE,
  -- Null after the author deleted the account.
  author_id uuid,
  city_id uuid NOT NULL,
  city_timezone text NOT NULL,
  district_id uuid NOT NULL,
  object_id uuid NOT NULL,
  object_snapshot jsonb NOT NULL,
  category_id uuid NOT NULL,
  category_name jsonb NOT NULL,
  unit_id uuid,
  assignee_id uuid,
  description text NOT NULL,
  status text NOT NULL CHECK (status IN ('OPEN', 'IN_PROGRESS', 'CLOSED', 'REJECTED')),
  moderation_status text NOT NULL
    CHECK (moderation_status IN ('PENDING', 'APPROVED', 'TEXT_HIDDEN')),
  is_priority boolean NOT NULL,
  sla_started_at timestamptz(3) NOT NULL,
  due_at timestamptz(3) NOT NULL,
  created_at timestamptz(3) NOT NULL,
  closed_at timestamptz(3),
  resolution_no integer NOT NULL,
  closing_comment text,
  rejection_code text,
  rejection_name jsonb,
  rejection_comment text,
  version integer NOT NULL,
  CHECK ((status = 'CLOSED') = (closed_at IS NOT NULL)),
  CHECK (status <> 'CLOSED' OR resolution_no > 0),
  CHECK (num_nulls(rejection_code, rejection_name, rejection_comment)
         = CASE WHEN status = 'REJECTED' THEN 0 ELSE 3 END)
);
-- Closed ones first, each group from new to old (HIS-02, HIS-03).
CREATE INDEX complaint_history ON complaint
  (object_id, (status <> 'CLOSED'), (coalesce(closed_at, created_at)) DESC, id DESC)
  WHERE status <> 'REJECTED';
CREATE INDEX complaint_similar ON complaint (object_id, category_id, created_at DESC, id DESC)
  WHERE status IN ('OPEN', 'IN_PROGRESS');
-- The own list and the daily limit.
CREATE INDEX complaint_author ON complaint (author_id, created_at DESC, id DESC)
  WHERE author_id IS NOT NULL;

-- Without a reference to `complaint`: the rows of a submission exist before the complaint does.
CREATE TABLE complaint_media (
  complaint_id uuid NOT NULL,
  media_id uuid NOT NULL,
  position smallint NOT NULL,
  media_type text NOT NULL CHECK (media_type IN ('PHOTO', 'VIDEO')),
  kind text NOT NULL CHECK (kind IN ('REPORT', 'EVIDENCE')),
  resolution_no integer,
  status text NOT NULL CHECK (status IN ('PROCESSING', 'READY', 'FAILED')),
  reason text,
  is_hidden boolean NOT NULL DEFAULT false,
  PRIMARY KEY (complaint_id, media_id),
  CHECK ((kind = 'EVIDENCE') = (resolution_no IS NOT NULL)),
  CHECK ((status = 'FAILED') = (reason IS NOT NULL))
);
CREATE INDEX complaint_media_file ON complaint_media (media_id);

-- Invariant 7: entries are never changed or deleted. PRV-07: only staff are named.
CREATE TABLE complaint_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  complaint_id uuid NOT NULL REFERENCES complaint,
  actor_type text NOT NULL CHECK (actor_type IN ('RESIDENT', 'STAFF', 'SYSTEM')),
  actor_id uuid,
  action text NOT NULL,
  from_status text,
  to_status text NOT NULL,
  payload jsonb NOT NULL,
  created_at timestamptz(3) NOT NULL,
  CHECK ((actor_type = 'STAFF') = (actor_id IS NOT NULL))
);
CREATE INDEX complaint_log_complaint ON complaint_log (complaint_id, id);

CREATE FUNCTION refuse_log_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'complaint_log is append-only';
END $$;
CREATE TRIGGER complaint_log_append_only BEFORE UPDATE OR DELETE ON complaint_log
  FOR EACH ROW EXECUTE FUNCTION refuse_log_change();
CREATE TRIGGER complaint_log_no_truncate BEFORE TRUNCATE ON complaint_log
  FOR EACH STATEMENT EXECUTE FUNCTION refuse_log_change();

CREATE TABLE complaint_subscriber (
  complaint_id uuid NOT NULL REFERENCES complaint,
  citizen_id uuid NOT NULL,
  created_at timestamptz(3) NOT NULL,
  PRIMARY KEY (complaint_id, citizen_id)
);
CREATE INDEX complaint_subscriber_citizen ON complaint_subscriber (citizen_id);

-- One attempt to submit. RUNNING until it is saved; RELEASED waits for its second release.
CREATE TABLE submission (
  id uuid PRIMARY KEY,
  -- These three are empty when the attempt no longer belongs to a key of a resident.
  author_id uuid,
  idempotency_key uuid,
  request_hash text,
  complaint_id uuid NOT NULL UNIQUE,
  city_id uuid NOT NULL,
  state text NOT NULL CHECK (state IN ('RUNNING', 'RELEASED', 'SAVED')),
  -- Whoever holds the lease works on the attempt. Both are database time.
  lease_token uuid,
  lease_until timestamptz,
  updated_at timestamptz NOT NULL,
  UNIQUE (author_id, idempotency_key),
  CHECK (num_nulls(author_id, idempotency_key, request_hash) IN (0, 3))
);
CREATE INDEX submission_unfinished ON submission (updated_at) WHERE state <> 'SAVED';

-- Accounts deleted a moment ago: a request that is still on its way must not bring them back.
CREATE TABLE erased_citizen (
  id_hash text PRIMARY KEY,
  erased_at timestamptz NOT NULL
);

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
