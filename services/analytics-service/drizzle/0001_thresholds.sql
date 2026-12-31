-- Units above their overdue threshold (ANL-05). A unit that never was above has no row.
CREATE TABLE threshold_state (
  unit_id uuid PRIMARY KEY,
  city_id uuid NOT NULL,
  is_exceeded boolean NOT NULL,
  changed_at timestamptz(3) NOT NULL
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

-- For the check of the thresholds, which counts active complaints only.
CREATE INDEX complaint_fact_active ON complaint_fact (city_id, unit_id, is_overdue)
  WHERE state IN ('OPEN', 'IN_PROGRESS');
