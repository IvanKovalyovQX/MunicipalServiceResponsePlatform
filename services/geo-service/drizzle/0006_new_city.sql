-- A city exists before its first map, whose publication writes the boundary.
ALTER TABLE city ALTER COLUMN boundary DROP NOT NULL;
--> statement-breakpoint
-- Added in the panel and never opened. Present cities are not.
ALTER TABLE city
  ADD COLUMN awaits_opening boolean NOT NULL DEFAULT false,
  ADD CONSTRAINT city_awaits_opening CHECK (NOT awaits_opening OR status = 'DISABLED');
