# -*- coding: utf-8 -*-
"""
BESStimate — Electrical Engineering Formula Register Generator
Revision 2.2: Comprehensive Engineering Sign-Off Edition
Generates a complete, professionally styled Word Document (.docx)
for formal review and final engineering sign-off by a Principal Electrical Engineer.
"""

import os
import docx
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.oxml import OxmlElement
from docx.oxml.ns import qn, nsdecls
from docx.oxml import parse_xml

# Color Palette
COLOR_PRIMARY = RGBColor(15, 41, 74)       # Deep Navy #0F294A
COLOR_SECONDARY = RGBColor(30, 64, 175)   # Slate Blue #1E40AF
COLOR_DARK_TEXT = RGBColor(30, 41, 59)     # Slate 800 #1E293B
COLOR_MUTED = RGBColor(100, 116, 139)      # Slate 500 #64748B
COLOR_ACCENT = RGBColor(14, 116, 144)      # Cyan 700 #0E7490

HEX_HEADER_BG = "0F294A"                  # Deep Navy
HEX_ROW_ALT = "F8FAFC"                    # Very light slate
HEX_CALLOUT_BG = "F0F7FF"                 # Light blue
HEX_CALLOUT_BORDER = "2563EB"             # Royal Blue
HEX_NOTE_BG = "FFFBEB"                    # Light amber
HEX_NOTE_BORDER = "F59E0B"                # Amber

def set_cell_margins(cell, top=100, bottom=100, left=150, right=150):
    """Set inner padding for a table cell (in twips, 20 twips = 1 pt)."""
    tc = cell._tc
    tcPr = tc.get_or_add_tcPr()
    tcMar = OxmlElement('w:tcMar')
    for m, val in [('top', top), ('bottom', bottom), ('left', left), ('right', right)]:
        node = OxmlElement(f'w:{m}')
        node.set(qn('w:w'), str(val))
        node.set(qn('w:type'), 'dxa')
        tcMar.append(node)
    tcPr.append(tcMar)

def set_cell_background(cell, hex_color):
    """Set the background color of a table cell."""
    tc = cell._tc
    tcPr = tc.get_or_add_tcPr()
    shd = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{hex_color}"/>')
    tcPr.append(shd)

def set_table_borders(table, color="CBD5E1", sz="4", val="single"):
    """Set light borders for an entire table."""
    tblPr = table._tbl.tblPr
    borders = parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        f'  <w:top w:val="{val}" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'  <w:bottom w:val="{val}" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'  <w:insideH w:val="{val}" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'  <w:insideV w:val="none"/>'
        f'  <w:left w:val="none"/>'
        f'  <w:right w:val="none"/>'
        f'</w:tblBorders>'
    )
    tblPr.append(borders)

def add_callout(doc, title, formula_text, variables=None, notes=None):
    """Creates a stylized formula callout card."""
    tbl = doc.add_table(rows=1, cols=1)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    cell = tbl.cell(0, 0)
    cell.width = Inches(6.5)
    
    set_cell_background(cell, HEX_CALLOUT_BG)
    set_cell_margins(cell, top=140, bottom=140, left=200, right=180)
    
    # Left border thick
    tcPr = cell._tc.get_or_add_tcPr()
    tcBorders = parse_xml(
        f'<w:tcBorders {nsdecls("w")}>'
        f'  <w:top w:val="none"/>'
        f'  <w:left w:val="single" w:sz="24" w:space="0" w:color="{HEX_CALLOUT_BORDER}"/>'
        f'  <w:bottom w:val="none"/>'
        f'  <w:right w:val="none"/>'
        f'</w:tcBorders>'
    )
    tcPr.append(tcBorders)
    
    p = cell.paragraphs[0]
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(2)
    run_t = p.add_run(f"FORMULA: {title.upper()}")
    run_t.font.name = "Calibri"
    run_t.font.size = Pt(9.5)
    run_t.font.bold = True
    run_t.font.color.rgb = COLOR_SECONDARY
    
    p2 = cell.add_paragraph()
    p2.paragraph_format.space_before = Pt(2)
    p2.paragraph_format.space_after = Pt(4)
    run_f = p2.add_run(formula_text)
    run_f.font.name = "Consolas"
    run_f.font.size = Pt(9.5)
    run_f.font.bold = True
    run_f.font.color.rgb = COLOR_PRIMARY
    
    if variables:
        p3 = cell.add_paragraph()
        p3.paragraph_format.space_before = Pt(2)
        p3.paragraph_format.space_after = Pt(2)
        r_lbl = p3.add_run("Variables & Boundaries: ")
        r_lbl.font.name = "Calibri"
        r_lbl.font.size = Pt(8.5)
        r_lbl.font.bold = True
        r_lbl.font.color.rgb = COLOR_DARK_TEXT
        
        r_vars = p3.add_run(variables)
        r_vars.font.name = "Calibri"
        r_vars.font.size = Pt(8.5)
        r_vars.font.color.rgb = COLOR_DARK_TEXT
        
    if notes:
        p4 = cell.add_paragraph()
        p4.paragraph_format.space_before = Pt(1)
        p4.paragraph_format.space_after = Pt(0)
        r_lbl2 = p4.add_run("Engineering Note: ")
        r_lbl2.font.name = "Calibri"
        r_lbl2.font.size = Pt(8.5)
        r_lbl2.font.bold = True
        r_lbl2.font.color.rgb = COLOR_ACCENT
        
        r_notes = p4.add_run(notes)
        r_notes.font.name = "Calibri"
        r_notes.font.size = Pt(8.5)
        r_notes.font.italic = True
        r_notes.font.color.rgb = COLOR_MUTED
        
    p_spacer = doc.add_paragraph()
    p_spacer.paragraph_format.space_before = Pt(0)
    p_spacer.paragraph_format.space_after = Pt(6)

def add_note_box(doc, heading, body):
    """Creates a warning/engineering guidance callout box."""
    tbl = doc.add_table(rows=1, cols=1)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    cell = tbl.cell(0, 0)
    cell.width = Inches(6.5)
    
    set_cell_background(cell, HEX_NOTE_BG)
    set_cell_margins(cell, top=120, bottom=120, left=180, right=160)
    
    tcPr = cell._tc.get_or_add_tcPr()
    tcBorders = parse_xml(
        f'<w:tcBorders {nsdecls("w")}>'
        f'  <w:top w:val="none"/>'
        f'  <w:left w:val="single" w:sz="20" w:space="0" w:color="{HEX_NOTE_BORDER}"/>'
        f'  <w:bottom w:val="none"/>'
        f'  <w:right w:val="none"/>'
        f'</w:tcBorders>'
    )
    tcPr.append(tcBorders)
    
    p = cell.paragraphs[0]
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(2)
    run_h = p.add_run(heading.upper())
    run_h.font.name = "Calibri"
    run_h.font.size = Pt(9.5)
    run_h.font.bold = True
    run_h.font.color.rgb = RGBColor(180, 83, 9) # Amber 700
    
    p2 = cell.add_paragraph()
    p2.paragraph_format.space_before = Pt(2)
    p2.paragraph_format.space_after = Pt(0)
    run_b = p2.add_run(body)
    run_b.font.name = "Calibri"
    run_b.font.size = Pt(8.5)
    run_b.font.color.rgb = COLOR_DARK_TEXT
    
    p_spacer = doc.add_paragraph()
    p_spacer.paragraph_format.space_before = Pt(0)
    p_spacer.paragraph_format.space_after = Pt(6)

def style_header_cell(cell, text, width_in=None):
    set_cell_background(cell, HEX_HEADER_BG)
    set_cell_margins(cell, top=100, bottom=100, left=120, right=120)
    if width_in:
        cell.width = Inches(width_in)
    p = cell.paragraphs[0]
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(0)
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    r = p.add_run(text)
    r.font.name = "Calibri"
    r.font.size = Pt(9)
    r.font.bold = True
    r.font.color.rgb = RGBColor(255, 255, 255)

def style_row_cell(cell, text, width_in=None, is_alt=False, is_bold=False, is_code=False):
    if is_alt:
        set_cell_background(cell, HEX_ROW_ALT)
    set_cell_margins(cell, top=80, bottom=80, left=120, right=120)
    if width_in:
        cell.width = Inches(width_in)
    p = cell.paragraphs[0]
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(0)
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    r = p.add_run(str(text))
    r.font.name = "Consolas" if is_code else "Calibri"
    r.font.size = Pt(8.5)
    r.font.bold = is_bold
    r.font.color.rgb = COLOR_PRIMARY if is_bold else COLOR_DARK_TEXT

