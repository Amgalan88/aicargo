import type { Metadata } from 'next'
import ErlianClient from './ErlianClient'

export const metadata: Metadata = {
  title: 'Erlian · AiCargo',
  robots: { index: false, follow: false },
}

export default function ErlianPage() {
  return <ErlianClient />
}
