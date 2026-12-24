-- Written by the import. Empty until the city is imported again (map_release.data_version).
ALTER TABLE geo_object
  ADD COLUMN title jsonb CHECK (title ? 'uk' AND title ? 'en'),
  ADD COLUMN detail jsonb CHECK (detail ? 'uk' AND detail ? 'en'),
  ADD COLUMN title_kind text CHECK (title_kind IN ('OWN', 'GENERATED')),
  -- The same for every section of one street. Empty for everything else.
  ADD COLUMN street_key text,
  ADD COLUMN search_vector tsvector,
  ADD COLUMN house_numbers text[],
  ADD COLUMN sort_key text COLLATE "C",
  ADD COLUMN repetition integer;
--> statement-breakpoint
CREATE INDEX geo_object_search ON geo_object USING gin (search_vector) WHERE status = 'ACTIVE';
--> statement-breakpoint
CREATE INDEX geo_object_street ON geo_object (district_id, street_key, id)
  WHERE status = 'ACTIVE' AND street_key IS NOT NULL;
--> statement-breakpoint
ALTER TABLE district ADD COLUMN osm_id bigint;
--> statement-breakpoint
-- A hidden district keeps its name, and another one may take it.
DROP INDEX district_city_name;
--> statement-breakpoint
CREATE UNIQUE INDEX district_city_name ON district (city_id, (name ->> 'uk')) WHERE status = 'ACTIVE';
--> statement-breakpoint
ALTER TABLE map_release ADD COLUMN data_version integer NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE osm_import.district
  ADD COLUMN osm_id bigint,
  ADD COLUMN district_id uuid;
--> statement-breakpoint
-- `district_name` is no longer used: a district is joined by its ID, because its name can change.
ALTER TABLE osm_import.object
  ADD COLUMN street text,
  ADD COLUMN house_number text,
  ADD COLUMN name_en text,
  ADD COLUMN old_names text[],
  ADD COLUMN crossings jsonb,
  ADD COLUMN anchor geometry(Point, 4326),
  ADD COLUMN district_id uuid,
  -- Distance from an object without an address to the building that names it.
  ADD COLUMN near_metres float8,
  ADD COLUMN title jsonb,
  ADD COLUMN detail jsonb,
  ADD COLUMN title_kind text,
  ADD COLUMN street_key text,
  ADD COLUMN search_vector tsvector,
  ADD COLUMN house_numbers text[],
  ADD COLUMN sort_key text COLLATE "C",
  ADD COLUMN repetition integer;
