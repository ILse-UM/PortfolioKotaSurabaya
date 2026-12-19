import { createContext, lazy, Suspense, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import * as maplibre from 'maplibre-gl'
import type { Map as LibreMap } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import shp from 'shpjs'

const GlbPreview = lazy(()=>import('./GlbPreview'))
const referencePond = { file:'kolam-retensi-lelejae.glb', name:'Kolam Retensi Lelejae' }
const tpsModel = { file:'tps3r.glb', name:'TPS3R', shared:true }
const facilityModels: Record<string,{file:string;name:string;shared?:boolean}> = {
  'IPAM Rencana Bulu Taba': { file:'ipam-bulu-taba.glb', name:'IPAM Rencana Bulu Taba' },
  IPLT: { file:'iplt-sarudu-baras.glb', name:'IPLT Sarudu–Baras' },
  'TPS3R 1': tpsModel,
  'TPS3R 2': tpsModel,
}

type Point = [number, number]
type Volume = { rings: Point[][]; base: number; height: number }
const facilityTypes = ['Kolam retensi', 'IPLT', 'Bank sampah', 'TPS3R', 'Air bersih'] as const
type Category = (typeof facilityTypes)[number] | 'Impor'
type Place = { id: string; name: string; category: Category; area: string; position: Point; description: string; volumes: Volume[]; imported?: boolean }
const filters = ['Semua', ...facilityTypes] as const
type Filter = 'Semua' | Category
const markerColors: Record<Category,string> = { 'Kolam retensi': '#245b80', IPLT: '#804a2d', 'Bank sampah': '#27624f', TPS3R: '#584278', 'Air bersih': '#236b72', Impor: '#454545' }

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
  ['IPAM Rencana Bulu Taba',119.40690466800004,-1.480293010999958,5],
  ['RWH Komunal Balanti',119.44991666700002,-1.597722221999959,6],
]
const places: Place[] = sourcePoints.map(([name,lng,lat,symbol],i)=>({
  id: `point-${i+1}`, name, position:[lng,lat], category: facilityTypes[Math.min(symbol,4)],
  area: '5 Aspek', description: facilityModels[name]?.shared
    ? 'Model referensi TPS3R digunakan pada kedua titik. File tidak menyebut lokasi TPS3R 1 atau TPS3R 2.'
    : facilityModels[name] ? 'Model GLB dari lampiran ditampilkan di panel pratinjau.' : 'Belum ada model 3D yang terhubung ke titik ini.',
  volumes: [],
}))
const storyChapters: {title:string; text:string; note:string; center:Point; zoom:number}[] = [
  { title:'Dari Mamuju Utara ke Pasangkayu', text:'Sarudu dan Baras berada di Kabupaten Pasangkayu, yang sebelumnya bernama Mamuju Utara. Nama lama memberi konteks saat membaca arsip dan peta terdahulu.', note:'Pandangan regional · Sulawesi Barat', center:[119.35,-1.43], zoom:9 },
  { title:'Dari aliran sungai ke pesisir', text:'Baca aliran air dari daratan ke sisi pesisir. Di peta fasilitas, titik kolam retensi memberi petunjuk lokasi kajian drainase, tetapi tidak menunjukkan batas genangan.', note:'Orientasi hidrologi · bukan peta bahaya', center:[119.27,-1.51], zoom:10 },
  { title:'Koridor yang menghubungkan', text:'Jalan Trans Sulawesi menjadi rujukan untuk membaca hubungan antarpermukiman. Perhatikan jalan penghubung dari koridor utama menuju fasilitas dan pusat kegiatan warga.', note:'Jaringan jalan pada peta dasar', center:[119.35,-1.53], zoom:11 },
  { title:'Jejak tumbuhnya permukiman', text:'Peta saat ini menjadi titik awal. Untuk membedakan pola lama dan baru, bandingkan citra bertanggal dan petakan perubahan di sekitar jalan utama, kebun, dan pusat layanan.', note:'Arsip historis belum tersedia · peta menunjukkan konteks saat ini', center:[119.40,-1.53], zoom:11.2 },
]
const civicPlaces = [
  {title:'Pasar', text:'Pertemuan hasil kebun, pedagang, dan kebutuhan harian.'},
  {title:'Masjid', text:'Ruang ibadah dan kegiatan sosial warga.'},
  {title:'Sekolah', text:'Titik layanan pendidikan yang perlu dibaca bersama akses pejalan kaki.'},
  {title:'Puskesmas', text:'Layanan kesehatan primer dan akses dari desa sekitar.'},
  {title:'Kantor camat', text:'Pusat layanan administrasi di tingkat kecamatan.'},
]
const studyThemes = [
  ['Sungai dan banjir','Catat riwayat genangan, aliran keluar, dan kondisi sempadan sebelum menentukan lokasi intervensi.'],
  ['Akses jalan','Tinjau titik putus, kondisi jalan saat hujan, dan rute menuju layanan dasar.'],
  ['Ruang terbuka','Cari peluang ruang teduh dan aman untuk kegiatan warga tanpa mengganggu aliran air.'],
  ['Peluang lahan','Saring lahan berdasarkan tata ruang, status kepemilikan, risiko, dan akses sebelum mengusulkan pengembangan.'],
]

function pointExtent(entries: Place[]) {
  const xs = entries.map(p=>p.position[0]), ys = entries.map(p=>p.position[1])
  const dx = Math.max(.001,(Math.max(...xs)-Math.min(...xs))*.18), dy = Math.max(.001,(Math.max(...ys)-Math.min(...ys))*.18)
  return { west:Math.min(...xs)-dx, east:Math.max(...xs)+dx, south:Math.min(...ys)-dy, north:Math.max(...ys)+dy }
}
const region = pointExtent(places)
const initialCenter: Point = [(region.east+region.west)/2,(region.north+region.south)/2]
const shell = 'mx-auto w-full max-w-[1440px] px-5 sm:px-10 lg:px-[72px]'
const snapshots = [
  { file: 'kawasan-1', label: 'Jalan permukiman', alt: 'Ilustrasi jalan permukiman dengan pepohonan tropis' },
  { file: 'kawasan-2', label: 'Hasil kebun', alt: 'Ilustrasi tangan petani memegang tandan buah sawit' },
  { file: 'kawasan-3', label: 'Barisan perkebunan', alt: 'Ilustrasi barisan pepohonan di perkebunan tropis dari udara' },
  { file: 'kawasan-5', label: 'Tepian sungai', alt: 'Ilustrasi aliran air dan vegetasi di tepian sungai' },
]
const photoStrip = [
  { file: 'sarudu-baras', label: 'Bentang kawasan', alt: 'Ilustrasi lanskap sungai dan perkebunan yang terinspirasi dari Sulawesi Barat', wide: true },
  { file: 'kawasan-0', label: 'Kelokan sungai', alt: 'Ilustrasi sungai berkelok di antara pepohonan dan perkebunan', wide: true },
  { file: 'kawasan-4', label: 'Kaki perbukitan', alt: 'Ilustrasi permukiman dan lahan terbuka di kaki perbukitan', wide: false, delay: 180 },
  ...snapshots.map((photo,i)=>({ ...photo, wide:false, delay:300+i*100 })),
]
type GalleryPhoto = { file: string; alt: string }
const PhotoPreviewContext = createContext<(photo: GalleryPhoto) => void>(()=>{})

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

