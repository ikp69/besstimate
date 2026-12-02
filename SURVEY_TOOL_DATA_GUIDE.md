# Lith-On BESStimate — Comprehensive Field Survey Data Specification & Generation Guide

> **Purpose**: This document provides an exact, field-by-field specification of the Lith-On BESStimate 10-step site survey wizard. Use this prompt and reference to generate realistic, physically consistent test datasets across all 10 survey modules, fully synchronized with the **BESStimate V5.3** calculation engine and data model.

---

## 1. System Overview & Survey Lifecycle

The Lith-On BESStimate platform collects commercial and institutional electrical data to determine the technical and financial feasibility of Battery Energy Storage Systems (BESS).

### Survey Lifecycle:
1. **Creation**: Surveyor creates a new survey from the dashboard (`/`). A unique `surveyId` is generated (e.g., `srv-001` or `srv-1728364800000`).
2. **Data Collection (Pages 1–9)**: The surveyor fills 9 technical modules. Data autosaves continuously to local storage and syncs drafts to the MySQL/Supabase database via `/api/surveys/save-draft`.
3. **Audit & Submission (Page 10)**: The tool validates completeness score (0–100%) and mandatory field rules via `src/lib/survey-validation.ts`. When all mandatory parameters pass, the surveyor submits the record via `/api/surveys/submit`.
4. **Engineering Review (`/review/survey/[id]`)**: The engineering engine runs the V5.3 sizing, interval dispatch simulation, and financial models.
5. **Technical Feasibility Report (`/report/survey/[id]`)**: Accessible once submitted, presenting executive KPIs, feasibility gates, value streams, BESS sizing, assumptions recalculator, and canonical Bill of Materials (BOM).
6. **Executive Admin Dossier (`/admin/survey/[id]`)**: Administrators inspect the completed survey, manage assignments, and record supervisory decisions.

---

## 2. Engineering Consistency Rules & V5.3 Physical Invariants

When generating test datasets, make sure the values obey these electrical, physical, and sizing relationships:

### A. Grid Interconnection & Substation Rules
- **Contract Demand vs Sanctioned Load**:
  $$\text{Contract Demand (kVA)} \approx \frac{\text{Sanctioned Load (kW)}}{\text{Power Factor (typically 0.85 – 0.95)}}$$
- **Connection Voltage Class**:
  - `LT` (Low Tension, 415 V): Sanctioned load must be **$< 50\text{ kW}$**.
  - `HT` (High Tension, 11 kV / 33 kV): Sanctioned load must be **$\ge 50\text{ kW}$**.
- **Transformer Capacity**: Total transformer kVA must exceed contract demand kVA (typically $1.2\times$ to $2.0\times$ contract demand, e.g., $2 \times 500\text{ kVA} = 1,000\text{ kVA}$ for $555\text{ kVA}$ demand).

### B. Diesel Generator (DG) & Solar PV Relationships
- **DG Active Power**:
  $$\text{DG Active Power (kW)} = \text{kVA Rating} \times \text{Power Factor (standard 0.80)}$$
- **Solar Generation Peak**:
  $$\text{Solar AC Peak (kW)} \approx \text{DC Capacity (kWp)} \times 0.82\text{ (system performance ratio)}$$
  $$\text{Annual Generation (kWh)} \approx \text{DC Capacity (kWp)} \times 1,450\text{ equivalent sun hours}$$

### C. V5.3 Auxiliary-Aware Reserve Sizing
During a grid blackout, the battery must supply both the facility's AC critical load (via inverter) and its internal DC auxiliary standby loads (HVAC, BMS, controls):
1. **Critical Outage DC Withdrawal Rate**:
   $$\text{Rate}_{\text{outage, DC}} = \frac{P_{\text{crit, AC}}}{\sqrt{\text{RTE}}} + P_{\text{aux, DC}} = \frac{86}{\sqrt{0.92}} + 0.328 = 89.6612 + 0.328 = \mathbf{89.9892\text{ kW DC}}$$
2. **Inviolable 3.0-Hour Year-10 EOL Reserve Floor**:
   $$E_{\text{reserve, DC}} = 3.0 \times \text{Rate}_{\text{outage, DC}} = 3.0 \times 89.9892 = \mathbf{269.9676\text{ kWh DC}} \approx \mathbf{269.97\text{ kWh DC}}$$
3. **Required Nominal Battery Capacity**:
   $$E_{\text{required}} = \frac{E_{\text{peak, DC}} + E_{\text{reserve, DC}}}{\text{DoD} \times \text{SoH}_{\text{EOL}}} \times (1 + \text{margin}) = \frac{E_{\text{peak, DC}} + 269.9676}{0.90 \times 0.80} \times 1.10$$
   - **Profile A (87 kW / 2.0h $\implies 174.00\text{ kWh AC} / 181.41\text{ kWh DC}$ Peak Shave)**: Requires **689.60 kWh nominal** $\implies \mathbf{690\text{ kWh nominal}}$.
   - **Profile B (78.84 kW / 2.25h $\implies 177.40\text{ kWh AC} / 184.95\text{ kWh DC}$ Peak Shave)**: Requires **695.01 kWh nominal** $\implies \mathbf{696\text{ kWh nominal}}$.
   - Both require $\lceil 690 / 52.25 \rceil = \lceil 696 / 52.25 \rceil = \mathbf{14\text{ packs}}$ ($\mathbf{731.50\text{ kWh installed}}$).

