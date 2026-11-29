-- Төлбөртэй карго нээх (2026-11-29): aicargo.mn-ээс шинэ карго ₮770,000 (QPay), эзэмшигчийн нэмэлт карго (QPay эсвэл данс).
-- Зөвхөн ШИНЭ хүснэгт нэмнэ — одоо байгаа хүснэгт, өгөгдөлд хүрэхгүй.
-- Буцаах: scripts/sql/2026-11-cargo-purchase-rollback.sql
CREATE TABLE IF NOT EXISTS "CargoPurchase" (
  "id" SERIAL PRIMARY KEY,
  "kind" TEXT NOT NULL,
  "method" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "amount" DECIMAL(12,2) NOT NULL,
  "slug" TEXT NOT NULL,
  "cargoName" TEXT NOT NULL,
  "adminName" TEXT,
  "phone" TEXT,
  "passwordHash" TEXT,
  "logoUrl" TEXT,
  "searchByPhone" BOOLEAN NOT NULL DEFAULT false,
  "notificationsEnabled" BOOLEAN NOT NULL DEFAULT false,
  "ownerUserId" INTEGER,
  "fromCargoId" INTEGER,
  "copySettings" BOOLEAN NOT NULL DEFAULT false,
  "secret" TEXT NOT NULL,
  "bylInvoiceId" INTEGER,
  "url" TEXT,
  "cargoId" INTEGER,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "paidAt" TIMESTAMP(3),
  "decidedById" INTEGER,
  "decidedByName" TEXT,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "CargoPurchase_bylInvoiceId_key" ON "CargoPurchase"("bylInvoiceId");
CREATE INDEX IF NOT EXISTS "CargoPurchase_status_expiresAt_idx" ON "CargoPurchase"("status", "expiresAt");
CREATE INDEX IF NOT EXISTS "CargoPurchase_slug_idx" ON "CargoPurchase"("slug");
CREATE INDEX IF NOT EXISTS "CargoPurchase_phone_idx" ON "CargoPurchase"("phone");
CREATE INDEX IF NOT EXISTS "CargoPurchase_ownerUserId_idx" ON "CargoPurchase"("ownerUserId");

-- Бусад хүснэгтийн адил: зөвхөн сервер (Prisma) хандана
ALTER TABLE "CargoPurchase" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "CargoPurchase" FROM anon, authenticated;
REVOKE ALL ON SEQUENCE "CargoPurchase_id_seq" FROM anon, authenticated;