function SectionTag({ children }: { children: ReactNode }) {
  return <p className="flex items-center gap-2.5 text-sm font-extrabold tracking-[.15em] uppercase"><span className="h-[3px] w-6 bg-flame" />{children}</p>
}

function Model({ place, angle }: { place: Place; angle: number }) {
  const geometry = useMemo(() => {
    const pts = place.volumes.flatMap(v => v.rings.flat())
    const bounds = pts.reduce((b,[x,y]) => [Math.min(b[0],x), Math.max(b[1],x), Math.min(b[2],y), Math.max(b[3],y)], [Infinity,-Infinity,Infinity,-Infinity])
    const cx = (bounds[0]+bounds[1])/2, cy = (bounds[2]+bounds[3])/2
    const h = Math.max(...place.volumes.map(v=>v.height))
    const scale = Math.min(155 / Math.max(1, Math.hypot(bounds[1]-bounds[0],bounds[3]-bounds[2])), 112 / Math.max(1,h))
    const rad = angle * Math.PI / 180
    const rotate = ([x,y]: Point) => [(x-cx)*Math.cos(rad)-(y-cy)*Math.sin(rad), (x-cx)*Math.sin(rad)+(y-cy)*Math.cos(rad)]
    const project = (point: Point,z: number) => { const [x,y]=rotate(point); return [150+x*scale, 114+(y*.46-z)*scale+h*scale/2] }
    const path = (pts: number[][]) => `M${pts.map(p=>p.join(',')).join('L')}Z`
    const faces = place.volumes.flatMap(v => {
      const top = v.rings.map(r => path(r.map(p=>project(p,v.height)))).join(' ')
      const sides = v.rings.flatMap((ring, i) => ring.map((a,j) => {
        const b = ring[(j+1)%ring.length]
        const [ax,ay]=rotate(a), [bx,by]=rotate(b)
        const d = [project(a,v.base),project(b,v.base),project(b,v.height),project(a,v.height)]
        return { path: path(d), depth: (ay+by)/2+i*.001, color: bx > ax ? '#8b8b89' : '#575755' }
      }))
      return [{ height:v.height, base:v.base, sides, top }]
    }).sort((a,b)=>a.base-b.base)
    return faces
  }, [angle,place])
  return <div className="relative min-h-[300px] flex-1 overflow-hidden bg-[#eeeeec] bg-[radial-gradient(circle,#b7b7b3_1px,transparent_1px)] bg-size-[14px_14px] lg:min-h-0">
      <svg viewBox="0 0 300 214" className="absolute inset-0 size-full" role="img" aria-label={`Pratinjau tiga dimensi ${place.name}`}>
        <path d="m33 141 117-52 117 52-117 52Z" fill="#ddddd9" stroke="#ababaa"/><path d="M91 115l117 52m0-52L91 167M62 128l117 52M238 128l-117 52M121 102l117 52m-59-52L62 154" stroke="#bfbfbc"/>
        {geometry.map((item,i) => <g key={i} stroke="#383837" strokeWidth=".65" strokeLinejoin="round">
          {item.sides.sort((a,b)=>a.depth-b.depth).map((f,j)=><path key={j} d={f.path} fill={f.color}/>)}
          {item.top && <path d={item.top} fill="#c9c9c5" fillRule="evenodd"/>}
        </g>)}
      </svg>
  </div>
}

function LandmarkPopup({ place, angle, onRotate, onClose }: { place: Place; angle: number; onRotate: (angle: number) => void; onClose: () => void }) {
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
    {(place.volumes.length>0 || facilityModels[place.name]) && <div className="mt-2 flex items-center gap-2 border-t border-forest/15">
      <label className="flex min-w-0 flex-1 items-center gap-2 text-sm font-bold">Rotasi 3D <input className="h-11 min-w-0 flex-1 cursor-ew-resize accent-forest" type="range" min="0" max="359" value={angle} onChange={event=>onRotate(+event.target.value)} aria-valuetext={`${angle} derajat`}/></label>
      <button type="button" onClick={()=>onRotate(35)} aria-label="Reset rotasi" className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-forest/10"><Icon name="rotate" size={16}/></button>
    </div>}
  </div>
}

