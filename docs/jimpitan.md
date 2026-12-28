# Dokumentasi Operasional Jimpitan

Dokumen ini menjelaskan perilaku modul Jimpitan berdasarkan implementasi pada branch `main`. Panduan langkah pengguna tersedia di `docs/manual_guide.md`; catatan perubahan kronologis berada di `docs/changelog.md`.

## Mode Operasional

Jimpitan mendukung dua mode yang dipilih berdasarkan konfigurasi mode efektif pada tanggal operasional.

### V1 — Per Warga

- Petugas mencatat nominal untuk warga/donatur satu per satu.
- Catatan V1 menjadi dasar status setoran warga dan ringkasan kewajiban sesuai periode.
- Petugas mengajukan batch setoran; batch berstatus `PENDING` sampai disetujui Admin Jimpitan/root.
- Setoran yang disetujui menjadi mutasi kas final.

### V2 — Setor Shift

V2 menyediakan dua cara pencatatan untuk satu tanggal operasional:

- **Global**: mencatat total pemasukan shift.
- **By Name**: menyimpan histori nominal berdasarkan warga/donatur.

Satu tanggal operasional hanya boleh menggunakan salah satu cara tersebut. Data V2 tidak dihitung sebagai tunggakan per warga pada Dashboard. Admin dapat mencatat pemasukan susulan/harian, pemasukan bulanan, dan serah-terima kas lama sesuai menu yang tersedia.

## Buku Kas Jimpitan

Endpoint buku kas tersedia pada `GET /jimpitan/cash-ledger` dan dapat diakses oleh Admin Jimpitan, Bendahara, Ketua, Sekretaris, serta root.

Buku kas tahunan menampilkan:
- saldo awal tahun;
- total pemasukan;
- total pengeluaran;
- saldo akhir;
- daftar mutasi untuk tahun yang dipilih.

Mutasi yang belum final/approved tidak boleh diperlakukan sebagai saldo kas final. Saldo Jimpitan yang masih dititipkan pada Admin Jimpitan juga tidak otomatis menjadi Kas Umum Bendahara. Serah-terima ke Bendahara memiliki proses pengajuan dan persetujuan tersendiri.

### Pencatatan Pengeluaran

Admin Jimpitan/root dapat mencatat pengeluaran melalui `POST /jimpitan/cash-expense` dengan tanggal pengeluaran, nominal, dan keterangan. Pengeluaran menjadi bagian dari buku kas sesuai status mutasi yang dihasilkan backend. Keterangan perlu ditulis jelas agar dapat dipahami pada laporan.

### Preview dan Ekspor

Standar ekspor buku kas adalah **Preview sebelum Unduh**.

1. Pilih tahun buku kas.
2. Tekan **Preview Excel**.
3. Periksa tampilan laporan pada lembar kertas A4 landscape.
4. Ringkasan menampilkan saldo awal, pemasukan, pengeluaran, dan saldo akhir.
5. Tabel menampilkan ringkasan bulanan dan rincian pengeluaran.
6. **Cetak** membuka dialog cetak browser. **Unduh Excel (.xlsx)** membuat file spreadsheet.
7. Tutup preview jika belum ingin mencetak atau mengunduh.

Pratinjau bukan file Excel; file hanya dibuat saat pengguna memilih tombol unduh. Perubahan format/kolom pada preview harus diselaraskan dengan file ekspor.

## Setor ke Bendahara

Admin Jimpitan/root dapat mengajukan serah-terima kas ke Bendahara. Pengajuan tidak langsung menambah Kas Umum. Bendahara/root melakukan persetujuan setelah uang fisik diterima. Status dan riwayat pengajuan dapat diperiksa dari halaman operasional.

## Notifikasi WhatsApp Grup

Notifikasi grup setelah transaksi Jimpitan disimpan melalui antrean outbox persisten agar proses kirim gateway tidak menahan respons penyimpanan transaksi. Setelah transaksi yang sudah memasukkan row outbox berhasil commit, endpoint setoran langsung membangunkan worker. Worker bersifat event-driven dan tidak melakukan polling database berkala saat antrean kosong. Saat backend mulai, worker melakukan satu kali recovery untuk antrean yang masih `PENDING`, termasuk menjadwalkan kembali retry yang masih berada pada `next_attempt_at`.

Tabel antrean: `jimpitan_group_notification_outbox`.

