-- Хүргэлт: том ачааны үнэ гараар, гарах цагууд (2026-12-04). Хоосон багана нэмнэ, өгөгдөлд хүрэхгүй. Push хийхээс ӨМНӨ ажиллуулна.
SET LOCAL lock_timeout = '5s';
ALTER TABLE "Shipment" ADD COLUMN IF NOT EXISTS "deliveryFee" INTEGER;
ALTER TABLE "CustomerPaySettings" ADD COLUMN IF NOT EXISTS "deliveryTimes" TEXT NOT NULL DEFAULT '';
ALTER TABLE "CustomerPayment" ADD COLUMN IF NOT EXISTS "departAt" TIMESTAMP(3);
