import time
from datetime import datetime
from typing import List, Dict, Any, Optional
import uuid

# SQLite imports
from sqlalchemy import create_engine, Column, String, Integer, Float, DateTime, Text, ForeignKey, Table
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker, relationship

from app import config

# Initialize SQLite structures
Base = declarative_base()

class UserDB(Base):
    __tablename__ = "users"
    id = Column(String(50), primary_key=True)
    email = Column(String(100), unique=True, index=True)
    password_hash = Column(String(255))
    full_name = Column(String(100))
    created_at = Column(DateTime, default=datetime.utcnow)

class BookDB(Base):
    __tablename__ = "books"
    id = Column(String(50), primary_key=True)
    user_id = Column(String(50), index=True)
    title = Column(String(255))
    author = Column(String(255))
    upload_date = Column(DateTime, default=datetime.utcnow)
    last_listened_date = Column(DateTime, nullable=True)
    listening_progress = Column(Float, default=0.0)
    file_path = Column(String(555))
    cover_image = Column(Text, nullable=True)  # Base64 string or URL

class ChapterDB(Base):
    __tablename__ = "chapters"
    id = Column(String(50), primary_key=True)
    book_id = Column(String(50), ForeignKey("books.id", ondelete="CASCADE"), index=True)
    chapter_number = Column(Integer)
    title = Column(String(255))
    start_page = Column(Integer)
    end_page = Column(Integer)
    content = Column(Text)
    word_count = Column(Integer)

class ProgressDB(Base):
    __tablename__ = "progress"
    id = Column(String(50), primary_key=True)
    user_id = Column(String(50), index=True)
    book_id = Column(String(50), index=True)
    current_chapter_id = Column(String(50), nullable=True)
    current_paragraph_index = Column(Integer, default=0)
    current_sentence_index = Column(Integer, default=0)
    audio_timestamp = Column(Float, default=0.0)
    updated_at = Column(DateTime, default=datetime.utcnow)

class SummaryDB(Base):
    __tablename__ = "summaries"
    id = Column(String(50), primary_key=True)
    book_id = Column(String(50), index=True)
    chapter_id = Column(String(50), nullable=True)  # Null if whole book summary
    summary_type = Column(String(50))  # "30s", "2m", "detailed"
    summary_text = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow)

class EmbeddingDB(Base):
    __tablename__ = "embeddings"
    id = Column(String(50), primary_key=True)
    book_id = Column(String(50), ForeignKey("books.id", ondelete="CASCADE"), index=True)
    chapter_id = Column(String(50), index=True)
    paragraph_index = Column(Integer)
    text = Column(Text)
    embedding_json = Column(Text)  # JSON serialized float list

# SQLite setup
engine = create_engine(config.SQLITE_URL, connect_args={"check_same_thread": False} if "sqlite" in config.SQLITE_URL else {})
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

def init_db():
    if config.DB_MODE == "local":
        Base.metadata.create_all(bind=engine)
    elif config.DB_MODE == "firebase":
        # Initialize Firebase Admin if credential path is provided
        import firebase_admin
        from firebase_admin import credentials, firestore
        if not firebase_admin._apps:
            if config.FIREBASE_CRED_PATH:
                cred = credentials.Certificate(config.FIREBASE_CRED_PATH)
                firebase_admin.initialize_app(cred)
            else:
                # Fallback to local credential automatic discovery or application default credentials
                try:
                    firebase_admin.initialize_app()
                except Exception as e:
                    print(f"Warning: Firebase credentials not found. Defaulting to Local mode. Error: {e}")
                    config.DB_MODE = "local"
                    Base.metadata.create_all(bind=engine)

# Database helper wrappers
def get_sqlite_session():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

def get_firestore_client():
    if config.DB_MODE == "firebase":
        from firebase_admin import firestore
        return firestore.client()
    return None

# Unified DB CRUD Functions

# --- User operations ---
def save_user(user_data: Dict[str, Any]) -> Dict[str, Any]:
    if config.DB_MODE == "firebase":
        db = get_firestore_client()
        db.collection("users").document(user_data["id"]).set(user_data)
        return user_data
    else:
        session = SessionLocal()
        user = UserDB(
            id=user_data["id"],
            email=user_data["email"],
            password_hash=user_data.get("password_hash"),
            full_name=user_data.get("full_name", ""),
            created_at=datetime.utcnow()
        )
        session.merge(user)
        session.commit()
        session.close()
        return user_data

