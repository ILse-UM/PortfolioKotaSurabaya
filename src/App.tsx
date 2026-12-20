import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import * as maplibre from 'maplibre-gl'
import type { Map as LibreMap } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { Kawasan, CeritaPeta, CardStack, TopBar, CtaBar, Reveal, addBoundary } from './Sections'

const satellite = { version: 8 as const, sources: { sat: { type: 'raster' as const, tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 19, attribution: 'Imagery © Esri, Maxar, Earthstar Geographics' } }, layers: [{ id: 'sat', type: 'raster' as const, source: 'sat' }] }
const GlbPreview = lazy(()=>import('./GlbPreview'))
const referencePond = { file:'kolam-retensi-lelejae.glb', name:'Kolam Retensi Lelejae' }
const tpsModel = { file:'tps3r.glb', name:'TPS3R', shared:true }
const kolamModel = { ...referencePond, shared:true }
const facilityModels: Record<string,{file:string;name:string;shared?:boolean}> = {
  'IPAM Rencana Bulu Taba': { file:'ipam-bulu-taba.glb', name:'IPAM Rencana Bulu Taba' },
  IPLT: { file:'iplt-sarudu-baras.glb', name:'IPLT Sarudu–Baras' },
  'TPS3R 1': tpsModel,
  'TPS3R 2': tpsModel,
  'Bank Sampah 3': { file:'bank-sampah-3.glb', name:'Bank Sampah 3' },
  'Kolam Retensi Sumber Sari': kolamModel,
  'Kolam Retensi Karave': kolamModel,
  'Kolam Retensi Balanti': kolamModel,
}

type Point = [number, number]
type Volume = { rings: Point[][]; base: number; height: number }
const facilityTypes = ['Kolam retensi', 'IPLT', 'Bank sampah', 'TPS3R', 'Air bersih', 'Kualitas udara', 'Greenbelt'] as const
type Category = (typeof facilityTypes)[number] | 'Impor'
type Place = { id: string; name: string; category: Category; area: string; position: Point; description: string; volumes: Volume[]; imported?: boolean }
const filters = ['Semua', ...facilityTypes] as const
type Filter = 'Semua' | Category
const markerColors: Record<Category,string> = { 'Kolam retensi': '#245b80', IPLT: '#804a2d', 'Bank sampah': '#27624f', TPS3R: '#584278', 'Air bersih': '#236b72', 'Kualitas udara': '#8a6a1f', Greenbelt: '#3f7a2e', Impor: '#454545' }

// Points.shp (WGS84), with feature names from Points.dbf, in source order.
const sourcePoints: [string, number, number, number][] = [
  ['Kolam Retensi Sumber Sari',119.42213888900005,-1.4354722219999303,0],
  ['Kolam Retensi Karave',119.413555556,-1.4836111109999592,0],
  ['Kolam Retensi Balanti',119.37593333300003,-1.5712499999999636,0],
  ['IPLT',119.37465889100008,-1.572751581999967,1],
  ['Bank Sampah 7',119.33996014100002,-1.5137503949999314,2],
  ['Bank Sampah 2',119.32744095400007,-1.593000682999957,2],
  ['TPS3R 1',119.33312285800002,-1.4772222219999662,3],
  ['Bank Sampah 1',119.35792279300004,-1.4685441999999398,2],
  ['Bank Sampah 5',119.46585879400004,-1.508290354999929,2],
  ['Bank Sampah 4',119.4275873150001,-1.6007791189999807,2],
  ['Bank Sampah 3',119.36403471400003,-1.4898881939999455,2],
  ['Bank Sampah 6',119.41242461000003,-1.5615347089999432,2],
  ['Bank Sampah 8',119.38253956300002,-1.6210444149999717,2],
  ['TPS3R 2',119.3720434080001,-1.5671036929999786,3],
  ['IPAM Sub Unit IKK Rencana',119.47050737200003,-1.491654303999951,4],
  ['IKK Baras',119.32295542600002,-1.608597490999955,4],
  ['SPKUA',119.32710482200002,-1.5829444669999475,5],
  ['Greenbelt Bambakoro',119.2934258250001,-1.421641640999951,6],
  ['Greenbelt Baras',119.32574654100006,-1.5889081369999758,6],
  ['IPAM Rencana Bulu Taba',119.40690466800004,-1.480293010999958,4],
  ['RWH Komunal Balanti',119.44991666700002,-1.597722221999959,4],
]
const places: Place[] = sourcePoints.map(([name,lng,lat,symbol],i)=>({
  id: `point-${i+1}`, name, position:[lng,lat], category: facilityTypes[symbol],
  area: '5 Aspek', description: facilityModels[name]?.shared
    ? 'Model referensi dipakai bersama oleh beberapa titik sejenis; file tidak menyebut titik mana yang dimaksud.'
    : facilityModels[name] ? 'Model GLB dari lampiran ditampilkan di panel pratinjau.' : 'Belum ada model 3D yang terhubung ke titik ini.',
  volumes: [],
}))

