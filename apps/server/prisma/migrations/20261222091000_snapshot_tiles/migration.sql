CREATE TABLE "SnapshotTile" (
  "hash" TEXT PRIMARY KEY,
  "payload" BYTEA NOT NULL,
  "refs" INTEGER NOT NULL DEFAULT 0 CHECK ("refs" >= 0)
);

CREATE TABLE "SnapshotTileLink" (
  "snapshotId" TEXT NOT NULL REFERENCES "RoomLayerSnapshot"("id") ON DELETE CASCADE,
  "ordinal" INTEGER NOT NULL,
  "hash" TEXT NOT NULL REFERENCES "SnapshotTile"("hash"),
  PRIMARY KEY ("snapshotId", "ordinal")
);
CREATE INDEX "SnapshotTileLink_hash_idx" ON "SnapshotTileLink"("hash");

-- Reference counts and pixels change in the same transaction, including
-- cascading room deletion. Forks get independent links to immutable data.
CREATE FUNCTION snapshot_tile_refs() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE "SnapshotTile" SET refs = refs + 1 WHERE hash = NEW.hash;
    RETURN NEW;
  END IF;
  UPDATE "SnapshotTile" SET refs = refs - 1 WHERE hash = OLD.hash;
  DELETE FROM "SnapshotTile" WHERE hash = OLD.hash AND refs = 0;
  RETURN OLD;
END $$;
CREATE TRIGGER snapshot_tile_links AFTER INSERT OR DELETE ON "SnapshotTileLink"
FOR EACH ROW EXECUTE FUNCTION snapshot_tile_refs();

CREATE TABLE "AssignmentTileLink" (
  "folderId" TEXT NOT NULL,
  "layerId" TEXT NOT NULL,
  "seq" INTEGER NOT NULL,
  "ordinal" INTEGER NOT NULL,
  "hash" TEXT NOT NULL REFERENCES "SnapshotTile"("hash"),
  PRIMARY KEY ("folderId","layerId","seq","ordinal"),
  FOREIGN KEY ("folderId","layerId","seq") REFERENCES "AssignmentCanvasLayerCheckpoint"("folderId","layerId","seq") ON DELETE CASCADE
);
CREATE INDEX "AssignmentTileLink_hash_idx" ON "AssignmentTileLink"("hash");
CREATE TRIGGER assignment_tile_links AFTER INSERT OR DELETE ON "AssignmentTileLink"
FOR EACH ROW EXECUTE FUNCTION snapshot_tile_refs();
