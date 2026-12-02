# BESStimate — Formula Audit, Engineering Corrections & Real-World Test Pack

**Prepared:** 10 October 2026  
**Scope:** The formula register, field mapping, formula examples, known code observations and test matrix in the supplied `Pasted markdown(20261010-082840).md`, cross-checked against the supplied LITH-ON product catalogue and the 1.5 GWh utility BESS proposal.

## 1. Scope and confidence

This is an independent **mathematical and engineering review of the formulas documented in the supplied audit notes**. The actual BESStimate source files and a running instance were not included as files in this chat, so statements about source-code execution, database persistence, and the exact current UI output still need to be verified in the repository/live app. Do not treat the synthetic test values below as measured data from a real customer site or as a final engineering design.

The two PDFs cover different product scales. The product catalogue's pages 20–22 describe NESS wall-mount/stackable batteries in the roughly 4.8–5.12 kWh-per-unit class. The utility proposal describes 5 MWh containers and 20 MWh / 10 MW clusters. Keep those product families, efficiencies, warranties, capacity limits and prices separate in BESStimate configuration.

## 2. Executive findings

**Overall verdict: the arithmetic for several basic conversions is correct, but the current documented model is not yet safe to rely on for a customer-facing technical/economic recommendation without the fixes and tests below.** The largest concern is not a single typo; it is inconsistent energy boundaries and hardware constraints across sizing, value streams, CAPEX and the BOM.

### Fix before using outputs as engineering advice (P0)

1. **Separate observed DG runtime from required backup autonomy.** `avgRunHoursDay` is not an outage duration. A daily average of 0.5 hours does not mean a customer wants 0.5 hours of battery backup. The documented auto-sync can overwrite `backupReq.requiredBackupHours`; remove that side effect.
2. **Constrain demand-shaving value by inverter power.** The documented demand-savings formula can credit a kWh-sized battery with more kVA of shaving than the inverter can deliver. For the baseline case below, it suggests 144 kVA from energy alone while the 87 kW recommended inverter can supply only about 96.7 kVA at PF 0.90 (before any further limits).
3. **Define the battery-energy boundary and end-of-life basis.** Nameplate DC kWh, usable DC kWh, and deliverable AC kWh are not interchangeable. Use a specified discharge efficiency and end-of-life state of health (SOH); use `sqrt(RTE)` only when the stated round-trip efficiency boundary and symmetric-loss assumption justify it.
4. **Fix CAPEX completeness.** The default `costPerKw = 0` omits PCS/inverter cost. CAPEX should include explicitly itemized battery, PCS, HVAC/cooling, BMS/EMS, fire protection, electrical balance of plant, installation, civil works, integration, taxes and exclusions—each with a clear scope.
5. **Fix quantity handling and invalid input guards.** The documented `max(1, qtyPerRoom * roomCount)` creates at least one appliance even if the input quantity/count is zero. That can fabricate load. Also guard zero kVA before calculating PF.
6. **Do not call five spot readings a true load factor.** A few snapshots are useful for a rough profile and peak detection, but not for a representative average/load factor. Prefer 15-minute or 30-minute interval data spanning representative operating days.

### Fix before relying on savings/payback (P1)

- Model hourly or interval dispatch, SOC limits, charge/discharge power, cycle throughput, reserve SOC, time windows and actual tariff rules. Prorating independent savings by energy allocation is not a substitute for a dispatch simulation.
- Calculate demand charge savings from the actual monthly bill rule and observed billing peaks; not simply a flat kVA reduction × rate × 12 if a contracted-demand floor, minimum billed demand, ratchets or seasonal terms apply.
- Separate actual marginal energy charges from blended invoice rate. A total bill divided by kWh includes non-energy line items if those are in the invoice.
- Replace fixed solar assumptions (0.82 performance ratio, 4.5 peak-sun-hours and 30% export) with measured/estimated interval solar surplus and a configurable scenario assumption. Make solar charge/discharge energy boundaries consistent. The field mapping also appears to carry export rate in both `solar.exportRatePerKwh` and `tariff.exportRatePerKwh`; define one canonical field and a visible precedence rule.
- Replace the universal battery/product cut-offs with verified, product-specific power/energy module increments, C-rate, voltage, compatible PCS and install-clearance rules.
- Build a canonical assumptions object used by both the engine, reports and engineer overrides. The notes document ₹22,000/kWh in `assumptions.ts` but ₹15,000/kWh in the engineer review default.
- The formula register references `F-LOAD-02`, `F-LOAD-06` and other calculations without fully documenting them. Complete the register before calling it exhaustive.

## 3. Formula-by-formula audit

Status key: **OK** = sound under stated assumptions; **Conditional** = math works but assumptions/inputs must be made explicit; **Needs change** = misleading or can produce materially wrong outputs; **Unverified** = formula/register or implementation is incomplete in the supplied notes.

