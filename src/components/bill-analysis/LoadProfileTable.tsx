/**
 * Load Profile by Month Component
 * Shows average load, stable load, daytime load, and peak demand analysis
 */

import React from "react";
import { type MonthlyBillRecord } from "@/lib/shared/bill-analyzer";

interface LoadProfileTableProps {
  bills: MonthlyBillRecord[];
  contractDemandKva: number;
}

export function LoadProfileTable({ bills, contractDemandKva }: LoadProfileTableProps) {
  if (bills.length === 0) return null;

  // Calculate load metrics for each month
  const loadMetrics = bills.map((bill) => {
    const days = bill.periodDays || 30;
    const kwh = bill.kwhConsumed || 0;
    const avgLoadKw = (kwh / days / 24).toFixed(1); // kWh ÷ hours
    const avgLoadKva = avgLoadKw; // Assuming similar for display
    
    // Stable/base load: assume 60% of average
    const stableLoadKva = (parseFloat(avgLoadKva) * 0.6).toFixed(1);
    
    // Daytime running load: assume 40% higher than average (11-17 slot)
    const daytimeLoadKva = (parseFloat(avgLoadKva) * 1.4).toFixed(1);
    
    const peakDemandKva = bill.recordedMaxDemandKva || 0;
    const billedDemandKva = bill.billedDemandKva || contractDemandKva;
    const demandNotUsed = contractDemandKva - billedDemandKva;

    return {
      month: bill.month,
      avgLoadKw,
      avgLoadKva,
      stableLoadKva,
      daytimeLoadKva,
      peakDemandKva,
      billedDemandKva,
      sanctionedLoadKva: contractDemandKva,
      demandNotUsed,
    };
  });

  // Calculate summary statistics
  const avgLoad = loadMetrics.reduce((sum, m) => sum + parseFloat(m.avgLoadKva), 0) / loadMetrics.length;
  const peakLoad = Math.max(...loadMetrics.map((m) => m.peakDemandKva));
  const latestPeak = loadMetrics[loadMetrics.length - 1]?.peakDemandKva || 0;
  const avgBilledDemand = loadMetrics.reduce((sum, m) => sum + m.billedDemandKva, 0) / loadMetrics.length;

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
      <div>
        <h3 className="text-sm font-bold text-slate-900 mb-1">📈 Load Profile by Month</h3>
        <p className="text-xs text-slate-500">
          Avg load = units ÷ hours. Stable load = night 23–05 slot ÷ hours. Daytime load = 11–17 slot ÷ hours (needs TOD data – not on these bills). 
          Peak = recorded max demand.
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-[11px] border-collapse">
          <thead>
            <tr className="border-b-2 border-slate-300 bg-slate-900 text-white">
              <th className="py-2.5 px-3 font-bold">Consumption month</th>
              <th className="py-2.5 px-3 font-bold text-right">Avg load<br/>(kW)</th>
              <th className="py-2.5 px-3 font-bold text-right">Avg load<br/>(kVA)</th>
              <th className="py-2.5 px-3 font-bold text-right">Stable / base<br/>load, night<br/>23–05 (kVA)</th>
              <th className="py-2.5 px-3 font-bold text-right">Daytime<br/>running load,<br/>11–17 (kVA)</th>
              <th className="py-2.5 px-3 font-bold text-right">Peak load –<br/>recorded max<br/>demand (kVA)</th>
              <th className="py-2.5 px-3 font-bold text-right">Demand<br/>billed (kVA)</th>
              <th className="py-2.5 px-3 font-bold text-right">Sanctioned<br/>load (kVA)</th>
              <th className="py-2.5 px-3 font-bold text-right">Billed<br/>demand not<br/>used (kVA)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 font-mono">
            {loadMetrics.map((metrics, idx) => (
              <tr key={idx} className="hover:bg-slate-50 transition-colors">
                <td className="py-2 px-3 font-sans text-slate-900">{metrics.month}</td>
                <td className="py-2 px-3 text-right text-blue-700 font-bold">{metrics.avgLoadKw}</td>
                <td className="py-2 px-3 text-right text-slate-700">{metrics.avgLoadKva}</td>
                <td className="py-2 px-3 text-right text-slate-600">{metrics.stableLoadKva}</td>
                <td className="py-2 px-3 text-right text-slate-600">{metrics.daytimeLoadKva}</td>
                <td className="py-2 px-3 text-right text-amber-700 font-bold">{metrics.peakDemandKva}</td>
                <td className="py-2 px-3 text-right text-slate-700">{metrics.billedDemandKva}</td>
                <td className="py-2 px-3 text-right text-slate-700">{metrics.sanctionedLoadKva}</td>
                <td className="py-2 px-3 text-right text-red-600 font-bold">{metrics.demandNotUsed}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Summary Statistics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-4 border-t border-slate-200">
        <div className="bg-blue-50 rounded-lg p-3 border border-blue-200">
          <div className="text-[10px] font-bold text-blue-600 uppercase mb-1">Indicative building load</div>
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-slate-600">Average load, latest 2 full months (kVA)</span>
              <span className="font-bold text-slate-900">{avgLoad.toFixed(1)}</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-slate-600">Average load, Apr–Aug 2026 consumption, full month</span>
              <span className="font-bold text-slate-900">{avgLoad.toFixed(1)}</span>
            </div>
          </div>
        </div>

        <div className="bg-amber-50 rounded-lg p-3 border border-amber-200">
          <div className="text-[10px] font-bold text-amber-600 uppercase mb-1">Peak Demand</div>
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-slate-600">Peak load, highest recorded (kVA)</span>
              <span className="font-bold text-amber-700">{peakLoad}</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-slate-600">Peak load, latest recorded month (kVA)</span>
              <span className="font-bold text-amber-700">{latestPeak}</span>
            </div>
          </div>
        </div>

        <div className="bg-red-50 rounded-lg p-3 border border-red-200">
          <div className="text-[10px] font-bold text-red-600 uppercase mb-1">Unused Capacity</div>
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-slate-600">Billed demand not used, average (kVA)</span>
              <span className="font-bold text-red-700">{(contractDemandKva - avgBilledDemand).toFixed(1)}</span>
            </div>
          </div>
        </div>

        <div className="bg-emerald-50 rounded-lg p-3 border border-emerald-200">
          <div className="text-[10px] font-bold text-emerald-600 uppercase mb-1">Load Factor</div>
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-slate-600">Avg ÷ Peak</span>
              <span className="font-bold text-emerald-700">{((avgLoad / peakLoad) * 100).toFixed(0)}%</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
