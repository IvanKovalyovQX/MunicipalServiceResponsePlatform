-- An admin names the version that they saw, and a stale one is refused.
ALTER TABLE department ADD COLUMN version integer NOT NULL DEFAULT 1;
--> statement-breakpoint
-- A deleted department keeps its row and its units: staff and complaints refer to them. Set
-- together with the status DISABLED, which the previous version of the service understands.
ALTER TABLE department ADD COLUMN deleted_at timestamptz;
--> statement-breakpoint
ALTER TABLE catalog_audit_log DROP CONSTRAINT catalog_audit_log_entity_type_check;
--> statement-breakpoint
ALTER TABLE catalog_audit_log ADD CONSTRAINT catalog_audit_log_entity_type_check
  CHECK (entity_type IN ('CATEGORY', 'DEPARTMENT'));
