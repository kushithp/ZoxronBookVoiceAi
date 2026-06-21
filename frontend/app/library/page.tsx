"use client";

import React, { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { BookOpen, Search, Upload, Edit, Trash2, X, Plus, AlertCircle, CheckCircle2 } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import Sidebar from "../components/Sidebar";

interface Book {
  id: string;
  title: string;
  author: string;
  upload_date: string;
  listening_progress: number;
  cover_image: string | null;
}

export default function Library() {
  const { apiFetch } = useAuth();
  const [books, setBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  
  // Upload State
  const [uploadOpen, setUploadOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadStep, setUploadStep] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Edit / Delete State
  const [editingBook, setEditingBook] = useState<Book | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editAuthor, setEditAuthor] = useState("");
  
  const [deletingBook, setDeletingBook] = useState<Book | null>(null);

  const fetchBooks = async () => {
    try {
      const res = await apiFetch("/api/books");
      if (res.ok) {
        const data = await res.json();
        setBooks(data);
      }
    } catch (err) {
      console.error("Error loading library books", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBooks();
  }, []);

  // Filter books by search
  const filteredBooks = books.filter(
    (b) =>
      b.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      b.author.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Upload Logic
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (!file.name.endsWith(".pdf")) {
        alert("Please select a PDF file.");
        return;
      }
      setSelectedFile(file);
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) return;

    setUploading(true);
    setUploadStep("1. Transferring PDF to server...");

    const formData = new FormData();
    formData.append("file", selectedFile);

    try {
      setUploadStep("2. PyMuPDF extracting page texts...");
      // Introduce brief visual pauses for progress clarity
      await new Promise(r => setTimeout(r, 700));
      setUploadStep("3. Detecting chapters and creating audio cover...");
      
      const res = await apiFetch("/api/books/upload", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.detail || "Upload failed");
      }

      setUploadStep("4. Building vector embeddings in background... Done!");
      await new Promise(r => setTimeout(r, 800));

      setUploadOpen(false);
      setSelectedFile(null);
      fetchBooks();
    } catch (err) {
      console.error(err);
      alert(err instanceof Error ? err.message : "Failed to upload book");
    } finally {
      setUploading(false);
      setUploadStep("");
    }
  };

  // Edit Logic
  const handleEditOpen = (book: Book) => {
    setEditingBook(book);
    setEditTitle(book.title);
    setEditAuthor(book.author);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBook || !editTitle.trim()) return;

    try {
      const res = await apiFetch(`/api/books/${editingBook.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: editTitle, author: editAuthor }),
      });

      if (res.ok) {
        setEditingBook(null);
        fetchBooks();
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Delete Logic
  const handleDeleteConfirm = async () => {
    if (!deletingBook) return;

    try {
      const res = await apiFetch(`/api/books/${deletingBook.id}`, {
        method: "DELETE",
      });

      if (res.ok) {
        setDeletingBook(null);
        fetchBooks();
      }
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="flex-1 flex flex-col md:flex-row min-h-screen bg-background">
      <Sidebar />

      {/* Main Content */}
      <main className="flex-1 p-6 md:p-8 overflow-y-auto max-w-7xl mx-auto w-full">
        {/* Title and Controls Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-extrabold text-white">Book Library</h1>
            <p className="text-muted-light mt-1.5 font-light">Explore, manage, and listen to your uploaded literature.</p>
          </div>

          <button
            onClick={() => setUploadOpen(true)}
            className="px-4 py-2.5 rounded-lg text-sm font-semibold text-white gradient-btn flex items-center gap-2 cursor-pointer shadow-md self-start sm:self-auto"
          >
            <Plus className="h-4 w-4" />
            Upload PDF Book
          </button>
        </div>

        {/* Search Filter Bar */}
        <div className="relative mb-8 max-w-md">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-muted">
            <Search className="h-4 w-4" />
          </div>
          <input
            type="text"
            placeholder="Search by book title or author..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="bg-card border border-border text-white placeholder-muted block w-full pl-10 pr-4 py-2.5 rounded-xl text-sm focus:outline-none focus:border-accent transition-colors"
          />
        </div>

        {loading ? (
          <div className="flex items-center justify-center h-64">
            <div className="w-8 h-8 border-4 border-accent border-t-transparent rounded-full animate-spin" />
          </div>
        ) : filteredBooks.length > 0 ? (
          /* Book Cards Grid */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {filteredBooks.map((book) => (
              <div
                key={book.id}
                className="bg-card border border-border rounded-2xl overflow-hidden flex flex-col group hover:border-zinc-700 transition-all shadow-lg"
              >
                {/* Book Cover Image */}
                <Link href={`/player/${book.id}`} className="relative aspect-[2/3] w-full block bg-zinc-800 border-b border-border overflow-hidden">
                  {book.cover_image ? (
                    <img
                      src={book.cover_image}
                      alt={book.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-muted">
                      <BookOpen className="h-12 w-12" />
                    </div>
                  )}

                  {/* Hover overlay indicator */}
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <span className="px-4 py-2 text-xs font-bold bg-accent rounded-full text-white flex items-center gap-1.5 shadow-md">
                      Open Player
                    </span>
                  </div>
                </Link>

                {/* Metadata content */}
                <div className="p-4 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-white leading-tight truncate" title={book.title}>
                      {book.title}
                    </h3>
                    <p className="text-xs text-muted-light mt-1 truncate">{book.author}</p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-border/60">
                    {/* Progress slider bar */}
                    <div className="flex items-center justify-between text-[10px] text-muted font-medium mb-1">
                      <span>Listened</span>
                      <span>{Math.round(book.listening_progress)}%</span>
                    </div>
                    <div className="w-full bg-zinc-800 h-1.5 rounded-full overflow-hidden">
                      <div
                        className="bg-accent h-full rounded-full"
                        style={{ width: `${book.listening_progress}%` }}
                      />
                    </div>

                    {/* Manage Card Action buttons */}
                    <div className="flex items-center justify-end gap-2 mt-4 pt-2">
                      <button
                        onClick={() => handleEditOpen(book)}
                        className="p-1.5 text-muted hover:text-white rounded hover:bg-zinc-800 transition-colors cursor-pointer"
                        title="Rename Book"
                      >
                        <Edit className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => setDeletingBook(book)}
                        className="p-1.5 text-muted hover:text-red-400 rounded hover:bg-zinc-800 transition-colors cursor-pointer"
                        title="Delete Book"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          /* Empty Search results state */
          <div className="text-center py-20 bg-card border border-border rounded-3xl max-w-md mx-auto">
            <BookOpen className="h-10 w-10 text-muted mx-auto mb-4" />
            <h3 className="text-white font-bold">No books found</h3>
            <p className="text-muted-light text-sm mt-1">Try checking for typos or upload a new PDF.</p>
          </div>
        )}

        {/* --- MODAL 1: UPLOAD BOOK --- */}
        {uploadOpen && (
          <div className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
            <div className="bg-card border border-border rounded-2xl w-full max-w-md overflow-hidden relative shadow-2xl">
              <div className="p-6 border-b border-border flex items-center justify-between">
                <h3 className="text-lg font-bold text-white">Upload Audiobook PDF</h3>
                <button
                  onClick={() => !uploading && setUploadOpen(false)}
                  className="text-muted hover:text-white cursor-pointer"
                  disabled={uploading}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleUploadSubmit} className="p-6 space-y-6">
                {!uploading ? (
                  <>
                    <div
                      onClick={() => fileInputRef.current?.click()}
                      className="border-2 border-dashed border-border hover:border-zinc-600 rounded-xl p-8 text-center cursor-pointer hover:bg-zinc-800/20 transition-all flex flex-col items-center justify-center gap-2"
                    >
                      <Upload className="h-8 w-8 text-muted" />
                      <span className="text-sm font-semibold text-white">
                        {selectedFile ? selectedFile.name : "Select PDF Document"}
                      </span>
                      <span className="text-xs text-muted">Supports file format .pdf</span>
                      <input
                        type="file"
                        ref={fileInputRef}
                        onChange={handleFileChange}
                        accept=".pdf"
                        className="hidden"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={!selectedFile}
                      className="w-full py-2.5 rounded-lg text-sm font-bold text-white gradient-btn shadow-md disabled:opacity-50 cursor-pointer"
                    >
                      Process & Add Book
                    </button>
                  </>
                ) : (
                  /* Processing details loader overlay */
                  <div className="py-6 flex flex-col items-center justify-center text-center gap-4">
                    <div className="w-10 h-10 border-4 border-accent border-t-transparent rounded-full animate-spin" />
                    <div>
                      <h4 className="text-sm font-semibold text-white">Parsing Book PDF</h4>
                      <p className="text-xs text-muted-light mt-1.5 font-light">{uploadStep}</p>
                    </div>
                  </div>
                )}
              </form>
            </div>
          </div>
        )}

        {/* --- MODAL 2: RENAME BOOK --- */}
        {editingBook && (
          <div className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
            <div className="bg-card border border-border rounded-2xl w-full max-w-md overflow-hidden relative shadow-2xl">
              <div className="p-6 border-b border-border flex items-center justify-between">
                <h3 className="text-lg font-bold text-white">Rename Book Info</h3>
                <button onClick={() => setEditingBook(null)} className="text-muted hover:text-white cursor-pointer">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleEditSubmit} className="p-6 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-muted uppercase tracking-wider mb-1">Book Title</label>
                  <input
                    type="text"
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="bg-background border border-border text-white block w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:border-accent"
                  />
                </div>
                
                <div>
                  <label className="block text-xs font-semibold text-muted uppercase tracking-wider mb-1">Author</label>
                  <input
                    type="text"
                    value={editAuthor}
                    onChange={(e) => setEditAuthor(e.target.value)}
                    className="bg-background border border-border text-white block w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:border-accent"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 mt-2 rounded-lg text-sm font-bold text-white gradient-btn shadow-md cursor-pointer"
                >
                  Save Changes
                </button>
              </form>
            </div>
          </div>
        )}

        {/* --- MODAL 3: DELETE CONFIRMATION --- */}
        {deletingBook && (
          <div className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
            <div className="bg-card border border-border rounded-2xl w-full max-w-sm overflow-hidden relative shadow-2xl">
              <div className="p-6 text-center space-y-4">
                <div className="p-3 bg-red-500/10 text-red-400 rounded-full w-12 h-12 flex items-center justify-center mx-auto">
                  <AlertCircle className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">Delete Book</h3>
                  <p className="text-xs text-muted-light mt-1 font-light leading-relaxed">
                    Are you sure you want to delete <span className="font-semibold text-white">"{deletingBook.title}"</span>? This will wipe the audio cache, chapter outlines, and progress bookmarks permanently.
                  </p>
                </div>
              </div>

              <div className="px-6 pb-6 flex gap-3">
                <button
                  onClick={() => setDeletingBook(null)}
                  className="flex-1 py-2 rounded-lg border border-border text-white text-xs font-semibold hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDeleteConfirm}
                  className="flex-1 py-2 rounded-lg bg-red-500 hover:bg-red-600 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  Delete Book
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
