-- One row: when the first synchronisation succeeded. Until then the service is not ready.
CREATE TABLE catalog_state (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  first_synced_at timestamptz
);
--> statement-breakpoint
INSERT INTO catalog_state DEFAULT VALUES;
--> statement-breakpoint
-- Copies of what geo-service publishes, with only what the catalog needs.
CREATE TABLE city (
  id uuid PRIMARY KEY,
  published boolean NOT NULL,
  -- The first complete reading of its districts. Without it nothing is known about its units.
  synced_at timestamptz,
  initial_data_at timestamptz
);
--> statement-breakpoint
CREATE TABLE district (
  id uuid PRIMARY KEY,
  city_id uuid NOT NULL REFERENCES city (id),
  name jsonb NOT NULL,
  active boolean NOT NULL,
  initial_routes_at timestamptz
);
--> statement-breakpoint
CREATE INDEX district_city ON district (city_id);
--> statement-breakpoint
CREATE TABLE department (
  id uuid PRIMARY KEY,
  city_id uuid NOT NULL REFERENCES city (id),
  code text NOT NULL,
  position integer NOT NULL,
  name jsonb NOT NULL,
  status text NOT NULL CHECK (status IN ('ENABLED', 'DISABLED')),
  UNIQUE (city_id, code)
);
--> statement-breakpoint
CREATE TABLE category (
  id uuid PRIMARY KEY,
  city_id uuid NOT NULL REFERENCES city (id),
  code text NOT NULL,
  position integer NOT NULL,
  department_id uuid NOT NULL REFERENCES department (id),
  name jsonb NOT NULL,
  examples jsonb NOT NULL,
  status text NOT NULL CHECK (status IN ('ENABLED', 'DISABLED')),
  UNIQUE (city_id, code)
);
--> statement-breakpoint
-- Never deleted: staff and complaints refer to it. Active while its city and district are.
CREATE TABLE unit (
  id uuid PRIMARY KEY,
  department_id uuid NOT NULL REFERENCES department (id),
  district_id uuid NOT NULL REFERENCES district (id),
  UNIQUE (department_id, district_id)
);
--> statement-breakpoint
CREATE INDEX unit_district ON unit (district_id);
--> statement-breakpoint
CREATE TABLE routing_rule (
  category_id uuid NOT NULL REFERENCES category (id),
  district_id uuid NOT NULL REFERENCES district (id),
  unit_id uuid NOT NULL REFERENCES unit (id),
  PRIMARY KEY (category_id, district_id)
);
--> statement-breakpoint
CREATE TABLE setting (
  city_id uuid NOT NULL REFERENCES city (id),
  key text NOT NULL CHECK (key IN (
    'resolution_hours', 'reopen_window_hours', 'complaints_per_day',
    'max_photos', 'max_photo_bytes', 'max_videos', 'max_video_bytes'
  )),
  value integer NOT NULL CHECK (value >= 0),
  -- Empty for initial values.
  updated_by uuid,
  updated_at timestamptz NOT NULL,
  PRIMARY KEY (city_id, key)
);
--> statement-breakpoint
CREATE TABLE rejection_reason (
  city_id uuid NOT NULL REFERENCES city (id),
  code text NOT NULL,
  position integer NOT NULL,
  name jsonb NOT NULL,
  status text NOT NULL CHECK (status IN ('ENABLED', 'DISABLED')),
  PRIMARY KEY (city_id, code)
);
