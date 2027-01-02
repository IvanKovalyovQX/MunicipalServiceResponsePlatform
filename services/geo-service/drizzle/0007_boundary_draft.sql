-- Changed outlines of districts, apart from the map that residents see.
CREATE TABLE boundary_draft (
  city_id uuid PRIMARY KEY REFERENCES city (id),
  version integer NOT NULL CHECK (version > 0),
  -- Empty after a discard. The row stays, so that a version is never used again.
  base text,
  saved_by uuid NOT NULL,
  saved_at timestamptz NOT NULL
);
--> statement-breakpoint
CREATE TABLE boundary_draft_district (
  city_id uuid NOT NULL REFERENCES boundary_draft (city_id),
  district_id uuid NOT NULL REFERENCES district (id),
  boundary geometry(MultiPolygon, 4326) NOT NULL,
  PRIMARY KEY (city_id, district_id)
);
