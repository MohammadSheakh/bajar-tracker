-- Add per-list family sharing granularity (NONE | ALL | SELECTED) + explicit member grants
CREATE TYPE "ListFamilyShareScope" AS ENUM ('NONE', 'ALL', 'SELECTED');

ALTER TABLE "BajarList"
ADD COLUMN IF NOT EXISTS "familyShareScope" "ListFamilyShareScope" NOT NULL DEFAULT 'ALL';

CREATE TABLE "ListFamilyShare" (
    "listId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ListFamilyShare_pkey" PRIMARY KEY ("listId","userId")
);

CREATE INDEX "ListFamilyShare_userId_idx" ON "ListFamilyShare"("userId");

ALTER TABLE "ListFamilyShare" ADD CONSTRAINT "ListFamilyShare_listId_fkey"
    FOREIGN KEY ("listId") REFERENCES "BajarList"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ListFamilyShare" ADD CONSTRAINT "ListFamilyShare_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

