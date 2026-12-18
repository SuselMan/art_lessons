CREATE TABLE "GrowthVisit" (
  "visitor" TEXT NOT NULL, "day" DATE NOT NULL, "event" TEXT NOT NULL,
  "source" TEXT NOT NULL, "campaign" TEXT NOT NULL, "post" TEXT NOT NULL,
  "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("visitor","day","event","source","campaign","post")
);
CREATE INDEX "GrowthVisit_day_idx" ON "GrowthVisit" ("day");
