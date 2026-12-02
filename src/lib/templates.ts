export type FacilitySector = 'all' | 'academic' | 'hostel' | 'corporate' | 'healthcare' | 'utility';

export interface RoomEquipmentTemplate {
  name: string;
  category: "hvac" | "lighting" | "it" | "labs" | "pumps" | "kitchen" | "hostel" | "ev" | "other";
  defaultQty: number;
  ratedKw: number;
  usageHours: number;
  daysPerWeek: number;
  isCritical: boolean;
  powerSource: "Standard assumption" | "Manufacturer database" | "Nameplate" | "Measured";
}

export interface RoomTemplate {
  id: string;
  name: string;
  sector: 'academic' | 'hostel' | 'corporate' | 'healthcare' | 'utility';
  icon: string;
  description: string;
  defaultRoomsCount: number;
  equipments: RoomEquipmentTemplate[];
}

export const SMART_ROOM_TEMPLATES: RoomTemplate[] = [
  // ============================================================
  // 1. ACADEMIC & INSTITUTIONAL
  // ============================================================
  {
    id: "std-classroom",
    name: "Standard Classroom (40 Pax)",
    sector: "academic",
    icon: "std-classroom",
    description: "12 LED panels, 4 ceiling fans, 2 split ACs, projector, smart interactive board",
    defaultRoomsCount: 30,
    equipments: [
      { name: "LED Panels (40W)", category: "lighting", defaultQty: 12, ratedKw: 0.04, usageHours: 8, daysPerWeek: 5, isCritical: true, powerSource: "Standard assumption" },
      { name: "Ceiling Fans (80W)", category: "hvac", defaultQty: 4, ratedKw: 0.08, usageHours: 8, daysPerWeek: 5, isCritical: false, powerSource: "Standard assumption" },
      { name: "1.5 Ton Split AC (Inverter)", category: "hvac", defaultQty: 2, ratedKw: 1.65, usageHours: 8, daysPerWeek: 5, isCritical: false, powerSource: "Standard assumption" },
      { name: "Digital Projector (300W)", category: "it", defaultQty: 1, ratedKw: 0.3, usageHours: 4, daysPerWeek: 5, isCritical: false, powerSource: "Standard assumption" },
      { name: "Smart Touch Display Board", category: "it", defaultQty: 1, ratedKw: 0.2, usageHours: 6, daysPerWeek: 5, isCritical: false, powerSource: "Standard assumption" },
    ],
  },
  {
    id: "computer-lab",
    name: "Computer Lab (30 Workstations)",
    sector: "academic",
    icon: "computer-lab",
    description: "30 Desktop PCs, 2 Cassette ACs, LED panels, network switches, UPS backup",
    defaultRoomsCount: 4,
    equipments: [
      { name: "Desktop PCs with Monitors (150W)", category: "it", defaultQty: 30, ratedKw: 0.15, usageHours: 8, daysPerWeek: 5, isCritical: true, powerSource: "Standard assumption" },
      { name: "2.0 Ton Cassette AC", category: "hvac", defaultQty: 2, ratedKw: 2.2, usageHours: 10, daysPerWeek: 5, isCritical: false, powerSource: "Standard assumption" },
      { name: "LED Panels (40W)", category: "lighting", defaultQty: 16, ratedKw: 0.04, usageHours: 10, daysPerWeek: 5, isCritical: true, powerSource: "Standard assumption" },
      { name: "Managed Rack Switch & Router", category: "it", defaultQty: 2, ratedKw: 0.25, usageHours: 12, daysPerWeek: 5, isCritical: true, powerSource: "Standard assumption" },
    ],
  },
  {
    id: "science-lab",
    name: "Science / Research Laboratory",
    sector: "academic",
    icon: "science-lab",
    description: "Lab instruments, fume hood exhaust, 2 ACs, LED panels, critical backup",
    defaultRoomsCount: 6,
    equipments: [
      { name: "General Lab Instruments & Hotplates", category: "labs", defaultQty: 10, ratedKw: 0.5, usageHours: 6, daysPerWeek: 5, isCritical: true, powerSource: "Standard assumption" },
      { name: "Fume Hood Industrial Exhaust", category: "labs", defaultQty: 2, ratedKw: 1.5, usageHours: 6, daysPerWeek: 5, isCritical: true, powerSource: "Standard assumption" },
      { name: "1.5 Ton Split AC", category: "hvac", defaultQty: 2, ratedKw: 1.65, usageHours: 8, daysPerWeek: 5, isCritical: false, powerSource: "Standard assumption" },
      { name: "LED Panels (40W)", category: "lighting", defaultQty: 12, ratedKw: 0.04, usageHours: 10, daysPerWeek: 5, isCritical: true, powerSource: "Standard assumption" },
    ],
  },
  {
    id: "lecture-hall",
    name: "Lecture Hall / Mini Auditorium (150 Pax)",
    sector: "academic",
    icon: "lecture-hall",
    description: "4 Ductable ACs, stage & hall lighting, PA audio system, dual projectors",
    defaultRoomsCount: 2,
    equipments: [
      { name: "3.0 Ton Ductable AC Unit", category: "hvac", defaultQty: 4, ratedKw: 3.5, usageHours: 5, daysPerWeek: 5, isCritical: false, powerSource: "Standard assumption" },
      { name: "Hall & Stage Spot LED Lighting", category: "lighting", defaultQty: 24, ratedKw: 0.05, usageHours: 5, daysPerWeek: 5, isCritical: true, powerSource: "Standard assumption" },
      { name: "PA Audio Amplifier & Sound System", category: "it", defaultQty: 2, ratedKw: 0.8, usageHours: 4, daysPerWeek: 5, isCritical: true, powerSource: "Standard assumption" },
      { name: "High-Lumen Dual Projectors", category: "it", defaultQty: 2, ratedKw: 0.5, usageHours: 4, daysPerWeek: 5, isCritical: false, powerSource: "Standard assumption" },
    ],
  },

  // ============================================================
  // 2. HOSTEL & RESIDENTIAL (REPETITIVE UNITS)
  // ============================================================
  {
    id: "hostel-room-2bed",
    name: "Standard 2-Bed Hostel Room",
    sector: "hostel",
    icon: "hostel-room-2bed",
    description: "2 ceiling fans, 2 LED tube lights, 2 study desk charging points, 1 exhaust fan",
    defaultRoomsCount: 60,
    equipments: [
      { name: "Ceiling Fans (80W)", category: "hostel", defaultQty: 2, ratedKw: 0.08, usageHours: 12, daysPerWeek: 7, isCritical: false, powerSource: "Standard assumption" },
      { name: "LED Tube Lights (20W)", category: "lighting", defaultQty: 2, ratedKw: 0.02, usageHours: 6, daysPerWeek: 7, isCritical: true, powerSource: "Standard assumption" },
      { name: "Study Desk & Laptop Charging Points", category: "hostel", defaultQty: 2, ratedKw: 0.065, usageHours: 6, daysPerWeek: 7, isCritical: false, powerSource: "Standard assumption" },
      { name: "Ventilation Exhaust Fan", category: "hvac", defaultQty: 1, ratedKw: 0.04, usageHours: 4, daysPerWeek: 7, isCritical: false, powerSource: "Standard assumption" },
    ],
  },
  {
    id: "hostel-room-ac",
    name: "Premium AC Hostel Room",
    sector: "hostel",
    icon: "hostel-room-ac",
    description: "1.0 Ton inverter AC, 1 BLDC fan, LED lighting, mini-fridge, charging stations",
    defaultRoomsCount: 40,
    equipments: [
      { name: "1.0 Ton Inverter Split AC", category: "hvac", defaultQty: 1, ratedKw: 1.1, usageHours: 8, daysPerWeek: 7, isCritical: false, powerSource: "Standard assumption" },
      { name: "BLDC Ceiling Fan (35W)", category: "hostel", defaultQty: 1, ratedKw: 0.035, usageHours: 12, daysPerWeek: 7, isCritical: false, powerSource: "Standard assumption" },
      { name: "LED Ambient & Reading Lights", category: "lighting", defaultQty: 2, ratedKw: 0.02, usageHours: 6, daysPerWeek: 7, isCritical: true, powerSource: "Standard assumption" },
      { name: "Compact Personal Refrigerator (50L)", category: "hostel", defaultQty: 1, ratedKw: 0.08, usageHours: 24, daysPerWeek: 7, isCritical: false, powerSource: "Standard assumption" },
      { name: "Laptop & Gadget Charging Station", category: "hostel", defaultQty: 2, ratedKw: 0.065, usageHours: 6, daysPerWeek: 7, isCritical: false, powerSource: "Standard assumption" },
    ],
  },
  {
    id: "hostel-washroom-block",
    name: "Hostel Washroom & Geyser Block",
    sector: "hostel",
    icon: "hostel-washroom-block",
    description: "4 Water geysers (2 kW each), ventilation exhaust blowers, corridor LED lights",
    defaultRoomsCount: 6,
    equipments: [
      { name: "Storage Water Geysers (25L / 2.0 kW)", category: "hostel", defaultQty: 4, ratedKw: 2.0, usageHours: 3, daysPerWeek: 7, isCritical: false, powerSource: "Standard assumption" },
      { name: "Heavy Duty Exhaust Blowers", category: "hvac", defaultQty: 2, ratedKw: 0.25, usageHours: 14, daysPerWeek: 7, isCritical: false, powerSource: "Standard assumption" },
      { name: "Corridor & Bathroom LED Battens", category: "lighting", defaultQty: 8, ratedKw: 0.02, usageHours: 12, daysPerWeek: 7, isCritical: true, powerSource: "Standard assumption" },
    ],
  },
  {
    id: "hostel-mess-dining",
    name: "Hostel Mess & Dining Hall (200 Pax)",
    sector: "hostel",
    icon: "hostel-mess-dining",
    description: "Commercial cold storage, dough kneader, kitchen exhaust hood, fans, lighting, RO dispenser",
    defaultRoomsCount: 2,
    equipments: [
      { name: "Commercial Refrigerator & Deep Freezer", category: "kitchen", defaultQty: 2, ratedKw: 1.2, usageHours: 24, daysPerWeek: 7, isCritical: true, powerSource: "Standard assumption" },
      { name: "Motorized Dough Kneader & Wet Grinder", category: "kitchen", defaultQty: 2, ratedKw: 1.5, usageHours: 3, daysPerWeek: 7, isCritical: false, powerSource: "Standard assumption" },
      { name: "Kitchen Exhaust & Fresh Air Hood Blowers", category: "kitchen", defaultQty: 2, ratedKw: 2.2, usageHours: 8, daysPerWeek: 7, isCritical: true, powerSource: "Standard assumption" },
      { name: "Dining Hall Ceiling Fans (80W)", category: "hostel", defaultQty: 12, ratedKw: 0.08, usageHours: 6, daysPerWeek: 7, isCritical: false, powerSource: "Standard assumption" },
      { name: "Dining Hall LED Fixtures", category: "lighting", defaultQty: 16, ratedKw: 0.04, usageHours: 6, daysPerWeek: 7, isCritical: true, powerSource: "Standard assumption" },
      { name: "Water Cooler cum Commercial RO Dispenser", category: "kitchen", defaultQty: 2, ratedKw: 0.6, usageHours: 12, daysPerWeek: 7, isCritical: true, powerSource: "Standard assumption" },
    ],
  },
  {
    id: "hostel-common-room",
    name: "Hostel Common / Recreation Lounge",
    sector: "hostel",
    icon: "hostel-common-room",
    description: "2 Split ACs, 55\" Smart TV, water cooler dispenser, ceiling fans, ambient lighting",
    defaultRoomsCount: 4,
    equipments: [
      { name: "1.5 Ton Split AC", category: "hvac", defaultQty: 2, ratedKw: 1.65, usageHours: 6, daysPerWeek: 7, isCritical: false, powerSource: "Standard assumption" },
      { name: "55\" LED Smart TV", category: "hostel", defaultQty: 1, ratedKw: 0.15, usageHours: 6, daysPerWeek: 7, isCritical: false, powerSource: "Standard assumption" },
      { name: "Refrigerated Water Cooler Dispenser", category: "hostel", defaultQty: 1, ratedKw: 0.5, usageHours: 14, daysPerWeek: 7, isCritical: false, powerSource: "Standard assumption" },
      { name: "Ceiling Fans & LED Battens", category: "lighting", defaultQty: 4, ratedKw: 0.08, usageHours: 8, daysPerWeek: 7, isCritical: false, powerSource: "Standard assumption" },
    ],
  },
  {
    id: "staff-quarters-2bhk",
    name: "Faculty / Staff Residence (2BHK)",
    sector: "hostel",
    icon: "staff-quarters-2bhk",
    description: "2 Split ACs, refrigerator, washing machine, microwave, fans, LED lighting, TV",
    defaultRoomsCount: 20,
    equipments: [
      { name: "1.5 Ton Inverter AC (Bedrooms)", category: "hvac", defaultQty: 2, ratedKw: 1.65, usageHours: 8, daysPerWeek: 7, isCritical: false, powerSource: "Standard assumption" },
      { name: "Double-Door Refrigerator (260L)", category: "kitchen", defaultQty: 1, ratedKw: 0.15, usageHours: 24, daysPerWeek: 7, isCritical: true, powerSource: "Standard assumption" },
      { name: "Automatic Washing Machine", category: "other", defaultQty: 1, ratedKw: 0.5, usageHours: 1.5, daysPerWeek: 7, isCritical: false, powerSource: "Standard assumption" },
      { name: "Microwave Oven / Induction Cooktop", category: "kitchen", defaultQty: 1, ratedKw: 1.2, usageHours: 1, daysPerWeek: 7, isCritical: false, powerSource: "Standard assumption" },
      { name: "Ceiling Fans & LED Lights (Flat)", category: "lighting", defaultQty: 8, ratedKw: 0.06, usageHours: 8, daysPerWeek: 7, isCritical: true, powerSource: "Standard assumption" },
      { name: "43\" Living Room Television", category: "other", defaultQty: 1, ratedKw: 0.1, usageHours: 4, daysPerWeek: 7, isCritical: false, powerSource: "Standard assumption" },
    ],
  },

  // ============================================================
  // 3. CORPORATE & ADMINISTRATIVE
  // ============================================================
  {
    id: "faculty-office",
    name: "Faculty / Executive Cabin (5 Desks)",
    sector: "corporate",
    icon: "faculty-office",
    description: "5 Desktops/Laptops, 1 Split AC, LED lighting, shared network printer",
    defaultRoomsCount: 15,
    equipments: [
      { name: "Desktop / Laptop Systems", category: "it", defaultQty: 5, ratedKw: 0.15, usageHours: 8, daysPerWeek: 5, isCritical: true, powerSource: "Standard assumption" },
      { name: "1.5 Ton Split AC", category: "hvac", defaultQty: 1, ratedKw: 1.65, usageHours: 8, daysPerWeek: 5, isCritical: false, powerSource: "Standard assumption" },
      { name: "LED Troffer Lighting", category: "lighting", defaultQty: 6, ratedKw: 0.04, usageHours: 8, daysPerWeek: 5, isCritical: true, powerSource: "Standard assumption" },
      { name: "Network Multi-Function Printer", category: "it", defaultQty: 1, ratedKw: 0.6, usageHours: 2, daysPerWeek: 5, isCritical: false, powerSource: "Standard assumption" },
    ],
  },
  {
    id: "open-workstation-pod",
    name: "Open Workstation Pod (10 Workstations)",
    sector: "corporate",
    icon: "open-workstation-pod",
    description: "10 Workstation Laptops with Dual Monitors, task lights, shared printer",
    defaultRoomsCount: 10,
    equipments: [
      { name: "Dual Monitor Workstation Setups", category: "it", defaultQty: 10, ratedKw: 0.15, usageHours: 9, daysPerWeek: 5, isCritical: true, powerSource: "Standard assumption" },
      { name: "Overhead Linear LED Troffers", category: "lighting", defaultQty: 6, ratedKw: 0.04, usageHours: 9, daysPerWeek: 5, isCritical: true, powerSource: "Standard assumption" },
      { name: "Under-desk Task Lights / Chargers", category: "it", defaultQty: 10, ratedKw: 0.03, usageHours: 9, daysPerWeek: 5, isCritical: false, powerSource: "Standard assumption" },
      { name: "Shared Floor Department Printer", category: "it", defaultQty: 1, ratedKw: 0.5, usageHours: 2, daysPerWeek: 5, isCritical: false, powerSource: "Standard assumption" },
    ],
  },
  {
    id: "conference-room",
    name: "Executive Board / Conference Room",
    sector: "corporate",
    icon: "conference-room",
    description: "2 Cassette ACs, 75\" video conference display, PTZ video bar, dimmable LED lighting",
    defaultRoomsCount: 4,
    equipments: [
      { name: "2.0 Ton Cassette AC", category: "hvac", defaultQty: 2, ratedKw: 2.2, usageHours: 5, daysPerWeek: 5, isCritical: false, powerSource: "Standard assumption" },
      { name: "75\" 4K Interactive Conference Display", category: "it", defaultQty: 1, ratedKw: 0.35, usageHours: 5, daysPerWeek: 5, isCritical: true, powerSource: "Standard assumption" },
      { name: "PTZ Video Soundbar & Mic Array", category: "it", defaultQty: 1, ratedKw: 0.12, usageHours: 5, daysPerWeek: 5, isCritical: true, powerSource: "Standard assumption" },
      { name: "Dimmable Architectural LED Panels", category: "lighting", defaultQty: 12, ratedKw: 0.03, usageHours: 6, daysPerWeek: 5, isCritical: true, powerSource: "Standard assumption" },
    ],
  },

  // ============================================================
  // 4. HEALTHCARE & HOSPITALITY
  // ============================================================
  {
    id: "hospital-patient-ward",
    name: "Hospital Patient Ward (6-Bed Unit)",
    sector: "healthcare",
    icon: "hospital-patient-ward",
    description: "6 Multi-para monitors, 2 oxygen concentrators, 2 split ACs, fans, over-bed medical lighting",
    defaultRoomsCount: 8,
    equipments: [
      { name: "Multi-parameter Patient Monitors", category: "labs", defaultQty: 6, ratedKw: 0.08, usageHours: 24, daysPerWeek: 7, isCritical: true, powerSource: "Standard assumption" },
      { name: "Oxygen Concentrator Medical Outlets", category: "labs", defaultQty: 2, ratedKw: 0.4, usageHours: 18, daysPerWeek: 7, isCritical: true, powerSource: "Standard assumption" },
      { name: "1.5 Ton Split AC (Continuous Run)", category: "hvac", defaultQty: 2, ratedKw: 1.65, usageHours: 24, daysPerWeek: 7, isCritical: true, powerSource: "Standard assumption" },
      { name: "Ward Ceiling Fans (BLDC 35W)", category: "hvac", defaultQty: 6, ratedKw: 0.035, usageHours: 24, daysPerWeek: 7, isCritical: true, powerSource: "Standard assumption" },
      { name: "Medical Over-bed Inspection Lights", category: "lighting", defaultQty: 6, ratedKw: 0.03, usageHours: 12, daysPerWeek: 7, isCritical: true, powerSource: "Standard assumption" },
    ],
  },
  {
    id: "hotel-guest-room",
    name: "Hotel / Guest House Deluxe Room",
    sector: "healthcare",
    icon: "hotel-guest-room",
    description: "1.5 Ton inverter AC, 43\" Smart TV, mini bar fridge, geyser, kettle, ambient lighting",
    defaultRoomsCount: 25,
    equipments: [
      { name: "1.5 Ton 5-Star Inverter AC", category: "hvac", defaultQty: 1, ratedKw: 1.4, usageHours: 10, daysPerWeek: 7, isCritical: false, powerSource: "Standard assumption" },
      { name: "43\" Smart LED Hospitality TV", category: "other", defaultQty: 1, ratedKw: 0.09, usageHours: 5, daysPerWeek: 7, isCritical: false, powerSource: "Standard assumption" },
      { name: "Silent Mini Bar Refrigerator (40L)", category: "kitchen", defaultQty: 1, ratedKw: 0.07, usageHours: 24, daysPerWeek: 7, isCritical: false, powerSource: "Standard assumption" },
      { name: "Instant Bathroom Water Geyser", category: "other", defaultQty: 1, ratedKw: 2.0, usageHours: 1, daysPerWeek: 7, isCritical: false, powerSource: "Standard assumption" },
      { name: "Electric Hospitality Kettle", category: "kitchen", defaultQty: 1, ratedKw: 1.2, usageHours: 0.5, daysPerWeek: 7, isCritical: false, powerSource: "Standard assumption" },
      { name: "Ambient, Cove & Vanity LED Lights", category: "lighting", defaultQty: 8, ratedKw: 0.02, usageHours: 6, daysPerWeek: 7, isCritical: false, powerSource: "Standard assumption" },
    ],
  },

  // ============================================================
  // 5. UTILITIES & CAMPUS INFRASTRUCTURE
  // ============================================================
  {
    id: "server-room",
    name: "Server / Data Center Room",
    sector: "utility",
    icon: "server-room",
    description: "4 Server racks (14 kW IT), 2 precision CRAC coolers, 15 kW online UPS",
    defaultRoomsCount: 1,
    equipments: [
      { name: "Server Racks (IT Compute & Storage)", category: "it", defaultQty: 4, ratedKw: 3.5, usageHours: 24, daysPerWeek: 7, isCritical: true, powerSource: "Nameplate" },
      { name: "Precision Cooling AC (CRAC Unit)", category: "hvac", defaultQty: 2, ratedKw: 5.5, usageHours: 24, daysPerWeek: 7, isCritical: true, powerSource: "Nameplate" },
      { name: "Online Modular Double-Conversion UPS", category: "it", defaultQty: 1, ratedKw: 15.0, usageHours: 24, daysPerWeek: 7, isCritical: true, powerSource: "Nameplate" },
    ],
  },
  {
    id: "pump-house",
    name: "Water Supply & STP Pumping Station",
    sector: "utility",
    icon: "pump-house",
    description: "2x 7.5 HP transfer pumps, 2x 5.0 HP booster pumps, 2x 3.0 HP STP aeration blowers",
    defaultRoomsCount: 1,
    equipments: [
      { name: "7.5 HP Raw Water Transfer Pump", category: "pumps", defaultQty: 2, ratedKw: 5.5, usageHours: 6, daysPerWeek: 7, isCritical: true, powerSource: "Nameplate" },
      { name: "5.0 HP Hydro-pneumatic Booster Pump", category: "pumps", defaultQty: 2, ratedKw: 3.7, usageHours: 8, daysPerWeek: 7, isCritical: true, powerSource: "Nameplate" },
      { name: "3.0 HP STP Aeration & Sludge Blower", category: "pumps", defaultQty: 2, ratedKw: 2.2, usageHours: 14, daysPerWeek: 7, isCritical: true, powerSource: "Nameplate" },
    ],
  },
  {
    id: "ev-charging-hub",
    name: "EV Charging Bay (Dual Charger)",
    sector: "utility",
    icon: "ev-charging-hub",
    description: "2x 7.4 kW AC Type-2 EV chargers, canopy LED floodlights, safety kiosk",
    defaultRoomsCount: 2,
    equipments: [
      { name: "7.4 kW Fast AC Type-2 Charger Gun", category: "ev", defaultQty: 2, ratedKw: 7.4, usageHours: 6, daysPerWeek: 7, isCritical: false, powerSource: "Nameplate" },
      { name: "Canopy High-Mast LED Floodlights", category: "lighting", defaultQty: 4, ratedKw: 0.08, usageHours: 12, daysPerWeek: 7, isCritical: true, powerSource: "Standard assumption" },
      { name: "Smart Metering & Telemetry Kiosk", category: "it", defaultQty: 1, ratedKw: 0.3, usageHours: 24, daysPerWeek: 7, isCritical: true, powerSource: "Standard assumption" },
    ],
  },
];

export const BUILDING_ZONES = [
  { id: "academic", name: "Academic Zone", icon: "academic", defaultRooms: ["std-classroom", "computer-lab", "science-lab", "lecture-hall"] },
  { id: "hostel", name: "Hostel & Residential Zone", icon: "hostel", defaultRooms: ["hostel-room-2bed", "hostel-room-ac", "hostel-washroom-block", "hostel-mess-dining", "hostel-common-room", "staff-quarters-2bhk"] },
  { id: "admin", name: "Administration & Offices", icon: "corporate", defaultRooms: ["faculty-office", "open-workstation-pod", "conference-room"] },
  { id: "central_utilities", name: "Central Utilities & Plant", icon: "utility", defaultRooms: ["server-room", "pump-house", "ev-charging-hub"] },
];

