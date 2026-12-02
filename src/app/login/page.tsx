"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock, User, Phone, ArrowRight, AlertCircle, Shield, WifiOff, Zap } from "lucide-react";
import { getCachedUser, setCachedUser, setOfflineGuestUser } from "@/lib/offline-auth";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const [showOfflineForm, setShowOfflineForm] = useState(false);
  const [offlineName, setOfflineName] = useState("");
  const [offlinePhone, setOfflinePhone] = useState("");

  useEffect(() => {
    if (typeof window !== "undefined") {
      setIsOffline(!navigator.onLine);
      const onOnline = () => setIsOffline(false);
      const onOffline = () => setIsOffline(true);
      window.addEventListener("online", onOnline);
      window.addEventListener("offline", onOffline);

      const cached = getCachedUser();
      if (cached) {
        if (cached.full_name && cached.full_name !== "Field Engineer") {
          setOfflineName(cached.full_name);
        }
        if (cached.phone) {
          setOfflinePhone(cached.phone);
        }
      }

      return () => {
        window.removeEventListener("online", onOnline);
        window.removeEventListener("offline", onOffline);
      };
    }
  }, []);

  const handleOfflineSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!offlineName.trim()) {
      setError("Please provide the Engineer's name for offline field surveying.");
      return;
    }
    if (!offlinePhone.trim()) {
      setError("Please provide the Engineer's phone number.");
      return;
    }
    // Wipe any existing server session cookie to prevent role bleed/leakage
    document.cookie = "besstimate_session=; path=/; max-age=0; SameSite=Lax";
    setOfflineGuestUser(offlineName.trim(), offlinePhone.trim());
    document.cookie = "besstimate_offline_mode=1; path=/; max-age=1209600; SameSite=Lax";
    // Field Engineers are ALWAYS routed to the Engineer Portal, NEVER /admin
    window.location.href = "/engineer";
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: username || phone, username: username || phone, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Login failed.");
      }

      // Cache user for offline field usage
      setCachedUser(data.user);

      // Redirect based on role
      const userRole = data.user.role;
      if (userRole === "ADMIN" || userRole === "SUPERADMIN") {
        window.location.href = "/admin";
      } else {
        window.location.href = "/engineer";
      }
    } catch (err: any) {
      // Offline fallback: check if cached profile matches
      const cached = getCachedUser();
      if (cached && cached.username.toLowerCase() === username.trim().toLowerCase()) {
        const role = cached.role;
        window.location.href = (role === "ADMIN" || role === "SUPERADMIN") ? "/admin" : "/engineer";
        return;
      }

      if (typeof window !== "undefined" && !navigator.onLine) {
        setError("Network unavailable. You can use 'Continue in Offline Field Mode' below.");
      } else {
        setError(err.message || "An unexpected error occurred.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 font-sans">
      {/* Shared Unified Header */}
      <header className="app-header">
        <div className="survey-container px-4 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3">
            <img
              src="/lithon-logo-dark.png"
              alt="Lith-On Energy"
              className="h-9 w-auto object-contain"
            />
            <div>
              <h1 className="text-base font-extrabold text-slate-900 tracking-tight leading-none">
                LITH-ON <span className="text-brand-brightblue">BESStimate</span>
              </h1>
              <p className="text-[0.625rem] text-slate-500 font-semibold tracking-wider uppercase mt-0.5">
                Portal Sign In
              </p>
            </div>
          </Link>

          <Link
            href="/"
            className="btn-ghost text-xs px-3 py-1.5 min-h-0 text-slate-600 hover:text-slate-900"
          >
            ← Back to Dashboard
          </Link>
        </div>
      </header>

      {/* Main Content Area matching survey-container width */}
      <main className="flex-1 survey-container px-4 py-10 flex flex-col justify-center">
        <div className="sm:mx-auto sm:w-full sm:max-w-md text-center mb-6">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-blue-600 text-white shadow-md shadow-blue-500/20 mb-3">
            <Shield className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            Account Sign In
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Sign in to access your BESS Survey & Engineering Portal
          </p>
        </div>

        <div className="sm:mx-auto sm:w-full sm:max-w-md">
          <div className="bg-white py-6 px-6 shadow-xl shadow-slate-200/50 rounded-2xl sm:px-8 border border-slate-200">
            {error && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2.5 text-red-700 text-xs">
                <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form className="space-y-4" onSubmit={handleSubmit}>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Phone Number or Email
                </label>
                <div className="relative rounded-xl shadow-sm">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Phone className="h-4 w-4" />
                  </div>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="block w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-slate-900 text-xs transition-colors"
                    placeholder="e.g. 9876543210 or admin@lithon.com"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Password
                </label>
                <div className="relative rounded-xl shadow-sm">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Lock className="h-4 w-4" />
                  </div>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="block w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-slate-900 text-xs transition-colors"
                    placeholder="••••••••"
                  />
                </div>
              </div>

              <div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex justify-center items-center gap-2 py-3 px-4 border border-transparent rounded-xl shadow-md text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 transition-all cursor-pointer"
                >
                  {loading ? (
                    "Signing in..."
                  ) : (
                    <>
                      Sign In <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </form>

            {/* Offline Field Mode */}
            <div className="mt-5 p-4 rounded-xl bg-amber-50/90 border border-amber-200 text-left">
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-2 text-amber-900 font-bold text-xs">
                  <WifiOff className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Working in Remote / Offline Facility?</span>
                </div>
                {showOfflineForm && (
                  <button
                    type="button"
                    onClick={() => setShowOfflineForm(false)}
                    className="text-[11px] text-amber-800 hover:text-amber-950 font-semibold cursor-pointer"
                  >
                    ✕ Close
                  </button>
                )}
              </div>

              {!showOfflineForm ? (
                <>
                  <p className="text-[11px] text-amber-800 mb-3 leading-relaxed">
                    Conduct site surveys, record transformer & load data, and run sizing calculations without internet. Surveys save on this device and automatically sync when reconnected.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowOfflineForm(true)}
                    className="w-full py-2.5 px-3 bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs rounded-xl shadow-sm transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5" /> Continue in Offline Field Mode
                  </button>
                </>
              ) : (
                <form onSubmit={handleOfflineSubmit} className="mt-2 space-y-3">
                  <p className="text-[11px] text-amber-800 leading-relaxed">
                    Enter the engineer&apos;s details below. These will tag all offline surveys and measurements recorded on this device:
                  </p>

                  <div>
                    <label className="block text-[11px] font-bold text-amber-950 mb-1">
                      Field Engineer Name <span className="text-red-500">*</span>
                    </label>
                    <div className="relative rounded-lg shadow-xs">
                      <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-amber-700/60">
                        <User className="h-3.5 w-3.5" />
                      </div>
                      <input
                        type="text"
                        required
                        value={offlineName}
                        onChange={(e) => setOfflineName(e.target.value)}
                        placeholder="e.g. Ravi Kumar"
                        className="block w-full pl-8 pr-3 py-2 bg-white border border-amber-300 rounded-lg focus:ring-2 focus:ring-amber-500 text-slate-900 text-xs font-medium"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-amber-950 mb-1">
                      Engineer Phone Number <span className="text-red-500">*</span>
                    </label>
                    <div className="relative rounded-lg shadow-xs">
                      <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-amber-700/60">
                        <Phone className="h-3.5 w-3.5" />
                      </div>
                      <input
                        type="tel"
                        required
                        value={offlinePhone}
                        onChange={(e) => setOfflinePhone(e.target.value)}
                        placeholder="e.g.98765 43210"
                        className="block w-full pl-8 pr-3 py-2 bg-white border border-amber-300 rounded-lg focus:ring-2 focus:ring-amber-500 text-slate-900 text-xs font-medium"
                      />
                    </div>
                  </div>

                  <div className="pt-1 flex gap-2">
                    <button
                      type="submit"
                      className="flex-1 py-2.5 px-3 bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs rounded-xl shadow-sm transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Zap className="w-3.5 h-3.5" /> Start Offline Surveying
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowOfflineForm(false)}
                      className="py-2.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-all cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </div>

            <div className="mt-6 pt-5 border-t border-slate-100">
              <div className="bg-slate-50 p-3 rounded-xl text-xs text-slate-500 leading-relaxed">
                <div className="font-semibold text-slate-700 mb-1">Default Logins:</div>
                <div>• <strong>Admin:</strong> 9999999999 or admin / Admin@lithon123</div>
                <div>• <strong>Engineer:</strong> 7217832050 or ishwar / 7217832050</div>
                <div>• <strong>Engineer (Alternate):</strong> 9876543210 or ravi / Ravi@123</div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
