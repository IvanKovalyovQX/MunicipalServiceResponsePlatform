-- In `osm_import`, which backups leave out: no publication may come back after a restore.
CREATE TABLE osm_import.boundary_publication (
  city_id uuid PRIMARY KEY,
  id uuid NOT NULL UNIQUE,
  state text NOT NULL CHECK (state IN ('CONFIRMED', 'PUBLISHING', 'PUBLISHED', 'FAILED')),
  -- What the admin saw. Nothing else is published.
  draft_version integer NOT NULL,
  base text NOT NULL,
  release_id uuid NOT NULL,
  new_problems integer NOT NULL CHECK (new_problems >= 0),
  confirmed_by uuid NOT NULL,
  confirmed_at timestamptz NOT NULL,
  holder uuid,
  lease_until timestamptz,
  waiting_for_import boolean NOT NULL DEFAULT false,
  failure_code text,
  finished_at timestamptz,
  not_drawn integer
);
--> statement-breakpoint
-- One on the whole platform.
CREATE UNIQUE INDEX boundary_publication_running ON osm_import.boundary_publication ((true))
  WHERE state IN ('CONFIRMED', 'PUBLISHING');
--> statement-breakpoint
-- ADM-10. Apart from the other entries, because outlines are large and no list shows them.
CREATE TABLE boundary_log (
  id uuid PRIMARY KEY,
  actor_id uuid NOT NULL,
  city_id uuid NOT NULL,
  created_at timestamptz NOT NULL,
  old_value jsonb NOT NULL,
  new_value jsonb NOT NULL
);
--> statement-breakpoint
CREATE TRIGGER boundary_log_append_only
  BEFORE UPDATE OR DELETE OR TRUNCATE ON boundary_log
  FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();