### D. Four-Tier Standardized Battery Capacity Hierarchy
1. **Tier 1: Installed Hardware Nameplate**: 8 packs $\times$ 52.25 kWh = **418.00 kWh** (Baseline); 14 packs $\times$ 52.25 kWh = **731.50 kWh** (Dedicated Concurrent).
2. **Tier 2: Conservative Modeled Package Baseline**: **411.00 kWh** (+1.7% hardware buffer against 418 kWh); Dedicated Requirement: **690 kWh** (Profile A) / **696 kWh** (Profile B).
3. **Tier 3: Usable DC at Beginning-of-Life (BOL, 90% DoD)**: **369.90 kWh DC** (Baseline); **658.35 kWh DC** (Dedicated Hardware).
4. **Tier 4: Usable DC at Year-10 End-of-Life (EOL, 80% SoH, 90% DoD)**: **295.92 kWh DC** (Baseline); **526.68 kWh DC** (Dedicated Hardware).

### E. Decoupling of Emergency Autonomy vs Inverter Duration
- `backupAutonomyHours`: Emergency blackout runtime at **Critical Load kW** (e.g. 3.0h – 3.8h at 86 kW).
- `durationHours`: Continuous discharge duration at full **Inverter Rating kW** (e.g. 2.0h at 87 kW).

### F. Civil Yard & Cable Feasibility (Gate G-CONNECT)
- **Physical Yard Area**: A containerized 500 kWh–1 MWh BESS requires at least **$40\text{ m}^2$ to $100\text{ m}^2$** with heavy trailer road access ($\ge 4\text{ m}$ road width) and crane swing clearance. Minimum pass threshold (`minBessAreaSqm`) is $6\text{ m}^2$.
- **Cable Connection Limits**:
  - If cable distance is unmeasured on site, the engine automatically applies a nominal baseline allowance (`defaultCableRunM = 25m`) and issues a soft advisory flag rather than failing a hard gate.
  - If measured distances (`distanceToPanelM` or `distanceToTransformerM`) exceed `maxCableRunM = 100m`, gate `G-CONNECT` fails as a hard feasibility blocker. Warning threshold (`warnCableRunM`) is $50\text{ m}$.

---

## 3. Page-by-Page Field Specification

---

### Page 1: Site Information (`/survey/[id]/site-info`)
*Captures institutional identity, campus location, contacts, and surveyor metadata.*

| Field Label | JSON Key | Data Type | Required? | Allowed Values / Format / Units | Realistic Example |
| :--- | :--- | :--- | :---: | :--- | :--- |
| **Institution Name** | `survey.institutionName` | String | **Yes** | 3–100 characters | `"Amity University / Greenfield Tech University"` |
| **Institution Type** | `survey.institutionType` | String | **Yes** | `'school'`, `'university'`, `'college'`, `'coaching'` | `"university"` |
| **Campus / Branch** | `survey.campusName` | String | **Yes\*** | Branch or campus identifier (\*either Campus or Address required) | `"Main Academic & Research Campus"` |
| **Address** | `survey.address` | String | **Yes\*** | Full postal address (\*either Campus or Address required) | `"Plot 12, Knowledge Park III, Greater Noida, UP 201306"` |
| **Latitude** | `survey.latitude` | Number | Optional | Valid decimal degrees ($-90$ to $90$) | `28.4744` |
| **Longitude** | `survey.longitude` | Number | Optional | Valid decimal degrees ($-180$ to $180$) | `77.4912` |
| **Site Contact Person**| `survey.contactName` | String | Rec.\*\* | Name + Designation (\*\*at least one contact method required) | `"Col. Rajesh Sharma (Director - Infrastructure)"` |
| **Contact Phone** | `survey.contactPhone` | String | Rec.\*\* | 10-digit Indian mobile or E.164 | `"+91 98765 43210"` |
| **Contact Email** | `survey.contactEmail` | String | Optional\*\*| Valid email address | `"estate.office@greenfield.edu.in"` |
| **Surveyor Name** | `survey.surveyorName` | String | **Yes** | Surveyor's full name | `"Ravi Kumar"` |
| **Surveyor Phone** | `survey.surveyorPhone` | String | **Yes** | Surveyor's mobile number | `"+91 98111 22334"` |
| **Survey Date** | `survey.surveyDate` | String | **Yes** | `YYYY-MM-DD` | `"2026-10-10"` |

---

### Page 2: Electrical Infrastructure (`/survey/[id]/electrical`)
*Captures grid connection voltage, contract demand, transformers, diesel generators, solar PV, and outage reliability.*

#### Subsection A: Grid & Transformers (`electrical`)
| Field Label | JSON Key | Data Type | Required? | Allowed Values / Units | Realistic Example |
| :--- | :--- | :--- | :---: | :--- | :--- |
| **Connection Type** | `electrical.connectionType` | String | **Yes** | `'LT'` ($<50\text{ kW}$) or `'HT'` ($\ge 50\text{ kW}$) | `"HT"` |
| **Supply Voltage** | `electrical.supplyVoltage` | Number | Optional | Voltage in kV (`0.415`, `11`, `33`) | `11` |
| **Sanctioned Load** | `electrical.sanctionedLoadKw` | Number | **Yes** | kW ($>0$) | `500` |
| **Contract Demand** | `electrical.contractDemandKva` | Number | **Yes** | kVA (typically $\text{kW} / \text{PF}$) | `555` |
| **Power Factor** | `electrical.powerFactor` | Number | Optional | Decimal ($0.75$ to $0.99$, default $0.90$) | `0.90` |
| **Transformer Rating** | `electrical.transformerKva` | Number | Optional | kVA per transformer (`250`, `500`, `1000`) | `500` |
| **Transformer Count** | `electrical.transformerCount` | Number | Optional | Integer ($\ge 1$) | `2` ($1,000\text{ kVA}$ total step-down capacity) |
| **Meter Make / Type** | `electrical.meterType` | String | Optional | Manufacturer / model string | `"Secure Premier 300 / L&T Smart TOD Meter"` |
| **Utility / DISCOM** | `electrical.utilityProvider` | String | Optional | DISCOM name | `"PVVNL / BESCOM / MSEDCL / TANGEDCO"` |