function PointPreview({ place }: { place: Place }) {
  return <div role="img" aria-label={`Penanda ${place.name}; model 3D tidak tersedia`} className="relative min-h-[300px] flex-1 bg-[#eeeeec] bg-[radial-gradient(circle,#b7b7b3_1px,transparent_1px)] bg-size-[14px_14px] lg:min-h-0">
    <svg aria-hidden="true" viewBox="0 0 300 214" className="absolute inset-0 size-full">
      <path d="m38 141 112-47 112 47-112 47Z" fill="#ddd" stroke="#aaa"/>
      <ellipse cx="150" cy="139" rx="25" ry="9" fill="#c2c2c0"/>
      <g transform="translate(109 58) scale(3.4)" fill={markerColors[place.category]} stroke="#fff" strokeWidth=".6"><path d="M20 10c0 5-8 10-8 10S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5" fill="#fff"/></g>
    </svg>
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
      map = new maplibre.Map({ container: host.current, style: 'https://tiles.openfreemap.org/styles/positron', center: initialCenter, zoom: 10.8, pitch: 0, bearing: 0, dragRotate: false, pitchWithRotate: false, touchPitch: false, maxPitch: 0, scrollZoom: false, attributionControl: { compact: true } })
      instance.current = map
      map.touchZoomRotate.disableRotation()
      timer = setTimeout(()=>setFailed(true), 14000)
      map.on('load', () => {
        if (timer) clearTimeout(timer)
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
  useEffect(() => {
    if (ready && selectedPlace && instance.current && !instance.current.getBounds().contains(selectedPlace.position)) {
      instance.current.jumpTo({ center: selectedPlace.position })
    }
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
      el.onclick = ()=>pick.current(p.id,el)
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
  return <div className="relative min-h-[390px] overflow-hidden bg-[#eeeeec] lg:min-h-[490px]">
    <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(to_right,#d6d6d3_1px,transparent_1px),linear-gradient(to_bottom,#d6d6d3_1px,transparent_1px)] bg-size-[32px_32px]" />
    <div ref={host} aria-label="Peta interaktif 2D titik 5 Aspek" className={`absolute inset-0 ${ready ? '' : 'invisible'}`}/>
    {!ready && visible.map(p=><button key={p.id} onClick={event=>onPick(p.id,event.currentTarget)} aria-label={p.name} aria-haspopup="dialog" aria-expanded={detailsId===p.id} aria-pressed={p.id===selected} className="absolute grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full" style={{left:`${(p.position[0]-fallbackRegion.west)/(fallbackRegion.east-fallbackRegion.west)*100}%`,top:`${(fallbackRegion.north-p.position[1])/(fallbackRegion.north-fallbackRegion.south)*100}%`}}><span style={{background:markerColors[p.category]}} className={`grid size-8 place-items-center rounded-full border-2 border-white text-xs font-extrabold text-white shadow-md ${p.id===selected ? 'ring-2 ring-forest ring-offset-1' : ''}`}>{p.imported ? 'S' : String(places.indexOf(p)+1).padStart(2,'0')}</span></button>)}
    <span className="pointer-events-none absolute left-3 top-3 flex items-center gap-2 rounded-md bg-white px-3 py-2 text-xs font-extrabold tracking-widest shadow-sm"><span className="size-2 rounded-full bg-[#39795c]"/> {ready ? 'PETA 2D' : failed ? 'PETA SKEMATIS' : 'MEMUAT PETA 2D'}</span>
    {ready && <div className="absolute right-3 top-3 grid overflow-hidden rounded-lg border border-forest/15 bg-white shadow-sm">
      {[['plus','Perbesar',()=>instance.current?.zoomIn({duration:0})],['minus','Perkecil',()=>instance.current?.zoomOut({duration:0})],['target','Atur ulang tampilan peta',()=>{if(instance.current) fit(instance.current,visible.some(p=>p.imported)?visible:places)}]].map(([icon,label,action])=><button key={String(icon)} aria-label={String(label)} onClick={action as ()=>void} className="grid size-11 place-items-center border-b border-forest/10 last:border-0 hover:bg-[#e7eee3]"><Icon name={String(icon)} size={17}/></button>)}
    </div>}
    {failed && !ready && !detailsId && <p role="status" className="absolute bottom-3 left-3 right-3 w-fit rounded bg-paper px-3 py-2 text-sm font-bold">Peta jaringan tidak tersedia. Titik tetap bisa dipilih.</p>}
    {children}
  </div>
}

function importPlaces(data: unknown): Place[] {
  type RawFeature = { properties?: Record<string,unknown>; geometry?: { type: string; coordinates: unknown } }
  const layers = (Array.isArray(data) ? data : [data]) as {features?: RawFeature[]}[]
  return layers.flatMap(layer=>layer.features || []).slice(0,100).flatMap((feature,i) => {
    const geo = feature.geometry
    if (!geo || !['Polygon','MultiPolygon'].includes(geo.type)) return []
    const polys = (geo.type==='Polygon' ? [geo.coordinates] : geo.coordinates) as Point[][][]
    if (!Array.isArray(polys)) return []
    const points = polys.flat(2)
    if (!points.length || points.some(p=>!Array.isArray(p)||!Number.isFinite(p[0])||!Number.isFinite(p[1])||Math.abs(p[0])>180||Math.abs(p[1])>90)) return []
    let minX=180, maxX=-180, minY=90, maxY=-90
    points.forEach(([x,y])=>{minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y)})
    const position: Point = [(minX+maxX)/2,(minY+maxY)/2]
    const props = Object.fromEntries(Object.entries(feature.properties || {}).map(([key,value])=>[key.toLowerCase(),value]))
    const height = Number(props.height ?? props.tinggi ?? props['building:height'])
    const levels = Number(props.levels ?? props.lantai ?? props['building:levels'])
    const known = (Number.isFinite(height) && height>0) || (Number.isFinite(levels)&&levels>0)
    const meters = height>0 && Number.isFinite(height) ? height : levels>0 && Number.isFinite(levels) ? levels*3 : 10
    const volumes = polys.flatMap(poly=>{
      const rings = poly.filter(r=>r.length>=4).map(r=>r.slice(0,-1).map(([x,y]): Point=>[(x-position[0])*111320*Math.cos(position[1]*Math.PI/180),(position[1]-y)*110574]))
      return rings.length ? [{ rings, base:0, height:meters }] : []
    })
    if (!volumes.length) return []
    return [{id:`shp-${i}`,name:String(props.nama ?? props.name ?? `Bangunan ${i+1}`).slice(0,100), position, category:'Impor', area:'Shapefile lokal', description:known ? `Bentuk diekstrusi dari poligon dengan tinggi ${meters} m${!(height>0) ? ' (estimasi dari jumlah lantai)' : ''}.` : 'Bentuk diekstrusi dari poligon. Tinggi menggunakan asumsi 10 m karena atribut tinggi tidak tersedia.', volumes, imported:true}]
  })
}

function playPhotoMotion(frame: HTMLDivElement | null, delay: number) {
  if (!frame || typeof frame.animate !== 'function') return
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  if (reducedMotion.matches || frame.getAnimations().some(animation=>animation.playState==='running')) return

  const animation = frame.animate([
    { transform: 'translateY(0)', easing: 'ease-in-out' },
    { transform: 'translateY(-6px)', offset: .48, easing: 'ease-in-out' },
    { transform: 'translateY(0)' },
  ], { duration: 1450, delay })
  const onPreferenceChange = () => { if (reducedMotion.matches) animation.cancel() }
  const cleanup = () => reducedMotion.removeEventListener('change', onPreferenceChange)
  reducedMotion.addEventListener('change', onPreferenceChange)
  animation.addEventListener('finish', cleanup, { once: true })
  animation.addEventListener('cancel', cleanup, { once: true })
}

function Photo({ file, alt, className = '', imageClass = '', priority = false, motionDelay, children }: GalleryPhoto & { className?: string; imageClass?: string; priority?: boolean; motionDelay?: number; children?: ReactNode }) {
  const [failed, setFailed] = useState(false)
  const frame = useRef<HTMLDivElement>(null)
  const openPreview = useContext(PhotoPreviewContext)
  useEffect(() => {
    if (motionDelay === undefined || !frame.current || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(entries=>{
      if (!entries.some(entry=>entry.isIntersecting && entry.intersectionRatio >= .32)) return
      playPhotoMotion(frame.current, motionDelay)
      observer.disconnect()
    }, { threshold: .32 })
    observer.observe(frame.current)
    return () => observer.disconnect()
  }, [motionDelay])

  return <div ref={frame} className={`relative isolate overflow-hidden bg-forest ${className}`}>
    {failed ? <div role="img" aria-label={alt} className="absolute inset-0 -z-10 grid place-items-center bg-[radial-gradient(ellipse_at_top_right,#626262,#222_68%)] text-paper"><Icon name="pin" size={30}/></div> :
      <img src={`/images/${file}.webp`} alt={alt} loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : undefined} decoding="async" onError={()=>setFailed(true)} className={`absolute inset-0 -z-10 size-full object-cover ${imageClass}`}/>}
    <button type="button" aria-haspopup="dialog" aria-label={`Lihat foto layar penuh: ${alt}`} onClick={event=>{
      event.currentTarget.focus({ preventScroll: true })
      openPreview({ file, alt })
    }} className="group/preview absolute inset-0 z-10 cursor-zoom-in focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-inset">
      <span className="absolute right-2 top-2 grid size-7 place-items-center rounded-full bg-forest/85 text-white group-hover/preview:bg-forest sm:right-3 sm:top-3 sm:size-9"><Icon name="expand" size={16}/></span>
    </button>
    {children}
  </div>
}

function PhotoPreview({ photo, onClose }: { photo: GalleryPhoto | null; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const modal = dialog.current
    if (!photo || !modal) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    setFailed(false)
    if (!modal.open) modal.showModal()
    return () => { document.body.style.overflow = previousOverflow }
  }, [photo])

  return <dialog ref={dialog} aria-labelledby="photo-preview-title" onClose={onClose} className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-forest text-paper backdrop:bg-forest">
    <div className="flex h-full flex-col">
      <div className="flex min-h-16 shrink-0 items-center justify-between gap-3 px-3 py-2 sm:px-6">
        <h2 id="photo-preview-title" className="text-sm font-bold">{photo?.alt ?? 'Pratinjau foto'}</h2>
        <button type="button" autoFocus aria-label="Tutup pratinjau foto" onClick={()=>dialog.current?.close()} className="grid size-11 shrink-0 place-items-center rounded-full border border-white/45 hover:bg-white/15"><Icon name="close"/></button>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] place-items-center p-2 sm:p-4" onClick={event=>{if(event.target===event.currentTarget) dialog.current?.close()}}>
        {photo && (failed ? <p role="status" className="p-4 text-center font-bold">Foto tidak dapat ditampilkan.</p> : <img src={`/images/${photo.file}.webp`} alt={photo.alt} onError={()=>setFailed(true)} className="max-h-full max-w-full object-contain"/>)}
      </div>
    </div>
  </dialog>
}

const heroVideo = {url:'/videos/hero-720.webm', name:'hero-720.webm'}

function VideoStage() {
  const input = useRef<HTMLInputElement>(null)
  const player = useRef<HTMLVideoElement>(null)
  const startedSource = useRef<string | null>(null)
  const [video, setVideo] = useState<{url:string; name:string} | null>(heroVideo)
  const [error, setError] = useState('')
  const [posterFailed, setPosterFailed] = useState(false)
  const [posterReady, setPosterReady] = useState(false)
  const [readyVideo, setReadyVideo] = useState<string | null>(null)
  const [playing, setPlaying] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [revealedSource, setRevealedSource] = useState<string | null>(null)
  const source = video?.url ?? 'poster'
  const isLocal = video?.url.startsWith('blob:') ?? false
  const ready = video ? readyVideo===video.url : posterReady || posterFailed
  const showTitle = scrolled || revealedSource===source

  useEffect(() => () => { if (video?.url.startsWith('blob:')) URL.revokeObjectURL(video.url) }, [video])

  useEffect(() => {
    function revealOnScroll() {
      if (window.scrollY < 12) return
      setScrolled(true)
      window.removeEventListener('scroll', revealOnScroll)
    }
    window.addEventListener('scroll', revealOnScroll, { passive:true })
    revealOnScroll()
    return () => window.removeEventListener('scroll', revealOnScroll)
  }, [])

  useEffect(() => {
    if (!ready || scrolled) return
    const timer = window.setTimeout(()=>setRevealedSource(source),5000)
    return () => window.clearTimeout(timer)
  }, [ready, scrolled, source])

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    function respectMotion() {
      if (preference.matches) player.current?.pause()
    }
    preference.addEventListener('change',respectMotion)
    return () => preference.removeEventListener('change',respectMotion)
  }, [])

  function choose(file?: File) {
    if (!file) return
    if (!file.type.startsWith('video/') && !/\.(mp4|webm|mov|m4v)$/i.test(file.name)) {
      setError('Pilih berkas video, misalnya MP4 atau WebM.')
      return
    }
    setError('')
    setPlaying(false)
    setRevealedSource(null)
    setVideo({url:URL.createObjectURL(file),name:file.name})
  }

  function togglePlayback() {
    const element = player.current
    if (!element) return
    if (element.paused) void element.play().catch(()=>setError('Video belum bisa diputar. Coba lagi.'))
    else element.pause()
  }

  return <section id="hero-video" aria-labelledby="hero-title" className="relative isolate grid min-h-[max(100svh,330px)] grid-rows-[1fr_auto] overflow-hidden bg-forest text-paper">
    <input ref={input} type="file" hidden accept="video/*,.mp4,.webm,.mov,.m4v" onChange={event=>{
      choose(event.currentTarget.files?.[0])
      event.currentTarget.value = ''
    }}/>
    {!posterFailed && <img src="/videos/hero-poster.webp" alt="" fetchPriority="high" onLoad={()=>setPosterReady(true)} onError={()=>setPosterFailed(true)} className="absolute inset-0 -z-30 size-full object-cover"/>}
    {video && <video ref={player} key={video.url} playsInline muted loop preload="auto" src={video.url} aria-hidden="true" onCanPlay={event=>{
        setReadyVideo(video.url)
        if (startedSource.current===video.url) return
        startedSource.current = video.url
        if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) void event.currentTarget.play().catch(()=>{})
      }} onPlay={()=>setPlaying(true)} onPause={()=>setPlaying(false)} onError={()=>{
        setError(isLocal ? 'Video lokal tidak bisa diputar. Kembali ke video utama.' : 'Video tidak bisa diputar. Menampilkan gambar sampul.')
        setPlaying(false)
        setReadyVideo(null)
        startedSource.current = null
        setVideo(isLocal ? heroVideo : null)
      }} className={`absolute inset-0 -z-20 size-full object-cover ${ready ? 'opacity-100' : 'opacity-0'}`}/>}
    <div aria-hidden="true" className={`pointer-events-none absolute inset-0 -z-10 bg-black/[.58] motion-safe:transition-opacity motion-safe:duration-700 ${showTitle ? 'opacity-100' : 'opacity-0'}`}/>
    <div className={`self-center px-11 pt-12 text-center motion-safe:transition-[opacity,translate] motion-safe:duration-700 sm:px-16 ${showTitle ? 'translate-y-0 opacity-100' : 'opacity-0 motion-safe:translate-y-4'}`}>
      <p className="flex items-center justify-center gap-2 text-sm font-semibold tracking-[.12em] uppercase"><span className="h-px w-4 bg-current"/> Sulawesi Barat, Indonesia <span className="h-px w-4 bg-current"/></p>
      <h1 id="hero-title" className="mt-3 text-[clamp(38px,10vw,146px)] leading-[.93] font-extrabold tracking-[-.075em]">Sarudu–Baras.</h1>
      <p className="mx-auto mt-4 max-w-3xl text-[clamp(16px,2.3vw,29px)] leading-snug font-semibold tracking-tight">Di Pasangkayu, dahulu Mamuju Utara, sungai, kebun sawit, dan jalan membentuk kehidupan Sarudu dan Baras.</p>
    </div>
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3 bg-linear-to-t from-black/85 to-transparent px-5 pb-5 pt-12 pr-12 sm:px-10 sm:pr-16 lg:px-14">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={()=>input.current?.click()} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/50 bg-black/65 px-4 text-sm font-semibold hover:bg-black"><Icon name="video" size={17}/> Coba video lokal</button>
          {video && <>
            <button type="button" disabled={!ready} onClick={togglePlayback} className="min-h-11 rounded-full border border-white/50 bg-black/65 px-3 text-sm font-semibold hover:bg-black disabled:cursor-wait">{playing ? 'Jeda' : 'Putar'}</button>
            {isLocal && <button type="button" onClick={()=>{setReadyVideo(null);setVideo(heroVideo);setPlaying(false);setError('');startedSource.current=null}} className="min-h-11 rounded-full border border-white/50 bg-black/65 px-3 text-sm font-semibold hover:bg-black">Kembali ke video utama</button>}
          </>}
        </div>
        {(error || (video && (!ready || isLocal))) && <p className="mt-2 text-sm leading-relaxed wrap-anywhere" role="status">{error || (!ready ? 'Menyiapkan video…' : 'Pratinjau video lokal, tidak disimpan.')}</p>}
      </div>
      <a href="#profil" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/50 bg-black/65 px-4 text-sm font-semibold hover:bg-black">Jelajahi kawasan <Icon name="down" size={16}/></a>
    </div>
  </section>
}

