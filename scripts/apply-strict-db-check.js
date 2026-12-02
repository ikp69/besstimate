const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');

// 1. Update src/lib/survey-context.tsx to purge deleted/obsolete surveys from localStorage
const ctxPath = path.join(root, 'src/lib/survey-context.tsx');
let ctxCode = fs.readFileSync(ctxPath, 'utf8');

const oldSyncFetch = `      // Fetch active surveys from cloud API on mount
      if (navigator.onLine) {
        fetch("/api/surveys")
          .then((r) => r.json())
          .then((data) => {
            if (data.surveys && Array.isArray(data.surveys)) {
              setSurveys((prev) => {
                const next = { ...prev };
                for (const row of data.surveys) {
                  if (row.survey_data) {
                    try {
                      const parsed = JSON.parse(row.survey_data);
                      if (parsed.survey && parsed.electrical) {
                        next[row.id] = parsed;
                      } else {
                        const emptyRec = createEmptySurveyRecord(row.id, row.surveyor_name || "Field Surveyor");
                        next[row.id] = {
                          ...emptyRec,
                          survey: {
                            ...emptyRec.survey,
                            ...parsed,
                            id: row.id,
                            institutionName: row.institution_name || "",
                            campusName: row.campus_name || "",
                            address: row.location || "",
                            status: (row.status || "draft").toLowerCase(),
                          },
                        };
                      }
                    } catch (e) {}
                  }
                }
                return next;
              });
            }
          })
          .catch(() => {});
      }`;

const newSyncFetch = `      // Fetch active surveys from cloud API on mount — sync with database as single source of truth
      if (navigator.onLine) {
        fetch("/api/surveys")
          .then((r) => r.json())
          .then((data) => {
            if (data.surveys && Array.isArray(data.surveys)) {
              const activeDbIds = new Set(data.surveys.map((s) => s.id));
              setSurveys((prev) => {
                const next = {};
                for (const row of data.surveys) {
                  if (row.survey_data) {
                    try {
                      const parsed = JSON.parse(row.survey_data);
                      if (parsed.survey && parsed.electrical) {
                        next[row.id] = parsed;
                      }
                    } catch (e) {}
                  }
                }
                // Retain local unsynced offline drafts created on this device
                for (const [id, rec] of Object.entries(prev)) {
                  if (rec?.survey?.syncStatus === "local" || activeDbIds.has(id)) {
                    if (!next[id]) next[id] = rec;
                  }
                }
                // Purge obsolete deleted keys from localStorage
                try {
                  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
                } catch (e) {}
                return next;
              });
            }
          })
          .catch(() => {});
      }`;

ctxCode = ctxCode.replace(oldSyncFetch, newSyncFetch);
fs.writeFileSync(ctxPath, ctxCode);
console.log('Updated src/lib/survey-context.tsx');