function pointExtent(entries: Place[]) {
  const xs = entries.map(p=>p.position[0]), ys = entries.map(p=>p.position[1])
  const dx = Math.max(.001,(Math.max(...xs)-Math.min(...xs))*.18), dy = Math.max(.001,(Math.max(...ys)-Math.min(...ys))*.18)
  return { west:Math.min(...xs)-dx, east:Math.max(...xs)+dx, south:Math.min(...ys)-dy, north:Math.max(...ys)+dy }
}
const region = pointExtent(places)
const initialCenter: Point = [(region.east+region.west)/2,(region.north+region.south)/2]
const shell = 'mx-auto w-full max-w-[1440px] px-5 sm:px-10 lg:px-[72px]'

function Icon({ name, size = 20 }: { name: string; size?: number }) {
  const paths: Record<string, ReactNode> = {
    arrow: <><path d="M4 12h15m-6-6 6 6-6 6"/></>,
    diagonal: <path d="M6 18 18 6M8 6h10v10"/>,
    down: <path d="M12 4v15m-6-6 6 6 6-6"/>,
    pin: <><path d="M20 10c0 5-8 10-8 10S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></>,
    cube: <><path d="m12 2 9 5v10l-9 5-9-5V7Zm0 10 9-5m-9 5L3 7m9 5v10"/></>,
    upload: <><path d="M12 16V3m-5 5 5-5 5 5M4 15v5a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-5"/></>,
    video: <><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3Z"/></>,
    plus: <path d="M12 5v14M5 12h14"/>,
    minus: <path d="M5 12h14"/>,
    target: <><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/></>,
    close: <path d="m6 6 12 12M18 6 6 18"/>,
    expand: <path d="M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4"/>,
    rotate: <path d="M3 11a9 9 0 1 1 2 7m-2-7V5m0 6h6"/>,
  }
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>
}

function Brand() {
  return <a href="#beranda" aria-label="Sarudu–Baras, beranda" className="inline-flex min-h-11 shrink-0 items-center gap-2.5">
    <svg aria-hidden="true" width="42" height="42" viewBox="0 0 42 42" fill="none"><rect width="42" height="42" rx="9" fill="currentColor"/><path d="m8 25 9-9 6 6 5-5 6 8M8 32c6-4 9-4 14-1s8 3 12 0" stroke="var(--color-paper)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/><circle cx="27" cy="11" r="2" fill="var(--color-paper)"/></svg>
    <span className="flex flex-col"><span className="text-[22px] leading-none font-extrabold tracking-[-.055em]">sarudu–baras.</span><span className="mt-1 text-xs leading-none font-semibold tracking-wider">PROFIL KAWASAN</span></span>
  </a>
}

function SectionHeading({ id, children }: { id: string; children: ReactNode }) {
  return <h2 id={id} className="font-serif text-[clamp(34px,5vw,68px)] leading-[1.08] font-light tracking-[-.01em]">{children}</h2>
}

