"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSurveys, computeSurveyCompletionPct, type SurveyRecord } from "@/lib/survey-context";
import { AppIcon } from "@/components/Icon";
import { FormattedDate } from "@/components/besstimate/FormattedDate";
import { LogOut, Shield, Zap, RefreshCw, Wifi, WifiOff, Phone, User, Edit3 } from "lucide-react";
import { getCachedUser, setCachedUser, setOfflineGuestUser, clearCachedUser } from "@/lib/offline-auth";

function SyncBadge({ status }: { status: string }) {
  const config: Record<string, { label: string; class: string; icon: string }> = {
    local: { label: "Saved locally", class: "sync-local", icon: "●" },
    uploading: { label: "Syncing…", class: "sync-uploading", icon: "↻" },
    uploaded: { label: "Synced", class: "sync-uploaded", icon: "✓" },
    failed: { label: "Sync failed", class: "sync-failed", icon: "✕" },
  };
  const c = config[status] || config.local;
  return (
    <span className={`text-xs font-semibold flex items-center gap-1 ${c.class}`}>
      <span>{c.icon}</span> {c.label}
    </span>
  );
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`status-badge status-${status}`}>
      {status}
    </span>
  );
}

function SurveyCard({ record, isOnline }: { record: SurveyRecord; isOnline: boolean }) {
  const survey = record.survey;
  const isSubmitted = survey.status === "submitted" || survey.status?.toUpperCase() === "SUBMITTED" || survey.status?.toUpperCase() === "APPROVED";
  const completionPct = isSubmitted ? 100 : computeSurveyCompletionPct(record);

  return (
    <div className="glass-card glass-card-hover p-4 animate-fade-in flex flex-col justify-between">
      <div>
        <div className="flex items-start justify-between mb-3">
          <Link href={`/survey/${survey.id}/site-info`} className="flex-1 min-w-0 group">
            <h3 className="font-semibold text-slate-900 truncate text-base group-hover:text-brand-brightblue transition-colors">
              {survey.institutionName || "Unnamed Survey"}
            </h3>
            <p className="text-sm text-slate-500 mt-0.5">
              {survey.campusName || survey.address?.split(",")[0] || "No location address"}
            </p>
          </Link>
          <StatusBadge status={survey.status} />
        </div>

        {/* Progress */}
        <div className="mb-3">
          <div className="flex justify-between text-xs text-slate-600 font-semibold mb-1">
            <span>{isSubmitted ? "Status: Complete" : "Completion"}</span>
            <span className="font-mono">{completionPct}%</span>
          </div>
          <div className="progress-bar">
            <div className="progress-fill" style={{ width: `${completionPct}%` }} />
          </div>
        </div>

        <div className="flex items-center justify-between mb-3">
          <div className="text-xs text-slate-500">
            <span>{survey.surveyorName || "Surveyor"}</span>
            <span className="mx-2">·</span>
            <span>
              <FormattedDate date={survey.surveyDate} fallback="Today" />
            </span>
          </div>
          <SyncBadge status={survey.syncStatus || "local"} />
        </div>
      </div>

      {/* Action links */}
      <div className="pt-3 border-t border-slate-200 flex items-center gap-2">
        <Link
          href={`/survey/${survey.id}/site-info`}
          className="flex-1 text-center py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800 border border-slate-200 transition-colors"
        >
          📋 {isSubmitted ? "View Form Pages" : "Continue Survey"}
        </Link>
        {isSubmitted && (
          <Link
            href={`/admin/survey/${survey.id}`}
            className="flex-1 text-center py-2 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-xs font-bold text-slate-950 transition-colors shadow-xs flex items-center justify-center gap-1"
            title="Open Executive Admin Survey Review Dossier"
          >
            <Shield className="w-3.5 h-3.5" /> Admin Review
          </Link>
        )}
        {isSubmitted && isOnline && (
          <Link
            href={`/report/survey/${survey.id}`}
            className="flex-1 text-center py-2 px-3 rounded-xl bg-brand-brightblue hover:bg-brand-blue text-xs font-bold text-white transition-colors shadow-xs"
          >
            ⚡ Report
          </Link>
        )}
      </div>
    </div>
  );
}

