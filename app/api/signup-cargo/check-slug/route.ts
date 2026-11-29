import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { validateSlug } from '@/lib/cargo-signup'
import { slugHeld } from '@/lib/cargo-purchase'

export async function GET(req: NextRequest) {
  const slug = (req.nextUrl.searchParams.get('slug') ?? '').trim().toLowerCase()

  const err = validateSlug(slug)
  if (err) return NextResponse.json({ available: false, error: err })

  const existing = await prisma.cargo.findUnique({ where: { slug }, select: { id: true } })
  if (existing) return NextResponse.json({ available: false, error: 'Энэ subdomain аль хэдийн эзэмшигдсэн байна' })

  if (await slugHeld(slug)) return NextResponse.json({ available: false, error: 'Энэ subdomain-ийг өөр хүн яг одоо авч байна' })

  return NextResponse.json({ available: true })
}
