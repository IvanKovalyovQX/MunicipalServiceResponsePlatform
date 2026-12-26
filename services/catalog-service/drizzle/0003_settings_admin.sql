-- A change of the settings of a city is recorded with the city as its entity.
ALTER TABLE catalog_audit_log DROP CONSTRAINT catalog_audit_log_entity_type_check;
--> statement-breakpoint
ALTER TABLE catalog_audit_log ADD CONSTRAINT catalog_audit_log_entity_type_check
  CHECK (entity_type IN ('CATEGORY', 'DEPARTMENT', 'SETTINGS'));
