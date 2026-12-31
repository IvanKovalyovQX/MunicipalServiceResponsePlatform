-- Above this share of overdue among active complaints a unit is over its threshold (ANL-04).
-- The default is the initial value of every unit, also of those that the previous version adds.
ALTER TABLE unit ADD COLUMN overdue_threshold_percent integer NOT NULL DEFAULT 20
  CONSTRAINT unit_overdue_threshold_percent_check
  CHECK (overdue_threshold_percent BETWEEN 1 AND 99);
