# WA Gateway Lab

Service ini adalah gateway mandiri berbasis Baileys dan `baileys-antiban` untuk percakapan manual 1:1 serta uji terbatas reminder jimpitan.

> Catatan penting: library WhatsApp tidak resmi tetap memiliki risiko pembatasan akun. Gunakan nomor cadangan dan pertahankan batas penerima yang kecil.

## Tujuan

- Menguji koneksi WhatsApp dari service terpisah.
- Melihat QR login dan nomor yang tertaut.
- Mengirim pesan tes manual dengan limit kecil.
- Menguji reset session saat ingin mengganti nomor.

## Prinsip Aman

- Pakai nomor cadangan, bukan nomor utama.
- Kirim manual dulu secara bertahap; limit harian gateway tetap menjadi pengaman utama.
- Hindari broadcast, pesan identik, dan pengiriman beruntun.
- Utamakan Telegram/dashboard untuk notifikasi operasional rutin.
- Jangan expose service tanpa Cloudflare Access atau firewall.

## Setup Lokal

```bash
cd wa-gateway
cp .env.example .env
npm install
npm start
```

Isi minimal `.env`:

```dotenv
PORT=3010
WA_LAB_SECRET=isi_secret_panjang
WA_AUTH_DIR=./auth
WA_DATA_DIR=./data
WA_LAB_PREFER_LID_SEND=false
TZ=Asia/Jakarta
```

Konfigurasi anti-ban, minimal panjang pesan, typing, logging, dan lokasi state memakai default aman dari kode. Nilai override tersedia pada bagian eksperimen di `.env.example`; gunakan nilai konservatif selama pengujian.

Semua jalur kirim memakai socket yang dibungkus `baileys-antiban`. Sebelum kirim ke nomor `@s.whatsapp.net`, gateway memanggil `onWhatsApp`, tetapi secara default tetap mengirim ke JID nomor telepon (`WA_LAB_PREFER_LID_SEND=false`). Aktifkan LID hanya bila sudah terbukti stabil untuk nomor terkait. Opsi lama `WA_LAB_DISABLE_ANTIBAN` dan `WA_LAB_MANUAL_DIRECT_SEND` sudah tidak dipakai. Nilai delay 90–300 detik juga harus diganti karena backend reminder memiliki timeout 30 detik.

WA Gateway mengaktifkan `getMessage` dengan cache payload pesan terbatas (maksimal
1.000 pesan, TTL 24 jam), cache Signal key store bawaan Baileys, dan cache
metadata grup (maksimal 100 grup, TTL 10 menit). Penghitung retry pesan memakai
`@cacheable/node-cache` dengan TTL 1 jam dan ditempatkan di luar instance socket,
sehingga penghitung tetap konsisten saat socket reconnect dan tidak memulai retry
loop dari nol. Cache penghitung ini berada di memori proses dan dibuat ulang saat
gateway restart.

Cache payload pesan dan metadata grup dihapus saat reset session. Cache tersebut
tidak menggantikan session Signal; error `Bad MAC` akibat session perangkat yang
rusak tetap dapat memerlukan relink/full reset. Statistik cache tersedia di
`/status` pada bagian `inbox.cache`, termasuk jumlah permintaan `getMessage`,
hit, miss, fallback berdasarkan ID, dan fallback ambigu. Fallback ID hanya
dipakai jika tepat satu pesan cocok; jika lebih dari satu, gateway mengembalikan
miss agar tidak mengambil pesan yang salah.
Diagnostic webhook incoming reset PIN tersedia di `/status` pada bagian `inbox`:
`last_incoming_webhook_phone`, `last_incoming_webhook_status`,
`last_incoming_webhook_response`, dan `last_incoming_webhook_error`. Jika pesan masuk sebagai LID tanpa nomor PN,
gateway mencoba menghubungkannya ke satu chat nomor telepon yang baru saja
dikirimi pesan.

