// ============================================================
// Authoritative Load & Reading Calculation Helpers
// Shared across summary, load-inventory, and report pages
// ============================================================
import type { LoadItem, MeterReading } from "../types";

export interface LoadStatsResult {
  connectedKw: number;
  runningKw: number;
  operatingKw: number;
  criticalKw: number;
  criticalSurgeKw: number;
  totalPeakKw: number;
}

export function computeLoadStats(items: LoadItem[]): LoadStatsResult {
  if (!items || !Array.isArray(items) || items.length === 0) {
    return { connectedKw: 0, runningKw: 0, operatingKw: 0, criticalKw: 0, criticalSurgeKw: 0, totalPeakKw: 0 };
  }
  const runningKw = items.reduce((sum, i) => sum + (i.quantity || 0) * (i.ratedKw || 0), 0);

  // Diversified steady running load
  const diversifiedRunningKw = items.reduce(
    (sum, i) => sum + (i.quantity || 0) * (i.ratedKw || 0) * (i.utilizationFactor || 0.8) * (i.diversityFactor || 0.8),
    0
  );

  // Initial jerk / inrush load from motor/compressor starting (difference between peak and running)
  const initialJerkKw = items.reduce((sum, i) => {
    const peak = i.peakKw || i.ratedKw || 0;
    const jerk = Math.max(0, peak - (i.ratedKw || 0));
    return sum + (i.quantity || 0) * jerk * 0.35;
  }, 0);

  // Operating peak combines diversified running load and coincident starting jerk
  const operatingKw = diversifiedRunningKw + initialJerkKw;

  // Continuous active critical draw (rated power * utilization) for BESS sizing
  const criticalKw = items
    .filter((i) => i.isCritical)
    .reduce((sum, i) => sum + (i.quantity || 0) * (i.ratedKw || 0) * (i.utilizationFactor ?? 1.0), 0);

  // Motor inrush / starting jerk peak of critical equipment
  const criticalSurgeKw = items
    .filter((i) => i.isCritical)
    .reduce(
      (sum, i) =>
        sum + (i.quantity || 0) * (i.peakKw || i.ratedKw || 0) * (i.utilizationFactor || 1) * (i.diversityFactor || 1),
      0
    );

  const totalPeakKw = items.reduce(
    (sum, i) => sum + (i.quantity || 0) * (i.peakKw || i.ratedKw || 0),
    0
  );

  return {
    connectedKw: Math.round(runningKw * 10) / 10,
    runningKw: Math.round(runningKw * 10) / 10,
    operatingKw: Math.round(operatingKw * 10) / 10,
    criticalKw: Math.round(criticalKw * 10) / 10,
    criticalSurgeKw: Math.round(criticalSurgeKw * 10) / 10,
    totalPeakKw: Math.round(totalPeakKw * 10) / 10,
  };
}

export interface ReadingStatsResult {
  avg: number;
  peak: number;
  baseLoad: number;
  loadFactor: number;
}

export function computeReadingStats(readings: MeterReading[]): ReadingStatsResult {
  if (!readings || !Array.isArray(readings) || readings.length === 0) {
    return { avg: 0, peak: 0, baseLoad: 0, loadFactor: 0 };
  }
  const kws = readings.filter((r) => r && r.kw != null).map((r) => r.kw!);
  if (kws.length === 0) return { avg: 0, peak: 0, baseLoad: 0, loadFactor: 0 };
  const avg = kws.reduce((a, b) => a + b, 0) / kws.length;
  const peak = Math.max(...kws);
  const baseLoad = Math.min(...kws);
  const loadFactor = peak > 0 ? avg / peak : 0;

  return {
    avg: Math.round(avg * 10) / 10,
    peak: Math.round(peak * 10) / 10,
    baseLoad: Math.round(baseLoad * 10) / 10,
    loadFactor: Math.round(loadFactor * 100) / 100,
  };
}