function ChapterHeading({tag,title,id,children}: {tag:string;title:string;id:string;children?:ReactNode}) {
  return <div>
    <SectionTag>{tag}</SectionTag>
    <h2 id={id} className="mt-3 text-[clamp(38px,6vw,80px)] leading-none font-bold tracking-[-.067em]">{title}</h2>
    {children && <p className="mt-4 max-w-2xl text-base leading-relaxed font-medium text-moss">{children}</p>}
  </div>
}

function OrientationMap({chapter}: {chapter?: (typeof storyChapters)[number]}) {
  const host = useRef<HTMLDivElement>(null)
  const instance = useRef<LibreMap | null>(null)
  const [ready,setReady] = useState(false)
  const [failed,setFailed] = useState(false)
  useEffect(()=>{
    if (!host.current) return
    let map: LibreMap | undefined
    let timer: number | undefined
    try {
      map = new maplibre.Map({container:host.current,style:'https://tiles.openfreemap.org/styles/positron',center:initialCenter,zoom:10,interactive:false, attributionControl:{compact:true}})
      instance.current = map
      timer = window.setTimeout(()=>setFailed(true),12000)
      map.once('load',()=>{
        window.clearTimeout(timer)
        setFailed(false)
        setReady(true)
      })
    } catch { setFailed(true) }
    return ()=>{ window.clearTimeout(timer); map?.remove(); instance.current=null }
  },[])
  useEffect(()=>{
    const map=instance.current
    if (!map || !ready || !chapter) return
    const view = {center:chapter.center,zoom:chapter.zoom}
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) map.jumpTo(view)
    else map.easeTo({...view,duration:650})
  },[chapter,ready])
  return <figure className="min-w-0 overflow-hidden border border-forest/20 bg-paper">
    <div className="relative h-[clamp(220px,35vw,450px)] bg-[#e7e7e4] bg-[radial-gradient(circle,#aaa_1px,transparent_1px)] bg-size-[16px_16px]">
      <div ref={host} aria-label="Peta orientasi Sarudu dan Baras" className={`absolute inset-0 ${ready ? '' : 'invisible'}`}/>
      {!ready && <div className="absolute inset-0 grid place-content-center gap-3 p-4 text-center">
        <span className="mx-auto"><Icon name="pin" size={34}/></span>
        <p role="status" className="bg-paper p-2 text-sm font-bold">{failed ? 'Peta dasar tidak tersedia. Buka peta eksternal di bawah.' : 'Memuat peta orientasi…'}</p>
      </div>}
    </div>
    <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 px-4 py-2">
      <span className="text-sm font-semibold text-moss">{chapter?.note ?? 'Sarudu–Baras · batas administratif belum ditampilkan'}</span>
      <a className="inline-flex min-h-11 items-center gap-2 text-sm font-bold underline underline-offset-4" href={`https://www.openstreetmap.org/#map=${Math.round(chapter?.zoom ?? 10)}/${chapter?.center[1] ?? initialCenter[1]}/${chapter?.center[0] ?? initialCenter[0]}`} target="_blank" rel="noreferrer">Buka peta <Icon name="diagonal" size={15}/></a>
    </figcaption>
  </figure>
}

