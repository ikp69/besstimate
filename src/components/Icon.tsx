import React from "react";
import {
  GraduationCap,
  Laptop,
  FlaskConical,
  Landmark,
  BedDouble,
  Snowflake,
  ShowerHead,
  Utensils,
  Gamepad2,
  Home,
  Briefcase,
  Monitor,
  Users,
  Stethoscope,
  Hotel,
  Server,
  Cog,
  Zap,
  Building2,
  Lightbulb,
  Package,
  ClipboardList,
  Search,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Camera,
  Target,
  BarChart3,
  Ruler,
  DollarSign,
  Plus,
  HelpCircle,
  SlidersHorizontal,
  Info,
  Layers,
  Wrench,
  Gauge,
  FileText,
  Check,
  TrendingUp,
  Award,
  Calendar,
  Clock
} from "lucide-react";

interface IconProps extends React.SVGProps<SVGSVGElement> {
  name: string;
  className?: string;
}

export function AppIcon({ name, className = "w-4 h-4 inline-block", ...props }: IconProps) {
  const cleanName = (name || "").trim().toLowerCase();

  switch (cleanName) {
    // Sector / Room / Category icons
    case "academic":
    case "school":
    case "std-classroom":
    case "🏫":
      return <GraduationCap className={className} {...props} />;
    case "computer":
    case "computer-lab":
    case "it":
    case "💻":
    case "🖥️":
      return <Monitor className={className} {...props} />;
    case "labs":
    case "science-lab":
    case "flask":
    case "🔬":
      return <FlaskConical className={className} {...props} />;
    case "landmark":
    case "lecture-hall":
    case "🏛️":
      return <Landmark className={className} {...props} />;
    case "hostel":
    case "hostel-room-2bed":
    case "bed":
    case "🛏️":
      return <BedDouble className={className} {...props} />;
    case "hvac":
    case "hostel-room-ac":
    case "snowflake":
    case "❄️":
      return <Snowflake className={className} {...props} />;
    case "shower":
    case "hostel-washroom-block":
    case "🚿":
      return <ShowerHead className={className} {...props} />;
    case "kitchen":
    case "hostel-mess-dining":
    case "utensils":
    case "🍲":
      return <Utensils className={className} {...props} />;
    case "gamepad":
    case "hostel-common-room":
    case "🎮":
      return <Gamepad2 className={className} {...props} />;
    case "home":
    case "staff-quarters-2bhk":
    case "🏡":
      return <Home className={className} {...props} />;
    case "corporate":
    case "faculty-office":
    case "briefcase":
    case "💼":
      return <Briefcase className={className} {...props} />;
    case "open-workstation-pod":
      return <Laptop className={className} {...props} />;
    case "handshake":
    case "conference-room":
    case "🤝":
      return <Users className={className} {...props} />;
    case "healthcare":
    case "hospital":
    case "hospital-patient-ward":
    case "🏥":
      return <Stethoscope className={className} {...props} />;
    case "hotel":
    case "hotel-guest-room":
    case "🏨":
      return <Hotel className={className} {...props} />;
    case "server":
    case "server-room":
      return <Server className={className} {...props} />;
    case "utility":
    case "pumps":
    case "pump-house":
    case "cog":
    case "⚙️":
      return <Cog className={className} {...props} />;
    case "ev":
    case "ev-charging-hub":
    case "zap":
    case "⚡":
      return <Zap className={className} {...props} />;
    case "all":
    case "admin":
    case "building":
    case "central_utilities":
    case "🏢":
    case "🏗️":
      return <Building2 className={className} {...props} />;
    case "lighting":
    case "bulb":
    case "💡":
      return <Lightbulb className={className} {...props} />;
    case "other":
    case "package":
    case "📦":
      return <Package className={className} {...props} />;

    // Navigation & UI icons
    case "site":
    case "site-info":
      return <Building2 className={className} {...props} />;
    case "electrical":
      return <Zap className={className} {...props} />;
    case "loads":
    case "load-inventory":
    case "📊":
      return <BarChart3 className={className} {...props} />;
    case "meters":
    case "meter-readings":
    case "📏":
      return <Gauge className={className} {...props} />;
    case "bills":
    case "bills-tariff":
    case "💰":
      return <DollarSign className={className} {...props} />;
    case "critical":
    case "critical-loads":
    case "🔴":
    case "🚨":
      return <AlertCircle className={className} {...props} />;
    case "objective":
    case "bess-objective":
    case "🎯":
      return <Target className={className} {...props} />;
    case "safety":
    case "feasibility":
    case "🛡️":
      return <ShieldCheck className={className} {...props} />;
    case "photos":
    case "📷":
      return <Camera className={className} {...props} />;
    case "summary":
    case "✅":
      return <CheckCircle2 className={className} {...props} />;
    case "search":
    case "🔍":
      return <Search className={className} {...props} />;
    case "clipboard":
    case "📋":
      return <ClipboardList className={className} {...props} />;
    case "plus":
    case "➕":
      return <Plus className={className} {...props} />;
    case "info":
    case "💡":
      return <Info className={className} {...props} />;

    default:
      return <Building2 className={className} {...props} />;
  }
}
