'use client'
import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import Link from 'next/link'
import AdminNav from './AdminNav'
import OnboardingCard, { OnboardingState } from './OnboardingCard'
import SuperAnnouncementModal from '@/app/components/SuperAnnouncementModal'
import { Images, Lock, Receipt, TriangleAlert, X } from 'lucide-react'
import EmcPushAsk from './EmcPushAsk'
import BillingPanel from './BillingPanel'
import LinkOrderAlert from './LinkOrderAlert'
import PaymentAlert from './PaymentAlert'
import AdminAssistant from './assistant/AdminAssistant'
import { billingState, GRACE_DAYS } from '@/lib/billing'
import { DATA_EVENT } from '@/lib/assistant-bus'
import { EMC_BILLS_PATH, openWhenBlocked, warehouseOnly } from '@/lib/emc-access'
import { EMC_SLUG } from '@/lib/emc-slug'

function BlockingOverlay({ cargoName, overdueDays, paidUntil, warehouse }: { cargoName: string; overdueDays: number; paidUntil: string | null; warehouse: boolean }) {
  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 9999,
      background: 'rgba(0,0,0,0.82)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: 'max(1rem, env(safe-area-inset-top)) max(1rem, env(safe-area-inset-right)) max(1rem, env(safe-area-inset-bottom)) max(1rem, env(safe-area-inset-left))', overflowY: 'auto',
    }}>
      <div style={{
        background: 'var(--bg)', borderRadius: 16, padding: '2rem',
        maxWidth: 460, width: '100%', maxHeight: '100%', overflowY: 'auto', boxShadow: '0 8px 40px rgba(0,0,0,0.4)',
        border: '1px solid var(--border)',
      }}>
        <div className="empty-state-icon" style={{ margin: '0 auto 0.75rem', background: 'color-mix(in srgb, var(--danger) 12%, transparent)', color: 'var(--danger)' }}><Lock size={26} strokeWidth={2} /></div>
        <h2 style={{ textAlign: 'center', fontWeight: 800, fontSize: '1.1rem', marginBottom: '0.4rem' }}>
          Үйлчилгээний хугацаа дууссан
        </h2>
        <p style={{ textAlign: 'center', fontSize: '0.83rem', color: 'var(--muted)', marginBottom: '1.5rem', lineHeight: 1.6 }}>
          Таны хугацаа <strong style={{ color: 'var(--danger)' }}>{overdueDays} хоног</strong> өмнө дууссан байна.
          Төлбөрөө төлсний дараа системийг дахин ашиглах боломжтой болно.
        </p>
        {warehouse && (
          <div style={{ marginBottom: '1.25rem' }}>
            <p style={{ fontSize: '0.83rem', textAlign: 'center', marginBottom: '0.6rem' }}>Эрээний агуулахын үйлчилгээ нээлттэй:</p>
            <div style={{ display: 'grid', gap: '0.5rem' }}>
              <Link href={EMC_BILLS_PATH} className="btn"><Receipt size={16} /> EMC тооцоо</Link>
              <Link href="/admin/ereen-nameless" className="btn btn-ghost"><Images size={16} /> Эрээн нэр дугааргүй</Link>
            </div>
          </div>
        )}
        <BillingPanel cargoName={cargoName} paidUntil={paidUntil} />
      </div>
    </div>
  )
}

function WarningBanner({ cargoName, paidUntil, daysToBlock, onClose }: { cargoName: string; paidUntil: string | null; daysToBlock: number; onClose: () => void }) {
  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 9999,
      background: 'rgba(0,0,0,0.65)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: 'max(1rem, env(safe-area-inset-top)) max(1rem, env(safe-area-inset-right)) max(1rem, env(safe-area-inset-bottom)) max(1rem, env(safe-area-inset-left))', overflowY: 'auto',
    }}>
      <div style={{
        background: 'var(--bg)', borderRadius: 16, padding: '2rem',
        maxWidth: 460, width: '100%', maxHeight: '100%', overflowY: 'auto', boxShadow: '0 8px 40px rgba(0,0,0,0.3)',
        border: '1px solid color-mix(in srgb, var(--yellow) 30%, transparent)', position: 'relative',
      }}>
        <button onClick={onClose} style={{
          position: 'absolute', top: '1rem', right: '1rem',
          background: 'none', border: 'none', cursor: 'pointer',
          color: 'var(--muted)', lineHeight: 1, padding: '0.2rem', display: 'inline-flex',
        }} aria-label="Хаах"><X size={18} /></button>
        <div className="empty-state-icon" style={{ margin: '0 auto 0.75rem', background: 'color-mix(in srgb, var(--yellow) 14%, transparent)', color: 'var(--yellow)' }}><TriangleAlert size={26} strokeWidth={2} /></div>
        <h2 style={{ textAlign: 'center', fontWeight: 800, fontSize: '1.1rem', marginBottom: '0.4rem' }}>
          Үйлчилгээний хугацаа дууссан
        </h2>
        <p style={{ textAlign: 'center', fontSize: '0.83rem', color: 'var(--muted)', marginBottom: '1.5rem', lineHeight: 1.6 }}>
          Систем <strong style={{ color: 'var(--yellow)' }}>{daysToBlock > 0 ? `${daysToBlock} хоногийн дараа` : 'маргааш'}</strong> хаагдана.
          Түүнээс өмнө төлбөрөө байршуулна уу.
        </p>
        <BillingPanel cargoName={cargoName} paidUntil={paidUntil} />
      </div>
    </div>
  )
}