#### Subsection B: Diesel Generators (`dgSets[]` Array)
*Array of generator units on site.*
| Field Label | JSON Key | Data Type | Allowed Values / Units | Realistic Example |
| :--- | :--- | :--- | :--- | :--- |
| **DG Label** | `label` | String | Name identifier | `"DG-1 (Main Academic Substation)"` |
| **kVA Rating** | `kvaRating` | Number | Generator kVA (`50`, `125`, `250`, `500`, etc.) | `250` |
| **DG Power Factor** | `powerFactor` | Number | Default $0.80$ | `0.80` |
| **Active Power (kW)**| `kwRatingDerived`| Number | Auto: $\text{kVA} \times \text{PF}$ | `200` |
| **Fuel Type** | `fuelType` | String | `'diesel'`, `'gas'`, `'dual'` | `"diesel"` |
| **Auto AMF Changeover**| `autoChangeover` | Boolean| `true` (Automatic AMF) / `false` (Manual) | `true` |
| **Avg Run Hours/Day**| `avgRunHoursDay` | Number | Operating hours/day during outages | `1.25` |
| **Diesel Cost** | `dieselCostPerLitre`| Number| Current fuel cost (₹/Litre) | `92` |
| **Specific Fuel Rate** | `litresPerHour` | Number| Litres/hour at typical ~75% load | `40` |

#### Subsection C: Solar PV (`solar`)
| Field Label | JSON Key | Data Type | Allowed Values / Units | Realistic Example |
| :--- | :--- | :--- | :--- | :--- |
| **DC Capacity** | `solar.kwpInstalled` | Number | kWp (nameplate DC capacity, $0$ if none) | `250` |
| **Peak Power Output** | `solar.peakPowerKw` | Number | Max generation AC peak (kW, $\approx \text{kWp} \times 0.82$) | `205` |
| **Solar Inverter AC** | `solar.inverterCapacityKw`| Number | Total inverter capacity (kW) | `200` |
| **Annual Generation**| `solar.annualGenerationKwh`| Number | Est. annual kWh ($\approx \text{kWp} \times 1,450$) | `362500` |
| **Solar Type** | `solar.solarType` | String | `'rooftop_on_grid'`, `'rooftop_off_grid'`, `'ground_mounted'`, `'carport'` | `"rooftop_on_grid"` |
| **Net Metering** | `solar.netMetering` | Boolean | `true` (feed-in enabled) / `false` (zero-export) | `true` |
| **Export Tariff** | `solar.exportRatePerKwh`| Number | Feed-in rate (₹/kWh) | `3.50` |
| **Existing Battery** | `solar.existingBattery`| Boolean| `true` if site has legacy battery storage | `false` |
| **Existing Battery kWh**| `solar.batteryKwh` | Number | Existing storage capacity (if any) | `0` |

#### Subsection D: Outage Reliability (`outage`)
| Field Label | JSON Key | Data Type | Allowed Values / Units | Realistic Example |
| :--- | :--- | :--- | :--- | :--- |
| **Outage Impact Class**| `outage.impact` | String | `'classes_stop'`, `'labs_affected'`, `'hostel_water_affected'`, `'hvac_it_down'`, `'exam_work_disrupted'`, `'none'` | `"labs_affected"` |
| **Avg Outages/Month**| `outage.avgOutagesPerMonth`| Number| Integer (count of interruptions/month) | `12` |
| **Avg Duration** | `outage.avgDurationMinutes`| Number| Outage length in minutes | `75` |
| **Outage Impact Notes**| `outage.notes` | String | Impact description | `"Voltage dips cause lab PC reboots, server trips, and hostel water pump interruptions during peak hours."` |

---

### Page 3: Load Inventory (`/survey/[id]/load-inventory`)
*Granular inventory of electrical loads across campus blocks (classrooms, hostels, labs, shared infrastructure).*

*Each load item in `loads[]` contains:*
| Field Label | JSON Key | Data Type | Required? | Allowed Values / Units | Realistic Example |
| :--- | :--- | :--- | :---: | :--- | :--- |
| **Equipment Name** | `equipmentName` | String | **Yes** | Free text name | `"Campus Network Server Rack / AC Split 1.5T"` |
| **Category** | `category` | String | **Yes** | `'hvac'`, `'lighting'`, `'it'`, `'labs'`, `'pumps'`, `'kitchen'`, `'hostel'`, `'ev'`, `'other'` | `"it"` |
| **Quantity** | `quantity` | Number | **Yes** | Integer ($\ge 1$) | `8` |
| **Rated Power** | `ratedKw` | Number | **Yes** | Power per unit in kW | `2.5` |
| **Usage Hours/Day** | `usageHours` | Number | **Yes** | Daily operating hours ($0$ to $24$) | `24` |
| **Days/Week** | `daysPerWeek` | Number | **Yes** | Integer ($1$ to $7$) | `7` |
| **Critical Circuit?**| `isCritical` | Boolean| **Yes** | `true` (essential backup) / `false` | `true` |
| **Utilization Factor**| `utilizationFactor`| Number| Optional | Decimal ($0.5$ to $1.0$, default $0.8$) | `0.85` |
| **Diversity Factor** | `diversityFactor` | Number| Optional | Decimal ($0.5$ to $1.0$, default $0.8$) | `0.90` |
| **Load Type** | `loadType` | String | Optional | `'room'` (block-level) or `'shared'` (central pumps, chillers) | `"shared"` |

