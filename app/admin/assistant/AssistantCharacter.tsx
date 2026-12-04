'use client'
// Админы туслахын дүр: гараар зурсан мэт, цагаан дөрвөлжин толгойтой, цагаан «гуурсан» гар хөлтэй,
// AiCargo-гийн өнгөт чихэвч, пүүзтэй. Төлөвийг data-s-ээр сольж, хөдөлгөөнийг globals.css (.asst-av) хийнэ.
import { useEffect, useRef } from 'react'

export type AssistantPose =
  | 'idle' | 'hello' | 'listen' | 'think' | 'talk' | 'warn' | 'happy' | 'sleep'
  | 'cheer'    // амжилт: хоёр гараа өргөөд үсэрнэ
  | 'facepalm' // алдаа, сонсогдсонгүй: духаа барина
  | 'point'    // карт гарахад бөмбөлөг рүү заана
  | 'walk'     // чирж зөөхөд алхана
  // Сул үедээ санамсаргүй хийх үйлдлүүд (амьд мэт)
  | 'sit' | 'read' | 'tea' | 'stretch'

// Шинэ жилийн улирал (УБ цагаар 12/1 – 1/15): Санта малгай өмснө
function newYearSeason(now = new Date()): boolean {
  const ub = new Date(now.getTime() + 8 * 3600_000)
  const m = ub.getUTCMonth() + 1, d = ub.getUTCDate()
  return m === 12 || (m === 1 && d <= 15)
}

// Зогсож байгаа байрлалууд (суугаагүй) — хөл, пүүз эдгээрт харагдана
const STAND = 'idle hello listen think talk warn happy sleep cheer facepalm point walk tea stretch'

const F = '#1c1917'          // хүрээ, нүүр (дүр цагаан тул үргэлж бараан)
const A = 'var(--accent)'
const PAPER = '#fbfaf7'
const TONGUE = '#f08a7b'

// Гар хөлийг хоёр давхар зурна: бараан зузаан (хүрээ) дээр нь цагаан нарийн — цагаан гуурс шиг харагдана.
// Бүх хүрээг эхэлж, дараа нь бүх цагааныг зурдаг тул үе мөчний огтлолцол цэвэрхэн гарна.
function Limbs({ c, w }: { c: string; w: number }) {
  return (
    <g fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round">
      <path d="M80 90 L80 148" />
      <g data-p={STAND}>
        <g className="step l"><path d="M80 146 L70 193" /></g>
        <g className="step r"><path d="M80 146 L90 193" /></g>
      </g>
      <g data-p="sit read"><path d="M80 146 L100 148 L101 193" /><path d="M80 146 L93 152 L92 193" /></g>

      {/* Зүүн гар */}
      <g data-p="idle hello listen think happy sleep walk facepalm tea"><g className="swing l"><path d="M80 104 L66 128 L62 147" /></g></g>
      <g data-p="talk"><g className="gest l"><path d="M80 104 L62 122 L49 112" /></g></g>
      <path data-p="warn point" d="M80 104 L62 122 L76 137" />
      <path data-p="cheer stretch" d="M80 104 L56 95 L31 77" />
      <path data-p="sit" d="M80 104 L68 126 L86 144" />
      <path data-p="read" d="M80 104 L65 123 L69 113" />

      {/* Баруун гар */}
      <g data-p="idle sleep walk"><g className="swing r"><path d="M80 104 L94 128 L98 147" /></g></g>
      <path data-p="sit" d="M80 104 L94 126 L102 144" />
      <path data-p="read" d="M80 104 L95 123 L91 113" />
      <path data-p="tea" d="M80 104 L98 125 L101 113" />
      <g data-p="hello"><path d="M80 104 L104 98" /><g className="wv"><path d="M104 98 L121 77" /></g></g>
      <path data-p="listen" d="M80 104 L106 106 L117 77" />
      <path data-p="think" d="M80 104 L103 115 L92 95" />
      <g data-p="talk"><g className="gest"><path d="M80 104 L98 122 L112 111" /></g></g>
      <path data-p="warn" d="M80 104 L106 100 L121 84 L124 74" />
      <path data-p="happy" d="M80 104 L104 106 L113 90 L114 80" />
      <path data-p="cheer stretch" d="M80 104 L104 95 L129 77" />
      <g data-p="point"><g className="pt"><path d="M80 104 L104 94 L127 78" /></g></g>
    </g>
  )
}

