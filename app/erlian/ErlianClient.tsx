'use client'
// Эрээний агуулахын ажилтан: шошгоны зураг / трак кодоор аль каргоных болохыг хайна (нэр латинаар).
// Аль ч каргод олдоогүй бол зураг + трак код + ₮ үнийг TT каргоны эзэнгүй ачааны санд хадгална.
import { useEffect, useRef, useState } from 'react'
import { Camera, Search } from 'lucide-react'
import { compressImage, type AttachedImage } from '@/app/admin/assistant/media'
import AssistantCamera from '@/app/admin/assistant/AssistantCamera'
import UbHandover from './UbHandover'
import LogoutButton from './LogoutButton'
import { confirmAsync } from '@/app/components/ConfirmDialog'
import type { PhotoItem } from '@/lib/cargo-lookup'

const STATUS: Record<string, string> = {
  REGISTERED: '已登记 · Бүртгүүлсэн',
  EREEN_ARRIVED: '已到二连 · Эрээнд',
  ARRIVED: '已到乌兰巴托 · Ирсэн',
  PICKED_UP: '已取件 · Олгосон',
}

type Lookup = { codes: string[]; phones: string[]; items: PhotoItem[]; found: boolean; tt: { trackCode: string; priceMnt: number; createdAt: string }[] }

const day = (d: string | Date) => new Date(d).toLocaleDateString('mn-MN', { year: 'numeric', month: '2-digit', day: '2-digit' })

