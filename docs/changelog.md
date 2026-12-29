# Changelog

## 2026-12-22

### Diperbaiki
- Label hari Minggu pada pemetaan tanggal Jimpitan diseragamkan menjadi **Ahad**.
- Template reminder Telegram/WhatsApp dan rekap grup juga diseragamkan agar menampilkan **Ahad**.

## 2026-12-21

### Diubah
- Pemantauan status rekap bulanan Jimpitan dipusatkan di `/management`, pada card **Status Reminder Jimpitan**. Pemeriksaan status tetap manual agar tidak menambah polling/query berulang ke Neon.

# Changelog

## 2026-12-21

### Ditambahkan
- Admin Jimpitan dapat mengirim notifikasi rekap WA grup segera setelah menyimpan pemasukan harian V2 manual, tanpa menunggu input petugas shift berikutnya. Pengiriman memakai outbox event-driven, membangunkan antrean aktif, dan menolak status UNCERTAIN untuk mencegah duplikasi.

## 2026-12-21

### Diperbaiki
- Menghapus polling status rekap bulanan Jimpitan setiap 2,5 detik yang menambah query berulang ke Neon. Status dibaca saat halaman/periode dibuka dan dapat diperbarui secara manual; pengiriman tetap berjalan melalui outbox worker event-driven.

## 2026-12-16

### Diperbaiki
- Lebar tombol Kirim Rekap Bulanan pada tampilan mobile disamakan dengan tombol aksi lainnya.
- Tombol Kirim Rekap Bulanan pada desktop disejajarkan dengan bagian bawah input pilihan bulan.
- Rekap grup bulan berjalan kembali dibatasi sampai tanggal shift operasional berjalan, bukan langsung menampilkan satu bulan penuh.
- Mencegah aksi manual notifikasi tanggal membuat antrean baru untuk tanggal yang sudah `SENT`; status gagal/dilewati kini memakai antrean lama saat retry.

## 2026-12-14

### Diperbaiki
- Menambahkan logging selektif untuk query Neon yang lambat/gagal dan tahap penting reminder Jimpitan agar sumber beban dapat ditelusuri tanpa mencatat nilai parameter.
- Menambahkan ringkasan request backend, hit/miss cache dashboard, dan aktivitas tick outbox untuk membedakan trafik pengguna dari worker internal.
- Memperbaiki tight loop worker outbox saat delay job terbaca nol tetapi tidak ada pekerjaan yang dapat diproses; kondisi ini sekarang tidak menjadwalkan polling ulang dan tidak membanjiri log.
- Memperbaiki setoran Jimpitan yang sudah membuat row outbox tetapi belum membangunkan worker; notifikasi grup sekarang dipicu langsung setelah commit.
- Menambahkan tombol dan endpoint aman untuk membangunkan notifikasi grup Jimpitan berstatus `PENDING`, dengan keterangan terpisah dari pengiriman rekap bulanan.
- Menghapus endpoint dan tombol direct-send lama yang dapat melewati outbox dan berisiko mengirim pesan grup duplikat.
- Tombol notifikasi grup kini menyamakan style dengan tombol rekap bulanan dan dapat memulihkan antrean setoran yang sebelumnya `SKIPPED` khusus karena JID grup belum tersedia.
- Rekap grup kini menampilkan semua tanggal dalam bulan, memakai `-` untuk hari tanpa setoran. Tiga aksi manual di Management memakai toast dan menunggu proses worker selesai sebelum menampilkan hasil.

## 2026-12-10

### Ditambahkan
- Modul root `/management/neon` untuk melihat status pool, cek koneksi, serta connect/disconnect pool PostgreSQL Neon dari backend.
- Logging kritis koneksi database pada startup, error pool, dan aksi kontrol dari Management tanpa logging setiap query.

## 2026-12-08

### Diperbaiki
- Batas input Jimpitan diseragamkan sampai pukul **08.00 WIB** pada validasi backend, label halaman, template Telegram/WhatsApp, dan dokumentasi.
- Scheduler rekap bulanan diperbaiki agar catch-up setelah pukul 08.00 hanya berjalan satu kali dan tidak membuat loop pada tanggal 1–3. Rekap tetap dibuat meskipun hari terakhir bulan tidak memiliki input petugas.
- Monthly-close otomatis kini dilewati jika tanggal terakhir bulan sudah memiliki input petugas; jika tidak ada input, sistem melakukan satu pemeriksaan `EXISTS` ringan lalu membuat outbox rekap.
- Worker outbox kini menjadwalkan retry 60 detik setelah koneksi database terputus agar status `PENDING` pulih otomatis tanpa loop query cepat.

## 2026-12-07

### Diperbaiki
- Scheduler rekap bulanan Jimpitan tidak lagi di-reschedule dari endpoint pengaturan. Worker hanya membuat satu timer saat mulai dan setelah timer selesai, sehingga retry browser atau request pengaturan berulang tidak membuat loop query Neon. Perubahan jam/status berlaku setelah backend restart/redeploy berikutnya.
- Timer monthly-close memakai batas aman `setTimeout` Node.js. Target lebih dari 24,8 hari tidak lagi overflow menjadi timer sekitar 1 ms yang menyebabkan loop query Neon.
- Cache ringkasan dashboard warga diperpanjang menjadi 300 detik, pemeriksaan schema Jimpitan dijalankan sekali per proses, dan pool PostgreSQL dibatasi agar query serta koneksi berulang tidak membebani Neon.
- VPS kini memakai Redis dedicated KasRT internal Docker sebagai cache-only, dengan batas memory 128 MB dan tanpa persistence; Redis Eduflow tidak digunakan bersama.
- Script deploy VPS kini menyalakan dan menunggu `kasrt-redis` healthy sebelum deploy backend.
- Dashboard admin kini memakai cache Redis 120 detik agar aggregate Bendahara dan modul lain tidak menghitung ulang pada setiap pembukaan halaman.
- Sinkronisasi anggota Internet dan Lingkungan dibatasi sekali per 5 menit per proses agar halaman daftar tidak menjalankan query sinkronisasi berulang.
- Dashboard warga dan admin kini memakai single-flight cache agar pembukaan halaman bersamaan tidak memicu query Neon duplikat saat cache kosong.
- Guard schema diperluas ke modul Koperasi, Asset, Security, Auth, dan App Settings agar DDL request-time tidak berulang setelah backend aktif.