// Духаа барих гар — толгойн урд талд зурагдана
function Palm({ c, w }: { c: string; w: number }) {
  return (
    <g data-p="facepalm" fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round">
      <path d="M80 104 L101 110 L96 74 L86 56" />
    </g>
  )
}

export default function AssistantCharacter({ pose }: { pose: AssistantPose }) {
  // Анивчилт: тасралтгүй CSS хөдөлгөөн биш, ~5 сек тутамд нэг удаа (сул үед CPU зарцуулахгүй)
  const ref = useRef<SVGSVGElement>(null)
  useEffect(() => {
    let off: ReturnType<typeof setTimeout> | undefined
    const id = setInterval(() => {
      const el = ref.current
      if (!el || document.hidden) return
      el.classList.add('blinking')
      off = setTimeout(() => el.classList.remove('blinking'), 300)
    }, 4800)
    return () => { clearInterval(id); clearTimeout(off) }
  }, [])
  return (
    <svg ref={ref} className="asst-av" data-s={pose} viewBox="0 0 160 215" aria-hidden="true">
      <defs>
        <filter id="asst-rough" x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves={2} seed={11} />
          <feDisplacementMap in="SourceGraphic" scale={2.2} />
        </filter>
      </defs>
      <ellipse className="shadow" cx="80" cy="204" rx="30" ry="4.5" fill="var(--text)" opacity=".12" />
      <g className="fig">
        {/* Сандал (суух, унших үед) — биеийн ард */}
        <g data-p="sit read" filter="url(#asst-rough)" stroke={F} strokeWidth="2.6" strokeLinecap="round">
          <path d="M67 152 L63 198 M95 152 L99 198 M65 176 L97 176" fill="none" />
          <rect x="61" y="143" width="40" height="9" rx="4" fill="#c99a6b" />
        </g>
        {/* Бие, гар, хөл — цагаан гуурс */}
        <g filter="url(#asst-rough)">
          <Limbs c={F} w={10} />
          <Limbs c={PAPER} w={5.6} />
        </g>
        {/* «AI» тэмдэг, пүүз (алхахад хөлтэйгөө хамт хөдөлнө) */}
        <rect x="72" y="110" width="16" height="11" rx="3" fill={A} stroke={F} strokeWidth="1.4" />
        <text x="80" y="118.6" textAnchor="middle" fontFamily="inherit" fontWeight="900" fontSize="7.5" fill="#fff">AI</text>
        <g filter="url(#asst-rough)" stroke={F} strokeWidth="2.4">
          <g data-p={STAND}>
            <g className="step l"><path d="M60 197 Q60 190 68 190 Q75 190 76 197 Z" fill={A} /></g>
            <g className="step r"><path d="M84 197 Q85 190 92 190 Q100 190 100 197 Z" fill={A} /></g>
          </g>
          <g data-p="sit read">
            <path d="M85 197 Q85 190 92 190 Q100 190 100 197 Z" fill={A} />
            <path d="M94 197 Q94 190 101 190 Q109 190 109 197 Z" fill={A} />
          </g>
        </g>
        {/* Ном (унших) ба аяга (цай) */}
        <g data-p="read" filter="url(#asst-rough)" stroke={F} strokeWidth="2" strokeLinejoin="round">
          <path d="M63 99 L80 103 L97 99 L97 125 L80 129 L63 125 Z" fill={A} />
          <path d="M80 104 L66 101 L66 122 L80 126 Z M80 104 L94 101 L94 122 L80 126 Z" fill={PAPER} />
          <path d="M69 108 L77 110 M69 113 L77 115 M83 110 L91 108 M83 115 L91 113" fill="none" strokeWidth="1.2" opacity=".45" />
        </g>
        <g data-p="tea" stroke={F} strokeWidth="2.2" strokeLinejoin="round">
          <rect x="95" y="103" width="12" height="13" rx="2.5" fill={PAPER} />
          <path d="M107 106 Q112 106 112 110 Q112 114 107 113" fill="none" />
          <path d="M97 106 L105 106" stroke={A} strokeWidth="2.6" />
          <g className="steam" fill="none" strokeWidth="1.6" opacity=".55" strokeLinecap="round">
            <path d="M99 99 Q97 95 99 92 Q101 89 99 86" /><path d="M104 99 Q102 95 104 92 Q106 89 104 86" />
          </g>
        </g>

        {/* Толгой — цагаан, бөөрөнхий дөрвөлжин, гараар зурсан зураасуудтай */}
        <g filter="url(#asst-rough)" stroke={F} strokeLinejoin="round" strokeLinecap="round">
          <rect x="47" y="27" width="66" height="64" rx="21" fill={PAPER} strokeWidth="3.6" />
          <path d="M55 37 Q61 33.5 68 35.5" fill="none" strokeWidth="1.4" opacity=".25" />
          <path d="M100 82 Q105 79 107 73" fill="none" strokeWidth="1.4" opacity=".25" />
          {/* Чихэвч */}
          <path d="M41 64 A39 39 0 0 1 119 64" fill="none" strokeWidth="5" />
          <rect x="35" y="50" width="13" height="26" rx="6.5" fill={A} strokeWidth="2.6" />
          <rect x="112" y="50" width="13" height="26" rx="6.5" fill={A} strokeWidth="2.6" />
          <path d="M41 76 Q43 93 60 93" fill="none" strokeWidth="3" />
          <rect x="58" y="89" width="10" height="7.5" rx="3.7" fill={F} stroke="none" />
        </g>
        <circle className="led" cx="41.5" cy="56" r="2.3" />
        {/* Шинэ жилийн Санта малгай — толгой, чихэвчний дээгүүр, баруун тийш унжсан */}
        {newYearSeason() && (
          <g className="hat" filter="url(#asst-rough)" stroke={F} strokeWidth="2.6" strokeLinejoin="round">
            <path d="M52 35 Q56 11 82 6 Q104 2 117 15 L127 27 Q114 21 106 25 Q109 30 108 35 Z" fill="#d93a32" />
            <path d="M70 12 Q80 9 90 10" fill="none" stroke="#fff" strokeWidth="1.6" opacity=".35" />
            <rect x="47" y="29" width="66" height="11" rx="5.5" fill="#fff" />
            <circle cx="128" cy="28" r="6.5" fill="#fff" />
          </g>
        )}

        <g fill={A} opacity=".22"><ellipse cx="62" cy="72" rx="6" ry="3.4" /><ellipse cx="98" cy="72" rx="6" ry="3.4" /></g>
        {/* Хөмсөг — зузаан, илэрхийлэлтэй */}
        <g stroke={F} strokeWidth="4.6" strokeLinecap="round" fill="none">
          <g data-p="idle hello listen talk sleep point walk sit read"><path d="M63 47 Q69 42.5 75 45" /><path d="M85 45 Q91 42.5 97 47" /></g>
          <g data-p="happy cheer tea stretch"><path d="M63 45 Q69 40 75 43" /><path d="M85 43 Q91 40 97 45" /></g>
          {/* Санаа зовсон (ууртай биш) — дотор үзүүр нь дээш */}
          <g data-p="warn facepalm"><path d="M63 47 Q69 45 75 42" /><path d="M85 42 Q91 45 97 47" /></g>
          <g data-p="think"><path d="M63 48 Q69 46.5 75 48" /><path d="M85 44 Q91 39 97 42" /></g>
        </g>
        {/* Нүд — тод, гялбаатай */}
        <g data-p="idle hello listen think talk warn point walk sit read">
          <g className="look"><g className="blink">
            <ellipse cx="71" cy="60" rx="4.4" ry="5.8" fill={F} /><ellipse cx="89" cy="60" rx="4.4" ry="5.8" fill={F} />
            <circle cx="72.6" cy="57.6" r="1.5" fill="#fff" /><circle cx="90.6" cy="57.6" r="1.5" fill="#fff" />
          </g></g>
        </g>
        <g stroke={F} strokeWidth="3.4" strokeLinecap="round" fill="none">
          <g data-p="happy cheer tea"><path d="M66 61 Q71 55 76 61" /><path d="M84 61 Q89 55 94 61" /></g>
          <g data-p="sleep facepalm stretch"><path d="M66 60 Q71 64.5 76 60" /><path d="M84 60 Q89 64.5 94 60" /></g>
        </g>
        {/* Ам */}
        <g stroke={F} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
          <path data-p="idle hello listen point walk sit" d="M70 71 Q80 80 90 71" fill="none" />
          <path data-p="read tea" d="M74 73 Q80 77 86 73" fill="none" />
          <path data-p="think" d="M74 75 Q79 72.5 85 75.5" fill="none" />
          <g data-p="talk"><g className="mt"><ellipse cx="80" cy="74" rx="6.5" ry="5.4" fill={F} stroke="none" /><ellipse cx="80" cy="77" rx="3.6" ry="2" fill={TONGUE} stroke="none" /></g></g>
          {/* Анхааруулга — гайхсан жижиг «о»; духаа барих — ичингүйрсэн инээмсэглэл (муухай царайгүй) */}
          <ellipse data-p="warn" cx="80" cy="75" rx="3.4" ry="4" fill={F} stroke="none" />
          <path data-p="facepalm" d="M73 75 Q80 79.5 87 75" fill="none" />
          <ellipse data-p="stretch" cx="80" cy="76" rx="5" ry="6.2" fill={F} stroke="none" />
          <g data-p="happy cheer"><path d="M67 69 Q80 89 93 69 Z" fill={F} strokeWidth="2.2" /><ellipse cx="80" cy="80.5" rx="5.5" ry="3" fill={TONGUE} stroke="none" /></g>
          <ellipse data-p="sleep" cx="80" cy="75" rx="2.8" ry="2.2" fill={F} stroke="none" />
        </g>
        {/* Духаа барих гар — нүүрний урд */}
        <g filter="url(#asst-rough)">
          <Palm c={F} w={10} />
          <Palm c={PAPER} w={5.6} />
        </g>
      </g>

      <g data-p="listen" fill={A}><rect className="bar" x="18" y="58" width="4" height="16" rx="2" /><rect className="bar" x="25" y="54" width="4" height="24" rx="2" /><rect className="bar" x="32" y="60" width="4" height="12" rx="2" /></g>
      <g data-p="think" fill="var(--muted)"><circle className="dot" cx="38" cy="30" r="3" /><circle className="dot" cx="28" cy="19" r="4.3" /><circle className="dot" cx="16" cy="7" r="5.6" /></g>
      <g data-p="warn"><g className="wm"><circle cx="138" cy="48" r="12" fill={A} /><text x="138" y="55" textAnchor="middle" fontFamily="inherit" fontWeight="900" fontSize="19" fill="#fff">!</text></g></g>
      <g data-p="facepalm"><path className="drop" d="M124 36 Q129 44 129 48 A5 5 0 0 1 119 48 Q119 44 124 36 Z" fill="#7dd3fc" stroke={F} strokeWidth="1.6" /></g>
      <g data-p="happy cheer" fill="var(--green)">
        <path className="sp" d="M134 36 l2.5 6.5 6.5 2.5 -6.5 2.5 -2.5 6.5 -2.5 -6.5 -6.5 -2.5 6.5 -2.5z" />
        <path className="sp" d="M26 30 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z" />
        <path className="sp" d="M122 10 l1.6 4 4 1.6 -4 1.6 -1.6 4 -1.6 -4 -4 -1.6 4 -1.6z" />
      </g>
      <g data-p="sleep" fill="var(--muted)" fontFamily="inherit" fontWeight="900">
        <text className="zz" x="112" y="36" fontSize="14">z</text><text className="zz" x="123" y="22" fontSize="18">z</text><text className="zz" x="135" y="8" fontSize="23">Z</text>
      </g>
    </svg>
  )
}
