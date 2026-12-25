-- Additions only: complaints that are waiting now appear in the queue as they are.
-- The access of the assignee when they took the complaint (STF-06).
ALTER TABLE complaint ADD COLUMN assignee_revision integer;

-- The newest access of a staff member that identity-service has told about.
CREATE TABLE staff_access (
  staff_id uuid PRIMARY KEY,
  revision integer NOT NULL,
  active boolean NOT NULL,
  role text NOT NULL,
  city_id uuid,
  unit_ids uuid[] NOT NULL
);

-- An attempt at a closing, written before its files are attached. Its files are released only
-- when no closing with this number can be saved any more, and never those that prove one.
CREATE TABLE closing_attempt (
  id uuid PRIMARY KEY,
  complaint_id uuid NOT NULL REFERENCES complaint,
  resolution_no integer NOT NULL,
  staff_id uuid NOT NULL,
  media_ids uuid[] NOT NULL,
  created_at timestamptz NOT NULL,
  -- The first release. The second one follows later, for a request that arrived late.
  released_at timestamptz
);
CREATE INDEX closing_attempt_complaint ON closing_attempt (complaint_id);

-- The queues: priority first, then the oldest (PRT-02). `NOT is_priority`, because a page starts
-- after a row, and a comparison of rows needs one direction.
CREATE INDEX complaint_active_city ON complaint (city_id, (NOT is_priority), created_at, id)
  WHERE status IN ('OPEN', 'IN_PROGRESS');
CREATE INDEX complaint_active_unit ON complaint (unit_id, (NOT is_priority), created_at, id)
  WHERE status IN ('OPEN', 'IN_PROGRESS');
CREATE INDEX complaint_active_all ON complaint ((NOT is_priority), created_at, id)
  WHERE status IN ('OPEN', 'IN_PROGRESS');
CREATE INDEX complaint_unrouted ON complaint (city_id, (NOT is_priority), created_at, id)
  WHERE unit_id IS NULL AND status IN ('OPEN', 'IN_PROGRESS');
CREATE INDEX complaint_assignee ON complaint (assignee_id, (NOT is_priority), created_at, id)
  WHERE status = 'IN_PROGRESS';
CREATE INDEX complaint_done_city ON complaint
  (city_id, status, (NOT is_priority), created_at, id) WHERE status IN ('CLOSED', 'REJECTED');
CREATE INDEX complaint_done_unit ON complaint
  (unit_id, status, (NOT is_priority), created_at, id) WHERE status IN ('CLOSED', 'REJECTED');
