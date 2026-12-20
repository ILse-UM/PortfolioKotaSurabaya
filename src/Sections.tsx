import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import * as maplibre from 'maplibre-gl'
import type { Map as LibreMap } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { areaBounds, chapters, kawasanRows, kawasanText, menuLinks, stats } from './content'
import type { Chapter } from './content'

maplibre.setWorkerUrl(workerUrl)

export const basemap = 'https://tiles.openfreemap.org/styles/bright'
const shell = 'mx-auto w-full max-w-[1440px] px-6 sm:px-12 lg:px-[72px]'
const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

// Muncul pelan saat masuk layar.
export function Reveal({ children, delay = 0, className = '' }: { children: ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || reduced() || typeof IntersectionObserver === 'undefined') { setShown(true); return }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setShown(true); io.disconnect() } }, { threshold: .15 })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return <div ref={ref} style={{ transitionDelay: `${delay}ms` }} className={`motion-safe:transition-[opacity,translate] motion-safe:duration-1000 motion-safe:ease-out ${shown ? 'translate-y-0 opacity-100' : 'opacity-0 motion-safe:translate-y-10'} ${className}`}>{children}</div>
}

/* ---------- Bilah atas + menu layar penuh (gaya Red Dot) ---------- */
export function TopBar() {
  const [open, setOpen] = useState(false)
  const [solid, setSolid] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const on = () => setSolid(window.scrollY > window.innerHeight * .8)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  useEffect(() => {
    if (!open) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); button.current?.focus() } }
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', key)
    return () => { document.body.style.overflow = ''; window.removeEventListener('keydown', key) }
  }, [open])
  const light = !solid && !open
  return <>
    <header className={`fixed inset-x-0 top-0 z-40 border-b motion-safe:transition-colors motion-safe:duration-500 ${open ? 'border-forest/15 bg-paper text-forest' : light ? 'border-white/20 bg-transparent text-white' : 'border-forest/10 bg-paper/95 text-forest backdrop-blur'}`}>
      <div className="relative mx-auto flex h-14 max-w-[1600px] items-center justify-between px-5 sm:px-8">
        <button ref={button} type="button" aria-expanded={open} aria-controls="site-menu" aria-label={open ? 'Tutup menu' : 'Buka menu'} onClick={() => setOpen(!open)} className="grid size-11 place-items-center">
          <span aria-hidden="true" className="grid w-6 gap-[7px]"><span className={`h-px bg-current motion-safe:transition-transform ${open ? 'translate-y-[4px] rotate-45' : ''}`} /><span className={`h-px bg-current motion-safe:transition-transform ${open ? '-translate-y-[4px] -rotate-45' : ''}`} /></span>
        </button>
        <a href="#beranda" onClick={() => setOpen(false)} className="absolute left-1/2 -translate-x-1/2 font-serif text-[22px] tracking-[.28em] uppercase">Sarudu·Baras</a>
        <a href="#peta" className="inline-flex min-h-11 items-center text-xs font-semibold tracking-[.18em] uppercase">Peta</a>
      </div>
    </header>
    <nav id="site-menu" aria-label="Menu utama" hidden={!open} className="fixed inset-0 z-30 overflow-y-auto bg-paper pt-14 text-forest motion-safe:animate-[fade_.4s_ease-out]">
      <ul className="mx-auto flex min-h-[calc(100svh-3.5rem)] max-w-[1000px] flex-col items-center justify-center gap-1 px-6 py-10 text-center">
        {menuLinks.map(({ id, label }, i) => <li key={id}>
          <a href={`#${id}`} onClick={() => setOpen(false)} style={{ animationDelay: `${80 + i * 70}ms` }} className="block font-serif text-[clamp(38px,7vw,84px)] leading-[1.15] font-light motion-safe:animate-[rise_.7s_ease-out_both] hover:italic hover:text-flame">{label}</a>
        </li>)}
      </ul>
    </nav>
  </>
}

