// ============================================================
// PDF and Excel/CSV Export Utilities
// ============================================================

import type { Survey, ViabilityResult, SizingOption } from "./types";

export function exportSurveyToCSV(
  survey: Survey,
  viability: ViabilityResult,
  sizing: SizingOption[],
  selectedOptionType: string = "recommended"
) {
  const headers = ["Institution Name", "Campus", "Status", "Verdict", "Annual Net Savings (INR)", "Power (kW)", "Energy (kWh)", "Package Type"];
  const selectedSizing = sizing.find((s) => s.optionType === selectedOptionType) || sizing.find((s) => s.optionType === "recommended") || sizing[0];

  const row = [
    `"${survey.institutionName}"`,
    `"${survey.campusName || ""}"`,
    `"${survey.status}"`,
    `"${viability.verdict.toUpperCase()}"`,
    viability.annualNetSavings,
    selectedSizing?.powerKw || 0,
    selectedSizing?.energyKwh || 0,
    `"${selectedSizing?.optionType || "recommended"}"`,
  ];

  const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), row.join(",")].join("\n");
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  const fileName = `BESS_Survey_${(survey.institutionName || "Institution").replace(/\s+/g, "_")}.csv`;
  link.setAttribute("download", fileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function triggerPrintPDF() {
  if (typeof window !== "undefined") {
    window.print();
  }
}
