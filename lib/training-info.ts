// Сургалтын мэдээлэл (client/server хоёуланд). Дараагийн сургалтад зөвхөн энэ файлыг солино.
import { BILLING_PHONE } from './billing'

export type TrainingSession = {
  key: string // TrainingSignup.event
  startsAt: string
  timeLabel: string
  seats: number | null // суудлын тоо; null — хязгааргүй
}

export const TRAINING = {
  title: 'Карго хэрхэн нээх вэ?',
  format: 'Танхимын сургалт',
  slogan: 'Шинэ он, шинэ бизнес, шинэ боломж',
  intro: 'Карго нээх алхмуудыг бодит жишээн дээр сурна',
  dateLabel: '12 сарын 19, Бямба',
  price: 10_000, // суудал баталгаажуулах төлбөр
  place: 'Улаанбаатар хот, Урт цагааны урд, Тайван төв, 4 давхар, 412 тоот', // танхимын хаяг; хоосон бол утсаар лавлахыг хэлнэ
  phone: BILLING_PHONE, // лавлах утас
  sessions: [
    { key: '2026-12-19-11', startsAt: '2026-12-19T11:00:00+08:00', timeLabel: '11:00', seats: null },
    { key: '2026-12-19-14', startsAt: '2026-12-19T14:00:00+08:00', timeLabel: '14:00', seats: null },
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
export const PAST_TRAININGS = [{ key: '2026-12-06', label: '12/06 онлайн' }]

const at = (s: TrainingSession) => new Date(s.startsAt).getTime()
export const trainingSession = (key: string) => TRAINING.sessions.find(s => s.key === key) ?? null
/** Бүртгэл тухайн цаг эхлэх хүртэл нээлттэй */
export const sessionOpen = (s: TrainingSession, now = Date.now()) => now < at(s)
export const openSessions = (now = Date.now()) => TRAINING.sessions.filter(s => sessionOpen(s, now))
/** Нүүр хуудсанд сүүлийн цаг эхлэх хүртэл харагдана */
export const trainingVisible = (now = Date.now()) => openSessions(now).length > 0
