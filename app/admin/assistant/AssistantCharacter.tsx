'use client'
// Админы туслахын дүр — нэгдсэн хавтгай (2D) хэв маяг: цагаан дөрвөлжин толгой, бүдүүн цагаан бие, бээлий гар,
// хүрэн гутал, AI тэмдэг, өнгөт чихэвч, шинэ жилээр Санта малгай. Төлөвийг data-s-ээр сольж,
// хөдөлгөөнийг globals.css (.asst-av) хийнэ. Гар бүр: хүрээ + цагаан дүүргэлт + бээлий (ARMS жагсаалт).
import { useEffect, useRef } from 'react'

export type AssistantPose =
  | 'idle' | 'hello' | 'listen' | 'think' | 'talk' | 'warn' | 'happy' | 'sleep'
  | 'cheer'    // баярлах: үсэрнэ, конфетти
  | 'facepalm' // алдаа: духаа барина
  | 'point'    // заах
  | 'walk'     // чирэхэд алхана
  | 'search'   // мэдээлэл хайж байна (томруулдаг шил) — AI хариу бэлдэх үед
  | 'box'      // ачаа барьсан — ачааны карт гарах үед
  | 'notify'   // утсаар мэдэгдэл — санал гаргах үед
  | 'success'  // эрхий хуруу — үйлдэл амжилттай
  // Сул үеийн үйлдлүүд
  | 'sit' | 'read' | 'tea' | 'stretch' | 'phone'

const F = '#3a302a'        // хүрээ (хар биш — зөөлөн)
const W = '#fdfcfa'        // бие
const A = 'var(--accent)'  // чихэвч, AI тэмдэг
const SHOE = '#8b4a2b'
const CHEEK = '#f7b4ad'
const TONGUE = '#f2836f'
const RED = '#d93a32'
const OUT = 13, IN = 8.4   // гарын хүрээ, дүүргэлтийн зузаан

// Шинэ жилийн улирал (УБ цагаар 12/1 – 1/15): Санта малгай
function newYearSeason(now = new Date()): boolean {
  const ub = new Date(now.getTime() + 8 * 3600_000)
  const m = ub.getUTCMonth() + 1, d = ub.getUTCDate()
  return m === 12 || (m === 1 && d <= 15)
}

type Arm = { p: string; d: string; h?: [number, number]; cls?: string }
// Биеийн урд талын гар (мөр: зүүн 64,104 · баруун 96,104)
const DOWN_L = 'M64 104 L58 126 L58 140', DOWN_R = 'M96 104 L102 126 L102 140'
const ARMS: Arm[] = [
  // Зүүн гар
  { p: 'idle sleep listen talk search facepalm tea', d: DOWN_L, h: [58, 142] },
  { p: 'walk', d: DOWN_L, h: [58, 142], cls: 'swing l' },
  { p: 'happy', d: 'M64 104 L60 124 L74 132', h: [76, 132] },
  { p: 'hello', d: 'M64 104 L42 96 L26 74', h: [25, 71], cls: 'wv' },
  { p: 'think', d: 'M64 104 L70 124 L92 122', h: [94, 121] },
  { p: 'warn point success', d: 'M64 104 L54 122 L64 132', h: [65, 133] },
  { p: 'cheer stretch', d: 'M64 104 L44 90 L28 64', h: [27, 61] },
  { p: 'box', d: 'M64 104 L56 126 L62 134' },
  { p: 'notify', d: 'M64 104 L80 120 L100 112', h: [101, 111] },
  { p: 'phone', d: 'M64 104 L62 124 L74 120', h: [75, 119] },
  { p: 'sit', d: 'M64 104 L52 124 L54 136', h: [54, 138] },
  { p: 'read', d: 'M64 104 L60 124 L68 118' },
  // Баруун гар
  { p: 'idle sleep hello', d: DOWN_R, h: [102, 142] },
  { p: 'walk', d: DOWN_R, h: [102, 142], cls: 'swing r' },
  { p: 'happy', d: 'M96 104 L100 124 L86 132', h: [84, 132] },
  { p: 'talk', d: 'M96 104 L112 116 L124 106', h: [126, 104], cls: 'gest' },
  { p: 'listen', d: 'M96 104 L114 112 L121 88', h: [122, 85] },
  { p: 'warn', d: 'M96 104 L106 122 L96 132', h: [95, 133] },
  { p: 'point', d: 'M96 104 L114 94 L130 80', h: [132, 78], cls: 'pt' },
  { p: 'cheer stretch', d: 'M96 104 L116 90 L132 64', h: [133, 61] },
  { p: 'success', d: 'M96 104 L114 112 L118 98', h: [118, 95] },
  { p: 'box', d: 'M96 104 L104 126 L98 134' },
  { p: 'notify', d: 'M96 104 L112 118 L114 104', h: [114, 102] },
  { p: 'phone', d: 'M96 104 L98 124 L86 120', h: [85, 119] },
  { p: 'tea', d: 'M96 104 L110 122 L106 110', h: [105, 108] },
  { p: 'sit', d: 'M96 104 L108 124 L106 136', h: [106, 138] },
  { p: 'read', d: 'M96 104 L100 124 L92 118' },
]
// Толгойн урд гарах гар (нүүр рүү хүрэх)
const OVER: Arm[] = [
  { p: 'think', d: 'M96 104 L104 120 L90 98', h: [88, 95] },
  { p: 'search', d: 'M96 104 L112 104 L104 86', h: [102, 83] },
  { p: 'facepalm', d: 'M96 104 L110 100 L96 66', h: [94, 62] },
]

