-- emc.aicargo.mn: том багц ачаа, машин (2026-12-10). Зөвхөн ШИНЭ хүснэгт — бусад каргод хүрэхгүй. Push хийхээс ӨМНӨ.
-- Буцаах: DROP TABLE "EmcParcel"; DROP TABLE "EmcTruck";
CREATE TABLE IF NOT EXISTS "EmcParcel" (
  "id" SERIAL PRIMARY KEY,
  "cargoId" INTEGER NOT NULL,
  "seq" INTEGER NOT NULL,
  "userId" INTEGER NOT NULL,
  "description" TEXT,
  "photos" JSONB NOT NULL DEFAULT '[]',
  "weightKg" DECIMAL(10,2),
  "volumeM3" DECIMAL(10,3),
  "priceMnt" INTEGER NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'RECEIVED',
  "truckId" INTEGER,
  "paidAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "EmcParcel_cargoId_seq_key" ON "EmcParcel"("cargoId", "seq");
CREATE INDEX IF NOT EXISTS "EmcParcel_cargoId_status_idx" ON "EmcParcel"("cargoId", "status");
CREATE INDEX IF NOT EXISTS "EmcParcel_userId_idx" ON "EmcParcel"("userId");
CREATE INDEX IF NOT EXISTS "EmcParcel_truckId_idx" ON "EmcParcel"("truckId");
CREATE TABLE IF NOT EXISTS "EmcTruck" (
  "id" SERIAL PRIMARY KEY,
  "cargoId" INTEGER NOT NULL,
  "name" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'LOADED',
  "loadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "arrivedAt" TIMESTAMP(3)
);
CREATE INDEX IF NOT EXISTS "EmcTruck_cargoId_status_idx" ON "EmcTruck"("cargoId", "status");
ALTER TABLE "EmcParcel" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "EmcTruck" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "EmcParcel" FROM anon, authenticated;
REVOKE ALL ON "EmcTruck" FROM anon, authenticated;
REVOKE ALL ON SEQUENCE "EmcParcel_id_seq" FROM anon, authenticated;
REVOKE ALL ON SEQUENCE "EmcTruck_id_seq" FROM anon, authenticated;
