-- When a job of this file was last started. It stays when the job is given up or the file removed,
-- so accounts take turns however a job ends.
ALTER TABLE media ADD COLUMN last_claimed_at timestamptz;

-- Accounts deleted in the last minutes, as hashes: a request under way must not store them again.
CREATE TABLE erased_owner (
  owner_hash text PRIMARY KEY,
  erased_at timestamptz NOT NULL
);
