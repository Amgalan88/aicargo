-- Эрээний агуулахын хайлт, TT каргоны эзэнгүй ачааны сан (2026-12-09). Зөвхөн ШИНЭ хүснэгт. Push хийхээс ӨМНӨ ажиллуулна.
-- Буцаах: DROP TABLE "ErlianParcel"; DROP TABLE "ErlianConfig";
CREATE TABLE IF NOT EXISTS "ErlianConfig" (
  "id" INTEGER PRIMARY KEY DEFAULT 1,
  "code" TEXT NOT NULL DEFAULT '',
  "ttName" TEXT NOT NULL DEFAULT 'TT карго',
  "ttPhone" TEXT NOT NULL DEFAULT '',
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS "ErlianParcel" (
  "id" SERIAL PRIMARY KEY,
  "trackCode" TEXT NOT NULL,
  "phone" TEXT,
  "imageUrl" TEXT NOT NULL,
  "priceMnt" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "ErlianParcel_trackCode_key" ON "ErlianParcel"("trackCode");
ALTER TABLE "ErlianConfig" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ErlianParcel" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "ErlianConfig" FROM anon, authenticated;
REVOKE ALL ON "ErlianParcel" FROM anon, authenticated;
REVOKE ALL ON SEQUENCE "ErlianParcel_id_seq" FROM anon, authenticated;