Pesan teks yang memuat URL akan dibuatkan link preview oleh Baileys memakai
`link-preview-js`. Gateway mengaktifkan high-quality preview agar thumbnail ikut
diunggah ke WhatsApp dan lebih konsisten tampil di perangkat penerima. Halaman
tujuan harus bisa diakses publik melalui HTTPS dan menyediakan metadata Open
Graph minimal `og:title`, `og:description`, dan `og:image`. Frontend KasRT sudah
menyediakan metadata tersebut dari root layout; `NEXT_PUBLIC_APP_URL` dapat
diisi jika domain produksinya bukan `https://kas02.vercel.app`.

Jika pesan tetap hanya menampilkan URL, periksa log gateway untuk kegagalan
mengambil metadata/gambar, pastikan `og:image` dapat diakses tanpa autentikasi,
dan pastikan deploy gateway memasang dependensi sesuai `package-lock.json`.
Gateway membentuk `linkPreview` secara eksplisit sebelum pesan masuk ke wrapper
anti-ban, sehingga pengiriman tidak bergantung pada generator implisit
`sendMessage`. Endpoint `/status` menyediakan diagnostic
`last_link_preview_url`, `last_link_preview_title`,
`last_link_preview_thumbnail_bytes`, dan `last_link_preview_error`. Nilai byte
thumbnail harus lebih dari `0` agar gambar benar-benar ikut dalam payload.
Gateway memasang `sharp` sebagai dependensi production eksplisit karena Baileys
memerlukannya untuk mengubah `og:image` menjadi thumbnail JPEG. Tanpa pemroses
gambar tersebut, judul preview masih dapat terbaca tetapi byte thumbnail tetap `0`.
File `wa-gateway/.npmrc` mengaktifkan `legacy-peer-deps` karena Baileys 6.7.24
masih mendeklarasikan peer `link-preview-js` 3.x, sedangkan gateway memakai
4.0.4 yang kompatibel dengan API generator Baileys dan sudah memperbaiki celah
SSRF versi lama. Dockerfile wajib ikut menyalin `.npmrc` sebelum `npm install`.

## Setup Docker

### Identitas visual

WA Gateway memakai ikon `wa-gateway/public/kasrt-wa-gateway-icon-512.png` sebagai
favicon, Apple touch icon, dan identitas pada header mini inbox. Ikon ini
menggabungkan rumah lingkungan, gelembung percakapan, tanda cek, dan sinyal
notifikasi sebagai penanda layanan komunikasi warga KasRT.

```bash
cd /srv/kasrt/app
docker compose -f docker-compose.vps.yml up -d --build kasrt-wa-lab
docker logs -f kasrt-wa-lab
```

Service bind ke `127.0.0.1:3010` agar tidak terbuka langsung ke publik.

## Endpoint

UI mini inbox tersedia di root service:

```bash
open http://127.0.0.1:3010/
```

Masukkan `WA_LAB_SECRET` pada field secret, lalu:

1. Klik tombol gear `⚙` untuk membuka pengaturan.
2. Klik `Cek Koneksi` untuk melihat status tertaut.
3. Klik `Ambil QR` jika belum connected.
4. Scan QR dari WhatsApp → Perangkat tertaut → Tautkan perangkat.
5. Setelah connected, tunggu chat 1:1 masuk dari WhatsApp.
6. Jika salah nomor, klik `Reset Session / Ganti Nomor`, lalu scan QR baru.
7. Jika reset biasa membandel, klik `Full Reset / Mulai Awal` untuk menghapus session, chat lokal, dan usage lokal, lalu scan QR baru.
8. Untuk kirim ke nomor tertentu, isi nomor pada field `Nomor WA baru`, klik `Chat`, tulis pesan pertama, lalu `Kirim`.
9. Gunakan tombol `Hapus Chat` untuk menghapus riwayat chat lokal WA Lab.
10. Untuk hapus pesan lokal, tahan lama bubble pesan sampai checklist muncul, pilih pesan, lalu klik tombol `Hapus` di atas textbox.

Semua endpoint API selain `/health` wajib memakai header secret:

```bash
-H "x-wa-lab-secret: isi_secret_panjang"
```

Backend dan WA Gateway memakai satu secret bersama, yaitu `WA_LAB_SECRET`.
`WA_GATEWAY_SECRET` tidak digunakan dan tidak perlu diisi.

Alternatif header lama juga diterima:

```bash
-H "x-wa-gateway-secret: isi_secret_panjang"
```

### Health

```bash
curl -sS http://127.0.0.1:3010/health
```

Endpoint `/health` mengembalikan liveness service sekaligus status session WhatsApp, misalnya `status: "connected"` dan `connected: true`. Workflow deploy VPS menunggu kedua field tersebut menggunakan shell check; runner VPS tidak perlu memasang Node.js di host. HTTP 200 saja tidak dianggap cukup. Jika gateway hidup tetapi belum tertaut atau sedang menghubungkan ulang, endpoint tetap dapat diakses, tetapi workflow belum menyatakan deploy gateway siap.

WA Gateway tidak memakai Chromium, Puppeteer, atau Playwright. Gateway menggunakan Baileys melalui koneksi protokol WhatsApp/WebSocket. Nilai `browser: ['KasRT WA Lab', 'Chrome', '1.0']` di konfigurasi Baileys hanya metadata identitas perangkat yang dilaporkan ke WhatsApp, bukan proses browser yang dijalankan di container.

Reset PIN memakai mode pengiriman `interactive`. Mode ini hanya melewati simulasi mengetik dan pembuatan link-preview agar balasan dua arah lebih cepat; rate limiter dan perlindungan anti-ban tetap aktif. Mode ini tidak dipakai untuk reminder, broadcast, atau notifikasi grup.

Pemrosesan tombol reset PIN admin menggunakan fire-and-forget agar respons UI cepat. Field `whatsapp_notification_started` berarti proses pengiriman sudah dimulai, bukan jaminan pesan sudah diterima dan bukan antrean persisten. Kegagalan dicatat di log backend. Balasan `YA` dari WhatsApp tetap menunggu hasil pengiriman konfirmasi, dengan timeout jalur interaktif 30 detik.

### Persistensi session Baileys

Session Baileys disimpan secara persisten pada bind mount Docker:

- host VPS: `/srv/kasrt/app/wa-gateway/auth`
- di container: `/app/auth`
- konfigurasi: `WA_AUTH_DIR=./auth`

`useMultiFileAuthState` menyimpan `creds.json` dan key session di folder tersebut. Karena workflow memakai `docker compose up --force-recreate` tanpa menghapus bind mount, recreate atau rebuild container tidak meminta scan QR ulang selama folder host tidak dihapus dan nomor WhatsApp masih tertaut. Folder `/app/data` juga dipasang ke host untuk state lokal, termasuk state anti-ban.

Jangan menjalankan `docker compose down -v` sebagai cara rutin untuk deploy; walaupun bind mount tidak dikelola sebagai anonymous volume, penghapusan folder `wa-gateway/auth` atau operasi full reset session memang akan menghapus kredensial dan memerlukan scan QR baru.

### Status

```bash
curl -sS \
  -H "x-wa-lab-secret: isi_secret_panjang" \
  http://127.0.0.1:3010/status
```

Status menampilkan state koneksi, nomor tertaut, limit harian, statistik anti-ban, presence, delivery receipt, serta detail target kirim terakhir. Nilai `last_outgoing_transport` harus `baileys-antiban`. Untuk trace PN/LID, cek `last_outgoing_requested_jid`, `last_outgoing_resolved_jid`, `last_outgoing_resolved_lid`, dan `last_outgoing_jid`.

Saat dibuka langsung lewat browser, `/status` menampilkan halaman status yang memakai `WA_LAB_SECRET` tersimpan dari mini inbox pada browser dan origin yang sama. Endpoint JSON tetap hanya dapat diakses dengan header secret; `curl` dan backend tidak berubah.

### QR Login

```bash
curl -sS \
  -H "x-wa-lab-secret: isi_secret_panjang" \
  http://127.0.0.1:3010/qr
```

Gunakan nilai `qr_data_url` untuk membuka QR di browser, lalu scan dari WhatsApp. Mini inbox memperbarui QR otomatis setiap 5 detik selama panel QR terbuka, sehingga QR terbaru akan tampil ketika Baileys menerbitkan QR pengganti yang lama.

Reminder WA Jimpitan memilih penerima secara acak dari nomor valid yang belum berhasil dikirimi pada siklus berjalan. Setelah seluruh kandidat mendapat giliran, rotasi dimulai kembali.

