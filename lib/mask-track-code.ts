// «Эзэнгүй ачаа» жагсаалтад трак кодыг бүтнээр нь харуулбал хэн ч хуулж аваад өөр дээрээ
// бүртгэж, бусдын ачааг авчихдаг байв. Эхний үсэг (JT, SF…) + 4 тэмдэгт, сүүлийн 4-ийг
// үлдээж, дундыг нууна — эзэн нь танина, бусад нь таах боломжгүй (дор хаяж 5 тэмдэгт нуугдана).
const MIN_HIDDEN = 5

export function maskTrackCode(code: string): string {
  const keepEnd = code.length >= 10 ? 4 : code.length >= 8 ? 3 : 2
  const lead = code.match(/^[A-Z]{1,3}/)?.[0] ?? ''
  const head = Math.max(0, Math.min(lead.length + 4, code.length - keepEnd - MIN_HIDDEN))
  const hidden = code.length - head - keepEnd
  return code.slice(0, head) + '•'.repeat(Math.max(4, hidden)) + code.slice(-keepEnd)
}
