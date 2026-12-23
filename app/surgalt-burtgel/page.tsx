import TrainingSignupClient from './TrainingSignupClient'
import { TRAINING as T } from '@/lib/training-info'
import { sessionFull } from '@/lib/training'

export const dynamic = 'force-dynamic'
const title = `${T.format}: ${T.title} — AiCargo`
const description = `${T.slogan}. ${T.sessions.map(s => `${s.dateLabel} ${s.timeLabel} ${s.mode === 'online' ? 'онлайн' : 'танхимд'}`).join(', ')}. ${T.intro}.`
export const metadata = { title, description, openGraph: { title, description } }

export default async function TrainingSignupPage() {
  const full = await Promise.all(T.sessions.map(async s => ((await sessionFull(s).catch(() => false)) ? s.key : '')))
  return <TrainingSignupClient full={full.filter(Boolean)} />
}