function MapStory() {
  const [current,setCurrent] = useState(0)
  const steps = useRef<(HTMLElement | null)[]>([])
  function choose(i:number) {
    setCurrent(i)
    steps.current[i]?.scrollIntoView({block:'center'})
  }
  useEffect(()=>{
    if (typeof IntersectionObserver==='undefined') return
    const observer = new IntersectionObserver(entries=>{
      const next = entries.find(entry=>entry.isIntersecting)
      if (next) setCurrent(steps.current.indexOf(next.target as HTMLElement))
    },{rootMargin:'-60% 0px -29% 0px'})
    steps.current.forEach(step=>{if (step) observer.observe(step)})
    return ()=>observer.disconnect()
  },[])
  return <section id="cerita" tabIndex={-1} aria-labelledby="story-title" className={`${shell} scroll-mt-4 pt-14 sm:pt-24`}>
    <ChapterHeading id="story-title" tag="02 / Atlas naratif" title="Membaca jejak di peta.">Gulir melalui empat bab. Peta mengikuti fokus cerita, dari sejarah wilayah hingga pertumbuhan permukiman.</ChapterHeading>
    <div className="mt-7 grid gap-x-8 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <div className="sticky top-0 z-10 self-start bg-paper pb-2 pt-2 lg:top-[5vh]">
        <OrientationMap chapter={storyChapters[current]}/>
        <div className="flex flex-wrap gap-2 pt-2" aria-label="Bab cerita peta">
          {storyChapters.map((chapter,i)=><button key={chapter.title} type="button" aria-pressed={current===i} aria-label={`Bab ${i+1}: ${chapter.title}`} onClick={()=>choose(i)} className={`size-11 rounded-full border border-forest/25 text-sm font-bold ${current===i ? 'bg-forest text-paper' : 'hover:bg-forest/10'}`}>{`0${i+1}`}</button>)}
        </div>
      </div>
      <div>
        {storyChapters.map((chapter,i)=><article key={chapter.title} ref={element=>{steps.current[i]=element}} className="flex min-h-[38svh] flex-col justify-center border-b border-forest/15 py-8 lg:min-h-[53svh]">
          <p className="text-sm font-extrabold tracking-widest text-moss">BAB 0{i+1}</p>
          <h3 className="mt-3 text-[clamp(26px,3vw,46px)] leading-tight font-bold tracking-tight">{chapter.title}</h3>
          <p className="mt-3 max-w-lg text-base leading-relaxed text-moss">{chapter.text}</p>
        </article>)}
      </div>
    </div>
  </section>
}

function SiteComparison() {
  const [split,setSplit] = useState(50)
  return <figure className="min-w-0">
    <div className="relative overflow-hidden rounded-lg bg-[#e8e7e0]">
      <svg viewBox="0 0 640 345" role="img" aria-label="Diagram perbandingan tepi air: kondisi acuan skematis serta usulan jalur warga, tampungan, dan vegetasi" className="w-full">
        <defs><clipPath id="site-design-clip"><rect x={640*split/100} width="640" height="345"/></clipPath></defs>
        <rect width="640" height="345" fill="#e8e7e0"/>
        <path d="M0 220Q150 140 325 225T640 198V345H0Z" fill="#92a5a7"/>
        <path d="M0 189Q150 109 325 191T640 165" fill="none" stroke="#c6af91" strokeWidth="19"/>
        <g clipPath="url(#site-design-clip)">
          <rect width="640" height="345" fill="#e5e9d9"/>
          <path d="M0 214Q150 110 325 210T640 183V345H0Z" fill="#9fb68c"/>
          <path d="M0 241Q150 150 325 221T640 201V345H0Z" fill="#729597"/>
          <path d="M0 182Q150 100 325 183T640 157" fill="none" stroke="#f8f8f1" strokeWidth="12"/>
          {[50,120,196,267,334,405,477,555,606].map((x,i)=><circle key={x} cx={x} cy={[145,124,123,139,161,177,171,156,143][i]} r="10" fill="#57754c"/>)}
        </g>
      </svg>
      <span aria-hidden="true" style={{left:`${split}%`}} className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-forest"/>
      <span className="absolute left-2 top-2 rounded bg-paper px-2 py-1 text-xs font-bold">Acuan</span>
      <span className="absolute right-2 top-2 rounded bg-paper px-2 py-1 text-xs font-bold">Usulan</span>
    </div>
    <figcaption><label className="flex min-h-11 flex-wrap items-center gap-x-3 text-sm font-bold">Geser pembanding<input className="h-11 min-w-[100px] flex-1 accent-forest" type="range" min="0" max="100" value={split} onChange={event=>setSplit(+event.target.value)} aria-valuetext={`${split}% acuan, ${100-split}% usulan`}/></label><p className="text-sm text-moss">Diagram konsep, bukan perbandingan kondisi lapangan yang terukur.</p></figcaption>
  </figure>
}

