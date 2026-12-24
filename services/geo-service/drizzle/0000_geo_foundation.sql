CREATE EXTENSION IF NOT EXISTS postgis;
--> statement-breakpoint
CREATE TABLE city (
  id uuid PRIMARY KEY,
  name jsonb NOT NULL CHECK (name ? 'uk' AND name ? 'en'),
  timezone text NOT NULL,
  boundary geometry(MultiPolygon, 4326) NOT NULL,
  status text NOT NULL CHECK (status IN ('ACTIVE', 'DISABLED'))
);
--> statement-breakpoint
CREATE TABLE district (
  id uuid PRIMARY KEY,
  city_id uuid NOT NULL REFERENCES city (id),
  name jsonb NOT NULL CHECK (name ? 'uk' AND name ? 'en'),
  boundary geometry(MultiPolygon, 4326) NOT NULL,
  version integer NOT NULL DEFAULT 1,
  status text NOT NULL CHECK (status IN ('ACTIVE', 'HIDDEN')),
  -- Set by the admin panel. The import never overwrites a row that has it.
  manually_edited_at timestamptz
);
--> statement-breakpoint
CREATE UNIQUE INDEX district_city_name ON district (city_id, (name ->> 'uk'));
--> statement-breakpoint
CREATE TABLE geo_object (
  id uuid PRIMARY KEY,
  city_id uuid NOT NULL REFERENCES city (id),
  district_id uuid NOT NULL REFERENCES district (id),
  type text NOT NULL CHECK (type IN ('BUILDING', 'STREET_SEGMENT', 'AREA')),
  address text,
  geometry geometry(MultiPolygon, 4326) NOT NULL,
  status text NOT NULL CHECK (status IN ('ACTIVE', 'HIDDEN')),
  manually_edited_at timestamptz
);
--> statement-breakpoint
CREATE INDEX geo_object_geometry ON geo_object USING gist (geometry);
--> statement-breakpoint
CREATE INDEX geo_object_district ON geo_object (district_id, type) WHERE status = 'ACTIVE';
--> statement-breakpoint
CREATE INDEX geo_object_city ON geo_object (city_id);
--> statement-breakpoint
-- Not unique by OSM ID: one street way produces several segments.
CREATE TABLE geo_object_source (
  object_id uuid PRIMARY KEY REFERENCES geo_object (id),
  osm_type text NOT NULL CHECK (osm_type IN ('node', 'way', 'relation')),
  osm_id bigint NOT NULL,
  imported_at timestamptz NOT NULL
);
--> statement-breakpoint
CREATE INDEX geo_object_source_osm ON geo_object_source (osm_type, osm_id);
--> statement-breakpoint
-- A published set of tile archives. The newest one per city is served.
CREATE TABLE map_release (
  id uuid PRIMARY KEY,
  city_id uuid NOT NULL REFERENCES city (id),
  published_at timestamptz NOT NULL
);
--> statement-breakpoint
CREATE INDEX map_release_city ON map_release (city_id, published_at DESC);
--> statement-breakpoint
-- Staging area of tools/osm-import. A city's rows are replaced on every import.
CREATE SCHEMA osm_import;
--> statement-breakpoint
CREATE TABLE osm_import.district (
  city_id uuid NOT NULL,
  name jsonb NOT NULL,
  boundary geometry(MultiPolygon, 4326) NOT NULL
);
--> statement-breakpoint
CREATE TABLE osm_import.object (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  city_id uuid NOT NULL,
  type text NOT NULL,
  osm_type text NOT NULL,
  osm_id bigint NOT NULL,
  address text,
  geometry geometry(MultiPolygon, 4326) NOT NULL,
  district_name text,
  object_id uuid
);
--> statement-breakpoint
CREATE INDEX import_object_geometry ON osm_import.object USING gist (geometry);
--> statement-breakpoint
CREATE INDEX import_object_osm ON osm_import.object (city_id, osm_type, osm_id);
