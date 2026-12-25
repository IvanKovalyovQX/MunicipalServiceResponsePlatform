-- Emails about complaints (stage1-emails). Additions only: `delivery` keeps its meaning.
-- One row per event. Never add an address, name, reason or text here (invariant 8).
CREATE TABLE complaint_notice (
  event_id uuid PRIMARY KEY,
  correlation_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('received', 'closed', 'rejected')),
  complaint_id uuid NOT NULL,
  resolution_no integer,
  status text NOT NULL CHECK (status IN ('PENDING', 'EXPANDED', 'CANCELLED', 'FAILED')),
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL,
  last_error_code text,
  created_at timestamptz NOT NULL
);
--> statement-breakpoint
CREATE INDEX complaint_notice_due ON complaint_notice (next_attempt_at) WHERE status = 'PENDING';
--> statement-breakpoint
-- One row per recipient. The resident is known only while the email waits (PRV-07).
CREATE TABLE complaint_delivery (
  id uuid PRIMARY KEY,
  event_id uuid NOT NULL REFERENCES complaint_notice,
  resident_id uuid,
  status text NOT NULL CHECK (status IN ('PENDING', 'SENT', 'CANCELLED', 'FAILED')),
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL,
  last_error_code text,
  sent_at timestamptz,
  UNIQUE (event_id, resident_id),
  CHECK ((status = 'PENDING') = (resident_id IS NOT NULL)),
  CHECK ((status = 'SENT') = (sent_at IS NOT NULL))
);
--> statement-breakpoint
CREATE INDEX complaint_delivery_due ON complaint_delivery (next_attempt_at) WHERE status = 'PENDING';
--> statement-breakpoint
CREATE INDEX complaint_delivery_resident ON complaint_delivery (resident_id) WHERE status = 'PENDING';
