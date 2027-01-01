-- Where the map data of a city comes from in OpenStreetMap. Empty for a city without a source.
ALTER TABLE city
  ADD COLUMN osm_relation_id bigint,
  ADD COLUMN osm_district_level integer,
  ADD CONSTRAINT city_osm_source CHECK (
    (osm_relation_id IS NULL) = (osm_district_level IS NULL)
    AND osm_relation_id > 0 AND osm_district_level > 0);
--> statement-breakpoint
-- Kyiv. On a new installation the first import writes them instead.
UPDATE city SET osm_relation_id = 421866, osm_district_level = 10
WHERE id = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
--> statement-breakpoint
-- The update from the panel that the staged rows belong to. Any other import leaves it empty.
ALTER TABLE osm_import.district ADD COLUMN update_id uuid;
--> statement-breakpoint
ALTER TABLE osm_import.object ADD COLUMN update_id uuid;
--> statement-breakpoint
-- In `osm_import`, which backups leave out: an update must not come back without its data.
CREATE TABLE osm_import.map_update (
  city_id uuid PRIMARY KEY,
  id uuid NOT NULL UNIQUE,
  state text NOT NULL CHECK (state IN ('QUEUED', 'PREPARING', 'READY', 'CANCELLED', 'FAILED')),
  started_by uuid NOT NULL,
  started_at timestamptz NOT NULL,
  finished_at timestamptz,
  holder uuid,
  lease_until timestamptz,
  waiting_for_import boolean NOT NULL DEFAULT false,
  failure_code text,
  failure_districts jsonb,
  report jsonb,
  release_id uuid,
  data_version integer
);
--> statement-breakpoint
-- One on the whole platform.
CREATE UNIQUE INDEX map_update_running ON osm_import.map_update ((true))
  WHERE state IN ('QUEUED', 'PREPARING');
--> statement-breakpoint
-- The last sign of life of the import process.
CREATE TABLE osm_import.map_update_process (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  seen_at timestamptz NOT NULL
);