function PhotoGallery() {
  const [hovered, setHovered] = useState<number | null>(null)
  const [focused, setFocused] = useState<number | null>(null)
  const expanded = hovered ?? focused ?? 0
  return <section id="galeri" tabIndex={-1} aria-labelledby="gallery-title" className={`${shell} scroll-mt-4 pt-12 sm:pt-20`}>
    <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 sm:mb-7">
      <div>
        <SectionTag>Galeri / Ilustrasi</SectionTag>
        <h2 id="gallery-title" className="mt-3 text-[clamp(38px,6vw,80px)] leading-[.98] font-bold tracking-[-.067em]">Bentang kawasan.</h2>
      </div>
      <p className="max-w-sm text-sm leading-relaxed font-medium text-moss">Visual ilustratif, bukan dokumentasi lapangan. Pilih gambar untuk melihatnya dalam layar penuh.</p>
    </div>
    <div onPointerLeave={()=>setHovered(null)} className="isolate grid grid-cols-2 lg:flex lg:h-[clamp(320px,36vw,500px)] lg:[container-type:inline-size]">
      {photoStrip.map((photo,i)=>{
        const isExpanded = i===expanded
        return <figure key={photo.file} onPointerEnter={event=>{if(event.pointerType==='mouse') setHovered(i)}} onFocus={()=>setFocused(i)} onBlur={()=>setFocused(null)} className={`relative min-w-0 lg:basis-0 motion-safe:lg:transition-[flex-grow] motion-safe:lg:duration-500 motion-safe:lg:ease-out ${isExpanded ? 'lg:z-10 lg:grow-[4.8]' : 'lg:grow'} ${photo.wide ? 'col-span-2' : ''} ${i>0 ? '-mt-0.5 lg:mt-0 lg:-ml-1' : ''} ${i>1 && i%2===1 ? '-ml-0.5' : ''}`}>
          <Photo file={photo.file} alt={photo.alt} motionDelay={'delay' in photo ? photo.delay : undefined} imageClass="lg:right-auto lg:left-1/2 lg:w-[47cqw] lg:max-w-none lg:-translate-x-1/2" className={`rounded-[3px] shadow-[0_0_1px_rgba(0,0,0,.22),-2px_0_5px_rgba(0,0,0,.17),0_-1px_4px_rgba(0,0,0,.12)] lg:h-full lg:aspect-auto ${photo.wide ? 'aspect-video' : 'aspect-[1.15]'}`}>
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-linear-to-t from-black/90 to-transparent px-3 pb-3 pt-9 text-paper">
              <span className="text-xs font-bold tracking-widest tabular-nums">{String(i+1).padStart(2,'0')}</span>
              <span className={`mt-1 block text-sm leading-tight font-semibold ${isExpanded ? '' : 'lg:hidden'}`}>{photo.label}</span>
            </div>
          </Photo>
          <figcaption className="sr-only">{photo.label}</figcaption>
        </figure>
      })}
    </div>
  </section>
}

const sectionLinks = [
  { id: 'beranda', label: 'Beranda' },
  { id: 'profil', label: 'Profil Kawasan' },
  { id: 'cerita', label: 'Cerita Peta' },
  { id: 'ekonomi', label: 'Ekonomi Lokal' },
  { id: 'titik', label: 'Titik Penting' },
  { id: 'peluang', label: 'Isu dan Potensi' },
  { id: 'desain', label: 'Usulan Desain' },
  { id: 'peta', label: 'Peta Interaktif' },
  { id: 'tentang', label: 'Tentang Proyek' },
] as const

function SectionRail() {
  const [active, setActive] = useState<(typeof sectionLinks)[number]['id']>('beranda')
  const [overVideo, setOverVideo] = useState(true)

  useEffect(() => {
    let frame: number | null = null
    const targets = sectionLinks.map(({id})=>({id, element:document.getElementById(id)}))
    const hero = document.getElementById('hero-video')
    function update() {
      frame = null
      const readingLine = Math.min(240, window.innerHeight * .32)
      let current: (typeof sectionLinks)[number]['id'] = 'beranda'
      for (const {id,element} of targets) {
        if (element && element.getBoundingClientRect().top <= readingLine) current = id
      }
      const atBottom = window.scrollY > 0 && Math.ceil(window.scrollY + window.innerHeight) >= document.documentElement.scrollHeight - 2
      setActive(atBottom ? 'tentang' : current)
      setOverVideo((hero?.getBoundingClientRect().bottom ?? 0) > window.innerHeight / 2)
    }
    function queueUpdate() {
      if (frame === null) frame = window.requestAnimationFrame(update)
    }
    window.addEventListener('scroll', queueUpdate, { passive: true })
    window.addEventListener('resize', queueUpdate)
    const layoutObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(queueUpdate)
    layoutObserver?.observe(document.body)
    update()
    return () => {
      window.removeEventListener('scroll', queueUpdate)
      window.removeEventListener('resize', queueUpdate)
      layoutObserver?.disconnect()
      if (frame !== null) window.cancelAnimationFrame(frame)
    }
  }, [])

  return <nav aria-label="Navigasi bagian" className="fixed right-1 top-1/2 z-30 max-h-[100dvh] -translate-y-1/2 overflow-y-auto [scrollbar-width:none] sm:right-3 min-[500px]:overflow-visible">
    <ul className={`grid ${overVideo ? 'text-white' : 'text-forest'}`}>
      {sectionLinks.map(({id,label})=><li key={id}>
        <a href={`#${id}`} aria-label={label} aria-current={id===active ? 'location' : undefined} className="group relative flex size-11 items-center justify-end rounded px-2.5 focus-visible:outline-offset-[-3px]">
          <span aria-hidden="true" className={`h-0.5 rounded-full bg-current motion-safe:transition-[width] motion-safe:duration-200 ${overVideo ? 'shadow-[0_0_0_1px_#222a]' : 'shadow-[0_0_0_1px_#fff]' } ${id===active ? 'w-7' : 'w-3.5 group-hover:w-5 group-focus-visible:w-5'}`}/>
          <span aria-hidden="true" className="pointer-events-none absolute right-full mr-1 whitespace-nowrap rounded bg-forest px-3 py-1.5 text-sm font-semibold text-paper opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100">{label}</span>
        </a>
      </li>)}
    </ul>
  </nav>
}