function ArmShape({ a }: { a: Arm }) {
  return (
    <g data-p={a.p}>
      <g className={a.cls}>
        <path d={a.d} fill="none" stroke={F} strokeWidth={OUT} strokeLinecap="round" strokeLinejoin="round" />
        <path d={a.d} fill="none" stroke={W} strokeWidth={IN} strokeLinecap="round" strokeLinejoin="round" />
        <path d={a.d} fill="none" stroke="#000" strokeOpacity=".06" strokeWidth={IN / 2.4} strokeLinecap="round" strokeLinejoin="round" transform="translate(1.6 1.2)" />
        {a.h && <circle cx={a.h[0]} cy={a.h[1]} r="6.8" fill="url(#ag-ball)" stroke={F} strokeWidth="2.4" />}
      </g>
    </g>
  )
}

export default function AssistantCharacter({ pose }: { pose: AssistantPose }) {
  // Анивчилт: ~5 сек тутамд нэг удаа (сул үед CPU зарцуулахгүй)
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
  const hat = newYearSeason()
  return (
    <svg ref={ref} className="asst-av" data-s={pose} viewBox="0 0 160 215" aria-hidden="true">
      <defs>
        {/* Зөөлөн гэрэл сүүдэр — зүүн дээрээс гэрэлтэй, баруун доош сүүдэртэй */}
        <radialGradient id="ag-head" cx="36%" cy="30%" r="80%"><stop offset="0" stopColor="#ffffff" /><stop offset=".62" stopColor="#f6f3ef" /><stop offset="1" stopColor="#dcd6ce" /></radialGradient>
        <linearGradient id="ag-body" x1="0" y1="0" x2="1" y2=".4"><stop offset="0" stopColor="#ffffff" /><stop offset=".55" stopColor="#f5f2ee" /><stop offset="1" stopColor="#d9d3ca" /></linearGradient>
        <radialGradient id="ag-ball" cx="35%" cy="30%" r="75%"><stop offset="0" stopColor="#ffffff" /><stop offset=".7" stopColor="#f1ede8" /><stop offset="1" stopColor="#d8d1c8" /></radialGradient>
        <linearGradient id="ag-shoe" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#a8623a" /><stop offset="1" stopColor="#6c381d" /></linearGradient>
        <linearGradient id="ag-hat" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f0544b" /><stop offset="1" stopColor="#b5241d" /></linearGradient>
        <radialGradient id="ag-shine" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#fff" stopOpacity=".85" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient>
        <filter id="ag-blur" x="-30%" y="-80%" width="160%" height="260%"><feGaussianBlur stdDeviation="2.6" /></filter>
      </defs>
      <ellipse className="shadow" cx="80" cy="200" rx="34" ry="6" fill="var(--text)" opacity=".16" filter="url(#ag-blur)" />
      <g className="fig" strokeLinejoin="round">
        {/* Сандал (суух, унших) — биеийн ард */}
        <g data-p="sit read" stroke={F} strokeWidth="2.6">
          <path d="M58 170 L54 198 M102 170 L106 198" fill="none" strokeLinecap="round" />
          <rect x="48" y="96" width="64" height="62" rx="16" fill={A} />
          <rect x="40" y="120" width="16" height="46" rx="8" fill={A} />
          <rect x="104" y="120" width="16" height="46" rx="8" fill={A} />
          <rect x="50" y="146" width="60" height="22" rx="9" fill={A} />
        </g>

        {/* Хөл ба гутал (алхахад хөлтэйгөө хамт хөдөлнө) */}
        <g className="step l">
          <path d="M72 146 L70 182" stroke={F} strokeWidth="15" strokeLinecap="round" />
          <path d="M72 146 L70 182" stroke={W} strokeWidth="10" strokeLinecap="round" />
          <path d="M74 148 L72.5 180" stroke="#000" strokeOpacity=".07" strokeWidth="3.4" strokeLinecap="round" />
          <path d="M56 194 Q56 180 69 180 Q81 180 81 194 Z" fill="url(#ag-shoe)" stroke={F} strokeWidth="2.4" />
          <path d="M57 191 L80 191" stroke="#c98a5e" strokeWidth="2.2" />
        </g>
        <g className="step r">
          <path d="M88 146 L90 182" stroke={F} strokeWidth="15" strokeLinecap="round" />
          <path d="M88 146 L90 182" stroke={W} strokeWidth="10" strokeLinecap="round" />
          <path d="M90 148 L92.5 180" stroke="#000" strokeOpacity=".07" strokeWidth="3.4" strokeLinecap="round" />
          <path d="M79 194 Q79 180 91 180 Q104 180 104 194 Z" fill="url(#ag-shoe)" stroke={F} strokeWidth="2.4" />
          <path d="M80 191 L103 191" stroke="#c98a5e" strokeWidth="2.2" />
        </g>

        {/* Бие + AI тэмдэг */}
        <rect x="61" y="94" width="38" height="58" rx="14" fill="url(#ag-body)" stroke={F} strokeWidth="2.8" />
        <ellipse cx="70" cy="128" rx="4" ry="12" fill="url(#ag-shine)" opacity=".7" />
        <rect x="71" y="104" width="18" height="13" rx="3.5" fill={A} />
        <text x="80" y="114" textAnchor="middle" fontFamily="inherit" fontWeight="900" fontSize="9" fill="#fff">AI</text>

        {/* Гар (биеийн урд) */}
        {ARMS.map((a, i) => <ArmShape key={i} a={a} />)}

        {/* Барьсан эд: ачааны хайрцаг, утас (мэдэгдэл / сул үед), ном, аяга */}
        <g data-p="box" stroke={F} strokeWidth="2.6">
          <rect x="58" y="106" width="44" height="34" rx="4" fill="#d4a373" />
          <path d="M58 116 L102 116" stroke="#b07d4f" strokeWidth="2" />
          <path d="M72 124 L84 124 L84 132 L72 132 Z M84 127 L89 127 L92 130 L92 132 L84 132" fill={F} stroke="none" />
          <circle cx="75" cy="133" r="2" fill={F} stroke="none" /><circle cx="88" cy="133" r="2" fill={F} stroke="none" />
          <circle cx="60" cy="130" r="6.8" fill={W} /><circle cx="100" cy="130" r="6.8" fill={W} />
        </g>
        <g data-p="phone" stroke={F} strokeWidth="2.4">
          <rect x="71" y="100" width="18" height="28" rx="4" fill={F} />
          <circle cx="75" cy="119" r="6.6" fill={W} /><circle cx="85" cy="119" r="6.6" fill={W} />
        </g>
        <g data-p="read" stroke={F} strokeWidth="2.2">
          <path d="M60 104 L80 108 L100 104 L100 128 L80 132 L60 128 Z" fill="#2f4a7a" />
          <path d="M80 109 L64 106 L64 126 L80 129 Z M80 109 L96 106 L96 126 L80 129 Z" fill="#fbfaf7" />
          <circle cx="66" cy="118" r="6.6" fill={W} /><circle cx="94" cy="118" r="6.6" fill={W} />
        </g>
        <g data-p="tea" stroke={F} strokeWidth="2.4">
          <rect x="98" y="96" width="14" height="15" rx="3" fill="#fbfaf7" />
          <path d="M112 99 Q118 99 118 103.5 Q118 108 112 107" fill="none" />
          <path d="M100 100 L110 100" stroke={A} strokeWidth="2.8" />
          <circle cx="104" cy="110" r="6.6" fill={W} />
          <g className="steam" fill="none" strokeWidth="1.8" opacity=".5" strokeLinecap="round">
            <path d="M102 92 Q100 88 102 85 Q104 82 102 79" /><path d="M108 92 Q106 88 108 85 Q110 82 108 79" />
          </g>
        </g>
        {/* Эрхий хуруу (амжилттай) */}
        <g data-p="success">
          <rect x="114" y="80" width="8" height="14" rx="4" fill={W} stroke={F} strokeWidth="2.6" />
          <path d="M126 82 L131 77 M127 90 L134 90 M124 76 L125 70" stroke={A} strokeWidth="2.4" strokeLinecap="round" />
        </g>

        {/* Толгой */}
        <rect x="44" y="24" width="72" height="68" rx="24" fill="url(#ag-head)" stroke={F} strokeWidth="2.9" />
        <ellipse cx="57" cy="78" rx="7" ry="4" fill="url(#ag-shine)" opacity=".6" />
        {/* Чихэвч */}
        <path d="M40 62 A40 40 0 0 1 120 62" fill="none" stroke={F} strokeWidth="5" strokeLinecap="round" />
        <rect x="33" y="47" width="15" height="31" rx="7.5" fill={A} stroke={F} strokeWidth="2.8" />
        <rect x="112" y="47" width="15" height="31" rx="7.5" fill={A} stroke={F} strokeWidth="2.8" />
        <rect x="37" y="53" width="6" height="19" rx="3" fill="#000" opacity=".2" />
        <rect x="117" y="53" width="6" height="19" rx="3" fill="#000" opacity=".2" />
        <ellipse cx="38" cy="52" rx="2.6" ry="4" fill="#fff" opacity=".45" />
        <ellipse cx="117" cy="52" rx="2.6" ry="4" fill="#fff" opacity=".45" />
        <path d="M40 77 Q42 92 58 92" fill="none" stroke={F} strokeWidth="3" strokeLinecap="round" />
        <rect x="56" y="88" width="10" height="7.5" rx="3.7" fill={F} />
        <circle className="led" cx="40.5" cy="52" r="2.2" />

        {/* Санта малгай */}
        {hat && (
          <g stroke={F} strokeWidth="2.6">
            <path d="M48 31 Q52 6 82 2 Q106 -1 120 12 L130 24 Q117 18 109 22 Q112 27 112 31 Z" fill="url(#ag-hat)" />
            <path d="M68 9 Q80 5 92 6" fill="none" stroke="#fff" strokeWidth="1.8" opacity=".35" />
            <rect x="42" y="25" width="76" height="13" rx="6.5" fill="#fff" />
            <circle cx="131" cy="25" r="7" fill="#fff" />
          </g>
        )}

        {/* Хацар */}
        <g fill={CHEEK} opacity=".75"><ellipse cx="58" cy="71" rx="6.5" ry="3.8" /><ellipse cx="102" cy="71" rx="6.5" ry="3.8" /></g>
        {/* Хөмсөг */}
        <g stroke={F} strokeWidth="3.6" strokeLinecap="round" fill="none">
          <g data-p="idle hello listen talk point walk notify box read phone sit sleep"><path d="M60 46 Q67 41.5 74 44" /><path d="M86 44 Q93 41.5 100 46" /></g>
          <g data-p="happy cheer success tea stretch"><path d="M60 44 Q67 39 74 42" /><path d="M86 42 Q93 39 100 44" /></g>
          <g data-p="warn facepalm"><path d="M60 47 Q67 44.5 74 41.5" /><path d="M86 41.5 Q93 44.5 100 47" /></g>
          <g data-p="think search"><path d="M60 47 Q67 45.5 74 47" /><path d="M86 43 Q93 38 100 41" /></g>
        </g>
        {/* Нүд — нээлттэй */}
        <g data-p="idle hello listen think talk warn point walk notify box read phone sit">
          <g className="look"><g className="blink">
            <ellipse cx="68" cy="58" rx="4.6" ry="6" fill={F} /><ellipse cx="92" cy="58" rx="4.6" ry="6" fill={F} />
            <circle cx="69.8" cy="55.4" r="1.6" fill="#fff" /><circle cx="93.8" cy="55.4" r="1.6" fill="#fff" />
          </g></g>
        </g>
        {/* Нүд — нэгийг нь ирмэсэн (амжилттай, хайх) */}
        <g data-p="success search">
          <ellipse cx="68" cy="58" rx="4.6" ry="6" fill={F} /><circle cx="69.8" cy="55.4" r="1.6" fill="#fff" />
          <path d="M87 59 Q92 53.5 97 59" fill="none" stroke={F} strokeWidth="3.2" strokeLinecap="round" />
        </g>
        <g stroke={F} strokeWidth="3.2" strokeLinecap="round" fill="none">
          <g data-p="happy cheer tea"><path d="M63 59 Q68 53 73 59" /><path d="M87 59 Q92 53 97 59" /></g>
          <g data-p="sleep facepalm stretch"><path d="M63 58 Q68 62.5 73 58" /><path d="M87 58 Q92 62.5 97 58" /></g>
        </g>
        {/* Ам */}
        <g stroke={F} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <path data-p="idle listen point walk box sit phone read happy search" d="M71 72 Q80 80 89 72" fill="none" />
          <path data-p="tea" d="M74 73 Q80 77 86 73" fill="none" />
          <g data-p="hello cheer success notify"><path d="M68 70 Q80 87 92 70 Z" fill={F} strokeWidth="2.2" /><ellipse cx="80" cy="80" rx="5.6" ry="3" fill={TONGUE} stroke="none" /></g>
          <g data-p="talk"><g className="mt"><path d="M70 71 Q80 85 90 71 Z" fill={F} strokeWidth="2.2" /><ellipse cx="80" cy="78.5" rx="5" ry="2.6" fill={TONGUE} stroke="none" /></g></g>
          <path data-p="think" d="M74 76 Q78 73 82 76 Q85 78.5 88 75.5" fill="none" />
          <ellipse data-p="warn" cx="80" cy="76" rx="3.4" ry="4" fill={F} stroke="none" />
          <path data-p="facepalm" d="M73 75 Q80 79.5 87 75" fill="none" />
          <ellipse data-p="stretch" cx="80" cy="76" rx="5" ry="6.2" fill={F} stroke="none" />
          <ellipse data-p="sleep" cx="80" cy="76" rx="2.8" ry="2.2" fill={F} stroke="none" />
        </g>

        {/* Нүүр рүү хүрэх гар + томруулдаг шил */}
        {OVER.map((a, i) => <ArmShape key={`o${i}`} a={a} />)}
        {/* Мэдэгдлийн утас — толгойн урд */}
        <g data-p="notify" stroke={F} strokeWidth="2.6">
          <rect x="106" y="70" width="22" height="36" rx="5" fill={F} />
          <rect x="109" y="74" width="16" height="28" rx="2.5" fill="#fff" stroke="none" />
          <path d="M113 92 Q113 82 117 82 Q121 82 121 92 Z M112 92 L122 92 M116 95 L118 95" fill={A} stroke={A} strokeWidth="1.8" />
          <circle cx="114" cy="102" r="6.6" fill={W} />
          <path d="M132 70 L137 65 M133 78 L140 77 M129 64 L130 58" stroke={A} strokeWidth="2.4" strokeLinecap="round" />
        </g>
        <g data-p="search" stroke={F}>
          <path d="M102 83 L94 72" strokeWidth="6" strokeLinecap="round" />
          <circle cx="86" cy="60" r="14" fill="#cfe8f7" fillOpacity=".55" strokeWidth="4" />
          <path d="M79 54 Q82 50 87 50" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      </g>

      {/* Эргэн тойрны тэмдэгүүд */}
      <g data-p="listen" fill="none" stroke={A} strokeWidth="3" strokeLinecap="round">
        <path className="bar" d="M132 74 Q137 81 132 88" /><path className="bar" d="M138 70 Q145 81 138 92" />
      </g>
      <g data-p="think"><text className="dot" x="132" y="60" fontFamily="inherit" fontWeight="900" fontSize="26" fill={A}>?</text></g>
      <g data-p="talk" stroke={A} strokeWidth="2.6">
        <path d="M122 38 Q122 30 130 30 L146 30 Q154 30 154 38 L154 46 Q154 54 146 54 L134 54 L127 60 L128 54 Q122 53 122 46 Z" fill="#fff" />
        <circle className="dot" cx="131" cy="42" r="2.4" fill={A} stroke="none" /><circle className="dot" cx="138" cy="42" r="2.4" fill={A} stroke="none" /><circle className="dot" cx="145" cy="42" r="2.4" fill={A} stroke="none" />
      </g>
      <g data-p="hello" stroke={F} strokeWidth="2.4" strokeLinecap="round"><path d="M8 62 L14 66 M8 76 L15 76 M14 52 L17 58" /></g>
      <g data-p="warn"><g className="wm"><circle cx="138" cy="48" r="12" fill={A} /><text x="138" y="55" textAnchor="middle" fontFamily="inherit" fontWeight="900" fontSize="19" fill="#fff">!</text></g></g>
      <g data-p="facepalm"><path className="drop" d="M124 40 Q129 48 129 52 A5 5 0 0 1 119 52 Q119 48 124 40 Z" fill="#7dd3fc" stroke={F} strokeWidth="1.6" /></g>
      <g data-p="cheer happy">
        <rect className="sp" x="18" y="40" width="6" height="3" rx="1.5" fill="#f59e0b" transform="rotate(-30 21 41)" />
        <rect className="sp" x="136" y="44" width="6" height="3" rx="1.5" fill="#22c55e" transform="rotate(25 139 45)" />
        <rect className="sp" x="30" y="20" width="6" height="3" rx="1.5" fill="#a855f7" transform="rotate(40 33 21)" />
        <rect className="sp" x="126" y="16" width="6" height="3" rx="1.5" fill="#ef4444" transform="rotate(-20 129 17)" />
        <rect className="sp" x="142" y="70" width="6" height="3" rx="1.5" fill="#3b82f6" transform="rotate(60 145 71)" />
        <rect className="sp" x="14" y="76" width="6" height="3" rx="1.5" fill={A} transform="rotate(10 17 77)" />
      </g>
      <g data-p="sleep" fill="var(--muted)" fontFamily="inherit" fontWeight="900">
        <text className="zz" x="30" y="40" fontSize="14">z</text><text className="zz" x="17" y="26" fontSize="18">z</text><text className="zz" x="2" y="12" fontSize="23">Z</text>
      </g>
    </svg>
  )
}
