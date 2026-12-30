-- Facts about complaints, built from events. No resident, staff member, text, number, category or
-- object (ANL-07). Empty columns wait for an event that has not arrived yet.
CREATE TABLE complaint_fact (
  complaint_id uuid PRIMARY KEY,
  city_id uuid NOT NULL,
  submitted_at timestamptz(3),
  first_district_id uuid,
  first_unit_id uuid,
  first_unit_version integer,
  state text CHECK (state IN ('OPEN', 'IN_PROGRESS', 'CLOSED', 'REJECTED')),
  -- Null while no department is known.
  unit_id uuid,
  district_id uuid NOT NULL,
  -- The version of the event that each value comes from. 0: none yet.
  state_version integer NOT NULL,
  place_version integer NOT NULL,
  -- Of the last reopening, 1 without any.
  reopened_version integer NOT NULL,
  overdue_version integer,
  is_overdue boolean NOT NULL,
  rejected_at timestamptz(3),
  rejected_unit_id uuid,
  rejected_district_id uuid
);

CREATE TABLE complaint_closing (
  complaint_id uuid NOT NULL REFERENCES complaint_fact,
  resolution_no integer NOT NULL,
  sla_started_at timestamptz(3),
  due_at timestamptz(3),
  closed_at timestamptz(3) NOT NULL,
  unit_id uuid,
  district_id uuid,
  reopened_at timestamptz(3),
  PRIMARY KEY (complaint_id, resolution_no)
);

CREATE TABLE history_state (
  completed_at timestamptz(3),
  last_read_at timestamptz(3)
);
-- It has one row.
CREATE UNIQUE INDEX history_state_one_row ON history_state ((true));
INSERT INTO history_state DEFAULT VALUES;

CREATE TABLE processed_event (
  event_id uuid PRIMARY KEY,
  processed_at timestamptz(3) NOT NULL
);
