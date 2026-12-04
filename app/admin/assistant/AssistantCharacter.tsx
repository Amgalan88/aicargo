'use client'
// Админы туслахын дүр — эзэмшигчийн баталсан 10 үйлдлийн зураг (public/assistant/*.webp, фонгүй).
// Төлөв бүрийг тохирох зурагтай холбоно; хөдөлгөөнийг globals.css (.asst-av[data-s]) хийнэ (савлах, үсрэх…).
// Зургийн хуудаснаас хайчилж бэлдсэн: дүр бүр ~30KB, бүгдийг урьдчилан ачаална (солигдохдоо анивчихгүй).
import { useEffect } from 'react'

export type AssistantPose =
  | 'idle' | 'hello' | 'listen' | 'think' | 'talk' | 'warn' | 'happy' | 'sleep'
  | 'cheer' | 'facepalm' | 'point' | 'walk'
  | 'search' | 'box' | 'notify' | 'success'
  | 'sit' | 'read' | 'tea' | 'stretch' | 'phone'

type Img = 'hello' | 'smile' | 'think' | 'search' | 'talk' | 'listen' | 'box' | 'notify' | 'success' | 'cheer'
const IMG: Record<AssistantPose, Img> = {
  idle: 'smile', happy: 'smile', sleep: 'smile', walk: 'smile', sit: 'smile', read: 'smile', tea: 'smile', stretch: 'smile', phone: 'smile',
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
const ALL: Img[] = ['smile', 'hello', 'think', 'search', 'talk', 'listen', 'box', 'notify', 'success', 'cheer']
const src = (i: Img) => `/assistant/${i}.webp`

export default function AssistantCharacter({ pose }: { pose: AssistantPose }) {
  // Бүх үйлдлийн зургийг нэг удаа урьдчилан ачаална
  useEffect(() => { for (const i of ALL) { const im = new Image(); im.src = src(i) } }, [])
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="asst-av asst-img" data-s={pose} src={src(IMG[pose] ?? 'smile')} alt="" draggable={false} />
  )
}
