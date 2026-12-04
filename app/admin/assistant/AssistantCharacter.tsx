'use client'
// Админы туслахын дүр — эзэмшигчийн баталсан 10 үйлдлийн зураг (public/assistant/*.webp, фонгүй).
// Төлөв бүрийг тохирох зурагтай холбоно; хөдөлгөөнийг globals.css (.asst-av[data-s]) хийнэ (савлах, үсрэх…).
// Зургийн хуудаснаас хайчилж бэлдсэн: дүр бүр ~30KB, бүгдийг урьдчилан ачаална (солигдохдоо анивчихгүй).
import { useEffect, useState } from 'react'

export type AssistantPose =
  | 'idle' | 'hello' | 'listen' | 'think' | 'talk' | 'warn' | 'happy' | 'sleep'
  | 'cheer' | 'facepalm' | 'point' | 'walk'
  | 'search' | 'box' | 'notify' | 'success'
  | 'sit' | 'read' | 'tea' | 'stretch' | 'phone'

// idle — «Инээмсэглэж байна» зураг, нүдийг нь нээлттэй болгосон (зогсож байхдаа нүдээ аниад байсан)
type Img = 'idle' | 'hello' | 'smile' | 'think' | 'search' | 'talk' | 'listen' | 'box' | 'notify' | 'success' | 'cheer'
const IMG: Record<AssistantPose, Img> = {
  idle: 'idle', walk: 'idle', sit: 'idle', read: 'idle', tea: 'idle', stretch: 'idle', phone: 'idle',
  happy: 'smile', sleep: 'smile',
  hello: 'hello',
  think: 'think', warn: 'think', facepalm: 'think',
  search: 'search',
  talk: 'talk', point: 'talk',
  listen: 'listen',
  box: 'box',
  notify: 'notify',
  success: 'success',
  cheer: 'cheer',
}
const ALL: (Img | 'blink')[] = ['idle', 'blink', 'smile', 'hello', 'think', 'search', 'talk', 'listen', 'box', 'notify', 'success', 'cheer']
const src = (i: Img | 'blink') => `/assistant/${i}.webp`

export default function AssistantCharacter({ pose }: { pose: AssistantPose }) {
  const img = IMG[pose] ?? 'idle'
  const [blink, setBlink] = useState(false)
  // Бүх үйлдлийн зургийг нэг удаа урьдчилан ачаална
  useEffect(() => { for (const i of ALL) { const im = new Image(); im.src = src(i) } }, [])
  // Зогсож байхдаа нүдээ анивчина: 3.5–6 сек тутамд 0.14 сек, хааяа хоёр удаа дараалан
  useEffect(() => {
    if (img !== 'idle') return
    let t: ReturnType<typeof setTimeout>
    const blinkOnce = (then: () => void) => { setBlink(true); t = setTimeout(() => { setBlink(false); then() }, 140) }
    const loop = () => {
      t = setTimeout(() => {
        if (document.hidden) return loop()
        blinkOnce(() => (Math.random() < 0.25 ? (t = setTimeout(() => blinkOnce(loop), 180)) : loop()))
      }, 3500 + Math.random() * 2500)
    }
    loop()
    return () => { clearTimeout(t); setBlink(false) }
  }, [img])
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="asst-av asst-img" data-s={pose} src={src(img === 'idle' && blink ? 'blink' : img)} alt="" draggable={false} />
  )
}