export function CtaBar() {
  return <a href="#peta" className="fixed inset-x-0 bottom-0 z-30 flex h-11 items-center justify-center gap-3 border-t-[3px] border-sun bg-flame text-sm font-medium tracking-wide text-white motion-safe:transition-colors hover:bg-forest">Jelajahi peta <span aria-hidden="true">→</span></a>
}

/* ---------- Galeri: tumpukan kartu miring + tab bernomor ---------- */
const slides = [
  { file: 'sarudu-baras', title: 'Bentang kawasan', alt: 'Ilustrasi lanskap sungai dan perkebunan yang terinspirasi dari Sulawesi Barat' },
  { file: 'kawasan-0', title: 'Kelokan sungai', alt: 'Ilustrasi sungai berkelok di antara pepohonan dan perkebunan' },
  { file: 'kawasan-4', title: 'Kaki perbukitan', alt: 'Ilustrasi permukiman dan lahan terbuka di kaki perbukitan' },
  { file: 'kawasan-1', title: 'Jalan permukiman', alt: 'Ilustrasi jalan permukiman dengan pepohonan tropis' },
  { file: 'kawasan-2', title: 'Hasil kebun', alt: 'Ilustrasi tangan petani memegang tandan buah sawit' },
  { file: 'kawasan-3', title: 'Barisan kebun', alt: 'Ilustrasi barisan pepohonan di perkebunan tropis dari udara' },
  { file: 'kawasan-5', title: 'Tepian sungai', alt: 'Ilustrasi aliran air dan vegetasi di tepian sungai' },
]

export function CardStack() {
  const [i, setI] = useState(0)
  const n = slides.length
  const go = (d: number) => setI(v => (v + d + n) % n)
  const tabs = useRef<HTMLDivElement>(null)
  useEffect(() => { (tabs.current?.children[i] as HTMLElement | undefined)?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }) }, [i])
  return <section id="galeri" tabIndex={-1} aria-roledescription="carousel" aria-label="Galeri" onKeyDown={e => { if (e.key === 'ArrowLeft') go(-1); if (e.key === 'ArrowRight') go(1) }} className="relative h-svh min-h-[560px] scroll-mt-0 overflow-hidden bg-forest text-white">
    {slides.map((c, k) => <img key={c.file} src={`/images/${c.file}.webp`} alt="" aria-hidden="true" className="absolute inset-0 size-full scale-110 object-cover blur-md transition-opacity duration-1000" style={{ opacity: k === i ? .55 : 0 }} />)}
    <div className="absolute inset-0 bg-black/40" />
    <div className="absolute left-6 top-20 z-30 max-w-[15rem] sm:left-12 lg:left-[72px]">
      <p className="text-xs font-semibold tracking-[.2em] uppercase">Galeri</p>
    </div>
    <div className="absolute inset-x-0 top-[50%] -translate-y-1/2 grid place-items-center">
      <div className="relative aspect-[3/4] w-[min(56vw,300px)] sm:w-[min(30vw,360px)]">
        {slides.map((c, k) => {
          let d = k - i
          if (d > n / 2) d -= n
          if (d < -n / 2) d += n
          const far = Math.abs(d) > 2
          return <img key={c.file} src={`/images/${c.file}.webp`} alt={k === i ? c.alt : ''} aria-hidden={k !== i} loading={k === i ? 'eager' : 'lazy'} className="absolute inset-0 size-full rounded-[2px] object-cover shadow-2xl transition-all duration-700 ease-out" style={{ transform: `translateX(${d * 34}px) rotate(${d * 5}deg) scale(${1 - Math.abs(d) * .04})`, zIndex: 10 - Math.abs(d), opacity: far ? 0 : 1, filter: `brightness(${k === i ? 1 : .6})`, pointerEvents: 'none' }} />
        })}
        <h2 key={i} aria-live="polite" className="absolute inset-x-0 top-1/2 z-20 -translate-y-1/2 text-center font-serif text-[clamp(40px,7vw,104px)] leading-none font-light tracking-[.01em] whitespace-nowrap uppercase motion-safe:animate-[rise_.9s_ease-out_both]" style={{ marginInline: '-50%' }}>{slides[i].title}</h2>
      </div>
    </div>
    <div className="absolute inset-x-0 bottom-0 z-30 flex items-end gap-4 px-6 pb-16 sm:px-12 lg:px-[72px]">
      <div ref={tabs} role="tablist" aria-label="Pilih gambar" className="flex min-w-0 flex-1 gap-6 overflow-x-auto [scrollbar-width:none]">
        {slides.map((c, k) => <button key={c.file} role="tab" aria-selected={k === i} onClick={() => setI(k)} className={`min-w-[8.5rem] shrink-0 border-t pt-3 text-left transition-colors ${k === i ? 'border-white text-white' : 'border-white/30 text-white/55 hover:text-white'}`}>
          <span className="mr-3 text-[11px] tabular-nums">{String(k + 1).padStart(2, '0')}</span><span className="font-serif text-lg uppercase">{c.title}</span>
        </button>)}
      </div>
      <div className="flex shrink-0 gap-2">
        <button type="button" aria-label="Sebelumnya" onClick={() => go(-1)} className="grid size-11 place-items-center rounded-full border border-white/40 hover:bg-white/15"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M20 12H5m6-6-6 6 6 6"/></svg></button>
        <button type="button" aria-label="Berikutnya" onClick={() => go(1)} className="grid size-11 place-items-center rounded-full border border-white/40 hover:bg-white/15"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12h15m-6-6 6 6-6 6"/></svg></button>
      </div>
    </div>
  </section>
}

