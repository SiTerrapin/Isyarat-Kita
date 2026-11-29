---
title: Isyarat Kita API
emoji: 🤟
colorFrom: teal
colorTo: green
sdk: docker
app_port: 8000
pinned: false
---

# Isyarat Kita — Backend API (CPU-Only & Docker Ready)

> Dokumentasi lengkap seluruh monorepo (Backend + Mobile App) tersedia di **[README.md (Root Repo)](../README.md)**.

Backend REST API berbasis **FastAPI** untuk aplikasi **Isyarat Kita** — Penerjemah Bahasa Isyarat BISINDO *real-time*, Hybrid NLP + Chat AI, Speech-to-Text, Multi-Voice Text-to-Speech, dan Sound Alert untuk Teman Tuli.

---

## 1. Fitur & Arsitektur Backend
- **Vision BISINDO (`POST /api/predict-sign`)**: `GatedMultimodalSignModel` (`ConvNeXt-Tiny` CPU-only, `torch.set_num_threads(2)`, `torch.no_grad()`) + `MediaPipe HandLandmarker` (156-dim, `min_hand_detection_confidence=0.6`, filter anti-noise bounding box, threshold softmax `>= 0.70`).
- **Hybrid NLP & Chat AI (`POST /api/correct-word`, `POST /api/refine-text`, `POST /api/chat-ai`)**: Google Gemini (`gemini-2.5-flash`) dengan *auto-fallback* lokal (Sastrawi + RapidFuzz + `models/bisindo_gloss_conversation_dataset.jsonl`). Tidak ada LLM lokal yang dimuat ke RAM.
- **Audio AI (`POST /api/stt`, `POST /api/tts`, `POST /api/classify-sound`)**: `faster-whisper` (`tiny`, CPU `int8`), `edge-tts`/`gTTS`, dan deteksi suara darurat (spektral `scipy` + opsional AudioSet AST `local_files_only=True`).
- **Auto-Fallback Database**: Prioritas utama `DATABASE_URL_LOCAL` (PostgreSQL lokal) → otomatis beralih ke `DATABASE_URL_DEPLOY` (Neon / Supabase Cloud dengan `sslmode=require`) jika lokal tidak aktif, serta otomatis menjalankan `Base.metadata.create_all()` saat startup.

---

## 2. Penjelasan Script Otomasi (Windows)
- **`run.bat`**: Menyalakan PostgreSQL lokal (`docker compose --profile local-db up -d postgres`) lalu menjalankan FastAPI dengan auto-reload (`uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload --reload-dir app`). Cocok untuk development lokal.
- **`start_isyarat_kita.bat`**: Menyalakan FastAPI di jendela CMD pertama dan `python tunnel_sync.py` di jendela CMD kedua (`cloudflared tunnel --config NUL --url http://127.0.0.1:8000` + sinkronisasi otomatis ke Render Router `/update-url` + *keep-alive* tiap 10 menit). Cocok untuk demo APK dari jaringan mana pun.

---

## 3. Instalasi & Setup Environment (Lokal)

1. **Buat Virtual Environment & Install Dependensi (CPU-Only):**
   ```powershell
   cd backend
   python -m venv venv
   .\venv\Scripts\activate
   pip install --upgrade pip
   pip install --no-cache-dir torch torchvision --index-url https://download.pytorch.org/whl/cpu
   pip install --no-cache-dir -r requirements.txt
   ```
2. **Konfigurasi `.env`:**
   Salin `.env.example` menjadi `.env`, lalu isi `DATABASE_URL_LOCAL`, `DATABASE_URL_DEPLOY`, `SECRET_KEY`, `AI_MODEL_URL`, dan `GEMINI_API_KEY`.
3. **Bobot Model AI (`models/`):**
   File `bisindo_convnext_tiny_gated_FINAL.pth` (~111 MB) dan `hand_landmarker.task` (~7.5 MB) otomatis diunduh saat startup jika `AI_MODEL_URL` diisi di `.env`.
4. **Database (Opsional Lokal Docker):**
   ```powershell
   docker compose --profile local-db up -d postgres
   ```

---

## 4. Menjalankan di VPS Ubuntu 24.04 (Docker CPU-Only)

Dioptimalkan untuk VPS terbatas (**2 vCPU, 3 GB RAM, 20 GB Disk**):
```bash
cd backend
cp .env.example .env   # isi kredensial Anda
docker compose up -d --build
docker compose logs -f backend
```
Verifikasi health check:
```bash
curl http://127.0.0.1:8000/health
```
Update dari GitHub:
```bash
git pull origin main
cd backend
docker compose up -d --build
```