def get_user_by_email(email: str) -> Optional[Dict[str, Any]]:
    if config.DB_MODE == "firebase":
        db = get_firestore_client()
        docs = db.collection("users").where("email", "==", email).limit(1).stream()
        for doc in docs:
            return doc.to_dict()
        return None
    else:
        session = SessionLocal()
        user = session.query(UserDB).filter(UserDB.email == email).first()
        if not user:
            session.close()
            return None
        res = {
            "id": user.id,
            "email": user.email,
            "password_hash": user.password_hash,
            "full_name": user.full_name,
            "created_at": user.created_at.isoformat()
        }
        session.close()
        return res

def get_user_by_id(user_id: str) -> Optional[Dict[str, Any]]:
    if config.DB_MODE == "firebase":
        db = get_firestore_client()
        doc = db.collection("users").document(user_id).get()
        return doc.to_dict() if doc.exists else None
    else:
        session = SessionLocal()
        user = session.query(UserDB).filter(UserDB.id == user_id).first()
        if not user:
            session.close()
            return None
        res = {
            "id": user.id,
            "email": user.email,
            "full_name": user.full_name,
            "created_at": user.created_at.isoformat()
        }
        session.close()
        return res

# --- Book operations ---
def save_book(book_data: Dict[str, Any]) -> Dict[str, Any]:
    if "id" not in book_data:
        book_data["id"] = str(uuid.uuid4())
    if "upload_date" not in book_data:
        book_data["upload_date"] = datetime.utcnow().isoformat()
    
    if config.DB_MODE == "firebase":
        db = get_firestore_client()
        # Clean datetime objects for firestore
        data = book_data.copy()
        db.collection("books").document(data["id"]).set(data)
        return data
    else:
        session = SessionLocal()
        book = BookDB(
            id=book_data["id"],
            user_id=book_data["user_id"],
            title=book_data["title"],
            author=book_data.get("author", "Unknown"),
            upload_date=datetime.fromisoformat(book_data["upload_date"]) if isinstance(book_data["upload_date"], str) else book_data["upload_date"],
            last_listened_date=datetime.fromisoformat(book_data["last_listened_date"]) if book_data.get("last_listened_date") else None,
            listening_progress=book_data.get("listening_progress", 0.0),
            file_path=book_data["file_path"],
            cover_image=book_data.get("cover_image")
        )
        session.merge(book)
        session.commit()
        session.close()
        return book_data

def get_book(book_id: str) -> Optional[Dict[str, Any]]:
    if config.DB_MODE == "firebase":
        db = get_firestore_client()
        doc = db.collection("books").document(book_id).get()
        return doc.to_dict() if doc.exists else None
    else:
        session = SessionLocal()
        book = session.query(BookDB).filter(BookDB.id == book_id).first()
        if not book:
            session.close()
            return None
        res = {
            "id": book.id,
            "user_id": book.user_id,
            "title": book.title,
            "author": book.author,
            "upload_date": book.upload_date.isoformat(),
            "last_listened_date": book.last_listened_date.isoformat() if book.last_listened_date else None,
            "listening_progress": book.listening_progress,
            "file_path": book.file_path,
            "cover_image": book.cover_image
        }
        session.close()
        return res

def list_books(user_id: str) -> List[Dict[str, Any]]:
    if config.DB_MODE == "firebase":
        db = get_firestore_client()
        docs = db.collection("books").where("user_id", "==", user_id).stream()
        return [doc.to_dict() for doc in docs]
    else:
        session = SessionLocal()
        books = session.query(BookDB).filter(BookDB.user_id == user_id).order_by(BookDB.upload_date.desc()).all()
        res = []
        for book in books:
            res.append({
                "id": book.id,
                "user_id": book.user_id,
                "title": book.title,
                "author": book.author,
                "upload_date": book.upload_date.isoformat(),
                "last_listened_date": book.last_listened_date.isoformat() if book.last_listened_date else None,
                "listening_progress": book.listening_progress,
                "file_path": book.file_path,
                "cover_image": book.cover_image
            })
        session.close()
        return res

