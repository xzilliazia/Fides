<p align="center">
  <img src="docs/assets/fides-banner.svg" alt="Fides - Laboratory Equipment & Room Management" width="100%" />
</p>

<p align="center">
  <img src="assets/images/logo-fides.png" alt="Logo Fides" width="68" />
</p>

<p align="center">
  <strong>Aplikasi mobile manajemen peminjaman alat dan ruang laboratorium berbasis QR, biometrik, dan Supabase RLS.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Expo-~58.1.4-000020?style=flat-square&logo=expo&logoColor=white" alt="Expo ~58.1.4" />
  <img src="https://img.shields.io/badge/React%20Native-0.88.2-61DAFB?style=flat-square&logo=react&logoColor=0F172A" alt="React Native 0.88.2" />
  <img src="https://img.shields.io/badge/TypeScript-~6.0.3-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Supabase-Auth%20%7C%20RLS%20%7C%20Storage-3ECF8E?style=flat-square&logo=supabase&logoColor=0F172A" alt="Supabase" />
  <img src="https://img.shields.io/badge/Jest-9%2F9%20Suites%20Passed-16A34A?style=flat-square&logo=jest&logoColor=white" alt="Jest Tests" />
</p>

---

## Tentang Fides

**Fides** adalah aplikasi mobile lintas platform (Android, iOS, Web) yang dibangun dengan **Expo Router** dan **Supabase** untuk mengelola operasional peminjaman inventaris dan ruang laboratorium secara nyata:

- Pemisahan penuh antara tampilan **Peminjam (User)** dan **Dashboard Admin**.
- Validasi transaksi melalui **Row-Level Security (RLS)** dan fungsi **PostgreSQL RPC (`security definer`)**.
- Autentikasi aman dengan penyimpanan sesi di **SecureStore** serta konfirmasi **Biometrik** (Sidik Jari / Face ID).
- Generator **Label QR** siap cetak ukuran A4 langsung dari perangkat Admin.

---

## Fitur Berdasarkan Role

### Peminjam (User Default)

| Fitur                        | Deskripsi                                                                                                                                                                                       |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Pindai Alat (QR/Barcode)** | Scan label alat dengan kamera, lihat status ketersediaan, lalu lanjut ke form detail peminjaman. Tautan dari QR tidak pernah dibuka otomatis.                                                   |
| **Form Peminjaman Alat**     | Wajib memilih keperluan dari **28 opsi standar** (dengan pencarian), tanggal rencana kembali (**maks. 2 hari**), catatan opsional, dan konfirmasi biometrik.                                    |
| **Pinjam Lab (Tanpa QR)**    | Pilih hari (**Senin–Minggu**), lihat 3 ruang (**LAB A/B**, **LAB C/D**, **LAB E/F**) dengan **14 slot jam**, slot `approved` otomatis terkunci (`Terpinjam`), dan form perpanjangan multi-slot. |
| **Daftar Alat (Katalog)**    | Daftar seluruh alat (`Semua` / `Tersedia` / `Dipinjam`) lengkap dengan foto, deskripsi, dan pencarian.                                                                                          |
| **Peminjaman Saya**          | Tab terpisah **Alat** dan **Ruang Lab**, status persetujuan, pengajuan pengembalian, serta pengingat jatuh tempo lokal.                                                                         |
| **Dokumen Lab**              | Akses dan unduh SOP, panduan, dan dokumen praktikum resmi dari Supabase Storage.                                                                                                                |
| **Notifikasi & Profil**      | Riwayat notifikasi 24 jam, upload foto profil, nama identitas, dan pengaturan login biometrik.                                                                                                  |

### Admin (`app_metadata.role = "admin"`)

| Fitur                         | Deskripsi                                                                                                                                                                                                                                |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Dashboard Admin Khusus**    | Header gelap (`#101827`) dengan badge `ADMIN` dan **4 kartu KPI live**: Menunggu, Dipinjam, Total Alat, dan Dokumen Lab.                                                                                                                 |
| **Persetujuan & Riwayat**     | Tab **Alat** & **Ruang Lab** dengan filter (`Perlu Tindakan`, `Aktif`, `Selesai`, `Semua`), pencarian, serta aksi Setujui/Tolak/Konfirmasi Kembali berbiometrik.                                                                         |
| **Kelola Alat (CRUD + QR)**   | Tambah/edit alat, **upload foto langsung** ke Storage (`equipment-images`), filter & cari, hapus permanen (atau **otomatis arsip `retired`** jika punya riwayat pinjaman), preview QR per alat, salin kode, dan **Cetak Semua QR** (A4). |
| **Kelola Dokumen Lab (CRUD)** | Upload file **PDF, DOCX, JPG, atau PNG** ke bucket `lab-documents`, edit metadata, filter kategori, buka, dan hapus dokumen.                                                                                                             |

