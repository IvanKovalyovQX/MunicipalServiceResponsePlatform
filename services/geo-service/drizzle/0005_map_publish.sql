-- The publication of a report that an admin confirmed. Nothing stored is changed or removed.
ALTER TABLE osm_import.map_update
  DROP CONSTRAINT map_update_state_check,
  ADD CONSTRAINT map_update_state_check CHECK (state IN (
    'QUEUED', 'PREPARING', 'READY', 'CONFIRMED', 'PUBLISHING', 'PUBLISHED', 'CANCELLED', 'FAILED')),
  ADD COLUMN confirmed_by uuid,
  ADD COLUMN confirmed_at timestamptz,
  -- Objects that would be hidden and districts that would disappear, for the open complaints.
  ADD COLUMN effects jsonb,
  ADD COLUMN not_drawn integer;
--> statement-breakpoint
DROP INDEX osm_import.map_update_running;
--> statement-breakpoint
-- One on the whole platform.
CREATE UNIQUE INDEX map_update_running ON osm_import.map_update ((true))
  WHERE state IN ('QUEUED', 'PREPARING', 'CONFIRMED', 'PUBLISHING');
--> statement-breakpoint
-- The name of the city in the import command, whose saved download a new version uses.
ALTER TABLE city ADD COLUMN osm_download_name text
  CONSTRAINT city_osm_download_name CHECK (osm_download_name ~ '^[a-z-]+$');
--> statement-breakpoint
UPDATE city SET osm_download_name = 'kyiv' WHERE id = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
--> statement-breakpoint
-- Set when the map was made from the data of an update from the panel.
ALTER TABLE map_release ADD COLUMN update_id uuid, ADD COLUMN data_date timestamptz;
