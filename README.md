# 🤟 Isyarat Kita

**Isyarat Kita** adalah aplikasi asisten komunikasi inklusif dua arah berbasis kecerdasan buatan (AI) untuk **Teman Tuli** dan masyarakat umum. Aplikasi ini menerjemahkan **Bahasa Isyarat Indonesia (BISINDO)** secara *real-time* dari kamera menjadi kalimat natural Bahasa Indonesia dan suara (Text-to-Speech), mendukung obrolan dua arah (**Chat AI** & **Speech-to-Text**), serta dilengkapi **Peringatan Suara Darurat (Sound Alert)** berbasis audio AI dan getaran perangkat.

---

## 1. Deskripsi Proyek & Arsitektur Singkat

### Fitur Utama
- **Translator Isyarat → Suara & Teks:** Deteksi abjad BISINDO *real-time* via `react-native-vision-camera`, *stability buffer* 3 frame, koreksi kata otomatis, perangkaian kalimat natural, **Chat AI** dua arah, dan **Multi-Voice TTS** (Mas Ardi, Mbak Gadis, Duet, gTTS, Expo Speech offline).
- **Translator Suara ↔ Teks (Chat):** Percakapan bergantian 1 perangkat (*Teman Tuli* vs *Lawan Bicara*) dengan rekam suara ke teks (`faster-whisper`) dan *Auto-Speak* TTS.
- **Peringatan Suara Darurat (Sound Alert):** Pemantauan suara sekitar cepat tanggap (klakson, sirine/alarm, teriakan, bel/ketukan pintu) dengan 3 mode sensitivitas (*Tenang*, *Normal*, *Ramai*), filter anti-gesekan mikrofon, dan getaran perangkat.
- **Kartu Komunikasi Cepat:** Kumpulan frasa siap pakai berkategori (*Darurat*, *Kesehatan*, *Transportasi*, *Transaksi*, *Umum*) dengan mode layar penuh, *pin*, CRUD kartu kustom, dan *offline fallback*.

### Tech Stack
| Lapisan | Teknologi |
| :--- | :--- |
| **Backend API** | FastAPI, Uvicorn (`--workers 1`), Pydantic v2, Python 3.11+ |
| **Vision AI (CPU-Only)** | PyTorch (`ConvNeXt-Tiny` *Gated Multimodal*, `torch.device("cpu")`, `torch.set_num_threads(2)`), MediaPipe (`HandLandmarker` 156-dim), `opencv-python-headless`, Pillow |
| **Hybrid NLP & Chat AI** | Google Gemini (`gemini-2.5-flash`), Sastrawi, RapidFuzz, dataset JSONL lokal |
| **Audio AI (STT, TTS, Alert)** | `faster-whisper` (CPU `int8`), `edge-tts`, `gTTS`, `scipy` (analisis spektral) & optional AudioSet AST (`local_files_only=True`) |
| **Database** | PostgreSQL 16 (SQLAlchemy + `psycopg2-binary`) dengan **Auto-Fallback** (Lokal Docker → Neon Cloud) |
| **Mobile App** | React Native (Expo SDK 58), Expo Router, TypeScript, NativeWind v4, `react-native-vision-camera`, `expo-audio` |
| **Koneksi Dinamis** | Dynamic Cloudflare Tunnel (`cloudflared`) + Render Router (`https://isyarat-kita.onrender.com`) |

### Arsitektur Singkat
```text
[Mobile App (Expo / APK)]
   │  1. Prioritas URL: Manual Override (Settings) -> Cache -> GET /get-url (Render Router)
   │  2. Auto-Retry 1x ke Render Router jika tunnel berubah / 502 / 503 / 504 / 530
   ▼
[Backend FastAPI (:8000)]  <─── (Opsional mode lokal: Cloudflare Tunnel via tunnel_sync.py)
   ├── VisionService (MediaPipe + ConvNeXt-Tiny CPU)
   ├── NLPService (Gemini 2.5 Flash + Sastrawi/RapidFuzz fallback)
   ├── AudioService (faster-whisper + edge-tts/gTTS + spectral/AST alert)
   └── Auto-Fallback DB (DATABASE_URL_LOCAL -> fallback ke DATABASE_URL_DEPLOY Neon Cloud)
```

---

## 2. Prasyarat (Prerequisites)