---

## Alur Kerja & Arsitektur

<p align="center">
  <img src="docs/assets/fides-workflow.svg" alt="Alur Kerja Peminjaman Fides" width="100%" />
</p>

```mermaid
flowchart LR
  App["Fides Mobile App (Expo Router)"]
  Auth["Supabase Auth + JWT (app_metadata.role)"]
  DB["PostgreSQL (RLS + RPC Transaksi)"]
  Storage["Supabase Storage (avatars, equipment-images, lab-documents)"]
  Fn["Edge Function (send-loan-push)"]
  ExpoPush["Expo Push Service"]

  App --> Auth
  App --> DB
  App --> Storage
  DB --> Fn
  Fn --> ExpoPush
  ExpoPush --> App
```

---

## Struktur Proyek

```text
Fides/
├── assets/                          # Logo, ikon, dan aset statis aplikasi
├── docs/assets/                     # Banner & diagram SVG animasi untuk README
├── e2e/                             # Harness pengujian End-to-End (fakeBackend + fakeDevice)
├── src/
│   ├── app/                         # Rute Expo Router
│   │   ├── _layout.tsx              # Stack.Protected berdasarkan sesi & lock biometrik
│   │   ├── home.tsx                 # Routing otomatis AdminDashboard vs Beranda Peminjam
│   │   ├── camera.tsx               # Pemindai QR/barcode
│   │   ├── equipment-catalog.tsx    # Katalog alat + pencarian & filter
│   │   ├── equipment-loan-form.tsx  # Form detail pinjam alat (maks. 2 hari)
│   │   ├── lab-days.tsx             # Pilih hari jadwal lab (Senin–Minggu)
│   │   ├── lab-booking.tsx          # Akordeon LAB A/B, C/D, E/F (14 slot jam)
│   │   ├── lab-booking-form.tsx     # Form detail pinjam lab (multi-slot + 28 alasan)
│   │   ├── loans.tsx                # Peminjaman saya (tab Alat & Ruang Lab)
│   │   ├── staff-requests.tsx       # Persetujuan & riwayat Admin (tab Alat & Ruang Lab)
│   │   ├── admin-equipment.tsx      # CRUD alat, upload foto, & modal/cetak label QR
│   │   ├── admin-documents.tsx      # CRUD dokumen lab & upload file
│   │   ├── documents.tsx            # Daftar & unduh dokumen lab
│   │   ├── notifications.tsx        # Riwayat notifikasi 24 jam
│   │   └── profile.tsx              # Foto profil & pengaturan biometrik
│   ├── components/                  # Komponen UI (AdminDashboard, LoanPurposeSelect, QrCodeMatrix, SearchBar)
│   ├── constants/                   # Tema warna, 28 opsi keperluan, jadwal & ruang lab
│   ├── context/                     # AuthContext (session persistent + lock biometrik)
│   ├── services/                    # Client Supabase, admin, loans, labBookings, qrLabels, notifications
│   └── __tests__/                   # Unit test Jest
└── supabase/
    ├── functions/send-loan-push/    # Edge Function pengirim Expo push notification
    ├── migrations/
    │   ├── 20261226000100_equipment_and_loans.sql
    │   ├── 20261226000200_lab_bookings.sql
    │   ├── 20261226000300_notifications.sql
    │   └── 20261226000400_storage_and_documents.sql
    └── seed.sql                     # 8 data awal inventaris alat FIDES-*
```

---

## Memulai (Quick Start)

### 1. Instalasi & Environment

```bash
npm install
```

Buat file `.env` di root proyek:

```env
EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<supabase-anon-or-publishable-key>
```

### 2. Setup Database Supabase

Jalankan 4 file migrasi secara berurutan di **Supabase Dashboard → SQL Editor** (atau melalui `npx supabase db push --linked`):

