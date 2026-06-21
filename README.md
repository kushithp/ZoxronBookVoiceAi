# BookVoice AI - Full-Stack Web Application

BookVoice AI is a full-stack audiobook platform that enables users to upload PDF books and listen to them as AI-generated audiobooks. The app automatically detects chapters, provides word/sentence-level reading highlights synchronized with audio playback, and tracks listening progress to resume exactly where the user stopped.

---

## Technical Architecture & Core Features

1. **Intelligent PDF Parsing (PyMuPDF)**: Extracts metadata (title/author), renders page 0 as a PNG for library cover displays, and auto-detects chapters using built-in PDF outlines or heuristic regex divisions.
2. **On-Demand Text-to-Speech (Piper TTS)**: Uses the fast, neural Piper TTS Windows executable to generate `.wav` segments dynamically when a chapter is played. Generated segments are cached locally.
3. **Local RAG Search & QA (Ollama)**: Employs local semantic vector searches (with keyword-overlap fallback) to fetch pages and feed them to Llama 3 on port `11434` for summaries and book Q&A.
4. **Hybrid/Fallback Design**:
   - **Auth/Database**: Can run in local standalone mode (**SQLite & local JWT**) or cloud mode (**Firebase Firestore & Firebase Auth**).
   - **AI**: Fallback to regex-based chapter splitting, extractive paragraph summaries, and keyword-based search if Ollama is offline.

---

## Directory Structure

```text
bookvoice-ai/
├── backend/
│   ├── app/
│   │   ├── auth.py          # JWT & Firebase Auth verification
│   │   ├── config.py        # Settings loader via python-dotenv
│   │   ├── database.py      # SQLite + Firestore database interface
│   │   ├── llm_processor.py # Ollama summaries and Q&A prompt models
│   │   ├── main.py          # FastAPI application endpoints
│   │   ├── pdf_processor.py # PyMuPDF parsing and text chunkers
│   │   ├── tts_processor.py # Piper audio downloader and executor
│   │   └── vector_store.py  # Cosine similarity and keyword rankers
│   ├── requirements.txt     # Backend Python libraries
│   ├── run.py               # Uvicorn FastAPI dev script
│   └── .env.example         # Template settings env file
├── frontend/
│   ├── app/
│   │   ├── components/      # Sleek Sidebar and navigation controls
│   │   ├── context/         # AuthContext and Fetch API wrapper
│   │   ├── dashboard/       # Metric cards and Continue Listening widget
│   │   ├── library/         # Grid lists, PDF upload, edit modals
│   │   ├── player/[id]/     # Dynamic Player canvas, sentence highlighting
│   │   ├── login/ & signup/ # Form views
│   │   ├── globals.css      # Custom scrollbars and audio soundwave anims
│   │   └── layout.tsx       # Root wrapper (meta SEO tags)
│   ├── package.json
│   └── .env.example         # Template frontend env file
└── README.md
```

---

## Getting Started

### Prerequisites
- **Python 3.10+** (verified: `3.10.11` is available)
- **Node.js 18+** (verified: `25.8.2` is available)
- **Ollama** (optional, for Llama 3 summaries and book chat)

---

### Step 1: Backend Setup

1. Open a terminal and navigate to the backend folder:
   ```bash
   cd backend
   ```
2. Create and activate a Python virtual environment:
   ```bash
   python -m venv venv
   # On Windows:
   .\venv\Scripts\activate
   ```
3. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
4. Copy the environment variables:
   ```bash
   copy .env.example .env
   ```
5. Start the backend:
   ```bash
   python run.py
   ```
   *Note: On first startup, the backend automatically downloads the `piper` executable and the default `en_US-lessac-medium.onnx` voice model (~15MB).*

---

### Step 2: Frontend Setup

1. Open another terminal and navigate to the frontend folder:
   ```bash
   cd frontend
   ```
2. Install Node packages:
   ```bash
   npm install
   ```
3. Copy the environment variables:
   ```bash
   copy .env.example .env.local
   ```
4. Start the Next.js development server:
   ```bash
   npm run dev
   ```
5. Open your browser and navigate to `http://localhost:3000`.

---

## System Configuration Details

### 1. Enabling Firebase Mode (Firestore & Auth)
To transition from the local SQLite/JWT mode to cloud Firebase:
1. Open the Firebase Console and create a new project.
2. Under project settings, generate a new **Private Key** under Service Accounts. Download this JSON file.
3. Open `backend/.env` and update:
   ```env
   DB_MODE=firebase
   FIREBASE_CRED_PATH=C:/path/to/your/firebase-credentials.json
   ```
4. On the frontend, login/signup forms will send Firebase Auth tokens. Ensure users are registered in the console.

### 2. Setting Up Ollama (Local AI)
To enable book summaries and RAG Q&A:
1. Download and run Ollama from [ollama.com](https://ollama.com).
2. Open a command prompt and download the required LLM and Embedding models:
   ```bash
   ollama pull llama3
   ollama pull nomic-embed-text
   ```
3. Keep Ollama running in the background. The backend will automatically transition from Heuristic Search to semantic Vector Search and full generative AI responses.
