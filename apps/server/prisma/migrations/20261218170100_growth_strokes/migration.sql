-- Avoid scanning stroke payloads for date-bounded activity reports.
CREATE INDEX CONCURRENTLY IF NOT EXISTS "Operation_growth_strokes_idx"
ON "Operation" ("createdAt") INCLUDE ("userId", "roomId", "tool")
WHERE type = 'stroke';
