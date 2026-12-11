-- emc.aicargo.mn: тооцоог тонн биш кг-аар (2026-12-11). Шинэ багана нэмж, одоо байгаа утгыг хувиргана
-- (0.01 т → 10 кг, ₮825,000/т → ₮825/кг). Хуучин weightTon / rateTon баганууд DB-д хэвээр (код ашиглахгүй).
-- Буцаах: ALTER TABLE "EmcBill" DROP COLUMN "weightKg", DROP COLUMN "rateKg"; ALTER TABLE "EmcSettings" DROP COLUMN "rateKg";
ALTER TABLE "EmcBill" ADD COLUMN IF NOT EXISTS "weightKg" DECIMAL(10,2);
ALTER TABLE "EmcBill" ADD COLUMN IF NOT EXISTS "rateKg" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "EmcSettings" ADD COLUMN IF NOT EXISTS "rateKg" INTEGER;
UPDATE "EmcBill" SET "weightKg" = "weightTon" * 1000 WHERE "weightTon" IS NOT NULL AND "weightKg" IS NULL;
UPDATE "EmcBill" SET "rateKg" = ROUND("rateTon" / 1000.0) WHERE "rateTon" > 0 AND "rateKg" = 0;
UPDATE "EmcSettings" SET "rateKg" = ROUND("rateTon" / 1000.0) WHERE "rateTon" IS NOT NULL AND "rateKg" IS NULL;
