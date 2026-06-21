"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Mic, LayoutDashboard, Library, Upload, LogOut, User, Menu, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useState } from "react";

export default function Sidebar() {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
    { name: "Book Library", href: "/library", icon: Library },
  ];

  const toggleMobile = () => setMobileOpen(!mobileOpen);

  return (
    <>
      {/* Mobile Toggle Bar */}
      <div className="md:hidden flex items-center justify-between px-4 h-16 bg-card border-b border-border text-white z-40 sticky top-0">
        <div className="flex items-center gap-2">
          <div className="bg-accent text-white p-1.5 rounded-lg">
            <Mic className="h-4 w-4" />
          </div>
          <span className="font-bold">BookVoice AI</span>
        </div>
        <button onClick={toggleMobile} className="p-2 rounded-lg hover:bg-zinc-800 text-white cursor-pointer">
          {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      {/* Sidebar Sidebar Column */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex flex-col w-64 bg-card border-r border-border text-white transition-transform duration-300 md:translate-x-0 md:static ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Sidebar Header Logo */}
        <div className="h-16 flex items-center gap-2 px-6 border-b border-border">
          <div className="bg-accent text-white p-2 rounded-lg">
            <Mic className="h-5 w-5" />
          </div>
          <span className="text-lg font-bold tracking-tight text-white flex items-center gap-1">
            BookVoice <span className="text-[10px] bg-accent/20 text-accent px-1.5 py-0.5 rounded-full font-medium">AI</span>
          </span>
        </div>

        {/* Navigation Items */}
        <nav className="flex-1 px-4 py-6 space-y-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.name}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-all group ${
                  isActive
                    ? "bg-accent/10 text-accent border-l-4 border-accent pl-3"
                    : "text-muted-light hover:text-white hover:bg-zinc-800/50"
                }`}
              >
                <Icon className={`h-5 w-5 ${isActive ? "text-accent" : "text-muted group-hover:text-white transition-colors"}`} />
                {item.name}
              </Link>
            );
          })}
        </nav>

        {/* User Card Footer */}
        {user && (
          <div className="p-4 border-t border-border bg-black/20">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-accent/20 border border-accent/30 text-accent flex items-center justify-center font-bold text-lg">
                {user.full_name ? user.full_name[0].toUpperCase() : "U"}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-white truncate leading-tight">{user.full_name}</p>
                <p className="text-xs text-muted truncate">{user.email}</p>
              </div>
            </div>
            
            <button
              onClick={() => {
                logout();
                setMobileOpen(false);
              }}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer border border-zinc-700/50"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        )}
      </aside>

      {/* Backdrop for mobile */}
      {mobileOpen && (
        <div
          onClick={toggleMobile}
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 md:hidden"
        />
      )}
    </>
  );
}
