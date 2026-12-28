# KasRT

KasRT adalah aplikasi kas RT berbasis:
- Frontend: Next.js di Vercel (`frontend`)
- Backend API: Node.js di Debian (`backend`)
- Database: PostgreSQL di Neon
- Cache produksi VPS: Redis dedicated KasRT di Docker (`kasrt-redis`)
- WA Gateway: service terpisah di Debian (`wa-gateway`)

## Arsitektur

- Frontend membaca API melalui `NEXT_PUBLIC_API_URL`.
- Backend memakai JWT untuk endpoint sensitif.
- Integrasi Telegram dan WA Gateway untuk notifikasi sesuai pengaturan Management.
- Cache Redis dedicated VPS dipakai untuk endpoint baca berat; aplikasi tetap fallback ke PostgreSQL jika Redis tidak tersedia.
- Antrean notifikasi Jimpitan bukan BullMQ: memakai outbox PostgreSQL dan worker Node.js internal. Redis hanya cache.
- Health check backend tersedia di `/health`; health check WA Gateway juga melaporkan status session (`connected`, `connecting`, atau `closed`), dan deploy VPS memvalidasi status tersebut.
- WA Gateway menggunakan Baileys, bukan Chromium/Puppeteer/Playwright.
- Session Baileys persisten di bind mount `/srv/kasrt/app/wa-gateway/auth:/app/auth`; recreate container tidak menghapus session selama folder host tidak dihapus.

## Dokumentasi

- Manual cetak/panduan pengguna: `docs/manual_guide.md`
- Changelog: `docs/changelog.md`
- WA Gateway Lab: `docs/wa_gateway_lab.md`
- Operasional Jimpitan: `docs/jimpitan.md`
- Aturan arsitektur dan standar pengembangan: `docs/project_rules.md`
- Deploy VPS: `infra/vps/README.md`

## Menjalankan Lokal

1. Backend
```bash
cd backend
npm install
npm start
```

2. Frontend
```bash
cd frontend
npm install
npm run dev
```

## Environment

### Backend Debian (`backend/.env`)

Wajib:
- `DATABASE_URL`
- `JWT_SECRET`
- `DEFAULT_USER_PIN`
- `CRON_SECRET` (harus sama dengan frontend Vercel)

Infrastruktur:
- `DATABASE_URL` diisi connection string PostgreSQL Neon.
- Pada VPS, `REDIS_URL` dioverride Compose menjadi `redis://kasrt-redis:6379/0`. Untuk deployment managed/non-VPS, gunakan connection string Redis managed seperti `rediss://...`.
- `WA_LAB_BASE_URL` dan `WA_LAB_SECRET` dipakai untuk koneksi ke WA Gateway Debian.
- Pengaturan operasional reminder WA dan JID grup disimpan dari `/management/whatsapp`, bukan env.

Telegram:
- `TELEGRAM_BOT_TOKEN`
- `TELEGRAM_BOT_USERNAME`
- `TELEGRAM_WEBHOOK_SECRET`
- `BACKEND_PUBLIC_URL`

### Command Telegram

User yang sudah menghubungkan akun Telegram dari menu Profil/Akun dapat memakai command berikut:

- `/help` — menampilkan daftar command KasRT.
- `/cek_tab` — cek saldo Tabungan Pembangunan.
- `/cek_inet` — cek kewajiban iuran Internet.
- `/cek_lingk` — cek kewajiban iuran Lingkungan.

Command yang tidak tersedia akan diarahkan untuk memakai `/help`.

Opsional performa:
- `REDIS_URL` (VPS: `redis://kasrt-redis:6379/0`; managed: `rediss://...`)

### Frontend Vercel (`frontend/.env.local` untuk lokal atau Environment Variables Vercel)

- `NEXT_PUBLIC_API_URL` (URL backend)
- `API_URL` (URL backend untuk route server-side/cron frontend)
- `CRON_SECRET` (harus sama dengan backend Debian)
- `NEXT_PUBLIC_APP_URL` (opsional, URL publik frontend)
- `MAINTENANCE_MODE` (isi `true` untuk sementara mengarahkan halaman ke `/maintenance`)

#### Mode Maintenance Frontend

Jika koneksi database/backend sedang dipulihkan, tambahkan Environment Variable
`MAINTENANCE_MODE=true` pada project Vercel lalu lakukan redeploy. Semua halaman
frontend diarahkan ke `/maintenance`, yang tetap menampilkan logo dan identitas
KasRT serta menjelaskan bahwa layanan sedang maintenance, bukan server mati.
Setelah layanan normal, ubah kembali menjadi `false` atau hapus variabel tersebut,
lalu redeploy kembali.

## Workflow Inti

1. Jimpitan:
- Petugas input jimpitan.
- Petugas setor batch (`PENDING`).
- Admin Jimpitan approve.
- Sistem catat kas masuk final `APPROVED`.

2. Transfer kas & pengeluaran:
- Dibuat Bendahara (`PENDING`).
- Disetujui Ketua/Sekretaris.

Semua transaksi finansial wajib mengikuti approval flow dan audit actor (`created_by`, `approved_by`, `approved_at`).

## Reminder dan Rekap Otomatis Jimpitan

- Detail kanal, status pengiriman, antrean outbox, pengiriman manual, dan pengaturan reminder dijelaskan di `docs/jimpitan.md` dan `docs/wa_gateway_lab.md`.
- Endpoint reminder backend: `POST /jimpitan/send-shift-reminder`; pengiriman manual root memakai `POST /jimpitan/send-shift-reminder/manual`.
- Rekap bulanan grup memakai antrean persisten `jimpitan_group_notification_outbox`; status `UNCERTAIN` tidak boleh dikirim ulang tanpa pemeriksaan karena berisiko pesan ganda.
- Jadwal aktual harus mengikuti konfigurasi scheduler yang berjalan di deployment. File `frontend/vercel.json` saat ini hanya menetapkan region, bukan jadwal cron.

## Optimasi DB & Cache

1. Index performa:
```bash
cd backend
npm run db:indexes
```

2. Redis cache:
- `dashboard:warga:<user_id>:<month>`
- `dashboard:admin:<module>:<variant>`
- `jimpitan:schedule:weekly:v1`
- Jika Redis down/missing, aplikasi tetap jalan tanpa cache.
- Konfigurasi VPS memakai service `kasrt-redis` internal Docker, cache-only tanpa persistence, maksimal 128 MB.
- Detail TTL, guard schema, pool PostgreSQL, dan deployment Redis ada di `docs/performance.md`.

## Deploy

- Frontend dideploy ke Vercel dari folder `frontend`.
- Backend dan WA Gateway berjalan sebagai container Docker di Debian.
- PostgreSQL menggunakan Neon. VPS menggunakan Redis dedicated KasRT; Upstash hanya diperlukan untuk deployment managed/non-VPS.
- Cloudflare Tunnel mempublikasikan backend dan WA Gateway tanpa membuka port service ke publik secara langsung.
- `CRON_SECRET` pada Vercel dan backend harus sama.
- Detail Docker/Cloudflare tersedia di `infra/vps/README.md`.
- Root dapat memantau dan mengontrol pool koneksi Neon dari `/management/neon`; aksi Disconnect hanya memutus pool backend, bukan menonaktifkan project Neon.

## Migrasi Data Historis

Root-only:
- Frontend: `/management/migrasi-2025`
- Backend: `/migration/*`

Scope:
- `iuran-2025`, `internet-2025`, `lingkungan-2025`, `jimpitan-2025`, `tabungan-2025`, `sosial-2025`, `koperasi-iuran-2025`, `koperasi-loans-2025`