| Formula ID | Status | Audit finding | Recommended change |
|---|---|---|---|
| `F-ELEC-01` Contract demand = round(kW / PF) | Conditional | Dimensionally correct if sanctioned load is active kW and the entered PF is representative. Utility-sanctioned load and contract demand are separate tariff/connection values, so the derived value must not silently replace the bill/utility-approved contract demand. | Show it as a suggested estimate; separately capture the approved contract demand from the utility bill. Validate PF in `(0,1]`. |
| `F-ELEC-02` DG kW = kVA × PF | OK | Correct conversion from apparent to active power when PF is the assumed operating PF. Rounding early loses precision. | Keep decimal precision internally; round display only. Store rated kVA, measured operating kW and fuel curve separately. |
| `F-ELEC-04` Outage duration = maximum DG hours/day | **Needs change** | Generator run time/day is not the same as the desired or measured outage duration. The documented cross-page overwrite can silently change Page 6 backup autonomy. | Remove overwrite. Store `dgRunHoursPerDay`, `outageCount`, `outageDurationDistribution` and `requiredBackupHours` independently. |
| `F-LOAD-01` Quantity = max(1, qty/room × room count) | **Needs change** | `max(1, …)` creates one unit when the true quantity is zero; valid data are silently changed. | Use the actual validated product; allow zero only if intentional, otherwise show a validation error. Do not force a minimum of one in the calculation. |
| `F-LOAD-04` Diversity factor based only on room count | Conditional / weak assumption | Arithmetic is simple but the bands 0.70/0.75/0.85/1.00 are heuristics, not a defensible substitute for measured coincidence or equipment duty cycles. A room-count factor applied to every appliance group can understate or overstate peak. | Make factors configurable and labeled “rough estimate”; prefer per-category coincidence assumptions or interval load data. Track why an assumption was used. |
| `F-LOAD-05` Sum(quantity × rated kW × utilization × diversity) | Conditional | Arithmetic is sound for a rough coincident estimate, but the result is not necessarily the facility's operating **peak**. Applying both utilization and diversity can double-derate loads. The supplied notes name `mock-data.ts` as the source, so verify that real user inputs—not mock values—drive the metric. | Call it an estimated coincident load; show connected kW separately; compare against measured interval peak and flag large discrepancies. Test that adding/editing rows recalculates live. |
| `F-METER-04` Average of spot kW readings ÷ maximum spot kW | **Needs change for sparse spot data** | This only approximates load factor when readings are dense and representative. Five snapshots over a day do not provide a proper period-average load. | Calculate true load factor as interval energy ÷ (period peak kW × period hours), using consistent data intervals. Label snapshot ratio as a “spot-sample ratio” if retained. |
| `F-METER-06` PF = round(kW / kVA to 2 decimals), capped at 1 | Conditional | Correct as a simultaneous spot estimate if kW and kVA are nonnegative and kVA > 0. Dividing by zero is unsafe; clipping only above 1 hides bad data rather than explaining it. | Reject `kVA <= 0` when kW > 0; validate `0 < kW/kVA <= 1` within measurement tolerance; display invalid readings rather than silently clamp. |
| `F-BILL-05` Blended tariff = total invoice ÷ total kWh | Conditional | Arithmetic is correct, but the result is an average all-in ₹/kWh only if the invoice totals are defined. It is not necessarily the marginal charge avoided by saving one kWh. | Store bill line items separately: energy, demand, fixed, fuel adjustment, wheeling, taxes, penalties, export credit. Use the actual marginal energy charge for dispatch economics. |
| `F-BILL-06` Excess surcharge = max(0, demand − contract demand) × rate | Conditional | Correct only for a tariff that really charges a linear ₹/kVA on demand above a threshold. Utility tariffs may use a multiplier, minimum billing demand or a different calculation. | Configure the exact tariff rule and apply it month by month using bill evidence. Do not infer it from a generic default rate. |
| `F-SIZE-01` Backup AC energy = critical kW × backup hours | OK with conditions | Correct for a steady load and an AC-side energy target. It does not include motor starts, load steps, power factor, inverter losses if the input boundary is different, or variation in the critical load. | State the boundary as “AC kWh delivered to listed critical loads”; separately model surge power, PF/kVA and load variation. |
| `F-SIZE-02` Single-trip efficiency = sqrt(RTE) | Conditional | Mathematically follows if RTE is a round-trip efficiency and charge/discharge losses can reasonably be treated symmetrically. It is not automatically the actual discharge efficiency. | Use vendor-guaranteed AC discharge efficiency or a validated system model. Keep cell, DC, PCS and AC-to-AC efficiency boundaries explicit. |
| `F-SIZE-04` Nominal battery energy = usable AC energy ÷ (DoD × sqrt(RTE)) × 1.10 | **Needs change to define EOL basis** | The present math follows the stated “multiply by 1.10” assumption, but a 10% multiplier is not the same as explicitly sizing for a guaranteed residual SOH. For 10% capacity fade use `SOH_EOL = 0.90` and divide by it; for 80% end-of-life SOH, divide by 0.80. The efficiency boundary must also be fixed. | Suggested form: `E_nom_DC = E_AC_required / (DoD × η_discharge × SOH_EOL)` plus separately defined auxiliaries/derating if not already included in η. Derive `SOH_EOL` from product warranty/guarantee. |
| `F-SIZE-05` Peak shaving = min(max(excess kVA×PF, 20% peak kVA×PF), 40% contract kVA×PF) | Conditional / weak sizing heuristic | Converts kVA to kW consistently, but the fixed 20% buffer can recommend shaving even with no target demand reduction or economic benefit. The 40% cap is a heuristic. The formula does not model the 15/30-minute demand interval or battery SOC at that time. | Ask for target billing demand and interval peak. Limit output by PCS kW, kVA/PF, discharge duration, SOC and the actual tariff. Remove arbitrary percentages or make them explicit scenario assumptions. |
| `F-SIZE-06` Peak-shave energy = power × assumed 2 hours; convert to nominal kWh | Conditional | Dimensional math is fine; a fixed two-hour duration may not cover the customer's actual peak window. Rounding/efficiency boundary must be consistent with backup sizing. | Obtain the peak-event duration or model a conservative interval; use the same η/DoD/SOH definitions throughout. |
| `F-SIZE-08` Solar energy = kWp × 0.82 × 4.5 h × 30% export | Conditional / weak assumption | A useful screening approximation, not a reliable site calculation. It assumes fixed performance ratio, peak-sun hours and export fraction; ignores actual load during PV hours, monthly seasonality, inverter clipping and net-metering rules. | Prefer interval PV/load data and actual export. Otherwise expose PR, yield and export fraction as editable assumptions with low/base/high scenarios. |
| `F-SIZE-09A` Minimum power/energy | Conditional | Simple ceilings are mathematically correct but minimum inverter power from continuous kW alone ignores PF, kVA, motor start, surge and inverter overload-duration limits. | Add kVA/PF and transient-start requirements; choose an actual compatible inverter rating, not an arbitrary integer kW. Respect minimum module increments. |
| `F-SIZE-09B` Recommended = max(critical backup energy, peak-shave + solar-shift energy) | **Needs dispatch clarification** | The max/sum logic assumes peak-shaving and solar energy need to be added but backup energy can be ignored whenever those sum higher. It does not define a protected backup reserve or show whether the same energy is available for overlapping use cases. | Design a usable capacity with a protected backup reserve and simulate the operating schedule. Do not mix independent energy targets without an explicit priority/SOC policy. |
| `F-SIZE-09C` Extended = recommended × 1.20 | Conditional; example mismatch | 20% scaling is a legitimate scenario margin if clearly identified. In the supplied example, extended power is calculated from 86.4 kW, while the stated formula uses `P_rec = 87 kW`. This gives 104 kW vs the consistent `ceil(87 × 1.20) = 105 kW`. | Calculate extended sizing from the rounded/selected Recommended package actually passed to the BOM. Round to vendor rating/module increments. |
| `F-SIZE-10` Delivered autonomy = nominal × DoD × sqrt(RTE) ÷ 1.10 ÷ critical kW | Conditional | It algebraically reverses the current sizing rule, so it can appear to validate the target by construction. It inherits the same ambiguous efficiency and aging-reserve assumptions. | Calculate delivered AC energy from the actual product discharge curve, DoD, EOL SOH, power/temperature derating and auxiliaries, then divide by critical kW. |
| `F-VAL-01` DG displacement savings | Conditional / materially incomplete | The SFC calculation `L/h ÷ rated kW` is only valid if the litres/hour applies at the same kW output. DG fuel use varies by loading. It assumes average daily DG runtime repeats 365 days/year and does not fully model load overlap, BESS power, recharge source or battery degradation cost. | Use measured fuel L/h versus load (or OEM fuel curve), actual DG-on intervals, actual critical/load demand and an explicit charge source. Subtract round-trip losses and degradation cost. |
| `F-VAL-02` Demand charge + surcharge savings | **Needs change** | Energy duration can constrain kVA only if the battery can deliver that energy during the actual event. The documented formula lacks a PCS-power limit. With the test case, it produces 144 kVA from energy/peak limits but a 87 kW PCS at PF 0.90 can deliver only about 96.7 kVA. Also, month-based surcharge annualization is unreliable when months are seasonal. | `kVA_shave ≤ min(E_AC_available/(t_peak × PF), PCS_kW/PF, tariff/peak limit)`. Compute actual bill savings by month from the tariff formula and a simulated/observed shaved peak. |
| `F-VAL-03` ToD arbitrage savings | Conditional | `peak rate − off-peak rate/RTE` is consistent for one delivered kWh if rates and RTE share the same AC boundary. Fixed 300 days and one cycle/day are not site facts; needs power, time-window and reserve constraints. | Use actual tariff windows/calendar and dispatchable energy after backup reserve; use a configurable operating-day/cycle schedule and include degradation cost. |
| `F-VAL-04` Solar-shift savings | Conditional / boundary risk | `import tariff × RTE − export tariff` can be correct per kWh of solar AC input stored. However, `E_stored` is capped by a BESS energy number without clearly stating whether that is charge-input or discharge-output energy. Fixed 365 days and 30% export may overstate benefit. | Use one explicit boundary for charge-input and discharge-output kWh. Benefit per interval = avoided grid imports − foregone export credit − degradation cost. |
| `F-VAL-05` Priority stacked dispatch | **Needs change for bankable economics** | A daily throughput cap avoids some double counting, but scaling independent savings linearly by allocated kWh is not accurate for demand charges, outage events, solar windows or other threshold-based savings. A daily cap is not a time-resolved dispatch model. | Implement interval dispatch with SOC, power, energy, charge source, backup reserve, tariff windows, unavailable periods and cycle/degradation cost. Recompute each value stream from the actual dispatch schedule. |
| `F-FIN-01` CAPEX = kWh cost + kW cost | **Needs change** | Algebra is correct but default `costPerKw = 0` makes PCS/inverter cost zero. It can omit HVAC/cooling, fire, EMS/BMS, switchgear, transformer, cabling, civil, commissioning, warranty, logistics, taxes and exclusions. Notes show ₹22,000/kWh in assumptions but ₹15,000/kWh in engineer review. | Use option-specific vendor BOM pricing and clear inclusions/exclusions; do not permit silent zero for material line items. Recalculate after an engineer override and show the active assumptions/version. |
| `F-FIN-02` O&M = CAPEX × 2% | Conditional | Arithmetic is correct if 2% is a justified annual assumption on the defined CAPEX base. It is not a universal O&M rate. | Use product/vendor and contract-specific O&M, inverter replacement, cooling, insurance and service costs; use separate fixed and variable costs where needed. |
| `F-FIN-03` Payback = CAPEX ÷ (savings − O&M) | OK as simple-payback arithmetic; incomplete finance model | Correct for positive constant annual net cashflow. It is undefined/non-finite if net cashflow ≤ 0. It ignores degradation, replacement, escalation, discount rate, tax, financing and residual value. | Return explicit `Not viable / no positive payback` for nonpositive cashflow. For investment decisions, add NPV, IRR, discounted payback and year-by-year degradation/replacement. |
| `F-GATE-01..` Technical gates | Unverified from formula register | The list does not give each threshold/equation and its units. Area alone is not a real site-layout check; it needs footprint, clearance, separation, access, cable route and fire response/access. | Publish each gate's rule, units, threshold source, severity and override authority. Add actual product footprint/clearance and site safety review. |

