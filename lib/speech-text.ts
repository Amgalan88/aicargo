// Хариуг дуугаар уншуулахын өмнө тоог монгол үгээр бичнэ — дуу гаргагч тоог буруу, гацаж уншдаг.
//  утас   88110022      → «наян найм, арван нэг, тэг тэг, хорин хоёр» (хоёр хоёроор)
//  мөнгө  ₮5,000 / 5000₮ → «таван мянган төгрөг»
//  трак   YT7520118834712 → «YT, төгсгөл нь дөчин долоо, арван хоёр» (урт кодыг бүтнээр нь уншихгүй)
//  бусад тоо 2500       → «хоёр мянга таван зуу»

const UNIT = ['тэг', 'нэг', 'хоёр', 'гурав', 'дөрөв', 'тав', 'зургаа', 'долоо', 'найм', 'ес']
const TENS = ['', 'арав', 'хорь', 'гуч', 'дөч', 'тавь', 'жар', 'дал', 'ная', 'ер']
// Дараа нь өөр үг (мянга, төгрөг…) ирэхэд хэрэглэгдэх хэлбэр
const ATTR: Record<string, string> = {
  нэг: 'нэг', хоёр: 'хоёр', гурав: 'гурван', дөрөв: 'дөрвөн', тав: 'таван', зургаа: 'зургаан', долоо: 'долоон', найм: 'найман', ес: 'есөн',
  арав: 'арван', хорь: 'хорин', гуч: 'гучин', дөч: 'дөчин', тавь: 'тавин', жар: 'жаран', дал: 'далан', ная: 'наян', ер: 'ерэн',
  зуу: 'зуун', мянга: 'мянган', сая: 'сая', тэг: 'тэг',
}
const attrLast = (words: string[]) => (words.length ? [...words.slice(0, -1), ATTR[words[words.length - 1]] ?? words[words.length - 1]] : words)

// 0–999
function under1000(n: number): string[] {
  const out: string[] = []
  const h = Math.floor(n / 100), t = Math.floor((n % 100) / 10), u = n % 10
  if (h) out.push(h === 1 ? 'нэг' : ATTR[UNIT[h]], t || u ? 'зуун' : 'зуу')
  if (t) out.push(u ? ATTR[TENS[t]] : TENS[t])
  if (u) out.push(UNIT[u])
  return out
}

/** Бүхэл тоог монгол үгээр. attributive — дараа нь нэр үг ирэх (жш «таван мянган төгрөг») */
export function numberWords(n: number, attributive = false): string {
  n = Math.floor(Math.abs(n))
  if (n === 0) return 'тэг'
  if (n >= 1e12) return String(n)
  const parts: string[] = []
  const groups: [number, string][] = [[1e9, 'тэрбум'], [1e6, 'сая'], [1e3, 'мянга']]
  let rest = n
  for (const [size, name] of groups) {
    const g = Math.floor(rest / size)
    if (g) { parts.push(...attrLast(under1000(g)), name); rest %= size }
  }
  if (rest) parts.push(...under1000(rest))
  return (attributive ? attrLast(parts) : parts).join(' ')
}

// Утсыг хоёр хоёроор: 05 → «тэг тав», 00 → «тэг тэг»
function phoneWords(p: string): string {
  return (p.match(/\d{2}/g) ?? []).map(pair => (pair[0] === '0' ? `тэг ${UNIT[Number(pair[1])]}` : numberWords(Number(pair)))).join(', ')
}

export function speakableText(text: string): string {
  let s = text
    .replace(/[•▪◦]\s*/g, '')
    .replace(/\[[^\]]*\]/g, '')
  // Трак код (үсэг + олон оронтой тоо, эсвэл 12+ оронтой тоо): угтвар үсэг + сүүлийн 4 орон
  s = s.replace(/\b([A-Z]{1,4})?(\d{10,})\b/g, (_, pre: string | undefined, d: string) =>
    `${pre ? pre.split('').join(' ') + ', ' : ''}төгсгөл нь ${phoneWords(d.slice(-4))}`)
  // Мөнгө: ₮5,000 / 5,000₮ / 5000 төгрөг
  const NUM = '(\\d{1,3}(?:,\\d{3})+|\\d+)'
  s = s.replace(new RegExp(`₮ ?${NUM}`, 'g'), (_, d: string) => `${numberWords(Number(d.replace(/,/g, '')), true)} төгрөг`)
  s = s.replace(new RegExp(`${NUM} ?₮`, 'g'), (_, d: string) => `${numberWords(Number(d.replace(/,/g, '')), true)} төгрөг`)
  s = s.replace(new RegExp(`${NUM} ?(төгрөг|ширхэг|ачаа|хоног|хүн|багц|оноо|удаа|сар|цаг|минут|кг)`, 'g'),
    (_, d: string, noun: string) => `${numberWords(Number(d.replace(/,/g, '')), true)} ${noun}`)
  // Утас: 8 оронтой (9911-2233, +976 99112233)
  s = s.replace(/(?:\+?976[\s-]?)?\b(\d{4})[\s-]?(\d{4})\b/g, (_, a: string, b: string) => phoneWords(a + b))
  // Огноо 12/31 → «12 сарын 31»
  s = s.replace(/\b(\d{1,2})\/(\d{1,2})\b/g, (_, m: string, d: string) => `${numberWords(Number(m))} сарын ${numberWords(Number(d))}`)
  // Бусад тоо (1,234 таслалтай ч)
  s = s.replace(/\d{1,3}(?:,\d{3})+|\d+/g, d => numberWords(Number(d.replace(/,/g, ''))))
  // «хоёр-ын», «УБ-д» → залгавар үгтэйгээ нийлнэ (зураас дээр гацахгүй)
  s = s.replace(/([а-яёөүa-z])-(?=[а-яёөү])/gi, '$1')
  return s.replace(/\s+\n/g, '\n').replace(/[ \t]{2,}/g, ' ').trim()
}
