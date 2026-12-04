// Хүргэлтийн үнэ: ачааны дүнгийн хувь, гэхдээ доод үнээс багагүй. Хэрэглэгчийн дэлгэц, сервер хоёулаа үүгээр бодно.
export interface DeliveryRate { deliveryFee: number | null; deliveryPct: number } // deliveryFee = доод үнэ ₮, null = хүргэлтгүй

export const deliveryFeeFor = (goodsMnt: number, r: DeliveryRate) => Math.max(r.deliveryFee ?? 0, Math.round(goodsMnt * r.deliveryPct / 100))