/* ---------- Kawasan ---------- */
function CountUp({ value, decimals }: { value: number; decimals: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [n, setN] = useState(reduced() ? value : 0)
  useEffect(() => {
    const el = ref.current
    if (!el || reduced() || typeof IntersectionObserver === 'undefined') { setN(value); return }
    const io = new IntersectionObserver(([en]) => {
      if (!en.isIntersecting) return
      io.disconnect()
      const t0 = performance.now()
      const tick = (t: number) => {
        const k = Math.min(1, (t - t0) / 1800)
        setN(value * (1 - Math.pow(1 - k, 3)))
        if (k < 1) requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    }, { threshold: .5 })
    io.observe(el)
    return () => io.disconnect()
  }, [value])
  return <span ref={ref}>{n.toLocaleString('id-ID', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}</span>
}

function OrientationMap() {
  const host = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!host.current) return
    let map: LibreMap | undefined
    let raf = 0
    const timer = setTimeout(() => setFailed(true), 14000)
    try {
      const [w, s, e, n] = areaBounds
      map = new maplibre.Map({ container: host.current, style: basemap, center: [(w + e) / 2, (s + n) / 2], zoom: 6.4, interactive: false, attributionControl: { compact: true } })
      map.on('load', () => {
        clearTimeout(timer); setFailed(false)
        map!.addSource('pt', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [(w + e) / 2, (s + n) / 2] } } })
        map!.addLayer({ id: 'pt-ring', type: 'circle', source: 'pt', paint: { 'circle-radius': 10, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': '#14679f', 'circle-stroke-width': 2 } })
        map!.addLayer({ id: 'pt-dot', type: 'circle', source: 'pt', paint: { 'circle-radius': 9, 'circle-color': '#14679f', 'circle-stroke-color': '#fff', 'circle-stroke-width': 3 } })
        if (!reduced()) {
          const start = performance.now()
          const tick = (t: number) => {
            const k = Math.max(0, t - start) % 2200 / 2200
            map!.setPaintProperty('pt-ring', 'circle-radius', 8 + k * 38)
            map!.setPaintProperty('pt-ring', 'circle-stroke-opacity', Math.max(0, Math.min(1, 1 - k)))
            raf = requestAnimationFrame(tick)
          }
          raf = requestAnimationFrame(tick)
        }
      })
    } catch { setFailed(true) }
    return () => { clearTimeout(timer); cancelAnimationFrame(raf); map?.remove(); map = undefined }
  }, [])
  return <div className="relative h-[70svh] min-h-[420px] lg:h-[88svh] overflow-hidden bg-[#e3e9df]">
    <div ref={host} style={{ position: 'absolute', inset: 0 }} role="img" aria-label="Peta orientasi: Kawasan Transmigrasi Sarudu Baras di pesisir barat Sulawesi" />
    {failed && <p role="status" className="absolute inset-x-4 bottom-4 bg-paper px-4 py-3 text-sm">Peta tidak termuat. Area kajian ada di pesisir barat Sulawesi Barat.</p>}
  </div>
}

