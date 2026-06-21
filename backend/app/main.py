import os
import uuid
import shutil
from typing import Optional, List
from fastapi import FastAPI, Depends, HTTPException, status, File, UploadFile, Form, BackgroundTasks, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, EmailStr

from app import config, database, auth, pdf_processor, tts_processor, llm_processor, vector_store

# Initialize DB on startup
database.init_db()

app = FastAPI(title="BookVoice AI API", version="1.0.0")

# Configure CORS for Next.js frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000", "http://localhost:3001"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Serve cached audio files if needed
app.mount("/static/audio", StaticFiles(directory=str(config.AUDIO_CACHE_DIR)), name="audio")

# --- Pydantic Request/Response Schemas ---
class UserRegister(BaseModel):
    email: EmailStr
    password: str
    full_name: str

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class FirebaseLoginRequest(BaseModel):
    id_token: str

class BookUpdate(BaseModel):
    title: str
    author: str

class ProgressUpdate(BaseModel):
    book_id: str
    current_chapter_id: str
    current_paragraph_index: int
    current_sentence_index: int
    audio_timestamp: float
    listening_progress: float

class AskQuestionRequest(BaseModel):
    question: str

# --- API Endpoints ---

# 1. User Authentication Routes
@app.post("/api/auth/register")
def register(user_in: UserRegister):
    existing_user = database.get_user_by_email(user_in.email)
    if existing_user:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    user_id = str(uuid.uuid4())
    hashed_pwd = auth.get_password_hash(user_in.password)
    
    user_data = {
        "id": user_id,
        "email": user_in.email,
        "password_hash": hashed_pwd,
        "full_name": user_in.full_name
    }
    
    database.save_user(user_data)
    
    # Generate token
    token = auth.create_access_token(data={"sub": user_id})
    return {"access_token": token, "token_type": "bearer", "user": {"id": user_id, "email": user_in.email, "full_name": user_in.full_name}}

@app.post("/api/auth/login")
def login(user_in: UserLogin):
    user = database.get_user_by_email(user_in.email)
    if not user or not auth.verify_password(user_in.password, user.get("password_hash", "")):
        raise HTTPException(status_code=400, detail="Incorrect email or password")
    
    token = auth.create_access_token(data={"sub": user["id"]})
    return {"access_token": token, "token_type": "bearer", "user": {"id": user["id"], "email": user["email"], "full_name": user["full_name"]}}

@app.post("/api/auth/firebase-login")
def firebase_login(login_req: FirebaseLoginRequest):
    """
    Validates Firebase Auth ID Token and registers user in DB if they don't exist.
    """
    if config.DB_MODE != "firebase":
        raise HTTPException(status_code=400, detail="Server is running in local SQLite mode")
        
    decoded_token = auth.verify_firebase_token(login_req.id_token)
    if not decoded_token:
        raise HTTPException(status_code=401, detail="Invalid Firebase token")
        
    uid = decoded_token.get("uid")
    email = decoded_token.get("email")
    name = decoded_token.get("name", "")
    
    user = database.get_user_by_id(uid)
    if not user:
        user = {
            "id": uid,
            "email": email,
            "full_name": name
        }
        database.save_user(user)
        
    return {"status": "success", "user": user}

@app.get("/api/auth/profile")
def get_profile(current_user: dict = Depends(auth.get_current_user)):
    return current_user

