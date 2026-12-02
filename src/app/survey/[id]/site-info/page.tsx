"use client";

import { useState, useCallback } from "react";
import { usePathname } from "next/navigation";
import { useSurveys } from "@/lib/survey-context";
import { INSTITUTION_TYPE_LABELS, type InstitutionType, type CollegeProfile } from "@/lib/types";
import { useAutosaveStatus } from "../layout";
import {
  PageHeader,
  WhyThisMatters,
  SectionCard,
  FormField,
  SelectField,
} from "@/components/besstimate";
import { useValidation } from "@/lib/useValidation";

const CLIMATE_ZONE_OPTIONS = [];

const MONTH_LABELS = [];

type GpsState = "idle" | "loading" | "success" | "error";

export default function SiteInfoStep() {
  const pathname = usePathname();
  const surveyId = pathname.split("/")[2] || "srv-001";
  const { getSurvey, updateSurveyData, isMounted } = useSurveys();
  const record = getSurvey(surveyId);

  // 404 Guard
  if (isMounted && !record) {
    return (
      <div className="max-w-md mx-auto my-12 bg-white rounded-2xl shadow-sm border border-slate-200 p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-red-50 text-red-600 font-black text-xl flex items-center justify-center mx-auto border border-red-100">
          404
        </div>
        <h2 className="text-xl font-bold text-slate-900">Survey Not Found</h2>
        <p className="text-xs text-slate-500 leading-relaxed">
          The requested survey ID <code className="bg-slate-100 text-slate-800 px-2 py-0.5 rounded font-mono font-semibold">{surveyId}</code> does not exist or has been removed.
        </p>
        <div className="pt-2">
          <a
            href="/"
            className="inline-block w-full py-2.5 px-4 bg-brand-navy hover:bg-brand-navy/90 text-white font-bold text-xs rounded-xl shadow-sm transition-colors"
          >
            ← Return to Portal
          </a>
        </div>
      </div>
    );
  }

  const collegeProfile = (record?.collegeProfile || {}) as Partial<CollegeProfile>;
  const survey = record?.survey || ({} as any);
  const { notifySaving, notifySaved, notifyError } = useAutosaveStatus();

  const [gpsState, setGpsState] = useState<GpsState>("idle");
  const [gpsError, setGpsError] = useState<string>("");

  // Validation rules for survey fields
  const validation = useValidation([
    {
      field: "campusName",
      validate: (v) =>
        !v?.trim() ? { level: "warning", message: "Campus name helps identify the location" } : null,
    },
    {
      field: "city",
      validate: (v) =>
        !v?.trim() ? { level: "error", message: "City is required" } : null,
    },
    {
      field: "state",
      validate: (v) =>
        !v?.trim() ? { level: "error", message: "State is required" } : null,
    },
    {
      field: "pincode",
      validate: (v) => {
        if (!v?.trim()) return { level: "error", message: "Pincode is required" };
        if (!/^\d{6}$/.test(v)) return { level: "error", message: "Enter valid 6-digit pincode" };
        return null;
      },
    },
    {
      field: "contactName",
      validate: (v) =>
        !v?.trim() ? { level: "warning", message: "Site contact helps with follow-up" } : null,
    },
    {
      field: "contactPhone",
      validate: (v) =>
        !v?.trim() ? { level: "warning", message: "Phone number recommended" } : null,
    },
    {
      field: "contactEmail",
      validate: (v) => {
        if (!v?.trim()) return null; // Optional
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))
          return { level: "error", message: "Enter a valid email address" };
        return null;
      },
    },
  ]);

  const handleFieldChange = useCallback(
    (field: string, value: any) => {
      notifySaving();
      try {
        updateSurveyData(surveyId, "collegeProfile", {
          ...record.collegeProfile,
          id: record.collegeProfile?.id || `cp-${surveyId}`,
          surveyId,
          [field]: value,
        });
        notifySaved();
      } catch {
        notifyError();
      }
    },
    [surveyId, record.collegeProfile, updateSurveyData, notifySaving, notifySaved, notifyError]
  );

  const handleSurveyFieldChange = useCallback(
    (field: string, value: any) => {
      notifySaving();
      try {
        updateSurveyData(surveyId, "survey", {
          ...record.survey,
          [field]: value,
        });
        validation.validateField(field, value);
        notifySaved();
      } catch {
        notifyError();
      }
    },
    [surveyId, record.survey, updateSurveyData, validation, notifySaving, notifySaved, notifyError]
  );

  const handleVacationToggle = useCallback(() => {}, []);

  const handleGetLocation = () => {
    if (!("geolocation" in navigator)) {
      setGpsState("error");
      setGpsError("Geolocation is not supported by this browser");
      return;
    }

    setGpsState("loading");
    setGpsError("");

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(4));
        const lng = Number(pos.coords.longitude.toFixed(4));
        notifySaving();
        updateSurveyData(surveyId, "survey", {
          ...record.survey,
          latitude: lat,
          longitude: lng,
        });
        notifySaved();
        setGpsState("success");
      },
      (err) => {
        setGpsState("error");
        switch (err.code) {
          case err.PERMISSION_DENIED:
            setGpsError("Location permission denied. Please enable it in browser settings.");
            break;
          case err.POSITION_UNAVAILABLE:
            setGpsError("Location unavailable. Check if GPS is enabled on your device.");
            break;
          case err.TIMEOUT:
            setGpsError("Location request timed out. Try again.");
            break;
          default:
            setGpsError("Unable to retrieve location.");
        }
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // Institution type options
  const institutionOptions = Object.entries(INSTITUTION_TYPE_LABELS).map(([value, label]) => ({
    value,
    label,
  }));

  return (
    <div className="space-y-5">
      <PageHeader
        icon="🏢"
        title="Site Information"
        description="Complete institutional profile, location details, and contact information for the BESS survey."
      />

      <WhyThisMatters>
        This comprehensive data captures the institution's identity, scale, operating context, geographic location, and key contacts — 
        enabling accurate BESS sizing, financial analysis, and follow-up coordination.
      </WhyThisMatters>

      {/* Section 1: Basic Identification */}
      <SectionCard title="Basic Identification" icon="📋">
        <div className="space-y-4">
          <FormField
            label="Institution Name"
            required
            hint="Official name of the college/institution"
          >
            <input
              type="text"
              className="field-input"
              value={collegeProfile.institutionName || ""}
              onChange={(e) => handleFieldChange("institutionName", e.target.value)}
              placeholder="e.g. Azad Institute of Engineering & Technology"
              autoComplete="organization"
            />
          </FormField>

          <SelectField
            label="Institution Type"
            required
            value={collegeProfile.institutionType || "college"}
            onChange={(v) => handleFieldChange("institutionType", v)}
            options={institutionOptions}
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField label="Established Year" hint="Foundation year">
              <input
                type="number"
                className="field-input"
                value={collegeProfile.establishedYear || ""}
                onChange={(e) => handleFieldChange("establishedYear", e.target.value ? parseInt(e.target.value) : null)}
                placeholder="e.g. 2005"
                min="1900"
                max={new Date().getFullYear()}
              />
            </FormField>

            <FormField label="Affiliated University" hint="Optional">
              <input
                type="text"
                className="field-input"
                value={collegeProfile.affiliatedUniversity || ""}
                onChange={(e) => handleFieldChange("affiliatedUniversity", e.target.value)}
                placeholder="e.g. AKTU Lucknow"
              />
            </FormField>
          </div>
        </div>
      </SectionCard>

      {/* Section 2: Site Location */}
      <SectionCard title="Site Location" icon="📍">
        <div className="space-y-4">
          <FormField
            label="Campus / Branch"
            required
            hint="Campus identifier or specify in Postal Address"
          >
            <input
              type="text"
              className="field-input"
              value={survey.campusName || ""}
              onChange={(e) => handleSurveyFieldChange("campusName", e.target.value)}
              placeholder="e.g. Main Campus / Sector 62"
            />
          </FormField>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <FormField label="City" required error={validation.getFieldError("city")}>
              <input
                type="text"
                className={`field-input ${validation.getFieldError("city") ? "field-error" : ""}`}
                value={survey.city || ""}
                onChange={(e) => handleSurveyFieldChange("city", e.target.value)}
                onBlur={() => {
                  validation.touch("city");
                  validation.validateField("city", survey.city);
                }}
                placeholder="e.g. Lucknow"
              />
            </FormField>

            <FormField label="State" required error={validation.getFieldError("state")}>
              <input
                type="text"
                className={`field-input ${validation.getFieldError("state") ? "field-error" : ""}`}
                value={survey.state || ""}
                onChange={(e) => handleSurveyFieldChange("state", e.target.value)}
                onBlur={() => {
                  validation.touch("state");
                  validation.validateField("state", survey.state);
                }}
                placeholder="e.g. Uttar Pradesh"
              />
            </FormField>

            <FormField label="Pincode" required error={validation.getFieldError("pincode")}>
              <input
                type="text"
                className={`field-input ${validation.getFieldError("pincode") ? "field-error" : ""}`}
                value={survey.pincode || ""}
                onChange={(e) => handleSurveyFieldChange("pincode", e.target.value)}
                onBlur={() => {
                  validation.touch("pincode");
                  validation.validateField("pincode", survey.pincode);
                }}
                placeholder="e.g. 226010"
                maxLength={6}
              />
            </FormField>
          </div>

          <FormField
            label="Full Postal Address"
            required
            hint="Complete facility postal address"
          >
            <textarea
              className="field-input min-h-[80px]"
              value={survey.address || ""}
              onChange={(e) => handleSurveyFieldChange("address", e.target.value)}
              placeholder="Complete postal address..."
            />
          </FormField>

          {/* GPS Coordinates */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="field-label mb-0">GPS Coordinates</label>
              <button
                type="button"
                onClick={handleGetLocation}
                disabled={gpsState === "loading"}
                className={`text-xs font-semibold px-3 py-1.5 rounded-lg transition-all ${gpsState === "loading"
                  ? "text-slate-400 bg-slate-100 cursor-wait"
                  : "text-brand-brightblue bg-brand-brightblue/10 hover:bg-brand-brightblue/20"
                  }`}
              >
                {gpsState === "loading" ? (
                  <span className="flex items-center gap-1.5">
                    <span className="autosave-spinner" />
                    Fetching...
                  </span>
                ) : (
                  "📍 Use Current Location"
                )}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="text-[10px] text-slate-500 uppercase font-semibold">Latitude</span>
                <input
                  type="number"
                  step="any"
                  className="field-input font-mono text-sm"
                  value={survey.latitude ?? ""}
                  onChange={(e) =>
                    handleSurveyFieldChange("latitude", e.target.value === "" ? ("" as any) : parseFloat(e.target.value))
                  }
                  placeholder="28.6273"
                />
              </div>
              <div>
                <span className="text-[10px] text-slate-500 uppercase font-semibold">Longitude</span>
                <input
                  type="number"
                  step="any"
                  className="field-input font-mono text-sm"
                  value={survey.longitude ?? ""}
                  onChange={(e) =>
                    handleSurveyFieldChange("longitude", e.target.value === "" ? ("" as any) : parseFloat(e.target.value))
                  }
                  placeholder="77.3754"
                />
              </div>
            </div>

            {/* GPS status feedback */}
            {gpsState === "success" && (
              <div className="inline-info mt-2">
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                  <circle cx="7" cy="7" r="6" stroke="currentColor" strokeWidth="1.5" />
                  <path d="M4.5 7L6.5 9L9.5 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                GPS captured successfully
              </div>
            )}
            {gpsState === "error" && gpsError && (
              <div className="inline-error mt-2">
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                  <circle cx="7" cy="7" r="6" stroke="currentColor" strokeWidth="1.5" />
                  <path d="M7 4.5V7.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                  <circle cx="7" cy="9.5" r="0.6" fill="currentColor" />
                </svg>
                {gpsError}
              </div>
            )}

            {/* Map link when coordinates exist */}
            {survey.latitude && survey.longitude && survey.latitude !== 0 && survey.longitude !== 0 && (
              <a
                href={`https://www.google.com/maps?q=${survey.latitude},${survey.longitude}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs text-brand-brightblue font-medium mt-2 hover:underline"
              >
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                  <path d="M10 1L1 5.5L5 7L6.5 11L10 1Z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
                </svg>
                View on Google Maps →
              </a>
            )}
          </div>
        </div>
      </SectionCard>

      {/* Section 3: Contact & Surveyor Details */}
      <SectionCard title="Contact & Surveyor Details" icon="👤">
        <div className="space-y-4">
          <FormField
            label="Site Contact Person"
            required
            warning={validation.getFieldWarning("contactName")}
          >
            <input
              type="text"
              className="field-input"
              value={survey.contactName || ""}
              onChange={(e) => handleSurveyFieldChange("contactName", e.target.value)}
              onBlur={() => {
                validation.touch("contactName");
                validation.validateField("contactName", survey.contactName);
              }}
              placeholder="e.g. Dr. Anand Verma (Admin Officer)"
              autoComplete="name"
            />
          </FormField>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField
              label="Phone"
              required
              warning={validation.getFieldWarning("contactPhone")}
            >
              <input
                type="tel"
                className="field-input"
                value={survey.contactPhone || ""}
                onChange={(e) => handleSurveyFieldChange("contactPhone", e.target.value)}
                onBlur={() => {
                  validation.touch("contactPhone");
                  validation.validateField("contactPhone", survey.contactPhone);
                }}
                placeholder="98765 43210"
                autoComplete="tel"
              />
            </FormField>

            <FormField
              label="Email"
              error={validation.getFieldError("contactEmail")}
            >
              <input
                type="email"
                className={`field-input ${validation.getFieldError("contactEmail") ? "field-error" : ""}`}
                value={survey.contactEmail || ""}
                onChange={(e) => handleSurveyFieldChange("contactEmail", e.target.value)}
                onBlur={() => {
                  validation.touch("contactEmail");
                  validation.validateField("contactEmail", survey.contactEmail);
                }}
                placeholder="admin@greenfield.edu.in"
                autoComplete="email"
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <FormField label="Surveyor Name" required>
              <input
                type="text"
                className="field-input"
                value={survey.surveyorName || ""}
                onChange={(e) => handleSurveyFieldChange("surveyorName", e.target.value)}
                autoComplete="name"
                placeholder="e.g. Ravi Kumar"
              />
            </FormField>

            <FormField label="Surveyor Phone" required>
              <input
                type="tel"
                className="field-input"
                value={survey.surveyorPhone || ""}
                onChange={(e) => handleSurveyFieldChange("surveyorPhone", e.target.value)}
                placeholder="98765 43210"
                autoComplete="tel"
              />
            </FormField>

            <FormField label="Survey Date" required>
              <input
                type="date"
                className="field-input"
                value={survey.surveyDate || ""}
                onChange={(e) => handleSurveyFieldChange("surveyDate", e.target.value)}
              />
            </FormField>
          </div>
        </div>
      </SectionCard>


    </div>
  );
}
