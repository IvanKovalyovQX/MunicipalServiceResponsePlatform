-- Emails to controllers about a unit above its overdue threshold (stage2-threshold-email). Additions
-- only. One row per event. Never add an address, name, link or text here (invariant 8).
CREATE TABLE threshold_notice (
  event_id uuid PRIMARY KEY,
  correlation_id uuid NOT NULL,
  city_id uuid NOT NULL,
  unit_id uuid NOT NULL,
  active integer NOT NULL,
  overdue integer NOT NULL,
  threshold_percent integer NOT NULL,
  status text NOT NULL CHECK (status IN ('PENDING', 'EXPANDED', 'CANCELLED', 'FAILED')),
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL,
  last_error_code text,
  created_at timestamptz NOT NULL
);
--> statement-breakpoint
CREATE INDEX threshold_notice_due ON threshold_notice (next_attempt_at) WHERE status = 'PENDING';
--> statement-breakpoint
-- One row per recipient. The controller is known only while the email waits.
CREATE TABLE threshold_delivery (
  id uuid PRIMARY KEY,
  event_id uuid NOT NULL REFERENCES threshold_notice,
  staff_id uuid,
  status text NOT NULL CHECK (status IN ('PENDING', 'SENT', 'CANCELLED', 'FAILED')),
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL,
  last_error_code text,
  sent_at timestamptz,
  UNIQUE (event_id, staff_id),
  CHECK ((status = 'PENDING') = (staff_id IS NOT NULL)),
  CHECK ((status = 'SENT') = (sent_at IS NOT NULL))
);
--> statement-breakpoint
CREATE INDEX threshold_delivery_due ON threshold_delivery (next_attempt_at) WHERE status = 'PENDING';
