-- Сургалтын бүртгэл (2026-12-05). Зөвхөн ШИНЭ хүснэгт — одоо байгаа өгөгдөлд хүрэхгүй. Push хийхээс ӨМНӨ ажиллуулна.
-- Буцаах: DROP TABLE "TrainingSignup";
CREATE TABLE IF NOT EXISTS "TrainingSignup" (
  "id" SERIAL PRIMARY KEY,
  "event" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "amount" INTEGER NOT NULL,
  "secret" TEXT NOT NULL,
  "bylInvoiceId" INTEGER,
  "url" TEXT,
  "paidAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "TrainingSignup_bylInvoiceId_key" ON "TrainingSignup"("bylInvoiceId");
CREATE INDEX IF NOT EXISTS "TrainingSignup_event_status_idx" ON "TrainingSignup"("event", "status");
CREATE INDEX IF NOT EXISTS "TrainingSignup_phone_idx" ON "TrainingSignup"("phone");
ALTER TABLE "TrainingSignup" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "TrainingSignup" FROM anon, authenticated;
REVOKE ALL ON SEQUENCE "TrainingSignup_id_seq" FROM anon, authenticated;