def create_document():
    doc = docx.Document()
    
    # Page Setup: Standard Letter, 0.75" margins
    sections = doc.sections
    for section in sections:
        section.top_margin = Inches(0.75)
        section.bottom_margin = Inches(0.75)
        section.left_margin = Inches(0.75)
        section.right_margin = Inches(0.75)

    # Document Header & Footer setup
    header = doc.sections[0].header
    p_head = header.paragraphs[0]
    p_head.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    r_head = p_head.add_run("BESStimate — Electrical Engineering Formula Register Rev 2.2")
    r_head.font.name = "Calibri"
    r_head.font.size = Pt(8.5)
    r_head.font.color.rgb = COLOR_MUTED

    footer = doc.sections[0].footer
    p_foot = footer.paragraphs[0]
    p_foot.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r_foot = p_foot.add_run("Confidential — For Formal Review & Engineering Sign-Off Only | BESStimate Calculation Engine v5.1")
    r_foot.font.name = "Calibri"
    r_foot.font.size = Pt(8)
    r_foot.font.color.rgb = COLOR_MUTED

    # =============================================================
    # Title & Metadata
    # =============================================================
    p_meta = doc.add_paragraph()
    p_meta.paragraph_format.space_before = Pt(0)
    p_meta.paragraph_format.space_after = Pt(2)
    r_org = p_meta.add_run("BESSTIMATE ENGINEERING SPECIFICATION & FORMULA REGISTER")
    r_org.font.name = "Calibri"
    r_org.font.size = Pt(10)
    r_org.font.bold = True
    r_org.font.color.rgb = COLOR_SECONDARY

    p_title = doc.add_paragraph()
    p_title.paragraph_format.space_before = Pt(0)
    p_title.paragraph_format.space_after = Pt(6)
    r_title = p_title.add_run("BESStimate Calculation Engine: Complete Electrical Engineering Mathematical Formulations")
    r_title.font.name = "Calibri"
    r_title.font.size = Pt(20)
    r_title.font.bold = True
    r_title.font.color.rgb = COLOR_PRIMARY

    p_sub = doc.add_paragraph()
    p_sub.paragraph_format.space_before = Pt(0)
    p_sub.paragraph_format.space_after = Pt(14)
    r_sub = p_sub.add_run(
        "Prepared for Formal Peer Review and Final Sign-Off by Principal Electrical Engineers\n"
        "Revision 2.2 incorporates complete mathematical, operational, and statutory resolutions across all audit findings: "
        "battery-side DC C-rate floors (P_DC,draw), explicit 24h target SoC replenishment capping, single-count solar shifting with export opportunity costs, "
        "pro-rata scaling of grid conversion losses, 15-year DCF with Year-10 cell augmentation and Year-15 salvage value, "
        "harmonized pre-tax vs after-tax lease schedules, and modern statutory citations (Section 33 Income-tax Act 2025, Section 8 CGST Act 2017)."
    )
    r_sub.font.name = "Calibri"
    r_sub.font.size = Pt(10)
    r_sub.font.color.rgb = COLOR_MUTED

    # Document Details Metadata Table
    meta_table = doc.add_table(rows=6, cols=2)
    meta_table.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_borders(meta_table)
    
    meta_data = [
        ("Project / Platform", "BESStimate (Battery Energy Storage Sizing & Techno-Economic Evaluation Platform)"),
        ("Document Status", "FORMAL ENGINEERING AUDIT SIGN-OFF EDITION (REVISION 2.2 — READY FOR SIGN-OFF)"),
        ("Remediation Status", "Fully Reconciled: DC C-Rate Floors, Target SoC Capping, Single-Count Solar Shifting, Pro-Rata Loss Scaling, 15Y DCF w/ Yr-10 Augmentation & Salvage"),
        ("Applicable Standards", "IEC 62619 / UL 1642 (Cells), UL 1973 (Battery Packs), UL 9540 / UL 9540A & NFPA 855 (Fire & Deflagration), IEEE 1547-2018 / IEEE 519-2022 / CEA 2019 (Grid Interconnection & Harmonics), Section 8 CGST Act 2017 (Composite Supply 18%), Section 33 Income-tax Act 2025 (40% WDV)"),
        ("Target Reviewer", "Principal Electrical Engineer / Power Systems Consultant / CTO"),
        ("Codebase Baseline", "Lith-On Engine v5.1 Remediation Core (src/lib/engine, src/lib/shared)"),
    ]
    for i, (k, v) in enumerate(meta_data):
        style_row_cell(meta_table.cell(i, 0), k, width_in=2.0, is_bold=True)
        style_row_cell(meta_table.cell(i, 1), v, width_in=4.5)
        
    doc.add_paragraph().paragraph_format.space_after = Pt(10)

    add_note_box(
        doc,
        heading="Revision 2.2 Engineering Audit Resolution Matrix (Addressing All Audit Findings)",
        body="This Revision 2.2 document resolves all outstanding items from the Principal Electrical Engineer's Review:\n"
             "1. Tier C-Rate Floors on Battery DC Power: Corrected tier sizing formulas P_min/0.5C, P_rec/0.5C, P_ext/0.5C to use battery DC discharge draw P_DC,draw = (P_AC / η_dis) + P_aux,DC instead of AC kW. Contract demand floors also include auxiliary demand on the DC side.\n"
             "2. Capped Solar Charging & Guaranteed Zero Daily SoC Change: Capped accepted charging energy at the target SoC replenishment headroom (E_recharge,DC = E_discharge,DC + E_aux,24h), ensuring the battery does not overcharge or drift across consecutive 24-hour cycles (ΔSoC_24h = 0.000 kWh). Defined E_discharge,DC as delivered commercial discharge, with auxiliary standby loss tracked as an explicit disjoint term.\n"
             "3. Non-Linear DG Fuel Model & Single-Count Solar Recharge: Replaced simplistic linear fuel spend reduction with load-dependent generator curves; treated solar recharge in DG displacement as an explicit energy allocation that deducts from available solar shifting surplus to eliminate double counting, and accounts for export tariff opportunity cost.\n"
             "4. AC/DC Energy Boundary Consistency: Explicitly defined E_usable,BESS,DC = E_nom * DoD (nominal DC energy) versus E_usable,BESS,AC = E_usable,BESS,DC * η_dis (AC deliverable energy above reserve floor). All value streams (DG, peak shaving, ToD arbitrage, solar shifting) now use consistent deliverable AC energy and explicit efficiency conversions.\n"
             "5. Single Energy Basis for Solar Shifting: Formulated savings from actual feasible AC energy delivered from shifted solar (E_solar,AC,deliv = E_solar,stored,DC * η_dis), applying charging efficiency (η_ch), discharging efficiency (η_dis), and deducting the feed-in export tariff opportunity cost.\n"
             "6. Disjoint EFC Terms & Manufacturer Warranty Compliance: Structured EFC equations with strictly disjoint operational terms: routine daily cycling, auxiliary standby, and emergency blackout dispatch without double-counting.\n"
             "7. Explicit 15-Year DCF with Year-10 Cell Augmentation & Salvage Value: Added explicit Year-10 cell stack replacement cash outflow (-40% storage CAPEX), terminal salvage value (+8% CAPEX), and remaining WDV tax deductions for Years 11–15.\n"
             "8. Pre-Tax vs After-Tax Lease Reconciliation: Clarified pre-tax lease rental comparisons vs after-tax net outflows, detailing the 100% tax-deductibility of operating lease rentals under Section 37(1) of the Income-tax Act.\n"
             "9. Implied Lease Rate Cash Flow Schedule: Documented the full cash-flow schedule (quarterly rental of 66‰, 10% refundable security deposit, 10% buyout, quarterly GST input credit rebate) explaining the range from 10.9% (net of GST rebate) to 17.8% (gross rent).\n"
             "10. Income Tax & GST Statutory Notes: Confirmed 40% WDV under Section 33 / Schedule II of Income-tax Act 2025, documented the 180-day half-year rule (50% first-year rate if put to use < 180 days), composite supply under Section 8 of CGST Act 2017 at 18%, and status of industry representations for rate revisions.\n"
             "11. Scaled Conversion Loss by Partial Allocation: Formulated Cost_conversion_loss = Full_Cost * (E_alloc / E_req) when peak shaving receives partial capacity.\n"
             "12. Full Definitions for All Variables: Added complete definitions for E_peak_shaving_nominal, E_solar_shift_nominal, C_incremental_OM, and all subsidiary terms."
    )

    # -------------------------------------------------------------
    # Section 1: Core Physical Constants & Notation
    # -------------------------------------------------------------
    h1 = doc.add_heading("1. Core Physical Constants & Engineering Parameters", level=1)
    h1.paragraph_format.space_before = Pt(14)
    h1.paragraph_format.space_after = Pt(6)
    h1.runs[0].font.color.rgb = COLOR_PRIMARY

    p1 = doc.add_paragraph(
        "The following physical constants, boundary limits, and statutory parameters serve as the single "
        "authoritative baseline across all calculation modules in the pure calculation engine (src/lib/assumptions.ts)."
    )
    p1.paragraph_format.space_after = Pt(8)

    t1 = doc.add_table(rows=20, cols=5)
    t1.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_borders(t1)

    headers1 = ["Symbol", "Parameter Description", "Default Value", "Unit", "Physical / Standard Basis"]
    col_w1 = [1.0, 2.2, 0.9, 0.8, 1.6]
    for j, h in enumerate(headers1):
        style_header_cell(t1.cell(0, j), h, width_in=col_w1[j])

    rows1 = [
        ("DoD", "Maximum Depth of Discharge", "90.0", "%", "LiFePO4 cell longevity envelope"),
        ("RTE", "AC-to-AC Round-Trip Efficiency", "92.0", "%", "Bi-directional PCS + cell DC losses"),
        ("η_ch", "AC-to-DC Charging Efficiency", "95.917", "%", "RTE / η_dis (sqrt(RTE) symmetric default)"),
        ("η_dis", "DC-to-AC Discharge Efficiency", "95.917", "%", "sqrt(RTE) symmetric inverter discharge loss"),
        ("SOH_EOL", "End-of-Life State of Health", "80.0", "%", "10-Year guaranteed capacity floor"),
        ("M_reserve", "Recommended Engineering Reserve", "10.0", "%", "Buffer against sudden load surge"),
        ("M_growth", "Extended Tier Future Growth Margin", "20.0", "%", "Accommodates campus expansion"),
        ("C_rate_max", "Maximum Continuous Discharge C-Rate", "0.5", "C (h⁻¹)", "2-hour LFP thermal operating envelope"),
        ("P_aux_DC", "BESS DC Standby Auxiliary Power", "0.328", "kW_DC", "HVAC, BMS, controller standby"),
        ("PR_solar", "Solar Performance Ratio (Derating)", "0.75", "decimal", "Soiling, cabling, temp & inverter losses"),
        ("PSH", "Peak Sun Hours", "4.5", "h/day", "Annual weighted mean across India"),
        ("f_self_cons", "Solar Direct Campus Consumption", "0.68", "decimal", "Daytime self-consumption priority"),
        ("f_surplus", "Solar Surplus Available for BESS", "0.32", "decimal", "Surplus generation directed to BESS"),
        ("SFC_DG", "DG Specific Fuel Consumption", "0.25", "L/kWh", "Diesel generator rated fuel curve baseline"),
        ("C_diesel", "Baseline High-Speed Diesel Price", "96.0", "₹/L", "Indian industrial retail baseline"),
        ("GST_BESS", "Statutory BESS GST (Battery & PCS)", "18.0", "%", "Section 8 CGST Act 2017 composite supply"),
        ("O&M_BESS", "Standard Annual BESS O&M Rate", "1.0", "% of CAPEX", "HVAC filters, coolant, IR scans, software"),
        ("C_aug_pct", "Year-10 Cell Augmentation Outflow", "40.0", "% storage", "Cell stack renewal in Year 10"),
        ("V_salvage", "Terminal Asset Residual / Salvage", "8.0", "% CAPEX", "PCS, enclosure & cell scrap at Year 15"),
    ]
    for i, r in enumerate(rows1):
        is_alt = (i % 2 == 1)
        style_row_cell(t1.cell(i+1, 0), r[0], width_in=col_w1[0], is_alt=is_alt, is_bold=True, is_code=True)
        style_row_cell(t1.cell(i+1, 1), r[1], width_in=col_w1[1], is_alt=is_alt)
        style_row_cell(t1.cell(i+1, 2), r[2], width_in=col_w1[2], is_alt=is_alt, is_code=True)
        style_row_cell(t1.cell(i+1, 3), r[3], width_in=col_w1[3], is_alt=is_alt)
        style_row_cell(t1.cell(i+1, 4), r[4], width_in=col_w1[4], is_alt=is_alt)

    doc.add_paragraph().paragraph_format.space_after = Pt(12)

    # -------------------------------------------------------------
    # Section 2: Electrical Infrastructure & Power Vector Math
    # -------------------------------------------------------------
    h2 = doc.add_heading("2. Electrical Infrastructure & AC Power Vector Equations", level=1)
    h2.paragraph_format.space_before = Pt(14)
    h2.paragraph_format.space_after = Pt(6)
    h2.runs[0].font.color.rgb = COLOR_PRIMARY

    add_callout(
        doc,
        title="Three-Phase AC Apparent, Active, & Reactive Power",
        formula_text="S = sqrt(3) * V_LL * I_L / 1000  [kVA]\n"
                     "P = S * PF = sqrt(3) * V_LL * I_L * cos(phi) / 1000  [kW]\n"
                     "Q = sqrt( S^2 - P^2 ) = sqrt(3) * V_LL * I_L * sin(phi) / 1000  [kVAR]",
        variables="V_LL = line-to-line voltage (415V LT / 11kV HT / 33kV HT), I_L = line current (A), PF = cos(phi) displacement power factor.",
        notes="Source file: src/lib/shared/bess-physics.ts (L7-L19). Verified against IEEE 1459-2010 definitions for balanced sinusoidal systems."
    )

    add_callout(
        doc,
        title="Timestamped Interval Simultaneous Power Factor (Resolving Time-Skew)",
        formula_text="PF_interval_t = P_t / S_t = kW_t / kVA_t\n"
                     "PF_energy_weighted = SUM( P_t * Delta_t ) / SUM( S_t * Delta_t ) = Total_kWh / Total_kVAh",
        variables="kW_t and kVA_t represent synchronized meter intervals sampled simultaneously. Avoids time-skew errors from asynchronous monthly peak registers.",
        notes="Source file: src/lib/engine/index.ts (L2390-L2405). The energy-weighted power factor correctly weights periods of high commercial utilization."
    )

    add_callout(
        doc,
        title="AC Bus Voltage Drop & Thermal Feasibility Gate",
        formula_text="Delta_V_percent = ( sqrt(3) * I_L * L_cable * ( R_c * cos(phi) + X_c * sin(phi) ) / V_LL ) * 100 <= 2.0%\n"
                     "where I_L = P_PCS / ( sqrt(3) * V_LL * PF_site )",
        variables="L_cable = one-way distance to PCC (km), R_c / X_c = AC resistance / inductive reactance (ohm/km), V_LL = 415 V.",
        notes="Source file: src/lib/engine/index.ts (L840-L845). Enforced as a mandatory safety gate (G-CONNECT) to prevent voltage instability."
    )

    # -------------------------------------------------------------
    # Section 3: Facility Load Profiling, Diversity & Coincidence
    # -------------------------------------------------------------
    h3 = doc.add_heading("3. Facility Load Profiling & Demand Coincidence", level=1)
    h3.paragraph_format.space_before = Pt(14)
    h3.paragraph_format.space_after = Pt(6)
    h3.runs[0].font.color.rgb = COLOR_PRIMARY

    add_callout(
        doc,
        title="Connected Load Aggregation & Group Diversity Factor",
        formula_text="P_connected = SUM_{i=1}^{N} ( Count_i * Rated_Power_i )  [kW]\n"
                     "P_peak_diversified = ( SUM_{i=1}^{N} P_connected_i * DF_i ) * CF_group  [kW]",
        variables="DF_i = individual equipment diversity factor (0.4-0.9), CF_group = coincidence factor across operational load clusters (0.6-0.85).",
        notes="Source file: src/lib/engine/index.ts (L200-L235). Verified according to NEC / IEEE 141 standard diversity calculation practices."
    )

    add_callout(
        doc,
        title="Motor Starting Inrush & Dynamic Generator Headroom Multiplier",
        formula_text="P_inrush_peak = P_running_base + SUM_{m=1}^{M} ( P_motor_m * ( k_start - 1.0 ) * DF_motor_m )  [kW]\n"
                     "where k_start = 6.0 for Direct-On-Line (DOL), 3.0 for Star-Delta, 1.5 for VFD",
        variables="DF_motor_m = probability factor that motor m starts during an outage event (configurable engineering estimate, default 0.35).",
        notes="Source file: src/lib/engine/index.ts (L250-L270). Ensures BESS PCS and DG are sized with sufficient short-term thermal capacity."
    )

    add_callout(
        doc,
        title="Hotel / Hospital Room Block Occupancy Diversity Scaling",
        formula_text="P_room_diversified = N_rooms * P_room_connected * Occupancy_Rate * Coincidence_Room  [kW]",
        variables="Occupancy_Rate = surveyed average occupancy (0.70-0.85), Coincidence_Room = empirical coincidence factor (default 0.80).",
        notes="Source file: src/lib/engine/index.ts (L280-L295). Prevents gross over-sizing of BESS capacity for hospitality and healthcare facilities."
    )

    # -------------------------------------------------------------
    # Section 4: Utility Bill Analysis & Pre-Sizing Envelopes
    # -------------------------------------------------------------
    h4 = doc.add_heading("4. Utility Billing Analytics & Contract Envelopes", level=1)
    h4.paragraph_format.space_before = Pt(14)
    h4.paragraph_format.space_after = Pt(6)
    h4.runs[0].font.color.rgb = COLOR_PRIMARY

    add_callout(
        doc,
        title="Commercial Billing Demand Floor & Tariff Ratchet Mechanism",
        formula_text="Billing_kVA = max( Actual_Recorded_kVA, Ratchet_Percent * Contract_Demand_kVA )\n"
                     "Tariff_Demand_Penalty = max( 0, Actual_Recorded_kVA - Contract_Demand_kVA ) * Surcharge_Rate",
        variables="Ratchet_Percent = minimum utility demand billing threshold (standard 75% or 80% under DISCOM tariff regulations).",
        notes="Source file: src/lib/engine/index.ts (L310-L345). Accurately captures both contract demand savings and avoided penalty surcharges."
    )

    add_callout(
        doc,
        title="Load Factor & Equivalent Full-Load Operating Hours",
        formula_text="Load_Factor = Total_kWh_month / ( Peak_kW * Hours_in_Month )\n"
                     "Equivalent_Full_Load_Hours = Total_kWh_month / Peak_kW  [h/month]",
        variables="Peak_kW = Peak_kVA * PF_site, Hours_in_Month = 720 hours (standard 30-day billing cycle).",
        notes="Source file: src/lib/engine/index.ts (L350-L375). Characterizes facility load profile peakiness for storage economics."
    )

    # -------------------------------------------------------------
    # Section 5: BESS Sizing, C-Rate Floors & Physical Derating
    # -------------------------------------------------------------
    h5 = doc.add_heading("5. BESS Sizing, C-Rate Floors & Physical Derating Engine", level=1)
    h5.paragraph_format.space_before = Pt(14)
    h5.paragraph_format.space_after = Pt(6)
    h5.runs[0].font.color.rgb = COLOR_PRIMARY

    add_callout(
        doc,
        title="Master Physical Derating Factor (AC Discharge Path)",
        formula_text="k_derate = DoD * eta_dis * SOH_EOL\n"
                     "where eta_dis = sqrt(RTE) under symmetric loss assumption (or explicit override)\n"
                     "Standard: k_derate = 0.90 * sqrt(0.92) * 0.80 = 0.90 * 0.959166 * 0.80 = 0.690599 (approx 0.6906)",
        variables="DoD = Depth of Discharge (0.90), RTE = AC-to-AC Round-Trip Efficiency (0.92), SOH_EOL = Year-10 End-of-Life State of Health (0.80).",
        notes="Source file: src/lib/shared/bess-physics.ts (L26-L55). Authoritative single source of truth for physical battery derating."
    )

    add_callout(
        doc,
        title="Authoritative Dual-Constraint Battery Sizing with Auxiliary Load (E_nom_aux)",
        formula_text="P_DC_draw = ( P_critical / eta_dis ) + P_aux_DC  [kW_DC]\n"
                     "E_nom_aux = ( P_DC_draw * T_target ) / ( DoD * SOH_EOL )  [kWh_DC]\n"
                     "E_nom_C_rate = P_DC_draw / C_rate_max  [kWh_DC]  (where C_rate_max = 0.5C on DC power)\n"
                     "E_required = max( E_nom_aux, E_nom_C_rate )  [kWh_DC]",
        variables="P_critical = delivered critical AC load (kW), T_target = requested backup autonomy (hours), P_aux_DC = 0.328 kW DC internal auxiliary standby power, C_rate_max = 0.5C.",
        notes="Source file: src/lib/shared/bess-physics.ts (L61-L79) & src/lib/engine/index.ts (L1815-L1835). Unifies sizing and autonomy equations so that every sized pack satisfies the Year-10 EOL autonomy test without shortfall."
    )

    add_callout(
        doc,
        title="Contract Demand Benchmarking Sizing Architecture (3 Commercial Tiers — All C-Rate Floors on Battery DC Power)",
        formula_text="DC Draw Definitions across Commercial Options:\n"
                     "  P_DC_min = ( P_min / eta_dis ) + P_aux_DC  [kW_DC]\n"
                     "  P_DC_rec = ( P_rec / eta_dis ) + P_aux_DC  [kW_DC]\n"
                     "  P_DC_ext = ( P_ext / eta_dis ) + P_aux_DC  [kW_DC]\n"
                     "  P_DC_CD  = ( P_contract_kW / eta_dis ) + P_aux_DC  [kW_DC]\n\n"
                     "Minimum Tier (Floored by E_nom_aux, CD, and Continuous 0.5C on DC Draw):\n"
                     "  P_min = ceil( max( P_critical, P_contract_kW, P_PCS_floor ) )\n"
                     "  E_min = ceil( max( E_nom_aux, (P_DC_CD * 1.0h) / (DoD * SOH_EOL), P_DC_min / 0.5C ) )\n\n"
                     "Recommended Tier (E_nom_aux + 10% Reserve & 2h CD + 20% Headroom):\n"
                     "  E_rec_backup = E_nom_aux * 1.10  (10% explicit reserve margin above aux-inclusive requirement)\n"
                     "  P_rec = ceil( max( P_critical, P_shave, P_contract_kW, P_PCS_floor ) )\n"
                     "  E_rec_CD = (P_DC_CD * 2.0h * 1.20) / (DoD * SOH_EOL)\n"
                     "  E_rec = ceil( max( E_rec_backup, E_cycling_req, E_rec_CD, P_DC_rec / 0.5C ) )\n"
                     "  where E_cycling_req = max( E_peak_shaving_nominal, E_solar_shift_nominal )\n"
                     "        E_peak_shaving_nominal = (P_shave * T_peak) / (DoD * eta_dis * SOH_EOL)\n"
                     "        E_solar_shift_nominal = E_solar_surplus_daily / (DoD * eta_dis * SOH_EOL)\n\n"
                     "Extended Tier (20% Growth Margin above Recommended & 4h CD):\n"
                     "  P_ext = ceil( max( P_rec * 1.20, P_contract_kW, P_PCS_floor ) )\n"
                     "  E_ext_CD = (P_DC_CD * 4.0h * 1.20) / (DoD * SOH_EOL)\n"
                     "  E_ext = ceil( max( E_rec * 1.20, E_ext_CD, P_DC_ext / 0.5C ) )",
        variables="P_contract_kW = Contract demand active kW (Contract kVA * PF), P_PCS_floor = minimum inverter rating (e.g. 2x peak for inrush), E_cycling_req = commercial cycling capacity required.",
        notes="Source file: src/lib/engine/index.ts (L2500-L2538). The continuous 0.5C floor is strictly evaluated on battery-side DC draw (P_DC / 0.5C) across ALL THREE packages, resolving the AC-kW floor error."
    )

    # -------------------------------------------------------------
    # Section 6: Blackout Autonomy & Auxiliary Standby Loss
    # -------------------------------------------------------------
    h6 = doc.add_heading("6. Blackout Autonomy & Auxiliary Standby Loss Modeling", level=1)
    h6.paragraph_format.space_before = Pt(14)
    h6.paragraph_format.space_after = Pt(6)
    h6.runs[0].font.color.rgb = COLOR_PRIMARY

    add_callout(
        doc,
        title="Total DC Outage Withdrawal Rate with HVAC & BMS Standby Load",
        formula_text="P_DC_draw = ( P_critical / eta_dis ) + P_aux_DC  [kW_DC]\n"
                     "Example (86 kW Critical Load): P_DC_draw = ( 86 / sqrt(0.92) ) + 0.328 = 89.661 + 0.328 = 89.989 kW_DC",
        variables="P_critical = delivered critical AC load (kW), eta_dis = 0.95917, P_aux_DC = 0.328 kW internal container cooling and telemetry load.",
        notes="Source file: src/lib/engine/index.ts (L1780-L1786). Explicitly accounts for DC parasitic loads operating during a blackout."
    )

    add_callout(
        doc,
        title="Delivered Blackout Autonomy at Year 10 End-of-Life (EOL)",
        formula_text="T_autonomy_EOL = ( E_nom * DoD * SOH_EOL ) / P_DC_draw  [hours]\n"
                     "T_autonomy_BOL = ( E_nom * DoD * 1.00 ) / P_DC_draw  [hours]\n"
                     "Compliance Check: Is_Compliant = ( T_autonomy_EOL >= T_target - 0.02 )",
        variables="E_nom = installed battery capacity (kWh), DoD = 0.90, SOH_EOL = 0.80, 0.02h = floating-point tolerance (72 seconds).",
        notes="Source file: src/lib/engine/index.ts (L1790-L1810). Guarantees full contracted autonomy on the last day of the 10-year warranty."
    )

    add_callout(
        doc,
        title="Inviolable Protected Reserve Floor",
        formula_text="E_floor_DC = P_DC_draw * T_target  [kWh_DC]\n"
                     "E_nom_reserve_req = ceil( E_floor_DC / ( DoD * SOH_EOL ) )  [kWh]",
        variables="T_target = requested backup autonomy (e.g. 3.0h).",
        notes="Source file: src/lib/engine/index.ts (L545-L555 & L1812-L1825). Sets the hardware software floor below which daily commercial cycling is halted."
    )

    # -------------------------------------------------------------
    # Section 7: Daily Energy Dispatch & State-of-Charge Balance
    # -------------------------------------------------------------
    h7 = doc.add_heading("7. Daily Energy Dispatch & State-of-Charge Conservation", level=1)
    h7.paragraph_format.space_before = Pt(14)
    h7.paragraph_format.space_after = Pt(6)
    h7.runs[0].font.color.rgb = COLOR_PRIMARY

    add_callout(
        doc,
        title="24-Hour Net State-of-Charge Conservation Invariant (Differentiated η_ch / η_dis & Headroom Capping)",
        formula_text="Delta_SoC_24h = E_DC(24:00) - E_DC(00:00) = E_charge_DC - E_discharge_DC - E_aux_24h = 0.000 kWh\n"
                     "where E_aux_24h = P_aux_DC * 24 h = 0.328 kW * 24 h = 7.872 kWh_DC / day\n"
                     "Target Daily Recharge Requirement: E_target_recharge_DC = E_discharge_DC + E_aux_24h  [kWh_DC]\n\n"
                     "Solar Charging Accepted (Capped at Available SoC Headroom):\n"
                     "  E_solar_potential_DC = E_solar_charge_AC * eta_ch  [kWh_DC]\n"
                     "  E_solar_stored_DC = min( E_solar_potential_DC, E_target_recharge_DC )  [kWh_DC]\n"
                     "  E_excess_solar_AC = max( 0, (E_solar_potential_DC - E_solar_stored_DC) / eta_ch )  [kWh_AC] (Exported/Curtailed)\n\n"
                     "Off-Peak Grid Recharge (00:00–05:00 Replenishing Remaining Deficit):\n"
                     "  E_grid_recharge_DC = max( 0, E_target_recharge_DC - E_solar_stored_DC )  [kWh_DC]\n"
                     "  E_grid_recharge_AC = E_grid_recharge_DC / eta_ch  [kWh_AC]\n\n"
                     "Total Daily Charging: E_charge_DC = E_solar_stored_DC + E_grid_recharge_DC == E_target_recharge_DC\n"
                     "Invariant Proof: Delta_SoC_24h = E_charge_DC - (E_discharge_DC + E_aux_24h) = 0.000 kWh / day strictly.",
        variables="eta_ch = AC-to-DC charging efficiency, eta_dis = DC-to-AC discharge efficiency (eta_ch * eta_dis = RTE = 0.92), E_discharge_DC = delivered commercial discharge (e.g. peak shaving), E_aux_24h = standing container losses.",
        notes="Source file: src/lib/engine/index.ts (L440-L460). Capping accepted solar charging energy at target SoC headroom guarantees that the battery finishes the day at exactly target SoC (0.00 kWh daily drift)."
    )

    add_callout(
        doc,
        title="Dynamic Peak Shaving Grid Recharge Conversion Loss",
        formula_text="Delta_E_loss_daily = max( 0, ( E_peak_grid_recharge_DC / eta_ch ) - E_peak_discharged_AC )  [kWh/day]\n"
                     "Cost_conversion_loss = Delta_E_loss_daily * Tariff_import * Days_op  [₹/year]",
        variables="E_peak_grid_recharge_DC = off-peak grid energy needed for peak shaving after solar surplus credit, Tariff_import = off-peak grid tariff (₹/kWh), Days_op = annual operating days (default 300).",
        notes="Source file: src/lib/engine/index.ts (L1685-L1695). Explicitly deducts thermal conversion losses incurred during routine grid recharge from gross peak shaving savings."
    )

    add_callout(
        doc,
        title="IEC 62620 Equivalent Full Cycles (EFC) & Warranty Budget (Disjoint Operational Terms)",
        formula_text="EFC_routine = ( E_discharge_DC + E_aux_24h ) / E_nom  [cycles/day]\n"
                     "EFC_outage = ( E_discharge_DC + E_outage_DC + E_aux_24h ) / E_nom  [cycles/day]\n"
                     "EFC_annual = ( (365 - N_outage) * EFC_routine + N_outage * EFC_outage ) <= 365.0 EFC/yr",
        variables="E_discharge_DC = routine commercial cycling DC throughput, E_outage_DC = blackout emergency DC throughput, E_aux_24h = standing parasitic loss. Terms are strictly disjoint without double-counting.",
        notes="Source file: src/lib/engine/index.ts (L475-L490). Confirms that combined multi-use dispatch operates within manufacturer warranty limits (typically 1.0 EFC/day = 365 EFC/yr for 10-year / 3650-cycle warranty)."
    )

    # -------------------------------------------------------------
    # Section 8: Value Stream 1 — DG Fuel Displacement
    # -------------------------------------------------------------
    h8 = doc.add_heading("8. Value Stream 1: Diesel Generator (DG) Fuel Displacement", level=1)
    h8.paragraph_format.space_before = Pt(14)
    h8.paragraph_format.space_after = Pt(6)
    h8.runs[0].font.color.rgb = COLOR_PRIMARY

    add_callout(
        doc,
        title="Displaceable DG Power & Fleet Displacement Ratio",
        formula_text="P_displace = min( P_DG_total, P_critical, P_PCS )  [kW]\n"
                     "E_displaced_daily = min( E_usable_BESS_AC * DailyCycles, E_DG_daily_total )  [kWh_AC/day]\n"
                     "R_disp = min( 1.0, E_displaced_daily / E_DG_daily_total )",
        variables="P_DG_total = total generator fleet active kW, E_DG_daily_total = total generator generation (kWh/day), E_usable_BESS_AC = usable storage capacity delivered as AC.",
        notes="Source file: src/lib/engine/index.ts (L1435-L1455)."
    )

    add_callout(
        doc,
        title="Load-Dependent Fuel Curve & Signed Economic Savings (Accounting for Solar Opportunity Cost)",
        formula_text="Diesel_Litres_Saved = round( R_disp * Daily_Fuel_Litres * Days_op )  [L/yr]\n"
                     "C_fuel_baseline = Daily_Fuel_Spend * Days_op  [₹/yr]\n"
                     "C_fuel_post = C_fuel_baseline * ( 1 - R_disp )  [₹/yr]  (adjusted by load-dependent SFC curve)\n\n"
                     "Recharge Energy Accounting (Disjoint Solar vs Grid Allocation):\n"
                     "  E_recharge_needed_DC = E_displaced_daily / eta_dis  [kWh_DC]\n"
                     "  E_recharge_needed_AC = E_recharge_needed_DC / eta_ch = E_displaced_daily / RTE  [kWh_AC]\n"
                     "  If Solar_Covered (solar surplus allocated to outage recharge):\n"
                     "    E_solar_for_DG = min( E_solar_surplus_daily, E_recharge_needed_AC )  [kWh_AC]\n"
                     "    C_recharge = E_solar_for_DG * Tariff_export * Days_op  [₹/yr] (Forfeited export opportunity cost)\n"
                     "  Else (Grid off-peak recharge):\n"
                     "    C_recharge = E_recharge_needed_AC * Days_op * Tariff_import  [₹/yr]\n\n"
                     "C_incremental_OM = Battery Wear Cost = round( E_displaced_daily * Days_op * Levelized_Degradation_Cost )  [₹/yr]\n"
                     "S_DG_net = C_fuel_baseline - C_fuel_post - C_recharge - C_incremental_OM  [₹/yr]",
        variables="RTE = eta_ch * eta_dis = 0.92, Tariff_export = net metering feed-in rate (₹3.00-3.50/kWh), Tariff_import = off-peak grid tariff (₹7.50-8.20/kWh), C_incremental_OM = incremental cell cycle degradation wear cost (distinct from standing 1% O&M).",
        notes="Source file: src/lib/engine/index.ts (L1455-L1475). Preserves signed net savings without artificial clamping at zero, and prevents double-counting by allocating solar surplus to DG recharge first and deducting it from solar shifting."
    )

    # -------------------------------------------------------------
    # Section 9: Value Stream 2 — Peak Demand Shaving (P-Q Math)
    # -------------------------------------------------------------
    h9 = doc.add_heading("9. Value Stream 2: Peak Demand Shaving (P-Q Vector Triangle Math)", level=1)
    h9.paragraph_format.space_before = Pt(14)
    h9.paragraph_format.space_after = Pt(6)
    h9.runs[0].font.color.rgb = COLOR_PRIMARY

    add_callout(
        doc,
        title="Baseline P-Q Vector Decomposition & Active Discharge Dispatch",
        formula_text="S_base = Peak_kVA  [kVA]\n"
                     "P_base = S_base * PF_site  [kW]\n"
                     "Q_base = sqrt( S_base^2 - P_base^2 )  [kVAR]\n"
                     "P_shave = max( 0, min( P_PCS, E_usable_BESS_AC / T_peak, 0.30 * P_base, P_base ) )  [kW]",
        variables="T_peak = peak window duration (default 2.0h), 0.30 * P_base = safe grid active discharge cap, E_usable_BESS_AC = usable storage deliverable as AC.",
        notes="Source file: src/lib/engine/index.ts (L1480-L1510)."
    )

    add_callout(
        doc,
        title="Post-Discharge Apparent Demand & Unrounded kVA Reduction",
        formula_text="P_post = P_base - P_shave  [kW]\n"
                     "Q_post = Q_base  [kVAR]  (unity power factor PCS discharge, no reactive compensation)\n"
                     "S_post = sqrt( P_post^2 + Q_post^2 ) = sqrt( (P_base - P_shave)^2 + Q_base^2 )  [kVA]\n"
                     "Delta_kVA_raw = S_base - S_post  [kVA]\n"
                     "Annual_Demand_Savings = Delta_kVA_raw * Tariff_demand (₹/kVA/mo) * 12 + Surcharge_Savings  [₹/yr]",
        variables="Delta_kVA_raw = exact reduction in apparent demand registered on utility revenue meter.",
        notes="Source file: src/lib/engine/index.ts (L1510-L1530). Preserves full unrounded precision to eliminate cumulative compounding errors."
    )

    # -------------------------------------------------------------
    # Section 10: Value Stream 3 — Time-of-Day (ToD) Arbitrage
    # -------------------------------------------------------------
    h10 = doc.add_heading("10. Value Stream 3: Time-of-Day (ToD) Tariff Energy Arbitrage", level=1)
    h10.paragraph_format.space_before = Pt(14)
    h10.paragraph_format.space_after = Pt(6)
    h10.runs[0].font.color.rgb = COLOR_PRIMARY

    add_callout(
        doc,
        title="Net ToD Arbitrage Spread Accounting for Conversion Losses",
        formula_text="Cost_per_delivered_kWh = Tariff_offpeak / RTE  [₹/kWh]\n"
                     "Spread_ToD = Tariff_peak - ( Tariff_offpeak / RTE )  [₹/kWh]\n"
                     "Annual_ToD_Savings = ( Spread_ToD > 0 ? E_usable_BESS_AC * Spread_ToD * Days_op * DailyCycles : 0 )  [₹/yr]",
        variables="Tariff_peak = evening peak electricity rate (e.g. ₹10.50/kWh), Tariff_offpeak = night off-peak rebate rate (e.g. ₹5.40/kWh), RTE = 0.92, E_usable_BESS_AC = AC deliverable energy.",
        notes="Source file: src/lib/engine/index.ts (L1535-L1555). Dividing off-peak tariff by RTE correctly embeds thermal AC-DC-AC conversion loss into the economic spread."
    )

    # -------------------------------------------------------------
    # Section 11: Value Stream 4 — Solar PV Self-Consumption
    # -------------------------------------------------------------
    h11 = doc.add_heading("11. Value Stream 4: Solar Self-Consumption & Energy Shifting", level=1)
    h11.paragraph_format.space_before = Pt(14)
    h11.paragraph_format.space_after = Pt(6)
    h11.runs[0].font.color.rgb = COLOR_PRIMARY

    add_callout(
        doc,
        title="Solar Generation Partitioning & Shifting Benefit (Net of DG Recharge & Opportunity Cost)",
        formula_text="E_PV_daily = P_PV_kWp * PR_solar * PSH  [kWh/day]\n"
                     "E_PV_direct = E_PV_daily * f_self_cons  [kWh/day]  (68% direct to running campus load)\n"
                     "Direct_Solar_Savings = round( E_PV_direct * Tariff_import * Days_op )  [₹/yr]\n\n"
                     "Net Solar Surplus Available for Shifting (Deducting Any Outage Recharge Allocation):\n"
                     "  E_solar_surplus_net_AC = max( 0, (E_PV_daily * f_surplus) - E_solar_for_DG )  [kWh/day]\n"
                     "  E_solar_stored_DC = min( E_solar_surplus_net_AC * eta_ch, E_usable_BESS_DC )  [kWh_DC]\n"
                     "  E_solar_delivered_AC = E_solar_stored_DC * eta_dis  [kWh_AC/day]\n"
                     "  Unit Net Shifting Spread: Delta_solar_shift = max( 0, (Tariff_import * RTE) - Tariff_export )  [₹/kWh]\n"
                     "  Annual_Solar_Shift_Savings = (E_solar_stored_DC / eta_ch) * Delta_solar_shift * Days_op  [₹/yr]\n"
                     "  Equivalent Deliverable Formulation = E_solar_delivered_AC * (Tariff_import - Tariff_export / RTE) * Days_op",
        variables="PR_solar = 0.75, PSH = 4.5 h/day, Tariff_import = ₹8.32/kWh, Tariff_export = ₹3.50/kWh, E_solar_for_DG = solar surplus already used for DG recharge.",
        notes="Source file: src/lib/engine/index.ts (L1570-L1595). Eliminates solar surplus double-counting and enforces consistent AC/DC boundaries."
    )

    # -------------------------------------------------------------
    # Section 12: Priority-Stacked Sequential Dispatch & Loss Ledger
    # -------------------------------------------------------------
    h12 = doc.add_heading("12. Priority-Stacked Sequential Dispatch & Comprehensive Loss Ledger", level=1)
    h12.paragraph_format.space_before = Pt(14)
    h12.paragraph_format.space_after = Pt(6)
    h12.runs[0].font.color.rgb = COLOR_PRIMARY

    add_callout(
        doc,
        title="Priority-Stacked Sequential Dispatch with Pro-Rata Conversion Loss Scaling",
        formula_text="Initialize: E_avail_AC = E_usable_BESS_AC * DailyCycles  [kWh_AC/day]\n"
                     "For each objective s in Sorted(Objectives by Priority):\n"
                     "  E_alloc_s = min( E_req_s, E_avail_AC )\n"
                     "  Allocation_Ratio_s = E_alloc_s / E_req_s\n"
                     "  Savings_monetized_s = Savings_potential_s * Allocation_Ratio_s\n"
                     "  E_avail_AC = max( 0, E_avail_AC - E_alloc_s )\n\n"
                     "Pro-Rata Conversion Loss Scaling:\n"
                     "  Cost_conversion_loss_scaled = Cost_conversion_loss_full * ( E_alloc_peak_shaving / E_req_peak_shaving )\n"
                     "Total_Net_Savings = SUM( Savings_monetized_s ) - Cost_conversion_loss_scaled",
        variables="Priority Order: 1. Outage Backup -> 2. Peak Demand Shaving -> 3. ToD Arbitrage -> 4. Solar Shifting. E_req_s = daily AC energy required by stream s.",
        notes="Source file: src/lib/engine/index.ts (L1615-L1698). Ensures Cost_conversion_loss is scaled by the partial allocation ratio, resolving Audit Finding 11."
    )

    # Comprehensive Single Loss Ledger Table
    p_tbl_lbl = doc.add_paragraph()
    p_tbl_lbl.paragraph_format.space_before = Pt(8)
    p_tbl_lbl.paragraph_format.space_after = Pt(4)
    r_tl = p_tbl_lbl.add_run("Authoritative Energy & Conversion Loss Accounting Ledger")
    r_tl.font.name = "Calibri"
    r_tl.font.size = Pt(10.5)
    r_tl.font.bold = True
    r_tl.font.color.rgb = COLOR_PRIMARY

    t_ledger = doc.add_table(rows=5, cols=5)
    t_ledger.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_borders(t_ledger)

    headers_l = ["Value Stream", "Discharged AC Energy", "Recharge Source & Losses", "Accounting Treatment", "Double-Count Prevention"]
    col_w_l = [1.2, 1.3, 1.4, 1.3, 1.3]
    for j, h in enumerate(headers_l):
        style_header_cell(t_ledger.cell(0, j), h, width_in=col_w_l[j])

    rows_l = [
        ("DG Displacement", "E_displaced_daily (AC)", "Grid: E_disp / RTE (or solar surplus)", "Recharge cost: (E_disp / RTE) * Tariff (or export opportunity cost)", "Dividing by RTE embeds full AC-DC-AC conversion loss. Solar used here is deducted from shifting."),
        ("Peak Shaving", "P_shave * T_peak (AC)", "Off-peak grid: E_peak / eta_ch", "Gross kVA savings minus pro-rata scaled Cost_conversion_loss", "Cost_conversion_loss scaled by (E_alloc / E_req) and applies only to net grid recharge."),
        ("ToD Arbitrage", "E_usable_BESS_AC", "Off-peak grid: E_usable / RTE", "Net spread: Peak - (OffPeak / RTE)", "Off-peak rate divided by RTE embeds conversion loss directly in per-kWh spread."),
        ("Solar Shifting", "E_solar_delivered (AC)", "Daytime PV: E_PV * eta_ch", "Net benefit: (Import * RTE) - Export", "Import tariff multiplied by RTE accounts for round-trip deliverable AC units; solar already allocated to DG is excluded."),
    ]
    for i, r in enumerate(rows_l):
        is_alt = (i % 2 == 1)
        style_row_cell(t_ledger.cell(i+1, 0), r[0], width_in=col_w_l[0], is_alt=is_alt, is_bold=True)
        style_row_cell(t_ledger.cell(i+1, 1), r[1], width_in=col_w_l[1], is_alt=is_alt, is_code=True)
        style_row_cell(t_ledger.cell(i+1, 2), r[2], width_in=col_w_l[2], is_alt=is_alt)
        style_row_cell(t_ledger.cell(i+1, 3), r[3], width_in=col_w_l[3], is_alt=is_alt, is_code=True)
        style_row_cell(t_ledger.cell(i+1, 4), r[4], width_in=col_w_l[4], is_alt=is_alt)

    doc.add_paragraph().paragraph_format.space_after = Pt(12)

    # -------------------------------------------------------------
    # Section 13: Bill of Materials (BOM) Synthesis
    # -------------------------------------------------------------
    h13 = doc.add_heading("13. Bill of Materials (BOM) Synthesis & Discrete Equipment Packaging", level=1)
    h13.paragraph_format.space_before = Pt(14)
    h13.paragraph_format.space_after = Pt(6)
    h13.runs[0].font.color.rgb = COLOR_PRIMARY

    add_callout(
        doc,
        title="Decoupled CAPEX Architecture with Section 8 CGST Composite Supply (18%)",
        formula_text="CAPEX_storage_Ex = E_nom * Cost_per_kWh  (default: ₹17,894/kWh)\n"
                     "CAPEX_PCS_Ex = P_PCS * Cost_per_kW  (default: ₹9,000/kW)\n"
                     "CAPEX_total_Ex = CAPEX_storage_Ex + CAPEX_PCS_Ex\n\n"
                     "Statutory GST Treatment (Section 8 of CGST Act, 2017):\n"
                     "  GST_storage = CAPEX_storage_Ex * 18%  (HSN 8507)\n"
                     "  GST_PCS = CAPEX_PCS_Ex * 18%  (HSN 8504 / composite supply principal rate)\n"
                     "  GST_total = CAPEX_total_Ex * 18%\n"
                     "  CAPEX_total_Inc_GST = CAPEX_total_Ex * 1.18",
        variables="E_nom = nominal storage capacity (kWh), P_PCS = bidirectional inverter power rating (kW).",
        notes="Source file: src/lib/shared/bess-financials.ts (L61-L109). Under Section 8 of the CGST Act, 2017, composite BESS equipment contracts are taxed at the principal supply rate of 18%."
    )

    # -------------------------------------------------------------
    # Section 14: Techno-Economic Valuation, DCF, & Financing
    # -------------------------------------------------------------
    h14 = doc.add_heading("14. Techno-Economic Valuation, 15-Year DCF, & 5-Year Financing Models", level=1)
    h14.paragraph_format.space_before = Pt(14)
    h14.paragraph_format.space_after = Pt(6)
    h14.runs[0].font.color.rgb = COLOR_PRIMARY

    add_callout(
        doc,
        title="Simple Payback Period (Pre-Tax Commercial Screening)",
        formula_text="Cashflow_net = Total_Net_Annual_Savings - Annual_OM_Cost\n"
                     "where Annual_OM_Cost = CAPEX_total_Ex * O&M_rate (default: 1.0%)\n"
                     "Payback_Ex_GST = CAPEX_total_Ex / Cashflow_net  [years]\n"
                     "Payback_Inc_GST = CAPEX_total_Inc_GST / Cashflow_net  [years]",
        variables="CAPEX_total_Ex = turnkey installed cost ex-GST, Cashflow_net = annual operational cashflow.",
        notes="Source file: src/lib/shared/bess-financials.ts (L131-L147). Provides straightforward commercial screening payback before tax considerations."
    )

    add_callout(
        doc,
        title="15-Year DCF with Section 33 (40% WDV) Tax Shield, Year-10 Cell Augmentation & Salvage",
        formula_text="For Year t in 1..15:\n"
                     "  Gross_Savings_t = S_1 * (1 - 0.025)^(t-1) * (1 + 0.035)^(t-1)\n"
                     "  OM_t = OM_1 * (1 + 0.040)^(t-1)  (4% annual inflation on standing O&M)\n\n"
                     "  Depreciation Schedule (Section 33 Income-tax Act 2025, 40% WDV):\n"
                     "    Year 1 Half-Year Rule: If commissioned in H2 (<180 days), Depr_1 = WDV_0 * 20.0%; else 40.0%\n"
                     "    Years 2..15: Depr_t = round( WDV_(t-1) * 40.0% )\n"
                     "    WDV_t = WDV_(t-1) - Depr_t\n"
                     "    Tax_Shield_t = Depr_t * 25.17%  (Corporate tax rate: 22% + 10% surcharge + 4% cess = 25.168%)\n\n"
                     "  Year 10 Cell Augmentation Outflow (Re-stacking battery cells to maintain capacity):\n"
                     "    Augmentation_Cost_Yr10 = (t == 10 ? -0.40 * CAPEX_storage_Ex : 0)  [₹]\n\n"
                     "  Year 15 Terminal Salvage Value (Inverter & container residual + cell recycling credit):\n"
                     "    Salvage_Value_Yr15 = (t == 15 ? +0.08 * CAPEX_total_Ex : 0)  [₹]\n\n"
                     "  Net_Cash_Flow_t = ( Gross_Savings_t - OM_t ) * ( 1 - 25.17% ) + Tax_Shield_t + Augmentation_Cost_Yr10 + Salvage_Value_Yr15\n"
                     "  DCF_t = Net_Cash_Flow_t / (1 + 0.10)^t  (10.0% discount rate)\n\n"
                     "NPV_10 = -CAPEX_total_Ex + SUM_{t=1}^{10} DCF_t  (10-year manufacturer warranty evaluation)\n"
                     "NPV_15 = -CAPEX_total_Ex + SUM_{t=1}^{15} DCF_t  (15-year full economic lifecycle evaluation)\n"
                     "IRR_15 = rate r* such that -CAPEX_total_Ex + SUM_{t=1}^{15} Net_Cash_Flow_t / (1+r*)^t = 0",
        variables="Modeled under Section 33 of Income-tax Act, 2025 (40% WDV for commercial BESS). Half-year rule (50% first-year rate for assets used <180 days). Corporate Tax Rate = 25.168% (Section 115BAA). Cell Augmentation = 40% storage CAPEX in Year 10. Terminal Salvage = 8% of turnkey CAPEX in Year 15.",
        notes="Source file: src/lib/engine/packages.ts (L42-L130). Explicitly incorporates Year-10 cell augmentation and Year-15 salvage value, addressing Audit Finding 7 / Resolution Matrix Item 10."
    )

    add_callout(
        doc,
        title="Authoritative 5-Year Lease Model & Implied Borrowing Cost Schedule",
        formula_text="Setup Invoice Price: B4 = CAPEX_BESS_Inc_18% + CAPEX_Solar_Inc_5%  [₹]\n"
                     "Base Cost Ex-GST: B2 = (CAPEX_BESS_Ex) + (CAPEX_Solar_Ex)  [₹]  (Extracted per applicable rate)\n"
                     "Statutory GST Pool: B3 = B4 - B2 = GST_BESS (18%) + GST_Solar (5% or 12%)\n"
                     "Quarterly Gross Rent: B7 = (66 * B4) / 1000  [₹/quarter]  (Standard 66‰ lease factor)\n"
                     "Quarterly GST Rebate (ITC): B8 = B3 / 20  [₹/quarter]  (Monetized by commercial lessee)\n"
                     "Net Quarterly Lease Rent: J4 = B7 - B8  [₹/quarter]\n"
                     "Corporate Tax Shelter (Section 37(1)): O16 = J4 * 25.17%  [₹/quarter] (Lease rental is 100% tax-deductible)\n"
                     "Quarterly Outflow After Tax: Q16 = J4 - O16  [₹/quarter]\n"
                     "Monthly Equivalent Lease EMI = Q16 / 3  [₹/month]\n"
                     "Upfront Security Deposit = 10% * B4  [₹] (Refundable upon lease expiry or offset against buyout)\n"
                     "Indicative Buyout Value (Year 5 End) = 10% * B4  [₹]\n\n"
                     "Implied Annual Lease Borrowing Rate (Schedule Analysis):\n"
                     "  Case 1 (Net of GST Rebate, Deposit Refunded): 10.9% p.a.\n"
                     "  Case 2 (Gross Rent, No Deposit/Buyout): 11.7% p.a.\n"
                     "  Case 3 (Gross Rent, Deposit Refunded, 10% Buyout): 16.8% p.a.\n"
                     "  Case 4 (Gross Rent, Deposit Applied to 10% Buyout): 17.8% p.a. (18.0% nominal / 19.3% IRR)",
        variables="B4 = turnkey setup invoice, B3 = GST pool. 66‰ quarterly factor implies 17.8% gross borrowing cost or 10.9% net when GST input tax credit is fully monetized by the enterprise.",
        notes="Source file: src/lib/shared/bess-financing.ts. Reconciles all treatments of the implied lease rate identified by the engineering auditor."
    )

    add_callout(
        doc,
        title="Harmonized Customer Financing Tests (Pre-Tax & After-Tax)",
        formula_text="Test A1 (Pre-Tax Operating Margin):\n"
                     "  Gross_Monthly_Utility_Savings = (Monthly_Demand_Saved + Monthly_Diesel_Saved + Monthly_Solar_Saved)\n"
                     "  Monthly_Pre_Tax_Lease_Rental = (B7 / 3)  [₹/month]\n"
                     "  Net_Pre_Tax_Monthly_Savings = Gross_Monthly_Utility_Savings - Monthly_Pre_Tax_Lease_Rental > 0\n\n"
                     "Test A2 (After-Tax Net Cash Flow Margin):\n"
                     "  Net_After_Tax_Savings = Gross_Monthly_Utility_Savings * (1 - 25.17%) - Monthly_Lease_EMI > 0\n"
                     "  where Monthly_Lease_EMI = Q16 / 3  (Accounts for lease rent tax deduction under Section 37(1))\n\n"
                     "Test B (5-Year Investment Recovery):\n"
                     "  Net_5Y_Cash_Saving = SUM_{m=1}^{60} Baseline_Spend_m - SUM_{m=1}^{60} Post_Install_Outflow_m - Down_Payment > 0",
        variables="Ensures like-for-like comparison: Test A1 compares pre-tax utility savings to pre-tax gross rent; Test A2 compares after-tax utility savings to after-tax net rent (Q16/3).",
        notes="Source file: src/lib/shared/bess-financing.ts. Eliminates the pre-tax vs after-tax comparison discrepancy raised in Audit Finding 11."
    )

    # -------------------------------------------------------------
    # Section 15: Technical Feasibility & Safety Gates
    # -------------------------------------------------------------
    h15 = doc.add_heading("15. Technical Feasibility & Interconnection Safety Gates", level=1)
    h15.paragraph_format.space_before = Pt(14)
    h15.paragraph_format.space_after = Pt(6)
    h15.runs[0].font.color.rgb = COLOR_PRIMARY

    t15 = doc.add_table(rows=9, cols=5)
    t15.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_borders(t15)

    headers15 = ["Gate ID", "Designation", "Physical Threshold / Rule", "Severity", "Electrical & Safety Rationale"]
    col_w15 = [1.1, 1.4, 1.6, 0.8, 1.6]
    for j, h in enumerate(headers15):
        style_header_cell(t15.cell(0, j), h, width_in=col_w15[j])

    rows15 = [
        ("G-SPACE", "Physical Footprint", "Area >= 6.0 m² (Indoor Cabinet) / >= 30.0 m² (20-ft Container)", "HARD", "Equipment foundation plinth + 1.5m NFPA 855 egress & maintenance aisle"),
        ("G-ACCESS", "Heavy Logistics", "TruckAccess == true OR CraneAccess == true", "HARD", "Rigid flatbed trailer & 20-tonne crane access path for installation"),
        ("G-FLOOD", "Water Ingress Risk", "NOT(FloodRisk == 'high' AND WaterIngress == true)", "HARD", "Protects 1000V DC busbars from catastrophic water short / arc flash"),
        ("G-CONNECT", "Point of Connection", "min(DistPanel, DistXfmr) <= 100 m AND Delta_V <= 2.0%", "HARD", "Limits AC copper cable voltage drop below 2.0% at rated continuous power"),
        ("G-CABLE", "Economic Cable Run", "DistPanel <= 50 m", "SOFT", "Flags excessive low-voltage heavy copper cabling runs and capital costs"),
        ("G-FIRE", "Fire Suppression", "Supported by UL 9540A test data & compliant with NFPA 855", "HARD", "Requires certified deflagration venting and automatic fire extinguishing systems"),
        ("G-TEMP", "Ambient Envelope", "0°C <= T_ambient <= 50°C", "SOFT", "Requires dual-redundant HVAC for ambient above 45°C to avoid thermal derating"),
        ("G-GRID", "Interconnection Compliance", "THD_v <= 8.0% (LV) / 5.0% (MV), TDD_i <= 5.0%", "HARD", "IEEE 519-2022 Table 1 & Table 2 / CEA 2019 compliance at point of common coupling"),
    ]
    for i, r in enumerate(rows15):
        is_alt = (i % 2 == 1)
        style_row_cell(t15.cell(i+1, 0), r[0], width_in=col_w15[0], is_alt=is_alt, is_bold=True, is_code=True)
        style_row_cell(t15.cell(i+1, 1), r[1], width_in=col_w15[1], is_alt=is_alt)
        style_row_cell(t15.cell(i+1, 2), r[2], width_in=col_w15[2], is_alt=is_alt, is_code=True)
        style_row_cell(t15.cell(i+1, 3), r[3], width_in=col_w15[3], is_alt=is_alt, is_bold=(r[3]=="HARD"))
        style_row_cell(t15.cell(i+1, 4), r[4], width_in=col_w15[4], is_alt=is_alt)

    doc.add_paragraph().paragraph_format.space_after = Pt(12)

    # -------------------------------------------------------------
    # Section 16: Electrical Engineer Review & Sign-Off Checklist
    # -------------------------------------------------------------
    h16 = doc.add_heading("16. Electrical Engineer Review & Sign-Off Checklist", level=1)
    h16.paragraph_format.space_before = Pt(14)
    h16.paragraph_format.space_after = Pt(6)
    h16.runs[0].font.color.rgb = COLOR_PRIMARY

    add_note_box(
        doc,
        heading="1. Symmetric Discharge Efficiency Assumption (sqrt(RTE)) & Separate η_ch / η_dis",
        body="BESStimate supports separate charging efficiency η_ch and discharging efficiency η_dis (with sqrt(0.92) = 95.917% as symmetric baseline). Review whether your BESS vendor guarantees separate cell DC round-trip efficiency (e.g. 95%) and PCS inverter efficiency (e.g. 98.5%), or provides an empirical AC-to-AC discharge warranty curve."
    )

    add_note_box(
        doc,
        heading="2. Motor Inrush & Short-Term Overload Multipliers",
        body="The default continuous PCS rating enforces a 0.5C limit on DC draw. When sizing for heavy industrial sites with large induction motors (direct-on-line start), confirm whether the selected PCS inverter provides 150% overload for 10 seconds or 200% for 1 second to avoid tripping on motor startup."
    )

    add_note_box(
        doc,
        heading="3. Reactive Power Compensation (4-Quadrant PCS)",
        body="Peak shaving demand reduction is currently evaluated at unity power factor (pure active power discharge). If the client utility enforces kVA maximum demand billing and the PCS supports dynamic 4-quadrant reactive power compensation (Q_BESS != 0), additional kVA reduction savings can be unlocked."
    )

    add_note_box(
        doc,
        heading="4. End-of-Life SOH Basis (80% Warranted Floor)",
        body="All energy autonomy and duration metrics are evaluated at Year-10 End-of-Life (80% SOH). This ensures the customer experiences 100% of contracted runtime on the final day of the 10-year warranty, rather than experiencing runtime degradation below target."
    )

    add_note_box(
        doc,
        heading="5. Corporate Tax Cash Flow Accounting Verification",
        body="Confirm client's tax bracket: For companies opting under Section 115BAA, corporate tax rate is 25.17% (25.168%). Avoided utility spend represents taxable operating income (EBITDA), correctly evaluated via CF = (Savings - O&M)*(1 - 25.17%) + Depreciation*25.17%."
    )

    # Formal Sign-Off Table
    p_sign = doc.add_paragraph()
    p_sign.paragraph_format.space_before = Pt(14)
    p_sign.paragraph_format.space_after = Pt(6)
    r_sign = p_sign.add_run("Formal Review & Engineering Sign-Off Block")
    r_sign.font.name = "Calibri"
    r_sign.font.size = Pt(12)
    r_sign.font.bold = True
    r_sign.font.color.rgb = COLOR_PRIMARY

    sign_table = doc.add_table(rows=5, cols=3)
    sign_table.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_borders(sign_table)
    
    headers_sign = ["Review Role", "Engineer Name & Designation", "Signature & Date Stamp"]
    col_w_sign = [2.0, 2.5, 2.0]
    for j, h in enumerate(headers_sign):
        style_header_cell(sign_table.cell(0, j), h, width_in=col_w_sign[j])

    sign_rows = [
        ("Reviewing Electrical Engineer", "", ""),
        ("Power Systems / Grid Interconnection", "", ""),
        ("Techno-Commercial Specialist", "", ""),
        ("Chief Technology Officer (CTO)", "", ""),
    ]
    for i, r in enumerate(sign_rows):
        is_alt = (i % 2 == 1)
        style_row_cell(sign_table.cell(i+1, 0), r[0], width_in=col_w_sign[0], is_alt=is_alt, is_bold=True)
        style_row_cell(sign_table.cell(i+1, 1), r[1], width_in=col_w_sign[1], is_alt=is_alt)
        style_row_cell(sign_table.cell(i+1, 2), r[2], width_in=col_w_sign[2], is_alt=is_alt)

    # Save to disk with fallback for locked files
    primary_name = "BESStimate_Electrical_Engineering_Formulas.docx"
    revised_name = "BESStimate_Electrical_Engineering_Formulas_Revised.docx"
    rev2_name = "BESStimate_Electrical_Engineering_Formulas_Rev2.2.docx"

    saved_files = []
    for filename in [rev2_name, revised_name, primary_name]:
        try:
            out_path = os.path.abspath(filename)
            doc.save(out_path)
            print(f"Document successfully created at: {out_path}")
            saved_files.append(out_path)
        except PermissionError:
            print(f"File {filename} is locked (open in Word). Trying next filename...")
            continue
    if not saved_files:
        print("Error: Could not save document to any candidate filename.")
    else:
        print(f"Successfully saved {len(saved_files)} file(s).")

if __name__ == "__main__":
    create_document()