def delete_book(book_id: str) -> bool:
    if config.DB_MODE == "firebase":
        db = get_firestore_client()
        # Delete chapters, summaries, embeddings too in production-ready flow
        # For simple firestore, we delete the book document
        db.collection("books").document(book_id).delete()
        
        # Helper to delete subcollections/related docs
        chapters = db.collection("chapters").where("book_id", "==", book_id).stream()
        for doc in chapters:
            doc.reference.delete()
        embeddings = db.collection("embeddings").where("book_id", "==", book_id).stream()
        for doc in embeddings:
            doc.reference.delete()
        summaries = db.collection("summaries").where("book_id", "==", book_id).stream()
        for doc in summaries:
            doc.reference.delete()
        progress = db.collection("progress").where("book_id", "==", book_id).stream()
        for doc in progress:
            doc.reference.delete()
        return True
    else:
        session = SessionLocal()
        book = session.query(BookDB).filter(BookDB.id == book_id).first()
        if not book:
            session.close()
            return False
        
        # Cascade delete is handled by database ondelete="CASCADE" for SQLite
        # Let's clean up dependencies explicitly to be safe
        session.query(ChapterDB).filter(ChapterDB.book_id == book_id).delete()
        session.query(EmbeddingDB).filter(EmbeddingDB.book_id == book_id).delete()
        session.query(SummaryDB).filter(SummaryDB.book_id == book_id).delete()
        session.query(ProgressDB).filter(ProgressDB.book_id == book_id).delete()
        
        session.delete(book)
        session.commit()
        session.close()
        return True

# --- Chapter operations ---
def save_chapters(chapters_data: List[Dict[str, Any]]):
    if not chapters_data:
        return
    
    if config.DB_MODE == "firebase":
        db = get_firestore_client()
        batch = db.batch()
        for ch in chapters_data:
            if "id" not in ch:
                ch["id"] = str(uuid.uuid4())
            doc_ref = db.collection("chapters").document(ch["id"])
            batch.set(doc_ref, ch)
        batch.commit()
    else:
        session = SessionLocal()
        for ch in chapters_data:
            ch_id = ch.get("id") or str(uuid.uuid4())
            chapter = ChapterDB(
                id=ch_id,
                book_id=ch["book_id"],
                chapter_number=ch["chapter_number"],
                title=ch["title"],
                start_page=ch["start_page"],
                end_page=ch["end_page"],
                content=ch["content"],
                word_count=ch.get("word_count", len(ch["content"].split()))
            )
            session.merge(chapter)
        session.commit()
        session.close()

def get_chapters(book_id: str) -> List[Dict[str, Any]]:
    if config.DB_MODE == "firebase":
        db = get_firestore_client()
        docs = db.collection("chapters").where("book_id", "==", book_id).order_by("chapter_number").stream()
        return [doc.to_dict() for doc in docs]
    else:
        session = SessionLocal()
        chapters = session.query(ChapterDB).filter(ChapterDB.book_id == book_id).order_by(ChapterDB.chapter_number.asc()).all()
        res = []
        for ch in chapters:
            res.append({
                "id": ch.id,
                "book_id": ch.book_id,
                "chapter_number": ch.chapter_number,
                "title": ch.title,
                "start_page": ch.start_page,
                "end_page": ch.end_page,
                "content": ch.content,
                "word_count": ch.word_count
            })
        session.close()
        return res

# --- Listening Progress Operations ---
def save_progress(progress_data: Dict[str, Any]) -> Dict[str, Any]:
    user_id = progress_data["user_id"]
    book_id = progress_data["book_id"]
    progress_id = f"{user_id}_{book_id}"
    progress_data["id"] = progress_id
    progress_data["updated_at"] = datetime.utcnow().isoformat()
    
    if config.DB_MODE == "firebase":
        db = get_firestore_client()
        db.collection("progress").document(progress_id).set(progress_data)
        
        # Update progress percent and last listened date in main book record
        if "listening_progress" in progress_data:
            book_ref = db.collection("books").document(book_id)
            book_ref.update({
                "listening_progress": progress_data["listening_progress"],
                "last_listened_date": progress_data["updated_at"]
            })
        return progress_data
    else:
        session = SessionLocal()
        progress = ProgressDB(
            id=progress_id,
            user_id=user_id,
            book_id=book_id,
            current_chapter_id=progress_data.get("current_chapter_id"),
            current_paragraph_index=progress_data.get("current_paragraph_index", 0),
            current_sentence_index=progress_data.get("current_sentence_index", 0),
            audio_timestamp=progress_data.get("audio_timestamp", 0.0),
            updated_at=datetime.utcnow()
        )
        session.merge(progress)
        
        # Update main book progress & timestamp
        book = session.query(BookDB).filter(BookDB.id == book_id).first()
        if book:
            book.last_listened_date = datetime.utcnow()
            if "listening_progress" in progress_data:
                book.listening_progress = progress_data["listening_progress"]
        
        session.commit()
        session.close()
        return progress_data