## 2026-11-22

### Ditambahkan
- Frontend memiliki mode maintenance global melalui `MAINTENANCE_MODE`; pengguna diarahkan ke halaman informasi berlogo KasRT agar jelas bahwa layanan sedang maintenance, bukan server mati.

### Diperbaiki
- Halaman maintenance ditandai sebagai Client Component agar tombol muat ulang tidak menggagalkan build Next.js.
- Tombol “Coba Muat Ulang” dihapus karena pemulihan maintenance dikendalikan dari konfigurasi deployment Vercel.

## 2026-11-05

### Dokumentasi
- Audit dokumentasi lintas riwayat perubahan dilakukan; ditambahkan dokumentasi operasional Jimpitan, rekonsiliasi changelog Oktober–November, koreksi indeks README, serta aturan wajib dokumentasi untuk setiap perubahan.

### Ditambahkan dan diubah
- Buku Kas Jimpitan kini menyediakan tahap **Preview Excel** sebelum file diunduh. Pratinjau ditampilkan sebagai lembar laporan A4 landscape dengan ringkasan saldo, tabel mutasi bulanan, ruang pengesahan, serta opsi cetak langsung atau unduh Excel.
- Perhitungan bulan yang belum berjalan pada pratinjau mengikuti tahun dan bulan kalender saat ini, bukan batas bulan yang dikunci secara statis.

## 2026-11-04

### Diperbaiki
- Notifikasi approval Jimpitan menampilkan nama petugas/pengumpul yang dapat dibaca, termasuk penyelesaian data nama collector pada detail Telegram.
- Antrean approval Jimpitan diurutkan dari pengajuan terbaru ke terlama.

## 2026-11-03

### Diubah
- Kontrol pengiriman rekap bulanan manual dirapikan: pemilihan periode dan tombol kirim diselaraskan, serta ditempatkan berdampingan dengan kontrol reminder manual pada desktop.

## 2026-11-02

### Ditambahkan
- Root dapat mengirim ulang rekap Jimpitan bulanan secara manual dari halaman Management/Pengiriman Manual Hari Ini dengan memilih periode bulan yang sudah berlalu. Sistem memeriksa status outbox agar rekap yang sudah terkirim tidak dikirim dua kali.

## 2026-10-29

### Diperbaiki
- Worker notifikasi grup WhatsApp Jimpitan diperkuat agar antrean lebih tahan terhadap kegagalan proses dan status pengiriman tetap dapat ditelusuri.

## 2026-10-27

### Ditambahkan
- Pengiriman rekap bulanan Jimpitan ke grup WhatsApp dijadwalkan otomatis dan menggunakan antrean outbox persisten.

## 2026-10-25

### Diperbaiki
- Pembaruan pesan grup WhatsApp setelah input pemasukan Jimpitan manual dipindahkan ke proses antrean agar respons penyimpanan tidak menunggu proses kirim gateway.

## 2026-10-23

### Diubah
- Kontrol reminder Jimpitan manual diperjelas agar tujuan dan tindakan pengiriman lebih mudah dibedakan.

## 2026-10-22

### Ditambahkan dan diubah
- Root memperoleh pemicu pengiriman reminder Jimpitan manual.
- Label dan tata letak kontrol pengiriman manual dirapikan.

## 2026-10-21

### Diperbaiki
- Buku Kas Jimpitan Excel dirapikan menjadi ringkasan bulanan dengan rincian pengeluaran per transaksi, format tanggal Indonesia, deskripsi yang dinormalisasi, serta saldo berjalan yang dikoreksi.
- Notifikasi Jimpitan diarahkan melalui satu kanal sesuai aturan konfigurasi agar penerima tidak menerima notifikasi ganda.

## 2026-10-20

### Ditambahkan dan diperbaiki
- Admin Jimpitan dapat mencatat pengeluaran kas Jimpitan.
- Keterangan dan tanggal pada ekspor buku kas dinormalisasi agar konsisten dan mudah dibaca.

## 2026-10-19

### Diubah
- Pengaturan keanggotaan Jimpitan dibuat collapse secara default dan toggle status anggota diberi penekanan visual yang lebih jelas.

## 2026-10-16

### Ditambahkan dan diperbaiki
- Buku kas Jimpitan tahunan menyediakan saldo awal/akhir, total pemasukan/pengeluaran, dan mutasi berstatus `APPROVED`, beserta ekspor Excel.
- Pagination dan tata letak buku kas Jimpitan disempurnakan untuk layar kecil.
- Saldo Jimpitan yang masih dititipkan pada admin tidak dihitung sebagai Kas Umum Bendahara sebelum setoran disetujui.
- Timeout reminder WA Lab diselaraskan dengan jeda anti-ban gateway; status yang belum terkonfirmasi tidak otomatis dianggap gagal dan tidak dikirim ulang otomatis.

