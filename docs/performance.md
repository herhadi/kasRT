# Optimasi Performa dan Database

## Dashboard Warga

Beranda memuat beberapa panel secara paralel. Ringkasan warga, keuangan, dan Internet menggunakan Redis dengan TTL 300 detik. Jika Redis tidak tersedia, backend tetap berjalan dengan fallback query database.

Cache dapat diinvalidasi setelah perubahan data warga atau transaksi agar data berikutnya tetap segar. Permintaan `refresh=1` pada dashboard melewati cache dan hanya dipakai untuk kebutuhan eksplisit.

Dashboard admin memakai cache Redis TTL 120 detik dengan key per modul. Cache ini dipakai untuk aggregate yang relatif mahal seperti ringkasan Bendahara, tren iuran, dan statistik modul. Data dapat tertinggal maksimal selama TTL tersebut.

Dashboard warga dan admin memakai single-flight per cache key. Jika beberapa request datang bersamaan saat key belum tersedia, hanya request pertama yang menjalankan query PostgreSQL; request lain menunggu hasil yang sama.

Sinkronisasi anggota Internet dan Lingkungan dari eligible users dibatasi sekali per 5 menit per proses. Ini tetap menangkap warga baru tanpa menjalankan `INSERT ... ON CONFLICT` pada setiap request halaman.

## Pemeriksaan Schema

Pemeriksaan tabel/kolom modul utama menggunakan guard in-process. DDL seperti `CREATE TABLE IF NOT EXISTS`, `ALTER TABLE ... IF NOT EXISTS`, dan pembaruan migrasi ringan dijalankan sekali setelah proses backend mulai, bukan pada setiap cache miss atau request dashboard. Guard mencakup Jimpitan, Internet, Lingkungan, Tabungan, Special Bill, Bendahara, Koperasi, Asset, Security, Auth, dan App Settings.

## Redis VPS

Deployment VPS memakai service `kasrt-redis` dedicated di Docker Compose. Redis hanya dapat diakses dari network internal Compose, tidak membuka port ke host, tidak memakai persistence, dan dibatasi memory 128 MB dengan kebijakan `allkeys-lru`. Cache boleh hilang saat container restart karena data sumber tetap berada di PostgreSQL.

Backend VPS dipaksa menggunakan `redis://kasrt-redis:6379/0` melalui konfigurasi Compose. Redis Eduflow dan Redis managed tidak dipakai bersama untuk mencegah benturan key serta ketergantungan jaringan eksternal.

## Model antrean pekerjaan

KasRT saat ini tidak menggunakan BullMQ. Dependensi `redis` pada backend adalah client Redis untuk cache, bukan broker job. Pengiriman notifikasi WA grup Jimpitan menggunakan outbox persisten PostgreSQL (`jimpitan_group_notification_outbox`) dan worker Node.js internal. Worker memakai transaksi PostgreSQL untuk claim pekerjaan, status `PENDING/PROCESSING/SENT/FAILED/UNCERTAIN/SKIPPED`, serta timer event-driven untuk retry. Redis down tidak menghapus atau menghentikan data antrean; cache saja yang dilewati.

Script deployment menyalakan `kasrt-redis` dan menunggu status `healthy` sebelum membuat ulang backend. Flag `--no-deps` tetap dipakai untuk backend agar service WA Gateway tidak ikut direstart.

## Pool PostgreSQL

Pool backend dibatasi maksimal 3 koneksi idle selama 10 detik, dengan timeout koneksi 10 detik. Redis tetap menjadi cache opsional; kegagalan Redis tidak boleh membuat request menggantung.

## Monitoring Neon

Root dapat membuka `/management/neon` untuk melihat status pool, menjalankan pemeriksaan koneksi, atau memutus/menyambungkan kembali pool aplikasi. Disconnect hanya menutup koneksi pool backend; tidak mematikan project atau database Neon. Log kritis dicatat saat startup, koneksi berhasil/gagal, pool error, aksi connect/disconnect dari Management, serta query yang gagal atau berlangsung minimal satu detik. Nilai parameter query tidak dicatat.

Reminder Jimpitan juga mencatat tahap `recipients_loaded`, `telegram_finished`, `wa_finished`, dan `completed`. Ini membantu membedakan query Neon yang lambat dari proses pengiriman WA yang memang dapat menunggu lebih lama. Timeout cron saja tidak cukup untuk menyimpulkan bahwa Neon sedang terbebani.

Backend juga mencatat ringkasan request HTTP setiap lima menit, termasuk jumlah request, error, rata-rata, dan durasi maksimum per route. Cache dashboard mencatat hit/miss, sedangkan worker outbox mencatat setiap tick dan jumlah pekerjaan yang diproses. Ringkasan `no requests in the last 5 minutes` membantu memastikan apakah compute naik ketika aplikasi tidak menerima trafik warga.

UI status antrean Jimpitan tidak boleh melakukan polling berkala ke backend/Neon. Status dimuat saat halaman atau periode dibuka dan diperbarui atas tindakan operator; proses pengiriman tetap dibangunkan oleh event outbox.

Worker outbox tidak boleh melakukan polling ketika tidak ada pekerjaan. Jika database mengembalikan delay nol tetapi tidak ada job yang dapat diklaim, worker berhenti menjadwalkan timer; transaksi baru tetap dapat membangunkan worker secara event-driven.

Perubahan ini menurunkan query berulang saat banyak warga membuka beranda bersamaan, tanpa mengubah kontrak endpoint dashboard.