| Software | Versi Minimal | Kegunaan |
| :--- | :--- | :--- |
| **Python** | `3.10+` (disarankan `3.11`) | Menjalankan backend FastAPI & model AI |
| **Node.js & npm** | `Node 18+` (LTS) | Menjalankan Metro bundler & dependensi `mobile-app/` |
| **Git** | Terbaru | Clone repository |
| **Docker & Docker Compose** | Terbaru | Menjalankan container production VPS atau PostgreSQL lokal |
| **Cloudflare Tunnel (`cloudflared`)** | Terbaru *(opsional)* | Diperlukan jika memakai mode *Dynamic Tunnel* via `start_isyarat_kita.bat` |
| **Android Studio / EAS CLI** | Terbaru *(opsional)* | Build APK Android (`react-native-vision-camera` membutuhkan Development Build / APK, bukan Expo Go standar) |

---

## 3. Struktur Folder & Penjelasan File Penting

```text
Isyarat Kita/
├── README.md                                 # Dokumentasi utama proyek
├── LICENSE                                   # Lisensi MIT
├── .gitignore                                # Mengecualikan .env, venv, node_modules, dan bobot *.pth/*.task
│
├── backend/                                  # Server REST API FastAPI + AI Services
│   ├── Dockerfile                            # Image Docker production CPU-only (python:3.11-slim, single worker)
│   ├── docker-compose.yml                    # Orkestrasi Docker production (backend) & profile local-db (postgres)
│   ├── .dockerignore                         # Mengecualikan venv, .env, notebook, dataset mentah saat build Docker
│   ├── .env.example                          # Template lengkap environment variables
│   ├── requirements.txt                      # Dependensi Python CPU-only (--extra-index-url PyTorch CPU)
│   ├── run.bat                               # Script Windows: nyalakan PostgreSQL Docker + Uvicorn lokal (--reload)
│   ├── start_isyarat_kita.bat                # Script Windows: nyalakan Uvicorn + Cloudflare Tunnel Sync ke Render
│   ├── tunnel_sync.py                        # Otomasi cloudflared + POST /update-url + keep-alive tiap 10 menit
│   ├── schema_postgres.sql                   # Skema SQL PostgreSQL lengkap (referensi manual)
│   ├── migrations/                           # Migrasi SQL bertahap (001_init_schema.sql, 002_add_tts_voice.sql)
│   ├── seeds/                                # Data awal kartu cepat (001_seed_quick_cards.sql)
│   ├── scripts/                              # Script utilitas: migrate.py, seed.py, download_assets.py
│   ├── models/                               # Lokasi file model AI (tidak di-commit ke Git)
│   │   ├── README.md                         # Panduan penempatan bobot model
│   │   └── bisindo_gloss_conversation_dataset.jsonl  # Dataset contoh kalimat & balasan offline (di-commit)
│   └── app/
│       ├── main.py                           # Entrypoint FastAPI, CORS, lifespan init_db(), GET /health
│       ├── core/config.py                    # Pembacaan .env (DB, JWT, AI_MODEL_URL, GEMINI_API_KEY)
│       ├── db/database.py                    # Engine SQLAlchemy Auto-Fallback (Local -> Deploy) & create_all()
│       ├── db/models.py                      # Model ORM 5 tabel (users, quick_cards, logs, alerts, settings)
│       ├── routers/                          # Endpoint API (ai, speech, auth, cards, logs, alerts, settings, camera_view)
│       ├── schemas/                          # Skema validasi request/response Pydantic
│       └── services/                         # vision_service.py, nlp_service.py, audio_service.py, sound_service.py
│
└── mobile-app/                               # Aplikasi Mobile React Native (Expo Router)
    ├── app.json                              # Konfigurasi Expo, izin CAMERA/RECORD_AUDIO/VIBRATE, softwareKeyboardLayoutMode
    ├── eas.json                              # Profil EAS Build (preview APK & production)
    ├── package.json                          # Dependensi React Native & Expo SDK 58
    ├── start-expo.ps1                        # Helper PowerShell menjalankan Metro Expo (LAN / USB / Tunnel)
    ├── app/
    │   ├── _layout.tsx                       # Root Stack Navigator + AppProvider + AuthModal
    │   ├── settings.tsx                      # Modal Pengaturan (Tema, URL Server, Multi-Voice TTS, Akun)
    │   └── (tabs)/
    │       ├── _layout.tsx                   # 4 Bottom Tabs (Beranda, Translator, Suara Darurat, Kartu Cepat)
    │       ├── index.tsx                     # Halaman Beranda & status server
    │       ├── translator.tsx                # Halaman Kamera BISINDO (VisionCamera) & Chat Suara↔Teks
    │       ├── alert.tsx                     # Halaman Peringatan Suara Darurat
    │       └── cards.tsx                     # Halaman Kartu Komunikasi Cepat
    ├── components/AuthModal.tsx              # Modal Login & Registrasi
    ├── context/AppContext.tsx                # State global, hydration AsyncStorage, & sinkronisasi URL backend
    ├── hooks/useTTS.ts                       # Hook Multi-Voice TTS terpusat
    └── services/
        ├── apiConfig.ts                      # Resolusi URL 3-lapis (Manual -> Cache -> Render Router) + recovery
        └── api.ts                            # HTTP & upload client dengan Auto-Fallback & 1x retry
```

