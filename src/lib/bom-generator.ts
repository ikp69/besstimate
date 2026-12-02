// ============================================================
// Lith-On BESS Bill of Materials (BOM) Calculation Engine
// Generates itemized equipment schedules from Lith-On catalogue
// ============================================================

import type { SizingOptionType, BOMSchedule, BOMItem, BOMCategory } from "./types";
import { DEFAULT_ASSUMPTIONS, type Assumptions } from "./assumptions";
import {
  resolveActiveAssumptions,
  calculateBessCapex,
  DEFAULT_BATTERY_COST_PER_KWH,
  DEFAULT_PCS_COST_PER_KW,
} from "./shared";

export function generateBOM(
  surveyId: string,
  optionType: SizingOptionType,
  powerKw: number,
  energyKwh: number,
  customAssumptions?: Partial<Assumptions>
): BOMSchedule {
  const assumptions = customAssumptions 
    ? { ...DEFAULT_ASSUMPTIONS, ...customAssumptions } 
    : DEFAULT_ASSUMPTIONS;
  const capexPerKwh = assumptions.installedCostPerKwh ?? DEFAULT_BATTERY_COST_PER_KWH;
  const capexPerKw = assumptions.installedCostPerKw ?? DEFAULT_PCS_COST_PER_KW;
  // CRITICAL FIX C5: Use DEFAULT_ASSUMPTIONS as single source
  const batteryGstPercent = assumptions.batteryGstRatePercent ?? DEFAULT_ASSUMPTIONS.batteryGstRatePercent!;
  const pcsGstPercent = assumptions.pcsGstRatePercent ?? DEFAULT_ASSUMPTIONS.pcsGstRatePercent!;

  // Round inputs for clean industrial packaging
  const pKw = Math.max(5, Math.round(powerKw));
  const eKwh = Math.max(5, Math.round(energyKwh));

  // Authoritative Turnkey EPC CAPEX matches parametric engine model: Energy kWh * rate + Power kW * rate
  const capexBreakdown = calculateBessCapex({
    powerKw: pKw,
    energyKwh: eKwh,
    assumptions,
    capexPerKwhOverride: capexPerKwh,
    capexPerKwOverride: capexPerKw,
  });

  const isLegacyRate =
    customAssumptions?.installedCostPerKw === undefined &&
    (customAssumptions?.installedCostPerKwh === 22000 || customAssumptions?.installedCostPerKwh === 17894); // Support both legacy values

  const totalBudget = isLegacyRate ? Math.round(eKwh * capexPerKwh) : capexBreakdown.totalCapexEx;
  const storageBudget = isLegacyRate ? totalBudget : capexBreakdown.storageCapexEx;
  const pcsBudget = isLegacyRate ? Math.round(totalBudget * 0.14) : capexBreakdown.pcsCapexEx;

  // Subsystem allocation percentages structured against storage budget and PCS budget
  const bmsBudget = Math.round(storageBudget * 0.07);
  const safetyBudget = Math.round(storageBudget * 0.08);
  const bopBudget = Math.round(storageBudget * 0.09);
  const epcBudget = Math.round(storageBudget * 0.07);
  let batteryBudget = isLegacyRate
    ? Math.round(totalBudget * 0.55)
    : storageBudget - (bmsBudget + safetyBudget + bopBudget + epcBudget);

  const items: BOMItem[] = [];

  // Determine system architecture and equipment models based on Lith-On Catalogue
  let systemArchitecture = "";
  let enclosureType = "";
  let footprintSqm = 0;

  if (eKwh <= 38.4 && pKw <= 15) {
    // ----------------------------------------------------
    // Tier 1: Modular Stackable ESS (NESS-5LV Series)
    // ----------------------------------------------------
    systemArchitecture = "Lith-On NESS-5LV Modular Stackable ESS";
    enclosureType = "IP65 Weatherproof Modular Stackable Floor Tower";
    footprintSqm = 1.8;

    const moduleCount = Math.max(1, Math.min(8, Math.ceil(eKwh / 4.8)));
    const unitPrice = Math.round(batteryBudget / moduleCount);

    items.push({
      id: "bess-pack",
      category: "Core Battery Subsystem",
      itemCode: `NESS-5LV${moduleCount}`,
      name: "Lith-On Stackable Lithium Battery Module",
      description: "Modular LiFePO4 battery expansion block with plug-and-play stacking connectors",
      specs: `51.2V / 94Ah (4.8 kWh per module), 6,000 Cycles @ 80% DoD, IP65 rated`,
      quantity: moduleCount,
      unit: "Modules",
      unitRate: unitPrice,
      totalPrice: unitPrice * moduleCount,
      warranty: "5 Years Standard (Extendable to 10 Years)",
    });

    items.push({
      id: "pcs-inv",
      category: "Power Conversion System (PCS)",
      itemCode: `LO-HYB-${pKw}K`,
      name: "Lith-On Hybrid Bidirectional Inverter",
      description: "Grid-interactive bi-directional inverter with seamless off-grid transfer switch (<10ms)",
      specs: `${pKw} kW / ${Math.round(pKw * 1.25)} kVA, 415V 3-Phase 50Hz, Solar MPPT & DG synchronization`,
      quantity: 1,
      unit: "Unit",
      unitRate: pcsBudget,
      totalPrice: pcsBudget,
      warranty: "5 Years Comprehensive",
    });

    items.push({
      id: "bms-ctrl",
      category: "BMS & EMS Control",
      itemCode: "LO-NESS-BCU",
      name: "Lith-On Integrated Tower BMS & Master Controller",
      description: "Base controller unit managing cell balancing, over-voltage/current protection, and RS485/CAN link",
      specs: "Integrated High-Voltage disconnect, CAN 2.0B / RS485 / Wi-Fi Cloud Monitoring",
      quantity: 1,
      unit: "Unit",
      unitRate: bmsBudget,
      totalPrice: bmsBudget,
      warranty: "5 Years Comprehensive",
    });

    if (capexBreakdown.emsCapexEx > 0) {
      items.push({
        id: "ems-ctrl",
        category: "BMS & EMS Control",
        itemCode: "LO-EMS-EDGE",
        name: "Lith-On Smart Edge EMS & SCADA Controller",
        description: "Industrial IoT edge gateway with touch HMI running peak-shaving, ToD arbitrage & zero-export algorithms",
        specs: "10-inch Touchscreen HMI, IEC 61850 / DNP3 / Modbus TCP, 4G/LTE Cloud Sync & Remote Firmware Updates",
        quantity: 1,
        unit: "Unit",
        unitRate: capexBreakdown.emsCapexEx,
        totalPrice: capexBreakdown.emsCapexEx,
        warranty: "5 Years Comprehensive (Software Updates Included)",
      });
    }

    items.push({
      id: "safety-pack",
      category: "Thermal & Fire Safety",
      itemCode: "LO-SAFE-MOD",
      name: "Internal Modular Fire Suppression & Thermal Sink",
      description: "Aerosol micro-capsule fire extinguishing cartridge with forced-air cooling fan assembly",
      specs: "Stat-X thermal activation @ 170°C, natural convection + thermostatically controlled forced air",
      quantity: 1,
      unit: "Set",
      unitRate: safetyBudget,
      totalPrice: safetyBudget,
      warranty: "5 Years Comprehensive",
    });

    items.forEach((i) => {
      i.sourceReference = "Engineering estimate based on Lith-On NESS series (requires formal vendor quotation and engineering datasheet approval)";
      i.validationStatus = "engineering_estimate";
    });
  } else if (eKwh <= 500) {
    // ----------------------------------------------------
    // Tier 2: C&I Outdoor Cabinet BESS (Lith-On Standard C&I)
    // ----------------------------------------------------
    systemArchitecture = "Lith-On C&I Outdoor Plinth BESS Cabinet";
    enclosureType = "Outdoor IP55 Weatherproof C&I Enclosure (Plinth Mounted)";
    footprintSqm = Math.max(6, Number(((eKwh / 80) * 1.5).toFixed(1)));

    // Standard 1P52S 314Ah Pack: 52.25 kWh (166.4V 314Ah)
    const packEnergy = 52.25;
    const packCount = Math.max(1, Math.round(eKwh / packEnergy));
    const effectiveBatteryKwh = packCount * packEnergy;

    // Cabinet rack structure
    const rackCount = Math.max(1, Math.ceil(packCount / 6));
    const rackUnitPrice = Math.round((storageBudget * 0.04) / (isLegacyRate ? 1 : rackCount));
    const tier2BatteryBudget = isLegacyRate ? batteryBudget : batteryBudget - (rackUnitPrice * rackCount);
    const packUnitPrice = Math.round(tier2BatteryBudget / packCount);

    items.push({
      id: "bess-pack",
      category: "Core Battery Subsystem",
      itemCode: "LO-1P52S-314",
      name: "Lith-On 1P52S Prismatic LFP Battery Pack",
      description: "Factory-integrated liquid/air-managed lithium iron phosphate pack using 314Ah prismatic cells",
      specs: `166.4V Nom / 314Ah (${packEnergy.toFixed(2)} kWh), $\\ge$8,000 cycles @ 80% DoD, IP20 internal, UL1973/IEC62619`,
      quantity: packCount,
      unit: "Packs",
      unitRate: packUnitPrice,
      totalPrice: packUnitPrice * packCount,
      warranty: "5 Years Standard (Performance Guarantee: 70% SOH @ 10 Yrs)",
    });

    items.push({
      id: "bess-rack",
      category: "Core Battery Subsystem",
      itemCode: "LO-RACK-C&I",
      name: "Heavy-Duty Seismic BESS Battery Rack & Enclosure",
      description: "IP55 outdoor dual-door plinth cabinet with seismic Zone IV structural certification",
      specs: `Houses up to 6 packs (${(packEnergy * 6).toFixed(1)} kWh/rack), high-voltage DC busbar, front service access`,
      quantity: rackCount,
      unit: "Racks",
      unitRate: rackUnitPrice,
      totalPrice: rackUnitPrice * rackCount,
      warranty: "10 Years Structural",
    });

    // PCS
    items.push({
      id: "pcs-inv",
      category: "Power Conversion System (PCS)",
      itemCode: `LO-PCS-${pKw}K-415`,
      name: "Lith-On Bi-Directional Power Conversion System (PCS)",
      description: "Grid-tied 415V 3-Phase bi-directional PCS with 4-quadrant active/reactive power control",
      specs: `${pKw} kW rated, 415V AC ±10%, PF 0.8 lag to 0.8 lead, <10ms UPS switchover, DG Synchronization`,
      quantity: 1,
      unit: "Unit",
      unitRate: pcsBudget,
      totalPrice: pcsBudget,
      warranty: "5 Years Comprehensive",
    });

    // 3-Tier BMS & Fixed EMS
    const emsBudget = capexBreakdown.emsCapexEx || 1350000;
    const bmsUnitBudget = bmsBudget;

    items.push({
      id: "bms-sys",
      category: "BMS & EMS Control",
      itemCode: "LO-BMS-3TIER",
      name: "Lith-On 3-Tier Industrial Battery Management System",
      description: "Complete cell-level sensing units (CSU) + rack BMU + Master BCU with motorized high-voltage contactor",
      specs: "Real-time cell $\\Delta V < 15\\text{mV}$, multi-stage temperature monitoring, CAN 2.0B / Modbus TCP",
      quantity: 1,
      unit: "System",
      unitRate: bmsUnitBudget,
      totalPrice: bmsUnitBudget,
      warranty: "5 Years Comprehensive",
    });

    items.push({
      id: "ems-scada",
      category: "BMS & EMS Control",
      itemCode: "LO-EMS-EDGE",
      name: "Lith-On Smart Edge EMS & SCADA Controller",
      description: "Industrial IoT edge gateway with touch HMI running peak-shaving, ToD arbitrage & zero-export algorithms",
      specs: "10-inch Touchscreen HMI, IEC 61850 / DNP3 / Modbus TCP, 4G/LTE Cloud Sync & Remote Firmware Updates",
      quantity: 1,
      unit: "Unit",
      unitRate: emsBudget,
      totalPrice: emsBudget,
      warranty: "5 Years Comprehensive (Software Updates Included)",
    });

    // Thermal & Safety Subsystem
    const hvacBudget = Math.round(safetyBudget * 0.55);
    const fdssBudget = safetyBudget - hvacBudget;

    items.push({
      id: "safety-hvac",
      category: "Thermal & Fire Safety",
      itemCode: "LO-HVAC-IND",
      name: "Industrial Inverter Climate Control HVAC Unit",
      description: "Cabinet-mounted high-efficiency air conditioning unit with integrated heating & dehumidifier",
      specs: "Operating range -10°C to +55°C, R410a refrigerant, maintaining internal cells at 23°C ± 2°C",
      quantity: rackCount,
      unit: "Units",
      unitRate: Math.round(hvacBudget / rackCount),
      totalPrice: hvacBudget,
      warranty: "5 Years Comprehensive",
    });

    items.push({
      id: "safety-fdss",
      category: "Thermal & Fire Safety",
      itemCode: "LO-FDSS-AERO",
      name: "Aerosol Fire Detection & Suppression System (FDSS)",
      description: "Automatic condensed aerosol fire suppression with multi-criteria off-gas & smoke detection",
      specs: "Detects H2 / CO / Smoke, auto-activates aerosol generators, audio-visual strobe alarm, NFPA 855 compliant",
      quantity: 1,
      unit: "Set",
      unitRate: fdssBudget,
      totalPrice: fdssBudget,
      warranty: "5 Years Comprehensive",
    });

    items.forEach((i) => {
      if (!i.validationStatus) {
        i.sourceReference = "Lith-On C&I Standard Architecture Proposal (1P52S 314Ah Pack Module) — Engineering estimate requiring supplier/product validation";
        i.validationStatus = "engineering_estimate";
      }
    });
  } else {
    // ----------------------------------------------------
    // Tier 3: Utility-Scale Containerized BESS (> 500 kWh)
    // ----------------------------------------------------
    systemArchitecture = "Lith-On Utility Containerized Liquid-Cooled BESS";
    enclosureType = "ISO 20-ft Heavy-Duty Marine Container (IP55 / C5-M Coating)";
    footprintSqm = Math.max(28, Number(((eKwh / 5000) * 35).toFixed(1)));

    const containerCount = Math.max(1, Math.ceil(eKwh / 5010));
    const packCount = Math.max(10, Math.round(eKwh / 52.25));
    const containerUnitPrice = Math.round((storageBudget * 0.05) / containerCount);
    const tier3BatteryBudget = batteryBudget - (containerUnitPrice * containerCount);
    const packUnitPrice = Math.floor(tier3BatteryBudget / packCount);

    items.push({
      id: "bess-pack-util",
      category: "Core Battery Subsystem",
      itemCode: "LO-1P52S-314L",
      name: "Lith-On 1P52S Liquid-Cooled LFP Battery Packs",
      description: "Utility-grade liquid-cooled packs with internal cold-plate heat exchangers and 314Ah prismatic cells",
      specs: `314Ah Prismatic LFP, 52.25 kWh per pack, $\\ge$8,000 cycles @ 0.5C/0.5C, UL9540A tested`,
      quantity: packCount,
      unit: "Packs",
      unitRate: packUnitPrice,
      totalPrice: packUnitPrice * packCount,
      warranty: "5 Years Standard (Performance Guarantee: 70% SOH @ 10 Yrs)",
    });

    items.push({
      id: "bess-container",
      category: "Core Battery Subsystem",
      itemCode: "LO-CONT-20FT",
      name: "ISO 20-ft Outdoor Containerized Enclosure Skid",
      description: "Weatherproof container with thermal insulation, explosion relief panels, and C5-M marine anti-corrosion coating",
      specs: "Dimensions: 6058 x 2438 x 2896 mm, Gross weight ~44T (fully equipped), IP55 enclosure rating",
      quantity: containerCount,
      unit: "Containers",
      unitRate: containerUnitPrice,
      totalPrice: containerUnitPrice * containerCount,
      warranty: "10 Years Structural",
    });

    items.push({
      id: "pcs-inv-util",
      category: "Power Conversion System (PCS)",
      itemCode: `LO-PCS-${pKw}K-MV`,
      name: "Utility-Scale Central Bi-Directional PCS Skid",
      description: "High-capacity containerized bi-directional inverter with step-up transformer integration capability",
      specs: `${pKw} kW continuous rating, 415V/690V AC, grid-forming & black-start capable, IEC 62477 / IEEE 1547`,
      quantity: 1,
      unit: "Skid",
      unitRate: pcsBudget,
      totalPrice: pcsBudget,
      warranty: "5 Years Comprehensive",
    });

    items.push({
      id: "bms-util",
      category: "BMS & EMS Control",
      itemCode: "LO-BMS-UTIL",
      name: "Utility Container Battery Management System",
      description: "Container-level master BMU coordinating rack BMS strings with safety isolation",
      specs: "Fiber-optic / CAN 2.0B bus, cell-level telemetry, motorized disconnect interlock",
      quantity: 1,
      unit: "Lot",
      unitRate: bmsBudget,
      totalPrice: bmsBudget,
      warranty: "5 Years Comprehensive",
    });

    items.push({
      id: "bms-ems-util",
      category: "BMS & EMS Control",
      itemCode: "LO-SCADA-NET",
      name: "Lith-On Central SCADA & Utility EMS Server",
      description: "Substation-grade SCADA system with IEC 61850 protocol gateway, real-time telemetry and cloud dispatch",
      specs: "Redundant PLC architecture, sub-second telemetry, Modbus TCP/IP & IEC 61850, cyber-secure VPN gateway",
      quantity: 1,
      unit: "Lot",
      unitRate: capexBreakdown.emsCapexEx || 1350000,
      totalPrice: capexBreakdown.emsCapexEx || 1350000,
      warranty: "5 Years Comprehensive",
    });

    const lcsBudget = Math.round(safetyBudget * 0.65);
    const fdssUtilBudget = safetyBudget - lcsBudget;

    items.push({
      id: "safety-lcs",
      category: "Thermal & Fire Safety",
      itemCode: "LO-LCS-60KW",
      name: "Closed-Loop Liquid Cooling Chiller System (LCS)",
      description: "60 kW industrial liquid chiller circulating water-glycol coolant across cold plates for ultra-low $\\Delta T$",
      specs: "60 kW cooling capacity (33 kW refrigerating), 500 L/min flow rate, cell $\\Delta T \\le 2.5^\\circ\\text{C}$",
      quantity: containerCount,
      unit: "Units",
      unitRate: Math.round(lcsBudget / containerCount),
      totalPrice: lcsBudget,
      warranty: "5 Years Comprehensive",
    });

    items.push({
      id: "safety-fdss-util",
      category: "Thermal & Fire Safety",
      itemCode: "LO-FDSS-CONT",
      name: "Containerized Aerosol Fire Detection & Exhaust Suppression System",
      description: "NFPA 855 compliant early gas warning, auto explosion-proof ventilation, and condensed aerosol flooding",
      specs: "H2/CO/Smoke sniffing, 52.7 L/s/m² explosion exhaust fan, Stat-X aerosol generators, CEA & CEIG certified",
      quantity: containerCount,
      unit: "Sets",
      unitRate: Math.round(fdssUtilBudget / containerCount),
      totalPrice: fdssUtilBudget,
      warranty: "5 Years Comprehensive",
    });
  }

  // ----------------------------------------------------
  // Balance of Plant (BOP / Switchgear & Cabling)
  // ----------------------------------------------------
  const bopPanelPrice = Math.round(bopBudget * 0.55);
  const bopCablePrice = bopBudget - bopPanelPrice;

  items.push({
    id: "bop-panel",
    category: "Balance of Plant (BOP)",
    itemCode: `LO-ACDB-${pKw}K`,
    name: "AC LT Distribution Board & Motorized Switchgear Panel",
    description: "Form 4b compartmentalized LT panel with motorized 4-pole MCCB/ACB, Class I+II surge protection & metering",
    specs: `Rated for ${Math.round(pKw * 1.5)}A, 50kA breaking capacity, Type 2 SPD, digital multi-function power meter`,
    quantity: 1,
    unit: "Panel",
    unitRate: bopPanelPrice,
    totalPrice: bopPanelPrice,
    warranty: "2 Years Standard",
  });

  items.push({
    id: "bop-cables",
    category: "Balance of Plant (BOP)",
    itemCode: "LO-BOP-CABLING",
    name: "DC & AC Power Cabling, Chemical Earthing & Cable Trays",
    description: "Complete balance of electrical materials including XLPE flame-retardant power cables, DC busbars, and earth pits",
    specs: "Halogen-free fire retardant cables (FRLS), chemical copper earthing pits (<1 Ohm), GI perforated cable trays",
    quantity: 1,
    unit: "Lot",
    unitRate: bopCablePrice,
    totalPrice: bopCablePrice,
    warranty: "2 Years Standard",
  });

  // ----------------------------------------------------
  // Turnkey EPC & Services
  // ----------------------------------------------------
  const civilPrice = Math.round(epcBudget * 0.45);
  const icPrice = epcBudget - civilPrice;

  items.push({
    id: "epc-civil",
    category: "Turnkey EPC & Services",
    itemCode: "LO-CIVIL-PLINTH",
    name: "Reinforced Concrete Foundation (RCC Plinth) & Site Works",
    description: "Design and casting of civil foundation plinth with cable trenches, water drainage, and security fencing",
    specs: `Designed for ${footprintSqm} m² footprint, M25 concrete grade, anti-vibration damping pads`,
    quantity: 1,
    unit: "Job",
    unitRate: civilPrice,
    totalPrice: civilPrice,
    warranty: "5 Years Structural",
  });

  items.push({
    id: "epc-ic",
    category: "Turnkey EPC & Services",
    itemCode: "LO-EPC-IC-LIAISON",
    name: "Installation, Rigging, Testing, Commissioning & Statutory Liaison",
    description: "On-site rigging, electrical integration, SAT (Site Acceptance Testing), CEIG/DISCOM approvals & training",
    specs: "Executed by factory-certified Lith-On commissioning engineers, CEIG compliance documentation included",
    quantity: 1,
    unit: "Job",
    unitRate: icPrice,
    totalPrice: icPrice,
    warranty: "1 Year Workmanship Guarantee",
  });

  items.forEach((i) => {
    if (!i.validationStatus) {
      i.sourceReference = "Engineering estimate based on site survey data; requires single-line diagram and contractor quotation";
      i.validationStatus = "engineering_estimate";
    }
  });

  // Strict automated reconciliation: enforce that totalPrice is always strictly unitRate * quantity
  items.forEach((item) => {
    item.totalPrice = item.unitRate * item.quantity;
  });

  // Reconcile minor integer rounding to match authoritative capexBreakdown exactly
  if (!isLegacyRate) {
    const nonPcsItems = items.filter((i) => i.category !== "Power Conversion System (PCS)");
    const currentNonPcsTotal = nonPcsItems.reduce((sum, item) => sum + item.totalPrice, 0);
    const nonPcsBudget = storageBudget + (capexBreakdown.emsCapexEx || 0);
    const storageDelta = nonPcsBudget - currentNonPcsTotal;
    if (storageDelta !== 0) {
      const singleQtyItem = items.find((i) => i.id === "bop-cables") || items.find((i) => i.id === "epc-ic");
      if (singleQtyItem) {
        singleQtyItem.unitRate += storageDelta;
        singleQtyItem.totalPrice = singleQtyItem.unitRate * singleQtyItem.quantity;
      }
    }
  }

  // Compute clean totals from reconciled line items with differentiated GST (5% for PCS, 18% for Battery and others)
  const subtotalExGst = items.reduce((sum, item) => sum + item.totalPrice, 0);
  // CRITICAL FIX C5: Use already-defined batteryGstPercent and pcsGstPercent from scope
  const batteryGstRate = batteryGstPercent / 100;
  const pcsGstRate = pcsGstPercent / 100;
  const gstAmount = Math.round(
    items.reduce((sum, item) => {
      const itemTax = item.category === "Power Conversion System (PCS)" ? pcsGstRate : batteryGstRate;
      return sum + (item.totalPrice * itemTax);
    }, 0)
  );
  const gstRate = subtotalExGst > 0 ? Number((gstAmount / subtotalExGst).toFixed(4)) : 0.18;
  const totalTurnkeyPrice = subtotalExGst + gstAmount;

  // Standard Lith-On Commercial Payment Milestones
  const paymentMilestones = [
    { milestone: "Advance Payment with Purchase Order (PO)", percentage: 30, amount: Math.round(totalTurnkeyPrice * 0.30) },
    { milestone: "Approval of GA Drawings & Electrical Single Line Diagram (SLD)", percentage: 20, amount: Math.round(totalTurnkeyPrice * 0.20) },
    { milestone: "Cell Sourcing & Pack Assembly Completion", percentage: 20, amount: Math.round(totalTurnkeyPrice * 0.20) },
    { milestone: "Factory Acceptance Test (FAT) & Quality Clearance", percentage: 20, amount: Math.round(totalTurnkeyPrice * 0.20) },
    { milestone: "Pre-Dispatch Inspection (PDI) & Dispatch Clearance", percentage: 10, amount: Math.round(totalTurnkeyPrice * 0.10) },
  ];

  const deliveryWeeks = eKwh > 500 ? "24 – 36 Weeks (6 – 9 Months)" : "12 – 16 Weeks (3 – 4 Months)";

  const complianceStandards = [
    "IEC 62619 / UL 1973 (Secondary Lithium Cell & Pack Safety)",
    "UL 9540 / UL 9540A (BESS System Safety & Thermal Runaway Fire Propagation Test)",
    "NFPA 855 (Standard for the Installation of Stationary Energy Storage Systems)",
    "IEC 62477-1 / IEC 61439 (Power Conversion & Switchgear Safety)",
    "IEC 61850 / Modbus TCP / DNP3 (Utility Substation Communications)",
    "Central Electricity Authority (CEA) Technical Standards for Connectivity Regulations",
    "UN 38.3 (Transport Safety for Lithium-Ion Batteries)",
  ];

  const costBridge = {
    batteryExGst: items.filter((i) => i.category === "Core Battery Subsystem").reduce((sum, i) => sum + i.totalPrice, 0),
    pcsExGst: items.filter((i) => i.category === "Power Conversion System (PCS)").reduce((sum, i) => sum + i.totalPrice, 0),
    bmsEmsExGst: items.filter((i) => i.category === "BMS & EMS Control").reduce((sum, i) => sum + i.totalPrice, 0),
    safetyExGst: items.filter((i) => i.category === "Thermal & Fire Safety").reduce((sum, i) => sum + i.totalPrice, 0),
    bopExGst: items.filter((i) => i.category === "Balance of Plant (BOP)").reduce((sum, i) => sum + i.totalPrice, 0),
    epcExGst: items.filter((i) => i.category === "Turnkey EPC & Services").reduce((sum, i) => sum + i.totalPrice, 0),
    totalExGst: subtotalExGst,
    gstAmount,
    totalTurnkeyIncGst: totalTurnkeyPrice,
  };

  return {
    surveyId,
    optionType,
    ratedPowerKw: pKw,
    ratedEnergyKwh: eKwh,
    systemArchitecture,
    enclosureType,
    footprintSqm,
    subtotalExGst,
    gstRate,
    gstAmount,
    totalTurnkeyPrice,
    items,
    paymentMilestones,
    deliveryWeeks,
    complianceStandards,
    costBridge,
  };
}

