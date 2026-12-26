-- An admin names the version that they saw, and a stale one is refused.
ALTER TABLE category ADD COLUMN version integer NOT NULL DEFAULT 1;
--> statement-breakpoint
-- Empty for an enabled category, and for one that was disabled by hand.
ALTER TABLE category ADD COLUMN disabled_at timestamptz;
--> statement-breakpoint
CREATE TABLE catalog_audit_log (
  id uuid PRIMARY KEY,
  actor_id uuid NOT NULL,
  city_id uuid NOT NULL,
  entity_type text NOT NULL CHECK (entity_type IN ('CATEGORY')),
  -- No reference: the record stays when the category is deleted.
  entity_id uuid NOT NULL,
  action text NOT NULL,
  -- Empty for an addition.
  old_value jsonb,
  -- Empty for a deletion.
  new_value jsonb,
  created_at timestamptz NOT NULL
);
--> statement-breakpoint
CREATE FUNCTION refuse_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only', TG_TABLE_NAME;
END $$;
--> statement-breakpoint
CREATE TRIGGER catalog_audit_log_append_only
  BEFORE UPDATE OR DELETE OR TRUNCATE ON catalog_audit_log
  FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();
