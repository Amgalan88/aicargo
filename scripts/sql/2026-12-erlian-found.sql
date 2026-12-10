-- Эрээн: «Эзэн олдсон» тэмдэг, зөвхөн харах код (aicargo.mn/nameless), аудит лог (2026-12-10). Push хийхээс ӨМНӨ.
-- Буцаах: DROP TABLE "ErlianLog"; ALTER TABLE "ErlianParcel" DROP COLUMN "foundAt", DROP COLUMN "foundBy";
--         ALTER TABLE "ErlianConfig" DROP COLUMN "viewCode";
ALTER TABLE "ErlianConfig" ADD COLUMN IF NOT EXISTS "viewCode" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ErlianParcel" ADD COLUMN IF NOT EXISTS "foundAt" TIMESTAMP(3);
ALTER TABLE "ErlianParcel" ADD COLUMN IF NOT EXISTS "foundBy" TEXT;
CREATE TABLE IF NOT EXISTS "ErlianLog" (
  "id" SERIAL PRIMARY KEY,
  "actor" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "trackCode" TEXT NOT NULL,
  "detail" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "ErlianLog_createdAt_idx" ON "ErlianLog"("createdAt");
CREATE INDEX IF NOT EXISTS "ErlianLog_trackCode_idx" ON "ErlianLog"("trackCode");
ALTER TABLE "ErlianLog" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "ErlianLog" FROM anon, authenticated;
REVOKE ALL ON SEQUENCE "ErlianLog_id_seq" FROM anon, authenticated;
-- Эзэмшигчийн хэлсэн харах код
UPDATE "ErlianConfig" SET "viewCode" = '888888' WHERE "id" = 1 AND "viewCode" = '';
