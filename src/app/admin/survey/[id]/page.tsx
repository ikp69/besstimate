"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  Building2,
  MapPin,
  Calendar,
  Clock,
  Shield,
  Zap,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  ArrowLeft,
  Printer,
  Edit3,
  ExternalLink,
  Phone,
  Mail,
  User,
  Truck,
  Flame,
  Droplets,
  Layers,
  Compass,
  FileText,
  BarChart3,
  Sun,
  Activity,
  Image as ImageIcon,
  Check,
  X,
  FileCheck2,
  HelpCircle,
  GraduationCap,
  Lock,
} from "lucide-react";
import { useSurveys, type SurveyRecord } from "@/lib/survey-context";
import { FormattedDate } from "@/components/besstimate/FormattedDate";
import { PhotoLightboxModal } from "@/components/besstimate/PhotoLightboxModal";
import { validateSurveyCompleteness } from "@/lib/survey-validation";
import { PHOTO_TAG_LABELS, LOAD_CATEGORY_LABELS, type Photo, type PhotoTag, type LoadCategory } from "@/lib/types";
import { getCachedUser } from "@/lib/offline-auth";
import { SurveyVersionControl } from "@/components/admin/SurveyVersionControl";
import { SurveyPlausibilityAuditCard } from "@/components/admin/SurveyPlausibilityAuditCard";

