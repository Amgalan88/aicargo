-- Хэрэглэгч ачааны төлбөрөө QPay-ээр төлөх (2026-12-04).
-- Зөвхөн ШИНЭ хүснэгт нэмнэ — одоо байгаа хүснэгт, өгөгдөлд хүрэхгүй. Push хийхээс ӨМНӨ ажиллуулна.
-- Буцаах: DROP TABLE "CustomerPayment", "CustomerPaySettings";  (төлбөрийн түүх устана)
CREATE TABLE IF NOT EXISTS "CustomerPaySettings" (
  "cargoId" INTEGER PRIMARY KEY,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "deliveryFee" INTEGER,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS "CustomerPayment" (
  "id" SERIAL PRIMARY KEY,
  "cargoId" INTEGER NOT NULL,
  "userId" INTEGER NOT NULL,
  "userName" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "items" JSONB NOT NULL,
  "expectedNet" JSONB NOT NULL,
  "goodsMnt" INTEGER NOT NULL,
  "deliveryMnt" INTEGER NOT NULL DEFAULT 0,
  "amount" INTEGER NOT NULL,
  "address" TEXT,
  "bylInvoiceId" INTEGER,
  "url" TEXT,
  "note" TEXT,
  "paidAt" TIMESTAMP(3),
  "decidedAt" TIMESTAMP(3),
  "decidedByName" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "CustomerPayment_bylInvoiceId_key" ON "CustomerPayment"("bylInvoiceId");
CREATE INDEX IF NOT EXISTS "CustomerPayment_cargoId_status_idx" ON "CustomerPayment"("cargoId", "status");
CREATE INDEX IF NOT EXISTS "CustomerPayment_userId_createdAt_idx" ON "CustomerPayment"("userId", "createdAt");

-- Бусад хүснэгтийн адил: зөвхөн сервер (Prisma) хандана
ALTER TABLE "CustomerPaySettings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CustomerPayment" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "CustomerPaySettings", "CustomerPayment" FROM anon, authenticated;
REVOKE ALL ON SEQUENCE "CustomerPayment_id_seq" FROM anon, authenticated;

-- Хүргэлтийн үнэ ачааны дүнгийн хувиар (deliveryFee нь доод үнэ болно)
ALTER TABLE "CustomerPaySettings" ADD COLUMN IF NOT EXISTS "deliveryPct" INTEGER NOT NULL DEFAULT 0;
