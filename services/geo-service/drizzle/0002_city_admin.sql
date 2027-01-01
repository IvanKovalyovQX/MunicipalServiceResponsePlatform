-- An admin names the version that they saw, and a stale one is refused.
ALTER TABLE city ADD COLUMN version integer NOT NULL DEFAULT 1;
--> statement-breakpoint
CREATE TABLE geo_audit_log (
  id uuid PRIMARY KEY,
  actor_id uuid NOT NULL,
  city_id uuid NOT NULL,
  entity_type text NOT NULL CHECK (entity_type IN ('CITY')),
  entity_id uuid NOT NULL,
  action text NOT NULL,
  old_value jsonb,
  new_value jsonb,
  created_at timestamptz NOT NULL
);
--> statement-breakpoint
CREATE FUNCTION refuse_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only', TG_TABLE_NAME;
END $$;
--> statement-breakpoint
CREATE TRIGGER geo_audit_log_append_only
  BEFORE UPDATE OR DELETE OR TRUNCATE ON geo_audit_log
  FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();
