"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { auth, googleProvider, isFirebaseConfigured } from "./firebase";

interface User {
  id: string;
  email: string;
  full_name: string;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  loading: boolean;
  isFirebaseConfigured: boolean;
  login: (email: string, password: string) => Promise<boolean>;
  signup: (email: string, password: string, name: string) => Promise<boolean>;
  signInWithGoogle: () => Promise<boolean>;
  logout: () => void;
  apiFetch: (path: string, options?: RequestInit) => Promise<Response>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const BACKEND_URL = "http://localhost:8000";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    // Retrieve credentials on launch
    const storedToken = localStorage.getItem("bv_token");
    const storedUser = localStorage.getItem("bv_user");

    if (storedToken && storedUser) {
      setToken(storedToken);
      setUser(JSON.parse(storedUser));
    }
    setLoading(false);
  }, []);

  const login = async (email: string, password: string): Promise<boolean> => {
    try {
      const res = await fetch(`${BACKEND_URL}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.detail || "Failed to login");
      }

      const data = await res.json();
      localStorage.setItem("bv_token", data.access_token);
      localStorage.setItem("bv_user", JSON.stringify(data.user));
      setToken(data.access_token);
      setUser(data.user);
      router.push("/dashboard");
      return true;
    } catch (err) {
      console.error(err);
      alert(err instanceof Error ? err.message : "Failed to login");
      return false;
    }
  };

  const signup = async (email: string, password: string, name: string): Promise<boolean> => {
    try {
      const res = await fetch(`${BACKEND_URL}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, full_name: name }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.detail || "Failed to sign up");
      }

      const data = await res.json();
      localStorage.setItem("bv_token", data.access_token);
      localStorage.setItem("bv_user", JSON.stringify(data.user));
      setToken(data.access_token);
      setUser(data.user);
      router.push("/dashboard");
      return true;
    } catch (err) {
      console.error(err);
      alert(err instanceof Error ? err.message : "Failed to sign up");
      return false;
    }
  };

  const signInWithGoogle = async (): Promise<boolean> => {
    if (!isFirebaseConfigured || !auth) {
      // Local Mock Google Sign-In for testing!
      console.log("Firebase not configured. Running Local Google Auth Mock.");
      const mockUser = {
        id: "google_mock_user",
        email: "google.user@example.com",
        full_name: "Google Reader"
      };
      
      try {
        // Try registering in case the user doesn't exist yet
        const res = await fetch(`${BACKEND_URL}/api/auth/register`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: mockUser.email,
            password: "google_mock_default_password",
            full_name: mockUser.full_name
          })
        });
        
        let tokenVal = "";
        let userVal = mockUser;
        
        if (res.ok) {
          const data = await res.json();
          tokenVal = data.access_token;
          userVal = data.user;
        } else {
          // If already registered, perform standard login
          const loginRes = await fetch(`${BACKEND_URL}/api/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              email: mockUser.email,
              password: "google_mock_default_password"
            })
          });
          
          if (loginRes.ok) {
            const data = await loginRes.json();
            tokenVal = data.access_token;
            userVal = data.user;
          } else {
            throw new Error("Local Google mock registration/login failed");
          }
        }
        
        localStorage.setItem("bv_token", tokenVal);
        localStorage.setItem("bv_user", JSON.stringify(userVal));
        setToken(tokenVal);
        setUser(userVal);
        router.push("/dashboard");
        return true;
      } catch (err) {
        console.error("Local Google Auth Mock failed", err);
        alert("Google sign-in configuration keys not found. Add NEXT_PUBLIC_FIREBASE_* variables to .env.local to enable real Google popup auth.");
        return false;
      }
    }
    
    // Real Firebase Google Popup
    try {
      const { signInWithPopup } = await import("firebase/auth");
      const result = await signInWithPopup(auth, googleProvider);
      const idToken = await result.user.getIdToken();
      
      const res = await fetch(`${BACKEND_URL}/api/auth/firebase-login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id_token: idToken }),
      });
      
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.detail || "Firebase login failed on backend");
      }
      
      const data = await res.json();
      localStorage.setItem("bv_token", idToken);
      localStorage.setItem("bv_user", JSON.stringify(data.user));
      setToken(idToken);
      setUser(data.user);
      router.push("/dashboard");
      return true;
    } catch (err) {
      console.error("Firebase Google Auth failed", err);
      alert(err instanceof Error ? err.message : "Failed Google Sign-In");
      return false;
    }
  };

  const logout = () => {
    localStorage.removeItem("bv_token");
    localStorage.removeItem("bv_user");
    setToken(null);
    setUser(null);
    router.push("/");
  };

  const apiFetch = async (path: string, options: RequestInit = {}): Promise<Response> => {
    const headers = new Headers(options.headers || {});
    
    // Auto-inject Token
    const currentToken = token || localStorage.getItem("bv_token");
    if (currentToken) {
      headers.set("Authorization", `Bearer ${currentToken}`);
    }

    const mergedOptions = {
      ...options,
      headers,
    };

    const res = await fetch(`${BACKEND_URL}${path}`, mergedOptions);
    
    if (res.status === 401) {
      // Session expired
      logout();
    }
    
    return res;
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, isFirebaseConfigured, login, signup, signInWithGoogle, logout, apiFetch }}>
      {!loading && children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

