import type { TariffConfig } from "@/lib/types";
import type { StateTariffDefinition, TariffPreset, SeasonalTodWindow } from "./types";
import { UTTAR_PRADESH_TARIFFS } from "./states/uttar-pradesh";
import { MAHARASHTRA_TARIFFS } from "./states/maharashtra";
import { GUJARAT_TARIFFS } from "./states/gujarat";
import { KARNATAKA_TARIFFS } from "./states/karnataka";
import { TAMIL_NADU_TARIFFS } from "./states/tamil-nadu";
import { DELHI_TARIFFS } from "./states/delhi";

export * from "./types";

/**
 * Global Registry of State Tariff Definitions
 * To add a new Indian state, simply create a state definition file in `./states/`
 * and register it here.
 */
export const STATE_TARIFF_REGISTRY: Record<string, StateTariffDefinition> = {
  "uttar-pradesh": UTTAR_PRADESH_TARIFFS,
  maharashtra: MAHARASHTRA_TARIFFS,
  gujarat: GUJARAT_TARIFFS,
  karnataka: KARNATAKA_TARIFFS,
  "tamil-nadu": TAMIL_NADU_TARIFFS,
  delhi: DELHI_TARIFFS,
};

/**
 * Register a new state tariff definition at runtime.
 * Allows adding more state profiles dynamically as new tariff orders arrive.
 */
export function registerStateTariff(definition: StateTariffDefinition): void {
  STATE_TARIFF_REGISTRY[definition.stateId] = definition;
}

/**
 * Returns a list of all registered states with summary metadata.
 */
export function getAllStates(): Array<{
  stateId: string;
  stateName: string;
  commission: string;
  effectiveYear: string;
  presetCount: number;
}> {
  return Object.values(STATE_TARIFF_REGISTRY).map((s) => ({
    stateId: s.stateId,
    stateName: s.stateName,
    commission: s.regulatoryCommission,
    effectiveYear: s.effectiveYear,
    presetCount: s.presets.length,
  }));
}

/**
 * Get tariff definition for a specific state.
 */
export function getStateTariffs(stateId: string): StateTariffDefinition | undefined {
  return STATE_TARIFF_REGISTRY[stateId];
}

/**
 * Look up a specific tariff preset across all states.
 */
export function getTariffPreset(presetId: string): TariffPreset | undefined {
  for (const state of Object.values(STATE_TARIFF_REGISTRY)) {
    const found = state.presets.find((p) => p.id === presetId);
    if (found) return found;
  }
  return undefined;
}

/**
 * Get all presets flattened across all states.
 */
export function getAllPresets(): TariffPreset[] {
  return Object.values(STATE_TARIFF_REGISTRY).flatMap((s) => s.presets);
}

/**
 * Compute the Time-of-Day (ToD) arbitrage spread for a preset.
 */
export function calculateTodArbitrageSpread(
  preset: TariffPreset,
  seasonName?: string
): {
  offPeakRate: number;
  peakRate: number;
  deltaPerKwh: number;
  spreadPct: number;
} {
  const base = preset.energyCharge;
  if (!preset.todApplicable || preset.defaultTodSlabs.length === 0) {
    return { offPeakRate: base, peakRate: base, deltaPerKwh: 0, spreadPct: 0 };
  }

  const selectedSeason: SeasonalTodWindow | undefined = seasonName
    ? preset.seasonalWindows.find((w) => w.seasonName === seasonName)
    : preset.seasonalWindows.find((w) => w.seasonName === preset.defaultSeason) || preset.seasonalWindows[0];

  const slabs = selectedSeason?.slabs && selectedSeason.slabs.length > 0 ? selectedSeason.slabs : preset.defaultTodSlabs;

  const rates = slabs.map((s) => Number(s.ratePerKwh)).filter((r) => !isNaN(r) && r > 0);
  if (rates.length === 0) {
    return { offPeakRate: base, peakRate: base, deltaPerKwh: 0, spreadPct: 0 };
  }

  const minRate = Math.min(...rates);
  const maxRate = Math.max(...rates);
  const delta = Math.round((maxRate - minRate) * 100) / 100;
  const spreadPct = minRate > 0 ? Math.round(((maxRate - minRate) / minRate) * 100) : 0;

  return {
    offPeakRate: minRate,
    peakRate: maxRate,
    deltaPerKwh: delta,
    spreadPct,
  };
}

/**
 * Convert a State Tariff Preset into a BESStimate `TariffConfig` object.
 * Ready for direct injection into survey state or scenario models.
 */
export function convertPresetToTariffConfig(
  preset: TariffPreset,
  existingConfig?: Partial<TariffConfig>,
  seasonName?: string
): Partial<TariffConfig> {
  const selectedSeason: SeasonalTodWindow | undefined = seasonName
    ? preset.seasonalWindows.find((w) => w.seasonName === seasonName)
    : preset.seasonalWindows.find((w) => w.seasonName === preset.defaultSeason) || preset.seasonalWindows[0];

  const slabsToApply =
    selectedSeason?.slabs && selectedSeason.slabs.length > 0
      ? selectedSeason.slabs
      : preset.defaultTodSlabs;

  return {
    ...existingConfig,
    energyChargePerKwh: preset.energyCharge,
    demandChargePerKvaMonth: preset.fixedDemandCharge,
    todEnabled: preset.todApplicable,
    todSlabs: slabsToApply,
    tariffCategory: `${preset.categoryCode} — ${preset.title}`,
    // Optional metadata extensions
    state: preset.stateId,
    discom: preset.discomName,
    presetId: preset.id,
    billingBasis: preset.billingBasis,
    excessDemandSurchargePerKva: preset.excessDemandPenaltyRate || 750,
  };
}