export default function AdminSurveyViewPage() {
  const params = useParams();
  const router = useRouter();
  const surveyId = (params?.id as string) || "srv-001";
  const { getSurvey, hasSurvey, isMounted, loadSurvey } = useSurveys();

  const [loading, setLoading] = useState(true);
  const [selectedPhotoIndex, setSelectedPhotoIndex] = useState<number | null>(null);
  const [dbSurvey, setDbSurvey] = useState<any>(null);
  const [loadedRecord, setLoadedRecord] = useState<SurveyRecord | null>(null);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [viewVersion, setViewVersion] = useState<"v1" | "v2">("v1");

  useEffect(() => {
    async function fetchRecord() {
      try {
        let user: any = null;
        try {
          const authRes = await fetch("/api/auth/me");
          const authData = await authRes.json();
          if (authRes.ok && authData.authenticated) {
            user = authData.user;
            setCurrentUser(authData.user);
          }
        } catch {}

        if (!user) {
          user = getCachedUser();
          if (user) setCurrentUser(user);
        }

        if (!user) {
          router.push("/login");
          return;
        }

        // Strict RBAC Gate: Non-admin users cannot access the executive dossier
        if (user.role !== "ADMIN" && user.role !== "SUPERADMIN") {
          router.replace(`/report/survey/${surveyId}`);
          return;
        }

        if (loadSurvey) {
          await loadSurvey(surveyId);
        }
        // Also fetch from API to get live assignment data, status, and review comments
        const [res, singleRes] = await Promise.all([
          fetch("/api/surveys"),
          fetch(`/api/surveys/${surveyId}`),
        ]);
        if (res.ok) {
          const data = await res.json();
          const found = (data.surveys || []).find((s: any) => s.id === surveyId);
          if (found) setDbSurvey(found);
        }
        if (singleRes.ok) {
          const singleData = await singleRes.json();
          if (singleData.survey_record) {
            setLoadedRecord(singleData.survey_record);
            if (singleData.survey_record.versions?.activeVersion) {
              setViewVersion(singleData.survey_record.versions.activeVersion);
            }
          }
        }
      } catch (err) {
        console.error("Error loading survey dossier:", err);
      } finally {
        setLoading(false);
      }
    }
    fetchRecord();
  }, [surveyId, loadSurvey]);

  const rawRecord = (loadedRecord || getSurvey(surveyId)) as SurveyRecord;
  const record: SurveyRecord = (viewVersion === "v2" && rawRecord?.versions?.v2?.surveyRecord)
    ? { ...rawRecord.versions.v2.surveyRecord, versions: rawRecord.versions }
    : (rawRecord?.versions?.v1?.surveyRecord ? { ...rawRecord.versions.v1.surveyRecord, versions: rawRecord.versions } : rawRecord);
  const survey = record?.survey;
  const electrical = record?.electrical;
  const feasibility = record?.feasibility;
  const dgSets = record?.dgSets || [];
  const solar = record?.solar;
  const bills = record?.bills || [];
  const tariff = record?.tariff;
  const loads = record?.loads || [];
  const criticalLoads = record?.criticalLoads || [];
  const backupReq = record?.backupReq;
  const objectives = record?.objectives || [];
  const photos = record?.photos || [];

  const validation = validateSurveyCompleteness(record);

  if (!isMounted || loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center font-sans text-slate-600">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-slate-300 border-t-blue-600 mb-3" />
          <p className="text-xs font-semibold">Generating Executive Survey Dossier...</p>
        </div>
      </div>
    );
  }

  if (!record || !survey) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-md w-full bg-white p-8 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">Survey Record Not Found</h2>
          <p className="text-xs text-slate-500">
            The requested survey identifier <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded text-amber-600">{surveyId}</code> does not exist in the database.
          </p>
          <Link
            href="/admin"
            className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold hover:bg-blue-700 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Admin Portal
          </Link>
        </div>
      </div>
    );
  }

  const areaM2 = (feasibility?.areaLengthM || 0) * (feasibility?.areaWidthM || 0);
  const areaSqFt = areaM2 * 10.7639;
  const feasibilityStatus = dbSurvey?.feasibility_status || (feasibility?.truckAccess && areaM2 >= 40 ? "GREEN" : "AMBER");

  const totalConnectedKw = loads.reduce((acc, l) => acc + (l.ratedKw || 0) * (l.quantity || 1), 0);
  const totalCriticalFromLoads = loads.filter(l => l.isCritical).reduce((acc, l) => acc + (l.ratedKw || 0) * (l.quantity || 1), 0);
  const totalCriticalKw = backupReq?.totalCriticalKw || (totalCriticalFromLoads > 0 ? totalCriticalFromLoads : criticalLoads.filter(c => c.selected).reduce((acc, c) => acc + (c.kw || 0), 0));
  const totalDgKva = dgSets.reduce((acc, dg) => acc + (dg.kvaRating || 0), 0);

  const blockMap = new Map<string, { blockName: string; roomCount: number; items: typeof loads }>();
  const sharedItems: typeof loads = [];

  loads.forEach((item) => {
    if (item.loadType === "shared") {
      sharedItems.push(item);
    } else {
      const match = (item.equipmentName || "").match(/^(.+?)\s*\([×x](\d+)\):\s*(.+)$/);
      if (match) {
        const bName = match[1].trim();
        const rCount = parseInt(match[2]) || 1;
        const key = `${bName}__${rCount}`;
        if (!blockMap.has(key)) {
          blockMap.set(key, { blockName: bName, roomCount: rCount, items: [] });
        }
        blockMap.get(key)!.items.push(item);
      } else {
        const key = "Individual / Custom Units";
        if (!blockMap.has(key)) {
          blockMap.set(key, { blockName: "Individual Custom Equipment", roomCount: 1, items: [] });
        }
        blockMap.get(key)!.items.push(item);
      }
    }
  });

  const cartBlocks = Array.from(blockMap.values());

  const categorySummary = loads.reduce((acc, l) => {
    const cat = l.category || "other";
    if (!acc[cat]) {
      acc[cat] = { count: 0, totalKw: 0, criticalKw: 0 };
    }
    const itemKw = (l.ratedKw || 0) * (l.quantity || 1);
    acc[cat].count += l.quantity || 1;
    acc[cat].totalKw += itemKw;
    if (l.isCritical) acc[cat].criticalKw += itemKw;
    return acc;
  }, {} as Record<string, { count: number; totalKw: number; criticalKw: number }>);

  return (
    <div className="min-h-screen bg-slate-100/70 font-sans text-slate-800 pb-20 print:bg-white print:p-0 print:pb-0">
      {/* Top Navigation Bar - Hidden when printing */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200 shadow-xs print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 text-xs font-semibold transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Admin
            </Link>

            <div className="h-4 w-px bg-slate-200" />

            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-mono text-[10px] font-bold">
                {survey.id}
              </span>
              <span className="text-xs font-bold text-slate-900 truncate max-w-xs sm:max-w-md">
                {record.collegeProfile?.institutionName || survey.id}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-extrabold uppercase border border-slate-200">
                Official Dossier (Read-Only)
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold transition-colors shadow-2xs cursor-pointer"
              title="Print official executive report"
            >
              <Printer className="w-3.5 h-3.5 text-slate-500" />
              <span>Print / PDF</span>
            </button>

            <Link
              href={`/report/survey/${survey.id}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold transition-colors shadow-xs"
              title="Open Technical Feasibility Report"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Feasibility Report</span>
            </Link>

            <Link
              href={`/survey/${survey.id}/site-info`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-xs font-semibold transition-colors"
              title="Switch to Interactive Form Editor"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit Form</span>
            </Link>
          </div>
        </div>

        {/* Quick Section Anchor Subnav */}
        <div className="bg-slate-50 border-t border-slate-200/80 px-4 sm:px-6 py-2 overflow-x-auto text-[11px] font-medium text-slate-600 flex items-center gap-4">
          <span className="font-bold text-slate-400 uppercase tracking-wider text-[10px] shrink-0">Jump To:</span>
          <a href="#summary" className="hover:text-blue-600 whitespace-nowrap">Overview</a>
          <a href="#site-info" className="hover:text-blue-600 whitespace-nowrap">1. Site Profile</a>
          <a href="#civil-space" className="hover:text-blue-600 whitespace-nowrap">2. Civil & Space</a>
          <a href="#electrical" className="hover:text-blue-600 whitespace-nowrap">3. Electrical Grid</a>
          <a href="#dg-backup" className="hover:text-blue-600 whitespace-nowrap">4. Backup DGs</a>
          <a href="#critical-loads" className="hover:text-blue-600 whitespace-nowrap">5. Critical Loads</a>
          <a href="#tariff-billing" className="hover:text-blue-600 whitespace-nowrap">6. Tariffs & Bills</a>
          <a href="#solar" className="hover:text-blue-600 whitespace-nowrap">7. Solar PV</a>
          <a href="#objectives" className="hover:text-blue-600 whitespace-nowrap">8. Objectives</a>
          <a href="#photos" className="hover:text-blue-600 whitespace-nowrap">9. Evidence ({photos.length})</a>
          <a href="#audit" className="hover:text-blue-600 whitespace-nowrap">10. Data Audit</a>
        </div>
      </header>

      {/* Main Document Body */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Version Control & Diff Comparison */}
        {rawRecord && (
          <SurveyVersionControl
            surveyRecord={rawRecord}
            currentUser={currentUser}
            selectedViewVersion={viewVersion}
            onSelectViewVersion={(v) => setViewVersion(v)}
            onVersionSwitched={(newActive, updatedRecord) => {
              setLoadedRecord(updatedRecord);
              setViewVersion(newActive);
            }}
            onRecordUpdated={(updatedRecord) => {
              setLoadedRecord(updatedRecord);
            }}
          />
        )}

        {/* Document Header Banner */}
        <div id="summary" className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 sm:p-8">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-6 pb-6 border-b border-slate-100">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span className="px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-extrabold uppercase tracking-wider">
                  Official Survey Record
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-extrabold uppercase">
                  Status: {survey.status || "Submitted"}
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                    feasibilityStatus === "GREEN"
                      ? "bg-emerald-100 text-emerald-800"
                      : feasibilityStatus === "AMBER"
                      ? "bg-amber-100 text-amber-800"
                      : "bg-red-100 text-red-800"
                  }`}
                >
                  Feasibility: {feasibilityStatus}
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                {record.collegeProfile?.institutionName || "Institution"}
              </h1>
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 mt-1.5">
                <span className="flex items-center gap-1 font-semibold text-slate-700">
                  <Building2 className="w-3.5 h-3.5 text-slate-400" /> {survey.campusName || "Main Campus"}
                </span>
                <span>•</span>
                <span className="flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" /> {survey.address || "Location specified"}
                </span>
                <span>•</span>
                <span className="flex items-center gap-1 font-mono">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" /> Surveyed: <FormattedDate date={survey.surveyDate || survey.createdAt} />
                </span>
              </div>

              {((survey?.status?.toUpperCase() === "CLARIFICATION_REQUIRED") || (dbSurvey?.status?.toUpperCase() === "CLARIFICATION_REQUIRED")) ? (
                <div className="mt-3 p-3 rounded-xl bg-purple-50 border border-purple-200 text-xs text-purple-950 flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-purple-900 block font-bold">
                      Clarification Requested {record?.review?.engineer_name ? `by ${record.review.engineer_name}` : ""}:
                    </strong>
                    <p className="text-purple-800 mt-0.5 font-medium">
                      {record?.review?.comments || survey?.clarificationNotes || "Engineering reviewer requested clarification on survey parameters from the surveyor."}
                    </p>
                  </div>
                </div>
              ) : (dbSurvey?.clarification_resolved_by || record?.review?.decision === "RETURN_FOR_CLARIFICATION") ? (
                <div className="mt-3 p-3 rounded-xl bg-purple-50 border border-purple-200 text-xs text-purple-950 flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-purple-900 block font-bold flex items-center gap-1.5">
                      <span>Clarification Re-Submitted by {dbSurvey?.clarification_resolved_by || dbSurvey?.submitted_by_name || "Ishwar Kumar Pal"}</span>
                      <span className="text-[10px] bg-purple-200/80 text-purple-900 px-1.5 py-0.2 rounded font-bold">Ready for Final Sign-Off</span>
                    </strong>
                    <p className="text-purple-800 mt-0.5 font-medium">
                      Survey parameters were revised and re-submitted in response to engineering review notes: &ldquo;{record?.review?.comments || survey?.clarificationNotes || dbSurvey?.clarification_notes}&rdquo;.
                    </p>
                  </div>
                </div>
              ) : null}
            </div>

            {/* Verification Stamp & Quality */}
            <div className="flex flex-row md:flex-col items-center md:items-end justify-between gap-2 shrink-0 bg-slate-50 md:bg-transparent p-3 md:p-0 rounded-xl">
              <div className="text-right">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Audit Score</div>
                <div className="text-2xl font-black text-slate-900">{validation.completionScore}%</div>
              </div>
              <div className="text-[11px] text-slate-500 md:text-right">
                <span>Assigned: </span>
                <strong className="text-slate-800 font-semibold">
                  {dbSurvey?.engineer_name || "Lith-On Engineering Desk"}
                </strong>
              </div>
            </div>
          </div>

          {/* KPI Snapshot Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-6">
            <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/60">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">Contract Demand</span>
              <span className="text-base font-extrabold text-slate-900 block mt-0.5">
                {electrical?.contractDemandKva ? `${electrical.contractDemandKva} kVA` : "—"}
              </span>
              <span className="text-[10px] text-slate-500">{electrical?.connectionType || "HT"} Voltage</span>
            </div>

            <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/60">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">Sanctioned Load</span>
              <span className="text-base font-extrabold text-slate-900 block mt-0.5">
                {electrical?.sanctionedLoadKw ? `${electrical.sanctionedLoadKw} kW` : "—"}
              </span>
              <span className="text-[10px] text-slate-500">Sanctioned Capacity</span>
            </div>

            <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/60">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">BESS Footprint</span>
              <span className="text-base font-extrabold text-emerald-700 block mt-0.5">
                {areaM2 ? `${areaM2.toFixed(0)} m²` : "—"}
              </span>
              <span className="text-[10px] text-slate-500">{areaSqFt ? `~${areaSqFt.toFixed(0)} sq ft` : "—"}</span>
            </div>

            <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/60">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">Connected Load</span>
              <span className="text-base font-extrabold text-slate-900 block mt-0.5">
                {totalConnectedKw ? `${totalConnectedKw.toFixed(0)} kW` : "—"}
              </span>
              <span className="text-[10px] text-slate-500">{loads.length} circuit load items</span>
            </div>

            <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/60">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">Critical Backup</span>
              <span className="text-base font-extrabold text-amber-700 block mt-0.5">
                {totalCriticalKw ? `${totalCriticalKw.toFixed(0)} kW` : "—"}
              </span>
              <span className="text-[10px] text-slate-500">{backupReq?.requiredBackupHours || 2}h target duration</span>
            </div>

            <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/60">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">DG Generators</span>
              <span className="text-base font-extrabold text-slate-900 block mt-0.5">
                {totalDgKva ? `${totalDgKva} kVA` : "None"}
              </span>
              <span className="text-[10px] text-slate-500">{dgSets.length} DG installed units</span>
            </div>
          </div>
        </div>

        {/* SECTION 1: Site Profile & Institutional Details */}
        <section id="site-info" className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
          <div className="px-6 py-4 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-lg bg-blue-600 text-white flex items-center justify-center text-xs font-bold">1</div>
              <h2 className="text-sm font-bold text-slate-900">Site Information & Institutional Profile</h2>
            </div>
            <span className="text-xs text-slate-400 font-medium">Contact & Geographic Verification</span>
          </div>

          <div className="p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 text-xs">
              <div>
                <span className="text-slate-400 font-semibold uppercase tracking-wider text-[10px] block">Institution Name</span>
                <span className="font-bold text-slate-900 text-sm block mt-0.5">{record.collegeProfile?.institutionName || "—"}</span>
                <span className="text-slate-500 text-[11px] block mt-0.5">Type: {record.collegeProfile?.institutionType || "Commercial / Industrial"}</span>
              </div>

              <div>
                <span className="text-slate-400 font-semibold uppercase tracking-wider text-[10px] block">Campus / Facility</span>
                <span className="font-bold text-slate-800 text-sm block mt-0.5">{survey.campusName || "Main Facility"}</span>
                <span className="text-slate-500 text-[11px] block mt-0.5">{survey.address || "Registered Site Address"}</span>
              </div>

              <div>
                <span className="text-slate-400 font-semibold uppercase tracking-wider text-[10px] block">Site Contact Person</span>
                <span className="font-bold text-slate-800 text-sm block mt-0.5">{survey.contactName || "—"}</span>
                <div className="text-slate-500 text-[11px] space-y-0.5 mt-0.5">
                  {survey.contactPhone && <div className="flex items-center gap-1"><Phone className="w-3 h-3 text-slate-400" /> {survey.contactPhone}</div>}
                  {survey.contactEmail && <div className="flex items-center gap-1"><Mail className="w-3 h-3 text-slate-400" /> {survey.contactEmail}</div>}
                </div>
              </div>

              <div>
                <span className="text-slate-400 font-semibold uppercase tracking-wider text-[10px] block">Surveyor In-Charge</span>
                <span className="font-bold text-slate-800 text-sm block mt-0.5">{survey.surveyorName || "Field Engineer"}</span>
                <div className="text-slate-500 text-[11px] mt-0.5">
                  {survey.surveyorPhone && <div>Phone: {survey.surveyorPhone}</div>}
                  <div className="font-mono text-[10px] text-slate-400">Date: <FormattedDate date={survey.surveyDate || survey.createdAt} /></div>
                </div>
              </div>
            </div>

            {/* GPS Metadata Strip */}
            {(survey.latitude || survey.longitude) && (
              <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 text-slate-600 font-mono">
                  <MapPin className="w-3.5 h-3.5 text-blue-600" />
                  <span>GPS Coordinates: {survey.latitude?.toFixed(6)}°, {survey.longitude?.toFixed(6)}°</span>
                </div>
                <a
                  href={`https://www.google.com/maps?q=${survey.latitude},${survey.longitude}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-blue-600 hover:text-blue-800 font-semibold text-xs flex items-center gap-1"
                >
                  <span>Open Satellite Map</span> <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            )}
          </div>
        </section>

        {/* SECTION 2: Civil, Spatial & Safety Constraints */}
        <section id="civil-space" className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
          <div className="px-6 py-4 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-lg bg-blue-600 text-white flex items-center justify-center text-xs font-bold">2</div>
              <h2 className="text-sm font-bold text-slate-900">Physical Site & Civil Space Feasibility</h2>
            </div>
            <span className="text-xs text-slate-400 font-medium">BESS Footprint, Crane Access & Fire Clearance</span>
          </div>

          <div className="p-6 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Allocated Area</span>
                <span className="text-lg font-black text-slate-900 block mt-1">
                  {feasibility?.areaLengthM || 0}m × {feasibility?.areaWidthM || 0}m
                </span>
                <span className="text-xs text-emerald-700 font-semibold block mt-0.5">
                  Total {areaM2.toFixed(1)} m² (~{areaSqFt.toFixed(0)} sq ft)
                </span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Installation Location</span>
                <span className="text-sm font-bold text-slate-800 capitalize block mt-1">
                  {feasibility?.locationType ? feasibility.locationType.replace(/_/g, " ") : "Outdoor Container Ground"}
                </span>
                <span className="text-xs text-slate-500 block mt-0.5">
                  Floor Level: {feasibility?.floorLevel === 0 ? "Ground Level (0)" : `Level ${feasibility?.floorLevel || 0}`}
                </span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Heavy Logistics Access</span>
                <div className="mt-1 space-y-1">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>Trailer Truck Access:</span>
                    <span className={feasibility?.truckAccess ? "text-emerald-700 flex items-center gap-0.5" : "text-red-700 flex items-center gap-0.5"}>
                      {feasibility?.truckAccess ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />} {feasibility?.truckAccess ? "Yes" : "Restricted"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>50-Ton Crane Clearance:</span>
                    <span className={feasibility?.craneAccess ? "text-emerald-700 flex items-center gap-0.5" : "text-red-700 flex items-center gap-0.5"}>
                      {feasibility?.craneAccess ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />} {feasibility?.craneAccess ? "Clear" : "Obstructed"}
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Interconnection Distances</span>
                <div className="mt-1 space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">To Main Panel:</span>
                    <span className="font-bold text-slate-800">{feasibility?.distanceToPanelM || "—"} meters</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">To Transformer:</span>
                    <span className="font-bold text-slate-800">{feasibility?.distanceToTransformerM || "—"} meters</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Environmental & Fire Safety Audit Grid */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50">
              <span className="text-xs font-bold text-slate-800 block mb-3">Environmental & Fire Safety Checklist</span>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
                <div className="flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${feasibility?.fireHydrant ? "bg-emerald-500" : "bg-red-500"}`} />
                  <span className="text-slate-700 font-medium">Hydrant Nearby: <strong>{feasibility?.fireHydrant ? "Yes" : "No"}</strong></span>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${feasibility?.fireDetection ? "bg-emerald-500" : "bg-amber-500"}`} />
                  <span className="text-slate-700 font-medium">Smoke/Heat Alarm: <strong>{feasibility?.fireDetection ? "Active" : "None"}</strong></span>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${feasibility?.fireSuppression ? "bg-emerald-500" : "bg-amber-500"}`} />
                  <span className="text-slate-700 font-medium">Gas Suppression: <strong>{feasibility?.fireSuppression ? "Yes" : "No"}</strong></span>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${!feasibility?.waterIngressRisk ? "bg-emerald-500" : "bg-red-500"}`} />
                  <span className="text-slate-700 font-medium">Water Ingress: <strong>{feasibility?.waterIngressRisk ? "Risk Flag" : "Low Risk"}</strong></span>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${!feasibility?.combustiblesNearby ? "bg-emerald-500" : "bg-red-500"}`} />
                  <span className="text-slate-700 font-medium">Combustibles: <strong>{feasibility?.combustiblesNearby ? "Present" : "Clear"}</strong></span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-blue-500" />
                  <span className="text-slate-700 font-medium">Flood Risk: <strong>{feasibility?.floodRisk || "Low"}</strong></span>
                </div>
              </div>

              {feasibility?.notes && (
                <div className="mt-3 pt-3 border-t border-slate-200 text-xs text-slate-600">
                  <strong className="text-slate-700">Surveyor Field Notes: </strong>
                  {feasibility.notes}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* SECTION 3: Electrical Infrastructure & Grid Interconnection */}
        <section id="electrical" className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
          <div className="px-6 py-4 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-lg bg-blue-600 text-white flex items-center justify-center text-xs font-bold">3</div>
              <h2 className="text-sm font-bold text-slate-900">Electrical Infrastructure & Grid Interconnection</h2>
            </div>
            <span className="text-xs text-slate-400 font-medium">Substation, Contract Load & Transformer Capacity</span>
          </div>

          <div className="p-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 text-xs">
              <div className="space-y-1">
                <span className="text-slate-400 font-semibold uppercase tracking-wider text-[10px] block">Utility / DISCOM</span>
                <span className="font-bold text-slate-800 text-sm block">{electrical?.utilityProvider || "State Electricity Board"}</span>
                <span className="text-slate-500 text-[11px] block">Supply Voltage: {electrical?.supplyVoltage || 11} kV</span>
              </div>

              <div className="space-y-1">
                <span className="text-slate-400 font-semibold uppercase tracking-wider text-[10px] block">Contract & Sanctioned Demand</span>
                <span className="font-bold text-slate-800 text-sm block">
                  {electrical?.contractDemandKva || 0} kVA / {electrical?.sanctionedLoadKw || 0} kW
                </span>
                <span className="text-slate-500 text-[11px] block">Connection: {electrical?.connectionType || "HT (High Tension)"}</span>
              </div>

              <div className="space-y-1">
                <span className="text-slate-400 font-semibold uppercase tracking-wider text-[10px] block">Transformer Capacity</span>
                <span className="font-bold text-slate-800 text-sm block">
                  {electrical?.transformerKva
                    ? `${electrical.transformerCount || 1} × ${electrical.transformerKva} kVA`
                    : electrical?.connectionType === "LT"
                      ? "Discom Distribution (LT)"
                      : electrical?.contractDemandKva
                        ? `~${Math.round(electrical.contractDemandKva * 1.25)} kVA (Inferred)`
                        : "Not Specified"}
                </span>
                <span className="text-slate-500 text-[11px] block">
                  {electrical?.transformerKva
                    ? `Total Capacity: ${((electrical?.transformerCount || 1) * electrical.transformerKva)} kVA`
                    : electrical?.connectionType === "LT"
                      ? "Direct 415V supply"
                      : electrical?.contractDemandKva
                        ? `Estimated from ${electrical.contractDemandKva} kVA Contract Demand`
                        : "—"}
                </span>
              </div>

              <div className="space-y-1">
                <span className="text-slate-400 font-semibold uppercase tracking-wider text-[10px] block">Power Factor & Metering</span>
                <span className="font-bold text-slate-800 text-sm block">
                  PF: {electrical?.powerFactor ? electrical.powerFactor.toFixed(2) : "0.90"} Lagging
                </span>
                <span className="text-slate-500 text-[11px] block">
                  Meter Make: {electrical?.meterMake || "Secure / L&T Smart Meter"}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 4: Diesel Generators & Backup Power */}
        <section id="dg-backup" className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
          <div className="px-6 py-4 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-lg bg-blue-600 text-white flex items-center justify-center text-xs font-bold">4</div>
              <h2 className="text-sm font-bold text-slate-900">Backup Diesel Generation (DG Sets)</h2>
            </div>
            <span className="text-xs text-slate-400 font-medium">Diesel Abatement & Generator Sizing</span>
          </div>

          <div className="p-6">
            {dgSets.length === 0 ? (
              <div className="text-center py-6 text-slate-400 text-xs font-semibold">
                No Diesel Generators reported at this facility.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="p-3">DG Set Label</th>
                      <th className="p-3">Rating (kVA / kW)</th>
                      <th className="p-3">Fuel Type</th>
                      <th className="p-3">Auto AMF Changeover</th>
                      <th className="p-3">Avg Run Hours / Day</th>
                      <th className="p-3 text-right">Specific Consumption</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {dgSets.map((dg, idx) => (
                      <tr key={dg.id || idx} className="hover:bg-slate-50/50">
                        <td className="p-3 font-bold text-slate-800">{dg.label || `DG Set #${idx + 1}`}</td>
                        <td className="p-3 font-semibold text-slate-900">
                          {dg.kvaRating || 0} kVA ({((dg.kvaRating || 0) * (dg.powerFactor || 0.8)).toFixed(0)} kW)
                        </td>
                        <td className="p-3 text-slate-600 uppercase font-medium">{dg.fuelType || "Diesel"}</td>
                        <td className="p-3">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${dg.autoChangeover ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
                            {dg.autoChangeover ? "Automatic AMF" : "Manual Transfer"}
                          </span>
                        </td>
                        <td className="p-3 font-semibold text-slate-800">{dg.avgRunHoursDay || 0} hrs/day</td>
                        <td className="p-3 text-right font-mono text-slate-700">
                          {dg.litresPerHour ? `${dg.litresPerHour} L/hr` : "~0.28 L/kWh"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        {/* SECTION 5: Load Inventory & Critical Circuits */}
        <section id="critical-loads" className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
          <div className="px-6 py-4 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-lg bg-blue-600 text-white flex items-center justify-center text-xs font-bold">5</div>
              <h2 className="text-sm font-bold text-slate-900">Load Inventory & Critical Circuits Breakdown</h2>
            </div>
            <span className="text-xs text-slate-400 font-medium">BESS Discharge Target Load</span>
          </div>

          <div className="p-6 space-y-6">
            {/* Storage Sizing & Critical Load Capacity Summary */}
            <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="space-y-1">
                <span className="font-bold text-blue-950 text-sm block">Designated Critical Load Capacity</span>
                <span className="text-blue-700 block">
                  Total Connected Load: <strong>{totalConnectedKw.toFixed(1)} kW</strong> ({loads.length} items) · Essential Backup Load: <strong>{totalCriticalKw.toFixed(1)} kW</strong> · Target Backup Duration: <strong>{backupReq?.requiredBackupHours || 2} Hours</strong>
                </span>
              </div>
              <div className="px-4 py-2 rounded-xl bg-blue-600 text-white font-bold text-xs shadow-xs flex items-center gap-2">
                <Zap className="w-4 h-4 text-amber-300" />
                <span>Minimum Storage Requirement: {((totalCriticalKw * (backupReq?.requiredBackupHours || 2))).toFixed(0)} kWh</span>
              </div>
            </div>

            {/* Visual Site Equipment Cart (Matching Surveyor Cart in Read-Only) */}
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">
                    ADDED SITE EQUIPMENT CART ({cartBlocks.length + sharedItems.length} BLOCKS / {loads.length} ITEMS)
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Configured room templates and appliance blocks assessed during field survey.
                  </p>
                </div>
                <div className="flex items-center gap-1.5 self-start sm:self-auto px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-600 text-[11px] font-bold">
                  <Lock className="w-3 h-3 text-slate-400" />
                  <span>Read-Only View</span>
                </div>
              </div>

              {loads.length === 0 ? (
                <div className="text-xs text-slate-500 italic p-4 bg-slate-50 rounded-xl border border-slate-200 text-center">
                  No discrete appliance loads or room blocks recorded. Critical load assessed from main LT breaker.
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Cart Room Blocks */}
                  {cartBlocks.map((block, bIdx) => {
                    const blockTotalKw = block.items.reduce((s, i) => s + i.quantity * i.ratedKw, 0);
                    const blockCriticalKw = block.items
                      .filter((i) => i.isCritical)
                      .reduce((s, i) => s + i.quantity * i.ratedKw, 0);
                    const singleRoomKw = block.roomCount > 0 ? blockTotalKw / block.roomCount : blockTotalKw;

                    return (
                      <div
                        key={bIdx}
                        className="p-5 rounded-2xl border border-slate-200/90 bg-white space-y-3.5 shadow-2xs hover:border-slate-300 transition-all"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200/70 text-teal-700 flex items-center justify-center shrink-0 shadow-2xs">
                              <GraduationCap className="w-5 h-5 text-teal-600" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <h4 className="text-sm font-bold text-slate-900 truncate">
                                  {block.blockName}
                                </h4>
                                {block.roomCount > 1 && (
                                  <span className="text-[10px] font-bold font-mono px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                                    ×{block.roomCount} rooms
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-500 mt-0.5">
                                {block.items.length} appliance types · {singleRoomKw.toFixed(2)} kW/room
                              </p>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="text-base font-mono font-black text-slate-900">
                              {blockTotalKw.toFixed(1)} kW
                            </div>
                            {blockCriticalKw > 0 && (
                              <div className="text-xs font-mono font-bold text-rose-600">
                                {blockCriticalKw.toFixed(1)} kW crit
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Pill Badges matching surveyor view */}
                        <div className="flex flex-wrap gap-2 pt-3 border-t border-slate-100">
                          {block.items.map((item) => {
                            const cleanName = item.equipmentName?.replace(/^.+?\([×x]\d+\):\s*/, "") || item.equipmentName;
                            const totalKw = item.quantity * item.ratedKw;
                            return (
                              <div
                                key={item.id}
                                className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 flex items-center gap-2 shadow-2xs"
                              >
                                <span
                                  className={`w-2 h-2 rounded-full shrink-0 ${
                                    item.isCritical ? "bg-rose-500 ring-2 ring-rose-200" : "bg-slate-400"
                                  }`}
                                  title={item.isCritical ? "Essential Critical Load" : "Non-Essential Load"}
                                />
                                <span className="font-semibold text-slate-900">
                                  {cleanName}
                                </span>
                                <span className="text-slate-500 font-mono text-[11px]">
                                  ({item.quantity} units · {totalKw.toFixed(1)} kW)
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}

                  {/* Shared & Central Plant Equipment Block */}
                  {sharedItems.length > 0 && (
                    <div className="p-5 rounded-2xl border border-amber-200/90 bg-amber-50/20 space-y-3.5 shadow-2xs">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 border border-amber-300/70 flex items-center justify-center shrink-0 shadow-2xs">
                            <Building2 className="w-5 h-5 text-amber-700" />
                          </div>
                          <div>
                            <h4 className="text-sm font-bold text-slate-900">
                              Central & Shared Plant Equipment
                            </h4>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {sharedItems.length} campus-wide common assets (chillers, pumps, fire systems)
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="text-base font-mono font-black text-slate-900">
                            {sharedItems.reduce((s, i) => s + i.quantity * i.ratedKw, 0).toFixed(1)} kW
                          </div>
                          <div className="text-xs font-mono font-bold text-rose-600">
                            {sharedItems
                              .filter((i) => i.isCritical)
                              .reduce((s, i) => s + i.quantity * i.ratedKw, 0)
                              .toFixed(1)}{" "}
                            kW crit
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2 pt-3 border-t border-amber-200/50">
                        {sharedItems.map((item) => (
                          <div
                            key={item.id}
                            className="px-3 py-1.5 rounded-xl bg-white border border-amber-200 text-xs text-slate-700 flex items-center gap-2 shadow-2xs"
                          >
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                item.isCritical ? "bg-rose-500 ring-2 ring-rose-200" : "bg-slate-400"
                              }`}
                              title={item.isCritical ? "Essential Critical Load" : "Non-Essential Load"}
                            />
                            <span className="font-semibold text-slate-900">
                              {item.equipmentName}
                            </span>
                            <span className="text-slate-500 font-mono text-[11px]">
                              ({item.quantity} units · {(item.quantity * item.ratedKw).toFixed(1)} kW)
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Categorized Summary Grid */}
            {Object.keys(categorySummary).length > 0 && (
              <div className="space-y-3 pt-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">
                  Equipment Category Distribution
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 text-xs">
                  {Object.entries(categorySummary).map(([catKey, data]) => {
                    const label = LOAD_CATEGORY_LABELS[catKey as LoadCategory] || catKey.toUpperCase();
                    return (
                      <div key={catKey} className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/80 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                          <span className="truncate">{label}</span>
                          <span className="font-mono text-slate-400">{data.count} units</span>
                        </div>
                        <div className="text-base font-extrabold text-slate-900 font-mono">
                          {data.totalKw.toFixed(1)} kW
                        </div>
                        <div className="text-[10px] text-slate-500 flex items-center justify-between">
                          <span>Critical:</span>
                          <span className="font-bold text-rose-600 font-mono">{data.criticalKw.toFixed(1)} kW</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Full Itemized Equipment Inventory Table */}
            {loads.length > 0 && (
              <div className="space-y-3 pt-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">
                  Itemized Appliance & Equipment Register ({loads.length} Line Items)
                </h3>
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wider border-b border-slate-200">
                      <tr>
                        <th className="p-3">Equipment / Appliance</th>
                        <th className="p-3">Category</th>
                        <th className="p-3 text-right">Qty</th>
                        <th className="p-3 text-right">Unit kW</th>
                        <th className="p-3 text-right">Total kW</th>
                        <th className="p-3 text-center">Daily Usage</th>
                        <th className="p-3 text-center">Criticality</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {loads.map((l, i) => {
                        const cleanName = l.equipmentName?.replace(/^.+?\([×x]\d+\):\s*/, "") || l.equipmentName;
                        const totalItemKw = (l.ratedKw || 0) * (l.quantity || 1);
                        return (
                          <tr key={l.id || i} className="hover:bg-slate-50/60 transition-colors">
                            <td className="p-3 font-semibold text-slate-900">{cleanName}</td>
                            <td className="p-3 text-slate-600">
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-bold">
                                {LOAD_CATEGORY_LABELS[l.category] || l.category}
                              </span>
                            </td>
                            <td className="p-3 text-right font-mono font-medium text-slate-800">{l.quantity}</td>
                            <td className="p-3 text-right font-mono text-slate-600">{l.ratedKw.toFixed(2)}</td>
                            <td className="p-3 text-right font-mono font-bold text-slate-900">{totalItemKw.toFixed(1)} kW</td>
                            <td className="p-3 text-center text-slate-600 font-mono text-[11px]">{l.usageHours}h / day</td>
                            <td className="p-3 text-center">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  l.isCritical
                                    ? "bg-rose-100 text-rose-800 border border-rose-200"
                                    : "bg-slate-100 text-slate-600 border border-slate-200"
                                }`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${l.isCritical ? "bg-rose-500" : "bg-slate-400"}`} />
                                {l.isCritical ? "Critical BESS" : "Sheddable"}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Designated Critical Circuits from SLD (if separate criticalLoads exists) */}
            {criticalLoads.length > 0 && (
              <div className="space-y-3 pt-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">
                  SLD Feeder & Distribution Critical Circuits ({criticalLoads.length} Circuits)
                </h3>
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wider border-b border-slate-200">
                      <tr>
                        <th className="p-3">Circuit / Sub-Panel Feeder</th>
                        <th className="p-3">Designation</th>
                        <th className="p-3 text-right">Power Rating (kW)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {criticalLoads.map((c, i) => (
                        <tr key={c.id || i} className="hover:bg-slate-50/50">
                          <td className="p-3 font-bold text-slate-800">{c.customName || `Critical Branch #${i + 1}`}</td>
                          <td className="p-3">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${c.selected ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600"}`}>
                              {c.selected ? "High Priority Critical" : "Non-Essential Sheddable"}
                            </span>
                          </td>
                          <td className="p-3 text-right font-mono font-bold text-slate-900">{c.kw} kW</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* SECTION 6: Tariffs & Energy Billing History */}
        <section id="tariff-billing" className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
          <div className="px-6 py-4 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-lg bg-blue-600 text-white flex items-center justify-center text-xs font-bold">6</div>
              <h2 className="text-sm font-bold text-slate-900">Utility Tariffs & Energy Billing History</h2>
            </div>
            <span className="text-xs text-slate-400 font-medium">Arbitrage Spread & Demand Charge Rates</span>
          </div>

          <div className="p-6 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Tariff Category</span>
                <span className="text-sm font-bold text-slate-900 block mt-1">{tariff?.tariffCategory || "HT-2 Commercial / Industrial"}</span>
                <span className="text-slate-500 text-[11px] block mt-0.5">Time of Day (TOD) enabled</span>
              </div>

              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Base Energy Charge</span>
                <span className="text-sm font-bold text-slate-900 block mt-1">₹{tariff?.energyChargePerKwh ? tariff.energyChargePerKwh.toFixed(2) : "8.50"} / kWh</span>
                <span className="text-slate-500 text-[11px] block mt-0.5">Off-peak export: ₹{tariff?.exportRatePerKwh || "3.50"}</span>
              </div>

              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Demand Charge Rate</span>
                <span className="text-sm font-bold text-slate-900 block mt-1">₹{tariff?.demandChargePerKvaMonth || 450} / kVA / month</span>
                <span className="text-slate-500 text-[11px] block mt-0.5">Fixed billing demand</span>
              </div>

              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">TOD Slabs</span>
                <span className="text-sm font-bold text-amber-700 block mt-1">
                  Peak: ₹{((tariff?.energyChargePerKwh || 8.5) * 1.25).toFixed(2)}/kWh
                </span>
                <span className="text-emerald-700 text-[11px] block mt-0.5">
                  Off-Peak: ₹{((tariff?.energyChargePerKwh || 8.5) * 0.85).toFixed(2)}/kWh
                </span>
              </div>
            </div>

            {/* Historical Bills Table */}
            {bills.length > 0 && (
              <div>
                <span className="text-xs font-bold text-slate-800 block mb-2">Historical Utility Bills Record ({bills.length} Months)</span>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider border-b border-slate-200">
                      <tr>
                        <th className="p-3">Billing Month</th>
                        <th className="p-3 text-right">Consumption (kWh)</th>
                        <th className="p-3 text-right">Max Recorded Demand</th>
                        <th className="p-3 text-right">Power Factor</th>
                        <th className="p-3 text-right">Billed Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {bills.map((b, i) => (
                        <tr key={b.id || i} className="hover:bg-slate-50/50">
                          <td className="p-3 font-bold text-slate-800">{b.billMonth}</td>
                          <td className="p-3 text-right font-mono text-slate-900">{b.kwhConsumed ? b.kwhConsumed.toLocaleString() : "—"}</td>
                          <td className="p-3 text-right font-mono font-semibold text-slate-800">{b.maxDemandKva ? `${b.maxDemandKva} kVA` : "—"}</td>
                          <td className="p-3 text-right font-mono text-slate-600">{b.avgPowerFactor ? b.avgPowerFactor.toFixed(2) : "0.96"}</td>
                          <td className="p-3 text-right font-mono font-bold text-emerald-800">
                            {b.billAmount ? `₹${b.billAmount.toLocaleString()}` : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* SECTION 7: Solar PV & Renewable Generation */}
        <section id="solar" className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
          <div className="px-6 py-4 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-lg bg-blue-600 text-white flex items-center justify-center text-xs font-bold">7</div>
              <h2 className="text-sm font-bold text-slate-900">Solar PV & On-Site Renewable Generation</h2>
            </div>
            <span className="text-xs text-slate-400 font-medium">Solar-Plus-Storage Integration</span>
          </div>

          <div className="p-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 text-xs">
              <div>
                <span className="text-slate-400 font-semibold uppercase tracking-wider text-[10px] block">Installed Solar Capacity</span>
                <span className="font-bold text-slate-900 text-sm block mt-0.5">
                  {solar?.kwpInstalled ? `${solar.kwpInstalled} kWp` : "0 kWp (None Installed)"}
                </span>
                <span className="text-slate-500 text-[11px] block mt-0.5">
                  Type: {solar?.solarType ? solar.solarType.replace(/_/g, " ") : "Rooftop On-Grid"}
                </span>
              </div>

              <div>
                <span className="text-slate-400 font-semibold uppercase tracking-wider text-[10px] block">Inverter Sizing</span>
                <span className="font-bold text-slate-800 text-sm block mt-0.5">
                  {solar?.inverterCapacityKw ? `${solar.inverterCapacityKw} kW AC` : "—"}
                </span>
                <span className="text-slate-500 text-[11px] block mt-0.5">Make: {solar?.inverterMake || "String Inverter"}</span>
              </div>

              <div>
                <span className="text-slate-400 font-semibold uppercase tracking-wider text-[10px] block">Net Metering Status</span>
                <span className="font-bold text-slate-800 text-sm block mt-0.5">
                  {solar?.netMetering ? "Active Net Metering" : "Gross Metering / Captive"}
                </span>
                <span className="text-slate-500 text-[11px] block mt-0.5">Grid feedback authorized</span>
              </div>

              <div>
                <span className="text-slate-400 font-semibold uppercase tracking-wider text-[10px] block">Annual Generation Est.</span>
                <span className="font-bold text-slate-800 text-sm block mt-0.5">
                  {solar?.kwpInstalled ? `~${(solar.kwpInstalled * 1450).toLocaleString()} kWh/yr` : "—"}
                </span>
                <span className="text-slate-500 text-[11px] block mt-0.5">Capacity Factor: ~16.5%</span>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 8: BESS Objectives & Value Stream Ranking */}
        <section id="objectives" className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
          <div className="px-6 py-4 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-lg bg-blue-600 text-white flex items-center justify-center text-xs font-bold">8</div>
              <h2 className="text-sm font-bold text-slate-900">BESS Objectives & Priority Use Cases</h2>
            </div>
            <span className="text-xs text-slate-400 font-medium">Client Commercial Goals</span>
          </div>

          <div className="p-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {objectives.length > 0 ? (
                objectives.map((obj, i) => (
                  <div key={obj.id || i} className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
                      {obj.priorityRank || i + 1}
                    </span>
                    <div>
                      <h4 className="font-bold text-xs text-slate-900 capitalize">
                        {obj.objective ? obj.objective.replace(/_/g, " ") : "Primary BESS Objective"}
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">Rank {obj.priorityRank || i + 1} Strategic Goal</p>
                    </div>
                  </div>
                ))
              ) : (
                <>
                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0">1</span>
                    <div>
                      <h4 className="font-bold text-xs text-slate-900">Demand Charge Management / Peak Shaving</h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">Mitigate contract demand overrun penalties</p>
                    </div>
                  </div>
                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0">2</span>
                    <div>
                      <h4 className="font-bold text-xs text-slate-900">Diesel Abatement / Generator Replacement</h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">Offset high LCOE diesel fuel during outages</p>
                    </div>
                  </div>
                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0">3</span>
                    <div>
                      <h4 className="font-bold text-xs text-slate-900">Time-of-Day (TOD) Energy Arbitrage</h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">Charge during off-peak and discharge during peak</p>
                    </div>
                  </div>
                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0">4</span>
                    <div>
                      <h4 className="font-bold text-xs text-slate-900">Critical Load Backup & Power Quality</h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">Seamless UPS-grade transition on grid interruption</p>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </section>

        {/* SECTION 9: Photographic Evidence & Documentation Gallery */}
        <section id="photos" className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
          <div className="px-6 py-4 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-lg bg-blue-600 text-white flex items-center justify-center text-xs font-bold">9</div>
              <h2 className="text-sm font-bold text-slate-900">Photographic Evidence & Site Verification ({photos.length})</h2>
            </div>
            <span className="text-xs text-slate-400 font-medium">SLDs, Nameplates, BESS Area & Transformers</span>
          </div>

          <div className="p-6">
            {photos.length === 0 ? (
              <div className="text-center py-8 text-slate-400 text-xs">
                <ImageIcon className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="font-semibold text-slate-600">No photos attached to this survey.</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                {photos.map((photo, index) => {
                  const tagLabel = PHOTO_TAG_LABELS[photo.tag as PhotoTag] || photo.tag;
                  return (
                    <div
                      key={photo.id || index}
                      onClick={() => setSelectedPhotoIndex(index)}
                      className="group cursor-pointer rounded-xl border border-slate-200 overflow-hidden bg-slate-50 hover:shadow-md transition-all flex flex-col"
                    >
                      <div className="relative aspect-square w-full bg-slate-100 overflow-hidden">
                        {photo.dataUrl ? (
                          <img
                            src={photo.dataUrl}
                            alt={photo.caption || tagLabel}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-slate-400">
                            <ImageIcon className="w-6 h-6" />
                          </div>
                        )}
                        <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded bg-black/70 text-white text-[9px] font-bold uppercase backdrop-blur-xs">
                          {tagLabel}
                        </span>
                      </div>
                      <div className="p-2 text-[10px] space-y-0.5">
                        <p className="font-semibold text-slate-800 truncate">{photo.caption || tagLabel}</p>
                        <p className="text-slate-400 font-mono text-[9px]">
                          <FormattedDate date={photo.capturedAt} />
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* SECTION 10: Empirical Bill Benchmark Audit & Completeness Verification */}
        <div id="audit" className="space-y-6">
          <SurveyPlausibilityAuditCard surveyRecord={record} />

          <section className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-lg bg-blue-600 text-white flex items-center justify-center text-xs font-bold">10</div>
                <h2 className="text-sm font-bold text-slate-900">Field Survey Completeness Checklist</h2>
              </div>
              <span className="text-xs text-slate-400 font-medium">Mandatory Engineering Gates</span>
            </div>

          <div className="p-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200 mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                  <FileCheck2 className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-xs text-slate-900">Completeness Index: {validation.completionScore}%</h4>
                  <p className="text-[11px] text-slate-500">
                    {validation.isComplete
                      ? "All mandatory engineering fields are complete and verified."
                      : `${validation.incompleteSteps.length} section(s) marked incomplete by surveyor.`}
                  </p>
                </div>
              </div>

              <div className="text-right">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Created & Locked</span>
                <span className="font-mono text-xs font-semibold text-slate-700">
                  <FormattedDate date={survey.createdAt} type="datetime" />
                </span>
              </div>
            </div>

            {validation.incompleteSteps.length > 0 && (
              <div className="space-y-2">
                <span className="text-xs font-bold text-amber-800 block">Pending Incomplete Parameters:</span>
                {validation.incompleteSteps.map((s, idx) => (
                  <div key={idx} className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                    <strong>Step {s.stepNumber} ({s.stepTitle}):</strong> {s.missingRequirements.join(", ")}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
      </main>

      {/* Lightbox for Photo Inspection */}
      {selectedPhotoIndex !== null && photos.length > 0 && (
        <PhotoLightboxModal
          isOpen={selectedPhotoIndex !== null}
          photos={photos}
          currentIndex={selectedPhotoIndex}
          onClose={() => setSelectedPhotoIndex(null)}
          onNavigate={(newIdx) => setSelectedPhotoIndex(newIdx)}
        />
      )}
    </div>
  );
}
