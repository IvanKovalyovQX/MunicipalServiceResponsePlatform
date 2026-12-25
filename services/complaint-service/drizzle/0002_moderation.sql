-- Additions only. Nothing is converted: every complaint is still waiting for moderation, and
-- closings made before this have no stored end of the time for reopening (DF-10).
ALTER TABLE complaint
  ADD COLUMN moderation_version integer NOT NULL DEFAULT 0,
  ADD COLUMN reopen_until timestamptz(3);

-- What waits for a decision, oldest first.
CREATE INDEX complaint_moderation ON complaint (city_id, created_at, id)
  WHERE moderation_status = 'PENDING' AND status <> 'REJECTED';