## 2026-10-13

### Diperbaiki

- Dashboard menampilkan kerangka lengkap kartu ringkasan, kas umum, tunggakan, kontribusi, dan jadwal beserta spinner pada nilai yang belum tersedia; kegagalan memuat ringkasan menampilkan status dan tombol coba lagi, bukan spinner tanpa akhir.
- Loading kewajiban Internet hanya ditampilkan setelah status member diketahui dan hanya untuk member Internet. Warga nonmember tidak lagi melihat placeholder/spinner atau pesan gagal khusus Internet; loading bagian lain tetap independen.
- Dashboard kini memeriksa status keanggotaan sebelum mengambil riwayat pembayaran khusus Internet, Lingkungan, Koperasi, Jimpitan, dan Tabungan. Query tunggakan/ saldo untuk modul yang bukan keanggotaan warga dilewati; placeholder modul juga tidak ditampilkan sebelum status member diketahui.
- Filter periode pada Informasi Pribadi kini menghitung selisih pembayaran terhadap target untuk Iuran Wajib, Internet, Lingkungan, dan angsuran Koperasi dari data bulan terpilih. Angka tunggakan akumulatif tetap ditampilkan terpisah di bagian Tunggakan Anda; saldo tabungan tetap berupa saldo terkini.
- Ringkasan dashboard dipisah menjadi tiga permintaan independen: data utama warga, pembayaran Internet bulanan, dan saldo/tunggakan/kas umum. Endpoint utama tidak lagi menunggu query Internet bulanan atau snapshot keuangan, sehingga kelompok tersebut dapat ditampilkan begitu masing-masing selesai.
- Layout global menggunakan `scrollbar-gutter: stable` agar kontainer terpusat tidak bergeser horizontal saat konten asinkron membuat scrollbar vertikal muncul; membantu mengurangi potensi Cumulative Layout Shift (CLS).
- Loading `/dashboard` dioptimalkan: ringkasan pribadi, jadwal, profil, dan panel admin dimuat secara independen agar respons lambat pada satu panel tidak menahan panel lain. Query ringkasan warga yang independen dijalankan paralel dalam kelompok terbatas setelah inisialisasi tabel modul.
- Query ringkasan dashboard kini menjalankan pengambilan data Internet bulanan secara paralel dengan query independen lainnya. Inisialisasi tabel laporan menggunakan satu promise bersama agar permintaan bersamaan tidak memicu inisialisasi tabel berulang.

## 2026-10-12

### Diperbaiki

- Reminder Jimpitan WA Lab membedakan pesan yang terkonfirmasi terkirim, gagal secara jelas, dan belum terkonfirmasi karena timeout. Timeout tidak lagi dihitung sebagai kegagalan pasti; log/API, notifikasi admin, dan halaman Management menampilkan penghitung `wa_uncertain` serta status penerima `uncertain`. Tidak ada pengiriman ulang otomatis untuk menghindari pesan ganda.
- Halaman `/jimpitan` menentukan antarmuka V1/V2 melalui endpoint mode yang ringan sambil memuat daftar warga secara paralel. Mode tidak lagi ditebak dari default awal, sehingga V1 dan V2 sama-sama tampil sesuai konfigurasi tanpa menunggu seluruh data operasional selesai dimuat.

- Dukungan instalasi PWA Safari/iPhone diperbaiki dengan Apple Touch Icon dan panduan Tambahkan ke Layar Utama.
- Instruksi instalasi PWA kini membedakan Safari iOS, browser lain di iPhone/iPad, dan Safari Mac.
- Manifest PWA dipindahkan ke `app/manifest.ts` mengikuti standar metadata Next.js.

Semua perubahan penting KasRT dicatat di file ini.

## 2026-10-12

### Diperbaiki

- Sapaan reminder WhatsApp Jimpitan kini memprioritaskan `jimpitan_alias`, lalu memakai nama depan dari `nama` jika alias kosong; fallback `Bapak/Ibu` dihapus. Panduan reminder dan dokumentasi WA Gateway diselaraskan.
- Template reminder WhatsApp Jimpitan dirapikan untuk pengingat ronda dan pengambilan jimpitan, daftar rekan ronda horizontal, waktu input 21.00–06.00 WIB, serta tautan langsung ke halaman Jimpitan.
- Template reminder Telegram Jimpitan kini personal, menampilkan alias/nama depan, rekan ronda hari yang sama dalam satu baris, jam input 21.00–06.00 WIB, tautan langsung, dan ucapan penutup.
- Notifikasi rekap grup WhatsApp dijalankan di latar belakang setelah input/setoran tersimpan agar jeda anti-ban gateway tidak menahan respons API.
- Form input/setoran Jimpitan V2 dan input manual admin menampilkan toast sukses segera setelah API mengonfirmasi penyimpanan; refresh daftar berjalan terpisah dan tombol tetap mencegah klik ganda selama proses simpan.

## 2026-10-07

### Ditambahkan