function ModelDialog({ place, onClose }: { place: Place | null; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const model = place ? facilityModels[place.name] : undefined
  useEffect(() => {
    const el = dialog.current
    if (!place || !el) return
    document.body.style.overflow = 'hidden'
    if (!el.open) el.showModal()
    return () => { document.body.style.overflow = '' }
  }, [place])
  return <dialog ref={dialog} aria-labelledby="model-title" onClose={onClose} onClick={event=>{if(event.target===dialog.current) dialog.current?.close()}} className="m-auto h-[88svh] w-[min(1100px,94vw)] max-w-none overflow-hidden rounded-2xl bg-paper p-0 text-forest shadow-2xl backdrop:bg-black/60">
    {place && model && <div className="flex h-full flex-col">
      <div className="flex items-start justify-between gap-4 px-5 py-4 sm:px-8">
        <div>
          <p className="text-xs font-semibold tracking-[.2em] text-flame uppercase">{place.category}</p>
          <h2 id="model-title" className="mt-1 font-serif text-3xl leading-tight font-light sm:text-4xl">{place.name}</h2>
          {model.shared && <p className="mt-1 text-sm text-moss">Model referensi, dipakai bersama titik sejenis.</p>}
        </div>
        <button type="button" autoFocus onClick={()=>dialog.current?.close()} aria-label="Tutup pratinjau 3D" className="grid size-11 shrink-0 place-items-center rounded-full border border-forest/25 hover:bg-forest/10"><Icon name="close"/></button>
      </div>
      <div className="relative flex min-h-0 flex-1 flex-col border-y border-forest/15">
        <Suspense fallback={<p role="status" className="p-4 text-sm font-semibold">Memuat penampil 3D…</p>}>
          <GlbPreview key={model.file} file={model.file} name={model.name}/>
        </Suspense>
      </div>
    </div>}
  </dialog>
}

function LandmarkPopup({ place, onClose }: { place: Place; onClose: () => void }) {
  const closeButton = useRef<HTMLButtonElement>(null)
  useEffect(() => { closeButton.current?.focus({ preventScroll: true }) }, [place.id])
  return <div id="landmark-popup" role="dialog" aria-labelledby="landmark-popup-title" onKeyDown={event=>{
    if (event.key === 'Escape') { event.stopPropagation(); onClose() }
  }} className="absolute inset-x-3 bottom-9 z-10 max-w-[360px] rounded-xl border border-forest/20 bg-paper p-4 text-forest shadow-lg sm:left-5 sm:right-auto sm:w-[360px]">
    <button ref={closeButton} type="button" onClick={onClose} aria-label="Tutup detail landmark" className="absolute right-2 top-2 grid size-11 place-items-center rounded-full hover:bg-forest/10"><Icon name="close"/></button>
    <p className="flex items-center gap-2 pr-10 text-xs font-extrabold tracking-wider uppercase"><span className="size-2 shrink-0 rounded-full" style={{background:markerColors[place.category]}}/>{place.category} / {place.area}</p>
    <h3 id="landmark-popup-title" className="mt-1 break-words pr-10 text-2xl leading-tight font-bold tracking-tight">{place.name}</h3>
    <p className="mt-2 text-sm leading-relaxed font-semibold text-moss">{place.description}</p>
    <p className="mt-2 text-sm font-semibold tabular-nums text-moss">{place.position[1].toFixed(6)}° lintang, {place.position[0].toFixed(6)}° bujur</p>
  </div>
}

function MapView({ visible, selected, detailsId, onPick, children }: { visible: Place[]; selected: string; detailsId?: string; onPick: (id: string, trigger: HTMLButtonElement) => void; children?: ReactNode }) {
  const host = useRef<HTMLDivElement>(null)
  const instance = useRef<LibreMap | null>(null)
  const markerButtons = useRef(new Map<string, HTMLButtonElement>())
  const pick = useRef(onPick)
  useEffect(() => { pick.current = onPick }, [onPick])
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const fit = (map: LibreMap, entries: Place[] = places) => {
    if (!entries.length) return
    const bounds = new maplibre.LngLatBounds()
    entries.forEach(p=>bounds.extend(p.position))
    map.fitBounds(bounds,{ padding: 58, maxZoom: 13, duration: 0 })
  }
  useEffect(() => {
    if (!host.current) return
    let map: LibreMap | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      map = new maplibre.Map({ container: host.current, style: satellite, center: initialCenter, zoom: 10.8, pitch: 0, bearing: 0, dragRotate: false, pitchWithRotate: false, touchPitch: false, maxPitch: 0, scrollZoom: false, attributionControl: { compact: true } })
      instance.current = map
      map.touchZoomRotate.disableRotation()
      timer = setTimeout(()=>setFailed(true), 14000)
      map.on('load', () => {
        if (timer) clearTimeout(timer)
        addBoundary(map!)
        setFailed(false)
        setReady(true)
      })
    } catch {
      setFailed(true)
    }
    return () => { if (timer) clearTimeout(timer); map?.remove(); instance.current = null }
  }, [])
  const selectedPlace = visible.find(p=>p.id===selected)
  useEffect(() => {
    if (!ready || !instance.current) return
    const all = visible.some(p=>p.imported) ? visible : places
    fit(instance.current,all)
  }, [ready, visible])
  const picked = useRef(false)
  useEffect(() => {
    const map = instance.current
    if (!ready || !map || !selectedPlace || !picked.current) return
    map.flyTo({ center: selectedPlace.position, zoom: Math.max(map.getZoom(), 13), speed: .8, curve: 1.3, essential: false })
  }, [ready, selectedPlace])
  useEffect(() => {
    const map = instance.current
    if (!map || !ready) return
    const markers = visible.map(p=>{
      const el = document.createElement('button')
      el.type = 'button'
      el.setAttribute('aria-label',p.name)
      el.setAttribute('aria-haspopup','dialog')
      el.className = 'grid size-11 cursor-pointer place-items-center rounded-full focus-visible:outline-forest'
      const dot = document.createElement('span')
      dot.style.background = markerColors[p.category]
      dot.className = 'grid size-8 place-items-center rounded-full border-2 border-white font-sans text-xs font-extrabold text-white shadow-md'
      dot.textContent = p.imported ? 'S' : String(places.indexOf(p)+1).padStart(2,'0')
      el.append(dot)
      el.onclick = ()=>{ picked.current = true; pick.current(p.id,el) }
      markerButtons.current.set(p.id,el)
      return new maplibre.Marker({element:el}).setLngLat(p.position).addTo(map)
    })
    return () => { markers.forEach(m=>m.remove()); markerButtons.current.clear() }
  }, [visible, ready])
  useEffect(() => {
    markerButtons.current.forEach((button,id)=>{
      const current = id===selected
      button.setAttribute('aria-pressed',String(current))
      button.setAttribute('aria-expanded',String(id===detailsId))
      for (const token of ['ring-2','ring-forest','ring-offset-1']) button.firstElementChild?.classList.toggle(token,current)
      button.style.zIndex = current ? '1' : ''
    })
  }, [selected, detailsId, visible, ready])

  const fallbackRegion = visible.some(p=>p.imported) ? pointExtent(visible) : region
  return <div className="relative min-h-[480px] overflow-hidden bg-[#eeeeec] lg:min-h-[640px]">
    <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(to_right,#d6d6d3_1px,transparent_1px),linear-gradient(to_bottom,#d6d6d3_1px,transparent_1px)] bg-size-[32px_32px]" />
    <div ref={host} aria-label="Peta interaktif 2D titik 5 Aspek" className={`absolute inset-0 ${ready ? '' : 'invisible'}`}/>
    {!ready && visible.map(p=><button key={p.id} onClick={event=>{ picked.current = true; onPick(p.id,event.currentTarget) }} aria-label={p.name} aria-haspopup="dialog" aria-expanded={detailsId===p.id} aria-pressed={p.id===selected} className="absolute grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full" style={{left:`${(p.position[0]-fallbackRegion.west)/(fallbackRegion.east-fallbackRegion.west)*100}%`,top:`${(fallbackRegion.north-p.position[1])/(fallbackRegion.north-fallbackRegion.south)*100}%`}}><span style={{background:markerColors[p.category]}} className={`grid size-8 place-items-center rounded-full border-2 border-white text-xs font-extrabold text-white shadow-md ${p.id===selected ? 'ring-2 ring-forest ring-offset-1' : ''}`}>{p.imported ? 'S' : String(places.indexOf(p)+1).padStart(2,'0')}</span></button>)}
    <span className="pointer-events-none absolute left-3 top-3 flex items-center gap-2 rounded-md bg-white px-3 py-2 text-xs font-extrabold tracking-widest shadow-sm"><span className="size-2 rounded-full bg-[#39795c]"/> {ready ? 'PETA 2D' : failed ? 'PETA SKEMATIS' : 'MEMUAT PETA 2D'}</span>
    {ready && <div className="absolute right-3 top-3 grid overflow-hidden rounded-lg border border-forest/15 bg-white shadow-sm">
      {[['plus','Perbesar',()=>instance.current?.zoomIn({duration:0})],['minus','Perkecil',()=>instance.current?.zoomOut({duration:0})],['target','Atur ulang tampilan peta',()=>{if(instance.current) fit(instance.current,visible.some(p=>p.imported)?visible:places)}]].map(([icon,label,action])=><button key={String(icon)} aria-label={String(label)} onClick={action as ()=>void} className="grid size-11 place-items-center border-b border-forest/10 last:border-0 hover:bg-[#e7eee3]"><Icon name={String(icon)} size={17}/></button>)}
    </div>}
    {failed && !ready && !detailsId && <p role="status" className="absolute bottom-3 left-3 right-3 w-fit rounded bg-paper px-3 py-2 text-sm font-bold">Peta jaringan tidak tersedia. Titik tetap bisa dipilih.</p>}
    {children}
  </div>
}

function VideoStage() {
  const [ready, setReady] = useState(false)
  return <section id="hero-video" aria-labelledby="hero-title" className="relative isolate flex min-h-[max(100svh,420px)] items-end overflow-hidden bg-forest text-white">
    <img src="/videos/hero-poster.webp" alt="" fetchPriority="high" className="absolute inset-0 -z-30 size-full object-cover" />
    <video autoPlay muted loop playsInline preload="auto" src="/videos/hero-720.webm" aria-hidden="true" onCanPlay={event=>{
      setReady(true)
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) event.currentTarget.pause()
    }} className={`absolute inset-0 -z-20 size-full object-cover motion-safe:transition-opacity motion-safe:duration-[1500ms] ${ready ? 'opacity-100' : 'opacity-0'}`} />
    <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-black/70 via-black/15 to-black/30" />
    <div className="w-full px-6 pb-24 sm:px-12 lg:px-[72px]">
      <h1 id="hero-title" className="max-w-4xl font-serif text-[clamp(52px,9vw,150px)] leading-[.98] font-light tracking-[-.015em] motion-safe:animate-[rise_1.4s_ease-out_both]">Sarudu <em className="font-light">&amp; Baras</em></h1>
    </div>
    <a href="#kawasan" aria-label="Gulir ke bawah" className="absolute bottom-14 right-6 flex items-center gap-3 text-xs font-semibold tracking-[.2em] uppercase sm:right-12 lg:right-[72px]">Gulir <span aria-hidden="true" className="h-10 w-px origin-top bg-white motion-safe:animate-[grow_2s_ease-in-out_infinite]"/></a>
  </section>
}

