// ============================================================
// BESStimate Lease Cost Calculator Engine (leaseCalc)
// Pure, framework-independent module for equipment lease calculations,
// Ex-GST vs In-GST comparisons, and break-even PTPQ analysis.
// ============================================================

export interface LeaseParams {
  invoiceValue: number;
  ptpq: number;
  gstRate?: number; // Fraction, e.g. 0.18 (UI converts 18 -> 0.18)
  termQuarters?: number;
  depositPct?: number; // Fraction, e.g. 0.10
  buyoutPct?: number; // Fraction, e.g. 0.10
  rebateClaimable?: boolean;
}

export interface LeaseMetrics {
  costBasis: number;
  grossQuarterlyRent: number;
  grossMonthlyRent: number;
  rebatePerQuarter: number;
  rebatePerMonth: number;
  netQuarterlyCost: number;
  netMonthlyCost: number;
  totalNetCostOverTerm: number;
  deposit: number;
  buyout: number;
}

export interface LeaseCalculationResult {
  baseCost: number;
  gst: number;
  exGst: LeaseMetrics;
  inGst: LeaseMetrics;
  difference: Record<keyof LeaseMetrics, number>;
  differencePct: Record<keyof LeaseMetrics, number | null>;
  breakEvenPtpq: number | null;
}

/**
 * Validates input parameters for lease calculation.
 * Returns array of error message strings, or empty array if valid.
 */
export function validateLeaseInputs(params: Partial<LeaseParams>): string[] {
  const errors: string[] = [];

  if (typeof params.invoiceValue !== "number" || isNaN(params.invoiceValue) || params.invoiceValue <= 0) {
    errors.push("Invoice value must be a positive number greater than 0.");
  }

  if (typeof params.ptpq !== "number" || isNaN(params.ptpq) || params.ptpq < 0) {
    errors.push("PTPQ must be a non-negative number (>= 0).");
  }

  if (params.termQuarters !== undefined) {
    if (!Number.isInteger(params.termQuarters) || params.termQuarters < 1) {
      errors.push("Term in quarters must be an integer >= 1.");
    }
  }

  if (params.gstRate !== undefined) {
    if (typeof params.gstRate !== "number" || isNaN(params.gstRate) || params.gstRate < 0) {
      errors.push("GST rate must be a non-negative number.");
    }
  }

  if (params.depositPct !== undefined) {
    if (typeof params.depositPct !== "number" || isNaN(params.depositPct) || params.depositPct < 0) {
      errors.push("Deposit percentage must be a non-negative number.");
    }
  }

  if (params.buyoutPct !== undefined) {
    if (typeof params.buyoutPct !== "number" || isNaN(params.buyoutPct) || params.buyoutPct < 0) {
      errors.push("Buyout percentage must be a non-negative number.");
    }
  }

  return errors;
}

/**
 * Authoritative pure lease cost calculator.
 * Computes both Ex-GST and In-GST views, live differences, and break-even PTPQ.
 * Never rounds inside calculations.
 */
export function calculateLease(params: LeaseParams): LeaseCalculationResult {
  const {
    invoiceValue,
    ptpq,
    gstRate = 0.18,
    termQuarters = 20,
    depositPct = 0.10,
    buyoutPct = 0.10,
    rebateClaimable = true,
  } = params;

  const errors = validateLeaseInputs(params);
  if (errors.length > 0) {
    throw new Error(`Invalid lease inputs: ${errors.join(" ")}`);
  }

  const baseCost = invoiceValue / (1 + gstRate);
  const gst = invoiceValue - baseCost;

  function build({
    costBasis,
    rebatePerQuarter,
  }: {
    costBasis: number;
    rebatePerQuarter: number;
  }): LeaseMetrics {
    const grossQuarterlyRent = (ptpq / 1000) * costBasis;
    const netQuarterlyCost = grossQuarterlyRent - rebatePerQuarter;
    return {
      costBasis,
      grossQuarterlyRent,
      grossMonthlyRent: grossQuarterlyRent / 3,
      rebatePerQuarter,
      rebatePerMonth: rebatePerQuarter / 3,
      netQuarterlyCost,
      netMonthlyCost: netQuarterlyCost / 3,
      totalNetCostOverTerm: netQuarterlyCost * termQuarters,
      deposit: depositPct * costBasis,
      buyout: buyoutPct * costBasis,
    };
  }

  // Ex-GST view: rent on base cost, no GST, no rebate
  const exGst = build({ costBasis: baseCost, rebatePerQuarter: 0 });

  // In-GST view: rent on the full invoice, minus GST rebate spread over the term
  const inGst = build({
    costBasis: invoiceValue,
    rebatePerQuarter: rebateClaimable ? gst / termQuarters : 0,
  });

  // Difference = inGst - exGst, for every numeric key
  const difference = {} as Record<keyof LeaseMetrics, number>;
  const differencePct = {} as Record<keyof LeaseMetrics, number | null>;
  const metricKeys: (keyof LeaseMetrics)[] = [
    "costBasis",
    "grossQuarterlyRent",
    "grossMonthlyRent",
    "rebatePerQuarter",
    "rebatePerMonth",
    "netQuarterlyCost",
    "netMonthlyCost",
    "totalNetCostOverTerm",
    "deposit",
    "buyout",
  ];

  for (const k of metricKeys) {
    difference[k] = inGst[k] - exGst[k];
    differencePct[k] = exGst[k] !== 0 ? (difference[k] / exGst[k]) * 100 : null;
  }

  // Break-even PTPQ where in-GST net quarterly cost equals ex-GST net quarterly cost
  // (only meaningful when rebateClaimable is true)
  // ptpq/1000 * invoice - gst/term = ptpq/1000 * base  =>  ptpq = 1000 / term
  const breakEvenPtpq = rebateClaimable ? 1000 / termQuarters : null;

  return {
    baseCost,
    gst,
    exGst,
    inGst,
    difference,
    differencePct,
    breakEvenPtpq,
  };
}