Implementasi antrean ini bukan BullMQ. KasRT memakai outbox persisten di PostgreSQL/Neon dan worker Node.js internal (`jimpitanGroupOutboxWorker.js`). Redis tidak menjadi broker antrean; Redis hanya dipakai sebagai cache opsional. Worker mengklaim pekerjaan dengan transaksi PostgreSQL dan `FOR UPDATE SKIP LOCKED`, lalu dibangunkan oleh transaksi baru atau timer retry. Karena itu tidak ada BullMQ queue, BullMQ worker, maupun dependensi `bullmq` di backend.

Status penting:
- `PENDING`: menunggu worker.
- `PROCESSING`: sedang diproses.
- `SENT`: pengiriman terkonfirmasi.
- `FAILED`: gagal dengan hasil jelas.
- `UNCERTAIN`: hasil tidak diketahui; tidak boleh otomatis dikirim ulang karena dapat menyebabkan pesan ganda.
- `SKIPPED`: dilewati sesuai kondisi worker/konfigurasi.

Root/Admin Jimpitan dapat memakai `POST /jimpitan/group-notification/send-pending` dari Management untuk membangunkan antrean `PENDING` yang sudah ada. Setelah Admin Jimpitan menyimpan pemasukan harian V2 secara manual, tombol **Kirim Notifikasi WA Grup** tersedia untuk mengantrekan rekap tanggal tersebut saat itu juga, tanpa menunggu input petugas shift berikutnya. Endpoint `POST /jimpitan/group-notification/send-manual` memakai tanggal operasional yang dipilih; jika tanggal tersebut masih memiliki antrean aktif, worker hanya dibangunkan tanpa membuat antrean paralel. Jika pengiriman terakhir berstatus `UNCERTAIN`, permintaan ditolak agar operator memeriksa grup terlebih dahulu. Jika pesan tanggal itu sebelumnya sudah terkirim dengan ID pesan tersimpan, worker memperbarui pesan yang sama. Jika sebelumnya ada setoran berstatus `SKIPPED` hanya karena JID grup belum dikonfigurasi, endpoint ini dapat memasukkannya kembali setelah konfigurasi tersedia. Endpoint ini tidak membuat row baru dan tidak memproses ulang `SENT` atau `UNCERTAIN`. Endpoint direct-send lama dihapus agar pengiriman grup selalu mengikuti outbox dan tidak berisiko membuat pesan duplikat.

Pengiriman manual dari Management menunggu satu proses worker selesai sebelum menampilkan toast hasil, sehingga operator dapat melihat status prosesnya. Pengiriman otomatis tetap event-driven.

Pengiriman manual berdasarkan tanggal tidak membuat antrean baru jika tanggal tersebut sudah `SENT`; status `FAILED` atau `SKIPPED` memakai row lama untuk retry agar tidak menumpuk job dan tidak berisiko duplikat.

State pesan grup per tanggal operasional disimpan di `jimpitan_group_message_state` untuk membantu pembaruan pesan grup.

Rekap grup untuk bulan berjalan hanya menampilkan tanggal sampai shift operasional yang sedang berjalan; hari tanpa setoran tetap ditampilkan dengan nominal `-`. Rekap bulan yang sudah lewat menampilkan seluruh hari dalam bulan tersebut.

Label hari pada template reminder Telegram/WhatsApp dan rekap grup menggunakan `Ahad`, bukan `Minggu`.

## Rekap Bulanan Grup

Rekap bulanan menggunakan context `monthly-close` pada outbox dan memiliki batas unik per periode bulan. Pengaturan aktif/nonaktif dan jam kirim disimpan pada app setting `jimpitan_monthly_close` dengan default aktif pada pukul `08:00` WIB. Pengiriman otomatis hanya dibuat jika tanggal terakhir bulan tidak memiliki input petugas; jika ada input pada tanggal terakhir, monthly-close dilewati. Scheduler memakai satu timer menuju waktu kirim berikutnya dan hanya menjadwalkan periode tanggal 1–3; tidak melakukan query per menit sepanjang bulan. Penantian menuju tanggal berikutnya dipecah ke batas aman timer Node.js agar target lebih dari 24,8 hari tidak mengalami overflow menjadi timer milidetik. Jika backend mulai setelah jam kirim pada tanggal 1–3, startup recovery melakukan pemeriksaan sekali lalu langsung menjadwalkan bulan berikutnya. Jika worker mengalami gangguan koneksi database sementara, antrean dicoba kembali setelah 60 detik agar worker tidak berhenti permanen dan tidak membuat loop cepat. Scheduler hanya membaca pengaturan saat backend mulai dan setelah timer selesai, sehingga penyimpanan pengaturan tidak memicu loop reschedule. Perubahan jam atau status akan efektif setelah backend restart/redeploy berikutnya.

