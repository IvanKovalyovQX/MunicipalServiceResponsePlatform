-- An addition only. What the job of overdue complaints looks for; it repeats this condition word
-- for word. The flag itself is never set here: that belongs to the domain, the log and the outbox.
CREATE INDEX complaint_overdue ON complaint (due_at, id)
  WHERE status IN ('OPEN', 'IN_PROGRESS') AND NOT is_priority;
