// Isi situs terpisah dari kode. Ganti teks di sini tanpa menyentuh komponen.

export const stats = [
  { value: 451.64, decimals: 2, unit: 'km²', label: 'Luas kawasan' },
  { value: 42702, decimals: 0, unit: 'jiwa', label: 'Penduduk, proyeksi 2026' },
  { value: 95, decimals: 0, unit: 'jiwa/km²', label: 'Kepadatan rata-rata' },
  { value: 19, decimals: 0, unit: 'desa', label: 'Di tiga kecamatan' },
]

export const kawasanText = 'Kawasan Transmigrasi Sarudu Baras terletak di Kabupaten Pasangkayu, Sulawesi Barat. Ia mencakup Kecamatan Baras, Bulu Taba, dan Lariang: dataran rendah di tepi Selat Makassar, perbukitan hingga 255 meter di bagian dalam, dan kebun sawit yang menopang ekonominya.'

export const kawasanRows: [string, string][] = [
  ['Baras', '6 desa · 22.650 jiwa (2026)'],
  ['Bulu Taba', '6 desa · 11.451 jiwa (2026)'],
  ['Lariang', '7 desa · 8.600 jiwa (2026)'],
  ['Sungai', '27 sungai, termasuk Sungai Lariang sepanjang sekitar 245 km'],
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
    body: 'Baras dan Lariang menghadap Selat Makassar, sedangkan Bulu Taba seluruhnya di daratan. Dua puluh tujuh sungai turun dari perbukitan setinggi 255 meter, melewati kebun dan kampung, lalu bermuara ke laut. Sungai Lariang, salah satu yang terpanjang di Sulawesi, menempuh sekitar 245 km.',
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
    body: 'Di Baras, transmigrasi membuka permukiman baru lewat skema Kawasan Terpadu Mandiri. Warga NTT, Toraja, Bali, Jawa, Mandar, Bugis, dan Kaili hidup berdampingan dengan penduduk yang sudah lebih dulu ada, termasuk orang Pahou, dengan gotong royong dan musyawarah sebagai perekat.',
    center: [119.37, -1.49], zoom: 11.6, highlight: 'permukiman',
  },
  {
    id: 'sawit', title: 'Kebun yang menggerakkan daerah',
    body: 'Sawit menjadi penggerak ekonomi kawasan. Kebun rakyat di Bulu Taba seluas 11.570 hektare dan di Lariang 8.904 hektare, sementara pabrik pengolahan sawit berdiri di Desa Motu, Baras.',
    center: [119.42, -1.52], zoom: 10.2, highlight: 'ekonomi',
  },
]

export const menuLinks = [
  { id: 'galeri', label: 'Galeri' },
  { id: 'kawasan', label: 'Kawasan' },
  { id: 'cerita', label: 'Cerita lewat peta' },
  { id: 'peta', label: 'Peta fasilitas' },
  { id: 'arsip', label: 'Arsip' },
  { id: 'kreator', label: 'Tim' },
]