Status pengiriman manual pada halaman pengaturan dibaca saat halaman/periode dibuka. Setelah permintaan kirim, UI memakai status dari respons endpoint; pemeriksaan berikutnya hanya dilakukan saat operator menekan **Perbarui Status**. Tidak ada polling berkala dari browser, sehingga tampilan status tidak menambah query berulang ke Neon.

Root dapat mengirim rekap untuk bulan yang sudah berlalu melalui endpoint `POST /jimpitan/monthly-close/send-manual` dengan `month_key` format `YYYY-MM`. Endpoint menolak periode bulan berjalan atau masa depan. Jika periode sudah `SENT`, sistem tidak mengirim ulang. Status `PROCESSING` atau `UNCERTAIN` menghasilkan konflik agar operator memeriksa grup terlebih dahulu. Job `FAILED` dapat dimasukkan kembali ke antrean.

Pengaturan:
- `GET /jimpitan/monthly-close-settings`
- `PUT /jimpitan/monthly-close-settings`

## Reminder Petugas

Endpoint reminder:
- `POST /jimpitan/send-shift-reminder` untuk pemanggilan scheduler.
- `POST /jimpitan/send-shift-reminder/manual` untuk pemicu manual root.

Reminder menggunakan zona waktu operasional Asia/Jakarta. Tanggal operasional memiliki aturan tersendiri: sebelum pukul 12.00 WIB, sistem masih menganggap periode operasional hari sebelumnya. Pesan mengingatkan jadwal ronda/jimpitan dan rentang input 21.00–08.00 WIB.

Telegram dan WhatsApp adalah kanal terpisah. Pengaturan WA reminder/grup dikelola dari Management, sedangkan gateway WA berjalan sebagai service terpisah. Status timeout yang belum terkonfirmasi tidak sama dengan gagal pasti dan tidak boleh otomatis di-retry jika ada risiko pesan ganda.

Tombol **Kirim Reminder Hari Ini** adalah retry operator. Jika reminder hari ini sudah tercatat tetapi sebagian pengiriman gagal, sistem hanya mengirim ulang penerima yang berstatus `failed` pada hasil pengiriman terakhir; penerima yang sudah berhasil tidak dikirimi ulang. Pesan berstatus `uncertain` tidak diulang karena bisa saja sebenarnya sudah diterima. Jika tidak ada kegagalan pasti, tombol menampilkan status bahwa tidak ada target aman untuk diulang.

Jangan menuliskan jadwal cron yang dianggap permanen di dokumentasi tanpa memeriksa scheduler yang benar-benar aktif di deployment. File `frontend/vercel.json` saat ini hanya berisi pengaturan region, bukan jadwal cron.

## Endpoint Operasional Lain

Route Jimpitan yang tersedia antara lain:
- `GET /jimpitan/mode` dan `POST /jimpitan/mode` (perubahan mode khusus root);
- `GET /jimpitan/list`, `GET /jimpitan/schedule`, dan `GET /jimpitan/daily-recap`;
- `POST /jimpitan/input`, `POST /jimpitan/input-v2-detail`, `POST /jimpitan/setor`, `POST /jimpitan/setor-shift-total`;
- `POST /jimpitan/approve`;
- `GET /jimpitan/v2-entries`;
- `POST /jimpitan/v2-income`, `POST /jimpitan/v2-monthly-income`, `POST /jimpitan/old-cash-handover`;
- `GET /jimpitan/topups`, `POST /jimpitan/topup`;
- `GET /jimpitan/external-participants`, `POST /jimpitan/external-participants`, dan endpoint status peserta;
- `POST /jimpitan/ajukan-setor-bendahara` dan `POST /jimpitan/approve-setor-bendahara`.

Role dan validasi setiap route tetap mengikuti middleware pada `backend/routes/jimpitan.js`. Daftar di atas merupakan ringkasan route, bukan pengganti pemeriksaan kode saat mengubah API.

## Checklist Perubahan Modul

Setiap perubahan Jimpitan perlu diperiksa terhadap dokumen berikut:
- `docs/jimpitan.md`: aturan dan alur modul;
- `docs/manual_guide.md`: langkah penggunaan oleh pengurus/warga;
- `docs/changelog.md`: catatan perubahan;
- `docs/project_rules.md`: bila perubahan menyentuh arsitektur lintas modul atau standar global.