def get_progress(user_id: str, book_id: str) -> Optional[Dict[str, Any]]:
    progress_id = f"{user_id}_{book_id}"
    if config.DB_MODE == "firebase":
        db = get_firestore_client()
        doc = db.collection("progress").document(progress_id).get()
        return doc.to_dict() if doc.exists else None
    else:
        session = SessionLocal()
        progress = session.query(ProgressDB).filter(ProgressDB.id == progress_id).first()
        if not progress:
            session.close()
            return None
        res = {
            "id": progress.id,
            "user_id": progress.user_id,
            "book_id": progress.book_id,
            "current_chapter_id": progress.current_chapter_id,
            "current_paragraph_index": progress.current_paragraph_index,
            "current_sentence_index": progress.current_sentence_index,
            "audio_timestamp": progress.audio_timestamp,
            "updated_at": progress.updated_at.isoformat()
        }
        session.close()
        return res

# --- Summary operations ---
def save_summary(summary_data: Dict[str, Any]) -> Dict[str, Any]:
    if "id" not in summary_data:
        summary_data["id"] = str(uuid.uuid4())
    if "created_at" not in summary_data:
        summary_data["created_at"] = datetime.utcnow().isoformat()
        
    if config.DB_MODE == "firebase":
        db = get_firestore_client()
        db.collection("summaries").document(summary_data["id"]).set(summary_data)
        return summary_data
    else:
        session = SessionLocal()
        summary = SummaryDB(
            id=summary_data["id"],
            book_id=summary_data["book_id"],
            chapter_id=summary_data.get("chapter_id"),
            summary_type=summary_data["summary_type"],
            summary_text=summary_data["summary_text"],
            created_at=datetime.fromisoformat(summary_data["created_at"]) if isinstance(summary_data["created_at"], str) else summary_data["created_at"]
        )
        session.merge(summary)
        session.commit()
        session.close()
        return summary_data

def get_summary(book_id: str, chapter_id: Optional[str], summary_type: str) -> Optional[Dict[str, Any]]:
    if config.DB_MODE == "firebase":
        db = get_firestore_client()
        query = db.collection("summaries")\
            .where("book_id", "==", book_id)\
            .where("chapter_id", "==", chapter_id)\
            .where("summary_type", "==", summary_type)\
            .limit(1)
        docs = query.stream()
        for doc in docs:
            return doc.to_dict()
        return None
    else:
        session = SessionLocal()
        query = session.query(SummaryDB).filter(
            SummaryDB.book_id == book_id,
            SummaryDB.chapter_id == chapter_id,
            SummaryDB.summary_type == summary_type
        )
        summary = query.first()
        if not summary:
            session.close()
            return None
        res = {
            "id": summary.id,
            "book_id": summary.book_id,
            "chapter_id": summary.chapter_id,
            "summary_type": summary.summary_type,
            "summary_text": summary.summary_text,
            "created_at": summary.created_at.isoformat()
        }
        session.close()
        return res

# --- RAG Embeddings Operations ---
def save_embeddings(embeddings_list: List[Dict[str, Any]]):
    if not embeddings_list:
        return
    
    if config.DB_MODE == "firebase":
        db = get_firestore_client()
        batch = db.batch()
        for emb in embeddings_list:
            if "id" not in emb:
                emb["id"] = str(uuid.uuid4())
            doc_ref = db.collection("embeddings").document(emb["id"])
            batch.set(doc_ref, emb)
        batch.commit()
    else:
        import json
        session = SessionLocal()
        for emb in embeddings_list:
            emb_id = emb.get("id") or str(uuid.uuid4())
            db_emb = EmbeddingDB(
                id=emb_id,
                book_id=emb["book_id"],
                chapter_id=emb["chapter_id"],
                paragraph_index=emb["paragraph_index"],
                text=emb["text"],
                embedding_json=json.dumps(emb["embedding"])
            )
            session.merge(db_emb)
        session.commit()
        session.close()

def get_embeddings_for_book(book_id: str) -> List[Dict[str, Any]]:
    if config.DB_MODE == "firebase":
        db = get_firestore_client()
        docs = db.collection("embeddings").where("book_id", "==", book_id).stream()
        return [doc.to_dict() for doc in docs]
    else:
        import json
        session = SessionLocal()
        embs = session.query(EmbeddingDB).filter(EmbeddingDB.book_id == book_id).all()
        res = []
        for emb in embs:
            res.append({
                "id": emb.id,
                "book_id": emb.book_id,
                "chapter_id": emb.chapter_id,
                "paragraph_index": emb.paragraph_index,
                "text": emb.text,
                "embedding": json.loads(emb.embedding_json)
            })
        session.close()
        return res