const creators: {id: string; name: string; role: string; nrp: string; portrait?: string}[] = [
  {id:'01', name:'Hafizh Zaky Handoko', role:'Ketua Tim, Tenaga Ahli Pengelolaan Kualitas Udara', nrp:'5014231106', portrait:'/tim/zaky.webp'},
  {id:'02', name:'Muhammad Hizza Aryaafi Tsaqif', role:'Tenaga Ahli Sistem Drainase', nrp:'5014231062', portrait:'/tim/hizza.webp'},
  {id:'03', name:'Made Wianda Indiraningtyas', role:'Tenaga Ahli Pengelolaan Limbah Padat dan B3', nrp:'5014231105', portrait:'/tim/made.webp'},
  {id:'04', name:'Ghefira Fahdah', role:'Tenaga Ahli Sistem Penyediaan Air Minum', nrp:'5014231113', portrait:'/tim/ghefira.webp'},
  {id:'05', name:'Muhammad Zulhilmi Aldin Sakha', role:'Tenaga Ahli Sistem Pengelolaan Air Limbah', nrp:'5014231121', portrait:'/tim/zulhilmi.webp'},
]

function CreatorPortrait({ name, role, portrait }: { name: string; role: string; portrait?: string }) {
  const [failed,setFailed] = useState(false)
  const initials = name.split(' ').filter(w=>w.length>2).slice(0,2).map(w=>w[0]).join('')
  return <figure className="text-center">
    <div className="relative aspect-square">
      <div className="absolute inset-0 overflow-hidden rounded-full border-[6px] border-white bg-[#e7ece3] shadow-sm">
        {portrait && !failed ? <img src={portrait} alt={`Potret ${name}`} loading="lazy" onError={()=>setFailed(true)} className="size-full object-cover"/> :
          <span aria-hidden="true" className="grid size-full place-items-center font-serif text-4xl text-moss">{initials}</span>}
      </div>
    </div>
    <figcaption className="mt-4 text-balance"><span className="block text-sm font-bold leading-tight">{name}</span><span className="mt-1 block text-xs text-moss">{role}</span></figcaption>
  </figure>
}

