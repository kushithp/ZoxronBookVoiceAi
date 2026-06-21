"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, Award, Clock, Play, FileUp, ListRestart } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import Sidebar from "../components/Sidebar";

interface DashboardStats {
  books_uploaded: number;
  books_completed: number;
  listening_hours: number;
  current_book: {
    id: string;
    title: string;
    author: string;
    listening_progress: number;
    cover_image: string | null;
    last_listened_date: string | null;
  } | null;
  recent_activity: Array<{
    id: string;
    title: string;
    type: "upload" | "listened";
    date: string | null;
  }>;
}

export default function Dashboard() {
  const { apiFetch, user } = useAuth();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const res = await apiFetch("/api/dashboard");
        if (res.ok) {
          const data = await res.json();
          setStats(data);
        }
      } catch (err) {
        console.error("Failed to load dashboard data", err);
      } finally {
        setLoading(false);
      }
    };
    fetchStats();
  }, []);

  return (
    <div className="flex-1 flex flex-col md:flex-row min-h-screen bg-background">
      {/* Navigation Sidebar */}
      <Sidebar />

      {/* Main Content Area */}
      <main className="flex-1 p-6 md:p-8 overflow-y-auto max-w-7xl mx-auto w-full">
        {/* Welcome Section */}
        <div className="mb-8">
          <h1 className="text-3xl font-extrabold text-white">Welcome back, {user?.full_name || "Reader"}!</h1>
          <p className="text-muted-light mt-1.5 font-light">Here is an overview of your audiobook library and reading stats.</p>
        </div>

        {loading ? (
          <div className="flex items-center justify-center h-64">
            <div className="w-8 h-8 border-4 border-accent border-t-transparent rounded-full animate-spin" />
          </div>
        ) : (
          <div className="space-y-8">
            {/* KPI Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
              {/* Stat 1 */}
              <div className="bg-card border border-border p-6 rounded-2xl flex items-center gap-5">
                <div className="p-4 bg-blue-500/10 text-blue-400 rounded-xl">
                  <BookOpen className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-xs text-muted font-semibold tracking-wider uppercase">Books Uploaded</p>
                  <p className="text-2xl font-black text-white mt-1">{stats?.books_uploaded || 0}</p>
                </div>
              </div>

              {/* Stat 2 */}
              <div className="bg-card border border-border p-6 rounded-2xl flex items-center gap-5">
                <div className="p-4 bg-emerald-500/10 text-emerald-400 rounded-xl">
                  <Award className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-xs text-muted font-semibold tracking-wider uppercase">Books Completed</p>
                  <p className="text-2xl font-black text-white mt-1">{stats?.books_completed || 0}</p>
                </div>
              </div>

              {/* Stat 3 */}
              <div className="bg-card border border-border p-6 rounded-2xl flex items-center gap-5">
                <div className="p-4 bg-accent/10 text-accent rounded-xl">
                  <Clock className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-xs text-muted font-semibold tracking-wider uppercase">Listening Hours</p>
                  <p className="text-2xl font-black text-white mt-1">{stats?.listening_hours || 0.0}h</p>
                </div>
              </div>
            </div>

            {/* Resume Book Widget */}
            {stats?.current_book ? (
              <div className="bg-card border border-border rounded-2xl p-6 relative overflow-hidden group">
                <div className="absolute top-0 right-0 w-64 h-64 bg-accent/5 rounded-full blur-3xl pointer-events-none" />
                
                <div className="flex flex-col sm:flex-row items-center gap-6 relative z-10">
                  {/* Cover */}
                  {stats.current_book.cover_image ? (
                    <img
                      src={stats.current_book.cover_image}
                      alt={stats.current_book.title}
                      className="w-24 h-36 object-cover rounded-lg shadow-md border border-border/60"
                    />
                  ) : (
                    <div className="w-24 h-36 bg-zinc-800 rounded-lg flex items-center justify-center border border-border text-muted">
                      <BookOpen className="h-8 w-8" />
                    </div>
                  )}

                  {/* Book Metadata & Progress */}
                  <div className="flex-1 text-center sm:text-left">
                    <span className="text-[10px] bg-accent/15 text-accent border border-accent/20 px-2 py-0.5 rounded-full font-bold uppercase tracking-wider">
                      Current Playback
                    </span>
                    <h2 className="text-xl font-bold text-white mt-2 leading-snug">{stats.current_book.title}</h2>
                    <p className="text-sm text-muted-light mt-1 font-light">by {stats.current_book.author}</p>

                    <div className="mt-4 max-w-md mx-auto sm:mx-0">
                      <div className="flex items-center justify-between text-xs text-muted-light mb-1.5 font-medium">
                        <span>Progress</span>
                        <span>{Math.round(stats.current_book.listening_progress)}%</span>
                      </div>
                      <div className="w-full bg-zinc-800 h-2 rounded-full overflow-hidden">
                        <div
                          className="bg-accent h-full rounded-full transition-all duration-500"
                          style={{ width: `${stats.current_book.listening_progress}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Play Button */}
                  <Link
                    href={`/player/${stats.current_book.id}`}
                    className="px-6 py-4 rounded-xl text-sm font-bold text-white gradient-btn flex items-center gap-2.5 shadow-lg flex-shrink-0 cursor-pointer"
                  >
                    <Play className="h-4.5 w-4.5 fill-current" />
                    Continue Listening
                  </Link>
                </div>
              </div>
            ) : (
              /* Empty state prompt */
              <div className="bg-card border border-dashed border-border rounded-3xl p-12 text-center flex flex-col items-center justify-center max-w-xl mx-auto mt-6">
                <div className="p-4 bg-zinc-800/50 text-muted rounded-full mb-4">
                  <FileUp className="h-10 w-10" />
                </div>
                <h3 className="text-lg font-bold text-white">No books uploaded yet</h3>
                <p className="text-muted-light mt-2 text-sm max-w-sm font-light leading-relaxed">
                  Upload your first PDF book in the Library. We will extract all text, detect chapters, and build your voice audiobook!
                </p>
                <Link
                  href="/library"
                  className="mt-6 px-5 py-2.5 rounded-lg text-sm font-semibold text-white gradient-btn shadow-md flex items-center gap-2 cursor-pointer"
                >
                  <BookOpen className="h-4 w-4" />
                  Go to Library
                </Link>
              </div>
            )}

            {/* Recent Activity Grid */}
            {stats && stats.recent_activity.length > 0 && (
              <div className="bg-card border border-border rounded-2xl p-6">
                <h3 className="text-lg font-bold text-white mb-4">Recent Activity</h3>
                <div className="divide-y divide-border">
                  {stats.recent_activity.map((activity, idx) => (
                    <div key={idx} className="py-3.5 flex items-center justify-between first:pt-0 last:pb-0">
                      <div className="flex items-center gap-3">
                        <div className={`p-2 rounded-lg ${
                          activity.type === "upload" 
                            ? "bg-blue-500/10 text-blue-400" 
                            : "bg-accent/10 text-accent"
                        }`}>
                          {activity.type === "upload" ? <FileUp className="h-4 w-4" /> : <ListRestart className="h-4 w-4" />}
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-white leading-tight">{activity.title}</p>
                          <p className="text-xs text-muted-light mt-1 font-light">
                            {activity.type === "upload" ? "Uploaded to library" : "Listened to chapters"}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs text-muted font-light">
                        {activity.date ? new Date(activity.date).toLocaleDateString() : ""}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
