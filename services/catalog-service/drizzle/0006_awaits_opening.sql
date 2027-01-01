-- stage3-new-city-catalog: the city has a map and was never open. Only the panel sees its catalog.
-- No check against "published": an older version sets that one and does not know this column.
ALTER TABLE city ADD COLUMN awaits_opening boolean NOT NULL DEFAULT false;