const archives = [
  { title: 'Buku gambar', url: 'https://drive.google.com/file/d/1hOU6PHnRWTqhDTo_SH4wMAkbQG_52SCX/view?usp=drive_link' },
  { title: 'Laporan akhir', url: 'https://drive.google.com/file/d/1Tkenq-8EhI9T_8SvWjtERbGzpYqafm4Y/view?usp=drive_link' },
  { title: 'Laporan K3L', url: 'https://drive.google.com/file/d/1hrGbgqKfr3XgaOe_CsSBbPnhqNLgRVyy/view?usp=drive_link' },
]

function ArchiveSection() {
  const row = 'flex items-center justify-between gap-4 py-5 font-serif text-2xl'
  return <section id="arsip" tabIndex={-1} aria-labelledby="archive-title" className={`${shell} scroll-mt-14 pb-14 sm:pb-20`}>
    <div className="border-t border-forest/20 pt-8 sm:pt-10">
      <SectionHeading id="archive-title">Arsip</SectionHeading>
    </div>
    <ul className="mt-8 divide-y divide-forest/15 border-y border-forest/15">
      {archives.map(a => <li key={a.title}>{a.url
        ? <a href={a.url} target="_blank" rel="noreferrer" className={`${row} hover:text-flame`}>{a.title}<span aria-hidden="true">↗</span></a>
        : <span className={`${row} text-moss`}>{a.title}<span className="font-sans text-sm">Belum tersedia</span></span>}</li>)}
    </ul>
  </section>
}

