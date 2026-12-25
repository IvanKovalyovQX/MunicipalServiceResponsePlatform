-- Grows with every change of a person's access, so that other services can tell an old
-- access from a new one in whatever order they learn about them.
ALTER TABLE staff ADD COLUMN revision integer NOT NULL DEFAULT 1 CHECK (revision > 0);