# 2. Book Library Routes
@app.post("/api/books/upload")
async def upload_book(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    current_user: dict = Depends(auth.get_current_user)
):
    if not file.filename.endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF books are supported")
        
    book_id = str(uuid.uuid4())
    file_path = config.UPLOAD_DIR / f"{book_id}.pdf"
    
    # Save file locally
    with file_path.open("wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
        
    try:
        # Extract metadata, cover image, and chapters using PyMuPDF
        pdf_info = pdf_processor.extract_pdf_info(str(file_path))
        
        book_data = {
            "id": book_id,
            "user_id": current_user["id"],
            "title": pdf_info["title"],
            "author": pdf_info["author"],
            "file_path": str(file_path),
            "cover_image": pdf_info["cover_image"],
            "listening_progress": 0.0
        }
        
        # Save Book to DB
        saved_book = database.save_book(book_data)
        
        # Save Chapters to DB
        chapters = pdf_info["chapters"]
        for ch in chapters:
            ch["book_id"] = book_id
        database.save_chapters(chapters)
        
        # Index in background (RAG vectors)
        background_tasks.add_task(vector_store.index_book, book_id)
        
        return {
            "status": "success",
            "book": {
                "id": book_id,
                "title": saved_book["title"],
                "author": saved_book["author"],
                "listening_progress": 0.0,
                "cover_image": saved_book["cover_image"]
            },
            "chapters_count": len(chapters)
        }
        
    except Exception as e:
        # Clean up file on error
        if file_path.exists():
            os.remove(file_path)
        raise HTTPException(status_code=500, detail=f"PDF extraction failed: {str(e)}")

@app.get("/api/books")
def get_books(current_user: dict = Depends(auth.get_current_user)):
    return database.list_books(current_user["id"])

@app.get("/api/books/{book_id}")
def get_book_details(book_id: str, current_user: dict = Depends(auth.get_current_user)):
    book = database.get_book(book_id)
    if not book or book["user_id"] != current_user["id"]:
        raise HTTPException(status_code=404, detail="Book not found")
    return book

@app.put("/api/books/{book_id}")
def rename_book(book_id: str, book_update: BookUpdate, current_user: dict = Depends(auth.get_current_user)):
    book = database.get_book(book_id)
    if not book or book["user_id"] != current_user["id"]:
        raise HTTPException(status_code=404, detail="Book not found")
        
    book["title"] = book_update.title
    book["author"] = book_update.author
    database.save_book(book)
    return book

@app.delete("/api/books/{book_id}")
def delete_book(book_id: str, current_user: dict = Depends(auth.get_current_user)):
    book = database.get_book(book_id)
    if not book or book["user_id"] != current_user["id"]:
        raise HTTPException(status_code=404, detail="Book not found")
        
    # Delete local file if it exists
    file_path = book.get("file_path")
    if file_path and os.path.exists(file_path):
        try:
            os.remove(file_path)
        except Exception as e:
            print(f"Failed to delete PDF file: {e}")
            
    # Delete DB records (cascaded)
    success = database.delete_book(book_id)
    if not success:
         raise HTTPException(status_code=500, detail="Failed to delete database records")
         
    return {"status": "success", "message": "Book deleted"}

# 3. Chapter & TTS Audio Routes
@app.get("/api/books/{book_id}/chapters")
def get_book_chapters(book_id: str, current_user: dict = Depends(auth.get_current_user)):
    book = database.get_book(book_id)
    if not book or book["user_id"] != current_user["id"]:
        raise HTTPException(status_code=404, detail="Book not found")
        
    chapters = database.get_chapters(book_id)
    # Return minimal metadata to keep response fast (exclude full content if requested)
    return [{
        "id": ch["id"],
        "chapter_number": ch["chapter_number"],
        "title": ch["title"],
        "start_page": ch["start_page"],
        "end_page": ch["end_page"],
        "word_count": ch["word_count"]
    } for ch in chapters]

@app.get("/api/books/{book_id}/chapters/{chapter_id}")
def get_chapter_details(book_id: str, chapter_id: str, current_user: dict = Depends(auth.get_current_user)):
    # Verify owner
    book = database.get_book(book_id)
    if not book or book["user_id"] != current_user["id"]:
        raise HTTPException(status_code=404, detail="Book not found")
        
    chapters = database.get_chapters(book_id)
    chapter = next((ch for ch in chapters if ch["id"] == chapter_id), None)
    
    if not chapter:
        raise HTTPException(status_code=404, detail="Chapter not found")
        
    # Process text paragraphs and sentences for frontend sync
    paragraphs_raw = pdf_processor.split_into_paragraphs(chapter["content"])
    paragraphs = []
    
    for p_idx, para in enumerate(paragraphs_raw):
        sentences = pdf_processor.split_into_sentences(para)
        paragraphs.append({
            "index": p_idx,
            "text": para,
            "sentences": sentences
        })
        
    return {
        "id": chapter["id"],
        "chapter_number": chapter["chapter_number"],
        "title": chapter["title"],
        "paragraphs": paragraphs
    }

from fastapi import Request

@app.get("/api/books/{book_id}/chapters/{chapter_id}/audio")
def stream_chapter_audio(
    book_id: str,
    chapter_id: str,
    request: Request,
    voice: str = Query("narrator_female", description="Voice category (narrator_female, calm_voice, etc.)"),
    token: str = Query(None, description="Auth token for <audio> tags")
):
    # Validate user using query token or standard Authorization header
    auth_token = token
    if not auth_token:
        bearer = request.headers.get("Authorization")
        if bearer and bearer.startswith("Bearer "):
            auth_token = bearer.split(" ")[1]
            
    current_user = auth.get_current_user(auth_token) if auth_token else None
    if not current_user:
        raise HTTPException(status_code=401, detail="Could not validate credentials")

    # Verify ownership
    book = database.get_book(book_id)
    if not book or book["user_id"] != current_user["id"]:
        raise HTTPException(status_code=404, detail="Book not found")
        
    chapters = database.get_chapters(book_id)
    chapter = next((ch for ch in chapters if ch["id"] == chapter_id), None)
    
    if not chapter:
        raise HTTPException(status_code=404, detail="Chapter not found")
        
    # Generate TTS (checks cache internally)
    try:
        audio_file_path = tts_processor.generate_speech(
            text=chapter["content"],
            chapter_id=chapter_id,
            voice_category=voice
        )
        
        if not os.path.exists(audio_file_path):
            raise HTTPException(status_code=500, detail="Failed to serve TTS audio")
            
        return FileResponse(
            audio_file_path,
            media_type="audio/wav",
            filename=f"ch_{chapter['chapter_number']}.wav"
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"TTS process error: {str(e)}")

# 4. Reading Progress Tracking Routes
@app.post("/api/progress")
def save_reading_progress(prog: ProgressUpdate, current_user: dict = Depends(auth.get_current_user)):
    progress_data = {
        "user_id": current_user["id"],
        "book_id": prog.book_id,
        "current_chapter_id": prog.current_chapter_id,
        "current_paragraph_index": prog.current_paragraph_index,
        "current_sentence_index": prog.current_sentence_index,
        "audio_timestamp": prog.audio_timestamp,
        "listening_progress": prog.listening_progress
    }
    
    saved_prog = database.save_progress(progress_data)
    return saved_prog

@app.get("/api/books/{book_id}/progress")
def get_book_progress(book_id: str, current_user: dict = Depends(auth.get_current_user)):
    prog = database.get_progress(current_user["id"], book_id)
    if not prog:
        return {
            "book_id": book_id,
            "current_chapter_id": None,
            "current_paragraph_index": 0,
            "current_sentence_index": 0,
            "audio_timestamp": 0.0,
            "listening_progress": 0.0
        }
    return prog

# 5. Book Summaries Routes
@app.get("/api/books/{book_id}/summary")
def get_book_summary(
    book_id: str,
    chapter_id: Optional[str] = Query(None, description="Filter for specific chapter summary"),
    level: str = Query("30s", description="Summary level: '30s', '2m', 'detailed'"),
    current_user: dict = Depends(auth.get_current_user)
):
    # Verify owner
    book = database.get_book(book_id)
    if not book or book["user_id"] != current_user["id"]:
        raise HTTPException(status_code=404, detail="Book not found")
        
    # Check if summary already exists
    summary = database.get_summary(book_id, chapter_id, level)
    if summary:
        return summary
        
    # Generate summary
    # 1. Fetch text content
    if chapter_id:
        chapters = database.get_chapters(book_id)
        chapter = next((ch for ch in chapters if ch["id"] == chapter_id), None)
        if not chapter:
            raise HTTPException(status_code=404, detail="Chapter not found")
        text_to_summarize = chapter["content"]
    else:
        # Whole book summary: assemble text from first 3 chapters
        chapters = database.get_chapters(book_id)
        text_to_summarize = "\n\n".join([ch["content"] for ch in chapters[:3]])
        
    # 2. Call generator
    summary_text = llm_processor.generate_summary(text_to_summarize, level)
    
    summary_data = {
        "book_id": book_id,
        "chapter_id": chapter_id,
        "summary_type": level,
        "summary_text": summary_text
    }
    
    # Save to database
    saved_summary = database.save_summary(summary_data)
    return saved_summary

# 6. Chat Q&A Route
@app.post("/api/books/{book_id}/ask")
def ask_question(
    book_id: str,
    req: AskQuestionRequest,
    current_user: dict = Depends(auth.get_current_user)
):
    # Verify owner
    book = database.get_book(book_id)
    if not book or book["user_id"] != current_user["id"]:
        raise HTTPException(status_code=404, detail="Book not found")
        
    # 1. RAG: Retrieve relevant context chunks using vector/keyword search
    context_passages = vector_store.search_similar_passages(book_id, req.question, limit=4)
    context_texts = [p["text"] for p in context_passages]
    
    # 2. Answer question using Ollama
    answer = llm_processor.ask_book_question(context_texts, req.question)
    
    # Return answer + sources (to highlight matching pages/chapters)
    sources = []
    for passage in context_passages:
        ch_id = passage["chapter_id"]
        chapters = database.get_chapters(book_id)
        chapter = next((c for c in chapters if c["id"] == ch_id), None)
        sources.append({
            "chapter_title": chapter["title"] if chapter else "Unknown Section",
            "paragraph_index": passage["paragraph_index"],
            "text_snippet": passage["text"][:150] + "..."
        })
        
    return {
        "answer": answer,
        "sources": sources
    }

# 7. Dashboard Stats Route
@app.get("/api/dashboard")
def get_dashboard_stats(current_user: dict = Depends(auth.get_current_user)):
    books = database.list_books(current_user["id"])
    
    books_uploaded = len(books)
    books_completed = sum(1 for b in books if b.get("listening_progress", 0.0) >= 95.0)
    
    # Calculate mock listening hours:
    # Estimate that each 1% of progress across all books equates to roughly 5 minutes of listening
    total_minutes = sum(b.get("listening_progress", 0.0) * 5.0 for b in books)
    listening_hours = round(total_minutes / 60.0, 1)
    
    # Find books in progress to "Continue Listening" (sorted by last_listened_date desc)
    in_progress = [b for b in books if 0.0 < b.get("listening_progress", 0.0) < 95.0]
    in_progress.sort(key=lambda x: x.get("last_listened_date", ""), reverse=True)
    
    # Recent activity log
    recent_activity = []
    sorted_books = sorted(books, key=lambda x: x.get("upload_date", ""), reverse=True)
    for b in sorted_books[:3]:
        recent_activity.append({
            "id": b["id"],
            "title": b["title"],
            "type": "upload",
            "date": b["upload_date"]
        })
    for b in in_progress[:3]:
        recent_activity.append({
            "id": b["id"],
            "title": b["title"],
            "type": "listened",
            "date": b["last_listened_date"]
        })
    recent_activity.sort(key=lambda x: x["date"] or "", reverse=True)
    
    # Get current active book
    current_book = in_progress[0] if in_progress else (books[0] if books else None)
    
    return {
        "books_uploaded": books_uploaded,
        "books_completed": books_completed,
        "listening_hours": listening_hours,
        "current_book": current_book,
        "recent_activity": recent_activity[:4]
    }
