-- Add bidirectional family connection & invitation workflow
CREATE TYPE "FamilyInviteStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED');

CREATE TABLE "FamilyConnection" (
    "id" TEXT NOT NULL,
    "requesterId" TEXT NOT NULL,
    "addresseeId" TEXT NOT NULL,
    "status" "FamilyInviteStatus" NOT NULL DEFAULT 'PENDING',
    "respondedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FamilyConnection_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "FamilyConnection_addresseeId_status_idx" ON "FamilyConnection"("addresseeId", "status");
CREATE INDEX "FamilyConnection_requesterId_status_idx" ON "FamilyConnection"("requesterId", "status");
CREATE UNIQUE INDEX "FamilyConnection_requesterId_addresseeId_key" ON "FamilyConnection"("requesterId", "addresseeId");

ALTER TABLE "FamilyConnection" ADD CONSTRAINT "FamilyConnection_requesterId_fkey"
    FOREIGN KEY ("requesterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "FamilyConnection" ADD CONSTRAINT "FamilyConnection_addresseeId_fkey"
    FOREIGN KEY ("addresseeId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

