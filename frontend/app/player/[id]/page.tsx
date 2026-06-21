"use client";

import React, { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { 
  Play, Pause, RotateCcw, RotateCw, Volume2, SkipForward, SkipBack, 
  ChevronLeft, BookOpen, MessageSquare, Sparkles, Sidebar as SidebarIcon,
  VolumeX, Clock, Moon, ChevronRight
} from "lucide-react";
import { useAuth, BACKEND_URL } from "../../context/AuthContext";

interface Chapter {
  id: string;
  chapter_number: number;
  title: string;
  word_count: number;
}

interface ChapterDetails {
  id: string;
  chapter_number: number;
  title: string;
  paragraphs: Array<{
    index: number;
    text: string;
    sentences: string[];
  }>;
}

export default function Player() {
  const { id } = useParams() as { id: string };
  const router = useRouter();
  const { apiFetch, token } = useAuth();
  
  // Book & Chapter States
  const [bookTitle, setBookTitle] = useState("Loading Book...");
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [activeChapterIndex, setActiveChapterIndex] = useState(0);
  const [chapterDetails, setChapterDetails] = useState<ChapterDetails | null>(null);
  
  // Audio Playback States
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.8);
  const [isMuted, setIsMuted] = useState(false);
  const [speed, setSpeed] = useState(1.0);
  const [voice, setVoice] = useState("narrator_female");
  
  // Highlight states (Character-weighted sentence matching)
  const [activeSentenceIndex, setActiveSentenceIndex] = useState(0);
  const [activeParagraphIndex, setActiveParagraphIndex] = useState(0);
  const sentenceRangesRef = useRef<Array<{ paraIdx: number; sentIdx: number; startPct: number; endPct: number }>>([]);
  
  // Sleep Timer States
  const [sleepTimer, setSleepTimer] = useState<number | null>(null); // minutes
  const [sleepRemaining, setSleepRemaining] = useState<number | null>(null); // seconds
  const sleepIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Tabs states (summaries / Q&A)
  const [activeTab, setActiveTab] = useState<"text" | "summary" | "qa">("text");
  const [summaryLevel, setSummaryLevel] = useState("30s");
  const [summaryText, setSummaryText] = useState("");
  const [summaryLoading, setSummaryLoading] = useState(false);
  
  const [chatQuery, setChatQuery] = useState("");
  const [chatMessages, setChatMessages] = useState<Array<{ sender: "user" | "bot"; text: string; sources?: any[] }>>([]);
  const [chatLoading, setChatLoading] = useState(false);

  // Layout UI state
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [loading, setLoading] = useState(true);

  // Audio Ref
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeSentenceRef = useRef<HTMLSpanElement | null>(null);

  // Load Book Details & Chapters
  useEffect(() => {
    const loadBookData = async () => {
      try {
        const bookRes = await apiFetch(`/api/books/${id}`);
        if (bookRes.ok) {
          const bookData = await bookRes.json();
          setBookTitle(bookData.title);
        }

        const chRes = await apiFetch(`/api/books/${id}/chapters`);
        if (chRes.ok) {
          const chData = await chRes.json();
          setChapters(chData);

          // Get progress to resume
          const progRes = await apiFetch(`/api/books/${id}/progress`);
          if (progRes.ok) {
            const progData = await progRes.json();
            if (progData.current_chapter_id) {
              const resumeIdx = chData.findIndex((c: Chapter) => c.id === progData.current_chapter_id);
              if (resumeIdx !== -1) {
                setActiveChapterIndex(resumeIdx);
                // We will seek after details load
                return;
              }
            }
          }
          // Default start
          if (chData.length > 0) {
            loadChapterDetails(chData[0].id);
          }
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    loadBookData();
  }, [id]);

  // Load Chapter Text details
  const loadChapterDetails = async (chapterId: string, seekTime: number = 0) => {
    setChapterDetails(null);
    try {
      const res = await apiFetch(`/api/books/${id}/chapters/${chapterId}`);
      if (res.ok) {
        const data = await res.json();
        setChapterDetails(data);
        calculateSentenceRanges(data);
        
        // Load Audio URL
        const newAudioUrl = `${BACKEND_URL}/api/books/${id}/chapters/${chapterId}/audio?voice=${voice}&token=${token || ""}`;
        setAudioUrl(newAudioUrl);
        
        // Wait for audio element to bind new URL
        setTimeout(() => {
          if (audioRef.current) {
            audioRef.current.load();
            audioRef.current.playbackRate = speed;
            if (seekTime > 0) {
              audioRef.current.currentTime = seekTime;
            }
          }
        }, 100);
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Switch chapters
  useEffect(() => {
    if (chapters.length > 0 && activeChapterIndex < chapters.length) {
      const targetCh = chapters[activeChapterIndex];
      // Fetch progress check if it's the target chapter
      const fetchChapterProgressAndLoad = async () => {
        let resumeTime = 0;
        try {
          const progRes = await apiFetch(`/api/books/${id}/progress`);
          if (progRes.ok) {
            const progData = await progRes.json();
            if (progData.current_chapter_id === targetCh.id) {
              resumeTime = progData.audio_timestamp || 0;
            }
          }
        } catch (e) {}
        loadChapterDetails(targetCh.id, resumeTime);
      };
      
      fetchChapterProgressAndLoad();
    }
  }, [activeChapterIndex, chapters]);

  // Build character-weighted ratios for sentence highlighting
  const calculateSentenceRanges = (details: ChapterDetails) => {
    let totalChars = 0;
    const items: Array<{ paraIdx: number; sentIdx: number; len: number }> = [];

    details.paragraphs.forEach((p) => {
      p.sentences.forEach((s) => {
        const len = s.length;
        totalChars += len;
        items.push({ paraIdx: p.index, sentIdx: p.sentences.indexOf(s), len });
      });
    });

    let currentSum = 0;
    const ranges = items.map((item) => {
      const startPct = currentSum / totalChars;
      currentSum += item.len;
      const endPct = currentSum / totalChars;
      return {
        paraIdx: item.paraIdx,
        sentIdx: item.sentIdx,
        startPct,
        endPct
      };
    });

    sentenceRangesRef.current = ranges;
  };

  // Sync Highlight when audio timeupdates
  const handleTimeUpdate = () => {
    if (!audioRef.current || sentenceRangesRef.current.length === 0) return;
    const audio = audioRef.current;
    setCurrentTime(audio.currentTime);
    setDuration(audio.duration || 0);

    const ratio = audio.currentTime / (audio.duration || 1);
    
    // Find matching sentence based on current ratio
    const match = sentenceRangesRef.current.find(
      (r) => ratio >= r.startPct && ratio <= r.endPct
    );

    if (match) {
      setActiveParagraphIndex(match.paraIdx);
      setActiveSentenceIndex(match.sentIdx);
      
      // Auto-scroll reader to center the active sentence
      if (activeSentenceRef.current) {
        activeSentenceRef.current.scrollIntoView({
          behavior: "smooth",
          block: "nearest"
        });
      }
    }
  };

  // Periodic Progress Saver (every 5 seconds)
  useEffect(() => {
    const saveProgress = async () => {
      if (!audioRef.current || !chapterDetails || duration <= 0) return;
      
      const percent = ((activeChapterIndex + (currentTime / duration)) / chapters.length) * 100;
      
      try {
        await apiFetch("/api/progress", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            book_id: id,
            current_chapter_id: chapterDetails.id,
            current_paragraph_index: activeParagraphIndex,
            current_sentence_index: activeSentenceIndex,
            audio_timestamp: currentTime,
            listening_progress: Math.min(100.0, Math.max(0.0, percent))
          })
        });
      } catch (err) {
        console.error("Progress save failed", err);
      }
    };

    const interval = setInterval(saveProgress, 5000);
    return () => clearInterval(interval);
  }, [currentTime, duration, chapterDetails, activeChapterIndex]);

  // Handle Play Pause
  const handlePlayPause = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current.play().then(() => {
        setIsPlaying(true);
      }).catch(e => console.error("Playback start blocked", e));
    }
  };

  // Skip / Seek operations
  const handleSkipForward = () => {
    if (audioRef.current && Number.isFinite(audioRef.current.duration)) {
      audioRef.current.currentTime = Math.min(audioRef.current.duration, audioRef.current.currentTime + 30);
    }
  };

  const handleSkipBackward = () => {
    if (audioRef.current && Number.isFinite(audioRef.current.duration)) {
      audioRef.current.currentTime = Math.max(0, audioRef.current.currentTime - 15);
    }
  };

  // Click on sentence to jump to that timestamp
  const handleSentenceClick = (paraIdx: number, sentIdx: number) => {
    if (!audioRef.current || sentenceRangesRef.current.length === 0) return;
    const match = sentenceRangesRef.current.find(
      (r) => r.paraIdx === paraIdx && r.sentIdx === sentIdx
    );

    if (match && audioRef.current.duration) {
      // Seek audio to starting ratio
      const targetTime = match.startPct * audioRef.current.duration;
      audioRef.current.currentTime = targetTime;
      setCurrentTime(targetTime);
      setActiveParagraphIndex(paraIdx);
      setActiveSentenceIndex(sentIdx);
      if (!isPlaying) {
        handlePlayPause();
      }
    }
  };

  // Adjust Speeds
  const handleSpeedChange = (newSpeed: number) => {
    setSpeed(newSpeed);
    if (audioRef.current) {
      audioRef.current.playbackRate = newSpeed;
    }
  };

  // Swapping Voices on-demand
  const handleVoiceChange = async (newVoice: string) => {
    setVoice(newVoice);
    if (!chapterDetails) return;
    
    // Save current time
    const savedTime = currentTime;
    const wasPlaying = isPlaying;
    
    // Set loading indicator
    setAudioUrl(null);
    
    // Re-bind source
    const newAudioUrl = `${BACKEND_URL}/api/books/${id}/chapters/${chapterDetails.id}/audio?voice=${newVoice}&token=${token || ""}`;
    setAudioUrl(newAudioUrl);
    
    setTimeout(() => {
      if (audioRef.current) {
        audioRef.current.load();
        audioRef.current.currentTime = savedTime;
        audioRef.current.playbackRate = speed;
        if (wasPlaying) {
          audioRef.current.play().then(() => setIsPlaying(true));
        }
      }
    }, 200);
  };

  // Sleep Timer Countdown logic
  useEffect(() => {
    if (sleepRemaining !== null && sleepRemaining > 0 && isPlaying) {
      sleepIntervalRef.current = setInterval(() => {
        setSleepRemaining(prev => {
          if (prev !== null && prev <= 1) {
            // Stop playback
            if (audioRef.current) {
              audioRef.current.pause();
              setIsPlaying(false);
            }
            clearInterval(sleepIntervalRef.current!);
            setSleepTimer(null);
            return null;
          }
          return prev !== null ? prev - 1 : null;
        });
      }, 1000);
    } else {
      if (sleepIntervalRef.current) {
        clearInterval(sleepIntervalRef.current);
      }
    }

    return () => {
      if (sleepIntervalRef.current) clearInterval(sleepIntervalRef.current);
    };
  }, [sleepRemaining, isPlaying]);

  const handleSetSleepTimer = (minutes: number) => {
    setSleepTimer(minutes);
    setSleepRemaining(minutes * 60);
  };

  const handleClearSleepTimer = () => {
    setSleepTimer(null);
    setSleepRemaining(null);
    if (sleepIntervalRef.current) clearInterval(sleepIntervalRef.current);
  };

  // AI Summaries loader
  const handleLoadSummary = async () => {
    if (!chapterDetails) return;
    setSummaryLoading(true);
    setSummaryText("");
    try {
      const res = await apiFetch(`/api/books/${id}/summary?chapter_id=${chapterDetails.id}&level=${summaryLevel}`);
      if (res.ok) {
        const data = await res.json();
        setSummaryText(data.summary_text);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setSummaryLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === "summary") {
      handleLoadSummary();
    }
  }, [activeTab, summaryLevel, chapterDetails]);

  // AI Q&A Chat Submit
  const handleChatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatQuery.trim()) return;

    const userMsg = chatQuery;
    setChatQuery("");
    setChatMessages(prev => [...prev, { sender: "user", text: userMsg }]);
    setChatLoading(true);

    try {
      const res = await apiFetch(`/api/books/${id}/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: userMsg })
      });

      if (res.ok) {
        const data = await res.json();
        setChatMessages(prev => [...prev, { sender: "bot", text: data.answer, sources: data.sources }]);
      }
    } catch (err) {
      console.error(err);
      setChatMessages(prev => [...prev, { sender: "bot", text: "Connection error occurred while retrieving answer." }]);
    } finally {
      setChatLoading(false);
    }
  };

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s < 10 ? "0" : ""}${s}`;
  };

  return (
    <div className="flex-1 flex flex-col h-screen bg-background text-foreground overflow-hidden">
      {/* 1. Header Player Bar */}
      <header className="h-16 border-b border-border bg-card/50 flex items-center justify-between px-4 sm:px-6 flex-shrink-0">
        <div className="flex items-center gap-3">
          <Link href="/library" className="p-2 hover:bg-zinc-800 rounded-lg text-muted-light hover:text-white transition-colors">
            <ChevronLeft className="h-5 w-5" />
          </Link>
          <div className="min-w-0">
            <h1 className="text-sm font-bold text-white truncate leading-tight max-w-[200px] sm:max-w-xs">{bookTitle}</h1>
            <p className="text-[10px] text-muted-light mt-0.5 truncate">
              {chapterDetails ? `Chapter ${chapterDetails.chapter_number}: ${chapterDetails.title}` : "Loading Chapter..."}
            </p>
          </div>
        </div>

        {/* Audio Visualizer sound bars */}
        {isPlaying && (
          <div className="flex items-end gap-0.5 h-6">
            <span className="bar" />
            <span className="bar" />
            <span className="bar" />
            <span className="bar" />
            <span className="bar" />
          </div>
        )}

        <div className="flex items-center gap-2">
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="p-2 hover:bg-zinc-800 rounded-lg text-muted-light hover:text-white transition-colors cursor-pointer"
            title="Toggle Chapters Outline"
          >
            <SidebarIcon className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* 2. Main Workspace Layout */}
      <div className="flex-1 flex overflow-hidden">
        
        {/* LEFT COLUMN: Controls & Tabs */}
        <div className="w-full md:w-[380px] border-r border-border bg-card/25 flex flex-col flex-shrink-0 overflow-y-auto">
          {/* Tab Navigation */}
          <div className="flex border-b border-border text-sm font-semibold flex-shrink-0">
            <button
              onClick={() => setActiveTab("text")}
              className={`flex-1 py-3 text-center transition-colors cursor-pointer ${
                activeTab === "text" ? "border-b-2 border-accent text-white" : "text-muted hover:text-white"
              }`}
            >
              Player Details
            </button>
            <button
              onClick={() => setActiveTab("summary")}
              className={`flex-1 py-3 text-center transition-colors cursor-pointer ${
                activeTab === "summary" ? "border-b-2 border-accent text-white" : "text-muted hover:text-white"
              }`}
            >
              AI Summary
            </button>
            <button
              onClick={() => setActiveTab("qa")}
              className={`flex-1 py-3 text-center transition-colors cursor-pointer ${
                activeTab === "qa" ? "border-b-2 border-accent text-white" : "text-muted hover:text-white"
              }`}
            >
              Book Chat
            </button>
          </div>

          <div className="flex-1 p-6 flex flex-col justify-between">
            {/* TAB CONTENT: PLAYER DETAILS */}
            {activeTab === "text" && (
              <div className="space-y-8 flex-1 flex flex-col justify-between">
                {/* Voice & Speed Options */}
                <div className="space-y-6">
                  {/* Voice Selector */}
                  <div>
                    <label className="block text-[10px] font-bold text-muted uppercase tracking-wider mb-2">Narrator Voice</label>
                    <select
                      value={voice}
                      onChange={(e) => handleVoiceChange(e.target.value)}
                      className="bg-card border border-border text-white text-xs block w-full px-3 py-2.5 rounded-lg focus:outline-none focus:border-accent"
                    >
                      <option value="narrator_female">Narrator Female (Standard)</option>
                      <option value="narrator_male">Narrator Male</option>
                      <option value="calm_voice">Calm Voice (Female)</option>
                      <option value="deep_voice">Deep Voice (Male)</option>
                      <option value="friendly_voice">Friendly Voice (Female)</option>
                      <option value="energetic_voice">Energetic Voice (Female)</option>
                    </select>
                  </div>

                  {/* Playback Speed selector */}
                  <div>
                    <label className="block text-[10px] font-bold text-muted uppercase tracking-wider mb-2">Playback Speed</label>
                    <div className="grid grid-cols-5 gap-1.5">
                      {[0.75, 1.0, 1.25, 1.5, 2.0].map((s) => (
                        <button
                          key={s}
                          onClick={() => handleSpeedChange(s)}
                          className={`py-1.5 text-xs font-bold rounded-lg border cursor-pointer transition-colors ${
                            speed === s 
                              ? "bg-accent/15 border-accent text-accent" 
                              : "border-border text-muted-light hover:text-white"
                          }`}
                        >
                          {s}x
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Sleep Timer */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="block text-[10px] font-bold text-muted uppercase tracking-wider">Sleep Timer</label>
                      {sleepRemaining !== null && (
                        <span className="text-[10px] text-accent font-bold flex items-center gap-1">
                          <Moon className="h-3 w-3" />
                          {formatTime(sleepRemaining)} remaining
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {[10, 15, 30, 60].map((m) => (
                        <button
                          key={m}
                          onClick={() => handleSetSleepTimer(m)}
                          className={`py-1.5 text-[10px] font-bold rounded-lg border cursor-pointer transition-colors ${
                            sleepTimer === m 
                              ? "bg-orange-500/10 border-orange-500 text-orange-500" 
                              : "border-border text-muted-light hover:text-white"
                          }`}
                        >
                          {m}m
                        </button>
                      ))}
                    </div>
                    {sleepTimer && (
                      <button
                        onClick={handleClearSleepTimer}
                        className="mt-2 w-full text-center text-[10px] font-semibold text-red-400 hover:text-red-300 transition-colors"
                      >
                        Cancel Timer
                      </button>
                    )}
                  </div>
                </div>

                {/* Main Player Controller Widget */}
                <div className="space-y-6 pt-6 border-t border-border mt-auto">
                  {/* Slider Progress track bar */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-muted-light font-medium">
                      <span>{formatTime(currentTime)}</span>
                      <span>-{formatTime(Math.max(0, duration - currentTime))}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={duration || 100}
                      value={currentTime}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        setCurrentTime(val);
                        if (audioRef.current) audioRef.current.currentTime = val;
                      }}
                      className="w-full h-1 bg-zinc-800 rounded-full appearance-none cursor-pointer accent-accent"
                    />
                  </div>

                  {/* Player Button Rows */}
                  <div className="flex items-center justify-center gap-6">
                    {/* Back 15s */}
                    <button
                      onClick={handleSkipBackward}
                      className="p-2.5 rounded-full hover:bg-zinc-800 text-muted-light hover:text-white transition-colors cursor-pointer"
                      title="Rewind 15 seconds"
                    >
                      <RotateCcw className="h-5 w-5" />
                    </button>

                    {/* Previous Chapter */}
                    <button
                      onClick={() => setActiveChapterIndex(p => Math.max(0, p - 1))}
                      disabled={activeChapterIndex === 0}
                      className="p-2 rounded-full hover:bg-zinc-800 text-muted-light hover:text-white disabled:opacity-30 transition-colors cursor-pointer"
                    >
                      <SkipBack className="h-5 w-5" />
                    </button>

                    {/* Main Play/Pause */}
                    <button
                      onClick={handlePlayPause}
                      className="p-5 rounded-full gradient-btn text-white shadow-lg cursor-pointer transform active:scale-95 transition-all"
                    >
                      {isPlaying ? (
                        <Pause className="h-6 w-6 fill-current" />
                      ) : (
                        <Play className="h-6 w-6 fill-current pl-0.5" />
                      )}
                    </button>

                    {/* Next Chapter */}
                    <button
                      onClick={() => setActiveChapterIndex(p => Math.min(chapters.length - 1, p + 1))}
                      disabled={activeChapterIndex === chapters.length - 1}
                      className="p-2 rounded-full hover:bg-zinc-800 text-muted-light hover:text-white disabled:opacity-30 transition-colors cursor-pointer"
                    >
                      <SkipForward className="h-5 w-5" />
                    </button>

                    {/* Forward 30s */}
                    <button
                      onClick={handleSkipForward}
                      className="p-2.5 rounded-full hover:bg-zinc-800 text-muted-light hover:text-white transition-colors cursor-pointer"
                      title="Skip forward 30 seconds"
                    >
                      <RotateCw className="h-5 w-5" />
                    </button>
                  </div>

                  {/* Volume Control */}
                  <div className="flex items-center gap-3 justify-center max-w-[200px] mx-auto text-muted">
                    <button 
                      onClick={() => {
                        setIsMuted(!isMuted);
                        if (audioRef.current) audioRef.current.muted = !isMuted;
                      }}
                      className="hover:text-white cursor-pointer"
                    >
                      {isMuted || volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={isMuted ? 0 : volume}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        setVolume(val);
                        setIsMuted(false);
                        if (audioRef.current) {
                          audioRef.current.volume = val;
                          audioRef.current.muted = false;
                        }
                      }}
                      className="w-full h-1 bg-zinc-800 rounded-full appearance-none cursor-pointer accent-muted hover:accent-white"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* TAB CONTENT: AI SUMMARY */}
            {activeTab === "summary" && (
              <div className="space-y-6 flex-1 flex flex-col justify-between">
                <div>
                  <label className="block text-[10px] font-bold text-muted uppercase tracking-wider mb-2">Summary Length</label>
                  <div className="grid grid-cols-3 gap-1.5 mb-4">
                    {["30s", "2m", "detailed"].map((l) => (
                      <button
                        key={l}
                        onClick={() => setSummaryLevel(l)}
                        className={`py-1.5 text-xs font-bold rounded-lg border cursor-pointer transition-colors ${
                          summaryLevel === l 
                            ? "bg-accent/15 border-accent text-accent" 
                            : "border-border text-muted-light hover:text-white"
                        }`}
                      >
                        {l === "30s" ? "30 Sec" : l === "2m" ? "2 Min" : "Detailed"}
                      </button>
                    ))}
                  </div>

                  <div className="bg-card border border-border rounded-xl p-4 min-h-[220px] text-xs font-light leading-relaxed max-h-[300px] overflow-y-auto text-zinc-300">
                    {summaryLoading ? (
                      <div className="flex flex-col items-center justify-center h-48 gap-2">
                        <div className="w-5 h-5 border-2 border-accent border-t-transparent rounded-full animate-spin" />
                        <span className="text-[10px] text-muted">Running local LLM...</span>
                      </div>
                    ) : summaryText ? (
                      <p className="whitespace-pre-line">{summaryText}</p>
                    ) : (
                      <p className="text-muted text-center pt-16">Select length to generate AI summary.</p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* TAB CONTENT: BOOK CHAT Q&A */}
            {activeTab === "qa" && (
              <div className="space-y-4 flex-1 flex flex-col overflow-hidden max-h-[550px]">
                {/* Message logs */}
                <div className="flex-1 overflow-y-auto space-y-3 p-3 bg-black/20 rounded-xl border border-border/60">
                  {chatMessages.length === 0 ? (
                    <div className="text-center py-16 text-xs text-muted leading-relaxed font-light">
                      <Sparkles className="h-6 w-6 mx-auto mb-2 text-accent" />
                      Ask questions like:<br />
                      <span className="italic">"Who is the main character?"</span> or<br />
                      <span className="italic">"What happens in this chapter?"</span>
                    </div>
                  ) : (
                    chatMessages.map((msg, idx) => (
                      <div key={idx} className={`flex flex-col ${msg.sender === "user" ? "items-end" : "items-start"}`}>
                        <div className={`p-3 rounded-2xl max-w-[85%] text-xs leading-relaxed ${
                          msg.sender === "user" 
                            ? "bg-accent text-white rounded-tr-none" 
                            : "bg-card border border-border text-zinc-200 rounded-tl-none"
                        }`}>
                          {msg.text}
                          
                          {/* Sources drawer */}
                          {msg.sources && msg.sources.length > 0 && (
                            <div className="mt-2 pt-1.5 border-t border-border/40 text-[9px] text-muted">
                              <span className="font-semibold text-accent/80 block mb-1">Sources retrieved:</span>
                              {msg.sources.map((src, sidx) => (
                                <span key={sidx} className="block mb-0.5">• {src.chapter_title} (para {src.paragraph_index})</span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                  {chatLoading && (
                    <div className="flex items-center gap-2 text-xs text-muted">
                      <div className="w-4 h-4 border-2 border-accent border-t-transparent rounded-full animate-spin" />
                      <span>AI scanning context...</span>
                    </div>
                  )}
                </div>

                {/* Input query field */}
                <form onSubmit={handleChatSubmit} className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Ask book AI..."
                    value={chatQuery}
                    onChange={(e) => setChatQuery(e.target.value)}
                    className="flex-1 bg-card border border-border text-white text-xs px-3 py-2.5 rounded-lg focus:outline-none focus:border-accent"
                  />
                  <button
                    type="submit"
                    className="px-3 py-2 bg-accent hover:bg-accent-hover text-white rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    Send
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>

        {/* CENTER COLUMN: Reader Canvas */}
        <div className="flex-1 bg-background flex flex-col overflow-hidden relative">
          {audioUrl && (
            <audio
              ref={audioRef}
              src={audioUrl}
              onTimeUpdate={handleTimeUpdate}
              onLoadedMetadata={() => setDuration(audioRef.current?.duration || 0)}
              onEnded={() => {
                setIsPlaying(false);
                // Advance to next chapter on completion
                if (activeChapterIndex < chapters.length - 1) {
                  setActiveChapterIndex(activeChapterIndex + 1);
                }
              }}
              className="hidden"
            />
          )}

          {!chapterDetails ? (
            <div className="flex-1 flex items-center justify-center">
              <div className="w-8 h-8 border-4 border-accent border-t-transparent rounded-full animate-spin" />
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto px-6 py-8 sm:px-12 sm:py-12 max-w-2xl mx-auto w-full">
              <div className="space-y-6">
                {chapterDetails.paragraphs.map((p, pIdx) => (
                  <p key={pIdx} className="text-zinc-300 leading-relaxed text-sm sm:text-base font-light mb-6">
                    {p.sentences.map((s, sIdx) => {
                      const isActive = pIdx === activeParagraphIndex && sIdx === activeSentenceIndex;
                      return (
                        <span
                          key={sIdx}
                          ref={isActive ? activeSentenceRef : null}
                          onClick={() => handleSentenceClick(pIdx, sIdx)}
                          className={isActive ? "sentence-active" : "sentence-normal"}
                        >
                          {s}{" "}
                        </span>
                      );
                    })}
                  </p>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Table of Contents Sidebar */}
        {sidebarOpen && (
          <div className="w-64 border-l border-border bg-card/40 flex flex-col flex-shrink-0">
            <div className="h-12 flex items-center px-4 border-b border-border/80 flex-shrink-0 justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-muted">Table of Contents</span>
            </div>
            
            <div className="flex-1 overflow-y-auto p-3 space-y-1">
              {chapters.map((ch, idx) => {
                const isActive = idx === activeChapterIndex;
                return (
                  <button
                    key={ch.id}
                    onClick={() => {
                      setActiveChapterIndex(idx);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left text-xs font-semibold cursor-pointer transition-colors ${
                      isActive 
                        ? "bg-accent/10 text-accent border border-accent/20" 
                        : "text-muted-light hover:text-white hover:bg-zinc-800/40"
                    }`}
                  >
                    <BookOpen className={`h-4 w-4 flex-shrink-0 ${isActive ? "text-accent" : "text-muted"}`} />
                    <span className="truncate flex-1">{ch.title}</span>
                    <ChevronRight className="h-3 w-3 text-muted" />
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