export default function App() {
  const [filter,setFilter] = useState<Filter>('Semua')
  const [selected,setSelected] = useState(places[0].id)
  const [imported,setImported] = useState<Place[]>([])
  const [status,setStatus] = useState('')
  const [loading,setLoading] = useState(false)
  const [preview, setPreview] = useState<GalleryPhoto | null>(null)
  const [detailsId, setDetailsId] = useState<string | null>(null)
  const [angle, setAngle] = useState(35)
  const [showReference, setShowReference] = useState(false)
  const landmarkTrigger = useRef<HTMLButtonElement | null>(null)
  const upload = useRef<HTMLInputElement>(null)
  const visible = useMemo(()=>[...places,...imported].filter(p=>filter==='Semua' || p.category===filter),[filter,imported])
  const active = visible.find(p=>p.id===selected) ?? visible[0]
  const detailedPlace = visible.find(place=>place.id===detailsId)
  const glb = showReference ? referencePond : active ? facilityModels[active.name] : undefined

  function selectLandmark(id: string) {
    setSelected(id)
    setAngle(35)
    setDetailsId(null)
    setShowReference(false)
  }

  async function loadFile(file?: File) {
    if (!file) return
    if (!file.name.toLowerCase().endsWith('.zip') || file.size > 15*1024*1024) {
      setStatus('Pilih file shapefile dalam ZIP berukuran maksimal 15 MB.')
      return
    }
    setLoading(true)
    setStatus('Membaca shapefile…')
    try {
      const results = importPlaces(await shp(await file.arrayBuffer()))
      if (!results.length) throw new Error('no polygons')
      setImported(results)
      selectLandmark(results[0].id)
      setFilter('Impor')
      setStatus(`${results.length} bangunan dimuat untuk sesi ini (maks. 100 fitur pertama).`)
    } catch {
      setStatus('ZIP belum terbaca. Pastikan berisi .shp, .dbf, dan .prj yang sesuai serta geometri poligon.')
    } finally {
      setLoading(false)
    }
  }

  return <PhotoPreviewContext.Provider value={setPreview}><div id="beranda" tabIndex={-1}>
    <SectionRail />

    <main>
      <VideoStage />

      <section id="profil" tabIndex={-1} aria-labelledby="profile-title" className={`${shell} scroll-mt-4 pt-14 sm:pt-20`}>
        <ChapterHeading id="profile-title" tag="01 / Orientasi" title="Dua kecamatan, satu bentang.">Sarudu dan Baras berada di Kabupaten Pasangkayu, Sulawesi Barat. Peta orientasi menunjukkan letak area kajian; cakupan proyek tidak sama dengan batas administratif kecamatan.</ChapterHeading>
        <div className="mt-7 grid items-start gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <OrientationMap />
          <div>
            <dl className="divide-y divide-forest/15 border-y border-forest/15">
              {[['Letak administratif','Sarudu dan Baras · Pasangkayu'],['Luas wilayah','Angka resmi belum dicantumkan'],['Jumlah penduduk','Angka dan tahun rujukan belum dicantumkan'],['Batas administratif','Poligon batas belum tersedia dalam data proyek']].map(([label,value])=><div key={label} className="py-3"><dt className="text-sm font-semibold text-moss">{label}</dt><dd className="mt-1 text-base font-bold">{value}</dd></div>)}
            </dl>
            <a href="https://pasangkayukab.bps.go.id/id/publication" target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 text-sm font-bold underline underline-offset-4">Rujukan statistik: BPS Pasangkayu <Icon name="diagonal" size={15}/></a>
          </div>
        </div>
      </section>

      <MapStory />

      <section id="ekonomi" tabIndex={-1} aria-labelledby="economy-title" className={`${shell} scroll-mt-4 pt-14 sm:pt-24`}>
        <ChapterHeading id="economy-title" tag="03 / Ekonomi lokal" title="Dari kebun ke pasar.">Ikuti perjalanan hasil kebun dari lahan produksi ke jalan penghubung, lalu ke pasar dan pusat kegiatan warga.</ChapterHeading>
        <div className="mt-7 grid gap-5 sm:grid-cols-3">
          {[
            ['kawasan-2','Kebun sawit','Lihat bagaimana kebun terhubung dengan jalan angkut dan permukiman.'],
            ['civic-0','Pasar dan perdagangan','Pasar mempertemukan hasil kebun dan kebutuhan sehari-hari; lokasi spesifik perlu didokumentasikan.'],
            ['kawasan-1','Ruang berkumpul','Pusat kegiatan warga membantu membaca pola perjalanan di luar kegiatan produksi.'],
          ].map(([file,title,text])=><article key={title}><Photo file={file} alt={`Ilustrasi ${title}`} className="aspect-[1.5]"/><h3 className="mt-3 text-xl font-bold tracking-tight">{title}</h3><p className="mt-2 text-sm leading-relaxed text-moss">{text}</p></article>)}
        </div>
        <p className="mt-3 text-sm text-moss">Gambar ilustratif.</p>
      </section>

      <section id="titik" tabIndex={-1} aria-labelledby="civic-title" className={`${shell} scroll-mt-4 pt-14 sm:pt-24`}>
        <ChapterHeading id="civic-title" tag="04 / Layanan warga" title="Tempat yang didatangi sehari-hari.">Lima jenis tempat untuk membaca akses layanan. Gambar di bawah adalah ilustrasi; nama, foto lapangan, dan koordinat tiap fasilitas belum tersedia.</ChapterHeading>
        <div className="mt-7 grid grid-cols-2 gap-x-3 gap-y-6 sm:gap-x-5 lg:grid-cols-5">
          {civicPlaces.map((place,i)=><article key={place.title}><Photo file={`civic-${i}`} alt={`Ilustrasi ${place.title}, bukan foto lokasi sebenarnya`} className="aspect-[1.18]"/><h3 className="mt-3 text-lg font-bold tracking-tight">{place.title}</h3><p className="mt-1 text-sm leading-relaxed text-moss">{place.text}</p></article>)}
        </div>
      </section>

      <section id="peluang" tabIndex={-1} aria-labelledby="opportunity-title" className={`${shell} scroll-mt-4 pt-14 sm:pt-24`}>
        <ChapterHeading id="opportunity-title" tag="05 / Agenda kajian" title="Apa yang perlu diperiksa?">Empat pertanyaan untuk survei dan perencanaan. Daftar ini belum menetapkan risiko atau kelayakan lokasi.</ChapterHeading>
        <div className="mt-7 grid gap-x-8 border-t border-forest/20 sm:grid-cols-2">
          {studyThemes.map(([title,text],i)=><article key={title} className="flex items-start gap-4 border-b border-forest/20 py-5"><span className="text-sm font-bold text-moss">0{i+1}</span><div><h3 className="text-xl font-bold tracking-tight">{title}</h3><p className="mt-1 text-sm leading-relaxed text-moss">{text}</p></div></article>)}
        </div>
      </section>

      <section id="desain" tabIndex={-1} aria-labelledby="design-title" className={`${shell} scroll-mt-4 pt-14 sm:pt-24`}>
        <ChapterHeading id="design-title" tag="06 / Gagasan desain" title="Menguji kemungkinan di tepi air.">Salah satu arah yang bisa diuji: tampungan air dengan tepi bervegetasi dan jalur warga. Diagram ini menjelaskan gagasan, bukan rancangan teknis atau rekomendasi lokasi.</ChapterHeading>
        <div className="mt-7 grid gap-7 md:grid-cols-2">
          <SiteComparison />
          <figure><Photo file="civic-5" alt="Ilustrasi konsep kolam dengan jalur pejalan kaki dan tepian bervegetasi" className="aspect-[640/345] rounded-lg"/><figcaption className="pt-3 text-sm leading-relaxed text-moss">Ilustrasi konsep. Render Twinmotion belum dilampirkan.</figcaption></figure>
        </div>
        <a href="#peta" className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-bold underline underline-offset-4">Lihat model SketchUp (GLB) di peta <Icon name="diagonal" size={16}/></a>
      </section>

      <section aria-labelledby="map-title" className="pb-15 pt-14 sm:pb-19 sm:pt-[74px]">
        <div id="peta" tabIndex={-1} className={`${shell} flex scroll-mt-4 flex-wrap items-end justify-between gap-5`}>
          <div>
            <SectionTag>07 / Peta fasilitas dan model</SectionTag>
            <h2 id="map-title" className="mt-3 text-[clamp(38px,6vw,80px)] leading-[.98] font-bold tracking-[-.067em]">Rancangan di dalam peta.</h2>
            <p className="mt-3 max-w-[550px] text-[15px] leading-relaxed font-semibold text-moss sm:text-base">Jelajahi {places.length} titik Sarudu–Baras. Klik penanda untuk melihat detail dan pratinjau model 3D jika tersedia.</p>
          </div>
          <div>
            <input type="file" hidden ref={upload} accept=".zip,application/zip" onChange={e=>{void loadFile(e.target.files?.[0]);e.currentTarget.value=''}}/>
            <button type="button" disabled={loading} onClick={()=>upload.current?.click()} className="inline-flex min-h-11 items-center gap-2.5 text-sm font-extrabold underline decoration-forest/40 underline-offset-6 hover:decoration-forest disabled:cursor-wait"><Icon name="upload" size={17}/> Impor ZIP SHP</button>
          </div>
        </div>
        {status && <div className={shell}><p role="status" className="mt-4 border-l-2 border-forest/40 py-2 pl-3 text-sm font-bold">{status}</p></div>}
        <div className={`${shell} mt-6 flex flex-wrap items-center gap-x-4 gap-y-1`} aria-label="Filter landmark">
          {[...filters,...(imported.length ? ['Impor' as const] : [])].map(f=><button type="button" key={f} onClick={()=>{setFilter(f);setDetailsId(null);setAngle(35);setShowReference(false)}} aria-pressed={filter===f} className={`min-h-11 border-b-2 px-1 text-sm font-bold ${filter===f ? 'border-forest text-forest' : 'border-transparent text-moss hover:text-forest hover:underline'}`}>{f}</button>)}
          <span className="ml-auto py-2 text-sm font-extrabold text-moss">{visible.length} titik</span>
        </div>
        <div className="mt-4 grid border-y border-forest/20 lg:grid-cols-[minmax(0,1fr)_minmax(340px,28vw)]">
          <MapView visible={visible} selected={showReference ? '' : active?.id ?? ''} detailsId={detailedPlace?.id} onPick={(id,trigger)=>{
            landmarkTrigger.current = trigger
            if (id !== active?.id || showReference) setAngle(35)
            setShowReference(false)
            setSelected(id)
            setDetailsId(id)
          }}>
            {detailedPlace && <LandmarkPopup place={detailedPlace} angle={angle} onRotate={setAngle} onClose={()=>{
              setDetailsId(null)
              landmarkTrigger.current?.focus({ preventScroll: true })
            }}/>}
          </MapView>
          <aside id="facility-preview" aria-label="Pratinjau fasilitas" className="flex min-w-0 flex-col border-t border-forest/15 lg:border-t-0 lg:border-l">
            {glb ? <Suspense fallback={<p role="status" className="min-h-[300px] bg-[#eeeeec] p-4 text-sm font-semibold">Memuat penampil 3D…</p>}>
              <GlbPreview key={glb.file} file={glb.file} name={glb.name} angle={angle}/>
            </Suspense> : active && (active.volumes.length ? <Model place={active} angle={angle}/> : <PointPreview place={active}/>)}
          </aside>
        </div>
        <div className={`${shell} mt-3`}>
          <button type="button" aria-pressed={showReference} aria-controls="facility-preview" onClick={()=>{setShowReference(!showReference);setDetailsId(null);setAngle(35)}} className="inline-flex min-h-11 items-center gap-2 text-left text-sm font-bold underline underline-offset-4"><Icon name="cube" size={17}/>{showReference ? 'Kembali ke pratinjau titik' : 'Lihat model Kolam Retensi Lelejae'}</button>
          {showReference && <div className="flex flex-wrap items-center gap-x-5">
            <p className="text-sm font-medium text-moss">Kolam Retensi Lelejae belum memiliki titik yang cocok di shapefile.</p>
            <label className="flex min-h-11 items-center gap-2 text-sm font-bold">Rotasi 3D <input className="h-11 accent-forest" type="range" min="0" max="359" value={angle} onChange={event=>setAngle(+event.target.value)} aria-valuetext={`${angle} derajat`}/></label>
          </div>}
        </div>
        <details className={`${shell} mt-3`}>
          <summary className="min-h-11 cursor-pointer py-3 text-sm font-extrabold">Panduan impor shapefile</summary>
          <p className="pb-4 text-sm leading-relaxed font-semibold text-moss">Unggah ZIP hingga 15 MB berisi file poligon <strong>.shp</strong>, <strong>.dbf</strong>, dan <strong>.prj</strong> dengan nama dasar yang sama. Jika tidak ada .prj, koordinat harus WGS84. Atribut <strong>height</strong> atau <strong>tinggi</strong> dibaca sebagai meter; tanpa tinggi, model memakai jumlah lantai × 3 m atau asumsi 10 m. Berkas diproses di browser dan tidak disimpan setelah halaman dimuat ulang.</p>
        </details>
      </section>

      <PhotoGallery />

      <section id="tentang" tabIndex={-1} aria-labelledby="about-title" className={`${shell} scroll-mt-4 py-14 sm:py-24`}>
        <ChapterHeading id="about-title" tag="08 / Di balik proyek" title="Dari data ke gagasan.">Studi ini menghubungkan pembacaan kawasan dengan visualisasi usulan. Peta menjadi alat untuk menanyakan apa yang perlu diverifikasi, bukan pengganti survei lapangan.</ChapterHeading>
        <div className="mt-7 grid gap-5 border-y border-forest/20 py-5 sm:grid-cols-3">
          {[
            ['Baca kawasan','Mulai dari shapefile 5 Aspek serta peta dasar OpenFreeMap dan OpenStreetMap.'],
            ['Pisahkan fakta dan asumsi','Bedakan koordinat yang tersedia, status yang belum terverifikasi, dan visual konseptual.'],
            ['Uji melalui visual','Hubungkan model SketchUp ke titik yang cocok, lalu susun perbandingan sebelum–sesudah setelah dokumentasi tersedia.'],
          ].map(([title,text])=><div key={title}><h3 className="font-bold">{title}</h3><p className="mt-1 text-sm leading-relaxed text-moss">{text}</p></div>)}
        </div>
        <h3 className="mt-6 text-xl font-bold tracking-tight">Penyusun dan kontak</h3>
        <p className="mt-1 text-sm leading-relaxed text-moss">Nama penyusun dan kontak proyek belum dipublikasikan.</p>
      </section>

    </main>
    <footer className="border-t border-forest/20 bg-paper text-forest">
      <div className={`${shell} flex flex-wrap items-center justify-between gap-x-8 gap-y-4 py-9`}>
        <Brand />
        <p className="text-sm font-medium text-moss">Sarudu–Baras, Sulawesi Barat · Sumber titik: shapefile 5 Aspek · Visual ilustratif</p>
        <a href="#beranda" className="inline-flex min-h-11 items-center gap-2 text-sm font-extrabold hover:underline">Kembali ke atas <Icon name="diagonal" size={17}/></a>
      </div>
    </footer>
    <PhotoPreview photo={preview} onClose={()=>setPreview(null)} />
  </div></PhotoPreviewContext.Provider>
}