export function Kawasan() {
  return <section id="kawasan" tabIndex={-1} aria-labelledby="kawasan-title" className="scroll-mt-14 bg-paper pt-24 sm:pt-36">
    <div className={`${shell} text-center`}>
      <Reveal><h2 id="kawasan-title" className="mx-auto max-w-4xl font-serif text-[clamp(34px,5.4vw,76px)] leading-[1.08] font-light tracking-[-.01em]">Tiga kecamatan, <em className="font-light">satu</em> kawasan</h2></Reveal>
      <Reveal delay={150}><p className="mx-auto mt-8 max-w-2xl text-base leading-[1.9] text-moss sm:text-lg">{kawasanText}</p></Reveal>
    </div>
    <dl className={`${shell} mt-20 grid grid-cols-2 gap-y-12 border-y border-forest/15 py-14 lg:grid-cols-4`}>
      {stats.map((s, i) => <Reveal key={s.label} delay={i * 100} className="px-2 text-center lg:[&:not(:first-child)]:border-l lg:border-forest/15">
        <dd className="font-serif text-[clamp(44px,6vw,92px)] leading-none font-light [font-variant-numeric:lining-nums]"><CountUp value={s.value} decimals={s.decimals} /></dd>
        <dd className="mt-2 text-sm font-semibold tracking-[.16em] text-flame uppercase">{s.unit}</dd>
        <dt className="mt-3 text-sm text-moss">{s.label}</dt>
      </Reveal>)}
    </dl>
    <div className="mt-16 grid sm:mt-24 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <Reveal><OrientationMap /></Reveal>
      <Reveal delay={120} className="flex items-center bg-paper px-8 py-12 sm:px-14">
        <ul className="w-full divide-y divide-forest/15">
          {kawasanRows.map(([k, v]) => <li key={k} className="grid gap-1 py-4 sm:grid-cols-[110px_1fr]"><span className="text-xs font-semibold tracking-[.18em] text-flame uppercase">{k}</span><span className="font-serif text-xl leading-snug">{v}</span></li>)}
        </ul>
      </Reveal>
    </div>
  </section>
}

/* ---------- Cerita lewat peta ---------- */
// Lapisan peta dasar (style "bright") yang disorot per bab.
const emphasis: Record<Chapter['highlight'], [string, string, unknown][]> = {
  none: [],
  sungai: [['waterway-river', 'line-color', '#0f6bb8'], ['waterway-river', 'line-width', 4], ['waterway-stream-canal', 'line-color', '#0f6bb8'], ['waterway-stream-canal', 'line-width', 3], ['waterway-other', 'line-color', '#0f6bb8'], ['waterway-other', 'line-width', 2.5]],
  jalan: [['highway-trunk', 'line-color', '#d9480f'], ['highway-trunk', 'line-width', 5], ['highway-primary', 'line-color', '#d9480f'], ['highway-primary', 'line-width', 5], ['highway-secondary-tertiary', 'line-color', '#e8590c'], ['highway-secondary-tertiary', 'line-width', 3]],
  permukiman: [['landuse-residential', 'fill-color', '#f4b6a0'], ['landuse-residential', 'fill-opacity', 1], ['building', 'fill-color', '#c0392b'], ['building-top', 'fill-color', '#c0392b']],
  ekonomi: [['landcover-wood', 'fill-color', '#5bb16a'], ['landcover-grass', 'fill-color', '#a9d27a']],
}
const touched = [...new Set(Object.values(emphasis).flat().map(([l, p]) => `${l}|${p}`))]

