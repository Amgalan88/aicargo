// Карго «Эрээнд ирсэн» төлвийн нэрийг агуулахынхаа нэрээр (жш «Алтан эмээл») сольсон эсэх.
// Төлвийн нэр («Эрээнээс ачигдсан», «Ачигдсан», «Тяньжинь-д ирсэн») бол газрын нэр биш — null, тэр каргод «Эрээн» хэвээр.
export function ereenPlace(label?: string | null): string | null {
  const l = label?.trim()
  if (!l || l.length > 20) return null
  if (/эрээн|ereen|erlian/i.test(l)) return null
  if (/(сан|сэн|сон|сөн|ирсэн|авсан)$/i.test(l) || /ачигдсан|ирсэн|achigdsan|irsen/i.test(l)) return null
  return l
}

// Харьяалахын тийн ялгал: «Алтан эмээл» → «Алтан эмээлийн», «Тэнгэр» → «Тэнгэрийн», «Хаан» → «Хааны»
export function genitive(name: string): string {
  const w = name.trim(), last = w.slice(-1).toLowerCase()
  const vowels = (w.toLowerCase().match(/[аэиоуөүяеёыю]/g) ?? [])
  const back = /[аоуяёы]/.test(vowels[vowels.length - 1] ?? 'э')
  if (/[аэиоуөүяеёыюй]/.test(last)) return `${w}-ийн`
  if (last === 'н') return w + (back ? 'ы' : 'ий')
  if (/[гжчшкь]/.test(last)) return w + 'ийн'
  return w + (back ? 'ын' : 'ийн')
}
