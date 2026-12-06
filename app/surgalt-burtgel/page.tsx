import TrainingSignupClient from './TrainingSignupClient'
import { TRAINING } from '@/lib/training-info'

export const revalidate = 0
export const metadata = {
  title: `Сургалт: ${TRAINING.title} — AiCargo`,
  description: `${TRAINING.slogan}. ${TRAINING.dateLabel}, ${TRAINING.timeLabel} · ${TRAINING.hours} цаг, ${TRAINING.platform}-ээр онлайн сургалт`,
}

export default function TrainingSignupPage() {
  return <TrainingSignupClient />
}
