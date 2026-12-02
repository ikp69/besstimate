/**
 * Monthly Insights Table Component
 * Displays detailed month-by-month bill analysis with calculated fields
 */

import React from "react";
import { type MonthlyBillRecord } from "@/lib/shared/bill-analyzer";

interface MonthlyInsightsTableProps {
  bills: MonthlyBillRecord[];
  contractDemandKva: number;
}

export function MonthlyInsightsTable({ bills, contractDemandKva }: MonthlyInsightsTableProps) {
  if (bills.length === 0) return null;

  // Calculate totals and averages
  const totals = bills.reduce(
    (acc, bill) => ({
      periodDays: acc.periodDays + (bill.periodDays || 30),
      kwhConsumed: acc.kwhConsumed + (bill.kwhConsumed || 0),
      billAmount: acc.billAmount + (bill.billAmount || 0),
    }),
    { periodDays: 0, kwhConsumed: 0, billAmount: 0 }
  );

  const avgBlendedRate = totals.kwhConsumed > 0 ? (totals.billAmount / totals.kwhConsumed).toFixed(2) : "0.00";

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
      <div>
        <h3 className="text-sm font-bold text-slate-900 mb-1">📊 Month-on-Month Charges & Consumption</h3>
        <p className="text-xs text-slate-500">All figures are formula-linked to 'Bill Data'. Each bill covers the previous month's consumption.</p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-[11px] border-collapse">
          <thead>
            <tr className="border-b-2 border-slate-300 bg-slate-900 text-white">
              <th className="py-2.5 px-3 font-bold">Consumption month</th>
              <th className="py-2.5 px-3 font-bold">Bill month</th>
              <th className="py-2.5 px-3 font-bold text-right">Days</th>
              <th className="py-2.5 px-3 font-bold text-right">Billed units<br/>(kVAh)</th>
              <th className="py-2.5 px-3 font-bold text-right">Energy (kWh)</th>
              <th className="py-2.5 px-3 font-bold text-right">Avg daily<br/>(kVAh)</th>
              <th className="py-2.5 px-3 font-bold text-right">Avg daily<br/>(kWh)</th>
              <th className="py-2.5 px-3 font-bold text-right">Current bill (₹)</th>
              <th className="py-2.5 px-3 font-bold text-right">Effective<br/>₹/kVAh</th>
              <th className="py-2.5 px-3 font-bold text-right">kWh ÷ kVAh<br/>(approx. PF)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 font-mono">
            {bills.map((bill, idx) => {
              const days = bill.periodDays || 30;
              const kvah = bill.kvahConsumed || bill.kwhConsumed || 0;
              const kwh = bill.kwhConsumed || 0;
              const avgDailyKvah = (kvah / days).toFixed(1);
              const avgDailyKwh = (kwh / days).toFixed(1);
              const effectiveRate = kvah > 0 ? (bill.billAmount / kvah).toFixed(2) : "0.00";
              const approxPf = kvah > 0 ? (kwh / kvah).toFixed(2) : "0.00";

              // Parse month to get previous month for consumption column
              const billDate = new Date(bill.month + "-01");
              const consumptionDate = new Date(billDate);
              consumptionDate.setMonth(consumptionDate.getMonth() - 1);
              const consumptionMonth = consumptionDate.toISOString().slice(0, 7);

              return (
                <tr key={idx} className="hover:bg-slate-50 transition-colors">
                  <td className="py-2 px-3 font-sans text-slate-900">{consumptionMonth}</td>
                  <td className="py-2 px-3 font-sans text-slate-900 font-semibold">{bill.month}</td>
                  <td className="py-2 px-3 text-right text-slate-700">{days.toFixed(1)}</td>
                  <td className="py-2 px-3 text-right text-slate-900 font-bold">{kvah.toLocaleString()}</td>
                  <td className="py-2 px-3 text-right text-blue-700 font-bold">{kwh.toLocaleString()}</td>
                  <td className="py-2 px-3 text-right text-slate-700">{avgDailyKvah}</td>
                  <td className="py-2 px-3 text-right text-slate-700">{avgDailyKwh}</td>
                  <td className="py-2 px-3 text-right text-emerald-700 font-bold">
                    {bill.billAmount.toLocaleString('en-IN')}
                  </td>
                  <td className="py-2 px-3 text-right text-slate-700">{effectiveRate}</td>
                  <td className="py-2 px-3 text-right text-amber-700 font-bold">{approxPf}</td>
                </tr>
              );
            })}
            {/* Totals Row */}
            <tr className="bg-slate-100 font-bold border-t-2 border-slate-300">
              <td className="py-2 px-3 font-sans text-slate-900" colSpan={2}>Total / average</td>
              <td className="py-2 px-3 text-right text-slate-900">{totals.periodDays.toFixed(1)}</td>
              <td className="py-2 px-3 text-right text-slate-900">
                {totals.kwhConsumed.toLocaleString()}
              </td>
              <td className="py-2 px-3 text-right text-blue-900">
                {totals.kwhConsumed.toLocaleString()}
              </td>
              <td className="py-2 px-3 text-right"></td>
              <td className="py-2 px-3 text-right"></td>
              <td className="py-2 px-3 text-right text-emerald-800">
                {totals.billAmount.toLocaleString('en-IN')}
              </td>
              <td className="py-2 px-3 text-right text-slate-900">{avgBlendedRate}</td>
              <td className="py-2 px-3 text-right"></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
