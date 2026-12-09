import type { Metadata } from 'next'
import ErlianClient from './ErlianClient'

export const metadata: Metadata = {
  title: 'Erlian · AiCargo',
  robots: { index: false, follow: false },
  // Утсанд суулгахад aicargo.mn биш, шууд /erlian нээгдэх тусдаа апп
  manifest: '/api/manifest.webmanifest?app=erlian',
  appleWebApp: { capable: true, title: 'Erlian', statusBarStyle: 'default' },
}

export default function ErlianPage() {
  return <ErlianClient />
}
