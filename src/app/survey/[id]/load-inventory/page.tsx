"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { usePathname } from "next/navigation";
import { useSurveys } from "@/lib/survey-context";
import { LOAD_CATEGORY_LABELS, type LoadItem, type LoadCategory } from "@/lib/types";
import { computeLoadStats } from "@/lib/mock-data";
import { checkCriticalLoadVsBillPeak } from "@/lib/shared";
import { AppIcon } from "@/components/Icon";
import { PageHeader, SectionCard, ConfirmationModal } from "@/components/besstimate";
import { useAutosaveStatus } from "../layout";

interface ApplianceBadge {
  name: string;
  category: LoadCategory;
  defaultRunningKw: number;
  defaultPeakKw: number;
  isCritical: boolean;
  icon: string;
}

const APPLIANCE_BADGES: ApplianceBadge[] = [
  { name: "1.5 Ton Split AC", category: "hvac", defaultRunningKw: 1.65, defaultPeakKw: 3.5, isCritical: false, icon: "hvac" },
  { name: "2.0 Ton Cassette AC", category: "hvac", defaultRunningKw: 2.2, defaultPeakKw: 4.8, isCritical: false, icon: "hvac" },
  { name: "Ceiling Fan (80W)", category: "hvac", defaultRunningKw: 0.08, defaultPeakKw: 0.12, isCritical: false, icon: "hvac" },
  { name: "BLDC Fan (35W)", category: "hvac", defaultRunningKw: 0.035, defaultPeakKw: 0.04, isCritical: false, icon: "hvac" },
  { name: "Exhaust / Ventilation Fan", category: "hvac", defaultRunningKw: 0.05, defaultPeakKw: 0.1, isCritical: false, icon: "hvac" },
  { name: "LED Panel / Troffer (40W)", category: "lighting", defaultRunningKw: 0.04, defaultPeakKw: 0.04, isCritical: true, icon: "lighting" },
  { name: "LED Tube Light (20W)", category: "lighting", defaultRunningKw: 0.02, defaultPeakKw: 0.02, isCritical: true, icon: "lighting" },
  { name: "Corridor / Security Light", category: "lighting", defaultRunningKw: 0.03, defaultPeakKw: 0.03, isCritical: true, icon: "lighting" },
  { name: "Desktop PC with Monitor", category: "it", defaultRunningKw: 0.15, defaultPeakKw: 0.25, isCritical: true, icon: "it" },
  { name: "Laptop / Charging Station", category: "it", defaultRunningKw: 0.065, defaultPeakKw: 0.09, isCritical: false, icon: "it" },
  { name: "Smart Display / Projector", category: "it", defaultRunningKw: 0.3, defaultPeakKw: 0.45, isCritical: false, icon: "it" },
  { name: "Network Rack / Router", category: "it", defaultRunningKw: 0.25, defaultPeakKw: 0.35, isCritical: true, icon: "server" },
  { name: "Water Geyser (2.0 kW)", category: "hostel", defaultRunningKw: 2.0, defaultPeakKw: 2.0, isCritical: false, icon: "shower" },
  { name: "Compact Refrigerator", category: "hostel", defaultRunningKw: 0.08, defaultPeakKw: 0.35, isCritical: false, icon: "hostel" },
  { name: "Water Cooler cum RO", category: "kitchen", defaultRunningKw: 0.6, defaultPeakKw: 1.5, isCritical: true, icon: "kitchen" },
  { name: "Lab Instruments / Hotplates", category: "labs", defaultRunningKw: 0.5, defaultPeakKw: 0.7, isCritical: true, icon: "labs" },
  { name: "Fume Hood Industrial Exhaust", category: "labs", defaultRunningKw: 1.5, defaultPeakKw: 3.5, isCritical: true, icon: "labs" },
  { name: "Commercial Refrigerator", category: "kitchen", defaultRunningKw: 1.2, defaultPeakKw: 3.2, isCritical: true, icon: "kitchen" },
  { name: "Electric Induction / Kettle", category: "kitchen", defaultRunningKw: 1.5, defaultPeakKw: 1.5, isCritical: false, icon: "kitchen" },
];

const QUICK_PRESETS = [
  {
    name: "Standard Classroom",
    icon: "academic",
    defaultRooms: 30,
    items: [
      { name: "LED Panels (40W)", category: "lighting" as LoadCategory, defaultQty: 12, runningKw: 0.04, peakKw: 0.04, isCritical: true },
      { name: "Ceiling Fans (80W)", category: "hvac" as LoadCategory, defaultQty: 4, runningKw: 0.08, peakKw: 0.12, isCritical: false },
      { name: "1.5 Ton Split AC", category: "hvac" as LoadCategory, defaultQty: 2, runningKw: 1.65, peakKw: 3.5, isCritical: false },
      { name: "Digital Projector", category: "it" as LoadCategory, defaultQty: 1, runningKw: 0.3, peakKw: 0.45, isCritical: false },
    ],
  },
  {
    name: "2-Bed Hostel Room",
    icon: "hostel",
    defaultRooms: 60,
    items: [
      { name: "Ceiling Fans (80W)", category: "hvac" as LoadCategory, defaultQty: 2, runningKw: 0.08, peakKw: 0.12, isCritical: false },
      { name: "LED Tube Lights (20W)", category: "lighting" as LoadCategory, defaultQty: 2, runningKw: 0.02, peakKw: 0.02, isCritical: true },
      { name: "Study Desk Charging Points", category: "it" as LoadCategory, defaultQty: 2, runningKw: 0.065, peakKw: 0.09, isCritical: false },
      { name: "Exhaust Fan", category: "hvac" as LoadCategory, defaultQty: 1, runningKw: 0.04, peakKw: 0.08, isCritical: false },
    ],
  },
  {
    name: "Computer Lab (30 PCs)",
    icon: "computer-lab",
    defaultRooms: 4,
    items: [
      { name: "Desktop PCs with Monitors", category: "it" as LoadCategory, defaultQty: 30, runningKw: 0.15, peakKw: 0.25, isCritical: true },
      { name: "2.0 Ton Cassette AC", category: "hvac" as LoadCategory, defaultQty: 2, runningKw: 2.2, peakKw: 4.8, isCritical: false },
      { name: "LED Panels (40W)", category: "lighting" as LoadCategory, defaultQty: 16, runningKw: 0.04, peakKw: 0.04, isCritical: true },
      { name: "Network Rack Switch", category: "it" as LoadCategory, defaultQty: 2, runningKw: 0.25, peakKw: 0.35, isCritical: true },
    ],
  },
  {
    name: "Faculty / Admin Cabin",
    icon: "faculty-office",
    defaultRooms: 15,
    items: [
      { name: "Workstation Desktops / Laptops", category: "it" as LoadCategory, defaultQty: 4, runningKw: 0.15, peakKw: 0.25, isCritical: true },
      { name: "1.5 Ton Split AC", category: "hvac" as LoadCategory, defaultQty: 1, runningKw: 1.65, peakKw: 3.5, isCritical: false },
      { name: "LED Ceiling Lights", category: "lighting" as LoadCategory, defaultQty: 6, runningKw: 0.04, peakKw: 0.04, isCritical: true },
    ],
  },
];

interface DraftAppliance {
  id: string;
  name: string;
  category: LoadCategory;
  qtyPerRoom: number;
  runningKw: number;
  peakKw: number;
  isCritical: boolean;
}

