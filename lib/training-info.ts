// Сургалтын мэдээлэл (client/server хоёуланд). Дараагийн сургалтад зөвхөн энэ файлыг солино.
import { BILLING_PHONE } from './billing'

export type TrainingSession = {
  key: string // TrainingSignup.event
  startsAt: string
  timeLabel: string
  dateLabel: string
  mode: 'online' | 'hall' // онлайн (Google Meet) эсвэл танхим
  seats: number | null // суудлын тоо; null — хязгааргүй
}

export const TRAINING = {
  title: 'Карго хэрхэн нээх вэ?',
  format: 'Онлайн ба танхимын сургалт',
  slogan: 'Шинэ он, шинэ бизнес, шинэ боломж',
  intro: 'Карго нээх алхмуудыг бодит жишээн дээр сурна',
  price: 10_000, // бүртгэлийн төлбөр (онлайн, танхим аль аль нь)
  platform: 'Google Meet',
  linkAt: '18:40', // онлайн сургалтын линкийг тэр өдөр энэ цагт SMS-ээр явуулна
  place: 'Улаанбаатар хот, Урт цагааны урд, Тайван төв, 4 давхар, 412 тоот', // танхимын хаяг; хоосон бол утсаар лавлахыг хэлнэ
  phone: BILLING_PHONE, // лавлах утас
  sessions: [
    { key: '2026-12-24-19', startsAt: '2026-12-24T19:00:00+08:00', timeLabel: '19:00', dateLabel: '12 сарын 24, Пүрэв', mode: 'online', seats: null },
    { key: '2026-12-25-1430', startsAt: '2026-12-25T14:30:00+08:00', timeLabel: '14:30', dateLabel: '12 сарын 25, Баасан', mode: 'hall', seats: null },
  ] as TrainingSession[],
  agenda: [
    ['Байршил', 'Ойрхон, олон жил солихгүй газраа сонгох'],
    ['Эрээний гэрээ', 'Агуулахтай хэрхэн тохирох, юуг анхаарах'],
    ['Брэнд, вэбсайт', 'Нэр, лого, өөрийн нэртэй сайт'],
    ['Агуулах', 'Тавиур, дугаарлалт, хадгалалт'],
    ['Хэрэглэгч урих', 'Эхний хэрэглэгчдээ хаанаас олох'],
    ['Эрээнд ачих', 'Ачаа бүртгэх, тулгалт'],
    ['УБ-д хүлээн авах', 'Ирсэн ачаа, үнэ, мэдэгдэл'],
    ['Олголт', 'Маргаангүй олгох, төлбөр'],
  ] as [string, string][],
}

/** Өмнөх сургалтууд — super admin-д жагсаалт нь үлдэнэ */
export const PAST_TRAININGS = [{ key: '2026-12-19-11', label: '12/19 11:00' }, { key: '2026-12-19-14', label: '12/19 14:00' }, { key: '2026-12-06', label: '12/06 онлайн' }]

export const modeLabel = (s: TrainingSession) => (s.mode === 'online' ? `Онлайн · ${TRAINING.platform}` : 'Танхим')
export const shortDate = (s: TrainingSession) => s.startsAt.slice(5, 10).replace('-', '/')

const at = (s: TrainingSession) => new Date(s.startsAt).getTime()
export const trainingSession = (key: string) => TRAINING.sessions.find(s => s.key === key) ?? null
/** Бүртгэл тухайн цаг эхлэх хүртэл нээлттэй */
export const sessionOpen = (s: TrainingSession, now = Date.now()) => now < at(s)
export const openSessions = (now = Date.now()) => TRAINING.sessions.filter(s => sessionOpen(s, now))
/** Нүүр хуудсанд сүүлийн цаг эхлэх хүртэл харагдана */
export const trainingVisible = (now = Date.now()) => openSessions(now).length > 0