Sapaan personal reminder menggunakan `jimpitan_alias` terlebih dahulu. Jika alias kosong atau hanya berisi spasi, sistem memakai kata pertama dari `nama`. Tidak ada fallback tambahan seperti `Bapak/Ibu` jika alias dan nama tidak tersedia.
Template WA reminder memakai judul **Pengingat Ronda & Jimpitan**, menampilkan tanggal, daftar rekan ronda lain pada jadwal yang sama secara horizontal, serta menegaskan bahwa pukul 21.00–08.00 WIB adalah waktu input jimpitan. Tautan langsung menuju `https://kas02.vercel.app/jimpitan`; daftar rekan tidak ditampilkan jika kosong. Nama penerima hanya digunakan untuk sapaan, tidak diulang dalam daftar rekan.
Mode penerima dapat diubah dari `/management/whatsapp` menjadi **Semua nomor valid pada shift**. Mode ini mengirim ke seluruh petugas shift yang memiliki nomor WA valid dan mengabaikan batas maksimum/rotasi.

### Notifikasi Setoran ke Grup RT

Backend dapat mengirim notifikasi otomatis ke grup WhatsApp setelah setoran Jimpitan diajukan. Isi pesannya memakai formatter rekap bulanan otomatis: rekap tanggal, nominal rata kanan, tanda pending, garis pemisah, dan total bulanan. Untuk setiap tanggal operasional/shift hanya dibuat satu pesan grup. Setoran petugas berikutnya pada tanggal yang sama mengedit pesan yang sama dengan rekap bulanan terbaru; tanggal operasional berbeda memiliki pesan tersendiri. Isi rekap pada tanggal yang sama tetap mencakup akumulasi semua setoran yang tercatat. Pengaturan reminder dan JID grup dikelola dari `/management/whatsapp`; env hanya dipakai untuk URL dan secret koneksi gateway.

Setoran manual Admin Jimpitan/root melalui input pemasukan harian dan setoran
susulan juga memperbarui rekap grup sesuai tanggalnya. Input by-name yang
langsung APPROVED oleh root/Admin Jimpitan mengikuti perilaku yang sama.
JID grup kini dapat diatur dari `/management/whatsapp`; nilai tersebut disimpan
di `app_settings` dan menjadi satu-satunya sumber konfigurasi JID grup.
Halaman tersebut juga dapat mengambil daftar grup dari gateway melalui tombol
**Ambil Daftar Grup**. Jika pengiriman ditolak karena sesi WhatsApp sementara
belum connected, notifikasi tidak hilang begitu saja: backend menyimpan pekerjaan
ke tabel PostgreSQL `jimpitan_group_notification_outbox`. Worker memeriksa antrean
setiap 5 detik, mengklaim pekerjaan secara aman antarproses, dan mengirim rekap
bulanan. Kegagalan sementara (WhatsApp belum connected atau HTTP 5xx) dijadwalkan
ulang dengan exponential backoff sampai 12 percobaan; proses restart tidak menghapus
antrean. Pekerjaan yang terus gagal menjadi `FAILED`, konfigurasi yang belum ada
menjadi `SKIPPED`, dan kegagalan jaringan yang hasil kirimnya ambigu menjadi
`UNCERTAIN` agar tidak otomatis mengirim pesan ganda. Setoran per-warga dan setoran
total shift menulis antrean dalam transaksi database yang sama dengan setoran.
Pemrosesan bersifat at-least-once: jika proses mati tepat setelah WhatsApp menerima
pesan tetapi sebelum status `SENT` tersimpan, pesan mungkin terkirim ulang setelah
lease pemrosesan kedaluwarsa.

Status antrean dapat diperiksa dari database:

```sql
SELECT id, month_key, context, status, attempts, next_attempt_at,
       last_error, created_at, sent_at
FROM jimpitan_group_notification_outbox
ORDER BY id DESC
LIMIT 50;
```

Untuk melihat JID grup yang diikuti nomor tertaut, gunakan `GET /groups` dengan secret gateway. Endpoint ini mengambil grup langsung dari WhatsApp dan mengembalikan `jid` berakhiran `@g.us`, tidak bergantung pada daftar chat lokal.