## 4. Corrected core equations to adopt

These are recommended calculation contracts; exact implementation should match actual product and tariff documents.

### Electrical / loads

- `P_DG_kW = DG_kVA × operating_PF`; preserve precision internally.
- `P_connected_kW = Σ(quantity_i × nameplate_kW_i)`.
- `P_estimated_coincident_kW = Σ(quantity_i × nameplate_kW_i × utilization_i × coincidence_i)`. Label it an estimate, not a measured peak.
- `PF = kW/kVA` only when kW and kVA are simultaneous and `kVA > 0`.
- Use dense interval readings to calculate `LoadFactor = interval_energy_kWh / (measured_peak_kW × interval_hours)` for the same period.

### Battery capacity and inverter

- `E_AC_required_backup = Σ(critical_load_kW) × requested_backup_hours`, then add any explicitly modeled load profile/auxiliary requirements.
- Define `η_discharge` at a stated AC/DC boundary. If only AC-to-AC RTE is known, `sqrt(RTE)` is a stated approximation, not a universal identity.
- `E_nominal_DC = E_AC_required / (DoD × η_discharge × SOH_EOL)` when those variables have not already included auxiliary/temperature derating. Add separate derating factors only if they are not already included elsewhere.
- `P_PCS_kW` must satisfy continuous kW, required kVA/PF, motor-start/inrush, overload-duration and N-1/redundancy needs.
- `P_shave_kW ≤ min(P_PCS_kW, E_AC_available / peak_duration_hours, max_allowed_by_grid_and_tariff)`; `kVA_shave = P_shave_kW / PF` when PF is appropriate and stable.
- Round sizing to **available product increments** and check C-rate: `P_BESS_kW ≤ E_BESS_kWh × permitted_C_rate` subject to vendor details.

