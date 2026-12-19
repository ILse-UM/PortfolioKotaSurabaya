// Isi situs terpisah dari kode. Ganti teks di sini tanpa menyentuh komponen.

export const stats = [
  { value: 376.93, decimals: 2, unit: 'km²', label: 'Luas dua kecamatan' },
  { value: 38576, decimals: 0, unit: 'jiwa', label: 'Penduduk, Sensus 2020' },
  { value: 102, decimals: 0, unit: 'jiwa/km²', label: 'Kepadatan rata-rata' },
  { value: 2, decimals: 0, unit: 'kecamatan', label: 'Sarudu dan Baras' },
]

export const kawasanText = 'Sarudu dan Baras adalah dua kecamatan di Kabupaten Pasangkayu, Sulawesi Barat. Keduanya membentang di pesisir barat Pulau Sulawesi, menghadap Selat Makassar, dengan sungai, kebun, dan permukiman yang tumbuh di sepanjang satu jalan.'

export const kawasanRows: [string, string][] = [
  ['Sarudu', '99,06 km² · 15.902 jiwa (2020)'],
  ['Baras', '277,87 km² · 22.674 jiwa (2020)'],
  ['Kabupaten', 'Pasangkayu, Sulawesi Barat'],
  ['Pantai', 'Selat Makassar di sebelah barat'],
]

// Batas kasar area kajian dari titik 5 Aspek: [barat, selatan, timur, utara]
export const areaBounds: [number, number, number, number] = [119.32, -1.62, 119.47, -1.43]

export type Chapter = {
  id: string
  title: string
  body: string
  center: [number, number]
  zoom: number
  highlight: 'none' | 'sungai' | 'jalan' | 'permukiman' | 'ekonomi'
}

export const chapters: Chapter[] = [
  {
    id: 'pesisir', title: 'Pesisir yang menghadap Selat Makassar',
    body: 'Sungai-sungai turun dari perbukitan, melewati kebun dan kampung, lalu bermuara ke laut. Di tepi air inilah orang pertama kali menetap.',
    center: [119.345, -1.52], zoom: 10.6, highlight: 'sungai',
  },
  {
    id: 'sejarah', title: 'Dari Mamuju Utara ke Pasangkayu',
    body: 'Wilayah ini dulu ujung utara Kabupaten Mamuju. Warga Sarudu ikut mendorong pembentukan kabupaten sendiri, dan pada 2003 berdirilah Kabupaten Mamuju Utara. Maret 2018 namanya berganti menjadi Pasangkayu.',
    center: [119.4, -1.525], zoom: 9.4, highlight: 'none',
  },
  {
    id: 'jalan', title: 'Satu jalan di sisi pantai',
    body: 'Jalan Trans Sulawesi koridor barat dari Mamuju menuju Palu melintasi kawasan ini. Kampung, kebun, dan pasar tumbuh di kiri kanannya. Dari permukiman Baras Sembilan, Mamuju berjarak sekitar 270 kilometer.',
    center: [119.36, -1.53], zoom: 11.3, highlight: 'jalan',
  },
  {
    id: 'transmigran', title: 'Orang-orang yang datang',
    body: 'Di Baras, transmigrasi membuka permukiman baru lewat skema Kawasan Terpadu Mandiri. Pendatang dari Jawa, Bali, dan Nusa Tenggara Timur tinggal berdampingan dengan penduduk yang sudah lebih dulu ada, termasuk orang Pahou.',
    center: [119.37, -1.49], zoom: 11.6, highlight: 'permukiman',
  },
  {
    id: 'sawit', title: 'Kebun yang menggerakkan daerah',
    body: 'Sawit menjadi penggerak ekonomi Pasangkayu. Di Baras saja, satu perusahaan mengelola sekitar 8.823 hektare, hampir sepertiga luas kecamatan.',
    center: [119.42, -1.52], zoom: 10.2, highlight: 'ekonomi',
  },
]

export const sumber: [string, string][] = [
  ['BPS Kabupaten Pasangkayu', 'https://pasangkayukab.bps.go.id'],
  ['Setkab: perubahan nama Kabupaten Mamuju Utara', 'https://setkab.go.id/?p=123492'],
  ['Transmigrasi di Baras (Komunitas, UNNES)', 'https://journal.unnes.ac.id/nju/komunitas/article/view/13487/0'],
  ['Mongabay: orang Pahou dan kebun sawit di Baras', 'https://mongabay.co.id/2020/11/03/orang-pahou-hidup-sulit-kala-ada-perusahaan-sawit/'],
]

export const menuLinks = [
  { id: 'galeri', label: 'Galeri' },
  { id: 'kawasan', label: 'Kawasan' },
  { id: 'cerita', label: 'Cerita lewat peta' },
  { id: 'peta', label: 'Peta dan desain' },
  { id: 'kreator', label: 'Tim' },
]
