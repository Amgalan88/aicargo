'use client'
// EMC хуудсуудыг refresh-гүйгээр шинэчилнэ: таб харагдаж байх үед 4 сек тутам /api/emc/rev-ийг шалгаж,
// өөрчлөгдсөн бол reload() дуудна. Апп/таб руу буцаж ороход тэр дор нь шалгана.
import { useEffect, useRef } from 'react'

export function useEmcLive(scope: 'my' | 'admin', reload: () => void, everyMs = 4000) {
  const reloadRef = useRef(reload)
  reloadRef.current = reload
  useEffect(() => {
    let last: string | null = null
    let busy = false
    const check = async () => {
      if (busy || document.visibilityState !== 'visible') return
      busy = true
      try {
        const r = await fetch(`/api/emc/rev?scope=${scope}`, { cache: 'no-store' })
        if (!r.ok) return
        const { rev } = await r.json()
        if (last !== null && rev !== last) reloadRef.current()
        last = rev
      } catch { /* сүлжээ тасарвал дараагийн удаа */ } finally { busy = false }
    }
    void check()
    const t = setInterval(check, everyMs)
    const onShow = () => { if (document.visibilityState === 'visible') void check() }
    document.addEventListener('visibilitychange', onShow)
    window.addEventListener('focus', onShow)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onShow); window.removeEventListener('focus', onShow) }
  }, [scope, everyMs])
}
