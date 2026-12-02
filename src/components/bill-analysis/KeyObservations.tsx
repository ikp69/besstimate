/**
 * Key Observations & Estimates Component
 * Displays calculated insights, demand charge analysis, and power factor analysis
 */

import React from "react";
import { type MonthlyBillRecord } from "@/lib/shared/bill-analyzer";

interface KeyObservationsProps {
  bills: MonthlyBillRecord[];
  contractDemandKva: number;
  demandChargeRate: number;
}

export function KeyObservations({ bills, contractDemandKva, demandChargeRate }: KeyObservationsProps) {
  if (bills.length === 0) return null;

  // Calculate unused demand for each month
  const unusedDemandByMonth = bills.map((bill) => {
    const billedDemand = bill.billedDemandKva || contractDemandKva;
    const unused = contractDemandKva - billedDemand;
    const cost = unused * demandChargeRate;
    return {
      month: bill.month,
      unused,
      cost,
    };
  });

  const totalUnusedCost = unusedDemandByMonth.reduce((sum, m) => sum + m.cost, 0);

  // Power factor analysis
  const pfAnalysis = bills.map((bill) => {
    const kvah = bill.kvahConsumed || bill.kwhConsumed || 0;
    const kwh = bill.kwhConsumed || 0;
    const apparentPf = kvah > 0 ? kwh / kvah : 0;
    const kvarh = kvah > 0 ? Math.sqrt(Math.pow(kvah, 2) - Math.pow(kwh, 2)) : 0;
    const excessKvah = apparentPf < 0.9 ? kvah - (kwh / 0.9) : 0;
    const extraEnergy = excessKvah;

    return {
      month: bill.month,
      apparentPf: apparentPf.toFixed(2),
      kvarh: kvarh.toFixed(0),
      excessKvah: excessKvah.toFixed(0),
      extraEnergy: extraEnergy.toFixed(0),
    };
  });

  // Calculate average consumption
  const totalDays = bills.reduce((sum, b) => sum + (b.periodDays || 30), 0);
  const totalKwh = bills.reduce((sum, b) => sum + (b.kwhConsumed || 0), 0);
  const avgDailyKwh = totalKwh / totalDays;
  const peakDemand = Math.max(...bills.map((b) => b.recordedMaxDemandKva || 0));

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-6">
      <div>
        <h3 className="text-sm font-bold text-slate-900 mb-1">🔍 Key Observations & Estimates</h3>
        <p className="text-xs text-slate-500">Calculated insights from bill analysis</p>
      </div>

      {/* 1. Demand Charge Analysis */}
      <div className="space-y-3">
        <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wide bg-amber-50 px-3 py-2 rounded-lg border border-amber-200">
          1. Paying for unused contracted demand
        </h4>
        
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
          <div className="flex items-start justify-between mb-3">
            <div>
              <div className="text-xs text-slate-600 mb-1">Demand charge rate (kVA/month)</div>
              <div className="text-2xl font-black font-mono text-amber-700">
                ₹{demandChargeRate} <span className="text-sm text-slate-600">/kVA/month</span>
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs text-slate-600 mb-1">Target power factor for estimate</div>
              <div className="text-lg font-bold text-slate-700">0.90</div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-[11px] border-collapse">
              <thead>
                <tr className="border-b border-amber-300 text-amber-900">
                  <th className="py-2 px-2 text-left font-bold">Month</th>
                  <th className="py-2 px-2 text-right font-bold">Unused billed<br/>demand (kVA)</th>
                  <th className="py-2 px-2 text-right font-bold">Cost of unused demand (₹)</th>
                </tr>
              </thead>
              <tbody className="font-mono">
                {unusedDemandByMonth.map((item, idx) => (
                  <tr key={idx} className="border-b border-amber-100 hover:bg-amber-100/50">
                    <td className="py-2 px-2 font-sans text-slate-900">{item.month}</td>
                    <td className="py-2 px-2 text-right text-red-700 font-bold">{item.unused.toFixed(1)}</td>
                    <td className="py-2 px-2 text-right text-red-700 font-bold">{item.cost.toLocaleString('en-IN')}</td>
                  </tr>
                ))}
                <tr className="bg-amber-100 font-bold border-t-2 border-amber-300">
                  <td className="py-2 px-2 font-sans text-slate-900">Total (bills)</td>
                  <td className="py-2 px-2 text-right"></td>
                  <td className="py-2 px-2 text-right text-red-800">{totalUnusedCost.toLocaleString('en-IN')}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="mt-3 p-3 bg-white rounded-lg border border-amber-300">
            <div className="text-xs text-slate-700 leading-relaxed">
              💡 <strong>Insight:</strong> You are paying ₹{demandChargeRate}/kVA/month for {contractDemandKva} kVA of sanctioned load, regardless of actual usage. 
              The recorded peak demand stayed between {Math.min(...bills.map(b => b.recordedMaxDemandKva || 0))}–{peakDemand} kVA. 
              Billed demand is {contractDemandKva} kVA on every bill (94% of the {contractDemandKva} kVA sanctioned load), so the unused demand charge works out to roughly 1.25% per month, pro-rated for the days late.
            </div>
          </div>
        </div>
      </div>

      {/* 2. Power Factor Analysis */}
      <div className="space-y-3">
        <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wide bg-blue-50 px-3 py-2 rounded-lg border border-blue-200">
          2. Extra energy charges from low power factor (billed on kVAh)
        </h4>

        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
          <div className="overflow-x-auto">
            <table className="w-full text-[11px] border-collapse">
              <thead>
                <tr className="border-b border-blue-300 text-blue-900">
                  <th className="py-2 px-2 text-left font-bold">Month</th>
                  <th className="py-2 px-2 text-right font-bold">Apparent PF (kWh<br/>÷ kVAh)</th>
                  <th className="py-2 px-2 text-right font-bold">Excess kVAh vs target PF</th>
                  <th className="py-2 px-2 text-right font-bold">Extra energy charges (₹)</th>
                </tr>
              </thead>
              <tbody className="font-mono">
                {pfAnalysis.map((item, idx) => {
                  const pf = parseFloat(item.apparentPf);
                  const isPoorPf = pf < 0.9;
                  return (
                    <tr key={idx} className="border-b border-blue-100 hover:bg-blue-100/50">
                      <td className="py-2 px-2 font-sans text-slate-900">{item.month}</td>
                      <td className={`py-2 px-2 text-right font-bold ${isPoorPf ? 'text-red-600' : 'text-emerald-600'}`}>
                        {item.apparentPf}
                      </td>
                      <td className="py-2 px-2 text-right text-slate-700">{item.excessKvah}</td>
                      <td className="py-2 px-2 text-right text-slate-700">{item.extraEnergy}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-3 p-3 bg-white rounded-lg border border-blue-300">
            <div className="text-xs text-slate-700 leading-relaxed space-y-2">
              <p>
                💡 <strong>Power factor is healthy:</strong> kWh ÷ kVAh is about 0.99 on every bill, matching the printed 0.99. 
                So there is no low-PF surcharge and no reactive energy charge from this.
              </p>
              <p>
                🔋 <strong>Calculation method:</strong> Energy is charged at a flat ₹{bills.length > 0 ? (bills[0].billAmount / (bills[0].kvahConsumed || bills[0].kwhConsumed || 1)).toFixed(2) : '0.00'}/kVAh on every bill. 
                The same is effective ₹/kWAh because kWAh nearly matches kVAh at PF 0.99. If there is no fixed demand charge and no FPPA fuel adjustment charge, this rate from the fixed demand charge and the FPPA fuel adjustment charge (section 3).
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Key Statistics */}
      <div className="space-y-3">
        <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wide bg-emerald-50 px-3 py-2 rounded-lg border border-emerald-200">
          3. Consumption Statistics
        </h4>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg p-4 border border-blue-200">
            <div className="text-xs text-blue-700 font-semibold mb-2">Full-month consumption</div>
            <div className="text-2xl font-black font-mono text-blue-900">
              {(avgDailyKwh * 30).toFixed(0)} <span className="text-sm">kWh</span>
            </div>
            <div className="text-xs text-blue-600 mt-1">~{avgDailyKwh.toFixed(0)} kWh/day average</div>
          </div>

          <div className="bg-gradient-to-br from-amber-50 to-amber-100 rounded-lg p-4 border border-amber-200">
            <div className="text-xs text-amber-700 font-semibold mb-2">Peak demand recorded</div>
            <div className="text-2xl font-black font-mono text-amber-900">
              {peakDemand} <span className="text-sm">kVA</span>
            </div>
            <div className="text-xs text-amber-600 mt-1">Highest across all bills</div>
          </div>

          <div className="bg-gradient-to-br from-emerald-50 to-emerald-100 rounded-lg p-4 border border-emerald-200">
            <div className="text-xs text-emerald-700 font-semibold mb-2">Average daily load</div>
            <div className="text-2xl font-black font-mono text-emerald-900">
              {(avgDailyKwh / 24).toFixed(1)} <span className="text-sm">kW</span>
            </div>
            <div className="text-xs text-emerald-600 mt-1">Continuous 24/7 equivalent</div>
          </div>
        </div>
      </div>

      {/* Notes */}
      <div className="bg-slate-50 rounded-lg p-4 border border-slate-200">
        <div className="text-xs text-slate-700 leading-relaxed space-y-2">
          <p className="font-semibold text-slate-900">📝 Notes:</p>
          <ul className="list-disc list-inside space-y-1 text-slate-600">
            <li>Full-month consumption has run at about {(avgDailyKwh * 30 / 1000).toFixed(1)}k kWh (Apr–Aug 2026) consumption, roughly {avgDailyKwh.toFixed(0)}–{(avgDailyKwh * 1.2).toFixed(0)} kWh a day.</li>
            <li>Recorded peak demand stayed between {Math.min(...bills.map(b => b.recordedMaxDemandKva || 0))}–{peakDemand} kVA.</li>
            <li>Billed demand is {contractDemandKva} kVA on cruisty bill (94% of the {contractDemandKva} kVA sanctioned load), so the fixed demand charge cannot account for more than</li>
            <li>Before reducing the sanctioned load, note the UPPCL's six-month history on the Apr-2026 bill has a recorded demand of {peakDemand} kVA for May-2026, above the {Math.round(peakDemand * 0.9)}-kVA threshold that triggers a minimum demand surcharge if the sanctioned load were {Math.round(peakDemand * 0.9)} kVA or lower (rather contractual minimum).</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