---

### Page 4: Meter Readings (`/survey/[id]/meter-readings`)
*Spot meter readings or 15-minute interval power logger data.*

*Each reading item in `readings[]` contains:*
| Field Label | JSON Key | Data Type | Required? | Format / Units | Realistic Example |
| :--- | :--- | :--- | :---: | :--- | :--- |
| **Timestamp** | `readingTimestamp` | String | **Yes** | ISO string: `YYYY-MM-DDTHH:MM:SS` | `"2026-10-10T14:30:00"` |
| **Active Power** | `kw` | Number | **Yes** | Measured kW ($>0$) | `342.5` |
| **Apparent Power** | `kva` | Number | Optional | Measured kVA | `376.4` |
| **Reactive Power** | `kvar` | Number | Optional | Measured kVAR | `156.2` |
| **Power Factor** | `powerFactor` | Number | Optional | Decimal ($0.80$ to $0.99$) | `0.91` |
| **Red Phase Volt** | `voltageR` | Number | Optional | Phase voltage (V) | `231.2` |
| **Yellow Phase Volt**| `voltageY` | Number | Optional | Phase voltage (V) | `230.8` |
| **Blue Phase Volt** | `voltageB` | Number | Optional | Phase voltage (V) | `232.0` |
| **Red Phase Current**| `currentR` | Number | Optional | Amperes per phase | `495.0` |
| **Yellow Phase Current**| `currentY`| Number | Optional | Amperes per phase | `488.0` |
| **Blue Phase Current**| `currentB` | Number | Optional | Amperes per phase | `492.0` |

---

### Page 5: Bills & Tariff Structure (`/survey/[id]/bills-tariff`)
*Historical monthly DISCOM bills and commercial Time-of-Day (ToD) tariff configuration.*

#### Subsection A: Utility Tariff (`tariff`)
| Field Label | JSON Key | Data Type | Required? | Format / Units | Realistic Example |
| :--- | :--- | :--- | :---: | :--- | :--- |
| **Tariff Category** | `tariff.tariffCategory` | String | Optional | Utility classification | `"HT-2 Educational & Institutional"` |
| **Energy Charge** | `tariff.energyChargePerKwh`| Number | **Yes** | ₹/kWh ($>0$) | `8.20` |
| **Demand Charge** | `tariff.demandChargePerKvaMonth`| Number | Optional | ₹/kVA/month | `420` |
| **PF Threshold** | `tariff.pfThreshold` | Number | Optional | Penalty threshold (default 0.90) | `0.90` |
| **Export Rate** | `tariff.exportRatePerKwh`| Number | Optional | Solar export rate (₹/kWh) | `3.50` |
| **ToD Slabs** | `tariff.todSlabs[]` | Array | Optional | 3 slabs (Normal, Peak, Off-Peak) | See structure below |

*Standard ToD Slabs Structure:*
```json
[
  { "name": "Normal Hours", "startHour": 6, "endHour": 18, "ratePerKwh": 8.20 },
  { "name": "Peak Hours", "startHour": 18, "endHour": 22, "ratePerKwh": 11.48 },
  { "name": "Off-Peak Hours", "startHour": 22, "endHour": 6, "ratePerKwh": 6.15 }
]
```

#### Subsection B: Monthly Bills History (`bills[]` Array)
*Array of 4 to 12 consecutive months.*
| Field Label | JSON Key | Data Type | Allowed Values / Units | Realistic Example |
| :--- | :--- | :--- | :--- | :--- |
| **Bill Month** | `billMonth` | String | `YYYY-MM` format | `"2026-08"` |
| **Consumption** | `kwhConsumed` | Number | Total monthly kWh | `142500` |
| **Max Demand** | `maxDemandKva` | Number | Peak recorded kVA demand | `485` |
| **Billed Amount** | `billAmount` | Number | Total invoice in ₹ | `1385000` |
| **Power Factor** | `avgPowerFactor` | Number | Average monthly PF ($0.88$ to $0.98$) | `0.92` |
| **Excess Surcharge Rate**| `excessDemandSurchargePerKva`| Number| Surcharge for exceeding contract demand | `840` |

---

### Page 6: Critical Loads & Backup Requirements (`/survey/[id]/critical-loads`)
*Identifies non-negotiable circuits required during a grid failure and sets the target BESS battery duration.*

| Field Label | JSON Key | Data Type | Required? | Format / Units | Realistic Example |
| :--- | :--- | | :---: | :--- | :--- |
| **Backup Duration** | `backupReq.requiredBackupHours` | Number | **Yes** | Hours ($>0$, typically $2.0$ to $4.0$ hrs) | `3.0` |
| **Total Critical kW** | `backupReq.totalCriticalKw` | Number | Auto/Manual| Sum of selected critical loads (kW) | `86.0` |
| **Total Critical Energy**| `backupReq.totalCriticalKwh` | Number | Auto | $\text{kW} \times \text{Hours}$ | `258.0` |
| **Critical Items** | `criticalLoads[]` | Array | **Yes** | List of circuits with selection | See structure below |

