// Клиент талд ч ашиглагдана (lib/emc.ts нь сервер — prisma импортолдог)
export const EMC_SLUG = 'emc'

// Замд яваа машины гаалийн дэд төлөв (админ гараар солино) — дарааллаар
export const EMC_STAGES = ['CN_CUSTOMS', 'MN_CUSTOMS', 'CLEARED'] as const
export type EmcStage = (typeof EMC_STAGES)[number]
export const EMC_STAGE_LABEL: Record<EmcStage, string> = { CN_CUSTOMS: 'Хятадын гааль', MN_CUSTOMS: 'Монголын гааль', CLEARED: 'Гаалиас гарсан' }
export const isEmcStage = (v: unknown): v is EmcStage => EMC_STAGES.includes(v as EmcStage)
