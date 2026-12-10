'use client'
// Эрээн / УБ / харах хуудсуудын «Гарах» товч
import { LogOut } from 'lucide-react'
import { confirmAsync } from '@/app/components/ConfirmDialog'

export default function LogoutButton({ api, label = 'Гарах · 退出', ask = 'Гарах уу? · 确定退出？' }: { api: string; label?: string; ask?: string }) {
  async function out() {
    if (!await confirmAsync(ask)) return
    await fetch(api, { method: 'DELETE' }).catch(() => {})
    location.reload()
  }
  return (
    <button type="button" className="btn-ghost btn-sm" onClick={() => void out()}
      style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0 }}>
      <LogOut size={15} />{label}
    </button>
  )
}