- Worker outbox notifikasi grup Jimpitan diubah dari polling 5 detik menjadi event-driven; scheduler monthly-close memakai timer menuju waktu kirim sehingga query idle ke Neon berkurang.
- Logging pengiriman Telegram diperjelas dengan klasifikasi timeout, DNS/TLS/network error, dan HTTP error; chat ID dimasking agar aman di log.
- `frontend/.env.example` ditambahkan untuk deployment Vercel; README diselaraskan dengan arsitektur frontend Vercel, backend/WA Gateway Debian, database Neon, dan Redis Upstash.
- `.env.example` backend dan WA Gateway dirapikan menjadi kelompok wajib, koneksi, webhook, cache, dan anti-ban dengan komentar sumber konfigurasi yang jelas.
- `/panduan` diperbarui mengikuti alur terbaru Jimpitan V1/V2, WA Gateway, reset PIN via WhatsApp, penarikan Tabungan, dan pengecualian Presensi.
- Lebar ringkasan mode Jimpitan V1/V2 disamakan dengan card di atas dan bawahnya melalui wrapper kontainer yang konsisten.
- Tombol input Jimpitan V2 kini berlabel **Simpan Perolehan dan Setor Jimpitan**, memakai ikon, dan tombol Share Shift WA dibuat selebar tombol simpan.
- Batas nomor unik harian WA reminder dipindahkan ke `/management/whatsapp`; gateway tidak lagi membaca `WA_LAB_DAILY_UNIQUE_LIMIT` dari env.
- Lebar kontainer `/operasional/jimpitan` disamakan dengan modul operasional admin lain menggunakan batas `max-w-6xl`.
- Layout `/management/whatsapp` dirapikan: pilihan mode penerima tampil sebelum batas maksimum, dan batas maksimum nonaktif saat mode semua nomor valid dipilih.
- Pengaturan reminder dan JID grup WA kini sepenuhnya memakai `/management/whatsapp`; env backend tidak lagi menjadi fallback konfigurasi operasional.
- Tombol Share Bulanan WA di halaman Jimpitan dihapus karena rekap bulanan kini dikirim otomatis ke grup yang dikonfigurasi. Label jadwal shift dipindahkan ke kanan atas card Jimpitan V2.
- JID grup WhatsApp Jimpitan kini dapat diatur dari `/management/whatsapp`; laporan error reminder WA menampilkan seluruh target yang gagal, bukan hanya error pertama.
- Reset PIN dari Inbox aplikasi kini mengirim notifikasi WhatsApp hasil reset yang sama seperti konfirmasi `YA`.
- Rekap Jimpitan grup tetap mengirim pesan baru pada setiap setoran, tetapi beberapa setoran pada tanggal yang sama diakumulasikan dalam satu baris.
- Setoran manual Admin Jimpitan/root, input by-name APPROVED, dan setoran susulan memperbarui rekap grup sesuai tanggal.
- Pengaturan JID grup Jimpitan ditambahkan ke `/management/whatsapp`, termasuk pemilihan dari daftar grup gateway.
- Error reminder WA di halaman Management kini menampilkan seluruh nomor yang gagal beserta alasannya.

## 2026-10-05

### Diperbaiki

- Penghitung retry Baileys kini dipertahankan lintas reconnect socket selama proses gateway hidup untuk mencegah retry pesan dimulai ulang dari nol.

## 2026-10-06

### Ditambahkan

- Cache `getMessage` WA Gateway menambahkan fallback berdasarkan ID pesan dengan perlindungan jika lebih dari satu JID cocok.
- Statistik permintaan `getMessage` (hit, miss, fallback, dan ambigu) ditampilkan pada `/status`.

### Diperbaiki

- Refresh dan penghapusan cache `getMessage` melalui fallback ID kini memakai kunci JID asli, bukan kunci permintaan yang berbeda.

## 2026-10-02

### Ditambahkan

- Konfirmasi reset PIN dari WhatsApp kini menyamakan format nomor lokal `08...` dan format internasional `628...` saat mencari request pending.
- Respons webhook reset PIN kini menjelaskan alasan diabaikan atau status pengiriman notifikasi hasil reset; WA Gateway menampilkannya pada `/status`.
- Konfigurasi secret WA diseragamkan menjadi satu env `WA_LAB_SECRET`; fallback `WA_GATEWAY_SECRET` dihapus agar tidak terjadi mismatch autentikasi webhook.
- WA Gateway memperkuat alur reset PIN untuk pesan incoming LID dengan fallback pemetaan ke chat nomor telepon terakhir dan menampilkan hasil webhook incoming pada `/status`.
- Notifikasi otomatis setoran Jimpitan ke grup WA kini memakai format yang sama persis dengan tombol Share Bulanan WA manual.
- WA Gateway mengaktifkan `getMessage` dengan cache payload pesan terbatas untuk membantu retry dan pengiriman ulang pesan Baileys.
- Signal key store Baileys kini memakai `makeCacheableSignalKeyStore`.
- Metadata grup dicache sementara agar pengiriman grup tidak selalu meminta metadata ulang.
- Statistik cache WA tersedia pada `/status` di `inbox.cache`; cache dibersihkan saat reset session.

## 2026-09-03

### Ditambahkan

- WA Gateway kini memasang `link-preview-js` dan mengaktifkan high-quality link preview Baileys agar URL pada reminder menampilkan judul, deskripsi, dan thumbnail di perangkat penerima.
- Metadata Open Graph/Twitter Card ditambahkan agar preview tautan KasRT lebih informatif.
- Kartu approval responsif global ditambahkan untuk menampilkan judul, tanggal operasional, pembuat/petugas, detail, tanggal pengajuan, nominal, dan aksi secara utuh di mobile maupun desktop.
- `/management` menampilkan 30 login terbaru khusus root dengan pagination 10 item dan detail perangkat/jaringan.
- Backend menyimpan setiap login berhasil ke `login_audit_logs`; PIN tidak pernah disimpan dalam audit dan histori tetap tersedia jika akun pengguna kemudian dihapus.

### Diubah