export default function HomePage() {
  const { surveys, isMounted, isOnline, pendingSyncCount, syncPendingSurveys, createNewSurvey } = useSurveys();
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [profileName, setProfileName] = useState("");
  const [profilePhone, setProfilePhone] = useState("");
  const [pendingCreateAfterProfile, setPendingCreateAfterProfile] = useState(false);

  const isOfflineMode = Boolean(currentUser?.is_offline_guest || !isOnline);

  useEffect(() => {
    // 1. Immediately read cached user from localStorage so there's zero UI flash
    const initialCached = getCachedUser();
    if (initialCached) {
      setCurrentUser(initialCached);
      setProfileName(initialCached.full_name || "");
      setProfilePhone(initialCached.phone || "");
    }

    fetch("/api/auth/me")
      .then((res) => res.json())
      .then((data) => {
        if (data.authenticated) {
          const cached = getCachedUser();
          const effectiveUser = setCachedUser({
            ...data.user,
            full_name:
              cached?.full_name &&
                cached.full_name !== "Field Engineer" &&
                !cached.full_name.includes("Offline Mode")
                ? cached.full_name
                : data.user.full_name || "Field Engineer",
            phone: cached?.phone || data.user.phone || "",
          });
          setCurrentUser(effectiveUser);
          setProfileName(effectiveUser.full_name || "");
          setProfilePhone(effectiveUser.phone || "");

          // Smart role routing from root /:
          if (effectiveUser.role === "ADMIN" || effectiveUser.role === "SUPERADMIN") {
            router.replace("/admin");
            return;
          } else if (effectiveUser.role === "ENGINEER") {
            router.replace("/engineer");
            return;
          }
          setAuthLoading(false);
        } else {
          const cached = getCachedUser();
          if (cached) {
            setCurrentUser(cached);
            setProfileName(cached.full_name || "");
            setProfilePhone(cached.phone || "");
            if (cached.role === "ADMIN" || cached.role === "SUPERADMIN") {
              router.replace("/admin");
              return;
            } else if (cached.role === "ENGINEER") {
              router.replace("/engineer");
              return;
            }
            setAuthLoading(false);
          } else {
            router.push("/login");
          }
        }
      })
      .catch(() => {
        // Network error / offline mode: seamlessly use cached credentials
        const cached = getCachedUser();
        if (cached) {
          setCurrentUser(cached);
          setProfileName(cached.full_name || "");
          setProfilePhone(cached.phone || "");
          if (cached.role === "ADMIN" || cached.role === "SUPERADMIN") {
            router.replace("/admin");
            return;
          } else if (cached.role === "ENGINEER") {
            router.replace("/engineer");
            return;
          }
          setAuthLoading(false);
        } else {
          router.push("/login");
        }
      });
  }, [router]);

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch (e) {
      // offline logout
    }
    clearCachedUser();
    setCurrentUser(null);
    window.location.href = "/login";
  };

  const handleManualSync = async () => {
    setSyncing(true);
    await syncPendingSurveys();
    setSyncing(false);
  };

  const handleCreateNew = () => {
    const isGenericName =
      !currentUser?.full_name ||
      currentUser.full_name === "Field Engineer" ||
      currentUser.full_name.includes("Offline Mode");
    const hasNoPhone = !currentUser?.phone;
    if (isOfflineMode && (isGenericName || hasNoPhone)) {
      setProfileName(
        currentUser?.full_name &&
          currentUser.full_name !== "Field Engineer" &&
          !currentUser.full_name.includes("Offline Mode")
          ? currentUser.full_name
          : ""
      );
      setProfilePhone(currentUser?.phone || "");
      setPendingCreateAfterProfile(true);
      setShowProfileModal(true);
      return;
    }
    const surveyorName = currentUser?.full_name || currentUser?.username || "Surveyor";
    const surveyorPhone = currentUser?.phone || "";
    const newId = createNewSurvey(surveyorName, surveyorPhone);
    router.push(`/survey/${newId}/site-info`);
  };

  const handleSaveOfflineProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileName.trim()) return;
    const updated = setOfflineGuestUser(profileName.trim(), profilePhone.trim());
    setCurrentUser(updated);
    setShowProfileModal(false);
    if (pendingCreateAfterProfile) {
      setPendingCreateAfterProfile(false);
      const newId = createNewSurvey(updated.full_name, updated.phone || "");
      router.push(`/survey/${newId}/site-info`);
    }
  };

  const allSurveys = isMounted ? Object.values(surveys) : [];
  const surveyRecords = allSurveys.filter((rec) => {
    if (!currentUser) return true;
    if (currentUser.role === "ADMIN" || currentUser.role === "SUPERADMIN") return true;

    // Strict Engineer Isolation: Engineers only see their own surveys
    const userPhone = (currentUser.phone || "").trim();
    const userName = (currentUser.full_name || currentUser.username || "").trim().toLowerCase();
    const userIdStr = currentUser.id != null ? String(currentUser.id) : "";
    const sPhone = (rec.survey?.surveyorPhone || "").trim();
    const sName = (rec.survey?.surveyorName || "").trim().toLowerCase();
    const sCreatedBy = String(rec.survey?.createdBy || "");

    if (sPhone && userPhone && sPhone !== userPhone) return false;
    if (sName && userName && sName !== "field surveyor" && sName !== "surveyor" && sName !== userName) return false;

    return Boolean(
      (userPhone && sPhone && userPhone === sPhone) ||
      (userName && sName && userName === sName) ||
      (userIdStr && sCreatedBy === userIdStr) ||
      (userPhone && sCreatedBy === userPhone) ||
      (!sPhone && !sName)
    );
  });

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center font-sans text-slate-200">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-slate-700 border-t-blue-500 mb-3" />
          <p className="text-xs font-semibold text-slate-400">Verifying session...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col font-sans">
      {/* Header */}
      <header className="app-header">
        <div className="survey-container px-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src="/lithon-logo-dark.png"
              alt="Lith-On Energy"
              className="h-9 w-auto object-contain"
            />
            <div>
              <h1 className="text-base font-extrabold text-slate-900 tracking-tight leading-none">
                LITH-ON <span className="text-brand-brightblue">BESStimate</span>
              </h1>
              {currentUser?.role === "ENGINEER" ? (
                <p className="text-[0.625rem] text-blue-600 font-bold tracking-wider uppercase mt-0.5">
                  Engineer and Survey Portal
                </p>
              ) : currentUser?.role === "ADMIN" || currentUser?.role === "SUPERADMIN" ? (
                <p className="text-[0.625rem] text-amber-600 font-bold tracking-wider uppercase mt-0.5">
                  Admin & Review Portal
                </p>
              ) : (
                <p className="text-[0.625rem] text-slate-500 font-semibold tracking-wider uppercase mt-0.5">
                  Survey & Sizing Portal
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Live Connectivity & Sync Outbox Pill */}
            <div className="flex items-center gap-1.5">
              {!isOnline ? (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-300 shadow-xs">
                  <WifiOff className="w-3 h-3 text-amber-600" />
                  <span>Offline ({pendingSyncCount} saved local)</span>
                </div>
              ) : pendingSyncCount > 0 ? (
                <button
                  onClick={handleManualSync}
                  disabled={syncing}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-50 text-brand-brightblue border border-blue-200 hover:bg-blue-100 transition-colors cursor-pointer shadow-xs"
                  title="Click to sync local drafts to cloud"
                >
                  <RefreshCw className={`w-3 h-3 text-brand-brightblue ${syncing ? "animate-spin" : ""}`} />
                  <span>Sync {pendingSyncCount} Drafts</span>
                </button>
              ) : (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-300 shadow-xs">
                  <Wifi className="w-3 h-3 text-emerald-600" />
                  <span>Cloud Synced</span>
                </div>
              )}
            </div>
            {/* Show role-specific navigation links required for logged-in user */}
            {(currentUser?.role === "ADMIN" || currentUser?.role === "SUPERADMIN") && !isOfflineMode && (
              <Link
                href="/admin"
                className="btn-ghost text-xs px-2.5 py-1.5 min-h-0 text-amber-500 font-bold flex items-center gap-1 hover:bg-amber-50"
              >
                <Shield className="w-3.5 h-3.5" /> Admin Portal
              </Link>
            )}

            {currentUser?.role === "ENGINEER" && !isOfflineMode && (
              <Link
                href="/engineer"
                className="btn-ghost text-xs px-3 py-1.5 min-h-0 text-blue-600 font-bold flex items-center gap-1 hover:bg-blue-50"
              >
                <Zap className="w-3.5 h-3.5" /> Engineer Portal
              </Link>
            )}

            {currentUser ? (
              <div className="flex items-center gap-2 border-l border-slate-200 pl-3">
                {isOfflineMode ? (
                  <button
                    type="button"
                    onClick={() => {
                      setProfileName(currentUser.full_name && currentUser.full_name !== "Field Engineer" ? currentUser.full_name : "");
                      setProfilePhone(currentUser.phone || "");
                      setShowProfileModal(true);
                    }}
                    className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 hover:bg-amber-100 transition-all cursor-pointer group shadow-xs"
                    title={`Offline Field Mode: ${currentUser.full_name || "Field Engineer"}${currentUser.phone ? ` (${currentUser.phone})` : ""} — Click to edit surveyor details`}
                  >
                    <div className="w-6 h-6 rounded-lg bg-amber-500 text-white flex items-center justify-center shadow-xs">
                      <WifiOff className="w-3.5 h-3.5" />
                    </div>
                    <div className="flex flex-col text-left leading-none pr-1">
                      <span className="text-[9px] font-black text-amber-900 uppercase tracking-wider">
                        Offline Mode
                      </span>
                      <span className="text-[11px] text-amber-800 font-bold truncate max-w-[120px]">
                        {currentUser.full_name || "Field Engineer"}
                      </span>
                    </div>
                    <Edit3 className="w-3 h-3 text-amber-600 opacity-60 group-hover:opacity-100" />
                  </button>
                ) : (
                  <div
                    className="w-8 h-8 rounded-full bg-blue-600 border border-blue-400 flex items-center justify-center text-xs font-bold text-white shadow-sm"
                    title={`${currentUser.full_name} (${currentUser.role})`}
                  >
                    {currentUser.full_name ? currentUser.full_name.substring(0, 2).toUpperCase() : "US"}
                  </div>
                )}
                <button
                  onClick={handleLogout}
                  className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                  title={isOfflineMode ? "Exit Offline Mode" : "Sign Out"}
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className="flex-1 survey-container w-full px-4 py-6 pb-24">
        {/* Quick actions */}
        <div className="mb-6">
          <button onClick={handleCreateNew} className="btn-primary w-full text-base">
            <span className="text-xl">+</span> New Site Survey
          </button>
        </div>

        {/* Survey list */}
        <div className="mb-4">
          <h2 className="text-sm font-bold text-slate-700 uppercase tracking-wider mb-3">
            Recent Surveys ({surveyRecords.length})
          </h2>
        </div>

        {/* Survey list table */}
        {surveyRecords.length === 0 ? (
          <div className="glass-card p-8 text-center text-slate-500 text-xs font-medium">
            No survey records found. Click "+ New Site Survey" above to create one.
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="p-3.5">Institution / Site</th>
                    <th className="p-3.5">Surveyor & Date</th>
                    <th className="p-3.5">Status & Sync</th>
                    <th className="p-3.5">Progress</th>
                    <th className="p-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {surveyRecords.map((rec) => {
                    const survey = rec.survey;
                    const isSubmitted =
                      survey.status === "submitted" ||
                      survey.status?.toUpperCase() === "SUBMITTED" ||
                      survey.status?.toUpperCase() === "APPROVED";
                    const completionPct = isSubmitted ? 100 : computeSurveyCompletionPct(rec);

                    return (
                      <tr key={survey.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="p-3.5 align-top">
                          <Link href={`/survey/${survey.id}/site-info`} className="font-bold text-slate-900 hover:text-brand-brightblue text-sm block">
                            {survey.institutionName || "Unnamed Survey"}
                          </Link>
                          <div className="text-xs text-slate-500 mt-0.5">{survey.campusName || survey.address?.split(",")[0] || "No campus location"}</div>
                        </td>

                        <td className="p-3.5 align-top space-y-1">
                          <div className="font-semibold text-slate-800">{survey.surveyorName || "Surveyor"}</div>
                          <div className="text-[11px] text-slate-500">
                            <FormattedDate date={survey.surveyDate} fallback="Today" />
                          </div>
                        </td>

                        <td className="p-3.5 align-top space-y-1.5">
                          <div>
                            <StatusBadge status={survey.status} />
                          </div>
                          <div>
                            <SyncBadge status={survey.syncStatus || "local"} />
                          </div>
                        </td>

                        <td className="p-3.5 align-top min-w-[130px]">
                          <div className="flex justify-between text-[11px] text-slate-600 font-bold mb-1">
                            <span>{isSubmitted ? "Complete" : "Completion"}</span>
                            <span>{completionPct}%</span>
                          </div>
                          <div className="progress-bar">
                            <div className="progress-fill" style={{ width: `${completionPct}%` }} />
                          </div>
                        </td>

                        <td className="p-3.5 align-top text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <Link
                              href={`/survey/${survey.id}/site-info`}
                              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800 border border-slate-200 transition-colors"
                            >
                              📋 {isSubmitted ? "View Form" : "Continue"}
                            </Link>
                            {isSubmitted && (currentUser?.role === "ADMIN" || currentUser?.role === "SUPERADMIN") && (
                              <Link
                                href={`/admin/survey/${survey.id}`}
                                className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition-colors shadow-xs flex items-center gap-1"
                                title="Open Executive Admin Survey Review Dossier"
                              >
                                <Shield className="w-3.5 h-3.5" /> Admin Review
                              </Link>
                            )}
                            {isSubmitted && isOnline && (
                              <Link
                                href={`/report/survey/${survey.id}`}
                                className="px-3 py-1.5 rounded-xl bg-brand-brightblue hover:bg-brand-blue text-xs font-bold text-white transition-colors shadow-xs flex items-center gap-1"
                              >
                                ⚡ Report
                              </Link>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Offline indicator */}
        <div className="mt-6 glass-card p-3 flex items-center gap-3">
          <div className="w-2.5 h-2.5 rounded-full bg-verdict-green animate-pulse" />
          <div>
            <p className="text-sm font-medium text-slate-800">IndexedDB & MySQL Sync Active</p>
            <p className="text-xs text-slate-500">Local survey data & database authentication active</p>
          </div>
        </div>
      </main>

      {/* Bottom navigation */}
      <nav className="bottom-nav mobile-only">
        <Link href="/" className="bottom-nav-item active">
          <AppIcon name="clipboard" className="w-5 h-5" />
          <span>Surveys</span>
        </Link>
        <button onClick={handleCreateNew} className="bottom-nav-item">
          <AppIcon name="plus" className="w-5 h-5" />
          <span>New</span>
        </button>
        {(currentUser?.role === "ENGINEER" || currentUser?.role === "ADMIN" || currentUser?.role === "SUPERADMIN") && !isOfflineMode && (
          <Link href={currentUser?.role === "ENGINEER" ? "/engineer" : "/admin"} className="bottom-nav-item">
            <AppIcon name="loads" className="w-5 h-5" />
            <span>{currentUser?.role === "ADMIN" || currentUser?.role === "SUPERADMIN" ? "Admin" : "Engineer"}</span>
          </Link>
        )}
      </nav>

      {/* Offline Profile Modal */}
      {showProfileModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
                <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center shadow-xs">
                  <WifiOff className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 leading-tight">Offline Surveyor Details</h3>
                  <p className="text-[11px] text-slate-500 font-normal mt-0.5">Identification for field survey records</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowProfileModal(false);
                  setPendingCreateAfterProfile(false);
                }}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveOfflineProfile} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Engineer / Surveyor Name <span className="text-red-500">*</span>
                </label>
                <div className="relative rounded-xl shadow-xs">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <User className="h-4 w-4" />
                  </div>
                  <input
                    type="text"
                    required
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    placeholder="e.g. Ravi Kumar"
                    className="block w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:ring-2 focus:ring-amber-500 focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Contact Phone Number <span className="text-red-500">*</span>
                </label>
                <div className="relative rounded-xl shadow-xs">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Phone className="h-4 w-4" />
                  </div>
                  <input
                    type="tel"
                    required
                    value={profilePhone}
                    onChange={(e) => setProfilePhone(e.target.value)}
                    placeholder="e.g. 98765 43210"
                    className="block w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:ring-2 focus:ring-amber-500 focus:bg-white"
                  />
                </div>
              </div>

              <div className="pt-2 flex gap-2">
                <button
                  type="submit"
                  className="flex-1 py-2.5 px-4 bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs rounded-xl shadow-sm transition-all cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Zap className="w-3.5 h-3.5" /> Save Surveyor Details
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowProfileModal(false);
                    setPendingCreateAfterProfile(false);
                  }}
                  className="py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-all cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
