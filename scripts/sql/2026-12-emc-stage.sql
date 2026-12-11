-- emc.aicargo.mn: замд яваа машины гаалийн дэд төлөв (2026-12-11). Зөвхөн шинэ багана. Push хийхээс ӨМНӨ.
-- Буцаах: ALTER TABLE "EmcTruck" DROP COLUMN "stage", DROP COLUMN "stageAt";
ALTER TABLE "EmcTruck" ADD COLUMN IF NOT EXISTS "stage" TEXT;
ALTER TABLE "EmcTruck" ADD COLUMN IF NOT EXISTS "stageAt" TIMESTAMP(3);
