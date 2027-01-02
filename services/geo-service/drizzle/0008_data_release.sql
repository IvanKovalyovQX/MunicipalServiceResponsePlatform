-- Set when only borders changed: the release whose data this one shows. Empty means its own.
ALTER TABLE map_release ADD COLUMN data_release_id uuid;
