-- One row per event that asks for an email. Never add an address, link or body here (invariant 8).
CREATE TABLE delivery (
  event_id uuid PRIMARY KEY,
  correlation_id uuid NOT NULL,
  kind text NOT NULL,
  reference_id uuid NOT NULL,
  status text NOT NULL CHECK (status IN ('PENDING', 'SENT', 'CANCELLED', 'FAILED')),
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL,
  last_error_code text,
  created_at timestamptz NOT NULL,
  sent_at timestamptz,
  CHECK ((status = 'SENT') = (sent_at IS NOT NULL))
);
--> statement-breakpoint
CREATE INDEX delivery_due ON delivery (next_attempt_at) WHERE status = 'PENDING';
