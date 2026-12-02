"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useSurveys, type SurveyRecord } from "@/lib/survey-context";
import { getCachedUser } from "@/lib/offline-auth";
import { FileText, Layers, Eye, Printer, ArrowLeft } from "lucide-react";

export default function EngineerLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const surveyId = pathname.split("/")[3] || "";
  const { getSurvey, isMounted, isOnline, setSurveyRecord } = useSurveys();

  const [dbRecord, setDbRecord] = useState<SurveyRecord | null>(null);
  const [loadingDbCheck, setLoadingDbCheck] = useState(true);
  const [notFoundInDb, setNotFoundInDb] = useState(false);
  const [returnPortal, setReturnPortal] = useState("/engineer");
  const [portalLabel, setPortalLabel] = useState("Engineer Portal");

  useEffect(() => {
    const cachedUser = getCachedUser();
    if (cachedUser?.role === "ADMIN" || cachedUser?.role === "SUPERADMIN") {
      setReturnPortal("/admin");
      setPortalLabel("Admin Portal");
    } else {
      setReturnPortal("/engineer");
      setPortalLabel("Engineer Portal");
    }
  }, []);

  useEffect(() => {
    if (!surveyId) {
      setNotFoundInDb(true);
      setLoadingDbCheck(false);
      return;
    }

    setLoadingDbCheck(true);
    fetch(`/api/surveys/${surveyId}`)
      .then((res) => {
        if (res.status === 404) {
          setNotFoundInDb(true);
          return null;
        }
        return res.json();
      })
      .then((data) => {
        if (data && data.survey_record) {
          setDbRecord(data.survey_record);
          setSurveyRecord(surveyId, data.survey_record);
          setNotFoundInDb(false);
        } else if (data && data.error) {
          setNotFoundInDb(true);
        }
      })
      .catch(() => {
        const local = getSurvey(surveyId);
        if (local && local.survey && local.survey.institutionName) {
          setDbRecord(local);
          setNotFoundInDb(false);
        } else {
          setNotFoundInDb(true);
        }
      })
      .finally(() => {
        setLoadingDbCheck(false);
      });
  }, [surveyId]);

  if (!isMounted || loadingDbCheck) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center font-sans text-slate-700">
        <div className="text-center space-y-3">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-slate-200 border-t-brand-brightblue" />
          <p className="text-xs font-semibold text-slate-600">Verifying survey record in database...</p>
        </div>
      </div>
    );
  }

  // Guard 1: Database Check — If survey does NOT exist in database, render 404 guard only
  if (isMounted && notFoundInDb) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 text-slate-900 p-6 font-sans">
        <div className="max-w-md w-full p-8 text-center space-y-4 border border-slate-200 bg-white rounded-2xl shadow-sm">
          <div className="w-12 h-12 rounded-full bg-red-50 text-red-600 font-bold text-xl flex items-center justify-center mx-auto border border-red-100">
            404
          </div>
          <h2 className="text-lg font-bold text-slate-900">Survey Not Found</h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            The requested survey <code className="bg-slate-100 text-slate-800 px-2 py-0.5 rounded font-mono font-semibold">{surveyId}</code> does not exist in the database.
          </p>
          <div className="pt-2">
            <Link
              href={returnPortal}
              className="inline-block w-full py-2.5 px-4 bg-brand-navy hover:bg-brand-navy/90 text-white font-bold text-xs rounded-xl transition-colors shadow-sm"
            >
              ← Return to {portalLabel}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const record = dbRecord || getSurvey(surveyId);
  const status = record?.survey?.status?.toUpperCase() || "";
  const isSubmitted =
    status === "SUBMITTED" ||
    status === "COMPLETED" ||
    status === "ASSIGNED" ||
    status === "UNDER_ENGINEERING_REVIEW" ||
    status === "REVIEWED" ||
    status === "APPROVED" ||
    status === "CLARIFICATION_REQUIRED";

  // Guard 2: Submission Guard — Bypassed to allow direct report viewing as requested
  // if (isMounted && !isSubmitted) { ... }

  const navItems = [
    { label: "Overview & Load Analysis", href: `/report/survey/${surveyId}` },
    { label: "Assumptions Panel", href: `/report/survey/${surveyId}/assumptions` },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 font-sans">
      {/* Top Navbar */}
      <header className="app-header bg-white/95 border-b border-slate-200 shadow-2xs print:hidden">
        <div className="max-w-7xl xl:max-w-[1440px] 2xl:max-w-[1600px] mx-auto w-full flex items-center justify-between gap-3 px-3 sm:px-6">
          {/* Left Brand & Identification */}
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <Link
              href={returnPortal}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors shrink-0"
              title={`Return to ${portalLabel}`}
            >
              <ArrowLeft className="w-3.5 h-3.5 text-slate-400" />
              <span className="hidden xl:inline">Back to {portalLabel}</span>
              <span className="xl:hidden">Back</span>
            </Link>

            {!isOnline && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-300 shrink-0">
                ⚡ Offline
              </span>
            )}

            <div className="h-5 w-px bg-slate-200 shrink-0" />

            <img
              src="/lithon-logo-dark.png"
              alt="Lith-On Energy"
              className="h-7 w-auto object-contain shrink-0"
              onError={(e) => {
                (e.target as HTMLImageElement).src = "/lithon-logo-dark.png";
              }}
            />

            <div className="h-5 w-px bg-slate-200 shrink-0 hidden sm:block" />

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-xs sm:text-sm font-bold text-slate-900 tracking-tight whitespace-nowrap">
                  <span className="hidden md:inline">Technical </span>Feasibility Report
                </h1>
                <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200/90 whitespace-nowrap shrink-0">
                  {surveyId}
                </span>
                {status && (
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold tracking-wider whitespace-nowrap shrink-0 ${
                      status === "APPROVED"
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-300"
                        : status === "CLARIFICATION_REQUIRED"
                        ? "bg-purple-50 text-purple-700 border border-purple-300"
                        : "bg-amber-50 text-amber-700 border border-amber-300"
                    }`}
                  >
                    {status.replace(/_/g, " ")}
                  </span>
                )}
              </div>
              <p className="text-[11px] sm:text-xs text-slate-500 font-medium truncate max-w-[220px] sm:max-w-xs md:max-w-sm lg:max-w-md mt-0.5">
                {record?.survey?.institutionName || "Site Survey"}{" "}
                {record?.survey?.campusName ? `(${record.survey.campusName})` : ""}
              </p>
            </div>
          </div>

          {/* Right Action Toolbar */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <Link
              href={`/survey/${surveyId}/site-info`}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200/80 text-slate-700 border border-slate-200/80 transition-colors shadow-2xs whitespace-nowrap shrink-0"
              title="View full survey form responses across all 10 wizard sections"
            >
              <FileText className="w-3.5 h-3.5 text-slate-500" />
              <span>Survey Form</span>
              <span className="hidden 2xl:inline text-slate-500 font-normal">(10 Steps)</span>
            </Link>

            <button
              type="button"
              onClick={() => {
                if (pathname === `/report/survey/${surveyId}`) {
                  window.dispatchEvent(new CustomEvent("open-report-customizer"));
                } else {
                  router.push(`/report/survey/${surveyId}?customize=1`);
                }
              }}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 transition-colors shadow-2xs cursor-pointer whitespace-nowrap shrink-0"
              title="Configure report sections, sequence, and horizontal attachments"
            >
              <Layers className="w-3.5 h-3.5 text-blue-600" />
              <span>Customize<span className="hidden xl:inline"> Layout</span></span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (pathname === `/report/survey/${surveyId}`) {
                  window.dispatchEvent(new CustomEvent("open-live-preview"));
                } else {
                  router.push(`/report/survey/${surveyId}?preview=1`);
                }
              }}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white transition-colors shadow-2xs cursor-pointer whitespace-nowrap shrink-0"
              title="Interactive multi-page PDF paper preview"
            >
              <Eye className="w-3.5 h-3.5" />
              <span><span className="hidden lg:inline">Live </span>Preview</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (pathname === `/report/survey/${surveyId}`) {
                  window.print();
                } else {
                  router.push(`/report/survey/${surveyId}?print=1`);
                }
              }}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white transition-colors shadow-2xs cursor-pointer whitespace-nowrap shrink-0"
              title="Print or export to PDF directly"
            >
              <Printer className="w-3.5 h-3.5 text-emerald-400" />
              <span>Print / PDF</span>
            </button>
          </div>
        </div>
      </header>

      {/* Navigation tabs */}
      <div className="bg-white border-b border-slate-200 px-4 print:hidden">
        <div className="max-w-7xl mx-auto flex gap-6 overflow-x-auto">
          {navItems.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`py-3 text-sm font-semibold whitespace-nowrap border-b-2 transition-colors ${isActive
                    ? "border-brand-brightblue text-brand-brightblue font-bold"
                    : "border-transparent text-slate-600 hover:text-slate-900"
                  }`}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      </div>

      {/* Main content area */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 py-6 print:p-0 print:m-0 print:max-w-none">
        {children}
      </main>
    </div>
  );
}
