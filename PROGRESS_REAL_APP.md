# Progress Konversi Fides ke Real App

> Snapshot: 2026-12-25 (eksekusi `teamwork` dihentikan atas permintaan pengguna).

## 1. Status Saat Ini

- **Branch:** `main` (perubahan Milestone 1 + E2E harness masih di working tree / belum di-commit).
- **Verifikasi terakhir saat dihentikan:**
  - `npx tsc --noEmit`: **PASS** (exit 0)
  - `npm run lint`: **PASS** (exit 0)
  - `npx jest`: **PASS** (`5` suites, `25/25` tests lulus)

## 2. Yang Sudah Selesai (Milestone 1 + Harness E2E)

### R1 — Pembersihan Fitur Demo & Lokasi Kampus
- Dihapus:
  - `src/app/local.tsx` (notifikasi demo)
  - `src/app/push.tsx` (uji push notification demo)
  - `src/app/location.tsx` (lokasi kampus)
  - `src/app/haptics.tsx` (umpan balik check-in demo)
  - `docs/device-access-update-draft.md`
  - Paket `expo-location` dari `package.json` / `package-lock.json`
- Dibersihkan: rute demo dan kelompok menu **"Fitur lainnya"** di `src/app/_layout.tsx` dan `src/app/home.tsx`.

### R3 — Token Aman & Keamanan Sesi Nyata
- Form input manual access/refresh token dihapus dari `src/app/token-storage.tsx`.
- Layar `/token-storage` diganti tampilan status keamanan sesi dan kontrol sesi nyata (kunci sesi, biometrik, keluar aman).
- Pembaruan logika keamanan sesi di `src/context/AuthContext.tsx`, `src/services/tokenStorage.ts`, dan `src/services/supabase.ts`.

### R5 — Umpan Balik Haptik
- Ditambahkan helper `src/services/haptics.ts`.
- Integrasi haptik pada:
  - Gagal login (`src/app/login.tsx`)
  - Hasil pindai QR/barcode (`src/app/camera.tsx`)
  - Pengajuan/pengembalian pinjaman (`src/app/loans.tsx`)
  - Keputusan Front Office (`src/app/staff-requests.tsx`)

### Unit Test & E2E Harness
- Konfigurasi: `jest.config.js` (serta update `eslint.config.js` dan `tsconfig.json`).
- Unit test lulus (`src/__tests__/`):
  - `authSession.test.ts`
  - `haptics.test.ts`
  - `notifications.test.ts`
  - `tokenStorage.test.ts`
  - `tokenStorageScreen.test.tsx`
- Harness E2E (`e2e/`, 7 file):
  - `jest.e2e.config.js`
  - `helpers/fakeBackend.ts`
  - `helpers/fakeDevice.ts`
  - `helpers/renderApp.tsx`
  - `helpers/harness.e2e.test.tsx`
  - `setup/env.ts`
  - `setup/mocks.ts`

## 3. Yang Tersisa untuk Dilanjutkan

### Milestone 2 (R2) — Notifikasi Nyata, Remote Push & Riwayat 24 Jam
- [ ] Migration Supabase untuk tabel penyimpanan Expo push token per pengguna (`user_push_tokens`) dan riwayat notifikasi (`notifications`) beserta RLS policy.
- [ ] Registrasi push token otomatis untuk pengguna terautentikasi saat login/sesi aktif (tetap aman dengan guard di Expo Go Android dan web).
- [ ] Pengiriman push notifikasi jarak jauh antar-pengguna (Edge Function / RPC + trigger) saat status berubah:
  - Pengajuan pinjam / ajuan pengembalian baru -> ke **Front Office**.
  - Persetujuan / penolakan pinjaman & keputusan pengembalian -> ke **peminjam**.
- [ ] Pertahankan sinkronisasi pengingat tenggat pengembalian lokal otomatis (`syncLoanDueReminders`).
- [ ] Tambahkan ikon/logo Notifikasi di samping tombol `Profile` pada bilah atas `src/app/home.tsx`.
- [ ] Buat halaman baru (mis. `src/app/notifications.tsx` + daftarkan di `src/app/_layout.tsx`) berisi daftar riwayat notifikasi **24 jam terakhir** yang *scrollable* (state loading, empty, error).
- [ ] Tambah unit test filter riwayat 24 jam + registrasi token dan E2E test alur notifikasi.

### Milestone 3 (R4) — Dokumen Lab Nyata (`/documents`)
- [ ] Migration Supabase untuk tabel dokumen resmi lab (SOP alat & panduan praktikum) + Storage bucket/RLS jika file disimpan di Supabase Storage.
- [ ] Buat service `src/services/labDocuments.ts` untuk mengambil daftar dokumen dan membuka/mengunduh berkas.
- [ ] Ubah `src/app/documents.tsx` dari pemilih berkas lokal demo menjadi daftar dokumen resmi lab dengan state loading, empty, error, serta aksi buka/unduh.
- [ ] Pastikan tautan **Dokumen lab** yang nyata tersedia dari `src/app/home.tsx`.
- [ ] Tambah unit test pemuatan & penanganan galat dokumen lab + E2E test.

### Milestone 4 — Finalisasi & Verifikasi Menyeluruh
- [ ] Pastikan tidak ada sisa teks/paket/izin demo (`expo-document-picker` jika tidak lagi terpakai, teks `"demo Module 6"`, `"Expo Push Tool"`).
- [ ] Jalankan seluruh verifikasi:
  - `npx tsc --noEmit`
  - `npm run lint`
  - `npx jest`
  - `npx jest --config e2e/jest.e2e.config.js`
- [ ] Uji langsung di perangkat fisik Android (dan build preview APK jika menguji remote push).
- [ ] Commit & push perubahan bersih (abaikan folder `supabase/.temp/`).

## 4. Cara Melanjutkan di Sesi Berikutnya

Cukup kirim pesan:

> Lanjutkan pekerjaan dari `PROGRESS_REAL_APP.md` mulai Milestone 2 (Notifikasi & Riwayat 24 jam) lalu Milestone 3 (Dokumen Lab).