*Critical Load Item (`criticalLoads[]`):*
```json
[
  { "id": "cl-1", "customName": "Campus Data Center & Network Switches", "kw": 22.0, "selected": true },
  { "id": "cl-2", "customName": "Central Library & Emergency Lighting", "kw": 16.0, "selected": true },
  { "id": "cl-3", "customName": "Science & Biotechnology Lab Cold Storage", "kw": 18.0, "selected": true },
  { "id": "cl-4", "customName": "Main Water Boosting Station (Potable / Fire Reserves)", "kw": 15.0, "selected": true },
  { "id": "cl-5", "customName": "Campus Gate, CCTV & Security Operations Desk", "kw": 15.0, "selected": true }
]
```

---

### Page 7: BESS Strategic Objectives (`/survey/[id]/bess-objective`)
*Defines client business drivers that guide the BESS sizing and dispatch algorithm.*

*Available Objectives (Select at least 1, rank by `priorityRank` 1 to 6):*
- `'peak_shaving'`: Peak Shaving / Demand Reduction (Cut high kVA demand penalties)
- `'reduce_dg'`: Reduce DG Usage / Diesel Abatement (Displace high ₹28–₹35/kWh diesel cost)
- `'tod_arbitrage'`: ToD Energy Arbitrage (Charge during cheap off-peak, discharge during peak)
- `'backup'`: Backup Power (Provide UPS-grade emergency power to critical loads)
- `'solar_storage'`: Solar Storage / Self-Consumption (Store surplus midday solar generation)
- `'power_quality'`: Power Quality / PF Correction (Stabilize voltage and avoid PF penalties)

*Structure in `objectives[]`:*
```json
[
  { "id": "obj-1", "objective": "peak_shaving", "priorityRank": 1 },
  { "id": "obj-2", "objective": "reduce_dg", "priorityRank": 2 },
  { "id": "obj-3", "objective": "tod_arbitrage", "priorityRank": 3 },
  { "id": "obj-4", "objective": "backup", "priorityRank": 4 }
]
```

---

### Page 8: Feasibility & Safety Assessment (`/survey/[id]/feasibility`)
*Assesses civil footprint, transport accessibility, cable runs, and compliance with NFPA 855 / CEA safety standards.*

| Field Label | JSON Key | Data Type | Required? | Allowed Values / Units | Realistic Example |
| :--- | :--- | | :---: | :--- | :--- |
| **Area Length** | `feasibility.areaLengthM` | Number | **Yes** | Meters ($>0$) | `12.0` |
| **Area Width** | `feasibility.areaWidthM` | Number | **Yes** | Meters ($>0$) | `7.0` ($84\text{ m}^2$ total plot) |
| **Location Type** | `feasibility.locationType` | String | Optional | `'indoor'`, `'outdoor'`, `'rooftop'` | `"outdoor"` |
| **Floor Level** | `feasibility.floorLevel` | Number | Optional | Integer ($0$ = ground level) | `0` |
| **Distance to Panel** | `feasibility.distanceToPanelM` | Number | Optional\* | Cable run length in meters (\*defaults to 25m nominal if unmeasured) | `35` |
| **Distance to XFMR** | `feasibility.distanceToTransformerM`| Number | Optional\* | Meters from transformer yard (\*defaults to 25m nominal if unmeasured) | `20` |
| **Heavy Truck Access**| `feasibility.truckAccess` | Boolean | Recommended | Road width $\ge 4\text{m}$ for trailer | `true` |
| **50-Ton Crane Access**| `feasibility.craneAccess` | Boolean | Recommended | Vertical and swing clearance | `true` |
| **Max Summer Temp** | `feasibility.ambientTempMaxC` | Number | Optional | Celsius ($30$ to $50^\circ\text{C}$) | `44` |
| **Min Winter Temp** | `feasibility.ambientTempMinC` | Number | Optional | Celsius ($-5$ to $20^\circ\text{C}$) | `6` |
| **Ground Flood Risk** | `feasibility.floodRisk` | String | Optional | `'none'`, `'low'`, `'medium'`, `'high'` | `"low"` |
| **Water Ingress Risk**| `feasibility.waterIngressRisk` | Boolean | Optional | Water seepage probability | `false` |
| **Fire Detection** | `feasibility.fireDetection` | Boolean | Optional | Heat / smoke sensors nearby | `true` |
| **Fire Suppression** | `feasibility.fireSuppression` | Boolean | Optional | Fire hydrant / water hose nearby | `true` |
| **Fire Hydrant Nearby**| `feasibility.fireHydrant` | Boolean | Optional | Dedicated hydrant within 30m | `true` |
| **Combustibles Nearby**| `feasibility.combustiblesNearby`| Boolean | Optional | Combustible material within 3m | `false` |
| **Surveyor Notes** | `feasibility.notes` | String | Optional | Engineering observations | `"Paved concrete yard next to HT substation 1. Good drainage slope and clear crane swing."` |

---

### Page 9: Site Photos & Technical Evidence (`/survey/[id]/photos`)
*Photographic records supporting verification and engineering audit.*

*At least 1 photo is required. Standard Photo Tags (`PhotoTag`):*
- `'bess_location'`: Proposed yard / land area for BESS container
- `'main_panel'`: Main switchgear busbar, rating plate, incomer ACB
- `'transformer'`: Transformer yard rating plate & bushings
- `'meter'`: Utility energy meter & CT/PT ratio plate
- `'dg'`: Generator controller, alternator rating plate
- `'solar_inverter'`: Solar inverter station & AC distribution box
- `'cable_route'`: Pathway & trench route from transformer to BESS location
- `'electrical_room'`: Indoor substation switchgear room
- `'access_road'`: Roadway for heavy delivery trailer
- `'other'`: Additional site evidence

