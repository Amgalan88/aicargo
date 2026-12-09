-- УБ-ын ажилтан TT сангийн ачааг олгох (2026-12-09). Зөвхөн шинэ багана нэмнэ. Push хийхээс ӨМНӨ ажиллуулна.
-- Буцаах: ALTER TABLE "ErlianConfig" DROP COLUMN "ubName", DROP COLUMN "ubCode";
--         ALTER TABLE "ErlianParcel" DROP COLUMN "handedAt", DROP COLUMN "handedPhone", DROP COLUMN "handedBy";
ALTER TABLE "ErlianConfig" ADD COLUMN IF NOT EXISTS "ubName" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ErlianConfig" ADD COLUMN IF NOT EXISTS "ubCode" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ErlianParcel" ADD COLUMN IF NOT EXISTS "handedAt" TIMESTAMP(3);
ALTER TABLE "ErlianParcel" ADD COLUMN IF NOT EXISTS "handedPhone" TEXT;
ALTER TABLE "ErlianParcel" ADD COLUMN IF NOT EXISTS "handedBy" TEXT;
