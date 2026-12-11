-- emc.aicargo.mn: каргоны «Бүгдийг төлөх» — олон тооцоог нэг QPay нэхэмжлэхээр (2026-12-12). Зөвхөн ШИНЭ хүснэгт.
-- Буцаах: DROP TABLE "EmcBillPay";
CREATE TABLE IF NOT EXISTS "EmcBillPay" (
  "id" SERIAL PRIMARY KEY,
  "targetCargoId" INTEGER NOT NULL,
  "bills" JSONB NOT NULL,
  "amountMnt" INTEGER NOT NULL,
  "bylInvoiceId" INTEGER,
  "url" TEXT,
  "paidAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "EmcBillPay_bylInvoiceId_key" ON "EmcBillPay"("bylInvoiceId");
CREATE INDEX IF NOT EXISTS "EmcBillPay_targetCargoId_createdAt_idx" ON "EmcBillPay"("targetCargoId", "createdAt");
ALTER TABLE "EmcBillPay" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "EmcBillPay" FROM anon, authenticated;
REVOKE ALL ON SEQUENCE "EmcBillPay_id_seq" FROM anon, authenticated;
