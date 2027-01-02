-- ADM-04. An admin asked that the edited district follows OpenStreetMap again. Counts only while it
-- is later than `manually_edited_at`, so a new border ends the request.
ALTER TABLE district ADD COLUMN follow_requested_at timestamptz;