### Economics

- **DG:** use actual avoided generator kWh/fuel consumption over outage intervals, minus the chosen source's recharge cost and degradation cost.
- **Demand:** compute old bill and simulated post-BESS bill using the actual demand-charge rules each billing month.
- **ToD:** sum interval charge cost and discharge value in the relevant tariff periods, including RTE, energy limits, PCS limits and cycle cost.
- **Solar:** charge only from actual surplus/exportable solar, respect battery charge limits and the solar export tariff; compare against the correct foregone export credit.
- **Total savings:** derive from one shared, chronological dispatch simulation. Do not sum four independent “maximum potential” savings estimates.
- **Payback:** if `annual_net_cashflow ≤ 0`, report no positive simple payback. Add NPV/IRR only after an annual cashflow model is defined.

## 5. Primary reproducible test case — synthetic university campus

The values below are **synthetic but plausible test inputs**, not measurements from an actual institution. They are internally aligned enough to test the normal submission path and expose sizing/economic issues. Replace the sample bills, tariffs, DG data and site measurements before using the report for any customer.

### Page 1 — Site information

| Field | Value to enter |
|---|---|
| Institution Name | BESStimate Synthetic Test Campus |
| Institution Type | university |
| Campus / Branch | Main Campus — Test Data Set A |
| Address | Synthetic Test Campus, Noida, Uttar Pradesh, India |
| GPS latitude / longitude | Leave blank for this baseline; do not invent site coordinates |
| Contact Person | Test Facilities Manager |
| Contact Phone | 9999999999 *(synthetic placeholder; do not use for a customer record)* |
| Contact Email | facilities@example.com |
| Surveyor Name | BESStimate QA Surveyor |
| Surveyor Phone | 9999999999 *(synthetic placeholder)* |
| Survey Date | 2026-10-10 |

### Page 2 — Electrical infrastructure

