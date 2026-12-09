-- Эрээний 2 дахь агуулахын код (5-24), ачааны эх сурвалж (2026-12-09). Push хийхээс ӨМНӨ ажиллуулна.
-- Өмнө нь зөвхөн нэг код (9-24) байсан тул одоо байгаа ачаа 9-24-өөс.
-- Буцаах: ALTER TABLE "ErlianConfig" DROP COLUMN "code2"; ALTER TABLE "ErlianParcel" DROP COLUMN "source";
ALTER TABLE "ErlianConfig" ADD COLUMN IF NOT EXISTS "code2" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ErlianParcel" ADD COLUMN IF NOT EXISTS "source" TEXT;
UPDATE "ErlianParcel" SET "source" = '9-24' WHERE "source" IS NULL;
