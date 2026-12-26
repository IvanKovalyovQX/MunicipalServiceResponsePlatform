-- Admins manage the rejection reasons of a city.
-- The synchronisation, also that of the previous version, adds reasons without an ID.
ALTER TABLE rejection_reason ADD COLUMN id uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE;
--> statement-breakpoint
ALTER TABLE rejection_reason ADD COLUMN version integer NOT NULL DEFAULT 1;
--> statement-breakpoint
-- The event complaint.rejected.v1 allows no other code: a rejection would send no emails.
ALTER TABLE rejection_reason ADD CONSTRAINT rejection_reason_code_check
  CHECK (code ~ '^[A-Z0-9_]{1,64}$');
--> statement-breakpoint
ALTER TABLE catalog_audit_log DROP CONSTRAINT catalog_audit_log_entity_type_check;
--> statement-breakpoint
ALTER TABLE catalog_audit_log ADD CONSTRAINT catalog_audit_log_entity_type_check
  CHECK (entity_type IN ('CATEGORY', 'DEPARTMENT', 'SETTINGS', 'REJECTION_REASON'));
