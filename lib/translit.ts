// Монгол кирилл → латин (Эрээний хятад ажилтнууд каргоны нэрийг уншихад). Латин үсэг хэвээр үлдэнэ.
const MAP: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'ye', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'i', к: 'k', л: 'l',
  м: 'm', н: 'n', о: 'o', ө: 'u', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ү: 'u', ф: 'f', х: 'kh', ц: 'ts',
  ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'y', ь: 'i', э: 'e', ю: 'yu', я: 'ya',
}

function word(w: string): string {
  const caps = w.length > 1 && w === w.toUpperCase() && w !== w.toLowerCase()
  let out = ''
  for (const ch of w) {
    const low = ch.toLowerCase()
    const t = MAP[low]
    if (t === undefined) { out += ch; continue }
    out += ch !== low && t ? t[0].toUpperCase() + t.slice(1) : t
  }
  return caps ? out.toUpperCase() : out
}

export function toLatin(s: string): string {
  return s.split(/(\s+|-)/).map(word).join('')
}