| Field | Value to enter | Check / note |
|---|---:|---|
| Connection type | HT | |
| Sanctioned load | 600 kW | |
| Power factor | 0.90 | |
| Contract demand | 667 kVA | 600 / 0.90 = 666.67, rounded to 667. This is only a plausible synthetic value; the real value must come from the utility bill. |
| Transformer rating / count | 1000 kVA / 1 | |
| Meter type / make | Three-phase smart TOD meter (test) | Clearly synthetic text |
| DG 1 label | DG-1 — Campus backup | |
| DG 1 rating / PF | 250 kVA / 0.80 | Active rating = 200 kW |
| DG 1 average runtime | 0.5 h/day | Do not let this overwrite the requested backup target on Page 6 |
| DG 1 diesel cost | ₹92/L | Replace with current invoice price for a real site |
| DG 1 fuel use | 40 L/h | Approximate test input only; verify against an OEM fuel curve or measured consumption |
| Installed solar | 100 kWp | |
| Solar peak output | 82 kW | Screening value based on 0.82 output ratio |
| Solar inverter capacity | 80 kW AC | Test input; verify actual nameplate |
| Solar annual generation | 134,685 kWh/year | Equals 100 × 0.82 × 4.5 × 365 under the simplified assumptions |
| Net metering | Yes | |
| Solar export/feed-in rate | ₹3.50/kWh | Test tariff only |
| Average outages | 12/month | |
| Typical outage duration | 75 minutes (1.25 hours) | Separate from the backup autonomy customer wants |
| Outage notes | Synthetic profile: intermittent grid outages; DG used during some outages | |

### Page 3 — Load inventory

For room-builder rows, create a room block, enter the room count and units per room, then check that the resulting **total quantity** is correct. For central plant rows, enter the total plant quantity and the normal running kW used by your form.

| Equipment / block | Entry mode | Quantity | Rated / running kW per item | Hours/day | Category | Critical flag in load inventory? |
|---|---|---:|---:|---:|---|---|
| Academic classroom split ACs | 30 rooms × 2 per room | 60 | 1.65 | 8 | HVAC | No |
| Classroom LED lights | 30 rooms × 12 per room | 360 | 0.04 | 8 | Lighting | No; use only the specific emergency circuits in Page 6 |
| Classroom fans | 30 rooms × 4 per room | 120 | 0.075 | 8 | HVAC / fans | No |
| Computer lab PCs | 2 labs × 30 per lab | 60 | 0.15 | 8 | IT | No |
| Computer lab split ACs | 2 labs × 2 per lab | 4 | 1.65 | 8 | HVAC | No |
| Library HVAC plant | Central plant | 1 | 25 | 10 | HVAC | No |
| Central chiller / HVAC plant | Central plant | 1 | 110 | 10 | HVAC | No |
| Additional AHU / ventilation plant | Central plant | 1 | 30 | 10 | HVAC | No |
| Domestic water pumps | Central plant | 2 | 7.5 | 3 | Pumps | No; list the selected essential pump load once on Page 6 |
| Lift motors | Central plant | 2 | 7.5 | 2 | Other / motors | No |
| Laboratory equipment | Central plant / equipment row | 1 | 25 | 5 | Industrial / lab | No |
| Auditorium HVAC | Central plant | 1 | 35 | 4 | HVAC | No |
| Canteen / kitchen equipment | Central plant / equipment row | 1 | 15 | 5 | Other | No |
| Campus data centre and network core | Central plant / equipment row | 1 | 18 | 24 | IT | **Yes**, if the form uses this flag to populate Page 6 |
| General sockets / small power | Central plant / equipment row | 1 | 20 | 8 | Other | No |
| Workshop / maker-space equipment | Central plant / equipment row | 1 | 20 | 5 | Industrial / lab | No |

Expected arithmetic from these row values, assuming the form multiplies quantities as shown: **466.0 kW connected**. Using the supplied report's listed utilization/diversity examples for room blocks and full running kW for central-plant rows gives an estimated coincident value around **414.5 kW**; treat it as a rough form-calculation check, not a metered peak guarantee. The synthetic spot-meter peak below is 432 kW, which is plausible but should trigger a review of load-profile assumptions rather than be “forced” to match.

**Critical-row deduplication check:** the notes say Page 3 `isCritical` can populate Page 6. On Page 6, verify the data-centre row appears exactly once and that no seeded default duplicates any manually added row.

### Page 4 — Five meter spot readings

These are sample points to test entry and peak detection only. For a more meaningful load factor, upload a real interval-meter CSV (ideally 15-minute data over representative days/months).

| Date/time | Active power | Apparent power | PF | R / Y / B phase voltages |
|---|---:|---:|---:|---|
| 2026-10-10 06:00 | 70 kW | 77.8 kVA | 0.90 | 231 / 230 / 232 V |
| 2026-10-10 10:00 | 310 kW | 344.4 kVA | 0.90 | 230 / 229 / 231 V |
| 2026-10-10 14:00 | 432 kW | 480.0 kVA | 0.90 | 228 / 228 / 230 V |
| 2026-10-10 18:00 | 260 kW | 288.9 kVA | 0.90 | 232 / 231 / 233 V |
| 2026-10-10 22:00 | 90 kW | 100.0 kVA | 0.90 | 233 / 232 / 234 V |

Check: maximum spot apparent power = **480 kVA**; spot-sample average kW = **232.4 kW**; the register's spot-ratio calculation yields **0.54**. Do not label 0.54 a true measured period load factor because these are only five snapshots.

### Page 5 — Bills and tariff inputs

Enter each monthly row exactly as a synthetic test bill. The example invoice amounts are all ₹8.80/kWh when divided by consumption; the marginal tariff input is separately ₹8.20/kWh.

