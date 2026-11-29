# Kotonami

Aplikasi belajar bahasa Jepang (**Kanji** & **Kotoba**) berbasis web yang ringan, responsif, dan *offline-capable* (pure client-side tanpa ketergantungan backend).

## Fitur Utama

- **Smart Flashcard:** Antrean sesi dengan prioritas kata belum hafal, *3D card flip*, *directional swipe gestures*, pintasan keyboard (`Space`, `1`/`2`, `S`, `←`/`→`), dan pengaturan tampilan (perataan teks, ukuran font, balik sisi depan/belakang).
- **No-Repeat Roll Quiz:** Pemilihan multi-segmen lintas Kanji & Kotoba, 3 mode jawaban (*Pilihan Ganda*, *Ketik Hiragana* dengan konversi auto-IME, dan *Ketik Romaji* / *Arti Indonesia*), tombol Hint cerdas, serta loop evaluasi soal salah.
- **Kamus & Peta Belajar:** Pencarian cepat Kanji, Hiragana, Romaji, dan arti Indonesia; filter status hafal & segmen/bab; penanda **Kata Sulit (`★`)**; serta pelafalan audio Jepang (`ja-JP`).
- **Dual Adaptive Theme:** Mode Siang (*Washi Off-White*) dan Mode Malam (*True Pitch-Dark*) dengan sinkronisasi `color-scheme`, status bar (`theme-color`), serta dukungan Service Worker offline.

## Tech Stack

- **Framework:** React 18 + TypeScript
- **Build Tool:** Vite 7
- **Styling & Icons:** Tailwind CSS + Custom CSS Design Tokens, `lucide-react`
- **Linting:** ESLint 9 + `typescript-eslint`

## Menjalankan Secara Lokal

```bash
npm install
npm run dev
```

Perintah verifikasi dan build produksi:

```bash
npm run typecheck
npm run lint
npm run build
```

## Deploy ke Cloudflare Pages

Proyek ini sudah dilengkapi `public/_redirects` (SPA fallback) dan `public/_headers` (security & cache headers).

- **Framework preset:** `Vite` (atau `None`)
- **Build command:** `npm run build`
- **Build output directory:** `dist`
