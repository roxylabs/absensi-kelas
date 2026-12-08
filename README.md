# Absensi Kelas — SMKN 11 GARUT

Starter project Next.js + Supabase untuk tahap awal aplikasi absensi XI TKJ 1.

## Isi saat ini
- Login Google melalui Supabase OAuth.
- Supabase SSR dengan cookie session dan token refresh melalui `proxy.ts` (Next.js 16).
- Verifikasi JWT di server menggunakan `auth.getClaims()`.
- Dashboard awal dengan tema dark premium liquid glass.
- Fondasi database PostgreSQL dan RLS.
- Pendaftaran kelas siswa berstatus `pending`.
- Role global `super_admin` dan role kelas `class_admin` / `student`.

## 1. Persiapan
Gunakan Node.js versi LTS yang kompatibel dengan Next.js 16.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Isi `.env.local`:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `NEXT_PUBLIC_APP_URL=http://localhost:3000`

Publishable key aman untuk frontend jika RLS benar. Jangan pernah memasukkan `service_role` / Secret key ke browser atau repository.

## 2. Supabase
1. Buat project Supabase.
2. Buka SQL Editor.
3. Jalankan `supabase/migrations/001_initial_schema.sql`.
4. Authentication → Providers → Google: aktifkan dan masukkan Google Client ID + Client Secret.
5. Google OAuth Authorized redirect URI harus memakai callback Supabase:
   `https://PROJECT_REF.supabase.co/auth/v1/callback`
6. Supabase Authentication → URL Configuration:
   - Site URL: `http://localhost:3000`
   - Redirect URL: `http://localhost:3000/auth/callback`
   - Tambahkan domain produksi saat deploy.

## 3. Menetapkan Super Admin pertama
Setelah akun Google milik pengembang berhasil login sekali, buka Supabase → Authentication → Users dan salin UUID akun tersebut.

Jalankan SQL berikut dengan UUID milik akun pengembang:
```sql
insert into public.app_roles(user_id, role)
values ('PASTE_UUID_AKUN_PENGEMBANG', 'super_admin')
on conflict (user_id, role) do nothing;
```

Jangan membuat halaman publik untuk mengangkat Super Admin. Penetapan pertama harus dilakukan dari SQL Editor sebagai pemilik project. Setelah itu, pengelolaan admin tambahan dibangun melalui fungsi server/database yang tervalidasi.

## 4. Menguji
- Buka `/login`.
- Login menggunakan akun Google yang terdaftar sebagai Super Admin.
- Dashboard `/dashboard` akan memeriksa sesi di server.
- Akun baru yang belum disetujui akan melihat status menunggu verifikasi.

## Keamanan sesi
- Supabase SSR menyimpan sesi pada cookie dan menangani refresh token.
- `proxy.ts` memanggil `getClaims()` untuk memverifikasi JWT sebelum halaman diproses.
- Cookie menggunakan SameSite=Lax dan Secure pada production.
- Response dashboard diberi `Cache-Control: private, no-store`.
- Jangan mempercayai role dari `user_metadata`, localStorage, atau nilai yang dikirim browser.
- Gunakan RLS sebagai lapisan otorisasi utama.
- Logout memanggil Supabase Auth untuk mengakhiri sesi.

Catatan: cookie saja tidak membuat aplikasi kebal peretasan. Untuk tahap produksi perlu rate limiting, audit log, MFA untuk Super Admin, kebijakan session lifetime di Supabase Auth, validasi input server, dan pengujian RLS. GPS browser juga bukan bukti lokasi yang sempurna.

## 5. Belum termasuk
Tahap berikutnya adalah:
1. Setup profile dan pengajuan keanggotaan kelas.
2. Panel Super Admin untuk mengangkat beberapa admin pada setiap kelas.
3. Dashboard administrasi kelas.
4. QR dinamis, token sekali pakai/rotasi, validasi sesi di server.
5. Verifikasi geofence sekolah.
6. RPC transaksi absensi dan audit koreksi.
7. Export Excel.
8. Storage foto profil dan notifikasi.

Jangan gunakan untuk absensi resmi sebelum tahap-tahap tersebut selesai dan diuji bersama pihak sekolah.
