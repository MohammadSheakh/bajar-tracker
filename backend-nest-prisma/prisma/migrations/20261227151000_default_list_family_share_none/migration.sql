-- Default list family sharing to NONE (unchecked initially; owner opts in per list)
ALTER TABLE "BajarList" ALTER COLUMN "familyShareScope" SET DEFAULT 'NONE';
UPDATE "BajarList" SET "familyShareScope" = 'NONE' WHERE "familyShareScope" = 'ALL';

