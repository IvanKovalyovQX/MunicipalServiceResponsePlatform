-- In which the residents' site first shows a city. Present and imported cities keep Ukrainian.
ALTER TABLE city ADD COLUMN default_language text NOT NULL DEFAULT 'uk'
  CHECK (default_language IN ('uk', 'en'));