/**
 * Downloads a clean, formatted CSV quote of the Bill of Materials
 */
export function exportBOMToCSV(bom: BOMSchedule, institutionName: string = "Site") {
  const headers = [
    "Item No",
    "Subsystem Category",
    "Part / Model Code",
    "Item Name",
    "Technical Specifications",
    "Validation Status",
    "Source Reference",
    "Quantity",
    "Unit",
    "Unit Rate (INR)",
    "Total Price (INR)",
    "Warranty",
  ];

  const rows = bom.items.map((item, idx) => [
    idx + 1,
    `"${item.category}"`,
    `"${item.itemCode}"`,
    `"${item.name.replace(/"/g, '""')}"`,
    `"${item.specs.replace(/"/g, '""')}"`,
    `"${item.validationStatus || 'engineering_estimate'}"`,
    `"${(item.sourceReference || 'Engineering estimate — supplier/product validation required').replace(/"/g, '""')}"`,
    item.quantity,
    `"${item.unit}"`,
    item.unitRate,
    item.totalPrice,
    `"${item.warranty}"`,
  ]);

  // Append summary rows
  rows.push(["", "", "", "", "", "", "", "Subtotal (Excl. GST)", bom.subtotalExGst, ""]);
  rows.push(["", "", "", "", "", "", "", `GST (${(bom.gstRate * 100).toFixed(0)}%)`, bom.gstAmount, ""]);
  rows.push(["", "", "", "", "", "", "", "Total Turnkey CapEx (INR)", bom.totalTurnkeyPrice, ""]);

  const csvContent =
    "data:text/csv;charset=utf-8," +
    [
      `"LITH-ON ENERGY — BILL OF MATERIALS (BOM) & EQUIPMENT SCHEDULE"`,
      `"Site / Institution: ${institutionName.replace(/"/g, '""')} | Survey ID: ${bom.surveyId} | Package: ${bom.optionType.toUpperCase()}"`,
      `"Rated Capacity: ${bom.ratedPowerKw} kW / ${bom.ratedEnergyKwh} kWh | Architecture: ${bom.systemArchitecture}"`,
      "",
      headers.join(","),
      ...rows.map((r) => r.join(",")),
    ].join("\n");

  const encodedUri = encodeURI(csvContent);
  const link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  link.setAttribute(
    "download",
    `LithOn_BOM_${institutionName.replace(/[^a-zA-Z0-9]/g, "_")}_${bom.optionType}.csv`
  );
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
