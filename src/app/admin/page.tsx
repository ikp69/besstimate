"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Users,
  UserPlus,
  Shield,
  FileCheck,
  Zap,
  LogOut,
  RefreshCw,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Activity,
  User,
  UserCheck,
  UserX,
  Mail,
  Lock,
  ArrowRight,
  Search,
  Filter,
  Clock,
  FileText,
  Building2,
  ShieldAlert,
  AlertTriangle,
  Trash2,
  Eye,
  Edit3,
  ChevronDown,
  X,
  HardDrive,
  MoreVertical,
  Calendar,
  ArrowUpDown,
  Sliders,
} from "lucide-react";
import { clearCachedUser, getCachedUser, setCachedUser } from "@/lib/offline-auth";
import { FormattedDate } from "@/components/besstimate/FormattedDate";
import { useSurveys, computeSurveyCompletionPct } from "@/lib/survey-context";
import { ConfirmationModal } from "@/components/besstimate/ConfirmationModal";
import { AdminAssumptionsManager } from "@/components/admin/AdminAssumptionsManager";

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

export default function AdminPage() {
  const router = useRouter();
  const { surveys: localSurveys, deleteSurvey: deleteLocalSurvey } = useSurveys();
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"users" | "surveys" | "assumptions">("surveys");

  // Data states
  const [users, setUsers] = useState<any[]>([]);
  const [surveys, setSurveys] = useState<any[]>([]);
  const [engineers, setEngineers] = useState<any[]>([]);

  // Deletion modal states
  const [surveyToDelete, setSurveyToDelete] = useState<any | null>(null);
  const [userToDelete, setUserToDelete] = useState<any | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Quick Onboard Modal state
  const [onboardModal, setOnboardModal] = useState<{
    isOpen: boolean;
    name: string;
    phone: string;
    email: string;
    password: string;
    loading: boolean;
    error: string | null;
  } | null>(null);

  // Notification Toast state
  const [notification, setNotification] = useState<{ type: "success" | "info" | "error"; text: string } | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Action Menu dropdown state & Survey Assignment modal state
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [menuPosition, setMenuPosition] = useState<{ top: number; right: number; openUpwards?: boolean } | null>(null);
  const [surveyToAssign, setSurveyToAssign] = useState<any | null>(null);
  const [selectedEngineerId, setSelectedEngineerId] = useState<string>("");
  const [isAssigning, setIsAssigning] = useState(false);

  useEffect(() => {
    const handleClose = () => {
      setOpenMenuId(null);
      setMenuPosition(null);
    };
    if (openMenuId) {
      window.addEventListener("scroll", handleClose, true);
      window.addEventListener("resize", handleClose);
      return () => {
        window.removeEventListener("scroll", handleClose, true);
        window.removeEventListener("resize", handleClose);
      };
    }
  }, [openMenuId]);

  // Survey Filter states
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [priorityFilter, setPriorityFilter] = useState("ALL");
  const [engineerFilter, setEngineerFilter] = useState("ALL");
  const [monthFilter, setMonthFilter] = useState(() => String(new Date().getMonth() + 1));
  const [yearFilter, setYearFilter] = useState(() => String(new Date().getFullYear()));
  const [sortBy, setSortBy] = useState("NEWEST");

  // User Accounts Registry filter states
  const [userSearchTerm, setUserSearchTerm] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState("ALL");
  const [userStatusFilter, setUserStatusFilter] = useState("ALL");
  const [greeting, setGreeting] = useState("Welcome");

  const handleViewEngineerSurveys = (engineerId: number | string) => {
    setEngineerFilter(String(engineerId));
    setMonthFilter("ALL");
    setYearFilter("ALL");
    setActiveTab("surveys");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Create User Form state
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("ENGINEER");
  const [createLoading, setCreateLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    const hour = new Date().getHours();
    if (hour < 12) setGreeting("Good morning");
    else if (hour < 17) setGreeting("Good afternoon");
    else setGreeting("Good evening");

    initPortal();
  }, []);

  const showToast = (text: string, type: "success" | "info" | "error" = "success") => {
    setNotification({ text, type });
    setTimeout(() => {
      setNotification(null);
    }, 4500);
  };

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

      // Strict RBAC Protection: Engineers cannot access Admin Portal
      if (user.role !== "ADMIN" && user.role !== "SUPERADMIN") {
        router.replace("/engineer");
        return;
      }

      setCurrentUser(user);
      await loadData();
    } catch (err) {
      console.error("Portal initialization error:", err);
    } finally {
      setLoading(false);
    }
  };

  const loadData = async () => {
    try {
      const [uRes, sRes, eRes] = await Promise.all([
        fetch("/api/admin/users"),
        fetch("/api/surveys"),
        fetch("/api/engineers"),
      ]);

      if (sRes && sRes.ok) {
        const d = await sRes.json();
        setSurveys(d.surveys || []);
      } else {
        setSurveys([]);
      }

      if (uRes && uRes.ok) {
        const d = await uRes.json();
        setUsers(d.users || []);
      }

      if (eRes && eRes.ok) {
        const d = await eRes.json();
        setEngineers(d.engineers || []);
      }
    } catch (e) {
      console.error("Failed to load data from MySQL database:", e);
    }
  };

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    await loadData();
    setTimeout(() => {
      setIsRefreshing(false);
      showToast("Data refreshed successfully.", "info");
    }, 600);
  };

  const handleDeleteSurvey = async () => {
    if (!surveyToDelete) return;
    setIsDeleting(true);
    const targetId = surveyToDelete.id;
    const targetName = surveyToDelete.institution_name || "Survey";

    try {
      // 1. Delete from server database (if stored there)
      const res = await fetch(`/api/surveys?id=${targetId}`, {
        method: "DELETE",
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Failed to delete survey");
      }

      // 2. Cascade delete from local SurveyContext and localStorage
      if (deleteLocalSurvey) {
        deleteLocalSurvey(targetId);
      }

      if (typeof window !== "undefined") {
        try {
          const raw = localStorage.getItem("besstimate_surveys_v2");
          if (raw) {
            const parsed = JSON.parse(raw);
            delete parsed[targetId];
            localStorage.setItem("besstimate_surveys_v2", JSON.stringify(parsed));
          }
        } catch (e) {
          console.error("Local survey cleanup error:", e);
        }
      }

      // 3. Remove from admin table state and refresh portal data
      setSurveys((prev) => prev.filter((s) => s.id !== targetId));
      showToast(`Survey "${targetName}" has been deleted.`, "success");
      setSurveyToDelete(null);
      await loadData();
    } catch (err: any) {
      console.error("Delete survey error:", err);
      showToast(err.message || "Failed to delete survey.", "error");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!userToDelete) return;
    setIsDeleting(true);
    const targetName = userToDelete.full_name || userToDelete.username || "User Account";
    try {
      const res = await fetch(`/api/admin/users?id=${userToDelete.id}`, {
        method: "DELETE",
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete user account.");

      setUsers((prev) => prev.filter((u) => u.id !== userToDelete.id));
      showToast(`User Account "${targetName}" has been deleted.`, "success");
      setUserToDelete(null);
      await loadData();
    } catch (err: any) {
      console.error("Delete user error:", err);
      showToast(err.message || `Failed to delete ${targetName}`, "error");
      setUserToDelete(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setCreateLoading(true);

    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone,
          email,
          full_name: fullName,
          password,
          role,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create user.");

      setFeedback({ type: "success", text: data.message });
      setFullName("");
      setPhone("");
      setEmail("");
      setPassword("");
      await loadData();
    } catch (err: any) {
      setFeedback({ type: "error", text: err.message });
    } finally {
      setCreateLoading(false);
    }
  };

  const handleToggleUserStatus = async (userId: number, currentStatus: number) => {
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: userId, is_active: currentStatus ? 0 : 1 }),
      });
      if (res.ok) {
        await loadData();
      }
    } catch (err) {
      console.error("Toggle error:", err);
    }
  };

  const handleAssignSurvey = async (surveyId: string, engineerId: number) => {
    try {
      const res = await fetch("/api/surveys/assign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ survey_id: surveyId, engineer_id: engineerId }),
      });
      const data = await res.json();
      if (res.ok) {
        showToast(data.message || "Survey assigned successfully.", "success");
        await loadData();
      } else {
        showToast(data.error || "Failed to assign survey.", "error");
      }
    } catch (err) {
      console.error("Assign error:", err);
      showToast("Failed to assign survey due to a network error.", "error");
    }
  };

  const confirmAssignSurvey = async () => {
    if (!surveyToAssign || !selectedEngineerId) return;
    setIsAssigning(true);
    await handleAssignSurvey(surveyToAssign.id, Number(selectedEngineerId));
    setIsAssigning(false);
    setSurveyToAssign(null);
    setSelectedEngineerId("");
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (openMenuId && !(e.target as HTMLElement).closest(".admin-action-menu-container")) {
        setOpenMenuId(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [openMenuId]);

  const openOnboardModal = (name: string, phone: string) => {
    const safeName = name && name !== "Field Surveyor" ? name.trim() : "";
    const safeSlug = safeName
      ? safeName.toLowerCase().replace(/[^a-z0-9]+/g, ".")
      : phone ? `engineer.${phone.slice(-4)}` : "engineer";
    const defaultEmail = `${safeSlug}@lithon.com`;

    setOnboardModal({
      isOpen: true,
      name: safeName,
      phone: phone ? phone.trim() : "",
      email: defaultEmail,
      password: "LithOn@2026",
      loading: false,
      error: null,
    });
  };

  const handleOnboardSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onboardModal) return;

    if (!onboardModal.phone || !onboardModal.name || !onboardModal.email || !onboardModal.password) {
      setOnboardModal((prev) => (prev ? { ...prev, error: "Please fill in all required fields." } : null));
      return;
    }

    setOnboardModal((prev) => (prev ? { ...prev, loading: true, error: null } : null));

    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: onboardModal.phone.trim(),
          email: onboardModal.email.trim(),
          full_name: onboardModal.name.trim(),
          password: onboardModal.password,
          role: "ENGINEER",
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create engineer account.");

      showToast(`Engineer account created for ${onboardModal.name}! Surveys linked.`, "success");
      setOnboardModal(null);
      await loadData();
    } catch (err: any) {
      setOnboardModal((prev) => (prev ? { ...prev, loading: false, error: err.message || "Failed to create account" } : null));
    }
  };

  const handleSwitchToTabOnboard = () => {
    if (!onboardModal) return;
    setFullName(onboardModal.name);
    setPhone(onboardModal.phone);
    setEmail(onboardModal.email);
    setPassword(onboardModal.password || "LithOn@2026");
    setRole("ENGINEER");
    setActiveTab("users");
    const person = onboardModal.name;
    setOnboardModal(null);
    showToast(`Pre-filled registration for ${person || "surveyor"} in Engineer Management.`, "info");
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

  const isAdmin = currentUser?.role === "ADMIN" || currentUser?.role === "SUPERADMIN";

  const combinedSurveys = [...surveys];
  if (localSurveys) {
    Object.values(localSurveys).forEach((localRec) => {
      const ls = localRec.survey;
      if (!ls) return;
      const existingIdx = combinedSurveys.findIndex((s) => s.id === ls.id);
      if (existingIdx === -1) {
        combinedSurveys.push({
          id: ls.id,
          institution_name: localRec.collegeProfile?.institutionName?.trim() || "Live Started Draft",
          campus_name: ls.campusName?.trim() || "Field Draft",
          location: ls.address?.trim() || "Local Storage",
          surveyor_name: ls.surveyorName?.trim() || "Surveyor",
          surveyor_phone: ls.surveyorPhone?.trim() || "",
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

  const filteredSurveys = combinedSurveys
    .filter((s) => {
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

      const matchesEngineer =
        engineerFilter === "ALL" ||
        (engineerFilter === "UNASSIGNED"
          ? !s.engineer_id && !s.engineer_name
          : String(s.engineer_id) === String(engineerFilter));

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

      return matchesSearch && matchesStatus && matchesPriority && matchesEngineer && matchesMonth && matchesYear;
    })
    .sort((a, b) => {
      if (sortBy === "NEWEST") {
        const dateA = new Date(a.submitted_at || (a as any).updated_at || a.created_at || 0).getTime();
        const dateB = new Date(b.submitted_at || (b as any).updated_at || b.created_at || 0).getTime();
        return dateB - dateA;
      }
      if (sortBy === "OLDEST") {
        const dateA = new Date(a.submitted_at || (a as any).updated_at || a.created_at || 0).getTime();
        const dateB = new Date(b.submitted_at || (b as any).updated_at || b.created_at || 0).getTime();
        return dateA - dateB;
      }
      if (sortBy === "NAME_ASC") {
        return (a.institution_name || "").localeCompare(b.institution_name || "");
      }
      if (sortBy === "NAME_DESC") {
        return (b.institution_name || "").localeCompare(a.institution_name || "");
      }
      if (sortBy === "COMPLETION_DESC") {
        return (Number(b.data_quality_score) || 0) - (Number(a.data_quality_score) || 0);
      }
      if (sortBy === "COMPLETION_ASC") {
        return (Number(a.data_quality_score) || 0) - (Number(b.data_quality_score) || 0);
      }
      if (sortBy === "PRIORITY") {
        const weights: Record<string, number> = { CRITICAL: 3, HIGH: 2, NORMAL: 1, LOW: 0 };
        const wA = weights[(a.priority || "NORMAL").toUpperCase()] || 0;
        const wB = weights[(b.priority || "NORMAL").toUpperCase()] || 0;
        return wB - wA;
      }
      return 0;
    });

  const filteredUsers = users.filter((u) => {
    // Exclude Admin and Superadmin users from Engineer Management registry
    if (u.role === "ADMIN" || u.role === "SUPERADMIN") return false;

    const matchesSearch =
      (u.full_name || "").toLowerCase().includes(userSearchTerm.toLowerCase()) ||
      (u.username || "").toLowerCase().includes(userSearchTerm.toLowerCase()) ||
      (u.email || "").toLowerCase().includes(userSearchTerm.toLowerCase());

    const matchesRole =
      userRoleFilter === "ALL" || (u.role || "").toUpperCase() === userRoleFilter.toUpperCase();

    const matchesStatus =
      userStatusFilter === "ALL" ||
      (userStatusFilter === "ACTIVE" && u.is_active) ||
      (userStatusFilter === "INACTIVE" && !u.is_active);

    return matchesSearch && matchesRole && matchesStatus;
  });

  // Helper: check if surveyor is registered in users table
  const isSurveyorRegistered = (survey: any) => {
    return users.some((u) => {
      const matchId = survey.created_by && Number(u.id) === Number(survey.created_by);
      const matchPhone = survey.surveyor_phone && u.phone && u.phone.trim() === survey.surveyor_phone.trim();
      const matchName = survey.surveyor_name && u.full_name && u.full_name.trim().toLowerCase() === survey.surveyor_name.trim().toLowerCase();
      return matchId || matchPhone || matchName;
    });
  };

  // Calculate KPI metrics using combinedSurveys so all local and remote surveys count
  const totalSurveysCount = combinedSurveys.length;
  const pendingReview = combinedSurveys.filter(
    (s) =>
      s.status === "SUBMITTED" ||
      s.status === "ASSIGNED" ||
      s.status === "UNDER_ENGINEERING_REVIEW"
  ).length;
  const clarificationReq = combinedSurveys.filter(
    (s) => s.status === "CLARIFICATION_REQUIRED"
  ).length;
  const reviewed = combinedSurveys.filter(
    (s) => s.status === "REVIEWED" || s.status === "APPROVED"
  ).length;
  const localOnlyCount = combinedSurveys.filter((s) => s.is_local_draft).length;

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center font-sans text-slate-600">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-slate-300 border-t-blue-600 mb-3" />
          <p className="text-xs font-medium">Loading Survey Control Center...</p>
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
            <Link href="/admin" className="flex items-center gap-2">
              <img
                src="/lithon-logo-dark.png"
                alt="Lith-On Energy"
                className="h-8 w-auto object-contain"
              />
              <div>
                <h1 className="text-sm font-extrabold text-slate-900 tracking-tight leading-none">
                  LITH-ON <span className="text-brand-brightblue">BESStimate</span>
                </h1>
                <p className="text-[0.625rem] text-amber-600 font-bold tracking-wider uppercase mt-0.5">
                  Admin & Review Portal
                </p>
              </div>
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <div
              className={`w-8 h-8 rounded-full text-white font-bold text-xs flex items-center justify-center shadow-sm ${isAdmin ? "bg-amber-500" : "bg-blue-600"
                }`}
            >
              {currentUser?.full_name
                ? currentUser.full_name.substring(0, 2).toUpperCase()
                : isAdmin
                  ? "AD"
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
              {greeting}, {currentUser ? currentUser.full_name.split(" ")[0] : "Admin"}
            </h1>
            <p className="mt-0.5 text-xs text-slate-600">
              System overview · Survey review · Engineer management
            </p>
          </div>

          <button
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-white border border-slate-200 shadow-sm rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors self-start md:self-auto cursor-pointer disabled:opacity-75"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin text-blue-600" : ""}`} />
            <span>{isRefreshing ? "Refreshing..." : "Refresh Data"}</span>
          </button>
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

        {/* Tab Navigation */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2 mb-6">
          <button
            onClick={() => setActiveTab("surveys")}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${activeTab === "surveys"
                ? "bg-blue-600 text-white shadow-md shadow-blue-500/20"
                : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
              }`}
          >
            <FileText className="w-3.5 h-3.5" /> Surveys & Engineering Reviews ({combinedSurveys.length})
          </button>

          <button
            onClick={() => setActiveTab("users")}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${activeTab === "users"
                ? "bg-blue-600 text-white shadow-md shadow-blue-500/20"
                : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
              }`}
          >
            <Users className="w-3.5 h-3.5" /> Engineer Management ({users.filter((u) => u.role !== "ADMIN" && u.role !== "SUPERADMIN").length})
          </button>

          <button
            onClick={() => setActiveTab("assumptions")}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${activeTab === "assumptions"
                ? "bg-blue-600 text-white shadow-md shadow-blue-500/20"
                : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
              }`}
          >
            <Sliders className="w-3.5 h-3.5" /> Assumptions &amp; Commercial Benchmarks
          </button>
        </div>

        {/* TAB 1: Unified Surveys & Reviews Matrix */}
        {activeTab === "surveys" && (
          <div>
            {/* KPI Summary Grid */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-0.5">
                    Total Surveys
                  </div>
                  <div className="text-xl font-extrabold text-slate-900">{totalSurveysCount}</div>
                </div>
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                  <FileText className="w-5 h-5" />
                </div>
              </div>

              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-amber-600 mb-0.5">
                    Pending Review
                  </div>
                  <div className="text-xl font-extrabold text-amber-900">{pendingReview}</div>
                </div>
                <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                  <Clock className="w-5 h-5" />
                </div>
              </div>

              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 mb-0.5">
                    Reviewed / Approved
                  </div>
                  <div className="text-xl font-extrabold text-emerald-900">{reviewed}</div>
                </div>
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
              </div>

              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-purple-600 mb-0.5">
                    Clarification
                  </div>
                  <div className="text-xl font-extrabold text-purple-900">{clarificationReq}</div>
                </div>
                <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
                  <AlertTriangle className="w-5 h-5" />
                </div>
              </div>
            </div>

            {/* Actionable Attention Strip ("NEEDS YOUR ATTENTION") */}
            <div className="mb-6 bg-white border border-slate-200/90 shadow-xs rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-extrabold text-slate-800 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                  <span className="inline-block w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                  Needs Your Attention:
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {pendingReview > 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setStatusFilter("SUBMITTED");
                        setMonthFilter("ALL");
                        setYearFilter("ALL");
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold rounded-lg border border-amber-200/80 transition-colors cursor-pointer"
                      title="Filter surveys awaiting admin review (all dates)"
                    >
                      <Clock className="w-3.5 h-3.5 text-amber-600" />
                      <strong>{pendingReview}</strong> Awaiting Review
                    </button>
                  ) : null}

                  {combinedSurveys.some((s) => s.clarification_resolved_by && s.status === "SUBMITTED") && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-purple-50 text-purple-800 font-bold rounded-lg border border-purple-200 text-xs shadow-2xs">
                      <span className="w-2 h-2 rounded-full bg-purple-600 animate-pulse" />
                      <span>Clarification re-submitted by <strong>{combinedSurveys.find((s) => s.clarification_resolved_by)?.clarification_resolved_by}</strong> (Ready for Final Sign-Off)</span>
                    </span>
                  )}

                  {clarificationReq > 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setStatusFilter("CLARIFICATION_REQUIRED");
                        setMonthFilter("ALL");
                        setYearFilter("ALL");
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-purple-50 hover:bg-purple-100 text-purple-800 font-bold rounded-lg border border-purple-200/80 transition-colors cursor-pointer"
                      title="Filter surveys requiring clarification (all dates)"
                    >
                      <AlertTriangle className="w-3.5 h-3.5 text-purple-600" />
                      <strong>{clarificationReq}</strong> In Clarification
                    </button>
                  ) : null}

                  {localOnlyCount > 0 ? (
                    <span
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-amber-50 text-amber-800 font-bold rounded-lg border border-amber-200/80"
                      title="Local-only drafts stored on this browser not yet synced to database"
                    >
                      <HardDrive className="w-3.5 h-3.5 text-amber-600" />
                      <strong>{localOnlyCount}</strong> Unsynced Local Draft{localOnlyCount > 1 ? "s" : ""}
                    </span>
                  ) : null}

                  {pendingReview === 0 && clarificationReq === 0 && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-emerald-50 text-emerald-700 font-semibold rounded-lg border border-emerald-200/60">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      All survey queues are up to date!
                    </span>
                  )}
                </div>
              </div>

              {(statusFilter !== "ALL" || monthFilter !== "ALL" || yearFilter !== "ALL" || priorityFilter !== "ALL" || engineerFilter !== "ALL" || searchTerm || sortBy !== "NEWEST") && (
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter("ALL");
                    setMonthFilter("ALL");
                    setYearFilter("ALL");
                    setPriorityFilter("ALL");
                    setEngineerFilter("ALL");
                    setSearchTerm("");
                    setSortBy("NEWEST");
                  }}
                  className="text-[11px] font-bold text-slate-500 hover:text-slate-800 underline underline-offset-2 cursor-pointer"
                >
                  Show All Surveys
                </button>
              )}
            </div>

            {/* Filter and Search Bar */}
            <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm mb-6 flex flex-col lg:flex-row gap-3 justify-between items-center">
              <div className="flex flex-col sm:flex-row items-center gap-2 w-full lg:w-auto">
                <div className="relative w-full sm:w-60">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search surveys or campuses..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full pl-8 pr-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-slate-900"
                  />
                </div>

                {/* Sort By Dropdown placed right next to Search */}
                <div className="relative w-full sm:w-auto">
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className="w-full sm:w-auto bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold rounded-lg pl-7 pr-7 py-1.5 focus:ring-2 focus:ring-blue-500 cursor-pointer appearance-none"
                    title="Sort surveys"
                  >
                    <option value="NEWEST">Newest First</option>
                    <option value="OLDEST">Oldest First</option>
                    <option value="NAME_ASC">Name (A – Z)</option>
                    <option value="NAME_DESC">Name (Z – A)</option>
                    <option value="COMPLETION_DESC">Highest Data Quality</option>
                    <option value="COMPLETION_ASC">Lowest Data Quality</option>
                    <option value="PRIORITY">Priority (Critical First)</option>
                  </select>
                  <ArrowUpDown className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
                  <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-400 pointer-events-none" />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 w-full lg:w-auto">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500">
                  <Filter className="w-3.5 h-3.5" /> Filters:
                  {(searchTerm || statusFilter !== "ALL" || priorityFilter !== "ALL" || engineerFilter !== "ALL" || monthFilter !== "ALL" || yearFilter !== "ALL" || sortBy !== "NEWEST") && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchTerm("");
                        setStatusFilter("ALL");
                        setPriorityFilter("ALL");
                        setEngineerFilter("ALL");
                        setMonthFilter("ALL");
                        setYearFilter("ALL");
                        setSortBy("NEWEST");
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
                  <option value="DRAFT">Draft</option>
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
                  value={engineerFilter}
                  onChange={(e) => setEngineerFilter(e.target.value)}
                  className="bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold rounded-lg px-2.5 py-1.5 focus:ring-2 focus:ring-blue-500 cursor-pointer"
                >
                  <option value="ALL">All Engineers</option>
                  <option value="UNASSIGNED">Unassigned Only</option>
                  {engineers.map((eng) => (
                    <option key={eng.id} value={eng.id}>
                      {eng.full_name}
                    </option>
                  ))}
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

            {/* Surveys Matrix Table */}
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
                      Currently filtered to{" "}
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
                      No surveys match your current filter parameters.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchTerm("");
                        setStatusFilter("ALL");
                        setPriorityFilter("ALL");
                        setEngineerFilter("ALL");
                        setMonthFilter("ALL");
                        setYearFilter("ALL");
                        setSortBy("NEWEST");
                      }}
                      className="mt-3 text-xs text-blue-600 font-bold hover:underline cursor-pointer"
                    >
                      Reset All Filters
                    </button>
                  </>
                ) : (
                  <>
                    <ShieldAlert className="w-10 h-10 text-slate-400 mx-auto mb-2" />
                    <h3 className="text-sm font-semibold text-slate-900">No Surveys in Database</h3>
                    <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
                      There are currently no surveys recorded in the system.
                    </p>
                  </>
                )}
              </div>
            ) : (
              <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="overflow-x-auto min-h-[300px]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider border-b border-slate-200">
                      <tr>
                        <th className="p-3.5">Institution / Campus</th>
                        <th className="p-3.5">Assigned Engineer</th>
                        <th className="p-3.5">Status & Feasibility</th>
                        <th className="p-3.5">Data Quality</th>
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
                              <div className="text-[10px] text-slate-400 mt-1 flex items-center gap-1">
                                <Clock className="w-3 h-3 text-slate-400" />
                                Submitted: <FormattedDate date={survey.submitted_at || survey.created_at} fallback="28 Sep 2026" />
                              </div>
                              {survey.clarification_resolved_by ? (
                                <div className="mt-1 text-[10px] font-semibold text-purple-700 flex items-center gap-1">
                                  <span className="w-1.5 h-1.5 rounded-full bg-purple-600 shrink-0" />
                                  <span>Clarification re-submitted by <strong className="text-purple-900">{survey.clarification_resolved_by}</strong></span>
                                </div>
                              ) : (survey.submitted_by_name && survey.submitted_by_name !== survey.surveyor_name) ? (
                                <div className="mt-0.5 text-[10px] text-slate-500 font-medium flex items-center gap-1">
                                  <span>By: <strong>{survey.submitted_by_name}</strong></span>
                                </div>
                              ) : null}
                            </td>

                            {/* Assigned Engineer Column */}
                            <td className="p-3.5 align-top space-y-1">
                              {(() => {
                                const assignedEngineerName =
                                  survey.engineer_name ||
                                  (survey.engineer_id
                                    ? engineers.find((e: any) => String(e.id) === String(survey.engineer_id))?.full_name
                                    : null);
                                const assignedEngineerPhone =
                                  survey.engineer_phone ||
                                  (survey.engineer_id
                                    ? engineers.find((e: any) => String(e.id) === String(survey.engineer_id))?.phone
                                    : "");
                                const assignedEngineerEmail =
                                  survey.engineer_email ||
                                  (survey.engineer_id
                                    ? engineers.find((e: any) => String(e.id) === String(survey.engineer_id))?.email
                                    : "");

                                const surveyorName = survey.surveyor_name || "";
                                const surveyorPhone = survey.surveyor_phone || "";
                                const isSurveyorReg = isSurveyorRegistered(survey);

                                return (
                                  <div>
                                    {assignedEngineerName ? (
                                      <div>
                                        <div className="font-bold text-slate-900 text-xs flex items-center gap-1.5 flex-wrap">
                                          <UserCheck className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                                          <span>{assignedEngineerName}</span>
                                          <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[9px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                            Engineer
                                          </span>
                                        </div>
                                        {(assignedEngineerPhone || assignedEngineerEmail) && (
                                          <div className="text-[11px] text-slate-500 font-mono flex items-center gap-1 mt-0.5">
                                            {assignedEngineerPhone ? (
                                              <>
                                                <span>📱 Phone:</span>{" "}
                                                <strong className="text-slate-800 font-bold">{assignedEngineerPhone}</strong>
                                              </>
                                            ) : (
                                              <>
                                                <span>✉️</span>{" "}
                                                <span className="text-slate-700">{assignedEngineerEmail}</span>
                                              </>
                                            )}
                                          </div>
                                        )}
                                      </div>
                                    ) : (
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <UserX className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                        <span className="text-xs font-semibold text-slate-500 italic">Unassigned</span>
                                      </div>
                                    )}

                                    <div className="mt-1 flex items-center gap-2 flex-wrap">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSurveyToAssign(survey);
                                          setSelectedEngineerId(survey.engineer_id ? String(survey.engineer_id) : "");
                                        }}
                                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-800 transition-colors cursor-pointer"
                                        title={assignedEngineerName ? `Reassign from ${assignedEngineerName}` : "Assign to an engineer"}
                                      >
                                        <User className="w-3 h-3 text-blue-500" />
                                        <span className="underline underline-offset-2">
                                          {assignedEngineerName ? "Reassign" : "Assign Engineer"}
                                        </span>
                                      </button>
                                    </div>

                                    {/* Field Surveyor Attribution */}
                                    {surveyorName && (
                                      <div className="mt-1.5 pt-1.5 border-t border-slate-100 text-[10px] text-slate-500 flex items-center gap-1 flex-wrap">
                                        <span className="text-slate-400">Surveyor:</span>
                                        <strong className="text-slate-700">{surveyorName}</strong>
                                        {surveyorPhone && (
                                          <span className="font-mono text-slate-500">({surveyorPhone})</span>
                                        )}
                                        {!isSurveyorReg && (
                                          <button
                                            type="button"
                                            onClick={() => openOnboardModal(surveyorName, surveyorPhone)}
                                            className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-700 hover:text-amber-900 transition-colors cursor-pointer ml-1"
                                            title={`Onboard surveyor ${surveyorName} to Accounts Registry`}
                                          >
                                            <UserPlus className="w-2.5 h-2.5 text-amber-600" />
                                            <span className="underline">Onboard</span>
                                          </button>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                );
                              })()}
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
                                    title="Automated check: conditional warnings on electrical or physical parameters"
                                  >
                                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" /> Tech: Conditional
                                  </span>
                                ) : (
                                  <span className="text-red-700 flex items-center gap-1">
                                    <ShieldAlert className="w-3.5 h-3.5 text-red-600 shrink-0" /> Tech: Hard Blocker
                                  </span>
                                )}
                              </div>

                              {survey.clarification_resolved_by && (
                                <div className="mt-1.5 p-1.5 rounded-lg bg-purple-50 border border-purple-200/80 text-[10px] text-purple-950 leading-tight space-y-0.5">
                                  <div className="flex items-center gap-1 font-bold text-purple-700">
                                    <CheckCircle2 className="w-3 h-3 text-purple-600 shrink-0" />
                                    <span>Clarification Re-Submitted</span>
                                  </div>
                                  <div className="text-purple-900">
                                    By <strong>{survey.clarification_resolved_by}</strong>
                                  </div>
                                </div>
                              )}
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

                            {/* Actions Column */}
                            <td className="p-3.5 align-top text-right">
                              <div className="inline-flex items-center justify-end gap-1.5 admin-action-menu-container">
                                {/* Survey Dossier: Disabled for incomplete drafts, active for submitted/approved */}
                                {statusUpper === "DRAFT" ? (
                                  <div className="relative group inline-flex">
                                    <span
                                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-100 text-slate-400 border border-slate-200/80 text-xs font-semibold rounded-lg cursor-not-allowed select-none opacity-60"
                                      title="Survey is Incomplete"
                                    >
                                      <Eye className="w-3.5 h-3.5 text-slate-400" /> Preview
                                    </span>
                                    {/* Instant Hover Tooltip */}
                                    <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:flex flex-col items-center pointer-events-none z-50 animate-fade-in">
                                      <div className="bg-slate-900 text-white text-[11px] font-bold px-2.5 py-1 rounded-md shadow-xl whitespace-nowrap">
                                        Survey is Incomplete
                                      </div>
                                      <div className="w-2 h-2 bg-slate-900 rotate-45 -mt-1 shadow-xs" />
                                    </div>
                                  </div>
                                ) : (
                                  <Link
                                    href={`/admin/survey/${survey.id}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                                    title="Open Executive Survey Dossier Preview in a new tab"
                                  >
                                    <Eye className="w-3.5 h-3.5 text-slate-500" /> Preview
                                  </Link>
                                )}

                                {/* Feasibility Report Button: Disabled for incomplete drafts */}
                                {statusUpper === "DRAFT" ? (
                                  <div className="relative group inline-flex">
                                    <span
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 text-slate-400 border border-slate-200/80 text-xs font-semibold rounded-lg cursor-not-allowed select-none opacity-60"
                                      title="Survey is Incomplete"
                                    >
                                      Report
                                    </span>
                                    {/* Instant Hover Tooltip */}
                                    <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:flex flex-col items-center pointer-events-none z-50 animate-fade-in">
                                      <div className="bg-slate-900 text-white text-[11px] font-bold px-2.5 py-1 rounded-md shadow-xl whitespace-nowrap">
                                        Survey is Incomplete
                                      </div>
                                      <div className="w-2 h-2 bg-slate-900 rotate-45 -mt-1 shadow-xs" />
                                    </div>
                                  </div>
                                ) : (statusUpper === "APPROVED" || statusUpper === "REVIEWED") ? (
                                  <Link
                                    href={`/report/survey/${survey.id}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow-xs transition-colors cursor-pointer"
                                    title="Open finalized feasibility report in a new tab"
                                  >
                                    <FileText className="w-3.5 h-3.5" /> Final Report <ArrowRight className="w-3.5 h-3.5" />
                                  </Link>
                                ) : (statusUpper === "SUBMITTED" ||
                                  statusUpper === "ASSIGNED" ||
                                  statusUpper === "UNDER_ENGINEERING_REVIEW") ? (
                                  <Link
                                    href={`/report/survey/${survey.id}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg shadow-xs transition-colors cursor-pointer"
                                    title="Open Technical Feasibility Report & Engineering Review in a new tab"
                                  >
                                    <FileText className="w-3.5 h-3.5" /> Report <ArrowRight className="w-3.5 h-3.5" />
                                  </Link>
                                ) : (
                                  <Link
                                    href={`/report/survey/${survey.id}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200/80 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                                    title="Open Preliminary Feasibility Report in a new tab"
                                  >
                                    Report
                                  </Link>
                                )}

                                {/* More Administrative Actions Dropdown [ ⋮ ] */}
                                <div className="relative">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (openMenuId === survey.id) {
                                        setOpenMenuId(null);
                                        setMenuPosition(null);
                                      } else {
                                        const rect = e.currentTarget.getBoundingClientRect();
                                        const spaceBelow = window.innerHeight - rect.bottom;
                                        const openUpwards = spaceBelow < 130;
                                        setOpenMenuId(survey.id);
                                        setMenuPosition({
                                          top: openUpwards ? rect.top - 6 : rect.bottom + 6,
                                          right: window.innerWidth - rect.right,
                                          openUpwards,
                                        });
                                      }
                                    }}
                                    className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${openMenuId === survey.id
                                        ? "bg-slate-200 border-slate-300 text-slate-900"
                                        : "bg-white border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-50"
                                      }`}
                                    title="Administrative actions"
                                  >
                                    <MoreVertical className="w-4 h-4" />
                                  </button>

                                  {openMenuId === survey.id && menuPosition && (
                                    <>
                                      <div
                                        className="fixed inset-0 z-40 bg-transparent"
                                        onClick={() => {
                                          setOpenMenuId(null);
                                          setMenuPosition(null);
                                        }}
                                      />
                                      <div
                                        className={`fixed z-50 w-44 bg-white rounded-xl shadow-2xl border border-slate-200 py-1.5 text-left animate-in fade-in zoom-in-95 duration-150 ${menuPosition.openUpwards ? "-translate-y-full" : ""
                                          }`}
                                        style={{
                                          top: `${menuPosition.top}px`,
                                          right: `${menuPosition.right}px`,
                                        }}
                                      >
                                        <div className="px-3 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                                          Admin Governance
                                        </div>

                                        <Link
                                          href={`/survey/${survey.id}/site-info`}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          onClick={() => {
                                            setOpenMenuId(null);
                                            setMenuPosition(null);
                                          }}
                                          className="flex items-center gap-2 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-amber-600 transition-colors"
                                        >
                                          <Edit3 className="w-3.5 h-3.5 text-amber-500" /> Edit Form
                                        </Link>

                                        <div className="border-t border-slate-100 my-1" />

                                        <button
                                          type="button"
                                          onClick={() => {
                                            setOpenMenuId(null);
                                            setMenuPosition(null);
                                            setSurveyToDelete(survey);
                                          }}
                                          className="w-full flex items-center gap-2 px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-50 transition-colors text-left cursor-pointer"
                                        >
                                          <Trash2 className="w-3.5 h-3.5 text-red-500" /> Delete Survey
                                        </button>
                                      </div>
                                    </>
                                  )}
                                </div>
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
          </div>
        )}

        {/* TAB 2: Engineer Management */}
        {activeTab === "users" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Create User Form */}
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm h-fit">
              <h3 className="text-sm font-bold text-slate-900 mb-1 flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-blue-600" /> Create New Account
              </h3>
              <p className="text-xs text-slate-500 mb-4">
                Add a new survey engineer to the Lith-On BESS portal.
              </p>

              {feedback && (
                <div
                  className={`mb-4 p-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${feedback.type === "success"
                      ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                      : "bg-red-50 text-red-800 border border-red-200"
                    }`}
                >
                  {feedback.type === "success" ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  )}
                  <span>{feedback.text}</span>
                </div>
              )}

              <form onSubmit={handleCreateUser} className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Priya Sharma"
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Phone Number</label>
                  <input
                    type="text"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. 9876543210"
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="priya@lithon.com"
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Temporary Password</label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Role</label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-900"
                  >
                    <option value="ENGINEER">Engineer</option>
                    <option value="ADMIN">Admin</option>
                    {currentUser?.role === "SUPERADMIN" && <option value="SUPERADMIN">Superadmin</option>}
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={createLoading}
                  className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-md disabled:opacity-50 transition-all cursor-pointer mt-2"
                >
                  {createLoading ? "Creating Account..." : "Create User Account"}
                </button>
              </form>
            </div>

            {/* Users Table */}
            <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row gap-3 justify-between items-start sm:items-center">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">User Accounts Registry</h3>
                  <p className="text-[11px] text-slate-500">Active survey engineers</p>
                </div>

                {/* Search & Filters */}
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <div className="relative w-full sm:w-40">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search users..."
                      value={userSearchTerm}
                      onChange={(e) => setUserSearchTerm(e.target.value)}
                      className="w-full pl-8 pr-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-slate-900"
                    />
                  </div>

                  <select
                    value={userRoleFilter}
                    onChange={(e) => setUserRoleFilter(e.target.value)}
                    className="bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold rounded-lg px-2 py-1.5 focus:ring-2 focus:ring-blue-500 cursor-pointer"
                  >
                    <option value="ALL">All Roles</option>
                    <option value="ENGINEER">Engineer</option>
                    <option value="ADMIN">Admin</option>
                    <option value="SUPERADMIN">Superadmin</option>
                  </select>

                  <select
                    value={userStatusFilter}
                    onChange={(e) => setUserStatusFilter(e.target.value)}
                    className="bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold rounded-lg px-2 py-1.5 focus:ring-2 focus:ring-blue-500 cursor-pointer"
                  >
                    <option value="ALL">All Status</option>
                    <option value="ACTIVE">Active</option>
                    <option value="INACTIVE">Inactive</option>
                  </select>
                </div>
              </div>

              {filteredUsers.length === 0 ? (
                <div className="p-8 text-center">
                  <Users className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                  <p className="text-xs font-semibold text-slate-700">No users match the selected filters</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">Try searching with a different keyword or resetting filters.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider border-b border-slate-100">
                      <tr>
                        <th className="p-3">User</th>
                        <th className="p-3">Role</th>
                        <th className="p-3">Assigned</th>
                        <th className="p-3">Status</th>
                        <th className="p-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredUsers.map((u) => {
                        const isSelf = Number(u.id) === Number(currentUser?.id);
                        const isSuperadminTarget = u.role === "SUPERADMIN";
                        const canModify = !isSelf && (currentUser?.role === "SUPERADMIN" || !isSuperadminTarget);

                        return (
                          <tr key={u.id} className="hover:bg-slate-50/50">
                            <td className="p-3">
                              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleViewEngineerSurveys(u.id)}
                                  className="hover:text-blue-600 font-bold text-left transition-colors cursor-pointer"
                                  title={`Click to filter surveys assigned to ${u.full_name}`}
                                >
                                  {u.full_name}
                                </button>
                                {isSelf && (
                                  <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.2 bg-blue-100 text-blue-800 rounded">
                                    You
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                                <span>📱 Phone: {u.phone || "9876543210"} • {u.email}</span>
                              </div>
                            </td>
                            <td className="p-3">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${u.role === "SUPERADMIN"
                                    ? "bg-amber-100 text-amber-800 border border-amber-300"
                                    : u.role === "ADMIN"
                                      ? "bg-purple-50 text-purple-700 border border-purple-200"
                                      : "bg-blue-50 text-blue-700 border border-blue-200"
                                  }`}
                              >
                                {u.role}
                              </span>
                            </td>
                            <td className="p-3 font-bold text-slate-800">
                              <button
                                type="button"
                                onClick={() => handleViewEngineerSurveys(u.id)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-full font-extrabold text-xs transition-colors cursor-pointer group"
                                title={`Click to view surveys assigned to ${u.full_name}`}
                              >
                                <FileText className="w-3.5 h-3.5 text-blue-600" />
                                <span>{u.assigned_count || 0}</span>
                                <ArrowRight className="w-3 h-3 text-blue-500 group-hover:translate-x-0.5 transition-transform" />
                              </button>
                            </td>
                            <td className="p-3">
                              <span
                                className={`inline-flex items-center gap-1 text-[10px] font-bold ${u.is_active ? "text-emerald-700" : "text-slate-400"
                                  }`}
                              >
                                {u.is_active ? (
                                  <>
                                    <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Active
                                  </>
                                ) : (
                                  <>
                                    <XCircle className="w-3 h-3 text-slate-400" /> Inactive
                                  </>
                                )}
                              </span>
                            </td>
                            <td className="p-3 text-right">
                              {canModify ? (
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  <button
                                    onClick={() => handleToggleUserStatus(u.id, u.is_active)}
                                    className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold transition-colors cursor-pointer ${u.is_active
                                        ? "bg-slate-100 text-slate-600 hover:bg-slate-200"
                                        : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                      }`}
                                  >
                                    {u.is_active ? "Deactivate" : "Activate"}
                                  </button>
                                  <button
                                    onClick={() => setUserToDelete(u)}
                                    className="px-2.5 py-1 rounded-lg text-[10px] font-semibold bg-red-50 text-red-700 hover:bg-red-100 border border-red-200 transition-colors cursor-pointer flex items-center gap-1"
                                    title="Delete user account"
                                  >
                                    <Trash2 className="w-3 h-3" /> Delete
                                  </button>
                                </div>
                              ) : (
                                <span className="text-[10px] font-semibold text-slate-400 italic">
                                  {isSelf ? "Current User" : "Protected"}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: System Assumptions & Commercial Benchmarks */}
        {activeTab === "assumptions" && <AdminAssumptionsManager />}
      </main>

      {/* Confirmation Modal for Survey Deletion (Reusing existing component) */}
      <ConfirmationModal
        isOpen={!!surveyToDelete}
        title="Delete Survey Record?"
        message={`Are you sure you want to permanently delete the survey for "${surveyToDelete?.institution_name || 'this institution'}"? This action cannot be undone.`}
        confirmLabel={isDeleting ? "Deleting..." : "Delete Survey"}
        cancelLabel="Cancel"
        confirmVariant="danger"
        onConfirm={handleDeleteSurvey}
        onCancel={() => setSurveyToDelete(null)}
      />

      {/* Confirmation Modal for User Account Deletion (Reusing existing component) */}
      <ConfirmationModal
        isOpen={!!userToDelete}
        title="Delete User Account?"
        message={`Are you sure you want to permanently delete user account "${userToDelete?.full_name || userToDelete?.username}"? All assignments will be removed.`}
        confirmLabel={isDeleting ? "Deleting..." : "Delete User"}
        cancelLabel="Cancel"
        confirmVariant="danger"
        onConfirm={handleDeleteUser}
        onCancel={() => setUserToDelete(null)}
      />

      {/* Quick Onboard to Accounts Registry Modal */}
      {onboardModal?.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full p-6 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Onboard to Accounts</h3>
                  <p className="text-xs text-slate-500">
                    Create an official engineer account for this field surveyor.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOnboardModal(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {onboardModal.error && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-800 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                <span>{onboardModal.error}</span>
              </div>
            )}

            <form onSubmit={handleOnboardSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Full Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={onboardModal.name}
                  onChange={(e) => setOnboardModal((prev) => (prev ? { ...prev, name: e.target.value } : null))}
                  placeholder="e.g. Vansh"
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-900 focus:bg-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Phone Number <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={onboardModal.phone}
                  onChange={(e) => setOnboardModal((prev) => (prev ? { ...prev, phone: e.target.value } : null))}
                  placeholder="e.g. 7867675678"
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-900 focus:bg-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Work Email <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  required
                  value={onboardModal.email}
                  onChange={(e) => setOnboardModal((prev) => (prev ? { ...prev, email: e.target.value } : null))}
                  placeholder="vansh@lithon.com"
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-900 focus:bg-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Temporary Password <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={onboardModal.password}
                  onChange={(e) => setOnboardModal((prev) => (prev ? { ...prev, password: e.target.value } : null))}
                  placeholder="••••••••"
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-900 focus:bg-white focus:border-blue-500 focus:outline-none"
                />
                <p className="text-[10px] text-slate-400 mt-0.5">The surveyor can change this after their initial login.</p>
              </div>

              <div className="pt-2 flex items-center justify-between border-t border-slate-100 mt-4">
                <button
                  type="button"
                  onClick={handleSwitchToTabOnboard}
                  className="text-[11px] font-semibold text-slate-500 hover:text-blue-600 transition-colors cursor-pointer"
                >
                  Open in Engineer Tab →
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setOnboardModal(null)}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={onboardModal.loading}
                    className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-sm transition-all disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
                  >
                    {onboardModal.loading ? (
                      <>
                        <div className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        Creating...
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-3.5 h-3.5" />
                        Create Account
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign / Reassign Survey Engineer Modal */}
      {surveyToAssign && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full p-6 animate-in zoom-in-95 duration-150">
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {surveyToAssign.engineer_name ? "Reassign Survey Engineer" : "Assign Survey to Engineer"}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Assign a field engineer to take ownership of this survey review and feasibility.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSurveyToAssign(null);
                  setSelectedEngineerId("");
                }}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mb-4 bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs">
              <div className="font-bold text-slate-900">{surveyToAssign.institution_name}</div>
              <div className="text-slate-500 mt-0.5">
                {surveyToAssign.campus_name || "Main Campus"} · {surveyToAssign.location}
              </div>
              <div className="mt-2 text-slate-600">
                Currently Assigned To:{" "}
                <strong className="text-slate-900 font-bold">
                  {surveyToAssign.engineer_name || "Unassigned"}
                </strong>
                {surveyToAssign.surveyor_name && (
                  <div className="text-slate-500 text-[11px] mt-0.5">
                    Field Surveyor: {surveyToAssign.surveyor_name}{" "}
                    {surveyToAssign.surveyor_phone ? `(${surveyToAssign.surveyor_phone})` : ""}
                  </div>
                )}
              </div>
            </div>

            <div className="mb-5">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Select Field Engineer <span className="text-red-500">*</span>
              </label>
              <select
                value={selectedEngineerId}
                onChange={(e) => setSelectedEngineerId(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:ring-2 focus:ring-blue-500 cursor-pointer"
              >
                <option value="">-- Choose an Engineer from Registry --</option>
                {engineers.map((eng) => (
                  <option key={eng.id} value={eng.id}>
                    {eng.full_name} ({eng.email || eng.phone || "Active"})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setSurveyToAssign(null);
                  setSelectedEngineerId("");
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!selectedEngineerId || isAssigning}
                onClick={confirmAssignSurvey}
                className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-sm transition-all disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
              >
                {isAssigning ? (
                  <>
                    <div className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Assigning...
                  </>
                ) : (
                  <>
                    <UserPlus className="w-3.5 h-3.5" />
                    Confirm Assignment
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

