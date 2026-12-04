// Хуудаснаас туслах руу мэдээ дамжуулах (жш бүртгэлийн алдааг туслах хэлнэ).
// Туслах унтсан, нуугдсан, чимээгүй байсан ч анхааруулга заавал гарна.
export const ASSISTANT_EVENT = 'aicargo-assistant'
// info нь ярианы дундуур орохгүй; href байвал «Харах» товчтой гарна
export type AssistantSignal = { kind: 'warn' | 'info'; text: string; href?: string }

// Туслах ачааны өгөгдөл өөрчилсний дараа (Эрээн, Ирсэн, олголт…) — нээлттэй хуудсыг шинэ өгөгдлөөр
// дахин ачаална (AdminShell), цэсний тоог шинэчилнэ (AdminNav). Refresh хийх шаардлагагүй.
export const DATA_EVENT = 'aicargo-data-changed'
export function notifyDataChanged() {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(DATA_EVENT))
  window.dispatchEvent(new Event('admin-counts-refresh'))
}

/** Туслах хэлсэн бол true (унтсан, чимээгүй, ярилцаж байвал info-г хэлэхгүй) */
export function assistantSay(signal: AssistantSignal): boolean {
  if (typeof window === 'undefined' || !signal.text) return false
  return !window.dispatchEvent(new CustomEvent<AssistantSignal>(ASSISTANT_EVENT, { detail: signal, cancelable: true }))
}