function CustomRoomBuilderModal({
  onClose,
  onAddBlock,
  initialPreset,
  initialBlock,
}: {
  onClose: () => void;
  onAddBlock: (blockName: string, roomCount: number, appliances: DraftAppliance[]) => void;
  initialPreset?: (typeof QUICK_PRESETS)[number] | null;
  initialBlock?: { blockName: string; roomCount: number; items: LoadItem[] } | null;
}) {
  const [blockName, setBlockName] = useState(
    initialBlock ? initialBlock.blockName : initialPreset ? initialPreset.name : ""
  );
  const [roomCount, setRoomCount] = useState(
    initialBlock ? initialBlock.roomCount : initialPreset ? initialPreset.defaultRooms : 20
  );
  const [badgeCategoryFilter, setBadgeCategoryFilter] = useState<string | null>(null);
  const [appliances, setAppliances] = useState<DraftAppliance[]>(() => {
    if (initialBlock) {
      return initialBlock.items.map((it, idx) => ({
        id: `draft-${Date.now()}-${idx}`,
        name: it.equipmentName?.replace(/^.+?\([×x]\d+\):\s*/, "") || it.equipmentName || "Appliance",
        category: it.category,
        qtyPerRoom: (initialBlock.roomCount && initialBlock.roomCount > 0)
          ? Math.max(0, Math.round(it.quantity / initialBlock.roomCount))
          : 0,
        runningKw: it.ratedKw,
        peakKw: it.peakKw || Math.round(it.ratedKw * 1.5 * 100) / 100,
        isCritical: it.isCritical,
      }));
    }
    if (initialPreset) {
      return initialPreset.items.map((it, idx) => ({
        id: `draft-${Date.now()}-${idx}`,
        name: it.name,
        category: it.category,
        qtyPerRoom: it.defaultQty,
        runningKw: it.runningKw,
        peakKw: it.peakKw,
        isCritical: it.isCritical,
      }));
    }
    return [];
  });

  const modalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [onClose]);

  const handleBackdropClick = (e: React.MouseEvent) => {
    if (modalRef.current && !modalRef.current.contains(e.target as Node)) onClose();
  };

  const handleAddBadge = (b: ApplianceBadge) => {
    setAppliances((prev) => [
      {
        id: `draft-${Date.now()}-${prev.length}`,
        name: b.name,
        category: b.category,
        qtyPerRoom: 1,
        runningKw: b.defaultRunningKw,
        peakKw: b.defaultPeakKw,
        isCritical: b.isCritical,
      },
      ...prev,
    ]);
  };

  const handleAddBlankAppliance = () => {
    setAppliances((prev) => [
      {
        id: `draft-${Date.now()}-${prev.length}`,
        name: "",
        category: "other",
        qtyPerRoom: 1,
        runningKw: 0.5,
        peakKw: 0.8,
        isCritical: false,
      },
      ...prev,
    ]);
  };

  const handleUpdateAppliance = (idx: number, field: keyof DraftAppliance, val: any) => {
    setAppliances((prev) => prev.map((a, i) => {
      if (i !== idx) return a;
      
      const updated = { ...a, [field]: val };
      
      // CRITICAL VALIDATION: Peak load must always be ≥ Running load
      // Auto-correct if user enters peak < running
      if (field === 'runningKw' || field === 'peakKw') {
        const running = field === 'runningKw' ? parseFloat(val) || 0 : a.runningKw;
        const peak = field === 'peakKw' ? parseFloat(val) || 0 : a.peakKw;
        
        if (peak < running) {
          // Motor loads: peak = 1.5× running (inrush current)
          // Resistive loads: peak ≈ running
          updated.peakKw = Math.max(running, running * 1.5);
        }
      }
      
      return updated;
    }));
  };

  const handleRemoveAppliance = (idx: number) => {
    setAppliances((prev) => prev.filter((_, i) => i !== idx));
  };

  const oneRoomRunningKw = appliances.reduce((sum, a) => sum + (a.qtyPerRoom || 0) * (a.runningKw || 0), 0);
  const oneRoomPeakKw = appliances.reduce((sum, a) => sum + (a.qtyPerRoom || 0) * (a.peakKw || a.runningKw || 0), 0);
  const diversityFactor = roomCount >= 50 ? 0.7 : roomCount >= 20 ? 0.75 : roomCount >= 5 ? 0.85 : 1.0;
  const totalRunningKw = oneRoomRunningKw * roomCount;
  const initialJerkKw = Math.max(0, oneRoomPeakKw - oneRoomRunningKw) * 0.35;
  const diversifiedPeakKw = (totalRunningKw * 0.8 * diversityFactor) + initialJerkKw;

  const handleConfirm = () => {
    if (!blockName.trim() || appliances.length === 0) return;
    onAddBlock(blockName.trim(), Math.max(1, roomCount), appliances);
  };

  const filteredBadges = badgeCategoryFilter
    ? APPLIANCE_BADGES.filter((b) => b.category === badgeCategoryFilter)
    : [];

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6"
      onClick={handleBackdropClick}
      style={{ backgroundColor: "rgba(15, 23, 42, 0.65)", backdropFilter: "blur(6px)" }}
    >
      <div
        ref={modalRef}
        className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[92vh] overflow-hidden flex flex-col border border-slate-200"
      >
        <div className="p-4 sm:p-5 border-b border-slate-200 bg-gradient-to-r from-blue-50/70 via-white to-transparent">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-brand-brightblue text-white shadow-md shadow-brand-brightblue/20">
                <AppIcon name="academic" className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Build Room / Unit Template</h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Configure appliances inside <strong>1 room</strong> with Running & Peak load, then specify the room count.
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-slate-700 text-lg p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
            >
              ✕
            </button>
          </div>

          <div className="mt-3">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
              Template / Unit Name *
            </label>
            <input
              type="text"
              autoFocus
              className="w-full px-3 py-2 text-sm font-bold rounded-lg border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-brightblue/20 focus:border-brand-brightblue"
              value={blockName}
              onChange={(e) => setBlockName(e.target.value)}
              placeholder="e.g. Boys Hostel Block A, Research Lab, Standard Classroom"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <AppIcon name="plus" className="w-3.5 h-3.5 text-brand-brightblue" />
                Tap Badges to Add Appliances into ONE {blockName || "Room"}
              </span>
              <button
                type="button"
                onClick={handleAddBlankAppliance}
                className="text-[11px] font-bold text-brand-brightblue hover:underline"
              >
                + Custom Appliance
              </button>
            </div>

            <div className="flex items-center gap-1 overflow-x-auto pb-1 text-[11px]">
              {["hvac", "lighting", "it", "hostel", "labs", "kitchen"].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setBadgeCategoryFilter(badgeCategoryFilter === cat ? null : cat)}
                  className={`px-2.5 py-1 rounded-md font-medium capitalize transition-colors ${badgeCategoryFilter === cat
                    ? "bg-brand-brightblue text-white font-bold shadow-xs"
                    : "bg-white text-slate-700 hover:text-slate-900 hover:bg-slate-100 border border-slate-200"
                    }`}
                >
                  {LOAD_CATEGORY_LABELS[cat as LoadCategory] || cat}
                </button>
              ))}
            </div>

            {filteredBadges.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pr-1">
                {filteredBadges.map((b, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleAddBadge(b)}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:border-brand-brightblue hover:bg-brand-50/50 text-xs font-medium text-slate-800 transition-all flex items-center gap-1.5 shadow-xs active:scale-95"
                  >
                    <AppIcon name={b.icon} className="w-3.5 h-3.5 text-brand-brightblue" />
                    <span>{b.name}</span>
                    <span className="text-[10px] font-mono font-bold text-slate-500">
                      ({b.defaultRunningKw} kW run · {b.defaultPeakKw} kW peak)
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="text-[11px] text-slate-500 italic py-1">
                {badgeCategoryFilter ? "No badges available for this category." : "Tap a category above to display appliance badges."}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                Appliances in ONE {blockName || "Unit"} ({appliances.length})
              </h4>
              {appliances.length > 0 && (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold text-brand-brightblue">
                    {oneRoomRunningKw.toFixed(2)} kW run
                  </span>
                  <span className="text-xs text-slate-400">·</span>
                  <span className="text-xs font-mono font-bold text-amber-600">
                    {oneRoomPeakKw.toFixed(2)} kW peak
                  </span>
                </div>
              )}
            </div>

            {appliances.length === 0 ? (
              <div className="text-center py-6 px-4 bg-slate-50 rounded-xl border border-dashed border-slate-300 text-slate-500 text-xs">
                <p>No appliances added yet. Tap any appliance badge above to start configuring this unit.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {appliances.map((app, idx) => (
                  <div
                    key={app.id}
                    className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2 hover:border-brand-brightblue/40 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${app.isCritical ? "bg-rose-500 shadow-xs shadow-rose-500/50" : "bg-slate-300"}`} />
                        <AppIcon name={app.category} className="w-4 h-4 text-brand-brightblue shrink-0" />
                        <input
                          type="text"
                          autoFocus={!app.name}
                          placeholder="Type appliance name..."
                          className="bg-transparent text-sm font-semibold text-slate-900 focus:outline-none border-b border-dashed border-slate-300 focus:border-solid focus:border-brand-brightblue flex-1 truncate placeholder:text-slate-400 placeholder:italic"
                          value={app.name}
                          onChange={(e) => handleUpdateAppliance(idx, "name", e.target.value)}
                        />
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-mono font-bold text-brand-brightblue bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                          {((app.qtyPerRoom || 0) * (app.runningKw || 0)).toFixed(2)} kW run
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveAppliance(idx)}
                          className="text-rose-500 hover:text-rose-700 p-1 rounded hover:bg-rose-50 transition-colors"
                          title="Remove appliance"
                        >
                          ✕
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                      <div>
                        <span className="text-slate-500 uppercase font-medium block mb-0.5">Qty / Room</span>
                        <input
                          type="number"
                          min="1"
                          className="w-full px-2 py-1.5 text-xs font-mono font-bold rounded-md border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-brand-brightblue"
                          value={app.qtyPerRoom ?? ""}
                          onChange={(e) => handleUpdateAppliance(idx, "qtyPerRoom", e.target.value === "" ? "" : parseInt(e.target.value))}
                        />
                      </div>
                      <div>
                        <span className="text-slate-500 uppercase font-medium block mb-0.5">Running Load (kW)</span>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          className="w-full px-2 py-1.5 text-xs font-mono font-bold text-brand-brightblue rounded-md border border-slate-200 bg-white focus:outline-none focus:border-brand-brightblue"
                          value={app.runningKw ?? ""}
                          onChange={(e) => {
                            const val = e.target.value === "" ? "" : parseFloat(e.target.value);
                            handleUpdateAppliance(idx, "runningKw", val);
                            if (typeof val === "number" && (!app.peakKw || app.peakKw < val)) {
                              handleUpdateAppliance(idx, "peakKw", Math.round(val * 1.5 * 100) / 100);
                            }
                          }}
                        />
                      </div>
                      <div>
                        <span className="text-slate-500 uppercase font-medium block mb-0.5">Peak Surge (kW)</span>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          className="w-full px-2 py-1.5 text-xs font-mono font-bold text-amber-600 rounded-md border border-slate-200 bg-white focus:outline-none focus:border-brand-brightblue"
                          value={app.peakKw ?? ""}
                          onChange={(e) => handleUpdateAppliance(idx, "peakKw", e.target.value === "" ? "" : parseFloat(e.target.value))}
                        />
                      </div>
                      <div>
                        <span className="text-slate-500 uppercase font-medium block mb-0.5">Critical?</span>
                        <button
                          type="button"
                          onClick={() => handleUpdateAppliance(idx, "isCritical", !app.isCritical)}
                          className={`w-full py-1.5 text-xs font-semibold rounded-md border transition-all flex items-center justify-center gap-1 ${app.isCritical
                            ? "bg-rose-50 text-rose-700 border-rose-300 font-bold"
                            : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                            }`}
                        >
                          {app.isCritical && <span className="w-2 h-2 rounded-full bg-rose-500 inline-block" />}
                          {app.isCritical ? "Yes" : "No"}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="p-4 bg-blue-50/60 border border-blue-200 rounded-xl space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                  How Many Such Identical Rooms Exist on Campus?
                </h4>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Applies coincidence multiplier across the campus block.
                </p>
              </div>

              <div className="flex items-center gap-2 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setRoomCount(Math.max(1, roomCount - 1))}
                  className="px-3 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-base font-bold shadow-xs"
                >
                  −
                </button>
                <input
                  type="number"
                  min="1"
                  className="w-20 text-center font-bold font-mono text-base py-1 rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-brand-brightblue"
                  value={roomCount ?? ""}
                  onChange={(e) => setRoomCount(e.target.value === "" ? ("" as any) : Math.max(1, parseInt(e.target.value)))}
                />
                <button
                  type="button"
                  onClick={() => setRoomCount(roomCount + 1)}
                  className="px-3 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-base font-bold shadow-xs"
                >
                  +
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {[5, 10, 20, 30, 40, 50, 60, 100].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setRoomCount(preset)}
                  className={`text-[11px] font-mono px-2.5 py-0.5 rounded transition-colors ${roomCount === preset
                    ? "bg-brand-brightblue text-white font-bold shadow-xs"
                    : "bg-white text-slate-700 hover:text-slate-900 hover:bg-slate-100 border border-slate-200"
                    }`}
                >
                  {preset} rooms
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center pt-1">
              <div className="p-2.5 bg-white rounded-lg border border-slate-200 shadow-xs">
                <div className="text-[10px] text-slate-500 uppercase font-semibold">1 Room Run</div>
                <div className="text-sm font-mono font-bold text-slate-900">{oneRoomRunningKw.toFixed(2)} kW</div>
              </div>
              <div className="p-2.5 bg-white rounded-lg border border-slate-200 shadow-xs">
                <div className="text-[10px] text-slate-500 uppercase font-semibold">Multiplier</div>
                <div className="text-sm font-mono font-bold text-brand-brightblue">×{roomCount} rooms</div>
              </div>
              <div className="p-2.5 bg-white rounded-lg border border-slate-200 shadow-xs">
                <div className="text-[10px] text-slate-500 uppercase font-semibold">Total Running</div>
                <div className="text-sm font-mono font-bold text-slate-900">{totalRunningKw.toFixed(1)} kW</div>
              </div>
              <div className="p-2.5 bg-white rounded-lg border border-slate-200 shadow-xs">
                <div className="text-[10px] text-slate-500 uppercase font-semibold">Est. Operating Peak</div>
                <div className="text-sm font-mono font-bold text-amber-600">~{diversifiedPeakKw.toFixed(1)} kW</div>
              </div>
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-5 border-t border-slate-200 bg-slate-50 flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-3 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold text-sm transition-all shadow-xs"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!blockName.trim() || appliances.length === 0}
            className="flex-[2] py-3 px-4 rounded-xl bg-brand-brightblue hover:bg-brand-blue text-white font-bold text-sm transition-all shadow-md shadow-brand-brightblue/20 flex items-center justify-center gap-2 disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none disabled:cursor-not-allowed"
          >
            <AppIcon name="plus" className="w-4 h-4 text-white" />
            <span>Add {roomCount} × "{blockName}" ({totalRunningKw.toFixed(1)} kW) to Cart</span>
          </button>
        </div>
      </div>
    </div>
  );
}

function CentralPlantModal({
  onClose,
  onAddShared,
  initialItem,
}: {
  onClose: () => void;
  onAddShared: (item: LoadItem | LoadItem[]) => void;
  initialItem?: LoadItem | null;
}) {
  const [name, setName] = useState(initialItem ? initialItem.equipmentName || "" : "");
  const [category, setCategory] = useState<LoadCategory>(initialItem ? initialItem.category : "pumps");
  const [quantity, setQuantity] = useState(initialItem ? initialItem.quantity : 1);
  const [runningKw, setRunningKw] = useState(initialItem ? initialItem.ratedKw : 0);
  const [peakKw, setPeakKw] = useState(initialItem ? initialItem.peakKw || 0 : 0);
  const [usageHours, setUsageHours] = useState(initialItem ? initialItem.usageHours : 12);
  const [isCritical, setIsCritical] = useState(initialItem ? initialItem.isCritical : true);

  const [selectedPresets, setSelectedPresets] = useState<string[]>([]);

  const modalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [onClose]);

  const handleBackdropClick = (e: React.MouseEvent) => {
    if (modalRef.current && !modalRef.current.contains(e.target as Node)) onClose();
  };

  const SHARED_PRESETS = [
    { name: "Central Chiller Plant (100 TR)", category: "hvac" as LoadCategory, runKw: 85, peakKw: 170, hours: 16, critical: true },
    { name: "STP / Sewage Treatment Plant", category: "pumps" as LoadCategory, runKw: 15, peakKw: 30, hours: 20, critical: true },
    { name: "Central Fresh Air & Ventilation AHUs", category: "hvac" as LoadCategory, runKw: 22, peakKw: 45, hours: 14, critical: true },
    { name: "Server Room & Campus IT Data UPS", category: "it" as LoadCategory, runKw: 10, peakKw: 12, hours: 24, critical: true },
    { name: "Central Fire Alarm & Control Panel", category: "other" as LoadCategory, runKw: 2, peakKw: 4, hours: 24, critical: true },
    { name: "Campus High-Mast Street Lighting", category: "lighting" as LoadCategory, runKw: 12, peakKw: 12, hours: 11, critical: false },
    { name: "Central Dining / Mess Equipment", category: "kitchen" as LoadCategory, runKw: 30, peakKw: 50, hours: 10, critical: false },
    { name: "Campus EV Fast Charger (2x 7.4 kW)", category: "ev" as LoadCategory, runKw: 14.8, peakKw: 14.8, hours: 6, critical: false },
  ];

  const handleTogglePreset = (p: (typeof SHARED_PRESETS)[number]) => {
    setSelectedPresets((prev) => {
      const exists = prev.includes(p.name);
      const next = exists ? prev.filter((item) => item !== p.name) : [...prev, p.name];

      if (!exists) {
        setName(p.name);
        setCategory(p.category);
        setRunningKw(p.runKw);
        setPeakKw(p.peakKw);
        setUsageHours(p.hours);
        setIsCritical(p.critical);
      } else if (next.length === 1) {
        const remaining = SHARED_PRESETS.find((item) => item.name === next[0]);
        if (remaining) {
          setName(remaining.name);
          setCategory(remaining.category);
          setRunningKw(remaining.runKw);
          setPeakKw(remaining.peakKw);
          setUsageHours(remaining.hours);
          setIsCritical(remaining.critical);
        }
      }
      return next;
    });
  };

  const handleToggleSelectAll = () => {
    if (selectedPresets.length === SHARED_PRESETS.length) {
      setSelectedPresets([]);
    } else {
      setSelectedPresets(SHARED_PRESETS.map((p) => p.name));
      const first = SHARED_PRESETS[0];
      setName(first.name);
      setCategory(first.category);
      setRunningKw(first.runKw);
      setPeakKw(first.peakKw);
      setUsageHours(first.hours);
      setIsCritical(first.critical);
    }
  };

  const totalSelectedKw = selectedPresets.reduce((sum, pName) => {
    const p = SHARED_PRESETS.find((item) => item.name === pName);
    return sum + (p ? p.runKw : 0);
  }, 0);

  const handleConfirm = () => {
    if (selectedPresets.length > 1) {
      const itemsToAdd: LoadItem[] = selectedPresets.map((pName, idx) => {
        const p = SHARED_PRESETS.find((item) => item.name === pName)!;
        return {
          id: `li-shared-${Date.now()}-${idx}`,
          surveyId: "",
          category: p.category,
          equipmentName: p.name,
          quantity: 1,
          ratedKw: p.runKw,
          peakKw: p.peakKw,
          usageHours: p.hours,
          daysPerWeek: 7,
          isCritical: p.critical,
          utilizationFactor: 1.0,
          diversityFactor: 1.0,
          loadType: "shared",
        };
      });
      onAddShared(itemsToAdd);
    } else {
      if (!name.trim()) return;
      onAddShared({
        id: initialItem ? initialItem.id : `li-shared-${Date.now()}`,
        surveyId: "",
        category,
        equipmentName: name.trim(),
        quantity: quantity || 1,
        ratedKw: runningKw || 0,
        peakKw: peakKw || 0,
        usageHours: usageHours || 12,
        daysPerWeek: 7,
        isCritical,
        utilizationFactor: 1.0,
        diversityFactor: 1.0,
        loadType: "shared",
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6"
      onClick={handleBackdropClick}
      style={{ backgroundColor: "rgba(15, 23, 42, 0.65)", backdropFilter: "blur(6px)" }}
    >
      <div
        ref={modalRef}
        className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[88vh] overflow-hidden flex flex-col border border-slate-200"
      >
        <div className="p-4 sm:p-5 border-b border-slate-200 bg-gradient-to-r from-amber-50/70 via-white to-transparent">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-amber-500 text-white shadow-md shadow-amber-500/20">
                <AppIcon name="building" className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Central & Shared Plant Equipment</h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Campus-wide base-load infrastructure (chillers, STPs, campus lighting, AHUs, server rooms).
                </p>
              </div>
            </div>
            <button onClick={onClose} className="text-slate-400 hover:text-slate-700 text-lg p-1 rounded-lg">✕</button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Common Plant Presets
              </span>
              <button
                type="button"
                onClick={handleToggleSelectAll}
                className="text-xs font-semibold px-2.5 py-1 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
              >
                <div
                  className={`w-3.5 h-3.5 rounded flex items-center justify-center border text-[10px] font-bold ${
                    selectedPresets.length === SHARED_PRESETS.length
                      ? "bg-amber-500 border-amber-600 text-white"
                      : selectedPresets.length > 0
                      ? "bg-amber-200 border-amber-400 text-amber-800"
                      : "border-slate-300 bg-white"
                  }`}
                >
                  {selectedPresets.length === SHARED_PRESETS.length ? "✓" : selectedPresets.length > 0 ? "–" : ""}
                </div>
                <span>
                  {selectedPresets.length === SHARED_PRESETS.length ? "Deselect All" : `Select All (${SHARED_PRESETS.length})`}
                </span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {SHARED_PRESETS.map((preset, idx) => {
                const isSelected = selectedPresets.includes(preset.name);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleTogglePreset(preset)}
                    className={`text-left p-2.5 rounded-xl border transition-all text-[11px] shadow-xs cursor-pointer flex items-start gap-2.5 active:scale-[0.99] ${
                      isSelected
                        ? "border-amber-400 bg-amber-50/80 shadow-amber-500/10 ring-1 ring-amber-400/40"
                        : "border-slate-200 bg-slate-50 hover:border-amber-300 hover:bg-amber-50/40"
                    }`}
                  >
                    <div
                      className={`w-4 h-4 mt-0.5 rounded flex items-center justify-center font-bold text-[10px] shrink-0 transition-colors ${
                        isSelected
                          ? "bg-amber-500 text-white shadow-xs"
                          : "border border-slate-300 bg-white text-transparent hover:border-amber-400"
                      }`}
                    >
                      ✓
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-slate-900 truncate">{preset.name}</div>
                      <div className="text-slate-500 font-mono mt-0.5">
                        {preset.runKw} kW run · {preset.hours}h/day
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedPresets.length > 0 && (
              <div className="mt-2.5 p-2.5 bg-amber-50/80 rounded-xl border border-amber-200 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 text-amber-900">
                  <span className="w-5 h-5 rounded-md bg-amber-500 text-white flex items-center justify-center font-bold text-xs shrink-0">
                    {selectedPresets.length}
                  </span>
                  <span className="font-semibold">
                    {selectedPresets.length} {selectedPresets.length === 1 ? "preset" : "presets"} selected
                  </span>
                  <span className="text-slate-500 font-mono">
                    · {totalSelectedKw.toFixed(1)} kW total running
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedPresets([])}
                  className="text-[11px] font-bold text-amber-700 hover:text-amber-950 underline cursor-pointer"
                >
                  Clear
                </button>
              </div>
            )}
          </div>

          <div className="space-y-3 pt-1 border-t border-slate-100">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700 block">Equipment Name *</label>
                {selectedPresets.length > 1 && (
                  <span className="text-[10px] font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                    Multi-select active
                  </span>
                )}
              </div>
              <input
                type="text"
                className="w-full px-3 py-2 text-sm font-semibold rounded-lg border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Central Chiller Plant (100 TR)"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Category</label>
                <select
                  className="w-full px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-amber-500"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as LoadCategory)}
                >
                  {(Object.keys(LOAD_CATEGORY_LABELS) as LoadCategory[]).map((cat) => (
                    <option key={cat} value={cat}>{LOAD_CATEGORY_LABELS[cat]}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Quantity</label>
                <input
                  type="number"
                  min="1"
                  className="w-full px-3 py-2 text-sm font-mono font-bold rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-amber-500"
                  value={quantity ?? ""}
                  onChange={(e) => setQuantity(e.target.value === "" ? ("" as any) : parseInt(e.target.value))}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Running Load (Steady State)</label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    className="w-full px-3 py-2 text-sm font-mono text-brand-brightblue font-bold rounded-lg border border-slate-200 bg-white pr-10 focus:outline-none focus:border-brand-brightblue"
                    value={runningKw ?? ""}
                    onChange={(e) => setRunningKw(e.target.value === "" ? ("" as any) : parseFloat(e.target.value))}
                  />
                  <span className="absolute right-3 top-2.5 text-xs text-slate-500 font-semibold">kW</span>
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Peak / Starting Load</label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    className="w-full px-3 py-2 text-sm font-mono text-amber-600 font-bold rounded-lg border border-slate-200 bg-white pr-10 focus:outline-none focus:border-amber-500"
                    value={peakKw ?? ""}
                    onChange={(e) => setPeakKw(e.target.value === "" ? ("" as any) : parseFloat(e.target.value))}
                  />
                  <span className="absolute right-3 top-2.5 text-xs text-slate-500 font-semibold">kW</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Usage Hours / Day</label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="24"
                    className="w-full px-3 py-2 text-sm font-mono text-slate-800 rounded-lg border border-slate-200 bg-white pr-10 focus:outline-none focus:border-amber-500"
                    value={usageHours ?? ""}
                    onChange={(e) => setUsageHours(e.target.value === "" ? ("" as any) : parseFloat(e.target.value))}
                  />
                  <span className="absolute right-3 top-2.5 text-xs text-slate-500 font-semibold">hrs</span>
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Critical for Backup?</label>
                <button
                  type="button"
                  onClick={() => setIsCritical(!isCritical)}
                  className={`w-full py-2 text-xs font-semibold rounded-lg border transition-all flex items-center justify-center gap-1.5 ${isCritical
                    ? "bg-rose-50 text-rose-700 border-rose-300 font-bold"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                    }`}
                >
                  {isCritical && <span className="w-2 h-2 rounded-full bg-rose-500 inline-block" />}
                  {isCritical ? "Yes — Critical" : "No"}
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-5 border-t border-slate-200 bg-slate-50 flex items-center gap-3">
          <button type="button" onClick={onClose} className="flex-1 py-3 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold text-sm transition-all shadow-xs cursor-pointer">
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={selectedPresets.length === 0 && !name.trim()}
            className="flex-[2] py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm transition-all shadow-md shadow-amber-500/20 flex items-center justify-center gap-2 disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none disabled:cursor-not-allowed cursor-pointer"
          >
            <AppIcon name="plus" className="w-4 h-4 text-white" />
            <span>
              {selectedPresets.length > 1
                ? `Add ${selectedPresets.length} Selected Plant Items (${totalSelectedKw.toFixed(1)} kW) to Cart`
                : selectedPresets.length === 1
                ? `Add 1 Plant Item (${runningKw} kW) to Cart`
                : `Add Plant Equipment (${runningKw || 0} kW) to Cart`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

const NON_CONTINUOUS_PRESETS = [
  { name: "Passenger Lift / Elevator (10 Pax)", category: "other" as LoadCategory, runKw: 7.5, peakKw: 22.5, hours: 4, critical: true },
  { name: "Freight / Service Elevator", category: "other" as LoadCategory, runKw: 11, peakKw: 33, hours: 3, critical: false },
  { name: "Borewell Submersible Pump", category: "pumps" as LoadCategory, runKw: 7.5, peakKw: 25, hours: 3.5, critical: true },
  { name: "Overhead Water Transfer Pump", category: "pumps" as LoadCategory, runKw: 5.5, peakKw: 16.5, hours: 2.5, critical: true },
  { name: "Sewage / Sump Drainage Pump", category: "pumps" as LoadCategory, runKw: 3.7, peakKw: 11, hours: 2, critical: true },
  { name: "Fire Hydrant Jockey Booster Pump", category: "other" as LoadCategory, runKw: 3.7, peakKw: 15, hours: 1, critical: true },
  { name: "Industrial Air Compressor", category: "labs" as LoadCategory, runKw: 11, peakKw: 28, hours: 4, critical: false },
  { name: "RO Water Plant High-Pressure Pump", category: "kitchen" as LoadCategory, runKw: 4, peakKw: 10, hours: 5, critical: true },
];

function NonContinuousEquipmentModal({
  onClose,
  onAddNonContinuous,
  initialItem,
}: {
  onClose: () => void;
  onAddNonContinuous: (item: LoadItem | LoadItem[]) => void;
  initialItem?: LoadItem | null;
}) {
  const [name, setName] = useState(initialItem ? initialItem.equipmentName || "" : "");
  const [category, setCategory] = useState<LoadCategory>(initialItem ? initialItem.category : "pumps");
  const [quantity, setQuantity] = useState(initialItem ? initialItem.quantity : 1);
  const [runningKw, setRunningKw] = useState(initialItem ? initialItem.ratedKw : 0);
  const [peakKw, setPeakKw] = useState(initialItem ? initialItem.peakKw || 0 : 0);
  const [usageHours, setUsageHours] = useState(initialItem ? initialItem.usageHours : 3);
  const [isCritical, setIsCritical] = useState(initialItem ? initialItem.isCritical : true);

  const [selectedPresets, setSelectedPresets] = useState<string[]>([]);

  const modalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [onClose]);

  const handleBackdropClick = (e: React.MouseEvent) => {
    if (modalRef.current && !modalRef.current.contains(e.target as Node)) onClose();
  };

  const handleTogglePreset = (p: (typeof NON_CONTINUOUS_PRESETS)[number]) => {
    setSelectedPresets((prev) => {
      const exists = prev.includes(p.name);
      const next = exists ? prev.filter((item) => item !== p.name) : [...prev, p.name];

      if (!exists) {
        setName(p.name);
        setCategory(p.category);
        setRunningKw(p.runKw);
        setPeakKw(p.peakKw);
        setUsageHours(p.hours);
        setIsCritical(p.critical);
      } else if (next.length === 1) {
        const remaining = NON_CONTINUOUS_PRESETS.find((item) => item.name === next[0]);
        if (remaining) {
          setName(remaining.name);
          setCategory(remaining.category);
          setRunningKw(remaining.runKw);
          setPeakKw(remaining.peakKw);
          setUsageHours(remaining.hours);
          setIsCritical(remaining.critical);
        }
      }
      return next;
    });
  };

  const handleToggleSelectAll = () => {
    if (selectedPresets.length === NON_CONTINUOUS_PRESETS.length) {
      setSelectedPresets([]);
    } else {
      setSelectedPresets(NON_CONTINUOUS_PRESETS.map((p) => p.name));
      const first = NON_CONTINUOUS_PRESETS[0];
      setName(first.name);
      setCategory(first.category);
      setRunningKw(first.runKw);
      setPeakKw(first.peakKw);
      setUsageHours(first.hours);
      setIsCritical(first.critical);
    }
  };

  const totalSelectedKw = selectedPresets.reduce((sum, pName) => {
    const p = NON_CONTINUOUS_PRESETS.find((item) => item.name === pName);
    return sum + (p ? p.runKw : 0);
  }, 0);

  const handleConfirm = () => {
    if (selectedPresets.length > 1) {
      const itemsToAdd: LoadItem[] = selectedPresets.map((pName, idx) => {
        const p = NON_CONTINUOUS_PRESETS.find((item) => item.name === pName)!;
        return {
          id: `li-noncont-${Date.now()}-${idx}`,
          surveyId: "",
          category: p.category,
          equipmentName: p.name,
          quantity: 1,
          ratedKw: p.runKw,
          peakKw: p.peakKw,
          usageHours: p.hours,
          daysPerWeek: 7,
          isCritical: p.critical,
          utilizationFactor: 0.85,
          diversityFactor: 1.0,
          loadType: "non-continuous",
        };
      });
      onAddNonContinuous(itemsToAdd);
    } else {
      if (!name.trim()) return;
      onAddNonContinuous({
        id: initialItem ? initialItem.id : `li-noncont-${Date.now()}`,
        surveyId: "",
        category,
        equipmentName: name.trim(),
        quantity: quantity || 1,
        ratedKw: runningKw || 0,
        peakKw: peakKw || (runningKw ? Math.round(runningKw * 2.5 * 10) / 10 : 0),
        usageHours: usageHours || 3,
        daysPerWeek: 7,
        isCritical,
        utilizationFactor: 0.85,
        diversityFactor: 1.0,
        loadType: "non-continuous",
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6"
      onClick={handleBackdropClick}
      style={{ backgroundColor: "rgba(15, 23, 42, 0.65)", backdropFilter: "blur(6px)" }}
    >
      <div
        ref={modalRef}
        className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[88vh] overflow-hidden flex flex-col border border-slate-200"
      >
        <div className="p-4 sm:p-5 border-b border-slate-200 bg-gradient-to-r from-purple-50/70 via-white to-transparent">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-purple-600 text-white shadow-md shadow-purple-600/20">
                <AppIcon name="clock" className="w-5 h-5 text-white" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Non-Continuous Equipment</h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Intermittent duty loads (lifts, pumps, compressors) with high starting surge & specific daily hours.
                </p>
              </div>
            </div>
            <button onClick={onClose} className="text-slate-400 hover:text-slate-700 text-lg p-1 rounded-lg">✕</button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          <div className="p-3 bg-purple-50/60 rounded-xl border border-purple-200 text-xs text-purple-900 leading-relaxed">
            <div className="font-bold flex items-center gap-1.5 mb-0.5">
              <AppIcon name="info" className="w-4 h-4 text-purple-600" />
              Why HRS / DAY matters here:
            </div>
            Lifts and water pumps do not run 24 hours continuously. Capturing their exact daily operating hours prevents battery energy (kWh) over-sizing, while their peak surge accounts for motor starting inrush.
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Non-Continuous Presets
              </span>
              <button
                type="button"
                onClick={handleToggleSelectAll}
                className="text-xs font-semibold px-2.5 py-1 rounded-lg border border-purple-300 bg-purple-50 hover:bg-purple-100 text-purple-900 transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
              >
                <div
                  className={`w-3.5 h-3.5 rounded flex items-center justify-center border text-[10px] font-bold ${
                    selectedPresets.length === NON_CONTINUOUS_PRESETS.length
                      ? "bg-purple-600 border-purple-700 text-white"
                      : selectedPresets.length > 0
                      ? "bg-purple-200 border-purple-400 text-purple-800"
                      : "border-slate-300 bg-white"
                  }`}
                >
                  {selectedPresets.length === NON_CONTINUOUS_PRESETS.length ? "✓" : selectedPresets.length > 0 ? "–" : ""}
                </div>
                <span>
                  {selectedPresets.length === NON_CONTINUOUS_PRESETS.length ? "Deselect All" : `Select All (${NON_CONTINUOUS_PRESETS.length})`}
                </span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {NON_CONTINUOUS_PRESETS.map((preset, idx) => {
                const isSelected = selectedPresets.includes(preset.name);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleTogglePreset(preset)}
                    className={`text-left p-2.5 rounded-xl border transition-all text-[11px] shadow-xs cursor-pointer flex items-start gap-2.5 active:scale-[0.99] ${
                      isSelected
                        ? "border-purple-400 bg-purple-50/80 shadow-purple-500/10 ring-1 ring-purple-400/40"
                        : "border-slate-200 bg-slate-50 hover:border-purple-300 hover:bg-purple-50/40"
                    }`}
                  >
                    <div
                      className={`w-4 h-4 mt-0.5 rounded flex items-center justify-center font-bold text-[10px] shrink-0 transition-colors ${
                        isSelected
                          ? "bg-purple-600 text-white shadow-xs"
                          : "border border-slate-300 bg-white text-transparent hover:border-purple-400"
                      }`}
                    >
                      ✓
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-slate-900 truncate">{preset.name}</div>
                      <div className="text-slate-500 font-mono mt-0.5">
                        {preset.runKw} kW run · {preset.hours}h/day
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedPresets.length > 0 && (
              <div className="mt-2.5 p-2.5 bg-purple-50/80 rounded-xl border border-purple-200 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 text-purple-900">
                  <span className="w-5 h-5 rounded-md bg-purple-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
                    {selectedPresets.length}
                  </span>
                  <span className="font-semibold">
                    {selectedPresets.length} {selectedPresets.length === 1 ? "preset" : "presets"} selected
                  </span>
                  <span className="text-slate-500 font-mono">
                    · {totalSelectedKw.toFixed(1)} kW total running
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedPresets([])}
                  className="text-[11px] font-bold text-purple-700 hover:text-purple-950 underline cursor-pointer"
                >
                  Clear
                </button>
              </div>
            )}
          </div>

          <div className="space-y-3 pt-1 border-t border-slate-100">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700 block">Equipment Name *</label>
                {selectedPresets.length > 1 && (
                  <span className="text-[10px] font-medium text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
                    Multi-select active
                  </span>
                )}
              </div>
              <input
                type="text"
                className="w-full px-3 py-2 text-sm font-semibold rounded-lg border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Passenger Elevator / Lift, Borewell Pump"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Category</label>
                <select
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-purple-500"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as LoadCategory)}
                >
                  <option value="pumps">Pumps & Water Systems</option>
                  <option value="other">Lifts & Elevators</option>
                  <option value="hvac">HVAC / Exhaust</option>
                  <option value="labs">Industrial / Labs</option>
                  <option value="kitchen">Kitchen / RO</option>
                  <option value="ev">EV Charging</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Quantity</label>
                <input
                  type="number"
                  min="1"
                  className="w-full px-3 py-2 text-sm font-mono font-bold rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-purple-500"
                  value={quantity ?? ""}
                  onChange={(e) => setQuantity(e.target.value === "" ? ("" as any) : parseInt(e.target.value))}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Running Load (kW)</label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    className="w-full px-3 py-2 text-sm font-mono font-bold text-purple-700 rounded-lg border border-slate-200 bg-white pr-10 focus:outline-none focus:border-purple-500"
                    value={runningKw ?? ""}
                    onChange={(e) => {
                      const val = e.target.value === "" ? ("" as any) : parseFloat(e.target.value);
                      setRunningKw(val);
                      if (typeof val === "number" && (!peakKw || peakKw < val)) {
                        setPeakKw(Math.round(val * 2.5 * 10) / 10);
                      }
                    }}
                  />
                  <span className="absolute right-3 top-2.5 text-xs text-slate-500 font-semibold">kW</span>
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Peak / Starting Surge</label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    className="w-full px-3 py-2 text-sm font-mono font-bold text-amber-600 rounded-lg border border-slate-200 bg-white pr-10 focus:outline-none focus:border-purple-500"
                    value={peakKw ?? ""}
                    onChange={(e) => setPeakKw(e.target.value === "" ? ("" as any) : parseFloat(e.target.value))}
                  />
                  <span className="absolute right-3 top-2.5 text-xs text-slate-500 font-semibold">kW</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Operating Hours / Day</label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="24"
                    className="w-full px-3 py-2 text-sm font-mono text-slate-800 rounded-lg border border-slate-200 bg-white pr-10 focus:outline-none focus:border-purple-500"
                    value={usageHours ?? ""}
                    onChange={(e) => setUsageHours(e.target.value === "" ? ("" as any) : parseFloat(e.target.value))}
                  />
                  <span className="absolute right-3 top-2.5 text-xs text-slate-500 font-semibold">hrs</span>
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Critical for Backup?</label>
                <button
                  type="button"
                  onClick={() => setIsCritical(!isCritical)}
                  className={`w-full py-2 text-xs font-semibold rounded-lg border transition-all flex items-center justify-center gap-1.5 ${isCritical
                    ? "bg-rose-50 text-rose-700 border-rose-300 font-bold"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                    }`}
                >
                  {isCritical && <span className="w-2 h-2 rounded-full bg-rose-500 inline-block" />}
                  {isCritical ? "Yes — Critical" : "No"}
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-5 border-t border-slate-200 bg-slate-50 flex items-center gap-3">
          <button type="button" onClick={onClose} className="flex-1 py-3 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold text-sm transition-all shadow-xs cursor-pointer">
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={selectedPresets.length === 0 && !name.trim()}
            className="flex-[2] py-3 px-4 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-sm transition-all shadow-md shadow-purple-600/20 flex items-center justify-center gap-2 disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none disabled:cursor-not-allowed cursor-pointer"
          >
            <AppIcon name="plus" className="w-4 h-4 text-white" />
            <span>
              {selectedPresets.length > 1
                ? `Add ${selectedPresets.length} Non-Continuous Items (${totalSelectedKw.toFixed(1)} kW) to Cart`
                : selectedPresets.length === 1
                ? `Add 1 Non-Continuous Item (${runningKw} kW) to Cart`
                : `Add Non-Continuous Equipment (${runningKw || 0} kW) to Cart`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default function LoadInventoryStep() {
  const pathname = usePathname();
  const surveyId = pathname.split("/")[2] || "srv-001";
  const { getSurvey, updateSurveyData } = useSurveys();
  const record = getSurvey(surveyId);
  const { triggerSave } = useAutosaveStatus();

  const items: LoadItem[] = record.loads || [];
  const stats = computeLoadStats(items);
  const peakCheck = checkCriticalLoadVsBillPeak(stats.criticalKw, record);

  const [showCustomModal, setShowCustomModal] = useState(false);
  const [showCentralModal, setShowCentralModal] = useState(false);
  const [showNonContinuousModal, setShowNonContinuousModal] = useState(false);
  const [activeStarterPreset, setActiveStarterPreset] = useState<(typeof QUICK_PRESETS)[number] | null>(null);
  const [activeEditingBlock, setActiveEditingBlock] = useState<{
    blockName: string;
    roomCount: number;
    items: LoadItem[];
  } | null>(null);
  const [activeEditingShared, setActiveEditingShared] = useState<LoadItem | null>(null);
  const [activeEditingNonContinuous, setActiveEditingNonContinuous] = useState<LoadItem | null>(null);
  const [addedBanner, setAddedBanner] = useState<string | null>(null);
  const [clearCartConfirmOpen, setClearCartConfirmOpen] = useState(false);

  const saveItems = useCallback(
    (newItems: LoadItem[]) => {
      updateSurveyData(surveyId, "loads", newItems);
      triggerSave();
    },
    [surveyId, updateSurveyData, triggerSave]
  );

  const blockMap = new Map<string, { blockName: string; roomCount: number; items: LoadItem[] }>();
  const sharedItems: LoadItem[] = [];
  const nonContinuousItems: LoadItem[] = [];

  items.forEach((item) => {
    if (item.loadType === "shared") {
      sharedItems.push(item);
    } else if (item.loadType === "non-continuous") {
      nonContinuousItems.push(item);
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

  const handleAddBlock = (blockName: string, roomCount: number, appliances: DraftAppliance[]) => {
    const validRoomCount = typeof roomCount === "number" && !isNaN(roomCount) ? Math.max(0, Math.floor(roomCount)) : 0;
    const diversityFactor = validRoomCount >= 50 ? 0.7 : validRoomCount >= 20 ? 0.75 : validRoomCount >= 5 ? 0.85 : 1.0;
    const newItems: LoadItem[] = appliances.map((app, idx) => {
      const perRoom = typeof app.qtyPerRoom === "number" && !isNaN(app.qtyPerRoom) ? Math.max(0, Math.floor(app.qtyPerRoom)) : 0;
      return {
        id: `li-${Date.now()}-${idx}`,
        surveyId,
        category: app.category,
        equipmentName: `${blockName} (×${validRoomCount}): ${app.name}`,
        quantity: perRoom * validRoomCount,
        ratedKw: app.runningKw,
        peakKw: app.peakKw || Math.round(app.runningKw * 1.5 * 100) / 100,
        usageHours: 8,
        daysPerWeek: 7,
        isCritical: app.isCritical,
        utilizationFactor: 0.8,
        diversityFactor,
        loadType: "room",
      };
    });

    // If editing an existing block, filter out old items from that block first
    let baseItems = items;
    if (activeEditingBlock) {
      const oldIds = new Set(activeEditingBlock.items.map((i) => i.id));
      baseItems = items.filter((i) => !oldIds.has(i.id));
    }

    saveItems([...baseItems, ...newItems]);
    setShowCustomModal(false);
    setActiveStarterPreset(null);
    setActiveEditingBlock(null);
    setAddedBanner(
      activeEditingBlock
        ? `Updated "${blockName}" (${appliances.length} appliances, ${newItems.reduce((s, i) => s + i.quantity * i.ratedKw, 0).toFixed(1)} kW running)`
        : `Added ${roomCount} × "${blockName}" (${appliances.length} appliances, ${newItems.reduce((s, i) => s + i.quantity * i.ratedKw, 0).toFixed(1)} kW running) to Site Cart`
    );
  };

  const handleAddShared = (itemOrItems: LoadItem | LoadItem[]) => {
    const itemsToAdd = Array.isArray(itemOrItems) ? itemOrItems : [itemOrItems];
    let baseItems = items;
    if (activeEditingShared) {
      baseItems = items.filter((i) => i.id !== activeEditingShared.id);
    }
    const withSurveyId = itemsToAdd.map((it, idx) => ({
      ...it,
      id: it.id || `li-shared-${Date.now()}-${idx}`,
      surveyId,
    }));
    saveItems([...baseItems, ...withSurveyId]);
    setShowCentralModal(false);
    setActiveEditingShared(null);
    setAddedBanner(
      activeEditingShared
        ? `Updated central plant: "${itemsToAdd[0].equipmentName}" (${itemsToAdd[0].ratedKw} kW running)`
        : itemsToAdd.length === 1
        ? `Added central plant: "${itemsToAdd[0].equipmentName}" (${itemsToAdd[0].ratedKw} kW running) to Site Cart`
        : `Added ${itemsToAdd.length} central plant equipment items (${itemsToAdd.reduce((s, it) => s + (it.quantity || 1) * it.ratedKw, 0).toFixed(1)} kW) to Site Cart`
    );
  };

  const handleAddNonContinuous = (itemOrItems: LoadItem | LoadItem[]) => {
    const itemsToAdd = Array.isArray(itemOrItems) ? itemOrItems : [itemOrItems];
    let baseItems = items;
    if (activeEditingNonContinuous) {
      baseItems = items.filter((i) => i.id !== activeEditingNonContinuous.id);
    }
    const withSurveyId = itemsToAdd.map((it, idx) => ({
      ...it,
      id: it.id || `li-noncont-${Date.now()}-${idx}`,
      surveyId,
    }));
    saveItems([...baseItems, ...withSurveyId]);
    setShowNonContinuousModal(false);
    setActiveEditingNonContinuous(null);
    setAddedBanner(
      activeEditingNonContinuous
        ? `Updated non-continuous: "${itemsToAdd[0].equipmentName}" (${itemsToAdd[0].ratedKw} kW run · ${itemsToAdd[0].usageHours}h/day)`
        : itemsToAdd.length === 1
        ? `Added non-continuous: "${itemsToAdd[0].equipmentName}" (${itemsToAdd[0].ratedKw} kW run · ${itemsToAdd[0].usageHours}h/day) to Site Cart`
        : `Added ${itemsToAdd.length} non-continuous equipment items (${itemsToAdd.reduce((s, it) => s + (it.quantity || 1) * it.ratedKw, 0).toFixed(1)} kW) to Site Cart`
    );
  };

  const handleEditBlock = (block: { blockName: string; roomCount: number; items: LoadItem[] }) => {
    setActiveEditingBlock(block);
    setShowCustomModal(true);
  };

  const handleEditShared = (item: LoadItem) => {
    setActiveEditingShared(item);
    setShowCentralModal(true);
  };

  const handleEditNonContinuous = (item: LoadItem) => {
    setActiveEditingNonContinuous(item);
    setShowNonContinuousModal(true);
  };

  const handleRemoveBlock = (block: { blockName: string; roomCount: number; items: LoadItem[] }) => {
    const itemIdsToRemove = new Set(block.items.map((i) => i.id));
    saveItems(items.filter((i) => !itemIdsToRemove.has(i.id)));
    setAddedBanner(`Removed "${block.blockName}" from Site Cart`);
  };

  const handleUpdateBlockMultiplier = (
    block: { blockName: string; roomCount: number; items: LoadItem[] },
    newCount: number
  ) => {
    if (newCount < 1) return;
    const oldRatio = block.roomCount || 1;
    const newRatio = newCount;
    const newDiversity = newRatio >= 50 ? 0.7 : newRatio >= 20 ? 0.75 : newRatio >= 5 ? 0.85 : 1.0;

    const updatedItems = items.map((it) => {
      const isBelong = block.items.some((bItem) => bItem.id === it.id);
      if (!isBelong) return it;
      const cleanName = it.equipmentName?.replace(/^.+?\([×x]\d+\):\s*/, "") || it.equipmentName;
      const basePerRoomQty = oldRatio > 0 ? Math.max(0, Math.round(it.quantity / oldRatio)) : 0;
      return {
        ...it,
        equipmentName: `${block.blockName} (×${newRatio}): ${cleanName}`,
        quantity: basePerRoomQty * newRatio,
        diversityFactor: newDiversity,
      };
    });

    saveItems(updatedItems);
  };

  const handleClearCart = () => {
    saveItems([]);
    setClearCartConfirmOpen(false);
    setAddedBanner("Site cart cleared.");
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {showCustomModal && (
        <CustomRoomBuilderModal
          onClose={() => {
            setShowCustomModal(false);
            setActiveStarterPreset(null);
            setActiveEditingBlock(null);
          }}
          onAddBlock={handleAddBlock}
          initialPreset={activeStarterPreset}
          initialBlock={activeEditingBlock}
        />
      )}
      {showCentralModal && (
        <CentralPlantModal
          onClose={() => {
            setShowCentralModal(false);
            setActiveEditingShared(null);
          }}
          onAddShared={handleAddShared}
          initialItem={activeEditingShared}
        />
      )}
      {showNonContinuousModal && (
        <NonContinuousEquipmentModal
          onClose={() => {
            setShowNonContinuousModal(false);
            setActiveEditingNonContinuous(null);
          }}
          onAddNonContinuous={handleAddNonContinuous}
          initialItem={activeEditingNonContinuous}
        />
      )}

      <PageHeader
        iconName="loads"
        title="Load Inventory & Equipment Cart"
        description="Build room blocks with quick appliance badges, configure non-continuous equipment, and add central plant machinery."
        whyItMatters="Creating a granular load inventory distinguishes continuous loads from non-continuous intermittent surge loads, enabling precise sizing of battery inverter capacity (kW) and energy storage capacity (kWh)."
      />

      {addedBanner && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-xl text-xs text-emerald-800 dark:text-emerald-300 font-semibold flex items-center justify-between">
          <span>{addedBanner}</span>
          <button onClick={() => setAddedBanner(null)} className="text-emerald-500 hover:text-emerald-800 dark:hover:text-emerald-200 text-sm font-bold ml-3">✕</button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="text-xs font-bold text-slate-700 uppercase tracking-wider">Total Running Load</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">
            {stats.runningKw} <span className="text-xs font-medium text-slate-500">kW</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Sum of continuous equipment running draw</div>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="text-xs font-bold text-slate-700 uppercase tracking-wider">Est. Operating Peak</div>
          <div className="text-2xl font-bold text-amber-600 mt-1">
            {stats.operatingKw} <span className="text-xs font-medium text-slate-500">kW</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Diversified running load + initial starting jerk load</div>
        </div>

        <div className={`p-4 rounded-xl border shadow-xs transition-all ${
          peakCheck.isExceeded
            ? "border-amber-300 bg-amber-50/40"
            : "border-slate-200 bg-white"
        }`}>
          <div className="flex items-center justify-between">
            <div className={`text-xs font-bold uppercase tracking-wider ${
              peakCheck.isExceeded ? "text-amber-800" : "text-slate-700"
            }`}>
              Critical Backup Load
            </div>
            {peakCheck.isExceeded ? (
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-200 text-amber-900">
                ⚠️ Exceeds Bill Peak
              </span>
            ) : peakCheck.billPeakInfo.isAvailable && stats.criticalKw > 0 ? (
              <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                ✓ Within Bill Peak
              </span>
            ) : null}
          </div>
          <div className={`text-2xl font-bold mt-1 ${
            peakCheck.isExceeded ? "text-amber-700" : "text-rose-600"
          }`}>
            {stats.criticalKw} <span className="text-xs font-medium text-slate-500">kW</span>
          </div>
          <div className={`text-[11px] mt-1 ${
            peakCheck.isExceeded ? "text-amber-700 font-medium" : "text-slate-500"
          }`}>
            {peakCheck.isExceeded
              ? `Exceeds Bill Peak (${peakCheck.peakDemandKw} kW) by ${peakCheck.overshootKw} kW • Surge peak: ${stats.criticalSurgeKw} kW`
              : stats.criticalSurgeKw && stats.criticalSurgeKw > stats.criticalKw
                ? `Continuous active draw (${peakCheck.billPeakInfo.isAvailable ? `${peakCheck.ratioPercent}% of Bill Peak • ` : ""}Surge peak: ${stats.criticalSurgeKw} kW)`
                : "Continuous active draw for battery sizing"}
          </div>
        </div>
      </div>

      {/* Bill Peak Demand Over-Sizing Warning */}
      {peakCheck.isExceeded ? (
        <div className="p-4 rounded-xl border border-amber-300 bg-amber-50 text-amber-950 shadow-xs flex items-start gap-3">
          <div className="w-8 h-8 rounded-lg bg-amber-100 border border-amber-300 flex items-center justify-center shrink-0 mt-0.5 text-amber-700 font-bold text-base">
            ⚠️
          </div>
          <div className="flex-1 text-xs space-y-1">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="font-bold text-sm text-amber-900">
                Critical Inventory Load Exceeds Bill Peak Demand
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-200 text-amber-900 font-mono">
                +{peakCheck.overshootKw} kW Overshoot ({peakCheck.ratioPercent}% of Bill Peak)
              </span>
            </div>
            <p className="text-amber-800 leading-relaxed">
              Items marked as critical in site inventory total <strong>{stats.criticalKw} kW</strong>, which exceeds the facility's historical peak load (<strong>{peakCheck.peakDemandKw} kW</strong> from {peakCheck.billPeakInfo.sourceLabel}).
            </p>
            <p className="text-amber-700 text-[11px] leading-relaxed">
              Emergency circuits backed up during outages should be a subset of facility peak demand. Please review items with critical status (★) or equipment rated kW to ensure continuous backup requirements remain realistic.
            </p>
          </div>
        </div>
      ) : peakCheck.billPeakInfo.isAvailable && stats.criticalKw > 0 ? (
        <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/50 text-emerald-900 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
            <span>
              <strong>Bill Peak Sanity Check:</strong> Critical load ({stats.criticalKw} kW) is safely within recorded bill peak ({peakCheck.peakDemandKw} kW, {peakCheck.ratioPercent}% of {peakCheck.billPeakInfo.sourceLabel}).
            </span>
          </div>
          <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider px-2 py-0.5 bg-emerald-100 rounded-md">
            Plausible
          </span>
        </div>
      ) : null}

      {/* Action Hub */}
      <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
            Add Equipment to Site Cart
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Build repetitive room templates, add non-continuous duty equipment, or central plant machinery
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveStarterPreset(null);
              setShowCustomModal(true);
            }}
            className="text-xs font-bold px-3.5 py-2.5 rounded-xl bg-brand-navy hover:bg-brand-darkblue text-white transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
          >
            <AppIcon name="plus" className="w-3.5 h-3.5 text-white" />
            Build Room / Unit Template
          </button>
          <button
            type="button"
            onClick={() => setShowCentralModal(true)}
            className="text-xs font-bold px-3.5 py-2.5 rounded-xl border border-amber-300 text-amber-800 bg-amber-50 hover:bg-amber-100 transition-all flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <AppIcon name="plus" className="w-3.5 h-3.5 text-amber-600" />
            Central Plant Equipment
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveEditingNonContinuous(null);
              setShowNonContinuousModal(true);
            }}
            className="text-xs font-bold px-3.5 py-2.5 rounded-xl border border-purple-300 text-purple-800 bg-purple-50 hover:bg-purple-100 transition-all flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <AppIcon name="plus" className="w-3.5 h-3.5 text-purple-600" />
            Non-Continuous Equipment
          </button>
        </div>
      </div>

      {/* Added Site Equipment Cart */}
      <SectionCard
        title={`Added Site Equipment Cart (${cartBlocks.length + sharedItems.length + nonContinuousItems.length} blocks / ${items.length} items)`}
        description="Every configured block lives here. Adjust room multipliers or remove blocks anytime."
        action={
          items.length > 0 ? (
            <button
              type="button"
              onClick={() => setClearCartConfirmOpen(true)}
              className="text-xs font-semibold px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 bg-rose-50 hover:bg-rose-100 transition-colors"
            >
              Clear Cart
            </button>
          ) : undefined
        }
      >
        {items.length === 0 ? (
          <div className="text-center py-12 space-y-3">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center text-brand-brightblue shadow-xs">
              <AppIcon name="clipboard" className="w-6 h-6 text-brand-brightblue" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900">Site Equipment Cart is Empty</p>
              <p className="text-xs text-slate-600 mt-1 max-w-sm mx-auto">
                Click <strong>"+ Build Room / Unit Template"</strong> above to tap appliance badges and add repetitive blocks, add non-continuous loads, or central plant equipment.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveStarterPreset(null);
                setShowCustomModal(true);
              }}
              className="text-xs font-bold px-4 py-2.5 rounded-xl bg-brand-navy hover:bg-brand-darkblue text-white inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <AppIcon name="plus" className="w-4 h-4 text-white" />
              Build First Room Unit
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {cartBlocks.map((block, bIdx) => {
              const blockTotalKw = block.items.reduce((s, i) => s + i.quantity * i.ratedKw, 0);
              const blockCriticalKw = block.items
                .filter((i) => i.isCritical)
                .reduce((s, i) => s + i.quantity * i.ratedKw, 0);
              const singleRoomKw = block.roomCount > 0 ? blockTotalKw / block.roomCount : blockTotalKw;

              return (
                <div
                  key={bIdx}
                  className="p-4 rounded-xl border border-slate-200 bg-white space-y-3 shadow-xs"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div
                      className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer"
                      onClick={() => handleEditBlock(block)}
                      title="Click to edit room block & appliances"
                    >
                      <div className="p-2 rounded-xl bg-blue-50 text-brand-brightblue border border-blue-200 shrink-0 hover:scale-105 transition-transform shadow-2xs">
                        <AppIcon name="academic" className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-sm font-bold text-slate-900 truncate hover:text-brand-brightblue flex items-center gap-2">
                          <span>{block.blockName}</span>
                          <span className="text-[10px] font-semibold text-brand-brightblue bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200">
                            Edit ✏️
                          </span>
                        </h4>
                        <p className="text-xs text-slate-500">
                          {block.items.length} appliance types · {singleRoomKw.toFixed(2)} kW run/room
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      {block.roomCount > 1 && (
                        <div className="flex items-center gap-1.5 bg-slate-50 px-2 py-1 rounded-lg border border-slate-200">
                          <span className="text-[10px] font-bold text-slate-500 uppercase">Multiplier:</span>
                          <button
                            type="button"
                            onClick={() => handleUpdateBlockMultiplier(block, block.roomCount - 1)}
                            className="w-5 h-5 rounded bg-white border border-slate-300 text-xs font-bold flex items-center justify-center hover:bg-slate-100 shadow-2xs"
                          >
                            −
                          </button>
                          <span className="text-xs font-mono font-bold text-brand-brightblue px-1">
                            ×{block.roomCount}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleUpdateBlockMultiplier(block, block.roomCount + 1)}
                            className="w-5 h-5 rounded bg-white border border-slate-300 text-xs font-bold flex items-center justify-center hover:bg-slate-100 shadow-2xs"
                          >
                            +
                          </button>
                        </div>
                      )}

                      <div className="text-right">
                        <div className="text-sm font-mono font-bold text-brand-brightblue">
                          {blockTotalKw.toFixed(1)} kW
                        </div>
                        {blockCriticalKw > 0 && (
                          <div className="text-[10px] font-mono font-semibold text-rose-600">
                            {blockCriticalKw.toFixed(1)} kW crit
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemoveBlock(block)}
                        className="text-rose-500 hover:text-rose-700 p-1.5 rounded-lg hover:bg-rose-50 transition-colors"
                        title="Remove block"
                      >
                        ✕
                      </button>
                    </div>
                  </div>

                  <div
                    className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100 cursor-pointer"
                    onClick={() => handleEditBlock(block)}
                    title="Click to edit appliances"
                  >
                    {block.items.map((item) => (
                      <div
                        key={item.id}
                        className="px-2.5 py-1 rounded-md bg-slate-50 border border-slate-200 text-[11px] text-slate-700 flex items-center gap-1.5 hover:border-brand-brightblue/50 transition-colors"
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${item.isCritical ? "bg-rose-500" : "bg-slate-300"}`} />
                        <span className="font-semibold text-slate-900">
                          {item.equipmentName?.replace(/^.+?\([×x]\d+\):\s*/, "")}
                        </span>
                        <span className="text-slate-500 font-mono">
                          ({item.quantity} units · {(item.quantity * item.ratedKw).toFixed(1)} kW run)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}

            {/* Non-Continuous Equipment Section */}
            {nonContinuousItems.length > 0 && (
              <div className="p-4 rounded-xl border border-purple-200 bg-purple-50/30 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-purple-900 uppercase tracking-wider flex items-center gap-2">
                    <AppIcon name="clock" className="w-4 h-4 text-purple-600" />
                    Non-Continuous & Intermittent Equipment ({nonContinuousItems.length})
                  </h4>
                  <div className="flex items-center gap-2 text-xs font-mono">
                    <span className="font-bold text-purple-900">
                      {nonContinuousItems.reduce((s, i) => s + (i.quantity || 1) * i.ratedKw, 0).toFixed(1)} kW run
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="font-bold text-amber-600">
                      {nonContinuousItems.reduce((s, i) => s + (i.quantity || 1) * (i.peakKw || i.ratedKw), 0).toFixed(1)} kW peak
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  {nonContinuousItems.map((item) => (
                    <div
                      key={item.id}
                      className="p-3 bg-white rounded-xl border border-slate-200 flex items-center justify-between gap-2 shadow-xs hover:border-purple-400 transition-colors group cursor-pointer"
                      onClick={() => handleEditNonContinuous(item)}
                      title="Click to edit non-continuous equipment"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`w-2 h-2 rounded-full ${item.isCritical ? "bg-rose-500" : "bg-slate-300"}`} />
                        <AppIcon name={item.category} className="w-4 h-4 text-purple-600 shrink-0" />
                        <span className="text-xs font-bold text-slate-900 truncate group-hover:text-purple-700">
                          {item.equipmentName}
                        </span>
                        <span className="text-[10px] text-slate-500">
                          ({item.quantity} unit{item.quantity > 1 ? "s" : ""} · {item.usageHours}h/day)
                        </span>
                        <span className="text-[10px] font-semibold text-purple-700 opacity-0 group-hover:opacity-100 transition-opacity">
                          Edit ✏️
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0 text-xs font-mono">
                        <span className="font-bold text-purple-700">
                          {((item.quantity || 1) * item.ratedKw).toFixed(1)} kW run
                        </span>
                        <span className="text-[11px] text-amber-600 font-semibold">
                          ({((item.quantity || 1) * (item.peakKw || item.ratedKw)).toFixed(1)} kW peak)
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            saveItems(items.filter((i) => i.id !== item.id));
                          }}
                          className="text-rose-500 hover:text-rose-700 p-1 rounded hover:bg-rose-50"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Central / Shared Plant Section */}
            {sharedItems.length > 0 && (
              <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/30 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-amber-800 uppercase tracking-wider flex items-center gap-2">
                    <AppIcon name="building" className="w-4 h-4 text-amber-600" />
                    Central / Shared Plant Equipment ({sharedItems.length})
                  </h4>
                  <span className="text-xs font-mono font-bold text-amber-800">
                    {sharedItems.reduce((s, i) => s + i.quantity * i.ratedKw, 0).toFixed(1)} kW total
                  </span>
                </div>

                <div className="space-y-2">
                  {sharedItems.map((item) => (
                    <div
                      key={item.id}
                      className="p-3 bg-white rounded-xl border border-slate-200 flex items-center justify-between gap-2 shadow-xs hover:border-amber-400 transition-colors group cursor-pointer"
                      onClick={() => handleEditShared(item)}
                      title="Click to edit central plant equipment"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`w-2 h-2 rounded-full ${item.isCritical ? "bg-rose-500" : "bg-slate-300"}`} />
                        <AppIcon name={item.category} className="w-4 h-4 text-amber-600 shrink-0" />
                        <span className="text-xs font-bold text-slate-900 truncate group-hover:text-amber-700">
                          {item.equipmentName}
                        </span>
                        <span className="text-[10px] text-slate-500">
                          ({item.quantity} unit · {item.usageHours}h/day)
                        </span>
                        <span className="text-[10px] font-semibold text-amber-700 opacity-0 group-hover:opacity-100 transition-opacity">
                          Edit ✏️
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0 text-xs font-mono">
                        <span className="font-bold text-brand-brightblue">
                          {(item.quantity * item.ratedKw).toFixed(1)} kW
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            saveItems(items.filter((i) => i.id !== item.id));
                          }}
                          className="text-rose-500 hover:text-rose-700 p-1 rounded hover:bg-rose-50"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </SectionCard>

      <ConfirmationModal
        isOpen={clearCartConfirmOpen}
        title="Clear Site Cart"
        message="Are you sure you want to clear all added room units and plant equipment from the site cart? This action cannot be undone."
        confirmText="Clear Cart"
        confirmVariant="danger"
        onConfirm={handleClearCart}
        onCancel={() => setClearCartConfirmOpen(false)}
      />
    </div>
  );
}