1. `supabase/migrations/20261226000100_equipment_and_loans.sql`
2. `supabase/migrations/20261226000200_lab_bookings.sql`
3. `supabase/migrations/20261226000300_notifications.sql`
4. `supabase/migrations/20261226000400_storage_and_documents.sql`

_(Opsional)_ Isi data awal 8 item alat laboratorium dengan menjalankan `supabase/seed.sql`.

### 3. Menetapkan Akun Admin

Ubah role akun melalui **SQL Editor** (jangan pernah dari metadata yang dapat diedit klien):

```sql
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb
where email = 'admin@contoh.com';
```

> Setelah role diubah, **logout lalu login ulang** di aplikasi agar token JWT memuat `role: "admin"`.

### 4. Menjalankan Aplikasi

```bash
npx expo start
```

| Platform | Perintah          |
| -------- | ----------------- |
| Android  | `npm run android` |
| iOS      | `npm run ios`     |
| Web      | `npm run web`     |

> **Catatan Push Notification & Biometrik:** Remote push notification dan Face ID memerlukan _development build_ (bukan Expo Go Android). Konfigurasi `extra.eas.projectId` sudah disiapkan di `app.json`.

---

## Pengujian & Verifikasi

```bash
# Cek tipe TypeScript
npx tsc --noEmit

# Cek aturan ESLint
npm run lint

# Jalankan seluruh unit test (9 suites / 44 tests)
npx jest --no-cache

# Jalankan harness pengujian End-to-End (tanpa backend cloud)
npx jest -c e2e/jest.e2e.config.js
```

---

## Ringkasan Keamanan

- **Sesi & Kredensial:** Token sesi dan status biometrik disimpan terenkripsi menggunakan `expo-secure-store` (chunked storage pada Android/iOS).
- **Akses Berbasis Role:** Seluruh operasi penulisan inventaris, dokumen, dan persetujuan diverifikasi di server oleh PostgreSQL RLS + `security definer` RPC (`auth.jwt() -> 'app_metadata' ->> 'role' = 'admin'`).
- **Anti Self-Approval:** Admin tidak dapat menyetujui atau menolak pengajuan miliknya sendiri.
- **QR Aman:** Tautan yang terbaca oleh pemindai QR/barcode tidak pernah dibuka secara otomatis.

---

## Tim Pengembang

Terima kasih kepada seluruh kontributor yang telah membangun dan mengembangkan **Fides**.

<table align="center">
  <tr>
    <td align="center" width="210">
      <a href="https://github.com/xzilliazia">
        <img src="https://github.com/xzilliazia.png?size=120" width="88" alt="xzilliazia" />
        <br />
        <sub><strong>xzilliazia</strong></sub>
      </a>
      <br />
      <sub>Lead Developer &amp; Architecture</sub>
      <br /><br />
      <a href="https://github.com/xzilliazia">
        <img src="https://img.shields.io/badge/GitHub-xzilliazia-0F172A?style=flat-square&logo=github&logoColor=white" alt="GitHub xzilliazia" />
      </a>
    </td>
    <td align="center" width="210">
      <a href="https://github.com/Princeme04">
        <img src="https://github.com/Princeme04.png?size=120" width="88" alt="Princeme04" />
        <br />
        <sub><strong>Princeme04</strong></sub>
      </a>
      <br />
      <sub>Backend Developer</sub>
      <br /><br />
      <a href="https://github.com/Princeme04">
        <img src="https://img.shields.io/badge/GitHub-Princeme04-0D47A1?style=flat-square&logo=github&logoColor=white" alt="GitHub Princeme04" />
      </a>
    </td>
    <td align="center" width="210">
      <a href="https://github.com/AkmalJecky">
        <img src="https://github.com/AkmalJecky.png?size=120" width="88" alt="AkmalJecky" />
        <br />
        <sub><strong>AkmalJecky</strong></sub>
      </a>
      <br />
      <sub>Frontend Developer</sub>
      <br /><br />
      <a href="https://github.com/AkmalJecky">
        <img src="https://img.shields.io/badge/GitHub-AkmalJecky-0D47A1?style=flat-square&logo=github&logoColor=white" alt="GitHub AkmalJecky" />
      </a>
    </td>
  </tr>
</table>
