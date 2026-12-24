# Execution Prompt — Backend Phase 1: Project Foundation & Database Setup

Salin dan kirim prompt di bawah ini kepada coding agent untuk memulai **Phase 1** setelah seluruh dokumen SOT di `sot_backend/` disetujui.

---

```markdown
Laksanakan **Phase 1 — Project Foundation, Modular Scaffolding & Database Setup** untuk backend Sistem Presensi Digital SPPG Ciomas Pagelaran 2.

### 1. Wajib Baca Source of Truth Terlebih Dahulu (Inspect Step)
Sebelum menulis satu baris kode pun, baca seluruh dokumen SOT berikut secara menyeluruh dan patuhi 100% aturannya:
1. `sot_backend/agent.md`
2. `sot_backend/docs/prd.md`
3. `sot_backend/docs/API_SPECH.md`
4. `sot_backend/docs/implementation_plan.md`
5. `sot_backend/database/demoData.sql`

### 2. Lingkup Pekerjaan Phase 1 (Hanya Phase 1)
Bangun fondasi proyek backend di dalam folder `backend/` (di root workspace, tanpa mengubah file frontend React di `src/`):

1. **Inisialisasi Proyek (`backend/package.json` & `backend/.env.example`)**
   - Gunakan Node.js + Express.js + `mysql2` (`mysql2/promise`) — **DILARANG memasang ORM atau query builder apa pun**.
   - Pasang dependensi inti: `express`, `mysql2`, `dotenv`, `cors`, `helmet`, `morgan`, `bcryptjs`, `jsonwebtoken`, `express-rate-limit` (dan `nodemon` di `devDependencies`).
   - Sediakan skrip npm: `start` (`node src/server.js`) dan `dev` (`nodemon src/server.js`).
   - Buat `backend/.env.example` berisi: `NODE_ENV`, `PORT=4000`, `DB_HOST=127.0.0.1`, `DB_PORT=3306`, `DB_USER=root`, `DB_PASSWORD=`, `DB_NAME=sppg_presensi_db`, `JWT_SECRET=ganti_dengan_secret_kuat_min_32_karakter`, `FRONTEND_URL=http://localhost:5173`.
   - Tambahkan `.gitignore` di dalam `backend/` untuk mengabaikan `node_modules/` dan `.env`.

2. **Struktur Folder Modular Lengkap**
   Buat kerangka folder sesuai `sot_backend/docs/implementation_plan.md`:
   - `backend/src/config/` (`env.js`, `db.js`)
   - `backend/src/middleware/` (`notFoundMiddleware.js`, `errorMiddleware.js`)
   - `backend/src/utils/` (`AppError.js`, `response.js`)
   - `backend/src/repositories/` (`healthRepository.js`)
   - `backend/src/services/` (`healthService.js`)
   - `backend/src/controllers/` (`healthController.js`)
   - `backend/src/routes/` (`index.js`, `healthRoutes.js`)
   - `backend/src/app.js` dan `backend/src/server.js`

3. **Konfigurasi Database Pool (`backend/src/config/db.js`)**
   - Buat pool koneksi menggunakan `mysql2/promise` (`createPool`) dengan konfigurasi:
     - `waitForConnections: true`
     - `connectionLimit: 10`
     - `queueLimit: 0`
     - `timezone: '+07:00'`
     - `decimalNumbers: true`
   - Sediakan fungsi `testDatabaseConnection()` yang menjalankan parameterized query `SELECT 1 AS db_ok`.

4. **Middleware Dasar & Standard Response Envelope**
   - Implementasikan `utils/response.js` dengan helper `sendSuccess(res, { statusCode, message, data, meta })` dan `sendError(res, { statusCode, message, errorCode, details })` mengikuti format tepat `{ success, message, data, meta }` pada `API_SPECH.md`.
   - Implementasikan `utils/AppError.js` (`statusCode`, `errorCode`, `details`).
   - Pasang middleware global di `src/app.js`: `helmet()`, `cors({ origin: env.FRONTEND_URL, credentials: true })`, `express.json({ limit: '1mb' })`, `morgan`, router `/api/v1`, `notFoundMiddleware`, dan `errorMiddleware` (termasuk mapping error MySQL seperti `ER_DUP_ENTRY`, `ER_NO_REFERENCED_ROW_2`, dan `ECONNREFUSED`).
   - Pastikan `src/server.js` menangani graceful shutdown (`SIGINT`, `SIGTERM`) dengan menutup pool MySQL secara bersih.

5. **Endpoint Health Check (`GET /api/v1/health`)**
   - Wajib mengikuti pemisahan layer tegas: `healthRoutes.js` → `healthController.js` → `healthService.js` → `healthRepository.js`.
   - Mengembalikan respons `200 OK` sesuai contoh pada `sot_backend/docs/API_SPECH.md` (termasuk `service`, `version`, `database: "connected"`, `timezone: "Asia/Jakarta"`, `server_time`).

### 3. Checklist Verifikasi Wajib Sebelum Selesai
1. Jalankan `npm install` di dalam folder `backend/` dan pastikan tidak ada ORM di `package.json`.
2. Jika MySQL lokal tersedia, impor `sot_backend/database/demoData.sql` dan pastikan ke-5 tabel (`admin_users`, `work_units`, `staff_members`, `geofence_settings`, `attendance_logs`) beserta seluruh baris seed (3 admin, 10 unit, 5 pegawai, 1 geofence, 27 log presensi) terbentuk tanpa error SQL.
3. Jalankan server backend dan uji secara nyata:
   - `GET http://localhost:4000/api/v1/health` → memverifikasi status HTTP `200` dan envelope JSON `{ success, message, data, meta }`.
   - `GET http://localhost:4000/api/v1/tidak-ada` → memverifikasi status HTTP `404` dengan envelope error seragam (`success: false`).
4. Pastikan tidak ada file frontend yang berubah.

### 4. STOP CONDITION (Phase Gate)
- **JANGAN mulai mengerjakan endpoint Auth, Dashboard, Staff, Units, Geofence, Attendance, atau Reports (Phase 2 s.d. Phase 5).**
- Setelah seluruh checklist verifikasi Phase 1 lulus, **BERHENTI**, tampilkan ringkasan file yang dibuat beserta bukti output uji endpoint & database, lalu minta persetujuan (approval) user untuk melanjutkan ke **Phase 2 (Authentication & Monitoring Dashboard)**.
```