function CreatorSection() {
  return <section id="kreator" tabIndex={-1} aria-labelledby="creator-title" className={`${shell} scroll-mt-4 pb-14 sm:pb-20`}>
    <div className="border-t border-forest/20 pt-8 sm:pt-10">
      <SectionHeading id="creator-title">Tim</SectionHeading>
    </div>
    <img src="/logo-svara-bumi.webp" alt="PT Svara Bumi Konsultan" width="600" height="173" className="mt-4 h-14 w-auto mix-blend-multiply sm:h-16"/>
    <p className="mt-3 text-sm text-moss">Departemen Teknik Lingkungan, ITS.</p>
    <ul className="mt-12 flex flex-wrap justify-center gap-x-4 gap-y-10 sm:-mx-7 sm:flex-nowrap lg:-mx-12">
      {creators.map(c => <li key={c.id} className="w-[150px] sm:w-0 sm:max-w-[260px] sm:flex-1"><CreatorPortrait name={c.name} role={c.role} portrait={c.portrait}/></li>)}
    </ul>
  </section>
}

export default function App() {
  const [filter,setFilter] = useState<Filter>('Semua')
  const [selected,setSelected] = useState(places[0].id)
  const [detailsId, setDetailsId] = useState<string | null>(null)
  const [modelId, setModelId] = useState<string | null>(null)
  const landmarkTrigger = useRef<HTMLButtonElement | null>(null)
  const visible = useMemo(()=>places.filter(p=>filter==='Semua' || p.category===filter),[filter])
  const active = visible.find(p=>p.id===selected) ?? visible[0]
  const detailedPlace = visible.find(place=>place.id===detailsId)

  return <div id="beranda" tabIndex={-1}>
    <TopBar />
    <main>
      <VideoStage />
      <CardStack />
      <Kawasan />
      <CeritaPeta />

      <section aria-labelledby="map-title" className="pb-20 pt-24 sm:pb-28 sm:pt-36">
        <div id="peta" tabIndex={-1} className={`${shell} scroll-mt-14 text-center`}>
          <Reveal><SectionHeading id="map-title">Peta fasilitas</SectionHeading></Reveal>
        </div>
        <div className={`${shell} mt-10 flex flex-wrap items-center justify-center gap-x-4 gap-y-1`} aria-label="Filter fasilitas">
          {filters.map(f=><button type="button" key={f} onClick={()=>{setFilter(f);setDetailsId(null)}} aria-pressed={filter===f} className={`min-h-11 border-b px-2 text-sm font-medium tracking-wide ${filter===f ? 'border-forest text-forest' : 'border-transparent text-moss hover:text-forest'}`}>{f}</button>)}
        </div>
        <div className="mt-6 border-y border-forest/15">
          <MapView visible={visible} selected={active?.id ?? ''} detailsId={detailedPlace?.id} onPick={(id,trigger)=>{
            landmarkTrigger.current = trigger
            setSelected(id)
            const place = places.find(p=>p.id===id)
            if (place && facilityModels[place.name]) { setDetailsId(null); setModelId(id) } else setDetailsId(id)
          }}>
            {detailedPlace && <LandmarkPopup place={detailedPlace} onClose={()=>{
              setDetailsId(null)
              landmarkTrigger.current?.focus({ preventScroll: true })
            }}/>}
          </MapView>
        </div>
      </section>
      <ModelDialog place={places.find(p=>p.id===modelId) ?? null} onClose={()=>{setModelId(null); landmarkTrigger.current?.focus({ preventScroll: true })}} />

      <ArchiveSection />
      <CreatorSection />
    </main>
    <footer className="border-t border-forest/15 bg-paper pb-11 text-forest">
      <div className={`${shell} flex flex-wrap items-center justify-between gap-x-8 gap-y-4 py-10`}>
        <p className="font-serif text-2xl tracking-[.2em] uppercase">Sarudu·Baras</p>
        <img src="/logo-svara-bumi.webp" alt="PT Svara Bumi Konsultan" width="600" height="173" loading="lazy" className="h-10 w-auto mix-blend-multiply"/>
        <p className="text-sm text-moss">Pasangkayu, Sulawesi Barat</p>
        <a href="#beranda" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium hover:underline">Kembali ke atas <Icon name="diagonal" size={17}/></a>
      </div>
    </footer>
    <CtaBar />
  </div>
}
