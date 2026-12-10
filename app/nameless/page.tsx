import type { Metadata } from 'next'
import NamelessViewClient from './NamelessViewClient'

export const metadata: Metadata = {
  title: 'Эрээн нэр дугааргүй ачаа · AiCargo',
  robots: { index: false, follow: false },
}

export default function NamelessPage() {
  return <NamelessViewClient />
}