### Kirim Tes Manual

```bash
curl -sS -X POST http://127.0.0.1:3010/send-test \
  -H "content-type: application/json" \
  -H "x-wa-lab-secret: isi_secret_panjang" \
  -d '{"phone":"6281234567890","text":"Halo, ini tes manual KasRT WA Lab."}'
```

### Hapus Chat/Pesan Lokal

```bash
curl -sS -X DELETE \
  -H "x-wa-lab-secret: isi_secret_panjang" \
  "http://127.0.0.1:3010/chats/6281234567890%40s.whatsapp.net"

curl -sS -X DELETE \
  -H "x-wa-lab-secret: isi_secret_panjang" \
  "http://127.0.0.1:3010/chats/6281234567890%40s.whatsapp.net/messages/ID_PESAN"
```

Hapus chat/pesan hanya membersihkan data lokal WA Lab di `wa-gateway/data/chats.json`; chat di aplikasi WhatsApp HP tidak ikut dihapus.

### Full Reset

```bash
curl -sS -X POST http://127.0.0.1:3010/session/full-reset \
  -H "content-type: application/json" \
  -H "x-wa-lab-secret: isi_secret_panjang" \
  -d '{"confirm":"FULL_RESET"}'
```

Full reset menghapus session auth, chat lokal, usage lokal, dan state warm-up
`wa-gateway/data/antiban-state.json`. Setelah itu akun dimulai dari warm-up day 1.
Penghapusan state dilakukan sebelum session baru dibuat agar `baileys-antiban`
tidak memuat snapshot lama.

Full reset tidak menghapus batas warm-up. Dengan `WA_ANTIBAN_PRESET=conservative`,
batas hari pertama tetap `15` pesan; reset hanya mengembalikan hitungan menjadi
`0/15`. Gunakan preset/config antiban yang sesuai bila membutuhkan batas berbeda.

Gunakan hanya saat memang ingin mulai ulang akun/session. Untuk sekadar mengganti
nomor tanpa menghapus chat, usage, dan state warm-up, gunakan reset session biasa.

Limit nomor unik harian untuk reminder dikontrol dari `/management/whatsapp` dan
disimpan di `app_settings`. Gateway memakai default aman `20` untuk kirim manual
yang tidak membawa limit dari Management.

### Mini Inbox 1:1

Bubble pesan pada mini inbox menampilkan kartu link preview berisi thumbnail,
judul, deskripsi, dan domain jika metadata tersedia. Pesan keluar dari endpoint
`/send-test`, chat baru, dan balasan disimpan bersama metadata preview; pesan
masuk juga membaca preview dari payload WhatsApp.

```bash
curl -sS \
  -H "x-wa-lab-secret: isi_secret_panjang" \
  http://127.0.0.1:3010/chats
```

Balasan hanya bisa dikirim ke chat 1:1 yang sudah pernah mengirim pesan masuk.
Pada WhatsApp baru, chat masuk bisa muncul sebagai `@lid`, bukan `@s.whatsapp.net`; pakai `jid` persis dari endpoint `/chats`.
Gateway akan mencoba menggabungkan balasan `@lid` ke chat nomor yang baru dikirimi pesan dalam 10 menit terakhir jika kandidatnya hanya satu. Jika pesan incoming yang sama muncul di chat `@lid` dan `@s.whatsapp.net` dalam 2 menit, gateway menganggapnya duplicate dan menyimpan satu percakapan saja. Jika ada beberapa kandidat, chat dibiarkan terpisah agar tidak salah gabung.
Status centang pesan keluar diperbarui dari event `messages.update` dan `message-receipt.update`; jika WhatsApp/Baileys tidak mengirim receipt, centang tetap best effort.

```bash
curl -sS -X POST "http://127.0.0.1:3010/chats/6281234567890%40s.whatsapp.net/reply" \
  -H "content-type: application/json" \
  -H "x-wa-lab-secret: isi_secret_panjang" \
  -d '{"text":"Baik, pesan sudah diterima."}'
```

Mulai chat ke nomor tertentu:

