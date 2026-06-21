# BookVoice AI Deployment & GitHub Guide

This guide outlines the steps required to push this application to GitHub and deploy it to cloud platforms.

---

## 1. Pushing to GitHub

We have configured a root-level `.gitignore` file that excludes all system-specific configuration files (`.env`), Python virtual environments (`.venv`), node modules (`node_modules`), local SQLite databases (`*.db`), uploaded PDF directories, and local Piper binaries.

To push this project to GitHub, open your terminal in the root project directory (`bookvoice-ai`) and execute:

```bash
# 1. Initialize Git repository
git init

# 2. Add all source files
git add .

# 3. Create initial commit
git commit -m "feat: Initial commit of BookVoice AI (Next.js + FastAPI)"

# 4. Rename default branch to main
git branch -M main

# 5. Add your GitHub remote repository
# (Replace with your actual GitHub repository URL)
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO_NAME.git

# 6. Push to GitHub
git push -u origin main
```

---

## 2. Deploying the Backend (FastAPI)

The backend is built with FastAPI. It supports both **Local Mode** (SQLite + Local JWT) and **Cloud Mode** (Firebase Firestore + Firebase Auth).

### Option A: Render (Recommended for Free Tier)
[Render](https://render.com) is a great choice for hosting Python APIs.

1. Create a **Web Service** on Render and connect your GitHub repository.
2. Configure the following service settings:
   - **Environment**: `Python`
   - **Build Command**: `pip install -r backend/requirements.txt`
   - **Start Command**: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
3. Add a **Disk (Persistent Volume)**:
   - Since the backend uses SQLite and stores uploaded books locally, you need a persistent volume to keep files between restarts.
   - Go to your service dashboard, select **Disks**, and add a disk.
   - Mount path: `/opt/render/project/src/backend/uploads` (or set a custom storage path and configure it via `.env` variables).
4. Configure **Environment Variables** in Render:
   - `DB_MODE`: `local` (or `firebase` if using Cloud Mode).
   - `SQLITE_URL`: `sqlite:////opt/render/project/src/backend/bookvoice.db` (ensuring the database resides on a persistent path).
   - `JWT_SECRET`: Generate a strong, secure secret string.

### Option B: Railway
[Railway](https://railway.app) supports easy volume mounting and Python application deployment.
1. Create a service from your Git repository.
2. Add a Volume in Railway. Mount it at `/app/backend/uploads` and `/app/backend/audio_cache`.
3. Set your environment variables in the variables tab.

### Cross-Platform TTS Support
Our Piper TTS integration is **fully cross-platform**! It automatically detects whether it's running on **Windows**, **Linux**, or **macOS** (Darwin) and downloads the corresponding native binary (`piper.exe` or `piper` ELF binary) on first start. It also flags the binary as executable on Linux/macOS systems so that no manual permission setup is required.

---

## 3. Deploying the Frontend (Next.js)

The Next.js frontend can be deployed easily on **Vercel** or **Netlify**.

### Deploying to Vercel (Recommended)
1. Go to [Vercel](https://vercel.com) and click **Add New > Project**.
2. Import your GitHub repository.
3. Configure the directory structure:
   - **Root Directory**: `frontend`
4. Add the following **Environment Variables**:
   - `NEXT_PUBLIC_API_URL`: The URL of your deployed backend (e.g., `https://bookvoice-api.onrender.com`).
5. Click **Deploy**. Vercel will automatically build the production package and provide a public URL.

---

## 4. Scaling to Cloud Mode (Firebase + Serverless)

If you want to deploy the backend to serverless architectures (like AWS Lambda, Google Cloud Run, or Vercel Serverless Functions) where persistent disks are not preferred:
1. Set up a **Firebase Project**.
2. Enable **Authentication** (Email/Password) and **Cloud Firestore**.
3. Generate a Firebase Service Account JSON private key.
4. Set the following environment variables on the backend:
   - `DB_MODE`: `firebase`
   - `FIREBASE_CRED_PATH`: Absolute path to your Firebase credential JSON file, or copy the JSON fields directly into config.
5. In Cloud Mode, the database wrapper in `backend/app/database.py` and `auth.py` automatically routes all users, library records, and listening progress to Firebase.
