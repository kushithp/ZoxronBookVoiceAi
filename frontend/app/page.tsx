"use client";

import Link from "next/link";
import { BookOpen, Mic, RefreshCw, Bookmark, Sparkles, HelpCircle } from "lucide-react";
import { useAuth } from "./context/AuthContext";

export default function Home() {
  const { user, logout } = useAuth();

  return (
    <div className="flex-1 flex flex-col bg-background text-foreground">
      {/* Header Navigation */}
      <header className="border-b border-border glass sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-accent text-white p-2 rounded-lg flex items-center justify-center">
              <Mic className="h-5 w-5" />
            </div>
            <span className="text-xl font-bold tracking-tight text-white flex items-center gap-1.5">
              BookVoice <span className="text-accent text-xs bg-accent/15 px-2 py-0.5 rounded-full font-medium">AI</span>
            </span>
          </div>

          <nav className="flex items-center gap-4">
            {user ? (
              <>
                <Link
                  href="/dashboard"
                  className="text-sm font-medium text-muted-light hover:text-white transition-colors"
                >
                  Dashboard
                </Link>
                <Link
                  href="/library"
                  className="text-sm font-medium text-muted-light hover:text-white transition-colors"
                >
                  Library
                </Link>
                <button
                  onClick={logout}
                  className="text-sm font-medium text-muted-light hover:text-white transition-colors cursor-pointer"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="text-sm font-medium text-muted-light hover:text-white transition-colors"
                >
                  Login
                </Link>
                <Link
                  href="/signup"
                  className="px-4 py-2 text-sm font-semibold rounded-lg gradient-btn text-white"
                >
                  Get Started
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1">
        <section className="relative overflow-hidden pt-20 pb-16 sm:pt-24 sm:pb-20 lg:pt-32 lg:pb-28">
          {/* Neon Background Glows */}
          <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-accent/10 rounded-full blur-[120px] pointer-events-none" />
          <div className="absolute top-1/3 left-1/4 w-[300px] h-[300px] bg-accent-secondary/5 rounded-full blur-[90px] pointer-events-none" />

          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 text-center">
            <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight max-w-4xl mx-auto leading-none text-white">
              Listen to your books with <br />
              <span className="gradient-text">Premium AI Voices</span>
            </h1>
            <p className="mt-6 text-lg sm:text-xl text-muted-light max-w-2xl mx-auto font-light leading-relaxed">
              Transform standard PDFs into beautifully structured audiobooks. Intelligently parses chapters, syncs text line-by-line, and resumes exactly where you stopped.
            </p>

            <div className="mt-10 flex flex-wrap justify-center gap-4">
              {user ? (
                <Link
                  href="/dashboard"
                  className="px-8 py-4 text-base font-semibold rounded-xl gradient-btn text-white shadow-lg"
                >
                  Go to Dashboard
                </Link>
              ) : (
                <>
                  <Link
                    href="/signup"
                    className="px-8 py-4 text-base font-semibold rounded-xl gradient-btn text-white shadow-lg"
                  >
                    Start Listening Free
                  </Link>
                  <Link
                    href="/login"
                    className="px-8 py-4 text-base font-semibold rounded-xl bg-card border border-border text-white hover:bg-zinc-800 transition-colors"
                  >
                    Login to Account
                  </Link>
                </>
              )}
            </div>
          </div>
        </section>

        {/* Feature Grid Section */}
        <section className="py-20 bg-black/40 border-t border-border">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-3xl mx-auto mb-16">
              <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
                Everything you need for smart reading
              </h2>
              <p className="mt-4 text-muted-light">
                Built for active listeners, student researchers, and book lovers who want to consume literature on the go.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {/* Feature 1 */}
              <div className="p-8 rounded-2xl bg-card border border-border hover:border-zinc-700 transition-all flex flex-col gap-4 group">
                <div className="bg-accent/10 text-accent p-3 rounded-xl w-12 h-12 flex items-center justify-center group-hover:bg-accent group-hover:text-white transition-all">
                  <BookOpen className="h-6 w-6" />
                </div>
                <h3 className="text-xl font-semibold text-white">Upload PDF Books</h3>
                <p className="text-muted-light text-sm leading-relaxed">
                  Simply drop your PDF files into your library. The system extracts texts and creates cover graphics from the cover pages automatically.
                </p>
              </div>

              {/* Feature 2 */}
              <div className="p-8 rounded-2xl bg-card border border-border hover:border-zinc-700 transition-all flex flex-col gap-4 group">
                <div className="bg-accent/10 text-accent p-3 rounded-xl w-12 h-12 flex items-center justify-center group-hover:bg-accent group-hover:text-white transition-all">
                  <Mic className="h-6 w-6" />
                </div>
                <h3 className="text-xl font-semibold text-white">Piper Neural TTS</h3>
                <p className="text-muted-light text-sm leading-relaxed">
                  Convert page text to speech dynamically on-demand. Choose between Narrators, Professional read, Calm, or Energetic voice models.
                </p>
              </div>

              {/* Feature 3 */}
              <div className="p-8 rounded-2xl bg-card border border-border hover:border-zinc-700 transition-all flex flex-col gap-4 group">
                <div className="bg-accent/10 text-accent p-3 rounded-xl w-12 h-12 flex items-center justify-center group-hover:bg-accent group-hover:text-white transition-all">
                  <RefreshCw className="h-6 w-6" />
                </div>
                <h3 className="text-xl font-semibold text-white">Smart Chapter Detection</h3>
                <p className="text-muted-light text-sm leading-relaxed">
                  Automatic layout analysis detects Table of Contents, chapter structures, and page ranges. Jump to any section via the interactive sidebar.
                </p>
              </div>

              {/* Feature 4 */}
              <div className="p-8 rounded-2xl bg-card border border-border hover:border-zinc-700 transition-all flex flex-col gap-4 group">
                <div className="bg-accent/10 text-accent p-3 rounded-xl w-12 h-12 flex items-center justify-center group-hover:bg-accent group-hover:text-white transition-all">
                  <Bookmark className="h-6 w-6" />
                </div>
                <h3 className="text-xl font-semibold text-white">Smart Resume System</h3>
                <p className="text-muted-light text-sm leading-relaxed">
                  Progress is saved automatically every few seconds. When you return, resume exactly from the sentence where playback stopped.
                </p>
              </div>

              {/* Feature 5 */}
              <div className="p-8 rounded-2xl bg-card border border-border hover:border-zinc-700 transition-all flex flex-col gap-4 group">
                <div className="bg-accent/10 text-accent p-3 rounded-xl w-12 h-12 flex items-center justify-center group-hover:bg-accent group-hover:text-white transition-all">
                  <Sparkles className="h-6 w-6" />
                </div>
                <h3 className="text-xl font-semibold text-white">AI Book Summaries</h3>
                <p className="text-muted-light text-sm leading-relaxed">
                  Need a refresher? Generate a 30-second summary, a 2-minute overview, or a detailed review of entire books or single chapters using Ollama.
                </p>
              </div>

              {/* Feature 6 */}
              <div className="p-8 rounded-2xl bg-card border border-border hover:border-zinc-700 transition-all flex flex-col gap-4 group">
                <div className="bg-accent/10 text-accent p-3 rounded-xl w-12 h-12 flex items-center justify-center group-hover:bg-accent group-hover:text-white transition-all">
                  <HelpCircle className="h-6 w-6" />
                </div>
                <h3 className="text-xl font-semibold text-white">Ask Book Questions</h3>
                <p className="text-muted-light text-sm leading-relaxed">
                  Interactive Q&A chat runs local RAG semantic search. Query characters, plot points, or themes, receiving answers backed directly by sources.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border py-8 bg-zinc-950">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold tracking-tight text-white">
              BookVoice AI
            </span>
            <span className="text-muted text-xs">© 2026. All rights reserved.</span>
          </div>
          <div className="flex items-center gap-6">
            <span className="text-xs text-muted-light hover:text-white transition-colors cursor-pointer">Terms</span>
            <span className="text-xs text-muted-light hover:text-white transition-colors cursor-pointer">Privacy Policy</span>
            <span className="text-xs text-muted-light hover:text-white transition-colors cursor-pointer">Help Center</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