// 2. Update src/app/report/survey/[id]/layout.tsx with strict DB check
const repLayoutPath = path.join(root, 'src/app/report/survey/[id]/layout.tsx');
let repLayoutCode = `use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSurveys, type SurveyRecord } from "@/lib/survey-context";
import { exportSurveyToCSV, triggerPrintPDF } from "@/lib/export";

export default function EngineerLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const surveyId = pathname.split("/")[3] || "";
  const { getSurvey, isMounted, isOnline } = useSurveys();

  const [dbRecord, setDbRecord] = useState<SurveyRecord | null>(null);
  const [loadingDbCheck, setLoadingDbCheck] = useState(true);
  const [notFoundInDb, setNotFoundInDb] = useState(false);

  useEffect(() => {
    if (!surveyId) {
      setNotFoundInDb(true);
      setLoadingDbCheck(false);
      return;
    }

    setLoadingDbCheck(true);
    fetch(\`/api/surveys/\${surveyId}\`)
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

  if (loadingDbCheck && isMounted) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center font-sans text-slate-300">
        <div className="text-center space-y-3">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-slate-700 border-t-blue-500" />
          <p className="text-xs font-semibold">Verifying survey record in database...</p>
        </div>
      </div>
    );
  }

  // Guard 1: Database Check — If survey does NOT exist in database, render 404 guard only
  if (isMounted && notFoundInDb) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-900 text-slate-100 p-6 font-sans">
        <div className="max-w-md w-full p-8 text-center space-y-4 border border-slate-700 bg-slate-800/90 rounded-2xl shadow-xl">
          <div className="w-12 h-12 rounded-full bg-red-500/20 text-red-400 font-bold text-xl flex items-center justify-center mx-auto">
            404
          </div>
          <h2 className="text-lg font-bold text-white">Survey Not Found</h2>
          <p className="text-xs text-slate-400">
            The requested survey <code className="bg-slate-900 text-amber-400 px-2 py-0.5 rounded font-mono">{surveyId}</code> does not exist in the database.
          </p>
          <div className="pt-2">
            <Link
              href="/engineer"
              className="inline-block w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl transition-colors"
            >
              ← Return to Portal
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
    status === "ASSIGNED" ||
    status === "UNDER_ENGINEERING_REVIEW" ||
    status === "REVIEWED" ||
    status === "APPROVED" ||
    status === "CLARIFICATION_REQUIRED";

  // Guard 2: Submission Guard — Report generates ONLY after survey data is submitted
  if (isMounted && !isSubmitted) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-900 text-slate-200 p-6 font-sans">
        <div className="max-w-md w-full p-6 text-center space-y-4 bg-slate-800/90 border border-slate-700 rounded-2xl shadow-xl">
          <div className="w-12 h-12 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center mx-auto text-xl font-bold">
            ℹ️
          </div>
          <h2 className="text-base font-bold text-white">Report Pending Submission</h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            Report generates only after survey data is submitted. Survey <code className="bg-slate-900 text-amber-400 px-2 py-0.5 rounded font-mono text-[11px]">{surveyId}</code> is currently unsubmitted.
          </p>
          <div className="pt-2 flex flex-col gap-2">
            <Link
              href={\`/survey/\${surveyId}/site-info\`}
              className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl transition-colors"
            >
              Fill & Submit Survey Form →
            </Link>
            <Link
              href="/engineer"
              className="w-full py-2 px-4 bg-slate-700 hover:bg-slate-600 text-slate-300 font-semibold text-xs rounded-xl transition-colors"
            >
              Return to Portal
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const navItems = [
    { label: "Overview & Load Analysis", href: \`/report/survey/\${surveyId}\` },
    { label: "Viability Verdict", href: \`/report/survey/\${surveyId}/viability\` },
    { label: "Sizing Options", href: \`/report/survey/\${surveyId}/sizing\` },
    { label: "Assumptions Panel", href: \`/report/survey/\${surveyId}/assumptions\` },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-surface-900 text-surface-50 font-sans">
      {/* Top Navbar */}
      <header className="app-header border-b border-surface-800">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <Link href="/engineer" className="btn-ghost text-xs px-2 py-1 min-h-0 text-slate-300 hover:text-white">
                ← Back to Portal
              </Link>
              {!isOnline && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-950/60 text-amber-300 border border-amber-500/40">
                  ⚡ Offline
                </span>
              )}
            </div>
            <div className="h-6 w-px bg-surface-700" />
            <img
              src="/lithon-logo-dark.png"
              alt="Lith-On Energy"
              className="h-8 w-auto object-contain"
            />
            <div>
              <h1 className="text-base font-bold text-surface-50 flex items-center gap-2">
                <span>Technical Feasibility Report</span>
                <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30">
                  {surveyId}
                </span>
              </h1>
              <p className="text-xs text-surface-300">
                {record?.survey?.institutionName || "Site Survey"}{" "}
                {record?.survey?.campusName ? \`(\${record.survey.campusName})\` : ""}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button onClick={triggerPrintPDF} className="btn-secondary text-xs px-3 py-1.5 min-h-0">
              Export PDF
            </button>
            <button
              onClick={() => {
                if (record && record.viability && record.sizing) {
                  exportSurveyToCSV(record.survey, record.viability, record.sizing);
                }
              }}
              className="btn-secondary text-xs px-3 py-1.5 min-h-0"
            >
              Export Excel/CSV
            </button>
          </div>
        </div>
      </header>

      {/* Navigation tabs */}
      <div className="bg-surface-800 border-b border-surface-700 px-4">
        <div className="max-w-7xl mx-auto flex gap-6 overflow-x-auto">
          {navItems.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={\`py-3 text-sm font-semibold whitespace-nowrap border-b-2 transition-colors \${
                  isActive
                    ? "border-brand-500 text-brand-400"
                    : "border-transparent text-surface-400 hover:text-surface-200"
                }\`}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      </div>

      {/* Main content area */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 py-6">
        {children}
      </main>
    </div>
  );
}
`;

fs.writeFileSync(repLayoutPath, repLayoutCode);
console.log('Updated src/app/report/survey/[id]/layout.tsx');

// 3. Update src/app/report/survey/[id]/page.tsx
const pagePath = path.join(root, 'src/app/report/survey/[id]/page.tsx');
let pageCode = fs.readFileSync(pagePath, 'utf8');

// Replace initPage fallback logic to enforce 404 if API returns error/404
const oldInitPage = `      // Fetch dedicated survey record from API
      const res = await fetch(\`/api/surveys/\${surveyId}\`);
      if (res.ok) {
        const data = await res.json();
        if (data.survey_record) {
          setFullRecord(data.survey_record);
          setSurveyData(data.survey_record.survey);
          return;
        }
      }

      // Fallback to local record
      setSurveyData(record.survey);
      setFullRecord(record);`;

const newInitPage = `      // Fetch dedicated survey record from API
      const res = await fetch(\`/api/surveys/\${surveyId}\`);
      if (res.ok) {
        const data = await res.json();
        if (data.survey_record) {
          setFullRecord(data.survey_record);
          setSurveyData(data.survey_record.survey);
          return;
        }
      }
      
      // If API returned 404 or survey does not exist in DB, set null
      if (res.status === 404) {
        setFullRecord(null);
        setSurveyData(null);
        return;
      }

      // Offline fallback: check if local record has actual institution data
      if (record && record.survey && record.survey.institutionName) {
        setSurveyData(record.survey);
        setFullRecord(record);
      } else {
        setFullRecord(null);
        setSurveyData(null);
      }`;

pageCode = pageCode.replace(oldInitPage, newInitPage);
fs.writeFileSync(pagePath, pageCode);
console.log('Updated src/app/report/survey/[id]/page.tsx');

console.log('Strict DB check implementation complete!');