*Structure in `photos[]`:*
```json
[
  {
    "id": "ph-1",
    "surveyId": "srv-001",
    "tag": "bess_location",
    "caption": "Paved gravel yard adjacent to main substation",
    "dataUrl": "data:image/jpeg;base64,...",
    "latitude": 28.4744,
    "longitude": 77.4912,
    "capturedAt": "2026-10-10T11:15:00.000Z",
    "syncStatus": "uploaded"
  }
]
```

---

### Page 10: Summary & Submission (`/survey/[id]/summary`)
*Automated review page that checks completeness across all 9 technical modules.*
- Shows **Survey Completeness Audit Score (%)**.
- Validates mandatory fields:
  1. `institutionName` is set.
  2. `campusName` or `address` is set.
  3. At least one contact method is provided.
  4. `connectionType` is set and Sanctioned Load / Contract Demand $> 0$.
  5. At least one equipment load with `ratedKw > 0` and `quantity > 0`.
  6. At least one meter reading ($>0\text{ kW}$) or electricity bill record exists.
  7. Grid Electricity Tariff Rate ($>0\text{ ₹/kWh}$).
  8. At least one critical load selected and backup duration $> 0\text{ hours}$.
  9. At least one BESS objective selected.
  10. BESS yard length and width $> 0\text{ meters}$.
  11. At least one site photo attached.
- Submits the survey to `/api/surveys/submit`, updating status to `SUBMITTED`.
- Once submitted, unlocks the **Technical Feasibility Report** at `/report/survey/[id]` and routes directly to `/review/survey/[id]` for engineering review.

---

## 4. Benchmark Test Case Scenarios

Use these 3 standard benchmark facilities when generating test datasets:

### Scenario A: Large University Campus (HT Interconnection) — *Canonical Baseline*
- **Institution**: Greenfield Institute of Technology, Greater Noida
- **Connection**: HT 11 kV, Sanctioned: 500 kW, Contract Demand: 555 kVA, Power Factor: 0.90
- **Transformers**: $2 \times 500\text{ kVA}$ (1,000 kVA total step-down capacity)
- **Generators**: $1 \times 250\text{ kVA}$ (200 kW, Diesel, AMF automated, 1.25 hrs/day avg run, SFC: 0.20 L/kWh at 200 kW)
- **Solar PV**: 250 kWp Rooftop On-Grid, Net Metering enabled, export at ₹3.50/kWh
- **Outages**: 12 interruptions/month, 75 minutes average duration (`outage.impact`: `"labs_affected"`)
- **Connected Load**: 485 kW (HVAC split units, laboratories, computer centers, campus lighting, water pumps)
- **Critical Backup**: 86 kW essential circuits, target 3.0 hours duration ($258\text{ kWh AC}$)
- **Tariff**: HT-2 Institutional, Base: ₹8.20/kWh, Demand Charge: ₹420/kVA/month, Peak ToD: ₹11.48/kWh
- **BESS Yard**: Outdoor Ground, $12\text{m} \times 7\text{m} = 84\text{ m}^2$, $35\text{ m}$ to panel, clear truck/crane access
- **Objectives**: Priority 1: Peak Shaving; Priority 2: DG Abatement; Priority 3: ToD Arbitrage; Priority 4: Backup
- **Engine Sizing Result (V5.3 Reconciled)**:
  - *Baseline Dynamic Multi-Use*: **87 kW PCS / 418 kWh installed** (8 packs $\times$ 52.25 kWh / 411 kWh model)
  - *Dedicated Protected Reserve*: **87 kW PCS / 731.5 kWh installed** (14 packs $\times$ 52.25 kWh / 690 kWh Profile A / 696 kWh Profile B nominal)

### Scenario B: Medical College & Hospital Complex (Critical 24/7 Continuity)
- **Institution**: Metro City Medical College & Research Hospital, Bangalore
- **Connection**: HT 11 kV, Sanctioned: 600 kW, Contract Demand: 670 kVA, Power Factor: 0.92
- **Transformers**: $2 \times 750\text{ kVA}$
- **Generators**: $2 \times 500\text{ kVA}$ (Redundant hospital backup, 2.0 hrs/day run)
- **Solar PV**: 150 kWp Rooftop, Captive zero-export
- **Outages**: 6 interruptions/month, 45 minutes avg duration (`outage.impact`: `"classes_stop"`)
- **Connected Load**: 640 kW (ICU, OT chillers, diagnostics MRI/CT, sterile lighting, IT servers)
- **Critical Backup**: 140 kW priority hospital circuits, target 4.0 hours duration ($\approx 560\text{ kWh AC}$)
- **Tariff**: HT Commercial, Base: ₹9.10/kWh, Demand Charge: ₹520/kVA/month
- **BESS Yard**: Outdoor Ground, $18\text{m} \times 8\text{m} = 144\text{ m}^2$, $25\text{ m}$ to substation, full NFPA fire suppression
- **Objectives**: Priority 1: Backup Power; Priority 2: Peak Shaving; Priority 3: DG Abatement