// Batas kawasan, ditelusuri dari peta topografi laporan.
export function addBoundary(map: LibreMap) {
  map.addSource('kawasan', { type: 'geojson', data: '/kawasan.geojson' })
  map.addLayer({ id: 'kawasan-fill', type: 'fill', source: 'kawasan', paint: { 'fill-color': '#ffffff', 'fill-opacity': .07 } })
  map.addLayer({ id: 'kawasan-casing', type: 'line', source: 'kawasan', paint: { 'line-color': '#ffffff', 'line-width': 4 } })
  map.addLayer({ id: 'kawasan-line', type: 'line', source: 'kawasan', paint: { 'line-color': '#005ae6', 'line-width': 2.5, 'line-dasharray': [3, 2] } })
}

export function CeritaPeta() {
  const host = useRef<HTMLDivElement>(null)
  const mapRef = useRef<LibreMap | null>(null)
  const base = useRef(new Map<string, unknown>())
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [active, setActive] = useState(0)
  const els = useRef<(HTMLElement | null)[]>([])

  useEffect(() => {
    if (!host.current) return
    const c = chapters[0]
    const timer = setTimeout(() => setFailed(true), 14000)
    let map: LibreMap | undefined
    try {
      map = new maplibre.Map({ container: host.current, style: basemap, center: c.center, zoom: c.zoom, interactive: false, attributionControl: { compact: true } })
      mapRef.current = map
      map.on('load', () => {
        clearTimeout(timer); setFailed(false)
        touched.forEach(k => { const [l, p] = k.split('|'); try { base.current.set(k, map!.getPaintProperty(l, p as never)) } catch { /* lapisan tidak ada */ } })
        addBoundary(map!)
        setReady(true)
      })
    } catch { setFailed(true) }
    return () => { clearTimeout(timer); map?.remove(); mapRef.current = null }
  }, [])

  useEffect(() => {
    const list = els.current.filter(Boolean) as HTMLElement[]
    const io = new IntersectionObserver(entries => {
      entries.forEach(e => { if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.i)) })
    }, { rootMargin: '-45% 0px -45% 0px' })
    list.forEach(el => io.observe(el))
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    const c = chapters[active]
    touched.forEach(k => { const [l, p] = k.split('|'); try { map.setPaintProperty(l, p as never, base.current.get(k) as never) } catch { /* abaikan */ } })
    emphasis[c.highlight].forEach(([l, p, v]) => { try { map.setPaintProperty(l, p as never, v as never) } catch { /* abaikan */ } })
    map.flyTo({ center: c.center, zoom: c.zoom, duration: reduced() ? 0 : 2600, essential: false })
  }, [active, ready])

  return <section id="cerita" tabIndex={-1} aria-label="Cerita lewat peta" className="relative mt-24 scroll-mt-14 sm:mt-36">
    <div className="sticky top-0 h-svh w-full bg-[#e3e9df]">
      <div ref={host} style={{ position: 'absolute', inset: 0 }} role="img" aria-label={`Peta cerita: ${chapters[active].title}`} />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/25 via-transparent to-transparent" />
      {failed && !ready && <p role="status" className="absolute inset-0 grid place-items-center p-6 text-center text-sm">Peta tidak termuat. Ceritanya tetap bisa dibaca.</p>}
    </div>
    <ol className="relative z-10 -mt-[100svh]">
      {chapters.map((c, i) => <li key={c.id} data-i={i} ref={el => { els.current[i] = el }} className="flex min-h-svh items-end px-5 pb-20 sm:items-center sm:px-12 sm:pb-0 lg:px-[72px]">
        <Reveal className="w-full max-w-[460px]">
          <article className="bg-paper/95 p-8 shadow-xl backdrop-blur sm:p-11">
            <p className="font-serif text-lg tracking-[.2em] text-flame">{String(i + 1).padStart(2, '0')}</p>
            <h3 className="mt-3 font-serif text-[clamp(30px,3.4vw,44px)] leading-[1.1] font-light">{c.title}</h3>
            <p className="mt-5 text-base leading-[1.85] text-moss">{c.body}</p>
          </article>
        </Reveal>
      </li>)}
    </ol>
  </section>
}
