"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Shield,
  Zap,
  LogOut,
  RefreshCw,
  CheckCircle2,
  XCircle,
  AlertCircle,
  User,
  ArrowRight,
  Search,
  Filter,
  Clock,
  FileText,
  Building2,
  ShieldAlert,
  AlertTriangle,
  Eye,
  Edit3,
  Plus,
  HardDrive,
  Calendar,
} from "lucide-react";
import { useSurveys, computeSurveyCompletionPct } from "@/lib/survey-context";
import { clearCachedUser, getCachedUser, setCachedUser } from "@/lib/offline-auth";
import { FormattedDate } from "@/components/besstimate/FormattedDate";

const MONTH_NAMES: Record<string, string> = {
  "1": "January",
  "2": "February",
  "3": "March",
  "4": "April",
  "5": "May",
  "6": "June",
  "7": "July",
  "8": "August",
  "9": "September",
  "10": "October",
  "11": "November",
  "12": "December",
};

export default function EngineerPortalPage() {
  const router = useRouter();
  const { surveys: localSurveysObj, createNewSurvey } = useSurveys();
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const handleCreateNewSurvey = () => {
    const surveyorName = currentUser?.full_name || currentUser?.username || "Engineer";
    const surveyorPhone = currentUser?.phone || "";
    const newId = createNewSurvey(surveyorName, surveyorPhone);
    router.push(`/survey/${newId}/site-info`);
  };

  // Data states
  const [surveys, setSurveys] = useState<any[]>([]);

  // Notification Toast & Refresh states
  const [notification, setNotification] = useState<{ type: "success" | "info" | "error"; text: string } | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const showToast = (text: string, type: "success" | "info" | "error" = "success") => {
    setNotification({ text, type });
    setTimeout(() => {
      setNotification(null);
    }, 4500);
  };

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    await loadData();
    setTimeout(() => {
      setIsRefreshing(false);
      showToast("Data refreshed successfully.", "info");
    }, 600);
  };

  // Filter states
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [priorityFilter, setPriorityFilter] = useState("ALL");
  const [monthFilter, setMonthFilter] = useState(() => String(new Date().getMonth() + 1));
  const [yearFilter, setYearFilter] = useState(() => String(new Date().getFullYear()));
  const [greeting, setGreeting] = useState("Welcome");

  useEffect(() => {
    const hour = new Date().getHours();
    if (hour < 12) setGreeting("Good morning");
    else if (hour < 17) setGreeting("Good afternoon");
    else setGreeting("Good evening");

    initPortal();
  }, []);

  const initPortal = async () => {
    try {
      setLoading(true);
      let user: any = null;

      try {
        const authRes = await fetch("/api/auth/me");
        const authData = await authRes.json();
        if (authRes.ok && authData.authenticated) {
          user = authData.user;
          setCachedUser(user);
        }
      } catch (e) {
        // offline
      }

      if (!user) {
        user = getCachedUser();
      }

      if (!user) {
        router.push("/login");
        return;
      }

      // Strict RBAC Gate: Administrators belong in the Admin Control Center (/admin), NOT in the Engineer queue
      if (user.role === "ADMIN" || user.role === "SUPERADMIN") {
        router.replace("/admin");
        return;
      }

      setCurrentUser(user);
      await loadData();
    } catch (err) {
      console.error("Engineering Portal initialization error:", err);
    } finally {
      setLoading(false);
    }
  };

  const loadData = async () => {
    try {
      const sRes = await fetch("/api/surveys");
      if (sRes && sRes.ok) {
        const d = await sRes.json();
        setSurveys(d.surveys || []);
      } else {
        setSurveys([]);
      }
    } catch (e) {
      console.error("Failed to load survey queue from database:", e);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // offline
    }
    clearCachedUser();
    window.location.href = "/login";
  };

  const combinedSurveys = [...surveys];
  if (localSurveysObj && currentUser) {
    const userPhone = (currentUser?.phone || "").trim();
    const userName = (currentUser?.full_name || currentUser?.username || "").trim().toLowerCase();
    const userIdStr = currentUser?.id != null ? String(currentUser.id) : "";

    Object.values(localSurveysObj).forEach((localRec) => {
      const ls = localRec.survey;
      if (!ls) return;

      // Strict Engineer Isolation:
      // An engineer must ONLY see their own surveys. Drafts from other engineers are strictly hidden.
      const sPhone = (ls.surveyorPhone || "").trim();
      const sName = (ls.surveyorName || "").trim().toLowerCase();
      const sCreatedBy = String(ls.createdBy || "");

      const matchesPhone = Boolean(userPhone && sPhone && userPhone === sPhone);
      const matchesName = Boolean(userName && sName && userName === sName);
      const matchesCreator = Boolean(userIdStr && sCreatedBy === userIdStr);
      const matchesCreatorPhone = Boolean(userPhone && sCreatedBy === userPhone);

      // If the draft explicitly names another surveyor or phone, do NOT display it to this engineer
      if (sPhone && userPhone && sPhone !== userPhone) return;
      if (sName && userName && sName !== "field surveyor" && sName !== "surveyor" && sName !== userName) return;

      // Only display if ownership matches or created anonymously in this session
      const isOwner = matchesPhone || matchesName || matchesCreator || matchesCreatorPhone || (!sPhone && !sName);
      if (!isOwner) return;

      const existingIdx = combinedSurveys.findIndex((s) => s.id === ls.id);
      if (existingIdx === -1) {
        combinedSurveys.push({
          id: ls.id,
          institution_name: localRec.collegeProfile?.institutionName || "Live Started Draft",
          campus_name: ls.campusName || "Field Draft",
          location: ls.address || "Local Storage",
          surveyor_name: ls.surveyorName || currentUser?.full_name || "Engineer",
          surveyor_phone: ls.surveyorPhone || currentUser?.phone || "",
          status: (ls.status || "DRAFT").toUpperCase(),
          priority: "NORMAL",
          data_quality_score: computeSurveyCompletionPct(localRec),
          created_at: ls.createdAt,
          submitted_at: null,
          is_local_draft: true,
        });
      } else {
        if (combinedSurveys[existingIdx].status === "DRAFT") {
          combinedSurveys[existingIdx].data_quality_score = computeSurveyCompletionPct(localRec);
        }
      }
    });
  }

  const availableYears = useMemo(() => {
    const currentYear = new Date().getFullYear();
    const yearSet = new Set<number>();
    yearSet.add(currentYear);
    yearSet.add(currentYear - 1);

    combinedSurveys.forEach((s) => {
      const dateStr = s.submitted_at || (s as any).updated_at || s.created_at;
      if (dateStr) {
        const d = new Date(dateStr);
        if (!isNaN(d.getTime())) {
          yearSet.add(d.getFullYear());
        }
      }
    });

    return Array.from(yearSet).sort((a, b) => b - a);
  }, [combinedSurveys]);

  const filteredSurveys = combinedSurveys.filter((s) => {
    const matchesSearch =
      (s.institution_name || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
      (s.campus_name || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
      (s.location || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
      (s.surveyor_name || "").toLowerCase().includes(searchTerm.toLowerCase());

    const matchesStatus =
      statusFilter === "ALL" ||
      (statusFilter === "SUBMITTED"
        ? (s.status === "SUBMITTED" || s.status === "ASSIGNED")
        : statusFilter === "APPROVED"
          ? (s.status === "APPROVED" || s.status === "REVIEWED")
          : (s.status || "").toUpperCase() === statusFilter.toUpperCase());

    const matchesPriority =
      priorityFilter === "ALL" ||
      (s.priority || "NORMAL").toUpperCase() === priorityFilter.toUpperCase();

    let matchesMonth = true;
    let matchesYear = true;
    const dateStr = s.submitted_at || (s as any).updated_at || s.created_at;
    if (dateStr) {
      const d = new Date(dateStr);
      if (!isNaN(d.getTime())) {
        if (monthFilter !== "ALL") {
          matchesMonth = d.getMonth() + 1 === Number(monthFilter);
        }
        if (yearFilter !== "ALL") {
          matchesYear = d.getFullYear() === Number(yearFilter);
        }
      } else {
        if (monthFilter !== "ALL" || yearFilter !== "ALL") {
          matchesMonth = false;
          matchesYear = false;
        }
      }
    } else {
      if (monthFilter !== "ALL" || yearFilter !== "ALL") {
        matchesMonth = false;
        matchesYear = false;
      }
    }

    return matchesSearch && matchesStatus && matchesPriority && matchesMonth && matchesYear;
  });

  // Calculate KPI metrics based on combinedSurveys (including active local drafts)
  const totalSurveysCount = combinedSurveys.length;
  const draftsCount = combinedSurveys.filter(
    (s) => (s.status || "").toUpperCase() === "DRAFT"
  ).length;
  const awaitingReviewCount = combinedSurveys.filter(
    (s) =>
      s.status === "SUBMITTED" ||
      s.status === "ASSIGNED" ||
      s.status === "UNDER_ENGINEERING_REVIEW"
  ).length;
  const clarificationCount = combinedSurveys.filter(
    (s) => (s.status || "").toUpperCase() === "CLARIFICATION_REQUIRED"
  ).length;

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center font-sans text-slate-600">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-slate-300 border-t-blue-600 mb-3" />
          <p className="text-xs font-medium">Loading My Survey Workspace...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-800 pb-16">
      {/* Shared Header matching survey pages */}
      <header className="app-header">
        <div className="survey-container px-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href="/engineer" className="flex items-center gap-2">
              <img
                src="/lithon-logo-dark.png"
                alt="Lith-On Energy"
                className="h-8 w-auto object-contain"
              />
              <div>
                <h1 className="text-sm font-extrabold text-slate-900 tracking-tight leading-none">
                  LITH-ON <span className="text-brand-brightblue">BESStimate</span>
                </h1>
                <p className="text-[0.625rem] text-blue-600 font-bold tracking-wider uppercase mt-0.5">
                  Engineer & Survey Portal
                </p>
              </div>
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-blue-600 text-white font-bold text-xs flex items-center justify-center shadow-sm">
              {currentUser?.full_name
                ? currentUser.full_name.substring(0, 2).toUpperCase()
                : "EN"}
            </div>
            <button
              onClick={handleLogout}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800 p-1"
              title="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="survey-container px-4 py-6 pb-24">
        {/* Banner */}
        <div className="mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              {greeting}, {currentUser ? currentUser.full_name.split(" ")[0] : "Engineer"}
            </h1>
            <p className="mt-0.5 text-xs text-slate-600">
              My Work Queue · Field Data Collection · Review Feedback
            </p>
          </div>

          <div className="flex items-center gap-2 self-start md:self-auto">
            <Link
              href="/survey/bill-analyzer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white shadow-xs rounded-xl text-xs font-bold transition-all cursor-pointer"
              title="Stage 1: Compute daily kWh, continuous load, peak demand, and pre-size Solar+BESS from electricity bills before physical survey"
            >
              <FileText className="w-4 h-4" /> Stage 1: Bill Desk Analysis
            </Link>
            <button
              onClick={handleCreateNewSurvey}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white shadow-xs rounded-xl text-xs font-bold transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Stage 2: Site Survey
            </button>
            <button
              onClick={handleManualRefresh}
              disabled={isRefreshing}
              className="inline-flex items-center gap-2 px-3.5 py-2 bg-white border border-slate-200 shadow-sm rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-75"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin text-blue-600" : ""}`} />
              <span>{isRefreshing ? "Refreshing..." : "Refresh Data"}</span>
            </button>
          </div>
        </div>

        {/* Notification Toast Alert */}
        {notification && (
          <div
            className={`mb-4 p-3.5 rounded-xl text-xs font-bold flex items-center justify-between shadow-sm animate-fade-in ${notification.type === "success"
                ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                : notification.type === "error"
                  ? "bg-red-50 text-red-800 border border-red-200"
                  : "bg-blue-50 text-blue-800 border border-blue-200"
              }`}
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{notification.text}</span>
            </div>
            <button onClick={() => setNotification(null)} className="text-slate-400 hover:text-slate-700">
              <XCircle className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* KPI Summary Grid - Focused on Engineer Work Queue */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-0.5">
                My Surveys
              </div>
              <div className="text-xl font-extrabold text-slate-900">{totalSurveysCount}</div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <FileText className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-600 mb-0.5">
                Drafts
              </div>
              <div className="text-xl font-extrabold text-slate-900">{draftsCount}</div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
              <Edit3 className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-600 mb-0.5">
                Awaiting Review
              </div>
              <div className="text-xl font-extrabold text-amber-900">{awaitingReviewCount}</div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Clock className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-purple-600 mb-0.5">
                Clarification
              </div>
              <div className="text-xl font-extrabold text-purple-900">{clarificationCount}</div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </div>
          </div>
        </div>

        {/* Actionable Work Attention Strip ("MY WORK FOCUS") */}
        <div className="mb-6 bg-white border border-slate-200/90 shadow-xs rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-extrabold text-slate-800 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
              <span className="inline-block w-2 h-2 rounded-full bg-blue-600 animate-pulse" />
              My Work Focus:
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {draftsCount > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter("DRAFT");
                    setMonthFilter("ALL");
                    setYearFilter("ALL");
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg border border-blue-200/80 transition-colors cursor-pointer"
                  title="Filter to drafts in progress (all dates)"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />
                  <strong>{draftsCount}</strong> Draft{draftsCount > 1 ? "s" : ""} to Complete
                </button>
              ) : null}

              {clarificationCount > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter("CLARIFICATION_REQUIRED");
                    setMonthFilter("ALL");
                    setYearFilter("ALL");
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-purple-50 hover:bg-purple-100 text-purple-700 font-bold rounded-lg border border-purple-200/80 transition-colors cursor-pointer"
                  title="Filter surveys requiring clarification (all dates)"
                >
                  <AlertTriangle className="w-3.5 h-3.5 text-purple-600" />
                  <strong>{clarificationCount}</strong> Needs Clarification
                </button>
              ) : null}

              {awaitingReviewCount > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter("SUBMITTED");
                    setMonthFilter("ALL");
                    setYearFilter("ALL");
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-700 font-bold rounded-lg border border-amber-200/80 transition-colors cursor-pointer"
                  title="Filter surveys submitted for review (all dates)"
                >
                  <Clock className="w-3.5 h-3.5 text-amber-600" />
                  <strong>{awaitingReviewCount}</strong> In Review
                </button>
              ) : null}

              {draftsCount === 0 && clarificationCount === 0 && awaitingReviewCount === 0 && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-emerald-50 text-emerald-700 font-semibold rounded-lg border border-emerald-200/60">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  All assigned surveys are up to date!
                </span>
              )}
            </div>
          </div>

          {(statusFilter !== "ALL" || monthFilter !== "ALL" || yearFilter !== "ALL" || priorityFilter !== "ALL" || searchTerm) && (
            <button
              type="button"
              onClick={() => {
                setStatusFilter("ALL");
                setMonthFilter("ALL");
                setYearFilter("ALL");
                setPriorityFilter("ALL");
                setSearchTerm("");
              }}
              className="text-[11px] font-bold text-slate-500 hover:text-slate-800 underline underline-offset-2 cursor-pointer"
            >
              Show All Surveys
            </button>
          )}
        </div>

        {/* Filter and Search Bar */}
        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm mb-6 flex flex-col md:flex-row gap-3 justify-between items-center">
          <div className="relative w-full md:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search my surveys or campuses..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-slate-900"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500">
              <Filter className="w-3.5 h-3.5" /> Filters:
              {(searchTerm || statusFilter !== "ALL" || priorityFilter !== "ALL" || monthFilter !== "ALL" || yearFilter !== "ALL") && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm("");
                    setStatusFilter("ALL");
                    setPriorityFilter("ALL");
                    setMonthFilter("ALL");
                    setYearFilter("ALL");
                  }}
                  className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 underline cursor-pointer ml-1"
                  title="Reset all filters to show all surveys"
                >
                  Reset
                </button>
              )}
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold rounded-lg px-2.5 py-1.5 focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              <option value="ALL">All Statuses</option>
              <option value="DRAFT">Drafts (In Progress)</option>
              <option value="SUBMITTED">Submitted / Assigned</option>
              <option value="UNDER_ENGINEERING_REVIEW">Under Review</option>
              <option value="CLARIFICATION_REQUIRED">Clarification Required</option>
              <option value="APPROVED">Approved</option>
            </select>

            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold rounded-lg px-2.5 py-1.5 focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              <option value="ALL">All Priorities</option>
              <option value="HIGH">High Priority</option>
              <option value="NORMAL">Normal Priority</option>
              <option value="CRITICAL">Critical Priority</option>
            </select>

            <select
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold rounded-lg px-2.5 py-1.5 focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              <option value="ALL">All Months</option>
              <option value="1">Jan</option>
              <option value="2">Feb</option>
              <option value="3">Mar</option>
              <option value="4">Apr</option>
              <option value="5">May</option>
              <option value="6">Jun</option>
              <option value="7">Jul</option>
              <option value="8">Aug</option>
              <option value="9">Sep</option>
              <option value="10">Oct</option>
              <option value="11">Nov</option>
              <option value="12">Dec</option>
            </select>

            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold rounded-lg px-2.5 py-1.5 focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              <option value="ALL">All Years</option>
              {availableYears.map((yr) => (
                <option key={yr} value={String(yr)}>
                  {yr}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Surveys Table */}
        {filteredSurveys.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center shadow-xs">
            {combinedSurveys.length > 0 && (monthFilter !== "ALL" || yearFilter !== "ALL") ? (
              <>
                <div className="w-12 h-12 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-3">
                  <Calendar className="w-6 h-6" />
                </div>
                <h3 className="text-sm font-bold text-slate-900">
                  No Surveys for {monthFilter !== "ALL" ? MONTH_NAMES[monthFilter] : ""} {yearFilter !== "ALL" ? yearFilter : ""}
                </h3>
                <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
                  Your work queue is currently filtered to{" "}
                  <strong className="text-slate-700">
                    {monthFilter !== "ALL" ? MONTH_NAMES[monthFilter] : "All Months"}{" "}
                    {yearFilter !== "ALL" ? yearFilter : "All Years"}
                  </strong>
                  . You have <strong className="text-blue-700">{combinedSurveys.length} survey{combinedSurveys.length > 1 ? "s" : ""}</strong> recorded across other periods.
                </p>
                <div className="mt-4 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMonthFilter("ALL");
                      setYearFilter("ALL");
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-lg shadow-sm transition-colors cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    View All Months & Years ({combinedSurveys.length})
                  </button>
                </div>
              </>
            ) : combinedSurveys.length > 0 ? (
              <>
                <ShieldAlert className="w-10 h-10 text-slate-400 mx-auto mb-2" />
                <h3 className="text-sm font-semibold text-slate-900">No Matching Surveys</h3>
                <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
                  No surveys match your current status or search filter in your work queue.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm("");
                    setStatusFilter("ALL");
                    setPriorityFilter("ALL");
                    setMonthFilter("ALL");
                    setYearFilter("ALL");
                  }}
                  className="mt-3 text-xs text-blue-600 font-bold hover:underline cursor-pointer"
                >
                  Reset All Filters
                </button>
              </>
            ) : (
              <>
                <ShieldAlert className="w-10 h-10 text-slate-400 mx-auto mb-2" />
                <h3 className="text-sm font-semibold text-slate-900">No Surveys in Work Queue</h3>
                <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
                  There are currently no assigned surveys or drafts in your work queue. Click &quot;Start New Survey&quot; above to begin.
                </p>
              </>
            )}
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="p-3.5">Institution / Campus</th>
                    <th className="p-3.5">Status & Feasibility</th>
                    <th className="p-3.5">Data Quality</th>
                    <th className="p-3.5">Last Activity</th>
                    <th className="p-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSurveys.map((survey) => {
                    const feasibility = survey.feasibility_status || "AMBER";
                    const priority = survey.priority || "NORMAL";
                    const qualityScore =
                      survey.data_quality_score != null && !isNaN(Number(survey.data_quality_score))
                        ? Math.min(100, Math.max(0, Math.round(Number(survey.data_quality_score))))
                        : 0;
                    const statusUpper = (survey.status || "DRAFT").toUpperCase();

                    return (
                      <tr key={survey.id} className="hover:bg-slate-50/70 transition-colors">
                        {/* Institution / Campus Column */}
                        <td className="p-3.5 align-top">
                          <div className="flex items-center gap-1.5 flex-wrap mb-0.5">
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                              <Building2 className="w-3 h-3 text-slate-400" />
                              {survey.campus_name || "Main Campus"}
                            </span>
                            {survey.is_local_draft ? (
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-amber-50 text-amber-700 border border-amber-200"
                                title="Stored on this browser/device only. Not yet synced to cloud database."
                              >
                                <HardDrive className="w-2.5 h-2.5 text-amber-600" /> ⚠ Local Only
                              </span>
                            ) : (
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/60"
                                title="Synced to cloud database."
                              >
                                <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600" /> ✓ Synced
                              </span>
                            )}
                          </div>
                          <div className="font-bold text-slate-900 text-sm">{survey.institution_name}</div>
                          <div className="text-[11px] text-slate-500 line-clamp-1">{survey.location}</div>
                        </td>

                        {/* Status & Feasibility Column */}
                        <td className="p-3.5 align-top space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`px-2.5 py-0.5 border rounded-full text-[10px] font-extrabold uppercase ${statusUpper === "DRAFT"
                                  ? "bg-slate-100 text-slate-700 border-slate-300"
                                  : statusUpper === "CLARIFICATION_REQUIRED"
                                    ? "bg-purple-50 text-purple-700 border-purple-200"
                                    : statusUpper === "APPROVED"
                                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                      : "bg-blue-50 text-blue-700 border-blue-200"
                                }`}
                            >
                              {(survey.status || "DRAFT").replace(/_/g, " ")}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${priority === "HIGH" || priority === "CRITICAL"
                                  ? "bg-red-50 text-red-700 border border-red-200"
                                  : "bg-slate-100 text-slate-600 border border-slate-200"
                                }`}
                            >
                              {priority}
                            </span>
                          </div>

                          <div className="text-[11px] font-bold">
                            {feasibility === "GREEN" ? (
                              <span className="text-emerald-700 flex items-center gap-1">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> Tech: Pass
                              </span>
                            ) : feasibility === "AMBER" ? (
                              <span
                                className="text-amber-700 flex items-center gap-1"
                                title="Automated check: review required on electrical/physical parameters"
                              >
                                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" /> Tech: Conditional
                              </span>
                            ) : (
                              <span className="text-red-700 flex items-center gap-1">
                                <ShieldAlert className="w-3.5 h-3.5 text-red-600 shrink-0" /> Tech: Hard Blocker
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Data Quality Column */}
                        <td className="p-3.5 align-top min-w-[120px]">
                          <div className="flex justify-between items-center text-[10px] text-slate-500 font-bold mb-1">
                            <span>Completion</span>
                            <span className="text-slate-900">{qualityScore}%</span>
                          </div>
                          <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${qualityScore >= 90
                                  ? "bg-emerald-500"
                                  : qualityScore >= 75
                                    ? "bg-amber-500"
                                    : qualityScore > 0
                                      ? "bg-red-500"
                                      : "bg-slate-300"
                                }`}
                              style={{ width: `${qualityScore}%` }}
                            />
                          </div>
                        </td>

                        {/* Last Activity Column */}
                        <td className="p-3.5 align-top">
                          <div className="text-[11px] text-slate-700 font-semibold flex items-center gap-1">
                            <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                            <FormattedDate
                              date={survey.submitted_at || survey.updated_at || survey.created_at}
                              fallback="Recently"
                            />
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {survey.submitted_at ? "Submitted date" : "Started date"}
                          </div>
                        </td>

                        {/* Actions Column */}
                        <td className="p-3.5 align-top text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            {/* DRAFT: Continue Survey */}
                            {statusUpper === "DRAFT" && (
                              <Link
                                href={`/survey/${survey.id}/site-info`}
                                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg shadow-xs transition-colors cursor-pointer"
                                title="Continue data entry for this survey draft"
                              >
                                <Edit3 className="w-3.5 h-3.5" /> Continue Survey <ArrowRight className="w-3.5 h-3.5" />
                              </Link>
                            )}

                            {/* CLARIFICATION_REQUIRED: Resolve Clarification */}
                            {statusUpper === "CLARIFICATION_REQUIRED" && (
                              <Link
                                href={`/survey/${survey.id}/site-info`}
                                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-lg shadow-xs transition-colors cursor-pointer"
                                title="Address admin reviewer's clarification feedback"
                              >
                                <AlertTriangle className="w-3.5 h-3.5" /> Resolve Clarification <ArrowRight className="w-3.5 h-3.5" />
                              </Link>
                            )}

                            {/* SUBMITTED / ASSIGNED / UNDER REVIEW */}
                            {(statusUpper === "SUBMITTED" ||
                              statusUpper === "ASSIGNED" ||
                              statusUpper === "UNDER_ENGINEERING_REVIEW") && (
                                <div className="inline-flex items-center gap-1.5">
                                  <Link
                                    href={`/survey/${survey.id}/site-info?readonly=true`}
                                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                                    title="View survey submission (Read-Only)"
                                  >
                                    <Eye className="w-3.5 h-3.5 text-slate-500" /> View Submission
                                  </Link>
                                  <Link
                                    href={`/report/survey/${survey.id}`}
                                    className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200/80 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                                    title="Preliminary feasibility report"
                                  >
                                    Report
                                  </Link>
                                </div>
                              )}

                            {/* APPROVED / REVIEWED */}
                            {(statusUpper === "APPROVED" || statusUpper === "REVIEWED") && (
                              <div className="inline-flex items-center gap-1.5">
                                <Link
                                  href={`/report/survey/${survey.id}`}
                                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow-xs transition-colors cursor-pointer"
                                  title="View finalized executive BESS feasibility report"
                                >
                                  <FileText className="w-3.5 h-3.5" /> View Final Report <ArrowRight className="w-3.5 h-3.5" />
                                </Link>
                                <Link
                                  href={`/survey/${survey.id}/site-info?readonly=true`}
                                  className="inline-flex items-center justify-center p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-medium rounded-lg transition-colors cursor-pointer"
                                  title="View survey form archive"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </Link>
                              </div>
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
      </main>
    </div>
  );
}
