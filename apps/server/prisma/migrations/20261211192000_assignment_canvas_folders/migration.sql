ALTER TABLE "Assignment" ADD COLUMN "canvasFolders" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "AssignmentCanvasFolder" (
    "id" TEXT NOT NULL,
    "assignmentId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nextSeq" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AssignmentCanvasFolder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssignmentCanvasOperation" (
    "id" TEXT NOT NULL,
    "folderId" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "userId" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AssignmentCanvasOperation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssignmentCanvasLayerCheckpoint" (
    "folderId" TEXT NOT NULL,
    "layerId" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "hash" TEXT NOT NULL,
    "verification" TEXT NOT NULL DEFAULT 'unverified',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AssignmentCanvasLayerCheckpoint_pkey" PRIMARY KEY ("folderId","layerId","seq")
);

-- CreateTable
CREATE TABLE "AssignmentCanvasStructure" (
    "folderId" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "state" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AssignmentCanvasStructure_pkey" PRIMARY KEY ("folderId")
);

-- CreateIndex
CREATE UNIQUE INDEX "AssignmentCanvasFolder_assignmentId_ownerId_key" ON "AssignmentCanvasFolder"("assignmentId", "ownerId");

-- CreateIndex
CREATE UNIQUE INDEX "AssignmentCanvasOperation_folderId_seq_key" ON "AssignmentCanvasOperation"("folderId", "seq");

-- AddForeignKey
ALTER TABLE "AssignmentCanvasFolder" ADD CONSTRAINT "AssignmentCanvasFolder_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "Assignment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssignmentCanvasOperation" ADD CONSTRAINT "AssignmentCanvasOperation_folderId_fkey" FOREIGN KEY ("folderId") REFERENCES "AssignmentCanvasFolder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssignmentCanvasLayerCheckpoint" ADD CONSTRAINT "AssignmentCanvasLayerCheckpoint_folderId_fkey" FOREIGN KEY ("folderId") REFERENCES "AssignmentCanvasFolder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssignmentCanvasStructure" ADD CONSTRAINT "AssignmentCanvasStructure_folderId_fkey" FOREIGN KEY ("folderId") REFERENCES "AssignmentCanvasFolder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