| Bill month | Consumption | Max demand | Invoice amount | Excess-demand rate field |
|---|---:|---:|---:|---:|
| 2026-09 | 115,000 kWh | 425 kVA | ₹1,012,000 | ₹750/kVA |
| 2026-08 | 128,000 kWh | 448 kVA | ₹1,126,400 | ₹750/kVA |
| 2026-07 | 120,000 kWh | 480 kVA | ₹1,056,000 | ₹750/kVA |
| 2026-06 | 95,000 kWh | 380 kVA | ₹836,000 | ₹750/kVA |

Other tariff inputs:

- Base energy charge: **₹8.20/kWh**
- Demand charge: **₹420/kVA/month**
- Solar export rate: **₹3.50/kWh**
- ToD peak (18:00–22:00): **₹11.50/kWh**
- ToD off-peak (22:00–06:00): **₹6.15/kWh**
- ToD normal (06:00–18:00): **₹8.20/kWh**

If the form offers configurable ToD slabs, use the three time bands above and ensure at least two valid slabs are present. These are deliberately synthetic values, not a claim about a specific DISCOM tariff.

Checks: total consumption = **458,000 kWh**; total invoices = **₹4,030,400**; all-in blended rate = **₹8.80/kWh**. With the baseline 667 kVA contract demand, the synthetic monthly readings produce **zero** excess-demand surcharge under the simple threshold formula.

### Page 6 — Critical loads and backup target

Set **required backup duration = 3.0 hours** after finishing Page 2. If it changes when DG runtime is edited or the page is revisited, record that as a test failure.

| Critical circuit | kW | Selected for backup? |
|---|---:|---|
| Campus data centre and network core | 18 | Yes |
| Emergency / egress lighting circuits | 12 | Yes |
| Fire alarm, CCTV and access-control systems | 5 | Yes |
| Essential water-pump load | 15 | Yes |
| Laboratory cold storage / freezers | 8 | Yes |
| Essential ventilation | 12 | Yes |
| Communications / designated emergency circuit | 16 | Yes |
| **Total selected critical load** | **86 kW** | |

Check that the seven rows sum to **86 kW** and each appears only once. Requested AC backup energy = `86 kW × 3 h = 258 kWh`.

### Page 7 — Objective priority

