"use client";

import { useState, useCallback } from "react";
import { usePathname } from "next/navigation";
import { useSurveys } from "@/lib/survey-context";
import { computeReadingStats } from "@/lib/mock-data";
import { PageHeader, SectionCard, FormField, UnitInput, SelectField, ConfirmationModal } from "@/components/besstimate";
import { useAutosaveStatus } from "../layout";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  ReferenceLine,
} from "recharts";
import Papa from "papaparse";

const SAMPLE_CSV_CONTENT = `timestamp,kW,kVA,powerFactor
2026-10-10T00:00:00,260,277,0.94
2026-10-10T01:00:00,245,261,0.94
2026-10-10T02:00:00,240,255,0.94
2026-10-10T03:00:00,235,250,0.94
2026-10-10T04:00:00,250,266,0.94
2026-10-10T05:00:00,310,330,0.94
2026-10-10T06:00:00,480,511,0.94
2026-10-10T07:00:00,680,723,0.94
2026-10-10T08:00:00,890,947,0.94
2026-10-10T09:00:00,1020,1085,0.94
2026-10-10T10:00:00,1080,1149,0.94
2026-10-10T11:00:00,1120,1191,0.94
2026-10-10T12:00:00,1040,1106,0.94
2026-10-10T13:00:00,980,1043,0.94
2026-10-10T14:00:00,990,1053,0.94
2026-10-10T15:00:00,1010,1074,0.94
2026-10-10T16:00:00,960,1021,0.94
2026-10-10T17:00:00,840,894,0.94
2026-10-10T18:00:00,910,968,0.94
2026-10-10T19:00:00,950,1011,0.94
2026-10-10T20:00:00,880,936,0.94
2026-10-21T21:00:00,720,766,0.94
2026-10-10T22:00:00,510,543,0.94
2026-10-10T23:00:00,340,362,0.94`;

const READING_TIME_PRESETS = [
  { label: "Early Morning (6 AM)", hour: 6, minute: 0, description: "Base load — minimal activity" },
  { label: "Morning Peak (10 AM)", hour: 10, minute: 0, description: "Full operations, AC startup" },
  { label: "Afternoon Peak (2 PM)", hour: 14, minute: 0, description: "Peak cooling load" },
  { label: "Evening (6 PM)", hour: 18, minute: 0, description: "Classes end, hostel load rises" },
  { label: "Night (10 PM)", hour: 22, minute: 0, description: "Hostel/security only" },
];

const POWER_FACTOR_OPTIONS = [
  { value: "0.90", label: "0.90 (Standard Commercial)" },
  { value: "0.95", label: "0.95 (High / Capacitor Panel)" },
  { value: "0.85", label: "0.85 (Inductive / Motors)" },
  { value: "0.80", label: "0.80 (Uncompensated)" },
];