export default function ErlianClient() {
  const [authed, setAuthed] = useState<boolean | null>(null)
  // Эрээн: хайх, TT санд хадгалах; УБ: TT сангийн ачааг олгох
  const [role, setRole] = useState<'erlian' | 'ub' | null>(null)
  const [ubName, setUbName] = useState<string | null>(null)
  const [source, setSource] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [res, setRes] = useState<Lookup | null>(null)
  const [img, setImg] = useState<AttachedImage | null>(null)
  const [camera, setCamera] = useState(false)
  const [ttCode, setTtCode] = useState('')
  const [price, setPrice] = useState('')
  const [saved, setSaved] = useState('')
  const [saving, setSaving] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  // TT санд хадгалсан сүүлийн ачаа
  const [list, setList] = useState<{ id: number; trackCode: string; imageUrl: string; priceMnt: number; source: string | null; createdAt: string; foundAt: string | null; handedAt: string | null }[] | null>(null)

  function checkLogin() {
    fetch('/api/erlian/login').then(r => r.json())
      .then(j => { setRole(j.role ?? null); setUbName(j.ubName ?? null); setSource(j.source ?? null); setAuthed(!!j.ok) })
      .catch(() => setAuthed(false))
  }

  useEffect(() => {
    checkLogin()
  }, [])

  const [listQ, setListQ] = useState('')
  // Таб: эзэнгүй (хүлээгдэж буй) / Эрээнд эзэн олдсон / УБ-д олгосон
  const [listTab, setListTab] = useState<'open' | 'found' | 'handed'>('open')
  const listTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const loadList = (query = listQ, tab = listTab) => fetch(`/api/erlian/parcel?state=${tab}&q=${encodeURIComponent(query.trim())}`).then(r => (r.ok ? r.json() : { parcels: [] })).then(j => setList(j.parcels ?? [])).catch(() => {})
  useEffect(() => { if (authed && role === 'erlian') void loadList() }, [authed, role, listTab]) // eslint-disable-line react-hooks/exhaustive-deps

  // Тоо бичих зуур хайна
  function onListQ(v: string) {
    setListQ(v)
    if (listTimer.current) clearTimeout(listTimer.current)
    listTimer.current = setTimeout(() => void loadList(v), 300)
  }

  // 找到人了 — эзэн олдсон: эзэнгүйн жагсаалтаас хасагдана (аудит логт бичигдэнэ)
  async function markFound(p: { id: number; trackCode: string }) {
    if (!await confirmAsync(`${p.trackCode}\n找到人了？· Эзэн нь олдсон уу?`)) return
    setBusy(true); setError('')
    try {
      const r = await fetch('/api/erlian/found', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: p.id }) })
      const j = await r.json().catch(() => ({}))
      if (r.ok) void loadList()
      else setError(j.error || 'Алдаа / 错误')
    } catch { setError('Холболтын алдаа / 网络错误') } finally { setBusy(false) }
  }

  async function login(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setError('')
    const r = await fetch('/api/erlian/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) })
    const j = await r.json().catch(() => ({}))
    setBusy(false)
    if (r.ok) checkLogin()
    else setError(j.error || 'Алдаа / 错误')
  }

  function reset() { setError(''); setRes(null); setSaved(''); setPrice('') }

  async function lookup(body: object) {
    setBusy(true)
    try {
      const r = await fetch('/api/erlian/lookup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const j = await r.json().catch(() => ({}))
      if (r.status === 401) { setAuthed(false); return }
      if (!r.ok) { setError(j.error || 'Алдаа / 错误'); return }
      setRes(j)
      setTtCode(j.codes?.[0] ?? '')
    } catch { setError('Холболтын алдаа / 网络错误') } finally { setBusy(false) }
  }

  async function searchCode(e: React.FormEvent) {
    e.preventDefault()
    if (!q.trim()) return
    reset(); setImg(null)
    await lookup({ code: q.trim() })
  }

  async function searchPhoto(file: File | undefined) {
    if (!file) return
    reset()
    try {
      const a = await compressImage(file)
      setImg(a)
      await lookup({ image: { mediaType: a.mediaType, data: a.data } })
    } catch { setError('Зураг уншихад алдаа / 图片读取失败') }
  }

  function openCamera() {
    if (!matchMedia('(pointer: coarse)').matches || !navigator.mediaDevices?.getUserMedia) { fileRef.current?.click(); return }
    setCamera(true)
  }

  async function saveTT() {
    if (!img || saving) return
    setBusy(true); setSaving(true); setError('')
    try {
      const r = await fetch('/api/erlian/parcel', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trackCode: ttCode, priceMnt: Number(price.replace(/[^\d]/g, '')), phone: res?.phones?.[0] ?? '', image: { mediaType: img.mediaType, data: img.data } }),
      })
      const j = await r.json().catch(() => ({}))
      if (r.ok) { setSaved(ttCode); void loadList() }
      else setError(j.error || 'Алдаа / 错误')
    } catch { setError('Холболтын алдаа / 网络错误') } finally { setBusy(false); setSaving(false) }
  }

  if (authed && role === 'ub') return <UbHandover ubName={ubName} />

  if (authed === null) return <main className="container" style={{ padding: '2rem 1rem' }}>…</main>

  if (!authed) return (
    <main className="container" style={{ maxWidth: 420, padding: '3rem 1rem' }}>
      <h1 className="section-title">Erlian · 二连仓库</h1>
      <form onSubmit={login} className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <label style={{ fontSize: '0.9rem' }}>Нэвтрэх код · 请输入密码</label>
        <input className="input" type="password" inputMode="text" autoFocus value={code} onChange={e => setCode(e.target.value)} />
        <button className="btn" disabled={busy || !code}>{busy ? '…' : 'Нэвтрэх · 登录'}</button>
        {error && <p className="msg-error">{error}</p>}
      </form>
    </main>
  )

  const noHit = res && !res.found && !res.tt.length
  return (
    <main className="container" style={{ maxWidth: 560, padding: '1.5rem 1rem 4rem' }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.75rem" }}>
        <h1 className="section-title" style={{ margin: 0 }}>Erlian · 二连仓库{source ? ` · ${source}` : ""}</h1>
        <LogoutButton api="/api/erlian/login" />
      </div>
      <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: '-0.5rem' }}>Шошгоны зураг эсвэл трак кодоор хайна · 拍标签或输入单号查询</p>

      <button type="button" className="btn" onClick={openCamera} disabled={busy}
        style={{ width: '100%', padding: '1rem', fontSize: '1.05rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', margin: '0.75rem 0' }}>
        <Camera size={22} /> {busy ? '…' : 'Зураг авах · 拍照'}
      </button>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={e => { void searchPhoto(e.target.files?.[0]); e.target.value = '' }} />

      <form onSubmit={searchCode} style={{ display: 'flex', gap: '0.5rem' }}>
        <input className="input" placeholder="Трак код · 单号" value={q} onChange={e => setQ(e.target.value)} style={{ minWidth: 0 }} />
        <button className="btn-ghost" disabled={busy} aria-label="Хайх · 查询" style={{ flexShrink: 0, padding: '0 0.9rem' }}><Search size={18} /></button>
      </form>

      {error && <p className="msg-error">{error}</p>}

      {res && (
        <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {res.items.map(it => (
            <div key={`${it.kind}-${it.kind === 'track' ? it.code : it.phone}`} className="card">
              <div className="card-row"><span className="label">{it.kind === 'track' ? 'Трак код · 单号' : 'Утас · 电话'}</span><strong style={{ fontFamily: 'monospace' }}>{it.kind === 'track' ? it.code : it.phone}</strong></div>
              {(it.kind === 'track' ? it.matches : it.cargos).length === 0 && (
                <div className="card-row"><span className="label">Карго · 货运</span><span style={{ color: 'var(--muted)' }}>Олдсонгүй · 未找到</span></div>
              )}
              {it.kind === 'track' ? it.matches.map((m, i) => (
                <div key={i} className="card-row" style={{ alignItems: 'flex-start' }}>
                  <span className="label">{STATUS[m.status] ?? m.status}</span>
                  <span style={{ textAlign: 'right' }}>
                    <strong style={{ color: 'var(--accent)', fontSize: '1.15rem', display: 'block' }}>{m.latin}</strong>
                    <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>{m.cargo}</span>
                  </span>
                </div>
              )) : it.cargos.map((c, i) => (
                <div key={i} className="card-row" style={{ alignItems: 'flex-start' }}>
                  <span className="label">{c.ereen ? 'Эрээний хаяг · 二连地址' : 'Хэрэглэгч · 客户'}</span>
                  <span style={{ textAlign: 'right' }}>
                    <strong style={{ color: 'var(--accent)', fontSize: '1.15rem', display: 'block' }}>{c.latin}</strong>
                    <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>{c.cargo}</span>
                  </span>
                </div>
              ))}
            </div>
          ))}

          {res.tt.map(t => (
            <div key={t.trackCode} className="card" style={{ borderColor: 'var(--accent)' }}>
              <strong>TT санд байна · 已在TT库</strong>
              <div className="card-row"><span className="label">{t.trackCode}</span><span>{day(t.createdAt)} · ₮{t.priceMnt.toLocaleString()}</span></div>
            </div>
          ))}

          {noHit && img && !saved && (
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', borderColor: 'var(--accent)' }}>
              <strong>Аль ч каргод олдсонгүй → TT санд хадгалах · 未找到 → 存入TT库</strong>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img.url} alt="" style={{ width: '100%', maxHeight: 220, objectFit: 'contain', borderRadius: 8, background: 'var(--surface2)' }} />
              <label style={{ fontSize: '0.85rem' }}>Трак код · 单号</label>
              <input className="input" value={ttCode} onChange={e => setTtCode(e.target.value)} />
              <label style={{ fontSize: '0.85rem' }}>Үнэ ₮ (төгрөг) · 价格（图格里克）</label>
              <input className="input" inputMode="numeric" placeholder="жш 5000" value={price} onChange={e => setPrice(e.target.value)} />
              <button type="button" className="btn" onClick={() => void saveTT()} disabled={busy || !ttCode.trim() || !Number(price.replace(/[^\d]/g, ''))}>
                {busy ? '…' : 'TT санд хадгалах · 保存'}
              </button>
            </div>
          )}
          {saved && <p style={{ color: 'var(--accent)', fontWeight: 700 }}>✓ {saved} — TT санд хадгалагдлаа · 已保存</p>}
        </div>
      )}

      <h2 style={{ fontSize: '1.05rem', margin: '2rem 0 0.6rem' }}>TT санд хадгалсан · 已存入TT库</h2>
      <div style={{ display: 'flex', gap: '0.4rem', marginBottom: '0.6rem' }}>
        {([['open', 'Эзэнгүй · 无主'], ['found', 'Эзэн олдсон · 已找到人'], ['handed', 'УБ-д олгосон · 已发放']] as const).map(([k, label]) => (
          <button key={k} type="button" className={listTab === k ? 'btn btn-sm' : 'btn-ghost btn-sm'} onClick={() => { setList(null); setListTab(k) }} style={{ flex: 1, fontSize: '0.8rem' }}>{label}</button>
        ))}
      </div>
      <input className="input" inputMode="text" placeholder="Трак код · 单号 (бичих зуур хайна · 输入即搜索)" value={listQ}
        onChange={e => onListQ(e.target.value)} style={{ marginBottom: '0.6rem' }} />
      {list === null ? <p className="empty">…</p> : !list.length ? <p className="empty">Олдсонгүй · 未找到</p> : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '0.6rem' }}>
          {list.map(p => (
            <div key={p.id} className="card" style={{ padding: '0.45rem', display: 'flex', flexDirection: 'column', gap: '0.25rem', opacity: p.foundAt || p.handedAt ? 0.6 : 1 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <a href={p.imageUrl} target="_blank" rel="noreferrer"><img src={p.imageUrl} alt={p.trackCode} loading="lazy" style={{ width: '100%', height: 110, objectFit: 'cover', borderRadius: 6 }} /></a>
              <b style={{ fontFamily: 'monospace', fontSize: '0.78rem', wordBreak: 'break-all' }}>{p.trackCode}</b>
              <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>{new Date(p.createdAt).toLocaleString('mn-MN', { timeZone: 'Asia/Ulaanbaatar', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}{p.source ? ` · ${p.source}` : ''} · ₮{p.priceMnt.toLocaleString('en-US')}</span>
              {p.foundAt ? <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--green)' }}>✓ 已找到人 · Эзэн олдсон</span>
                : p.handedAt ? <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--green)' }}>✓ УБ-д олгосон</span>
                : <button type="button" className="btn-ghost btn-sm" disabled={busy} onClick={() => void markFound(p)} style={{ fontSize: '0.78rem' }}>找到人了 · Эзэн олдсон</button>}
            </div>
          ))}
        </div>
      )}

      {/* Хадгалж байх үед бүх дэлгэцийг хааж, өөр юм дарах боломжгүй */}
      {saving && (
        <div role="alertdialog" aria-live="assertive" aria-label="Хадгалж байна" style={{
          position: 'fixed', inset: 0, zIndex: 3000, background: 'rgba(0,0,0,0.55)',
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '1rem', color: '#fff', touchAction: 'none',
        }}>
          <span className="erl-spin" aria-hidden="true" style={{ width: 48, height: 48, border: '5px solid rgba(255,255,255,0.3)', borderTopColor: '#fff', borderRadius: '50%' }} />
          <strong style={{ fontSize: '1.2rem', textAlign: 'center' }}>Хадгалж байна…<br />正在保存，请稍候…</strong>
          <style>{'@keyframes erlspin{to{transform:rotate(360deg)}}.erl-spin{animation:erlspin .8s linear infinite}'}</style>
        </div>
      )}

      {camera && <AssistantCamera count={0} max={1} onShot={async f => { setCamera(false); void searchPhoto(f) }} onFiles={f => { setCamera(false); void searchPhoto(f[0]) }} onClose={() => setCamera(false)} />}
    </main>
  )
}
