'use client'
// Группийн каргоны админ: EMC тооцоо гарахад утсанд нь мэдэгдэл очихын тулд мэдэгдлээ асаах санал.
// Хөтөч зөвшөөрлийг хүнээс заавал асуудаг — асаагаагүй төхөөрөмжид push очих боломжгүй.
// always: EMC тооцоо хуудсанд асаатал харагдана; бусад хуудсанд «Дараа» дарвал 7 хоног гарахгүй
import { useEffect, useState } from 'react'
import { BellRing } from 'lucide-react'
import { toast } from 'sonner'
import { usePush, useInstall, shouldAskPush, askPushLater } from '@/lib/pwa-client'
import { InstallSheet } from '@/app/components/AppNotify'
import { dict } from '@/lib/user-i18n'

export default function EmcPushAsk({ always }: { always: boolean }) {
  const { state, enable } = usePush()
  const { mode } = useInstall()
  const [ask, setAsk] = useState(false)
  const [sheet, setSheet] = useState(false)
  useEffect(() => { setAsk(shouldAskPush()) }, [])
  const t = dict('mn')

  if (state === 'on' || state === 'loading') return null
  if (!always && !ask) return null
  const needsInstall = state === 'needs-install' || (state === 'unsupported' && mode === 'inapp')
  if (!needsInstall && state === 'unsupported') return null
  if (state === 'denied' && !always) return null

  return (
    <div style={{ maxWidth: 1000, margin: '0 auto', padding: '1rem 1rem 0' }}>
      <div className="pp" role="region" aria-label="Мэдэгдэл асаах" style={{ marginBottom: 0 }}>
        <span className="pp-ic"><BellRing size={18} strokeWidth={2.2} /></span>
        <div className="pp-txt">
          <b>EMC тооцоо гарахад утсандаа мэдэгдэл авах</b>
          <span>{state === 'denied' ? t.pushDenied : mode === 'inapp' ? t.installInapp : needsInstall ? t.pushNeedsInstall : 'Тооцоо 24 цагийн хугацаатай тул мэдэгдлээ асаагаарай.'}</span>
        </div>
        {state !== 'denied' && (
          <div className="pp-act">
            {mode !== 'inapp' && (
              <button type="button" className="btn btn-sm" onClick={async () => {
                if (needsInstall) { setSheet(true); return }
                if (await enable()) toast.success(t.pushOnToast)
                else if (typeof Notification !== 'undefined' && Notification.permission === 'denied') toast.error(t.pushDenied)
              }}>{needsInstall ? t.installApp : t.pushTurnOn}</button>
            )}
            {!always && <button type="button" className="pp-later" onClick={() => { askPushLater(); setAsk(false) }}>{t.pushLater}</button>}
          </div>
        )}
      </div>
      {sheet && <InstallSheet t={t} mode={mode} onClose={() => setSheet(false)} />}
    </div>
  )
}