Choose/rank these labels in the UI (use the UI's exact available labels; do not force internal enum strings if the app uses different ones):

1. Peak shaving / demand reduction
2. Reduce DG usage / diesel displacement
3. Backup power / continuity
4. Solar self-consumption / ToD arbitrage

If the form does not offer one of these objectives, record that limitation instead of silently mapping it to a different key.

### Page 8 — Feasibility and safety

| Field | Value |
|---|---:|
| Usable proposed area length | 14.0 m |
| Usable proposed area width | 7.0 m |
| Distance to main panel | 30 m |
| Distance to transformer | 20 m |
| Heavy truck access | Yes |
| Mobile crane access | Yes |
| Maximum summer ambient temperature | 44°C |
| Minimum winter ambient temperature | 4°C |
| Ground flood risk | Low |
| Water seepage / ingress risk | No |
| Nearby fire detection | Yes |
| Fire hydrant / water line | Yes |
| Combustible material nearby | No |

`14 × 7 = 98 m²` is the input area, **not an engineering approval**. Real placement also needs product footprint, separation distances, maintenance access, fire strategy, cable route, drainage/flood level, truck/crane turning and local approvals.

### Page 9 — Photos

For a submission-path test, capture or upload one image under each required tag:

- `bess_location`: proposed BESS yard / location
- `main_panel`: main electrical panel / busbar area
- `transformer`: transformer area
- `meter`: utility meter

Use genuine site photos only with authorization. For a non-site QA run, use clearly identified dummy/test images and never represent the resulting report as a real site survey. If GPS is optional, leave it blank instead of fabricating coordinates.

### Page 10 — Submission checks

Expected workflow-level behavior from the supplied architecture notes:

- All nine technical steps show complete; there are no mandatory-field warnings.
- Submit request succeeds, status becomes `SUBMITTED`, and the app opens the engineer-review/report workflow.
- Minimum / Recommended / Extended sizing options are produced.
- BOM output is generated and its line items / quantities / totals match CSV export.
- Refresh and reopen the draft before submission; entered numbers and arrays persist without mutation.
- After submission, edit one input through the permitted review flow and ensure every dependent output changes consistently.

## 6. Independent calculations for the primary test case

The values below are expected from the **documented current formulas**, using DoD = 90%, RTE = 92%, `sqrt(RTE) ≈ 0.959166`, 10% ageing multiplier and 20% growth margin. They are regression anchors—not a certification of the model's engineering adequacy.

| Check | Independent expected value | Notes |
|---|---:|---|
| Connected load | 466.0 kW | Sum of the 16 inventory rows after quantity expansion |
| Critical selected load | 86.0 kW | Sum Page 6 selections, with no duplicates |
| Usable AC backup target | 258.0 kWh | 86 × 3 |
| Minimum nominal battery from current rule | 328.76 kWh → 329 kWh | 258 / (0.90 × sqrt(0.92)) × 1.10 |
| Peak-shaving power target from current heuristic | 86.4 kW | max(0 excess, 20% × 480 kVA × 0.90), below 40% cap |
| Peak-shaving usable energy | 172.8 kWh | 86.4 × 2 h |
| Peak-shaving nominal battery from current rule | 220.19 kWh | 172.8 / (0.90 × sqrt(0.92)) × 1.10 |
| Solar daily generation from simplified rule | 369.0 kWh/day | 100 × 0.82 × 4.5 |
| Solar daily export/shift target | 110.7 kWh/day | 369 × 30% |
| Solar nominal battery from current rule | 141.06 kWh | 110.7 / (0.90 × sqrt(0.92)) × 1.10 |
| Minimum option | 86 kW / 329 kWh | Formula-level result; actual equipment rating may not be an integer |
| Recommended option | 87 kW / 362 kWh | Energy = ceil(max(328.76, 220.19 + 141.06)) |
| Extended option | 105 kW / 435 kWh | Consistent formula uses ceil(87 × 1.20) and ceil(362 × 1.20) |
| Invoice-derived blended rate | ₹8.80/kWh | 4,030,400 / 458,000 |
| Current CAPEX formula | ₹79,64,000 | 362 × ₹22,000/kWh; **excludes PCS cost under current `₹/kW = 0` default** |
| Current 2% annual O&M formula | ₹1,59,280/year | 2% × ₹79,64,000 |
| Unconstrained solar-shift savings formula | ₹1,63,400/year (approx.) | 110.7 × ((8.20 × 0.92) − 3.50) × 365 |
| Unconstrained DG displacement formula | ₹3,46,274/year (approx.) | Assumes 40 L/h at 200 kW (0.20 L/kWh), 0.5 h/day, ₹92/L, ₹8.20/kWh recharge tariff and 92% RTE |
| Unconstrained ToD savings using the package's current implied deliverable energy (~284.1 kWh/day) | ~₹4,10,400/year | Assumes ₹11.50 peak, ₹6.15 off-peak, 92% RTE, 300 days/year and one cycle/day |
| Demand shaving by the current value formula | 144 kVA | min(284.1/(2×0.90), 480×30%); this is **not power-limited** |
| Demand shaving capped to 87 kW PCS at PF 0.90 | ≤96.7 kVA | 87 / 0.90; actual value may be lower because of operating limits/tariff |
| Illustrative base demand-charge saving at ₹420/kVA/month | ₹7,25,760/year current formula vs ≤₹4,87,200/year with the PCS power cap | Assumes the entire shaved kVA is billable/savable in all 12 months. Actual tariff rules may reduce this further. |

### Important sizing correction example

If the customer requires 258 kWh **delivered AC** and the actual selected product is guaranteed to retain only 80% SOH at end of life, a more explicit battery-capacity formula—still assuming DoD 90% and discharge efficiency `sqrt(0.92)`—gives:

`258 / (0.90 × 0.959166 × 0.80) ≈ 373.6 kWh nominal DC`.

That is different from the present 328.8 kWh formula because the present `× 1.10` factor is not the same as an explicit 80% end-of-life SOH. The actual EOL SOH, discharge efficiency and usable-energy guarantee must come from the selected LITH-ON product/warranty, not a universal default.

## 7. Targeted mutation tests

Run these after the baseline submission path works. Each test should be isolated by creating a copy/new survey.

| Test ID | Change from baseline | Expected behavior / assertion |
|---|---|---|
| `TC-DG-AUTONOMY` | Set DG runtime to 0.5 h/day, then set Page 6 backup target to 3 h; revisit Page 2 and change DG runtime to 1.0 h/day. | Backup target stays at 3 h. If it becomes 0.5 or 1.0 h, cross-page side effect is confirmed and is a bug. |
| `TC-PCS-CAP` | Keep recommended 87 kW inverter, 0.90 PF and enough energy to permit >96.7 kVA for two hours. | Demand-savings formula must not value >96.7 kVA of shaving from that inverter, before other limits. |
| `TC-CONTRACT-EXCESS` | Override contract demand to 400 kVA (test tariff case only), keeping monthly maxima 425, 448, 480, 380 kVA and ₹750/kVA excess rate. | Simple month-level excess charges: ₹18,750, ₹36,000, ₹60,000, ₹0. Four-month total ₹1,14,750. Annualizing this four-month average gives ₹3,44,250/year only if the months are representative. |
| `TC-ZERO-QUANTITY` | Create an empty room block or set quantity to zero, if UI allows it. | Connected load remains zero for that item or UI rejects it; it must not create one phantom unit. |
| `TC-ZERO-KVA` | Try kW > 0 and kVA = 0 in meter entry. | Clear validation error; no `Infinity`, `NaN`, or PF=1 fallback. |
| `TC-NO-DG-NO-SOLAR` | Set DG absent/0 and solar = 0. | DG and solar savings and their related nominal energy requirements must be zero; no hidden default generation should persist. |
| `TC-POOR-PF` | Use simultaneous 280 kW / 400 kVA readings (PF 0.70). | PF stays ~0.70; kVA/inverter checks reflect it; the system must not quietly treat it as 0.90. |
| `TC-INTERVAL-VS-SPOT` | Upload a representative interval CSV and compare with only five spot rows. | True period peak/energy/load-factor use interval series; results should be labeled differently from spot snapshots. |
| `TC-EDIT-RECALCULATE` | Increase selected critical load from 86 to 100 kW while holding backup at 3 h. | Backup usable target rises 258 → 300 kWh; all dependent battery sizes, delivered autonomy, CAPEX and payback recalculate. |
| `TC-BOM-DISCRETE` | Compare recommended 362 kWh / 87 kW with actual available module increments and PCS ratings. | BOM's selected modules add up to at least the required nominal/usable capacity and PCS satisfies kW, kVA, C-rate, voltage and surge limits. No fractional/incompatible item is allowed. |
| `TC-BOM-CSV` | Export BOM to CSV. | The item names, quantity, unit rate, subtotal, tax and total match the UI exactly. Document the tax rate as a configurable, validated assumption. |
| `TC-REFRESH` | Fill at least the first five steps, refresh, reopen the draft. | No fields, row quantities, month strings, numbers, times or enum values are lost or silently changed. |
| `TC-HARD-GATE` | Set area to 0×0; then separately mark no truck access/high flood risk. | Correct hard gates fail with a clear reason; soft warnings do not masquerade as hard failures. |
| `TC-BILL-ROUNDING` | Use two bills where total bill has fixed/demand/tax charges that are not proportional to kWh. | Blended invoice ₹/kWh may differ from tariff energy charge; savings calculation uses the correct marginal component, not the all-in average. |

## 8. Data-model and architecture improvements

1. **One source of truth for assumptions.** Keep DoD, η, SOH_EOL, cycle-cost, growth margin, CAPEX rates and O&M rates in a versioned assumptions configuration. Engine, reviewer screen, reports and BOM must show the same active version and exact overrides.
2. **Separate observations, estimates and choices.** Clearly label measured values (bill/meter/vendor datasheet), surveyor estimates (utilization/diversity/solar yield), and customer design targets (backup hours, objectives). Show data confidence at each output.
3. **Add field provenance and timestamps.** For every key calculation input, retain source type, reading period, user, units, last-updated time and confidence.
4. **Normalize units at the boundary.** Persist canonical kW, kVA, kWh, hours, metres, °C and ₹/unit. Do not silently coerce `undefined`, empty string, zero and `NaN` to the same meaning.
5. **Use product configuration records.** For each product, store nominal/usable kWh, continuous kW/kVA, surge curve, DoD, η at AC boundary, operating temperature, module increment, maximum parallel units, PCS compatibility, rated C-rate, installation clearance, IP/fire/cooling details, warranty/SOH guarantee and price scope.
6. **Make the BOM a constraint solver, not only a threshold switch.** Confirm minimum number of packs/containers, actual voltage window, charge/discharge currents, C-rate, PCS rating, thermal/fire equipment, module granularity, redundancy and installation clearances.
7. **Engineering overrides must be explicit.** Show old value, override value, reason, reviewer, timestamp, source quote and downstream recalculated metrics. Keep the original surveyor inputs unchanged for auditability.
8. **Remove duplicated / dead inputs or make their use visible.** The notes call out unused phase-voltage inputs, unconsumed solar metadata and feasibility fields. Also reconcile the duplicate solar export-rate fields so a user cannot enter two conflicting rates.
9. **Never label an estimate “feasible” based on area alone.** Gate results should say “preliminary screen” until layout, interconnection, fire protection, environmental, structural and local-approval checks are complete.

## 9. LITH-ON source-document checks relevant to BESStimate

- **Product families are not interchangeable.** The catalogue, pages 20–22, illustrates NESS wall-mount/stackable batteries around 4.8–5.12 kWh per 100 Ah unit and describes a stackable system. The utility proposal instead describes 5 MWh container units and 20 MWh / 10 MW clusters. Configure the correct product family for school/C&I vs utility-scale outputs.
- **Efficiency must be product-specific.** The utility proposal states system-level round-trip efficiency of at least 88% in its performance material, while BESStimate's assumptions in the supplied notes use 92%. Do not apply the 92% default to that proposal's product configuration unless the final guaranteed datasheet for the selected model supports it.
- **The proposal's container-count arithmetic needs correction before it is used as a reliable BOM/pricing source.** Its 1500 MWh ÷ 20 MWh calculation implies 75 clusters, and four 5 MWh containers per cluster implies 300 battery containers. The proposal text also includes other container counts, so reconcile the specific approved design revision before importing its values.
- **The proposal's quoted utility-scale CAPEX is not a small-C&I price list.** It gives a budgetary supply-package figure of ₹1,950 crore + GST for 1,500 MWh (about ₹1.30 crore/MWh, or ₹13,000/kWh by arithmetic) and excludes some site/interconnection scope. Because it is a utility-scale budgetary proposal and its container counts are inconsistent in places, do not use that figure as a direct price for a ~362 kWh campus design.
- **Catalogue/BOM alignment needs evidence.** The code notes describe a Tier 2 52.25 kWh pack architecture. That 52.25 kWh module appears in the utility proposal's 1P52S module description, while the catalogue pages shown are NESS consumer/stackable systems. Confirm that this exact pack is an approved sellable C&I SKU with compatible PCS, voltage and warranty before allowing the BOM to recommend it.

## 10. Recommended order of work

1. Fix and regression-test DG runtime vs backup hours, zero quantities/zero kVA handling, power-limited demand savings and the reserve/efficiency convention.
2. Correct CAPEX defaults and resolve the ₹22,000/kWh vs ₹15,000/kWh discrepancy; add nonzero PCS/installation/BOS costs or block payback until priced.
3. Make one interval-based dispatch calculation serve all savings streams and constrain by selected product and tariff.
4. Run the synthetic campus baseline above and record actual app values against the independent checks in Section 6.
5. Run the mutation tests in Section 7, then repeat with real interval meter data, actual bills and a vendor-verified product/BOM.

**Release gate:** Until P0 items are resolved, outputs may be used for UI/workflow testing only—not as a binding quotation, bankable savings forecast, final sizing or installation approval.
