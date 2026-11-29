// Карго нээх саналын бичвэрүүд нэг дор — PAID_SIGNUP (lib/cargo-signup) унтраалгаар төлбөртэй/үнэгүй хувилбар солигдоно.
import { PAID_SIGNUP, TRIAL_DAYS } from './cargo-signup'
import { SIGNUP_PRICE, PRICE_PER_PERIOD, PERIOD_DAYS } from './billing'

const tg = (n: number) => '₮' + n.toLocaleString('en-US')

export const OFFER = PAID_SIGNUP
  ? {
      paid: true,
      cta: 'Каргогоо нээх',
      heroSmall: `Вэбсайт + систем · эхний сар багтсан`,
      planBadge: `Нээх төлбөр ${tg(SIGNUP_PRICE)} · эхний ${PERIOD_DAYS} хоног багтсан`,
      finalLine: `Нээх төлбөр ${tg(SIGNUP_PRICE)} · QPay-ээр · 5 минутад бэлэн`,
      seo: `Нээх төлбөр ${tg(SIGNUP_PRICE)} (эхний сар багтсан), цаашид сарын ${tg(PRICE_PER_PERIOD)}.`,
      ogSub: 'aicargo.mn · Каргоны вэб систем',
      offerPrice: String(SIGNUP_PRICE),
      faq: {
        q: 'Нээх төлбөр хэд вэ?',
        a: `Карго нээхэд нэг удаа ${tg(SIGNUP_PRICE)}-ийг QPay-ээр төлнө — үүнд эхний ${PERIOD_DAYS} хоногийн ашиглалт багтсан. Дараа нь сар бүр ${tg(PRICE_PER_PERIOD)} (12 сараар төлбөл 3 сар бэлэг). Нээх төлбөр буцаагдахгүй — төлөхөөсөө өмнө «Демо үзэх»-ээр бүх боломжийг туршиж болно.`,
      },
      terms: `Шинэ карго нээхэд нэг удаагийн ${tg(SIGNUP_PRICE)} нээх төлбөрийг QPay-ээр урьдчилан төлнө. Үүнд эхний ${PERIOD_DAYS} хоногийн ашиглалт багтсан. Төлбөр орсны дараа карго автоматаар нээгдэнэ. Нээх төлбөр буцаагдахгүй.`,
      termsTitle: 'Бүртгэл ба нээх төлбөр',
    }
  : {
      paid: false,
      cta: 'Каргогоо үнэгүй нээх',
      heroSmall: `Вэбсайт + систем · ${TRIAL_DAYS} хоног үнэгүй`,
      planBadge: `Эхний ${TRIAL_DAYS} хоног үнэгүй`,
      finalLine: `${TRIAL_DAYS} хоног үнэгүй · Карт шаардлагагүй · 5 минутад бэлэн`,
      seo: `Эхний ${TRIAL_DAYS} хоног үнэгүй.`,
      ogSub: `aicargo.mn · Эхний ${TRIAL_DAYS} хоног үнэгүй`,
      offerPrice: String(PRICE_PER_PERIOD),
      faq: {
        q: `Үнэхээр ${TRIAL_DAYS} хоног үнэгүй юу?`,
        a: `Тийм, бүх боломж нээлттэй, карт шаардахгүй. Дараа нь сарын ${tg(PRICE_PER_PERIOD)}-ыг QPay, SocialPay, картаар онлайнаар төлнө — 12 сараар төлбөл 3 сар бэлэг.`,
      },
      terms: `Шинэ карго бүртгүүлснээс хойш ${TRIAL_DAYS} хоногийн турш үйлчилгээг үнэ төлбөргүй ашиглана. Туршилтын хугацаанд картын мэдээлэл шаардахгүй бөгөөд ямар нэгэн төлбөр автоматаар үүсэхгүй.`,
      termsTitle: 'Бүртгэл ба туршилтын хугацаа',
    }
