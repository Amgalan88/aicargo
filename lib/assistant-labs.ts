// Туслахын туршилтын боломжууд (шошгоны зураг, дуу, ачааны үйлдлийн карт) — зөвхөн жагсаасан каргод.
// ASSISTANT_LABS=demo,bongo (slug, таслалаар) — зөвхөн тэдгээрт. Тохируулаагүй бол "*" — AI туслах асаалттай бүх карго.
// Жагсаалтад ороогүй карго: зөвхөн асуулт хариулна, юу ч өөрчлөхгүй.
export function assistantLabsFor(slug: string | null | undefined): boolean {
  if (!slug) return false
  const list = (process.env.ASSISTANT_LABS ?? '*').split(',').map(s => s.trim().toLowerCase()).filter(Boolean)
  return list.includes('*') || list.includes(slug.toLowerCase())
}
