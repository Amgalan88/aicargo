-- emc.aicargo.mn: харилцагчийн footer-ийн Facebook, WeChat QR (2026-12-11). Зөвхөн ШИНЭ хүснэгт. Push хийхээс ӨМНӨ.
-- Буцаах: DROP TABLE "EmcSettings";
CREATE TABLE IF NOT EXISTS "EmcSettings" (
  "cargoId" INTEGER PRIMARY KEY,
  "facebookUrl" TEXT,
  "wechatQrUrl" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE "EmcSettings" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "EmcSettings" FROM anon, authenticated;
