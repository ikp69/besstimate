"use client";

import { useState, useCallback, useEffect } from "react";
import { usePathname } from "next/navigation";
import { useSurveys, type SurveyRecord } from "@/lib/survey-context";
import type { DgSet } from "@/lib/types";
import { DEFAULT_DIESEL_COST_PER_LITRE } from "@/lib/assumptions";
import { useAutosaveStatus } from "../layout";
import {
  PageHeader,
  WhyThisMatters,
  SectionCard,
  MetricCard,
  MetricGrid,
  FormField,
  UnitInput,
  SelectField,
  ToggleSwitch,
  EmptyState,
  ConfirmationModal,
} from "@/components/besstimate";
import { isFieldAutoPopulated, getAutoPopulationMessage } from "@/lib/shared/bill-auto-populate";
import { 
  hasContractDemandConflict, 
  getContractDemandConflictWarning,
  resolveContractDemandKva 
} from "@/lib/shared/resolve-ssot";

/**
 * Auto-Population Badge Component
 * Displays when a field was pre-filled from bill analysis
 */
function AutoPopBadge({ show, fieldKey }: { show: boolean; fieldKey: "contractDemandKva" | "sanctionedLoadKw" | "connectionType" }) {
  if (!show) return null;
  
  return (
    <div className="flex items-center gap-1.5 mt-1.5 px-2 py-1 bg-blue-50 border border-blue-200 rounded-md text-[10px] text-blue-800">
      <span className="font-semibold">🔄</span>
      <span className="font-medium">{getAutoPopulationMessage(fieldKey)}</span>
    </div>
  );
}

const POWER_FACTOR_OPTIONS = [
  { value: "0.80", label: "0.80 (Default / Uncompensated)" },
  { value: "0.85", label: "0.85 (Inductive / Motors)" },
  { value: "0.90", label: "0.90 (Standard Commercial)" },
  { value: "0.95", label: "0.95 (High / Capacitor Panel)" },
];