### Lokasi File Model AI & Cara Mendapatkannya
File bobot berukuran besar (`*.pth`, `*.task`) dikecualikan di `.gitignore` agar repository tetap ringan:
1. **`backend/models/bisindo_convnext_tiny_gated_FINAL.pth` (~111 MB):**
   - **Otomatis:** Jika `AI_MODEL_URL` diisi di `.env` (sudah tersedia URL rilis di `.env.example`), backend **otomatis mengunduhnya** saat pertama kali dijalankan sebelum `torch.load()`.
   - **Manual:** Unduh dari [GitHub Releases](https://github.com/SiTerrapin/Isyarat-Kita/releases/download/v.03-model-BISINDO/bisindo_convnext_tiny_gated_FINAL.pth) dan simpan ke `backend/models/`.
2. **`backend/models/hand_landmarker.task` (~7.5 MB):**
   - Otomatis diunduh oleh `vision_service.py` dari Google Storage jika belum ada, atau jalankan `python scripts/download_assets.py`.

---

## 4. Penjelasan Script Otomasi (`run.bat` & `start_isyarat_kita.bat`)

| Script | Fungsi & Perintah yang Dieksekusi | Kapan Dipakai & Prasyarat |
| :--- | :--- | :--- |
| **[backend/run.bat](backend/run.bat)** | 1. Masuk ke folder `backend/`.<br>2. Memastikan `venv\Scripts\uvicorn.exe` ada.<br>3. Menjalankan `docker compose --profile local-db up -d postgres` untuk menyalakan PostgreSQL lokal (lanjut dengan warning jika Docker belum aktif).<br>4. Menjalankan `uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload --reload-dir app`. | Dipakai saat **development lokal** di Windows (Wi-Fi LAN / emulator) dengan auto-reload kode Python.<br>**Prasyarat:** `backend\venv` sudah dibuat & library sudah terinstal; Docker Desktop opsional (jika mati, backend otomatis fallback ke DB cloud bila `DATABASE_URL_DEPLOY` diisi). |
| **[backend/start_isyarat_kita.bat](backend/start_isyarat_kita.bat)** | 1. Masuk ke folder `backend/` (`cd /d "%~dp0"`).<br>2. Membuka jendela CMD ke-1 (*Backend FastAPI*): mengaktifkan `venv` dan menjalankan `uvicorn app.main:app --host 0.0.0.0 --port 8000`.<br>3. Menunggu 3 detik (`timeout /t 3`).<br>4. Membuka jendela CMD ke-2 (*Cloudflare Tunnel Sync*): mengaktifkan `venv` dan menjalankan `python tunnel_sync.py` (menjalankan `cloudflared tunnel --config NUL --url http://127.0.0.1:8000`, mengirim link ke Render Router `/update-url`, dan mengirim *keep-alive* tiap 10 menit). | Dipakai saat **mode demo / presentasi** agar HP di jaringan mana pun (Wi-Fi maupun 4G/5G) bisa memakai APK tanpa build ulang.<br>**Prasyarat:** `backend\venv` siap, `cloudflared` sudah terinstal di `PATH` Windows, dan internet aktif. |
| **[mobile-app/start-expo.ps1](mobile-app/start-expo.ps1)** | Menjalankan Metro bundler Expo (`npx expo start`) dengan deteksi IP LAN otomatis atau opsi `-Usb` / `-Tunnel`. | Dipakai saat **development frontend** di Windows (`npm run start:lan`, `start:usb`, atau `start:tunnel`).<br>**Prasyarat:** `npm install` sudah dijalankan di `mobile-app/`. |

---

## 5. Panduan Setup Database (Step-by-Step)

Backend mendukung **Auto-Fallback Database** (`backend/app/db/database.py`):
1. **`DATABASE_URL_LOCAL`** dicoba terlebih dahulu (timeout 3 detik).
2. Jika PostgreSQL lokal tidak aktif, otomatis beralih ke **`DATABASE_URL_DEPLOY`** (Neon / Supabase Cloud, otomatis menambahkan `sslmode=require`).
3. Saat FastAPI startup (`lifespan`), `init_db()` otomatis menjalankan `Base.metadata.create_all(bind=engine)` sehingga seluruh 5 tabel langsung terbuat pada database kosong.

### Opsi A: Menggunakan PostgreSQL Lokal (Docker)
```powershell
cd backend
docker compose --profile local-db up -d postgres
```
Skema awal (`migrations/001_init_schema.sql`) dan data kartu awal (`seeds/001_seed_quick_cards.sql`) otomatis dijalankan oleh container saat inisialisasi pertama.

### Opsi B: Menggunakan PostgreSQL Cloud (Neon / Supabase) atau Migrasi Manual
1. Buat database baru di [Neon](https://neon.tech) atau PostgreSQL lokal Anda.
2. Masukkan connection string ke `backend/.env` pada variabel `DATABASE_URL_DEPLOY` (atau `DATABASE_URL_LOCAL`).
3. *(Opsional jika ingin menjalankan migrasi & seed kartu cepat secara eksplisit via Python)*:
   ```powershell
   cd backend
   .\venv\Scripts\activate
   python scripts/migrate.py
   python scripts/seed.py
   ```
   *(Atau import manual file `backend/schema_postgres.sql` ke database PostgreSQL Anda.)*

---

## 6. Panduan Instalasi Library & Konfigurasi Environment

### A. Clone Repository & Salin Environment
```bash
git clone https://github.com/SiTerrapin/Isyarat-Kita.git
cd "Isyarat Kita"
```
Salin `backend/.env.example` menjadi `backend/.env` lalu isi nilainya:
```powershell
copy backend\.env.example backend\.env
```
Variabel penting di `backend/.env`:
- `DATABASE_URL_LOCAL` / `DATABASE_URL_DEPLOY`: Koneksi PostgreSQL (gunakan format `postgresql://user:password@host:port/dbname`).
- `SECRET_KEY`: String acak minimal 32 karakter untuk JWT.
- `AI_MOCK_MODE=false` dan `AI_MODEL_URL`: URL download model `.pth`.
- `GEMINI_API_KEY`: API key Google Gemini (jika dikosongkan, NLP otomatis memakai fallback lokal).

### B. Instalasi Backend Python (CPU-Only vs GPU)
Buat virtual environment di `backend/`:
```powershell
cd backend
python -m venv venv
.\venv\Scripts\activate
pip install --upgrade pip
```
- **Versi CPU-Only (Direkomendasikan untuk Laptop tanpa NVIDIA GPU & VPS Docker):**
  ```powershell
  pip install --no-cache-dir torch torchvision --index-url https://download.pytorch.org/whl/cpu
  pip install --no-cache-dir -r requirements.txt
  ```
- **Versi GPU CUDA *(hanya jika memakai PC dengan NVIDIA GPU)*:**
  ```powershell
  pip install -r requirements.txt
  ```

### C. Instalasi Mobile App (`mobile-app/`)
```powershell
cd ..\mobile-app
npm install
```

---

## 7. Panduan Menjalankan & Operasional Aplikasi

### A. Mode Lokal (Windows)
- **Sekali klik (Backend + Cloudflare Tunnel + Sync ke Render):**
  Jalankan `backend\start_isyarat_kita.bat`. Tunggu hingga muncul `[SYNC] Berhasil kirim ke Render (HTTP 200)`.
- **Sekali klik (Backend Lokal + DB Docker untuk development):**
  Jalankan `backend\run.bat`.
- **Manual via Terminal:**
  ```powershell
  # Terminal 1 - Backend
  cd backend
  .\venv\Scripts\activate
  uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload --reload-dir app

  # Terminal 2 - Mobile App
  cd mobile-app
  npx expo start
  ```

### B. Mode Production (Docker / VPS Ubuntu 24.04 — 2 vCPU, 3 GB RAM)
1. Pastikan file `backend/.env` sudah dibuat dan diisi di VPS.
2. **Build & jalankan di background:**
   ```bash
   cd backend
   docker compose up -d --build
   ```
3. **Cek log container:**
   ```bash
   docker compose logs -f backend
   ```
4. **Stop / Restart container:**
   ```bash
   docker compose down
   docker compose restart backend
   ```
5. **Update aplikasi dari GitHub:**
   ```bash
   git pull origin main
   cd backend
   docker compose up -d --build
   ```

### C. Verifikasi & Daftar Endpoint API Utama
Buka Swagger UI di `http://localhost:8000/docs` atau verifikasi *health check*:
```bash
curl http://127.0.0.1:8000/health
```
Contoh respons normal:
```json
{"status":"ok","database":"connected","db_source":"local","ai_mode":"model","model_loaded":true,"load_error":null}
```

| Method & Endpoint | Fungsi |
| :--- | :--- |
| `GET /health` (dan `/api/health`) | Cek status API, database (`db_source`), dan kesiapan model AI (`model_loaded`) |
| `POST /api/predict-sign` | Klasifikasi frame tangan BISINDO (`image_base64` / multipart `file`) |
| `POST /api/correct-word` | Koreksi ejaan jari BISINDO menjadi kata baku |
| `POST /api/refine-text` | Merangkai gloss menjadi kalimat natural (+ opsional `include_reply` Chat AI) |
| `POST /api/chat-ai` | Menghasilkan balasan Chat AI dua arah yang ramah untuk TTS |
| `POST /api/stt` | Speech-to-Text (`faster-whisper`, Bahasa Indonesia) |
| `POST /api/tts` | Multi-Voice Text-to-Speech (`edge-tts` / `gTTS`) |
| `POST /api/classify-sound` | Deteksi cepat pola suara darurat & filter anti-gesekan mic |
| `POST /api/auth/register`, `/api/auth/login` | Registrasi & login pengguna JWT |
| `GET/POST/PUT/DELETE /api/cards` | Manajemen Kartu Komunikasi Cepat |

---

## 8. Troubleshooting Umum

| Masalah | Penyebab | Solusi Cepat |
| :--- | :--- | :--- |
| **Port `8000` atau `15432` bentrok** | Ada proses Uvicorn/PostgreSQL lain yang masih berjalan | Tutup proses lama, atau ubah `API_PORT` / `DB_PORT` di `backend/.env`. |
| **`ai_mode: "mock"` / `model_loaded: false`** | File `bisindo_convnext_tiny_gated_FINAL.pth` belum ada atau gagal diunduh | Pastikan `AI_MOCK_MODE=false` dan `AI_MODEL_URL` valid di `backend/.env`, lalu restart backend agar auto-download berjalan. Cek detailnya di field `load_error` pada `/health`. |
| **Error koneksi database saat startup** | Docker Postgres belum menyala atau URL Neon di `.env` salah | Jalankan `docker compose --profile local-db up -d postgres` atau periksa `DATABASE_URL_DEPLOY` (pastikan ada `?sslmode=require`). |
| **Error `libGL.so.1` / `libglib` di Linux** | Memakai `opencv-python` biasa atau paket OS Docker belum lengkap | Pastikan `requirements.txt` memakai `opencv-python-headless` dan build ulang menggunakan `Dockerfile` yang sudah menyertakan `libgl1` & `libglib2.0-0`. |
| **Kamera Web/Mobile tidak terdeteksi di Expo Go** | `react-native-vision-camera` adalah modul native kustom | Gunakan **Development Build** (`npx expo run:android`) atau **APK Preview** (`eas build -p android --profile preview`), bukan Expo Go standar. |
| **Aplikasi HP gagal konek setelah backend restart** | Link `trycloudflare.com` berubah | Tunggu `tunnel_sync.py` mencetak `[SYNC] Berhasil kirim ke Render (HTTP 200)` — aplikasi akan otomatis me-refresh URL baru dalam 1x retry, atau buka **Pengaturan → Auto Router**. |

---

## Lisensi
Didistribusikan di bawah lisensi MIT. Lihat file [LICENSE](LICENSE).