### Scenario C: Suburban College / Training Academy (LT Low-Tension Connection)
- **Institution**: Apex Regional Academy of Vocational Studies, Jaipur
- **Connection**: LT 415 V, Sanctioned: 42 kW, Contract Demand: 48 kVA, Power Factor: 0.88
- **Transformers**: None owned (fed from utility roadside distribution transformer)
- **Generators**: $1 \times 40\text{ kVA}$ (Manual transfer, 3.0 hrs/day run during summer cuts)
- **Solar PV**: 30 kWp Rooftop On-Grid
- **Outages**: 22 interruptions/month, 120 minutes avg duration (`outage.impact`: `"classes_stop"`)
- **Connected Load**: 46 kW (Workshops, classrooms, administrative offices)
- **Critical Backup**: 15 kW, target 3.5 hours duration ($\approx 52.5\text{ kWh AC}$)
- **Tariff**: LT Commercial, Base: ₹7.80/kWh, Demand Charge: ₹280/kVA/month
- **BESS Yard**: Outdoor Ground, $6\text{m} \times 5\text{m} = 30\text{ m}^2$, truck access yes, crane access yes
- **Objectives**: Priority 1: DG Abatement; Priority 2: Backup Power; Priority 3: Solar Storage

---

## 5. Master JSON Seed Payload Structure (`SurveyRecord`)

Send this exact JSON structure to generate a complete mock record file conforming to the latest codebase:

```json
{
  "survey": {
    "id": "srv-001",
    "createdBy": "usr-001",
    "institutionName": "Greenfield Institute of Technology",
    "institutionType": "university",
    "campusName": "Main Technology Campus",
    "address": "Plot 12, Knowledge Park III, Greater Noida, UP 201306",
    "latitude": 28.4744,
    "longitude": 77.4912,
    "contactName": "Col. Rajesh Sharma (Director - Infrastructure)",
    "contactPhone": "+91 98765 43210",
    "contactEmail": "estate.office@greenfield.edu.in",
    "surveyorName": "Ravi Kumar",
    "surveyorPhone": "+91 98111 22334",
    "surveyDate": "2026-10-10",
    "status": "draft",
    "completionPct": 100,
    "dataQualityFlags": [],
    "createdAt": "2026-10-10T09:00:00.000Z",
    "updatedAt": "2026-10-10T12:00:00.000Z",
    "localVersion": 1,
    "syncStatus": "local"
  },
  "electrical": {
    "id": "ei-srv-001",
    "surveyId": "srv-001",
    "connectionType": "HT",
    "supplyVoltage": 11,
    "sanctionedLoadKw": 500,
    "contractDemandKva": 555,
    "powerFactor": 0.90,
    "transformerKva": 500,
    "transformerCount": 2,
    "meterType": "Secure Premier 300 Smart TOD",
    "utilityProvider": "PVVNL (Paschimanchal Vidyut)"
  },
  "dgSets": [
    {
      "id": "dg-1",
      "surveyId": "srv-001",
      "label": "DG-1 (Main Academic Substation)",
      "kvaRating": 250,
      "powerFactor": 0.80,
      "kwRatingDerived": 200,
      "fuelType": "diesel",
      "autoChangeover": true,
      "avgRunHoursDay": 1.25,
      "dieselCostPerLitre": 92,
      "litresPerHour": 40
    }
  ],
  "solar": {
    "id": "sol-srv-001",
    "surveyId": "srv-001",
    "kwpInstalled": 250,
    "peakPowerKw": 205,
    "annualGenerationKwh": 362500,
    "inverterCapacityKw": 200,
    "solarType": "rooftop_on_grid",
    "netMetering": true,
    "exportRatePerKwh": 3.50,
    "existingBattery": false,
    "batteryKwh": 0
  },
  "outage": {
    "id": "out-srv-001",
    "surveyId": "srv-001",
    "impact": "labs_affected",
    "avgOutagesPerMonth": 12,
    "avgDurationMinutes": 75,
    "notes": "Grid feeder trips during summer afternoon peak due to substation thermal overloading."
  },
  "loads": [
    {
      "id": "ld-1",
      "surveyId": "srv-001",
      "category": "hvac",
      "equipmentName": "1.5 Ton Split Inverter AC",
      "quantity": 80,
      "ratedKw": 1.65,
      "usageHours": 8,
      "daysPerWeek": 6,
      "isCritical": false,
      "utilizationFactor": 0.75,
      "diversityFactor": 0.80,
      "loadType": "room"
    },
    {
      "id": "ld-2",
      "surveyId": "srv-001",
      "category": "lighting",
      "equipmentName": "LED Panel Troffers (40W)",
      "quantity": 250,
      "ratedKw": 0.04,
      "usageHours": 10,
      "daysPerWeek": 6,
      "isCritical": true,
      "utilizationFactor": 0.90,
      "diversityFactor": 0.85,
      "loadType": "room"
    },
    {
      "id": "ld-3",
      "surveyId": "srv-001",
      "category": "it",
      "equipmentName": "Campus Network & Server Racks",
      "quantity": 8,
      "ratedKw": 2.5,
      "usageHours": 24,
      "daysPerWeek": 7,
      "isCritical": true,
      "utilizationFactor": 0.90,
      "diversityFactor": 0.95,
      "loadType": "shared"
    },
    {
      "id": "ld-4",
      "surveyId": "srv-001",
      "category": "pumps",
      "equipmentName": "Domestic Water Supply Pumps",
      "quantity": 2,
      "ratedKw": 7.5,
      "usageHours": 4,
      "daysPerWeek": 7,
      "isCritical": true,
      "utilizationFactor": 0.90,
      "diversityFactor": 0.90,
      "loadType": "shared"
    }
  ],
  "readings": [
    { "id": "mr-1", "readingTimestamp": "2026-10-10T06:00:00", "kw": 82.5, "kva": 91.6, "powerFactor": 0.90 },
    { "id": "mr-2", "readingTimestamp": "2026-10-10T10:30:00", "kw": 312.0, "kva": 346.6, "powerFactor": 0.90 },
    { "id": "mr-3", "readingTimestamp": "2026-10-10T14:30:00", "kw": 365.0, "kva": 405.5, "powerFactor": 0.90 },
    { "id": "mr-4", "readingTimestamp": "2026-10-10T19:30:00", "kw": 195.0, "kva": 216.6, "powerFactor": 0.90 },
    { "id": "mr-5", "readingTimestamp": "2026-10-10T23:30:00", "kw": 95.0, "kva": 105.5, "powerFactor": 0.90 }
  ],
  "bills": [
    { "id": "b-1", "surveyId": "srv-001", "billMonth": "2026-05", "kwhConsumed": 125000, "maxDemandKva": 460, "billAmount": 1180000, "avgPowerFactor": 0.91 },
    { "id": "b-2", "surveyId": "srv-001", "billMonth": "2026-06", "kwhConsumed": 142500, "maxDemandKva": 485, "billAmount": 1385000, "avgPowerFactor": 0.92 },
    { "id": "b-3", "surveyId": "srv-001", "billMonth": "2026-07", "kwhConsumed": 138000, "maxDemandKva": 475, "billAmount": 1320000, "avgPowerFactor": 0.91 },
    { "id": "b-4", "surveyId": "srv-001", "billMonth": "2026-08", "kwhConsumed": 131000, "maxDemandKva": 465, "billAmount": 1240000, "avgPowerFactor": 0.92 }
  ],
  "tariff": {
    "id": "tar-srv-001",
    "surveyId": "srv-001",
    "tariffCategory": "HT-2 Institutional",
    "energyChargePerKwh": 8.20,
    "demandChargePerKvaMonth": 420,
    "pfThreshold": 0.90,
    "exportRatePerKwh": 3.50,
    "todSlabs": [
      { "name": "Normal Hours", "startHour": 6, "endHour": 18, "ratePerKwh": 8.20 },
      { "name": "Peak Hours", "startHour": 18, "endHour": 22, "ratePerKwh": 11.48 },
      { "name": "Off-Peak Hours", "startHour": 22, "endHour": 6, "ratePerKwh": 6.15 }
    ]
  },
  "criticalLoads": [
    { "id": "cl-1", "surveyId": "srv-001", "customName": "Campus Data Center & Network Switches", "kw": 22.0, "selected": true },
    { "id": "cl-2", "surveyId": "srv-001", "customName": "Central Library & Emergency Lighting", "kw": 16.0, "selected": true },
    { "id": "cl-3", "surveyId": "srv-001", "customName": "Science & Biotechnology Lab Cold Storage", "kw": 18.0, "selected": true },
    { "id": "cl-4", "surveyId": "srv-001", "customName": "Main Water Boosting Station (Potable / Fire Reserves)", "kw": 15.0, "selected": true },
    { "id": "cl-5", "surveyId": "srv-001", "customName": "Campus Gate, CCTV & Security Operations Desk", "kw": 15.0, "selected": true }
  ],
  "backupReq": {
    "id": "br-srv-001",
    "surveyId": "srv-001",
    "requiredBackupHours": 3.0,
    "totalCriticalKw": 86.0,
    "totalCriticalKwh": 258.0
  },
  "objectives": [
    { "id": "obj-1", "surveyId": "srv-001", "objective": "peak_shaving", "priorityRank": 1 },
    { "id": "obj-2", "surveyId": "srv-001", "objective": "reduce_dg", "priorityRank": 2 },
    { "id": "obj-3", "surveyId": "srv-001", "objective": "tod_arbitrage", "priorityRank": 3 },
    { "id": "obj-4", "surveyId": "srv-001", "objective": "backup", "priorityRank": 4 }
  ],
  "feasibility": {
    "id": "fs-srv-001",
    "surveyId": "srv-001",
    "areaLengthM": 12.0,
    "areaWidthM": 7.0,
    "locationType": "outdoor",
    "floorLevel": 0,
    "distanceToPanelM": 35.0,
    "distanceToTransformerM": 20.0,
    "truckAccess": true,
    "craneAccess": true,
    "ambientTempMaxC": 44,
    "ambientTempMinC": 6,
    "floodRisk": "low",
    "waterIngressRisk": false,
    "fireDetection": true,
    "fireSuppression": true,
    "fireHydrant": true,
    "combustiblesNearby": false,
    "notes": "Paved flat ground adjacent to Substation 1. Heavy trailer turning radius verified."
  },
  "photos": [
    {
      "id": "ph-1",
      "surveyId": "srv-001",
      "tag": "bess_location",
      "caption": "Paved yard for containerized BESS",
      "capturedAt": "2026-10-10T10:15:00.000Z",
      "syncStatus": "uploaded"
    },
    {
      "id": "ph-2",
      "surveyId": "srv-001",
      "tag": "main_panel",
      "caption": "Main LT Switchgear Panel & Incomer ACB",
      "capturedAt": "2026-10-10T10:25:00.000Z",
      "syncStatus": "uploaded"
    },
    {
      "id": "ph-3",
      "surveyId": "srv-001",
      "tag": "transformer",
      "caption": "Substation 500 kVA Transformer Yard",
      "capturedAt": "2026-10-10T10:35:00.000Z",
      "syncStatus": "uploaded"
    },
    {
      "id": "ph-4",
      "surveyId": "srv-001",
      "tag": "meter",
      "caption": "Utility Energy TOD Meter",
      "capturedAt": "2026-10-10T10:45:00.000Z",
      "syncStatus": "uploaded"
    }
  ]
}
```