export default function ElectricalStep() {
  const pathname = usePathname();
  const surveyId = pathname.split("/")[2] || "srv-001";
  const { getSurvey, updateSurveyData, updateSurveySections } = useSurveys();
  const record = getSurvey(surveyId);
  const { notifySaving, notifySaved, notifyError } = useAutosaveStatus();

  // Auto-resolve connection type: default to HT (or LT if sanctioned load < 50 kW and no contract demand)
  const sKw = record?.electrical?.sanctionedLoadKw;
  // Use SSOT resolver for contract demand (reads from billAnalysis first, then electrical as fallback)
  const cKva = resolveContractDemandKva(record);
  const defaultConnType = sKw && sKw < 50 && (!cKva || cKva < 50) ? "LT" : "HT";
  const existingConnType = record?.electrical?.connectionType;
  const effectiveConnType = existingConnType && existingConnType.trim().length > 0 ? existingConnType : defaultConnType;

  const rawPf = record?.electrical?.powerFactor != null ? Number(record?.electrical?.powerFactor).toFixed(2) : "0.80";
  const selectedPf = POWER_FACTOR_OPTIONS.some((o) => o.value === rawPf) ? rawPf : "0.80";
  const effectivePf = parseFloat(selectedPf) || 0.8;

  const defaultSanctionedKw = (!record?.electrical?.sanctionedLoadKw && cKva)
    ? Math.round(cKva * effectivePf)
    : record?.electrical?.sanctionedLoadKw;

  const infra = {
    powerFactor: effectivePf,
    ...record?.electrical,
    contractDemandKva: cKva, // Use SSOT-resolved value
    sanctionedLoadKw: defaultSanctionedKw,
    id: record?.electrical?.id || `ei-${surveyId}`,
    surveyId: record?.electrical?.surveyId || surveyId,
    connectionType: effectiveConnType,
  };
  const isHT = (infra.connectionType || "HT") === "HT";
  const dgSets = Array.isArray(record?.dgSets) ? record.dgSets : [];
  const solar = record?.solar || { id: `sol-${surveyId}`, surveyId, kwpInstalled: 0, netMetering: false, existingBattery: false };
  const outage = record?.outage || { id: `out-${surveyId}`, surveyId, avgOutagesPerMonth: 0, avgDurationMinutes: 0, impact: "none" };

  // Auto-population detection from bill analysis
  const billAnalysis = record?.billAnalysis;
  const showContractDemandBadge = isFieldAutoPopulated(billAnalysis, "contractDemandKva");
  const showSanctionedLoadBadge = isFieldAutoPopulated(billAnalysis, "sanctionedLoadKw");
  const showConnectionTypeBadge = isFieldAutoPopulated(billAnalysis, "connectionType");

  const [deleteTarget, setDeleteTarget] = useState<number | null>(null);
  const [showAdvancedTransformer, setShowAdvancedTransformer] = useState<boolean>(
    Boolean(infra.transformerKva && infra.transformerKva > 0)
  );

  const save = useCallback(
    (section: "electrical" | "dgSets" | "solar" | "outage", data: any) => {
      notifySaving();
      try {
        // DG runtime and grid outage statistics are independent operational data
        // and MUST NOT overwrite customer-requested backup autonomy in backupReq.
        const updates: Partial<SurveyRecord> = { [section]: data };

        updateSurveySections(surveyId, updates);
        notifySaved();
      } catch (err) {
        console.error("Electrical step save error:", err);
        notifyError();
      }
    },
    [surveyId, updateSurveySections, record, notifySaving, notifySaved, notifyError]
  );

  const setInfra = (data: any) => {
    const safeConnType = (data.connectionType && data.connectionType.trim().length > 0)
      ? data.connectionType
      : (data.contractDemandKva && data.contractDemandKva >= 50 ? "HT" : (data.sanctionedLoadKw && data.sanctionedLoadKw < 50 ? "LT" : "HT"));
    save("electrical", { ...data, connectionType: safeConnType });
  };

  useEffect(() => {
    if (record?.electrical && (!record.electrical.connectionType || record.electrical.connectionType.trim().length === 0)) {
      setInfra({ ...infra, connectionType: effectiveConnType });
    }
  }, [record?.electrical?.connectionType]);
  const setDgSets = (data: any) => save("dgSets", data);
  const setSolar = (data: any) => save("solar", data);
  const setOutage = (data: any) => save("outage", data);

  // Computed summary values
  const totalDgKw = dgSets.reduce((sum, dg) => {
    const pf = dg.powerFactor || 0.8;
    return sum + (dg.kvaRating || 0) * pf;
  }, 0);

  const maxDgRunHours = dgSets.length > 0 ? Math.max(0, ...dgSets.map((d) => d.avgRunHoursDay || 0)) : 0;
  const effectiveDurationMins = maxDgRunHours > 0 ? Math.round(maxDgRunHours * 60) : (outage.avgDurationMinutes ?? 0);

  const inferredTxKva = isHT
    ? (infra.contractDemandKva
        ? Math.round(infra.contractDemandKva * 1.25)
        : (infra.sanctionedLoadKw ? Math.round((infra.sanctionedLoadKw / (parseFloat(selectedPf) || 0.8)) * 1.25) : 0))
    : 0;

  return (
    <div className="space-y-5">
      <PageHeader
        icon="⚡"
        title="Electrical Infrastructure"
        description="Grid connection, transformer capacity, generators, solar, and power outages."
      />

      <WhyThisMatters>
        Understanding how power is delivered and what backup exists helps determine
        BESS sizing, connection point, and the value of displacing diesel generation.
      </WhyThisMatters>

      {/* Top Summary Cards */}
      <MetricGrid columns={3}>
        <MetricCard
          label="Grid Connection"
          value={infra.connectionType || "—"}
          color="blue"
        />
        <MetricCard
          label={isHT ? "Contract Demand" : "Sanctioned Load"}
          value={
            isHT
              ? (infra.contractDemandKva ? `${infra.contractDemandKva}` : (infra.sanctionedLoadKw ? `~${Math.round(infra.sanctionedLoadKw / (parseFloat(selectedPf) || 0.8))}` : "—"))
              : (infra.sanctionedLoadKw ? `${infra.sanctionedLoadKw}` : "—")
          }
          unit={isHT ? "kVA" : "kW"}
          color="blue"
        />
        <MetricCard
          label="Backup DGs"
          value={dgSets.length > 0 ? `${dgSets.length} DG · ${Math.round(totalDgKw)} kW` : "None"}
          color={dgSets.length > 0 ? "amber" : "default"}
        />
      </MetricGrid>

      {/* Section 1: Grid & Main Connection */}
      <SectionCard title="Grid & Main Connection" icon="🔌">
        <div className="space-y-4">
          {isHT ? (
            /* HT Layout: Contract Demand is PRIMARY REQUIRED */
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <SelectField
                  label="Connection Type"
                  required
                  value={infra.connectionType || "HT"}
                  onChange={(val) => {
                    const newType = val as "LT" | "HT";
                    const pf = parseFloat(selectedPf) || 0.8;
                    if (newType === "LT") {
                      const autoLoad = infra.sanctionedLoadKw
                        ? Math.min(45, infra.sanctionedLoadKw)
                        : (infra.contractDemandKva ? Math.min(45, Math.round(infra.contractDemandKva * pf)) : undefined);
                      setInfra({
                        ...infra,
                        connectionType: "LT",
                        sanctionedLoadKw: autoLoad,
                        contractDemandKva: undefined,
                        transformerKva: undefined,
                        transformerCount: undefined,
                      });
                    } else {
                      setInfra({ ...infra, connectionType: "HT" });
                    }
                  }}
                  options={[
                    { value: "HT", label: "HT (High Tension — ≥ 50 kW / 11kV / 33kV)" },
                    { value: "LT", label: "LT (Low Tension — < 50 kW / 415V)" },
                  ]}
                />
                <AutoPopBadge show={showConnectionTypeBadge} fieldKey="connectionType" />

                <FormField
                  label="Contract Demand"
                  required
                  info={
                    showContractDemandBadge
                      ? "Auto-filled from Bill Analysis (Step 1). This is the authoritative source from your electricity bill."
                      : "Stated in kVA on page 1 of HT electricity bill. Primary driver for BESS peak shaving."
                  }
                  warning={
                    (infra.contractDemandKva || 0) < 50 && (infra.contractDemandKva || 0) > 0
                      ? "HT connections typically have Contract Demand ≥ 50 kVA"
                      : undefined
                  }
                >
                  <div className="space-y-2">
                    <UnitInput
                      value={infra.contractDemandKva ?? ""}
                      unit="kVA"
                      placeholder="e.g. 500"
                      onChange={(val) => {
                        // Only allow editing electrical.contractDemandKva if billAnalysis hasn't set it
                        if (!showContractDemandBadge) {
                          const v = val === "" ? undefined : parseFloat(val);
                          const pf = parseFloat(selectedPf) || 0.8;
                          const autoKw = v && v > 0 ? Math.round(v * pf) : undefined;
                          setInfra({ ...infra, contractDemandKva: v, sanctionedLoadKw: autoKw });
                        }
                      }}
                      disabled={showContractDemandBadge}  // Read-only if auto-filled from bill analysis
                    />
                    {showContractDemandBadge && (
                      <div className="space-y-2">
                        <AutoPopBadge show={true} fieldKey="contractDemandKva" />
                        <div className="flex items-start gap-1.5 px-2 py-1.5 bg-blue-50 border border-blue-300 rounded-md text-[10px] text-blue-900">
                          <span className="font-semibold">ℹ️</span>
                          <span className="font-medium">
                            To change this value, go back to{" "}
                            <a 
                              href={`/survey/${surveyId}/bill-analysis`}
                              className="underline font-bold hover:text-blue-700"
                            >
                              Bill Analysis (Step 1)
                            </a>
                            {" "}and update the Contract Demand field there.
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </FormField>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <SelectField
                  label="Power Factor"
                  value={selectedPf}
                  onChange={(val) => {
                    const pf = parseFloat(val) || 0.8;
                    const autoKw = infra.contractDemandKva && infra.contractDemandKva > 0
                      ? Math.round(infra.contractDemandKva * pf)
                      : infra.sanctionedLoadKw;
                    setInfra({ ...infra, powerFactor: pf, sanctionedLoadKw: autoKw });
                  }}
                  options={POWER_FACTOR_OPTIONS}
                />

                <FormField
                  label="Sanctioned / Connected Load"
                  info="Auto-calculated (Contract Demand × PF). Edit if different on your bill."
                >
                  <UnitInput
                    value={infra.sanctionedLoadKw ?? ""}
                    unit="kW"
                    placeholder="e.g. 150"
                    onChange={(val) => {
                      const v = val === "" ? undefined : parseFloat(val);
                      setInfra({ ...infra, sanctionedLoadKw: v });
                    }}
                  />
                  <AutoPopBadge show={showSanctionedLoadBadge} fieldKey="sanctionedLoadKw" />
                </FormField>

                <FormField label="Meter Type / Make">
                  <input
                    type="text"
                    className="field-input"
                    value={infra.meterType || ""}
                    onChange={(e) => setInfra({ ...infra, meterType: e.target.value })}
                    placeholder="ABT / Secure / L&T"
                  />
                </FormField>
              </div>
            </>
          ) : (
            /* LT Layout: Sanctioned Load is PRIMARY REQUIRED */
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <SelectField
                  label="Connection Type"
                  required
                  value={infra.connectionType || "LT"}
                  onChange={(val) => {
                    const newType = val as "LT" | "HT";
                    const pf = parseFloat(selectedPf) || 0.8;
                    if (newType === "HT") {
                      const autoDemand = infra.contractDemandKva || (infra.sanctionedLoadKw ? Math.round(infra.sanctionedLoadKw / pf) : 100);
                      setInfra({
                        ...infra,
                        connectionType: "HT",
                        contractDemandKva: autoDemand,
                      });
                    } else {
                      setInfra({ ...infra, connectionType: "LT" });
                    }
                  }}
                  options={[
                    { value: "LT", label: "LT (Low Tension — < 50 kW / 415V)" },
                    { value: "HT", label: "HT (High Tension — ≥ 50 kW / 11kV / 33kV)" },
                  ]}
                />
                <AutoPopBadge show={showConnectionTypeBadge} fieldKey="connectionType" />

                <FormField
                  label="Sanctioned Load"
                  required
                  info="Maximum electrical load approved by Discom in kW. Printed on LT electricity bill."
                  warning={
                    (infra.sanctionedLoadKw || 0) >= 50
                      ? "LT above 50 kW requires HT metering"
                      : undefined
                  }
                >
                  <UnitInput
                    value={infra.sanctionedLoadKw ?? ""}
                    unit="kW"
                    placeholder="e.g. 25"
                    onChange={(val) => {
                      const v = val === "" ? undefined : parseFloat(val);
                      setInfra({ ...infra, sanctionedLoadKw: v, contractDemandKva: undefined });
                    }}
                  />
                  <AutoPopBadge show={showSanctionedLoadBadge} fieldKey="sanctionedLoadKw" />
                </FormField>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <SelectField
                  label="Power Factor"
                  value={selectedPf}
                  onChange={(val) => {
                    const pf = parseFloat(val) || 0.8;
                    setInfra({ ...infra, powerFactor: pf });
                  }}
                  options={POWER_FACTOR_OPTIONS}
                />

                <FormField label="Meter Type / Make">
                  <input
                    type="text"
                    className="field-input"
                    value={infra.meterType || ""}
                    onChange={(e) => setInfra({ ...infra, meterType: e.target.value })}
                    placeholder="Standard Discom LT Meter"
                  />
                </FormField>
              </div>
            </>
          )}

          {/* Substation & Transformer Handling */}
          {infra.connectionType === "LT" ? (
            <div className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600">
              <span className="text-base">ℹ️</span>
              <div>
                <strong className="text-slate-700">LT Connection (&lt; 50 kW):</strong> Supplied directly from the Discom roadside distribution transformer (415V). On-site consumer transformer rating is not applicable.
              </div>
            </div>
          ) : (
            <div className="pt-1">
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 overflow-hidden transition-all">
                <button
                  type="button"
                  onClick={() => setShowAdvancedTransformer(!showAdvancedTransformer)}
                  className="w-full flex items-center justify-between p-3.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100/80 transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-sm">🏭</span>
                    <span>Advanced Substation & Transformer Details</span>
                    <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-600">
                      {infra.transformerKva ? `${infra.transformerKva * (infra.transformerCount || 1)} kVA Specified` : "Optional"}
                    </span>
                  </div>
                  <span className="text-slate-500 text-xs font-medium flex items-center gap-1">
                    {showAdvancedTransformer ? "▲ Hide" : "▼ Show (HT Yard)"}
                  </span>
                </button>

                {showAdvancedTransformer && (
                  <div className="p-4 pt-2 border-t border-slate-200/80 bg-white space-y-3">
                    <div className="p-2.5 rounded-lg bg-blue-50/60 border border-blue-100 text-[11px] text-blue-800 leading-relaxed">
                      💡 <strong>Field Survey Note:</strong> If the transformer yard nameplate is inaccessible during your walk-through, leave these blank. Besstimate automatically infers standard Discom design headroom (~1.25 × Contract Demand ≈ <strong>{inferredTxKva || 500} kVA</strong>).
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <FormField label="Transformer Rating (kVA)">
                        <UnitInput
                          value={infra.transformerKva ?? ""}
                          unit="kVA"
                          placeholder={inferredTxKva > 0 ? `Auto: ~${inferredTxKva}` : "500"}
                          onChange={(val) => setInfra({ ...infra, transformerKva: val === "" ? undefined : parseFloat(val) })}
                        />
                      </FormField>

                      <FormField label="Transformer Count">
                        <input
                          type="number"
                          min="1"
                          max="10"
                          className="field-input"
                          value={infra.transformerCount ?? ""}
                          placeholder="1"
                          onChange={(e) => setInfra({ ...infra, transformerCount: e.target.value === "" ? undefined : parseInt(e.target.value) })}
                        />
                      </FormField>
                    </div>

                    {infra.transformerKva && (
                      <div className="flex justify-end pt-1">
                        <button
                          type="button"
                          onClick={() => setInfra({ ...infra, transformerKva: undefined, transformerCount: undefined })}
                          className="text-[11px] text-blue-600 hover:text-blue-800 font-medium underline"
                        >
                          Clear & Reset to Auto-estimation
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </SectionCard>

      {/* Section 2: Diesel Generators */}
      <SectionCard
        title={`Diesel Generators (${dgSets.length})`}
        icon="🔋"
        action={
          dgSets.length > 0 ? (
            <button
              type="button"
              className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-brand-brightblue text-white hover:bg-brand-navy transition-all flex items-center gap-1 shadow-xs cursor-pointer"
              onClick={() =>
                setDgSets([
                  ...dgSets,
                  {
                    id: `dg-${Date.now()}`,
                    surveyId,
                    label: `DG-${dgSets.length + 1}`,
                    kvaRating: 100,
                    powerFactor: 0.8,
                    fuelType: "diesel",
                    autoChangeover: false,
                    avgRunHoursDay: 1,
                    dieselCostPerLitre: DEFAULT_DIESEL_COST_PER_LITRE,
                  } as DgSet,
                ])
              }
            >
              + Add Generator
            </button>
          ) : null
        }
      >
        <div className="space-y-4">
          {dgSets.length === 0 ? (
            <EmptyState
              icon={<span className="text-2xl">⛽</span>}
              title="No Diesel Generators"
              description="If the site has backup DG sets, add them here to calculate displacement savings."
              action={
                <button
                  type="button"
                  className="btn-primary text-sm px-5 py-2.5 min-h-0 cursor-pointer"
                  onClick={() =>
                    setDgSets([
                      ...dgSets,
                      {
                        id: `dg-${Date.now()}`,
                        surveyId,
                        label: `DG-${dgSets.length + 1}`,
                        kvaRating: 100,
                        powerFactor: 0.8,
                        fuelType: "diesel",
                        autoChangeover: false,
                        avgRunHoursDay: 1,
                        dieselCostPerLitre: DEFAULT_DIESEL_COST_PER_LITRE,
                      } as DgSet,
                    ])
                  }
                >
                  + Add Generator
                </button>
              }
            />
          ) : (
            <>
              {dgSets.map((dg, idx) => {
                const dgKw = (dg.kvaRating || 0) * (dg.powerFactor || 0.8);
                return (
                  <div
                    key={dg.id}
                    className="p-4 rounded-xl border border-slate-200 bg-white space-y-3 shadow-xs hover:border-slate-300 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span className="text-base select-none">⛽</span>
                        <input
                          type="text"
                          value={dg.label || `DG-${idx + 1}`}
                          onChange={(e) =>
                            setDgSets(dgSets.map((d, i) => (i === idx ? { ...d, label: e.target.value } : d)))
                          }
                          className="text-sm font-bold text-slate-900 bg-transparent hover:bg-slate-100/70 focus:bg-white focus:ring-1 focus:ring-brand-brightblue rounded px-1.5 py-0.5 -ml-1 transition-all flex-1 max-w-sm sm:max-w-md focus:outline-none"
                          placeholder={`DG-${idx + 1}`}
                          title="Click to edit generator label"
                        />
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-xs font-mono font-bold text-brand-brightblue bg-blue-50 px-2.5 py-0.5 rounded-md border border-blue-200 shadow-2xs">
                          {Math.round(dgKw)} kW
                        </span>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(idx)}
                          className="text-xs text-rose-600 hover:text-rose-700 font-semibold px-2 py-1 rounded hover:bg-rose-50 transition-colors cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                      <FormField label="Rating">
                        <UnitInput
                          value={dg.kvaRating ?? ""}
                          unit="kVA"
                          onChange={(val) => {
                            const v = val === "" ? undefined : parseFloat(val);
                            const pf = dg.powerFactor || 0.8;
                            setDgSets(dgSets.map((d, i) => (i === idx ? { ...d, kvaRating: v, kwRatingDerived: v ? Math.round(v * pf) : 0 } : d)));
                          }}
                        />
                      </FormField>

                      <SelectField
                        label="DG Power Factor"
                        value={Number(dg.powerFactor ?? 0.8).toFixed(2)}
                        onChange={(val) => {
                          const pf = parseFloat(val);
                          const kva = dg.kvaRating || 0;
                          setDgSets(dgSets.map((d, i) => (i === idx ? { ...d, powerFactor: pf, kwRatingDerived: kva ? Math.round(kva * pf) : 0 } : d)));
                        }}
                        options={[
                          { value: "0.80", label: "0.80 (Standard)" },
                          { value: "0.85", label: "0.85 (High)" },
                          { value: "0.90", label: "0.90 (Optimized)" },
                        ]}
                      />

                      <FormField label="Active Power" info="kVA × PF">
                        <UnitInput
                          value={dgKw ? Math.round(dgKw) : ""}
                          unit="kW"
                          disabled
                          onChange={() => {}}
                        />
                      </FormField>
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                      <FormField label="Avg Run" info="Average DG operating hours per day">
                        <UnitInput
                          value={dg.avgRunHoursDay ?? ""}
                          unit="hr/day"
                          step="0.5"
                          onChange={(val) => {
                            const runHours = val === "" ? undefined : parseFloat(val);
                            const updatedDgSets = dgSets.map((d, i) => (i === idx ? { ...d, avgRunHoursDay: runHours } : d));
                            setDgSets(updatedDgSets);
                            // Preserved independently for fuel displacement calculations without mutating grid outage duration
                          }}
                        />
                      </FormField>

                      <FormField label="Diesel Cost">
                        <UnitInput
                          value={dg.dieselCostPerLitre ?? ""}
                          unit="₹/L"
                          placeholder={`e.g. ${DEFAULT_DIESEL_COST_PER_LITRE}`}
                          onChange={(val) => {
                            setDgSets(dgSets.map((d, i) => (i === idx ? { ...d, dieselCostPerLitre: val === "" ? undefined : parseFloat(val) } : d)));
                          }}
                        />
                      </FormField>

                      <FormField label="Litres / Hour">
                        <UnitInput
                          value={dg.litresPerHour ?? ""}
                          unit="L/h"
                          placeholder="e.g. 50"
                          onChange={(val) => {
                            setDgSets(dgSets.map((d, i) => (i === idx ? { ...d, litresPerHour: val === "" ? undefined : parseFloat(val) } : d)));
                          }}
                        />
                      </FormField>
                    </div>

                    {/* Illustrative Calculation Callout */}
                    {(() => {
                      const illustrativeLph = dg.litresPerHour && dg.litresPerHour > 0 ? dg.litresPerHour : (Math.max(5, Math.round(dgKw * 0.25)) || 20);
                      const runHours = dg.avgRunHoursDay ?? 1;
                      const dieselPrice = dg.dieselCostPerLitre ?? DEFAULT_DIESEL_COST_PER_LITRE;
                      const monthlyCost = Math.round(illustrativeLph * runHours * 30 * dieselPrice);

                      return (
                        <div className="mt-3 p-2.5 sm:p-3 rounded-lg bg-blue-50/60 border border-blue-100 text-[11px] text-blue-800 leading-relaxed space-y-1">
                          <p>
                            💡 <strong>Illustrative Fuel Expenditure:</strong> If measured fuel consumption were <strong>{illustrativeLph} L/h</strong>, with 30 operating days/month, estimated diesel expenditure would be <strong>₹{monthlyCost.toLocaleString("en-IN")}/month</strong>.
                          </p>
                          <div className="pt-0.5 text-xs font-mono font-semibold text-blue-900">
                            {illustrativeLph} L/h × {runHours} h/day × 30 days × ₹{dieselPrice}/L = ₹{monthlyCost.toLocaleString("en-IN")}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                );
              })}

              <button
                type="button"
                className="btn-secondary w-full text-sm"
                onClick={() =>
                  setDgSets([
                    ...dgSets,
                    {
                      id: `dg-${Date.now()}`,
                      surveyId,
                      label: `DG-${dgSets.length + 1}`,
                      kvaRating: 100,
                      powerFactor: 0.8,
                      fuelType: "diesel",
                      autoChangeover: false,
                      avgRunHoursDay: 1,
                      dieselCostPerLitre: DEFAULT_DIESEL_COST_PER_LITRE,
                    } as DgSet,
                  ])
                }
              >
                + Add Another Generator
              </button>
            </>
          )}
        </div>
      </SectionCard>

      {/* Section 3: Solar PV */}
      <SectionCard
        title="Solar PV Installation & Power Data"
        icon="☀️"
        description="Specify existing on-site solar, or propose a new solar PV installation to generate a comparative 'With vs. Without Solar' ROI analysis for the client"
      >
        <div className="space-y-5">
          {/* 3-Way Solar Selection Mode */}
          <div>
            <label className="field-label mb-2 text-slate-800 font-bold block">
              Is Solar PV Installed on this Site?
            </label>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => {
                  setSolar({
                    ...solar,
                    status: "none",
                    kwpInstalled: 0,
                    proposedKwp: 0,
                  });
                }}
                className={`p-3.5 rounded-xl border text-left transition-all ${
                  (solar.status === "none" || (!solar.status && (!solar.kwpInstalled || solar.kwpInstalled === 0) && !solar.proposedKwp))
                    ? "bg-slate-900 border-slate-900 text-white shadow-sm ring-2 ring-slate-900/20"
                    : "bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-base">🚫</span>
                  <span className="font-bold text-xs uppercase tracking-wider">No Solar Installed</span>
                </div>
                <p className="text-[11px] opacity-80 leading-relaxed">
                  Grid-only BESS. Battery charges from grid off-peak power during normal operations.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSolar({
                    ...solar,
                    status: "existing",
                    kwpInstalled: solar.kwpInstalled && solar.kwpInstalled > 0 ? solar.kwpInstalled : (solar.proposedKwp || 100),
                  });
                }}
                className={`p-3.5 rounded-xl border text-left transition-all ${
                  (solar.status === "existing" || (!solar.status && solar.kwpInstalled && solar.kwpInstalled > 0))
                    ? "bg-amber-500 border-amber-500 text-white shadow-sm ring-2 ring-amber-500/20"
                    : "bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-base">☀️</span>
                  <span className="font-bold text-xs uppercase tracking-wider">Existing Solar Plant</span>
                </div>
                <p className="text-[11px] opacity-80 leading-relaxed">
                  Client already has solar operational. Sunk cost (₹0 CAPEX in BESS report).
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  const defaultProposed = infra.contractDemandKva || 100;
                  setSolar({
                    ...solar,
                    status: "proposed",
                    kwpInstalled: 0,
                    proposedKwp: solar.proposedKwp && solar.proposedKwp > 0 ? solar.proposedKwp : (solar.kwpInstalled || defaultProposed),
                    benchmarkCostPerWp: solar.benchmarkCostPerWp || 13.50,
                    netMetering: true,
                    exportRatePerKwh: solar.exportRatePerKwh || 3.5,
                  });
                }}
                className={`p-3.5 rounded-xl border text-left transition-all ${
                  solar.status === "proposed"
                    ? "bg-emerald-600 border-emerald-600 text-white shadow-sm ring-2 ring-emerald-600/20"
                    : "bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-base">💡</span>
                  <span className="font-bold text-xs uppercase tracking-wider">Propose New Solar</span>
                </div>
                <p className="text-[11px] opacity-80 leading-relaxed">
                  Suggest adding solar to client. Generates side-by-side comparative ROI!
                </p>
              </button>
            </div>
          </div>

          {/* Conditional View: No Solar */}
          {(solar.status === "none" || (!solar.status && (!solar.kwpInstalled || solar.kwpInstalled === 0) && !solar.proposedKwp)) && (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex items-start gap-3">
              <span className="text-lg">ℹ️</span>
              <div className="text-xs text-slate-600 space-y-1">
                <p className="font-semibold text-slate-800">
                  Pure Grid-Connected BESS Configuration (Solar is Optional)
                </p>
                <p>
                  No solar generation is assumed. The BESS will charge from the {infra.utilityProvider || "utility"} grid during off-peak hours (e.g. night ToD slot) to support critical load backup, demand peak shaving, and ToD arbitrage.
                </p>
                <p className="text-slate-500 pt-1">
                  💡 <em>Want to pitch solar to this client? Select <strong>&quot;Propose New Solar&quot;</strong> above to generate a turnkey Solar + BESS comparison.</em>
                </p>
              </div>
            </div>
          )}

          {/* Conditional View: Existing Solar */}
          {(solar.status === "existing" || (!solar.status && solar.kwpInstalled && solar.kwpInstalled > 0)) && (
            <div className="space-y-4 pt-1 border-t border-slate-100">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <FormField label="DC Installed Capacity (kWp)" hint="Operational nameplate capacity of panels">
                  <UnitInput
                    value={solar.kwpInstalled ?? ""}
                    unit="kWp"
                    placeholder="e.g. 190"
                    onChange={(val) => {
                      const kwp = val === "" ? undefined : parseFloat(val);
                      const autoPeak = kwp && kwp > 0 ? Math.round(kwp * 0.75 * 10) / 10 : undefined;
                      const autoGen = kwp && kwp > 0 ? Math.round(kwp * 1350) : undefined;
                      setSolar({
                        ...solar,
                        status: "existing",
                        kwpInstalled: kwp || 0,
                        peakPowerKw: solar.peakPowerKw ?? autoPeak,
                        annualGenerationKwh: solar.annualGenerationKwh ?? autoGen,
                        inverterCapacityKw: solar.inverterCapacityKw ?? (kwp ? Math.round(kwp * 0.85) : undefined),
                      });
                    }}
                  />
                </FormField>

                <FormField label="Peak Power Output (kW)" hint="Measured peak AC generation (70-75% PR)">
                  <UnitInput
                    value={solar.peakPowerKw ?? ""}
                    unit="kW"
                    placeholder="e.g. 142.5"
                    onChange={(val) => setSolar({ ...solar, peakPowerKw: val === "" ? undefined : parseFloat(val) })}
                  />
                </FormField>

                <FormField label="Solar Inverter Capacity (kW)" hint="Total AC rating of grid tie inverters">
                  <UnitInput
                    value={solar.inverterCapacityKw ?? ""}
                    unit="kW"
                    placeholder="e.g. 190"
                    onChange={(val) => setSolar({ ...solar, inverterCapacityKw: val === "" ? undefined : parseFloat(val) })}
                  />
                </FormField>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <FormField label="Annual Solar Energy (kWh/yr)" hint="Est. annual solar energy generated">
                  <UnitInput
                    value={solar.annualGenerationKwh ?? ""}
                    unit="kWh/yr"
                    placeholder="e.g. 256500"
                    onChange={(val) => setSolar({ ...solar, annualGenerationKwh: val === "" ? undefined : parseFloat(val) })}
                  />
                </FormField>

                <div>
                  <label className="field-label mb-2">Net Metering Scheme</label>
                  <ToggleSwitch
                    label={solar.netMetering ? "Net Metering Active" : "No Net Metering (Zero Export)"}
                    icon={<span>📊</span>}
                    checked={solar.netMetering}
                    onChange={(checked) => setSolar({ ...solar, netMetering: checked })}
                  />
                </div>

                {solar.netMetering && (
                  <FormField label="Surplus Export Rate (₹/kWh)" hint="Feed-in tariff for excess solar export">
                    <UnitInput
                      value={solar.exportRatePerKwh ?? ""}
                      unit="₹/kWh"
                      placeholder="e.g. 3.50"
                      onChange={(val) => setSolar({ ...solar, exportRatePerKwh: val === "" ? undefined : parseFloat(val) })}
                    />
                  </FormField>
                )}
              </div>
            </div>
          )}

          {/* Conditional View: Propose New Solar */}
          {solar.status === "proposed" && (
            <div className="space-y-4 pt-1 border-t border-slate-100">
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-base">✨</span>
                  <span className="text-xs font-semibold text-emerald-900">
                    Comparative ROI Active: BESStimate will calculate both &quot;BESS Only&quot; and &quot;BESS + Proposed Solar&quot; models.
                  </span>
                </div>
                <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-200 text-emerald-800 px-2 py-0.5 rounded">
                  Proposal Co-Optimization
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <FormField label="Proposed Solar Capacity (kWp)" hint="Recommended rooftop solar array size">
                  <UnitInput
                    value={solar.proposedKwp ?? (infra.contractDemandKva || 100)}
                    unit="kWp"
                    placeholder="e.g. 190"
                    onChange={(val) => {
                      const pKwp = val === "" ? undefined : parseFloat(val);
                      setSolar({
                        ...solar,
                        status: "proposed",
                        kwpInstalled: 0,
                        proposedKwp: pKwp || 0,
                      });
                    }}
                  />
                </FormField>

                <FormField label="Estimated Solar PV Cost (₹/Wp)" hint="Standard quotation: ₹13.50 per Wp (630Wp panel @ ₹8,505)">
                  <UnitInput
                    value={solar.benchmarkCostPerWp ?? 13.50}
                    unit="₹/Wp"
                    placeholder="13.50"
                    onChange={(val) => setSolar({ ...solar, benchmarkCostPerWp: val === "" ? 13.50 : parseFloat(val) })}
                  />
                </FormField>

                <FormField label="Surplus Export Rate (₹/kWh)" hint={`${infra.utilityProvider || "Utility"} solar net-metering feed-in rate`}>
                  <UnitInput
                    value={solar.exportRatePerKwh ?? 3.5}
                    unit="₹/kWh"
                    placeholder="3.50"
                    onChange={(val) => setSolar({ ...solar, exportRatePerKwh: val === "" ? 3.5 : parseFloat(val) })}
                  />
                </FormField>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-600 flex justify-between items-center">
                <span>
                  Estimated Solar CAPEX: <strong>₹{(((solar.proposedKwp || infra.contractDemandKva || 100) * 1000 * (solar.benchmarkCostPerWp || 13.50)) / 100000).toFixed(2)} Lakhs</strong>
                </span>
                <span className="text-slate-500 text-[11px]">
                  Daily Generation: ~{Math.round((solar.proposedKwp || infra.contractDemandKva || 100) * 0.75 * 4.5)} kWh/day (@ 75% efficiency)
                </span>
              </div>
            </div>
          )}
        </div>
      </SectionCard>

      {/* Section 4: Grid Outages */}
      <SectionCard title="Grid Outages & Reliability" icon="⚠️">
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField label="Avg Outages / Month">
              <input
                type="number"
                min="0"
                className="field-input"
                value={outage.avgOutagesPerMonth ?? ""}
                onChange={(e) => {
                  const val = e.target.value;
                  const parsed = parseFloat(val);
                  setOutage({
                    ...outage,
                    avgOutagesPerMonth: val === "" ? undefined : isNaN(parsed) ? undefined : Math.max(0, parsed),
                  });
                }}
              />
            </FormField>

            <FormField label="Avg Outage Duration" info={maxDgRunHours > 0 ? `Auto-calculated (${maxDgRunHours} hrs/day DG run)` : "Auto-calculated from DG run hours"}>
              <div className="grid grid-cols-2 gap-2">
                <UnitInput
                  min="0"
                  value={effectiveDurationMins || ""}
                  unit="min"
                  placeholder="Minutes"
                  onChange={(val) => {
                    const parsed = parseFloat(val);
                    setOutage({
                      ...outage,
                      avgDurationMinutes: val === "" ? undefined : isNaN(parsed) ? undefined : Math.max(0, parsed),
                    });
                  }}
                />
                <UnitInput
                  min="0"
                  step="0.1"
                  value={
                    effectiveDurationMins
                      ? Math.round((effectiveDurationMins / 60) * 10) / 10
                      : ""
                  }
                  unit="hrs"
                  placeholder="Hours"
                  onChange={(val) => {
                    const parsed = parseFloat(val);
                    setOutage({
                      ...outage,
                      avgDurationMinutes: val === "" ? undefined : isNaN(parsed) ? undefined : Math.round(Math.max(0, parsed) * 60),
                    });
                  }}
                />
              </div>
            </FormField>
          </div>

          <FormField
            label="Outage Impact & Operational Risks"
            hint="Describe operational risks, critical equipment affected, hostel disruptions, HVAC/IT downtime risk, or academic impact."
          >
            <textarea
              rows={4}
              className="field-input text-xs leading-relaxed"
              value={outage.notes || (typeof outage.impact === "string" ? outage.impact : "") || ""}
              onChange={(e) => {
                const val = e.target.value;
                setOutage({
                  ...outage,
                  notes: val,
                  impact: val,
                });
              }}
              placeholder="Type specific details on grid outage frequency patterns, operational risks, critical equipment affected, hostel water disruptions, IT data center downtime risk..."
            />
          </FormField>
        </div>
      </SectionCard>

      {/* Delete DG Confirmation */}
      <ConfirmationModal
        isOpen={deleteTarget !== null}
        title="Delete Generator?"
        message={`This will remove ${deleteTarget !== null && dgSets[deleteTarget] ? dgSets[deleteTarget].label : "this DG"} and its data. This action cannot be undone.`}
        confirmLabel="Delete"
        confirmVariant="danger"
        onConfirm={() => {
          if (deleteTarget !== null) {
            setDgSets(dgSets.filter((_, i) => i !== deleteTarget));
          }
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