```bash
curl -sS -X POST http://127.0.0.1:3010/chats/start \
  -H "content-type: application/json" \
  -H "x-wa-lab-secret: isi_secret_panjang" \
  -d '{"phone":"6281234567890","text":"Halo, ini pesan pertama dari KasRT WA Lab."}'
```

### Ganti Nomor

```bash
curl -sS -X POST http://127.0.0.1:3010/session/reset \
  -H "content-type: application/json" \
  -H "x-wa-lab-secret: isi_secret_panjang" \
  -d '{"confirm":"RESET"}'
```

Setelah reset, ambil QR baru dari `/qr`. Reset session biasa hanya menghapus
session auth dan tidak mereset usage, chat lokal, atau state warm-up.

## Deploy via Cloudflare Tunnel

Tambahkan ingress baru hanya jika service perlu diakses dari UI/admin. Karena `cloudflared` berjalan sebagai service systemd, edit config aktif di `/etc/cloudflared/config.yml`, bukan `~/.cloudflared/config.yml`.

```yaml
- hostname: wa-lab-kasrt.tripleatech.my.id
  service: http://localhost:3010
```

Untuk hostname produksi lab yang dipakai sekarang, gunakan:

```yaml
- hostname: wa-kasrt.tripleatech.my.id
  service: http://localhost:3010
```

Tambahkan sebelum rule akhir `http_status:404`, lalu buat DNS route tunnel:

```bash
cloudflared tunnel route dns b44654ea-654f-495d-a844-a513255faae3 wa-kasrt.tripleatech.my.id
sudo systemctl restart cloudflared
curl -sS https://wa-kasrt.tripleatech.my.id/health
```

Untuk uji awal, lebih aman akses dari terminal VPS melalui `127.0.0.1`. Jika domain publik dibuka, sebaiknya pasang Cloudflare Access karena UI menyimpan secret di browser lokal.

## Batasan

- Library WhatsApp unofficial tetap berisiko banned.
- `baileys-antiban` hanya mengurangi risiko dengan delay/limit, bukan menjamin aman.
- Gateway tidak memiliki jalur kirim langsung melalui raw socket; seluruh pesan melewati `wrapSocket()`.
- Link preview hanya terbentuk jika gateway dapat mengambil halaman dan gambar Open Graph sebelum timeout; kegagalan preview tidak menggagalkan pengiriman teks.
- Warm-up dan daftar chat dikenal disimpan di `wa-gateway/data/antiban-state.json` melalui volume Docker.
- Waktu pertama nomor tertaut disimpan di `wa-gateway/data/connection-state.json`; restart/redeploy gateway tidak mengulang cooldown umur koneksi, tetapi pergantian nomor membuat timestamp baru.
- Reminder jimpitan backend hanya boleh memakai mode uji terbatas: nomor valid dari petugas shift.
- Root mengatur status reminder WA, mode penerima, maksimum penerima, batas nomor unik harian, minimum umur koneksi, dan JID grup dari `/management/whatsapp`. Nilai tersebut disimpan di `app_settings` dengan key `wa_jimpitan_reminder`; tidak ada fallback env untuk pengaturan ini.
- URL gateway dan secret koneksi tetap tersedia lewat env backend.
- `/management` mengambil status dan QR melalui proxy backend root-only; proxy memakai session gateway yang sama dengan mini inbox. Mini inbox tidak membuat koneksi atau QR kedua.
- Sapaan reminder diacak sebagai satu paket tanpa pengulangan jika jumlah penerima tidak melebihi pilihan sapaan; setelah pilihan habis, sapaan dapat berulang.
- Reminder otomatis WA Lab menunggu umur koneksi minimal sesuai pengaturan `/management/whatsapp` (default aplikasi `180` menit) sejak nomor pertama kali tertaut pada gateway.
- Jika nanti dipakai produksi, lebih baik tetap dibuat opt-in dan manual approval.


Untuk memeriksa pesan grup yang terhubung dengan tanggal operasional:

```sql
SELECT operational_date, month_key, group_jid, message_id, updated_at
FROM jimpitan_group_message_state
ORDER BY operational_date DESC
LIMIT 30;
```