export default function MeterReadingsStep() {
  const pathname = usePathname();
  const surveyId = pathname.split("/")[2] || "srv-001";
  const { getSurvey, updateSurveyData } = useSurveys();
  const record = getSurvey(surveyId);
  const { triggerSave } = useAutosaveStatus();

  const readings = record.readings || [];
  const [csvStatus, setCsvStatus] = useState<string | null>(null);
  const [showManualForm, setShowManualForm] = useState(false);
  const [readingToDelete, setReadingToDelete] = useState<string | null>(null);

  // Manual reading form state
  const sitePfRaw = record?.electrical?.powerFactor
    ? Number(record.electrical.powerFactor).toFixed(2)
    : "0.90";
  const defaultSitePf = POWER_FACTOR_OPTIONS.some((o) => o.value === sitePfRaw) ? sitePfRaw : "0.90";
  const [manualDate, setManualDate] = useState(new Date().toISOString().split("T")[0]);
  const [manualTime, setManualTime] = useState("10:00");
  const [manualKw, setManualKw] = useState<string>("");
  const [manualKva, setManualKva] = useState<string>("");
  const [manualPf, setManualPf] = useState<string>(defaultSitePf);
  const [manualVoltR, setManualVoltR] = useState<string>("");
  const [manualVoltY, setManualVoltY] = useState<string>("");
  const [manualVoltB, setManualVoltB] = useState<string>("");

  const currentPf = manualPf || defaultSitePf;

  // Auto-calculated apparent power (kVA) placeholder/suggestion: kVA = kW / PF
  const suggestedKva = (() => {
    const kw = parseFloat(manualKw);
    const pf = parseFloat(currentPf);
    if (!isNaN(kw) && kw > 0 && !isNaN(pf) && pf > 0) {
      return String(Math.round(kw / pf));
    }
    return "400";
  })();

  // Measured PF when both kW and kVA are entered: PF = kW / kVA
  const measuredPf = (() => {
    const kw = parseFloat(manualKw);
    const kva = parseFloat(manualKva);
    if (!isNaN(kw) && kw > 0 && !isNaN(kva) && kva > 0) {
      const val = Math.min(1.0, Math.round((kw / kva) * 100) / 100);
      return val.toFixed(2);
    }
    return null;
  })();

  const pfOptions = [
    ...(measuredPf && !POWER_FACTOR_OPTIONS.some((opt) => opt.value === measuredPf)
      ? [{ value: measuredPf, label: `${measuredPf} (Measured from kW & kVA)` }]
      : []),
    ...POWER_FACTOR_OPTIONS,
  ];

  const handleKwChange = (val: string) => {
    setManualKw(val);
    const kwNum = parseFloat(val);
    const kvaNum = parseFloat(manualKva);
    if (!isNaN(kwNum) && kwNum > 0 && !isNaN(kvaNum) && kvaNum > 0) {
      const pfNum = Math.min(1.0, Math.round((kwNum / kvaNum) * 100) / 100);
      setManualPf(pfNum.toFixed(2));
    }
  };

  const handleKvaChange = (val: string) => {
    setManualKva(val);
    const kvaNum = parseFloat(val);
    const kwNum = parseFloat(manualKw);
    if (!isNaN(kwNum) && kwNum > 0 && !isNaN(kvaNum) && kvaNum > 0) {
      const pfNum = Math.min(1.0, Math.round((kwNum / kvaNum) * 100) / 100);
      setManualPf(pfNum.toFixed(2));
    }
  };

  const handlePfChange = (val: string) => {
    setManualPf(val);
    const pfNum = parseFloat(val);
    const kwNum = parseFloat(manualKw);
    if (!isNaN(kwNum) && kwNum > 0 && !isNaN(pfNum) && pfNum > 0) {
      // Re-synchronize apparent power kVA to match the newly selected power factor
      setManualKva(Math.round(kwNum / pfNum).toString());
    }
  };

  const setReadings = useCallback(
    (newReadings: any[]) => {
      updateSurveyData(surveyId, "readings", newReadings);
      triggerSave();
    },
    [surveyId, updateSurveyData, triggerSave]
  );

  const stats = computeReadingStats(readings);

  const handleDownloadSampleCsv = () => {
    const blob = new Blob([SAMPLE_CSV_CONTENT], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "sample-meter-interval-readings.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const parsed = results.data
          .map((row: any, idx: number) => ({
            id: `mr-csv-${Date.now()}-${idx}`,
            meterPointId: record.meterPoint?.id || "mp-01",
            readingTimestamp:
              row.timestamp || row.Timestamp || row.time || row.Time || new Date().toISOString(),
            kw: parseFloat(row.kw || row.kW || row.KW || 0),
            kva: parseFloat(row.kva || row.kVA || row.KVA || 0) || undefined,
            powerFactor: parseFloat(row.pf || row.PF || row.powerFactor || 0) || undefined,
          }))
          .filter((r: any) => r.kw > 0);

        setReadings([...readings, ...parsed]);
        setCsvStatus(`✓ Imported ${parsed.length} readings from CSV (${results.data.length} rows parsed).`);
      },
      error: (err) => {
        setCsvStatus(`✕ Error parsing CSV: ${err.message}`);
      },
    });
  };

  const handleAddManualReading = () => {
    if (!manualKw || parseFloat(manualKw) <= 0) return;

    const timestamp = `${manualDate}T${manualTime}:00`;
    const kwVal = parseFloat(manualKw);
    const pfVal = parseFloat(currentPf) || 0.90;
    const kvaVal = manualKva && parseFloat(manualKva) > 0
      ? parseFloat(manualKva)
      : (pfVal > 0 ? Math.round(kwVal / pfVal) : undefined);

    const newReading = {
      id: `mr-${Date.now()}`,
      meterPointId: record.meterPoint?.id || "mp-01",
      readingTimestamp: timestamp,
      kw: kwVal,
      kva: kvaVal,
      powerFactor: pfVal,
      voltageR: manualVoltR ? parseFloat(manualVoltR) : undefined,
      voltageY: manualVoltY ? parseFloat(manualVoltY) : undefined,
      voltageB: manualVoltB ? parseFloat(manualVoltB) : undefined,
    };

    setReadings([...readings, newReading]);

    setManualKw("");
    setManualKva("");
    setManualPf(defaultSitePf);
    setManualVoltR("");
    setManualVoltY("");
    setManualVoltB("");
  };

  const handleTimePreset = (hour: number, minute: number) => {
    setManualTime(`${hour.toString().padStart(2, "0")}:${minute.toString().padStart(2, "0")}`);
  };

  const confirmDeleteReading = () => {
    if (readingToDelete) {
      setReadings(readings.filter((r: any) => r.id !== readingToDelete));
      setReadingToDelete(null);
    }
  };

  const contractDemand = record?.electrical?.contractDemandKva || record?.electrical?.sanctionedLoadKw || 0;
  const demandUnit = record?.electrical?.contractDemandKva ? "kVA" : "kW";
  const sitePf = parseFloat(record?.electrical?.powerFactor ? String(record.electrical.powerFactor) : "0.90") || 0.90;

  const chartData = readings.map((r: any) => ({
    time: new Date(r.readingTimestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    kw: r.kw,
    kva: r.kva || (r.kw ? Math.round(r.kw / (r.powerFactor || sitePf)) : undefined),
  }));

  const peakKw = stats.peak || 0;
  const peakKva = Math.round(
    Math.max(
      0,
      ...readings.map((r: any) => r.kva || (r.kw ? Math.round(r.kw / (r.powerFactor || sitePf)) : 0))
    )
  );
  const relevantPeak = record?.electrical?.contractDemandKva ? peakKva : peakKw;
  const isDemandExceeded = contractDemand > 0 && relevantPeak > contractDemand;
  const excessDemand = isDemandExceeded ? relevantPeak - contractDemand : 0;
  const excessPercent = contractDemand > 0 ? Math.round((excessDemand / contractDemand) * 100) : 0;

  const maxDataVal = Math.max(
    0,
    ...readings.map((r: any) => Math.max(r.kw || 0, r.kva || (r.kw ? Math.round(r.kw / (r.powerFactor || sitePf)) : 0)))
  );
  const chartMaxScale = Math.max(maxDataVal, contractDemand);
  const yAxisDomainMax = chartMaxScale > 0 ? Math.ceil((chartMaxScale * 1.15) / 100) * 100 : 500;

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      <PageHeader
        iconName="meters"
        title="Meter Readings & Load Profile"
        description="Record spot readings from the main meter at different times of day, or upload 15-min interval CSV data from a smart meter."
        whyItMatters="Spot readings and CSV interval data establish the load curve profile required to calculate BESS discharge duration, peak shaving thresholds, and daily energy throughput."
      />

      {/* KPI / Metric Cards Header */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="text-xs font-bold text-slate-700 uppercase tracking-wider">Average Load</div>
          <div className="text-2xl font-bold text-emerald-700 mt-1">
            {stats.avg} <span className="text-xs font-medium text-slate-500">kW</span>
          </div>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="text-xs font-bold text-slate-700 uppercase tracking-wider">Peak Demand</div>
          <div className="text-2xl font-bold text-amber-600 mt-1">
            {stats.peak} <span className="text-xs font-medium text-slate-500">kW</span>
          </div>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="text-xs font-bold text-slate-700 uppercase tracking-wider">Base Load</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">
            {stats.baseLoad} <span className="text-xs font-medium text-slate-500">kW</span>
          </div>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="text-xs font-bold text-slate-700 uppercase tracking-wider">Load Factor</div>
          <div className="text-2xl font-bold text-brand-brightblue mt-1">
            {stats.loadFactor}
          </div>
        </div>
      </div>

      {/* Manual Spot Readings Section */}
      <SectionCard
        title="Manual Spot Readings"
        description="Read values from the main incomer meter display and record them here"
        action={
          <button
            type="button"
            onClick={() => setShowManualForm(!showManualForm)}
            className="text-xs font-bold px-3 py-1.5 rounded-lg border border-brand-brightblue/30 text-brand-brightblue bg-blue-50 hover:bg-blue-100 transition-all shadow-xs"
          >
            {showManualForm ? "Hide Form" : "+ Add Reading"}
          </button>
        }
      >
        {showManualForm && (
          <div className="space-y-4 pt-2">
            <div>
              <label className="text-xs font-bold text-slate-700 mb-1.5 block">
                Quick Time Presets
              </label>
              <div className="flex flex-wrap gap-2">
                {READING_TIME_PRESETS.map((preset) => {
                  const isSelected = manualTime === `${preset.hour.toString().padStart(2, "0")}:${preset.minute.toString().padStart(2, "0")}`;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => handleTimePreset(preset.hour, preset.minute)}
                      className={`text-xs px-2.5 py-1.5 rounded-lg border transition-all ${
                        isSelected
                          ? "bg-blue-50 border-brand-brightblue text-brand-brightblue font-bold shadow-xs"
                          : "bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700 font-medium"
                      }`}
                      title={preset.description}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField label="Date">
                <input
                  type="date"
                  className="field-input text-sm font-semibold"
                  value={manualDate}
                  onChange={(e) => setManualDate(e.target.value)}
                />
              </FormField>
              <FormField label="Time">
                <input
                  type="time"
                  className="field-input text-sm font-semibold"
                  value={manualTime}
                  onChange={(e) => setManualTime(e.target.value)}
                />
              </FormField>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <FormField label="Active Power" required hint="kW reading from meter">
                <UnitInput
                  unit="kW"
                  value={manualKw}
                  onChange={handleKwChange}
                  placeholder="350"
                  min="0"
                />
              </FormField>

              <FormField
                label="Apparent Power"
                hint={
                  manualKw && !manualKva
                    ? `Auto: ${suggestedKva} kVA at ${currentPf} PF`
                    : "kVA reading (optional)"
                }
              >
                <UnitInput
                  unit="kVA"
                  value={manualKva}
                  onChange={handleKvaChange}
                  placeholder={suggestedKva}
                  min="0"
                />
              </FormField>

              <SelectField
                label="Power Factor"
                hint={
                  manualKw && manualKva
                    ? "Measured from entered kW and kVA"
                    : "Standard industrial presets"
                }
                value={currentPf}
                onChange={handlePfChange}
                options={pfOptions}
              />
            </div>

            <details className="group pt-1">
              <summary className="text-xs text-slate-600 cursor-pointer hover:text-slate-900 font-semibold flex items-center gap-1">
                <span>▸</span> Optional: Phase Voltages (for power quality assessment)
              </summary>
              <div className="grid grid-cols-3 gap-3 mt-3">
                <FormField label="V (R-Phase)">
                  <UnitInput
                    unit="V"
                    value={manualVoltR}
                    onChange={setManualVoltR}
                    placeholder="230"
                  />
                </FormField>
                <FormField label="V (Y-Phase)">
                  <UnitInput
                    unit="V"
                    value={manualVoltY}
                    onChange={setManualVoltY}
                    placeholder="230"
                  />
                </FormField>
                <FormField label="V (B-Phase)">
                  <UnitInput
                    unit="V"
                    value={manualVoltB}
                    onChange={setManualVoltB}
                    placeholder="230"
                  />
                </FormField>
              </div>
            </details>

            <button
              type="button"
              onClick={handleAddManualReading}
              disabled={!manualKw || parseFloat(manualKw) <= 0}
              className="w-full py-3 rounded-xl bg-brand-brightblue hover:bg-brand-blue text-white font-bold text-sm transition-all shadow-md shadow-brand-brightblue/20 disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none disabled:border disabled:border-slate-300 disabled:cursor-not-allowed"
            >
              Save Reading
            </button>
          </div>
        )}
      </SectionCard>

      {/* CSV Upload Section */}
      <SectionCard
        title="Upload Interval Data CSV"
        description="Format: timestamp, kW, kVA (optional). Best for 15-minute interval smart meter data export."
      >
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 rounded-xl border border-dashed border-slate-300 bg-slate-50/80">
            <div className="min-w-0 flex-1 space-y-1.5">
              <p className="text-xs font-semibold text-slate-700">
                Upload automated 15-min or 1-hour interval log files exported from Multifunction Meters (MFM) or Discom smart meters.
              </p>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 font-mono">
                <span className="font-semibold text-slate-600 font-sans">Format:</span>
                <span className="bg-slate-200/80 px-1.5 py-0.5 rounded text-slate-700">timestamp</span>
                <span className="bg-emerald-100/90 px-1.5 py-0.5 rounded text-emerald-800 font-bold">kW (required)</span>
                <span className="bg-amber-100/90 px-1.5 py-0.5 rounded text-amber-800 font-medium">kVA (optional)</span>
                <span className="bg-slate-200/80 px-1.5 py-0.5 rounded text-slate-700">powerFactor (optional)</span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap shrink-0 w-full sm:w-auto">
              <button
                type="button"
                onClick={handleDownloadSampleCsv}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs font-bold transition-all shadow-xs hover:border-slate-400 whitespace-nowrap"
                title="Download formatted sample interval CSV"
              >
                <svg className="w-4 h-4 text-brand-brightblue shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                Download Sample CSV
              </button>

              <label className="flex-1 sm:flex-none cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap px-4 py-2.5 rounded-xl bg-brand-navy hover:bg-brand-darkblue text-white text-xs font-bold transition-all shadow-xs">
                <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                </svg>
                Upload CSV
                <input type="file" accept=".csv" className="hidden" onChange={handleCsvUpload} />
              </label>
            </div>
          </div>

          {csvStatus && (
            <div className={`text-xs p-3 rounded-lg font-mono flex items-center justify-between ${csvStatus.startsWith("✓") ? "text-emerald-800 bg-emerald-50 border border-emerald-200" : "text-rose-800 bg-rose-50 border border-rose-200"}`}>
              <span>{csvStatus}</span>
              <button
                type="button"
                onClick={() => setCsvStatus(null)}
                className="text-slate-400 hover:text-slate-600 font-sans text-xs ml-2"
              >
                ✕
              </button>
            </div>
          )}
        </div>
      </SectionCard>

      {/* Daily Load Profile Chart */}
      {readings.length > 0 && (
        <SectionCard
          title={`Daily Load Profile (${record.meterPoint?.pointName || "Main Incomer"})`}
          description="Active power (kW) and apparent power (kVA) over time compared against Contract Demand"
          action={
            contractDemand > 0 ? (
              <div className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-slate-500">Contract Demand:</span>
                <span className={`px-2.5 py-1 rounded-full font-bold font-mono ${
                  isDemandExceeded
                    ? "bg-rose-100 text-rose-800 border border-rose-300"
                    : "bg-emerald-100 text-emerald-800 border border-emerald-300"
                }`}>
                  {contractDemand} {demandUnit}
                </span>
              </div>
            ) : null
          }
        >
          <div className="space-y-3">
            {/* Excess Demand / Penalty Surcharge Warning Banner */}
            {isDemandExceeded && (
              <div className="p-3.5 rounded-xl bg-amber-50/90 border border-amber-300 text-slate-800 text-xs shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-start sm:items-center gap-2.5">
                    <span className="flex h-3 w-3 relative flex-shrink-0 mt-0.5 sm:mt-0">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-3 w-3 bg-rose-600"></span>
                    </span>
                    <div>
                      <span className="font-bold text-rose-900">Contract Demand Breach Detected: </span>
                      <span className="text-slate-700">
                        Peak recorded load reached <strong className="text-slate-900 font-bold">{relevantPeak} {demandUnit}</strong>, exceeding the sanctioned limit of <strong className="text-slate-900 font-bold">{contractDemand} {demandUnit}</strong> by <strong className="text-rose-700 font-bold">+{excessDemand} {demandUnit} (+{excessPercent}%)</strong>.
                      </span>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-300 whitespace-nowrap self-start sm:self-center">
                    ⚠️ Discom Penalty Surcharge Risk
                  </span>
                </div>
                <div className="mt-2.5 pt-2 border-t border-amber-200/80 text-[11px] text-amber-950 flex items-start gap-1.5">
                  <span className="font-bold text-amber-700">💡 BESS Peak Shaving Value:</span>
                  <span>
                    The facility is crossing their sanctioned demand threshold and may be paying steep utility penalties (typically 150%–200% of normal demand charge). Sizing a BESS to discharge during these peak hours shaves <strong>{excessDemand} {demandUnit}</strong> and eliminates penalty surcharges.
                  </span>
                </div>
              </div>
            )}

            {/* Visual Legend Key Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs">
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-1.5 font-medium text-slate-700">
                  <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block" />
                  <span>Active Power (kW)</span>
                </div>
                <div className="flex items-center gap-1.5 font-medium text-slate-700">
                  <span className="w-3 h-0.5 border-t-2 border-dashed border-amber-500 inline-block" />
                  <span>Apparent Power (kVA)</span>
                </div>
                {contractDemand > 0 && (
                  <div className="flex items-center gap-1.5 font-bold text-rose-700">
                    <span className="w-4 h-0.5 border-t-2 border-dashed border-rose-600 inline-block" />
                    <span>Contract Demand ({contractDemand} {demandUnit})</span>
                  </div>
                )}
              </div>
              <div className="text-[11px] text-slate-500 font-medium">
                {readings.length} interval data points recorded
              </div>
            </div>

            {/* Line Chart with Contract Demand Reference Line */}
            <div className="h-72 w-full pt-1">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 15, right: 25, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="time" stroke="#64748b" fontSize={11} tickMargin={6} />
                  <YAxis
                    stroke="#64748b"
                    fontSize={11}
                    domain={[0, yAxisDomainMax]}
                    tickFormatter={(val) => `${val}`}
                    unit={` ${demandUnit}`}
                  />
                  <Tooltip
                    formatter={(value: any, name: any) => {
                      const val = Number(value);
                      const isKw = name === "Active Power (kW)" || name === "kW";
                      const diff = contractDemand > 0 ? val - contractDemand : 0;
                      const label = isKw ? "Active Power" : "Apparent Power";
                      const unit = isKw ? "kW" : "kVA";
                      if (contractDemand > 0 && diff > 0) {
                        return [`${val} ${unit} (+${diff} over contract limit)`, label];
                      }
                      return [`${val} ${unit}`, label];
                    }}
                    contentStyle={{
                      background: "#ffffff",
                      borderColor: "#cbd5e1",
                      borderRadius: "8px",
                      color: "#0f172a",
                      boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
                      fontSize: "12px",
                    }}
                  />
                  {contractDemand > 0 && (
                    <ReferenceLine
                      y={contractDemand}
                      stroke="#dc2626"
                      strokeWidth={2}
                      strokeDasharray="6 4"
                      label={{
                        value: `⚠️ Contract Demand: ${contractDemand} ${demandUnit}`,
                        position: "insideTopLeft",
                        fill: "#dc2626",
                        fontSize: 11,
                        fontWeight: 700,
                        offset: 10,
                      }}
                    />
                  )}
                  <Line
                    type="monotone"
                    dataKey="kw"
                    stroke="#10b981"
                    strokeWidth={2.5}
                    name="Active Power (kW)"
                    dot={{ r: 2.5 }}
                    activeDot={{ r: 5 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="kva"
                    stroke="#f59e0b"
                    strokeWidth={1.5}
                    name="Apparent Power (kVA)"
                    strokeDasharray="4 4"
                    dot={{ r: 2 }}
                    activeDot={{ r: 4 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </SectionCard>
      )}

      {/* Table of Readings */}
      <SectionCard
        title={`Recorded Spot Readings (${readings.length})`}
        description="Historical log of all spot readings added or imported for this site"
      >
        {readings.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-surface-200 dark:border-surface-800 text-surface-500 uppercase tracking-wider text-[10px]">
                  <th className="py-2.5 px-3">Date / Time</th>
                  <th className="py-2.5 px-3">Active Power (kW)</th>
                  <th className="py-2.5 px-3">Apparent Power (kVA)</th>
                  <th className="py-2.5 px-3">Power Factor</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-100 dark:divide-surface-800/60">
                {[...readings].reverse().slice(0, 20).map((r: any) => (
                  <tr key={r.id} className="hover:bg-surface-50 dark:hover:bg-surface-800/40 transition-colors">
                    <td className="py-2.5 px-3 font-mono">
                      {new Date(r.readingTimestamp).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}{" "}
                      {new Date(r.readingTimestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-emerald-600 dark:text-emerald-400">{r.kw}</td>
                    <td className="py-2.5 px-3 text-amber-600 dark:text-amber-400">{r.kva || "-"}</td>
                    <td className="py-2.5 px-3 font-mono">{r.powerFactor != null ? Number(r.powerFactor).toFixed(2) : "-"}</td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        onClick={() => setReadingToDelete(r.id)}
                        className="text-rose-500 hover:text-rose-700 dark:hover:text-rose-400 font-medium text-xs px-2 py-1 rounded transition-colors"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-center py-8 text-surface-500 text-xs">
            No readings recorded yet. Click "+ Add Reading" or upload a CSV file above.
          </div>
        )}
      </SectionCard>

      <ConfirmationModal
        isOpen={!!readingToDelete}
        title="Delete Spot Reading"
        message="Are you sure you want to delete this meter reading? This will update the average and peak load calculations."
        confirmText="Delete Reading"
        confirmVariant="danger"
        onConfirm={confirmDeleteReading}
        onCancel={() => setReadingToDelete(null)}
      />
    </div>
  );
}