export default function AdminShell({ children, cargoName, logoUrl, cargoSlug, hasGroup, paidUntil, batchEnabled, onboarding, isStaffAdmin, linkOrders, dispatchEnabled, promoEnabled, payEnabled, assistant, myCargos }: { children: React.ReactNode; myCargos?: { id: number; name: string; slug: string; home: boolean }[]; assistant?: { userId: number; isOwner: boolean; ai: boolean; labs: boolean } | null; linkOrders?: boolean; dispatchEnabled?: boolean; promoEnabled?: boolean; payEnabled?: boolean; cargoName?: string; logoUrl?: string; cargoSlug?: string; hasGroup?: boolean; paidUntil?: string | null; batchEnabled?: boolean; onboarding?: OnboardingState | null; isStaffAdmin?: boolean }) {
  const router = useRouter()
  const [warningDismissed, setWarningDismissed] = useState(false)
  // Туслах өгөгдөл өөрчилмөгц хуудсыг дахин ачаална (key солигдоход хуудас бүр өгөгдлөө шинээр татна)
  const [dataVersion, setDataVersion] = useState(0)
  useEffect(() => {
    const bump = () => setDataVersion(v => v + 1)
    window.addEventListener(DATA_EVENT, bump)
    return () => window.removeEventListener(DATA_EVENT, bump)
  }, [])

  useEffect(() => {
    const orig = window.fetch
    window.fetch = async (...args) => {
      const res = await orig(...args)
      if (res.status === 401) router.push('/login')
      return res
    }
    return () => { window.fetch = orig }
  }, [router])

  // Дууссанаас хойш GRACE_DAYS хоног сануулгатай ажиллана, дараа нь хаагдана (lib/billing)
  const bill = billingState(paidUntil)
  const isBlocked = !!bill?.blocked
  const isWarning = !!bill?.inGrace
  // Группийн карго хаагдсан ч Эрээний агуулахын хуудсууд нээлттэй (lib/emc-access)
  const pathname = usePathname()
  const limited = warehouseOnly({ hasGroup: !!hasGroup, slug: cargoSlug, paidUntil })
  const showBlock = isBlocked && !(limited && openWhenBlocked(pathname))

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)' }}>
      <AdminNav cargoName={cargoName} logoUrl={logoUrl} cargoSlug={cargoSlug} hasGroup={hasGroup} paidUntil={paidUntil} batchEnabled={batchEnabled} isStaffAdmin={isStaffAdmin} linkOrders={linkOrders} dispatchEnabled={dispatchEnabled} promoEnabled={promoEnabled} payEnabled={payEnabled} myCargos={myCargos} limited={limited} />
      {limited && !showBlock && pathname !== '/admin/billing' && (
        <div className="an-limited" role="status">
          <Lock size={15} />
          <span>Вэбийн хугацаа дууссан тул зөвхөн Эрээний агуулахын хэсэг нээлттэй. EMC-д төлсөн төлбөр вэбийн хугацааг сунгахгүй.</span>
          <Link href="/admin/billing">Вэб сунгах</Link>
        </div>
      )}
      {hasGroup && cargoSlug !== EMC_SLUG && !showBlock && <EmcPushAsk always={pathname === EMC_BILLS_PATH} />}
      {onboarding && !limited && <OnboardingCard state={onboarding} cargoSlug={cargoSlug} batchEnabled={batchEnabled} />}
      <div key={dataVersion} className="admin-content" style={{ minHeight: 'calc(100vh - 96px)' }}>
        {children}
      </div>
      {showBlock && <BlockingOverlay warehouse={limited} cargoName={cargoName ?? ''} overdueDays={bill!.overdueDays} paidUntil={paidUntil ?? null} />}
      {isWarning && !warningDismissed && (
        <WarningBanner cargoName={cargoName ?? ''} paidUntil={paidUntil ?? null} daysToBlock={GRACE_DAYS - bill!.overdueDays} onClose={() => setWarningDismissed(true)} />
      )}
      <SuperAnnouncementModal />
      {linkOrders && !limited && <LinkOrderAlert />}
      {payEnabled && !isBlocked && <PaymentAlert remind={!!assistant} />}
      {assistant && !isBlocked && <AdminAssistant userId={assistant.userId} isOwner={assistant.isOwner} ai={assistant.ai} labs={assistant.labs} cargoName={cargoName ?? ''} />}
    </div>
  )
}
