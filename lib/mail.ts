import { Resend } from 'resend'

const resend = new Resend(process.env.RESEND_API_KEY)
const FROM = process.env.MAIL_FROM || 'Aicargo <onboarding@resend.dev>'

// Resend алдааг шидэхгүй, буцааж өгдөг — шалгахгүй бол илгээгдээгүй и-мэйл "амжилттай" мэт харагдана
type MailPayload = Parameters<typeof resend.emails.send>[0]
async function send(payload: MailPayload) {
  const { error } = await resend.emails.send(payload)
  if (error) {
    console.error('mail send failed:', error.name, error.message)
    throw new Error(error.message)
  }
}

export async function sendOtpEmail(email: string, code: string) {
  await send({
    from: FROM,
    to: email,
    subject: 'Нууц үг сэргээх код',
    text: `Таны нууц үг сэргээх код: ${code}\n\nЭнэ код 10 минутын дараа хүчингүй болно.\n\nТа өөрөө хүсэлт гаргаагүй бол энэ имэйлийг үл тоомсорлоно уу.\n\n— Aicargo`,
    html: `<p>Таны нууц үг сэргээх код:</p>
<p style="font-size:2rem;font-weight:800;letter-spacing:6px;">${code}</p>
<p style="color:#888;font-size:0.85rem;">Энэ код <strong>10 минутын</strong> дараа хүчингүй болно.</p>
<p style="color:#888;font-size:0.8rem;">Та өөрөө хүсэлт гаргаагүй бол энэ имэйлийг үл тоомсорлоно уу.</p>`,
  })
}

export async function sendCargoSignupOtpEmail(email: string, code: string, cargoName: string) {
  await send({
    from: FROM,
    to: email,
    subject: `"${cargoName}" карго нээх баталгаажуулах код`,
    text: `Таны "${cargoName}" карго нээх баталгаажуулах код: ${code}\n\nЭнэ код 10 минутын дараа хүчингүй болно.\n\nТа өөрөө хүсэлт гаргаагүй бол энэ имэйлийг үл тоомсорлоно уу.\n\n— Aicargo`,
    html: `<p>Таны <strong>"${cargoName}"</strong> карго нээх баталгаажуулах код:</p>
<p style="font-size:2rem;font-weight:800;letter-spacing:6px;">${code}</p>
<p style="color:#888;font-size:0.85rem;">Энэ код <strong>10 минутын</strong> дараа хүчингүй болно.</p>
<p style="color:#888;font-size:0.8rem;">Та өөрөө хүсэлт гаргаагүй бол энэ имэйлийг үл тоомсорлоно уу.</p>`,
  })
}

export async function sendMoveOtpEmail(email: string, code: string, cargoName: string) {
  await send({
    from: FROM,
    to: email,
    subject: `"${cargoName}" компанид шилжих баталгаажуулах код`,
    text: `Таны бүртгэлийг "${cargoName}" компанид шилжүүлэх баталгаажуулах код: ${code}\n\nЭнэ код 10 минутын дараа хүчингүй болно.\n\nТа өөрөө хүсэлт гаргаагүй бол энэ имэйлийг үл тоомсорлож, нууц үгээ солиход зөвлөж байна.\n\n— Aicargo`,
    html: `<p>Таны бүртгэлийг <strong>"${cargoName}"</strong> компанид шилжүүлэх баталгаажуулах код:</p>
<p style="font-size:2rem;font-weight:800;letter-spacing:6px;">${code}</p>
<p style="color:#888;font-size:0.85rem;">Энэ код <strong>10 минутын</strong> дараа хүчингүй болно.</p>
<p style="color:#888;font-size:0.8rem;">Та өөрөө хүсэлт гаргаагүй бол энэ имэйлийг үл тоомсорлож, нууц үгээ солиход зөвлөж байна.</p>`,
  })
}

export async function sendNotificationEmail(
  email: string,
  _name: string,
  phone: string,
  cargoCount: number,
  totalAmount: number,
  closingTime: string,
  cargoName = 'Cargo'
) {
  const plain = `Сайн байна уу? Танд энэ өдрийн мэнд хүргэе!

Таны ${phone} дугаар дээр ${cargoCount} ачаа ирсэн байна.
Нийт үнийн дүн ${totalAmount.toLocaleString()} төгрөг.

${cargoName} өнөөдөр ${closingTime} цаг хүртэл ажиллаж байна.

— ${cargoName}`

  await send({
    from: FROM,
    to: email,
    subject: `Таны ${cargoCount} ачаа ирлээ`,
    text: plain,
    html: `<p>Сайн байна уу? Танд энэ өдрийн мэнд хүргэе!</p>
<p>Таны <strong>${phone}</strong> дугаар дээр <strong>${cargoCount} ачаа</strong> ирсэн байна.<br>
Нийт үнийн дүн <strong>₮${totalAmount.toLocaleString()}</strong> төгрөг.</p>
<p>${cargoName} өнөөдөр <strong>${closingTime}</strong> цаг хүртэл ажиллаж байна.</p>
<p style="color:#888;font-size:0.85rem;">— ${cargoName}</p>`,
  })
}



// emc.aicargo.mn: ачаа хүлээн авсан / ачигдсан / УБ-д буусан — push-тай давхар и-мэйл
export async function sendEmcEmail(email: string, title: string, body: string, cargoName: string, link = 'https://emc.aicargo.mn/emc') {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const url = link
  await send({
    from: FROM,
    to: email,
    subject: `${title} · ${cargoName}`,
    text: `${title}\n\n${body}\n\nДэлгэрэнгүй: ${url}\n\n— ${cargoName}`,
    html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;color:#191919">
<h2 style="margin:0 0 12px;font-size:20px">${esc(title)}</h2>
<p style="margin:0 0 20px;font-size:15px;line-height:1.6">${esc(body)}</p>
<p style="margin:0 0 24px"><a href="${url}" style="display:inline-block;background:#c05a2a;color:#fff;text-decoration:none;padding:11px 20px;border-radius:8px;font-weight:bold">${link.includes('emc-bills') ? 'Тооцоо харах' : 'Ачаагаа харах'}</a></p>
<p style="color:#888;font-size:13px;margin:0">— ${esc(cargoName)}</p></div>`,
  })
}
