-- emc.aicargo.mn: ачааны төлбөрийг Byl (QPay)-ээр (2026-12-11). Зөвхөн шинэ багана. Push хийхээс ӨМНӨ.
-- Буцаах: ALTER TABLE "EmcParcel" DROP COLUMN "bylInvoiceId", DROP COLUMN "payUrl", DROP COLUMN "payAmount", DROP COLUMN "payStartedAt";
ALTER TABLE "EmcParcel" ADD COLUMN IF NOT EXISTS "bylInvoiceId" INTEGER;
ALTER TABLE "EmcParcel" ADD COLUMN IF NOT EXISTS "payUrl" TEXT;
ALTER TABLE "EmcParcel" ADD COLUMN IF NOT EXISTS "payAmount" INTEGER;
ALTER TABLE "EmcParcel" ADD COLUMN IF NOT EXISTS "payStartedAt" TIMESTAMP(3);
CREATE UNIQUE INDEX IF NOT EXISTS "EmcParcel_bylInvoiceId_key" ON "EmcParcel"("bylInvoiceId");
