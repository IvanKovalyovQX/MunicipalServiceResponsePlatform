-- An addition only. Answers whether a category has complaints, before catalog-service deletes it.
CREATE INDEX complaint_category ON complaint (category_id);