- Approval Setoran Jimpitan tidak lagi menyatukan tanggal dan nama petugas dalam judul panjang; informasi tersebut disajikan sebagai metadata terpisah agar tidak terpotong pada layar kecil.
- Halaman Approval utama dan Approval Bendahara memakai komponen kartu approval global yang sama agar modul approval berikutnya memiliki pola tampilan konsisten.
- Kartu Login Terakhir lama di `/management/struktur` dihapus; pemantauan login dipusatkan di audit lengkap `/management`, sedangkan halaman Struktur kembali fokus pada warga, role, dan organisasi.
- Detail teknis setiap audit login di `/management` dibuat collapse secara default melalui toggle inline di bawah waktu login, tanpa subcard; identitas dan waktu tetap terlihat agar daftar ringkas di mobile maupun desktop.
- Detail audit login mengganti Host Backend dan Referer dengan model perangkat serta detail platform (versi, arsitektur, dan bitness) dari User-Agent Client Hints jika didukung browser.
- Urutan detail audit login dikelompokkan menjadi perangkat, software/platform, lokal browser, lalu jaringan agar alur informasinya konsisten pada tampilan mobile dan desktop.
- WA Gateway kini membentuk payload `linkPreview` secara eksplisit sebelum melewati wrapper anti-ban dan menampilkan diagnostic URL, judul, ukuran thumbnail, serta error preview terakhir di `/status`.
- WA Gateway menjadikan `sharp` sebagai dependensi production eksplisit agar gambar Open Graph dapat dikonversi menjadi thumbnail JPEG; diagnostic preview kini juga menjelaskan saat `og:image` tidak tersedia atau konversinya gagal.
- Mini inbox WA Gateway kini menampilkan kartu link preview pada bubble pesan dengan thumbnail, judul, deskripsi, dan domain serta menyimpan preview untuk pesan keluar dan masuk.
- WA Gateway memiliki ikon layanan khusus berupa rumah lingkungan, gelembung percakapan, cek, dan sinyal notifikasi; ikon digunakan pada favicon serta header mini inbox.
- Membuka `/status` langsung dari browser kini menampilkan halaman diagnostic yang memakai secret tersimpan pada mini inbox; API JSON `/status` tetap dilindungi header secret.
- Sapaan reminder WA Jimpitan kini diacak tanpa pengulangan dalam satu eksekusi, sehingga dua nomor penerima tidak lagi menerima sapaan yang sama.
- Root kini dapat mengatur reminder WA Jimpitan dari `/management`: aktif/nonaktif, jumlah penerima bertahap sampai 20 per eksekusi, dan minimum umur koneksi WA Gateway tanpa perlu redeploy backend.
- `/management` kini menyediakan status dan QR WA Gateway melalui proxy backend terautentikasi, menggunakan session gateway yang sama dengan mini inbox tanpa menduplikasi tautan atau session.
- Ringkasan WA Gateway dipindahkan ke dalam card Manajemen di bawah Telegram Webhook; detail konfigurasi, status, dan QR kini collapse secara default dan dibuka saat kartu dipilih.
- Kartu WA Gateway di Manajemen kini membuka detail pada tab baru seperti modul lain; detail menyediakan aksi Ganti Nomor untuk reset session dan mendapatkan QR baru.
- Item WA Gateway kini memakai halaman khusus `/management/whatsapp`, mengikuti pola Telegram Webhook; detail pengaturannya tampil di halaman tersebut.
- Halaman WhatsApp mandiri kembali menampilkan pengaturan enable reminder, maksimum penerima, dan minimum umur koneksi gateway.
- Seluruh aksi di halaman WhatsApp memakai toast global untuk notifikasi sukses/gagal dan indikator proses pada tombol.
- Reset PIN kini memakai konfirmasi dua arah WhatsApp: pengguna membalas `YA` (abaikan huruf besar/kecil), lalu PIN di-reset otomatis ke default tanpa approval Telegram.
- Notifikasi reset PIN sukses mencantumkan PIN default dDEFAULT_USER_PIN` dan tautan login KasRT.
- Halaman WhatsApp menambahkan Ganti Nomor dengan reset session serta refresh QR otomatis setiap 5 detik selama belum terhubung.
- Navbar dashboard kini menampilkan ikon KasRT di sebelah kiri judul dan subjudul agar identitas aplikasi lebih mudah dikenali.
- Ikon navbar KasRT didesain ulang dengan komposisi rumah, tabungan, koin, dan cek yang lebih proporsional serta latar biru-aqua terang untuk light dan dark mode.

## 2026-07-31

### Diubah

- Aturan arsitektur modul independen dan hubungan terbatas dengan Bendahara dicatat di `docs/project_rules.md`.
- Alur pencairan Tabungan ditambahkan: pengajuan warga, inbox Admin Pembangunan, approval/reject, pembayaran `PAID`, ledger `WITHDRAW`, dan notifikasi detail saldo.
- Detail Tabungan warga dipindahkan dari modal dashboard ke halaman `/tabungan/detail`; form pengajuan penarikan kini berbentuk modal di halaman detail.
- Docker Compose VPS menambahkan rotasi log JSON untuk backend dan WA Lab: maksimal 10 MB per file dengan 3 file rotasi.
- Masa berlaku session login JWT KasRT diubah dari 1 hari menjadi default 1 minggu (`7d`) dan dapat dikonfigurasi melalui `JWT_EXPIRES_IN`.
- Urutan top navbar desktop diseragamkan menjadi Dashboard, Operasional, Jimpitan, Panduan, Inbox, lalu Manajemen.
- Halaman Tabungan mengganti tombol Panduan menjadi Pencairan, membuat saldo awal migrasi collapse secara default, dan menambahkan histori/input sisa kegiatan pembangunan per tahun beserta nama kegiatan.
- Presensi rapat kini memakai daftar eligible user global sebagai dasar, lalu menyediakan halaman pengaturan pengecualian khusus presensi; warga yang dikecualikan tidak masuk input, jumlah wajib hadir, atau rekap.
- Card Presensi di halaman Operasional Sekretaris kini memiliki tombol Pengaturan Presensi dengan ikon roda gigi.
- WA Lab menyimpan waktu pertama nomor tertaut secara persisten agar restart/redeploy tidak mengulang cooldown umur koneksi 180 menit; pergantian nomor tetap memulai cooldown baru.
- WA Gateway meng-upgrade `baileys` ke versi stabil `6.7.24`; `baileys-antiban` tetap pada `4.10.0`.

## 2026-07-29

### Diperbaiki

- WA Lab direfactor agar seluruh kirim manual, balasan, chat baru, dan reminder hanya melewati socket `baileys-antiban`; jalur raw/bypass dihapus.
- Delay anti-ban diselaraskan dengan timeout backend agar request reminder tidak berhenti lebih dulu sebelum pesan dikirim.
- State warm-up dan daftar chat dikenal dari `baileys-antiban` disimpan di `data/antiban-state.json` agar tidak kembali nol setiap container restart.
- WA Lab meresolve target kirim lewat `onWhatsApp`; pengiriman default memakai JID nomor telepon, sedangkan LID hanya aktif bila dikonfigurasi dan sudah terbukti stabil.
- WA Lab mengirim indikator mengetik ke target final yang sama dengan pesan, melakukan `presenceSubscribe` sebelum typing, dan menampilkan diagnostics typing terakhir.
- Kartu ringkasan Inbox Tindakan dan tombol refresh khusus dihapus agar Inbox langsung fokus pada daftar tindakan.
- Kartu Approval dan Permintaan Reset PIN tetap terlihat meskipun antreannya kosong, sehingga struktur Inbox tidak membingungkan.
- PIN sementara pada reset PIN dan notifikasi Telegram kini mengikuti `DEFAULT_USER_PIN` dari environment.
- Reset PIN kini memastikan kolom `users.must_change_pin` tersedia sebelum memproses permintaan.
- Reset session WA Lab dibuat lebih tahan error dengan mematikan reconnect sementara, menutup socket lama, menunggu file auth lepas, lalu menghapus auth dengan retry.
- Ambil QR WA Lab kini membangunkan socket saat state `closed` dan menunggu QR beberapa kali setelah reset session.

### Diubah

- Simulasi mengetik WA Lab kini memakai `PresenceChoreographer` dari `baileys-antiban`, bukan perhitungan delay buatan gateway.
- Status WA Lab menampilkan anti-ban aktif, statistik pengiriman, statistik presence, detail PN/LID target, serta transport terakhir `baileys-antiban`.
- Endpoint trace raw sementara dan diagnostics request HTTP dihapus agar semua pengiriman melewati satu jalur yang sama dan respons status tetap ringkas.
- Diagnostics inbox WA Lab kini membedakan nomor akun tertaut dan lawan chat untuk pesan keluar, sehingga arah pesan saat trace tidak ambigu.
- Dokumentasi menjelaskan bahwa Jimpitan V1 memakai input per warga dan memengaruhi status/tunggakan warga, sedangkan Jimpitan V2 memakai setoran shift atau histori by name tanpa menghitung tunggakan warga di Dashboard.
- Inbox admin mengelompokkan approval transaksi, memisahkan reset PIN, lalu menampilkan antrean keanggotaan dan riwayat secara berurutan.
- Inbox Persetujuan memisahkan approval utama dari antrean keanggotaan agar reset PIN tidak terlihat dobel dengan request membership.
- Badge Inbox desktop/mobile kini menghitung approval utama saja, sedangkan membership tampil sebagai list berlabel per modul.

### Ditambahkan

- WA Lab menormalkan chat incoming `@lid` ke nomor `@s.whatsapp.net` jika metadata `senderPn` tersedia agar balasan dikirim ke tujuan yang benar.
- Input Global Jimpitan Admin tetap berada di Pengaturan Jimpitan agar halaman utama tetap ringkas; rekap setor ke Bendahara mengikuti tanggal operasional yang dipilih.
- WA Lab menambahkan endpoint dan tombol UI untuk menghapus chat lokal serta pesan lokal tanpa menghapus chat di HP WhatsApp.
- UI hapus pesan WA Lab diubah menjadi mode seleksi ala WhatsApp Web: tahan bubble, checklist muncul, lalu hapus dari tombol di atas textbox.
- WA Lab menambahkan `Full Reset / Mulai Awal` untuk menghapus session, chat lokal, dan usage lokal saat reset biasa tidak menghasilkan QR.
- WA Lab menambahkan simulasi mengetik sebelum kirim pesan, cooldown setelah QR connect untuk reminder otomatis, dan sapaan random ringan pada reminder jimpitan.

## 2026-07-28

### Diubah

- Icon aplikasi KasRT diganti dengan visual rumah warga, tabungan koin, dan tanda cek agar lebih relevan untuk favicon/PWA.
- Area aman icon diperbesar agar tidak terpotong saat launcher HP menampilkan icon berbentuk lingkaran.
- WA Lab kini memperlakukan receipt WhatsApp tanpa status eksplisit sebagai `delivered`, sehingga pesan terkirim tampil centang dua abu-abu sebelum dibaca.
- Jumlah target WA Lab untuk reminder jimpitan kini bisa diatur lewat `WA_JIMPITAN_MAX_RECIPIENTS`, dengan contoh operasional `2`, fallback `1`, dan batas operasional `20` per eksekusi.
- Batas penerima WA Lab tidak lagi dikunci maksimal 3; pengamatan bertahap dapat dilakukan sampai 20 penerima per eksekusi sesuai limit harian gateway.
- Contoh dan dokumentasi `WA_JIMPITAN_REMINDER_ENABLED` serta `WA_JIMPITAN_MAX_RECIPIENTS` kini ditempatkan pada konfigurasi backend KasRT agar tidak disalahartikan sebagai env milik WA Gateway.
- Asset SVG template bawaan Next/Vercel yang tidak dipakai dibersihkan dari `frontend/public`.

## 2026-07-27

### Ditambahkan

- `wa-gateway` sebagai service lab terpisah untuk uji coba WhatsApp manual berbasis Baileys dan `baileys-antiban`.
- Endpoint lab untuk status, QR, kirim tes manual, dan reset session tanpa menghubungkannya ke reminder produksi.
- Mini inbox 1:1 di `wa-gateway` untuk menerima pesan masuk dan membalas manual seperti WA Web sederhana.
- UI WA Lab dirapikan seperti WA Web mini, dengan pengaturan koneksi di tombol gear, chat ke nomor baru, dan indikator centang pesan keluar.
- Balasan WhatsApp yang masuk sebagai `@lid` otomatis digabung ke chat nomor terakhir agar percakapan tidak dobel.
- Pesan incoming duplicate dari `@lid` dan `@s.whatsapp.net` dengan isi sama dan waktu berdekatan kini dideduplikasi.
- Reminder jimpitan dapat mengirim uji terbatas ke nomor valid random dari petugas shift via WA Lab jika diaktifkan lewat env backend.
- WA Lab menambahkan listener receipt untuk memperbarui status pesan keluar hingga delivered/read meski JID receipt berbeda.
- Dokumentasi `docs/WA_GATEWAY_LAB.md` agar eksperimen WA tetap terpisah dari alur Telegram/reminder utama.

## 2026-07-26

### Ditambahkan

- Root `package.json` sebagai pusat script ringan untuk build/check frontend dan backend.
- Modul `/operasional/tagihan-khusus` untuk Bendahara/root membuat tagihan temporer, menunjuk PIC warga, dan memilih target warga.
- Dashboard warga menampilkan Tagihan Khusus aktif lengkap dengan PIC, periode, target, sisa, dan status.
- Notifikasi Telegram dikirim ke warga target yang sudah menghubungkan Telegram saat tagihan khusus dibuat.
- Pengaturan target Tagihan Khusus dengan filter Aktif/Nonaktif dan pagination 10 item.
- Pengaturan Warga Tagihan Khusus global untuk menentukan warga aktif/nonaktif sebelum tagihan dibuat.
- Input pembayaran Tagihan Khusus oleh PIC/Bendahara sebagai dana terkumpul yang belum masuk kas.
- Batch setoran Tagihan Khusus dengan status `PENDING` dan approval Bendahara sebelum masuk Kas Bendahara.
- Riwayat pembayaran Tagihan Khusus per tagihan, termasuk status terkumpul di PIC, menunggu approval, dan masuk kas.
- Panduan Tagihan Khusus di halaman `/panduan` dan tombol cepat dari `/operasional/tagihan-khusus`.
- Notifikasi Telegram saat pembayaran Tagihan Khusus dicatat, dikoreksi, dan saat setoran diterima Bendahara.
- Koreksi pembayaran Tagihan Khusus untuk transaksi yang masih berstatus terkumpul di PIC.

### Diubah

- Navbar desktop menempatkan Operasional tepat sebelum Manajemen.
- Urutan `/operasional` dan Panduan disamakan untuk root, dengan Tagihan Khusus ditempatkan setelah Keamanan.
- Menu `/operasional` menampilkan akses Tagihan Khusus untuk Bendahara/root.
- Bendahara/root dapat menyembunyikan tagihan khusus dari dashboard warga setelah kegiatan selesai.
- Target Tagihan Khusus otomatis mengikuti daftar warga eligible seperti iuran wajib, lalu bisa diaktifkan/nonaktifkan per tagihan.
- Target Tagihan Khusus baru otomatis mengambil warga yang aktif di Pengaturan Warga Tagihan Khusus.
- Approval Bendahara kini menampilkan dan memproses Setoran Tagihan Khusus.
- Setoran Tagihan Khusus hanya mengambil pembayaran yang belum pernah masuk batch, sehingga tidak dobel setor.
- Pembayaran Tagihan Khusus yang sudah masuk batch approval/approved dikunci dari edit langsung agar alur kas tetap aman.

### Diperbaiki

- Tipe `transaction_id` pada batch Tagihan Khusus disesuaikan ke UUID agar cocok dengan tabel `transactions` dan tidak memicu 500 saat inisialisasi tabel.
- Card Catatan Penting di Panduan memakai warna token aplikasi agar tetap terbaca di HP light mode.

## 2026-07-24

### Diubah

- Posisi banner install PWA sekarang menyesuaikan keberadaan bottom navbar mobile.
- Saat bottom navbar tidak tampil, misalnya halaman login/ganti PIN, banner PWA kembali berada di bawah seperti footer.
- Saat bottom navbar tampil, banner PWA dinaikkan agar tidak tertutup navigasi mobile.

## 2026-07-15

### Diubah

- Rekap Share WA Jimpitan V2 menampilkan setoran `PENDING` dengan tanda bintang pada nominal.
- Format daftar Rekap Shift Jimpitan dan Rekap Jimpitan Bulanan dibuat rapi dengan backtick per baris.
- Footer Share Shift WA Jimpitan V2 menampilkan petugas pelapor dalam teks miring.
- Panduan modul dipusatkan di halaman `/panduan` dengan anchor per modul dan pencarian sederhana.

## 2026-07-13

### Ditambahkan

- Command Telegram `/cek_inet` untuk cek kewajiban iuran Internet warga.
- Command Telegram `/cek_lingk` untuk cek kewajiban iuran Lingkungan warga.
- Dokumentasi command Telegram di `README.md`.

### Diubah

- `/help` Telegram sekarang menampilkan command Internet dan Lingkungan sebagai fitur aktif.

### Dihapus

- Alias `/cek_ling` tidak dipakai; command resmi Lingkungan adalah `/cek_lingk`.
- PIN baru saat login pertama kali dan perubahan PIN kini wajib 6 digit angka; informasi batas minimal ditampilkan pada form ganti PIN.
- Tabungan: histori sisa kegiatan tahunan kini default tidak menambah kas; tersedia checklist opsional untuk memasukkannya ke kas total saat ini.
- Tabungan: input histori selalu default tidak masuk kas; admin menentukan per baris melalui checklist histori.
- Tabungan: kolom keterangan di riwayat setoran dihapus; pada saldo awal migrasi dipindahkan ke kolom paling kanan.
- Internet: tombol Panduan dihapus; status iuran warga dibuat ringkas menjadi satu kolom status dan default tertutup.
- Internet: status ringkas membedakan kondisi Menunggak, Surplus, dan Lunas.
- Internet: status iuran ditampilkan dalam tiga kolom; Lunas hijau, Surplus biru/teal, dan Menunggak merah.
- Internet: kolom nominal status iuran diganti menjadi Nominal Setor dan menampilkan total setoran aktual.
- Internet: untuk status Menunggak, Nominal Setor menampilkan total tunggakan sampai bulan berjalan.
- Internet: tombol Panduan dihapus dan kolom Periode pada riwayat Pengeluaran Internet dihapus.
- Lingkungan: tombol Panduan dihapus; Status Iuran Warga default tertutup dan kolom Bayar/Target diganti menjadi Nominal Setor.
- WA Jimpitan: penerima random kini memakai rotasi persisten; nomor yang sudah berhasil dikirimi ditandai dan nomor valid lain diprioritaskan sampai seluruh kandidat mendapat giliran.
- Jimpitan: judul approval setoran dibuat lebih ramah pengguna dengan format hari, tanggal, dan nama petugas; UUID tidak lagi ditampilkan pada judul/deskripsi utama.
- Perbaikan approval: formatter tanggal setoran Jimpitan dibuat aman terhadap format DATE PostgreSQL agar endpoint `/approval/pending` tidak gagal 500.
- Frontend: ditambahkan aturan global `page-container` selebar Navbar (`max-w-6xl`) agar card halaman utama sejajar di desktop, termasuk Jimpitan, Operasional, dan Approval.
- Frontend: `NEXT_PUBLIC_WA_ADMIN` dihapus; fallback berbagi WhatsApp kini membuka pemilihan tujuan pengguna.
- Reset PIN: notifikasi Telegram dinonaktifkan. Alur reset dan notifikasi hasil reset menggunakan WhatsApp Gateway melalui balasan `YA`; reset manual dari Inbox juga tidak lagi mengirim Telegram.
- Jimpitan: setoran yang berhasil diajukan kini dapat mengirim notifikasi otomatis ke grup RT melalui WA Gateway menggunakan `WA_JIMPITAN_GROUP_JID`.
- Management WhatsApp: ditambahkan pilihan penerima reminder Jimpitan antara acak dengan rotasi atau semua nomor WA valid pada shift.
- Management reminder: label statistik WA diperjelas sebagai konfirmasi API gateway, bukan status centang/keterbacaan pesan di perangkat penerima.
# 2026-12-24

- Perbaiki pengiriman ulang reminder Jimpitan manual: hanya penerima yang gagal pasti pada pengiriman terakhir yang dicoba kembali, sedangkan penerima berhasil dan status `uncertain` tidak digandakan.

# 2026-12-28

- Dokumentasi memperjelas bahwa KasRT tidak menggunakan BullMQ; antrean notifikasi Jimpitan memakai outbox PostgreSQL dan worker Node.js, sedangkan Redis hanya digunakan sebagai cache.
- Health check WA Gateway kini mengembalikan status session aktual dan workflow deploy menunggu status `connected`; endpoint `/health` backend juga dipakai untuk validasi deploy.
- Dokumentasi menegaskan WA Gateway menggunakan Baileys tanpa Chromium.
- Dokumentasi menegaskan session Baileys disimpan di bind mount `wa-gateway/auth` sehingga aman saat container di-recreate.
- Reset PIN WhatsApp memakai mode interaktif yang mengurangi overhead simulasi mengetik/link-preview tanpa melewati rate limiter anti-ban.
- Status reset admin diperjelas menjadi `whatsapp_notification_started`; sistem tidak lagi menyebut fire-and-forget sebagai antrean persisten. Timeout pengiriman interaktif dibatasi 30 detik.
- Health check deployment tidak lagi bergantung pada binary Node.js di host runner; status JSON diverifikasi dengan shell.
- Workflow VPS kini menyamakan checkout production ke `origin/main` sebelum menjalankan script deploy, sehingga script perbaikan selalu digunakan meskipun script lama gagal pada tahap awal.
