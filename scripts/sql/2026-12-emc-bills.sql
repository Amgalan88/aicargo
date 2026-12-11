-- emc.aicargo.mn: группийн каргонуудад ачилтын тооцоо (2026-12-11). Зөвхөн ШИНЭ хүснэгт/багана. Push хийхээс ӨМНӨ.
-- Буцаах: DROP TABLE "EmcBill"; DROP TABLE "EmcDayClose"; ALTER TABLE "EmcSettings" DROP COLUMN "rateM3", DROP COLUMN "rateTon";
ALTER TABLE "EmcSettings" ADD COLUMN IF NOT EXISTS "rateM3" INTEGER;
ALTER TABLE "EmcSettings" ADD COLUMN IF NOT EXISTS "rateTon" INTEGER;
CREATE TABLE IF NOT EXISTS "EmcBill" (
  "id" SERIAL PRIMARY KEY,
  "cargoId" INTEGER NOT NULL,
  "targetCargoId" INTEGER NOT NULL,
  "date" TEXT NOT NULL,
  "volumeM3" DECIMAL(10,3),
  "weightTon" DECIMAL(10,3),
  "rateM3" INTEGER NOT NULL DEFAULT 0,
  "rateTon" INTEGER NOT NULL DEFAULT 0,
  "amountMnt" INTEGER NOT NULL,
  "note" TEXT,
  "ledgerPhotos" JSONB NOT NULL DEFAULT '[]',
  "goodsPhotos" JSONB NOT NULL DEFAULT '[]',
  "dueAt" TIMESTAMP(3) NOT NULL,
  "paidAt" TIMESTAMP(3),
  "paidBy" TEXT,
  "bylInvoiceId" INTEGER,
  "payUrl" TEXT,
  "payAmount" INTEGER,
  "payStartedAt" TIMESTAMP(3),
  "createdBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "EmcBill_bylInvoiceId_key" ON "EmcBill"("bylInvoiceId");
CREATE INDEX IF NOT EXISTS "EmcBill_cargoId_date_idx" ON "EmcBill"("cargoId", "date");
CREATE INDEX IF NOT EXISTS "EmcBill_targetCargoId_paidAt_idx" ON "EmcBill"("targetCargoId", "paidAt");
CREATE TABLE IF NOT EXISTS "EmcDayClose" (
  "id" SERIAL PRIMARY KEY,
  "cargoId" INTEGER NOT NULL,
  "date" TEXT NOT NULL,
  "noBill" JSONB NOT NULL DEFAULT '[]',
  "closedBy" TEXT,
  "closedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "EmcDayClose_cargoId_date_key" ON "EmcDayClose"("cargoId", "date");
ALTER TABLE "EmcBill" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "EmcDayClose" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "EmcBill" FROM anon, authenticated;
REVOKE ALL ON "EmcDayClose" FROM anon, authenticated;
REVOKE ALL ON SEQUENCE "EmcBill_id_seq" FROM anon, authenticated;
REVOKE ALL ON SEQUENCE "EmcDayClose_id_seq" FROM anon, authenticated;
