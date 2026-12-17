-- AlterTable
ALTER TABLE "AiModel" ADD COLUMN "specifications" JSONB;

-- CreateTable
CREATE TABLE "GenerationJob" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "extensionId" TEXT NOT NULL,
    "aiModelTechnicalId" TEXT NOT NULL,
    "aiModelName" TEXT NOT NULL,
    "modality" TEXT NOT NULL,
    "executionMode" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "progress" JSONB,
    "prompt" TEXT,
    "outputFormat" TEXT,
    "outputCount" INTEGER NOT NULL DEFAULT 1,
    "inputSlots" JSONB NOT NULL DEFAULT [],
    "targetRepositoryId" TEXT,
    "parameters" JSONB,
    "providerJobId" TEXT,
    "providerState" JSONB,
    "nextPollDate" DATETIME,
    "pollAttempts" INTEGER NOT NULL DEFAULT 0,
    "outputAssets" JSONB NOT NULL DEFAULT [],
    "usage" JSONB,
    "error" JSONB,
    "creationDate" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updateDate" DATETIME NOT NULL,
    "startDate" DATETIME,
    "completionDate" DATETIME
);

-- CreateIndex
CREATE INDEX "GenerationJob_status_idx" ON "GenerationJob"("status");

-- CreateIndex
CREATE INDEX "GenerationJob_extensionId_idx" ON "GenerationJob"("extensionId");

-- CreateIndex
CREATE INDEX "GenerationJob_creationDate_idx" ON "GenerationJob"("creationDate");

-- CreateIndex
CREATE INDEX "GenerationJob_updateDate_idx" ON "GenerationJob"("updateDate");

-- CreateIndex
CREATE INDEX "GenerationJob_status_nextPollDate_idx" ON "GenerationJob"("status", "nextPollDate");
