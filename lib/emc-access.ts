// Вэбийн төлбөр дуусаж хаагдсан ч группийн (Эрээний 9-24, 5-24 агуулах) каргод нээлттэй үлдэх хуудсууд.
// EMC тооцоо, Эрээн нэр дугааргүй нь Эрээний агуулахын үйлчилгээ тул вэбийн төлбөрөөс хамаарахгүй.
// Зөвхөн энэ жагсаалтад байгаа хуудас нээгдэнэ — шинэ хуудас өөрөө нээгдэхгүй. Client-д ч ажиллана.
import { billingState } from './billing'
import { EMC_SLUG } from './emc-slug'

export const EMC_BILLS_PATH = '/admin/emc-bills'
export const OPEN_WHEN_BLOCKED = [EMC_BILLS_PATH, '/admin/ereen-nameless', '/admin/billing']

export const openWhenBlocked = (pathname: string) => OPEN_WHEN_BLOCKED.some(p => pathname === p || pathname.startsWith(p + '/'))

/** Вэб нь хаагдсан, гэхдээ Эрээний агуулахын хуудсууд нээлттэй карго */
export function warehouseOnly(c: { hasGroup: boolean; slug?: string | null; paidUntil: Date | string | null | undefined } | null | undefined): boolean {
  return !!c && c.hasGroup && c.slug !== EMC_SLUG && !!billingState(c.paidUntil)?.blocked
}
