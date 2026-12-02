# BESStimate — Lith-On BESS Viability & Sizing Survey App (MVP)

BESStimate is a mobile-first, offline-capable web application built for **Lith-On** to evaluate C&I Battery Energy Storage System (BESS) viability and sizing for educational institutions (schools, colleges, and universities) across India.

---

## 🚀 Key Features

1. **Surveyor Mobile Wizard**: 10-step form with 48px touch targets, GPS capture, camera photo tagging, offline draft autosave (IndexedDB via Dexie.js), and 15-minute interval CSV data upload.
2. **Engineer / Admin Dashboard**: Site review portal, interval load profile chart, category load breakdown, and live editable assumptions.
3. **Pure Viability & Sizing Engine**: Pure TypeScript logic (`src/lib/engine/`) evaluating:
   - **4 Technical Gates** (Space, Access, Flood, Connection distance)
   - **4 Value Streams** (DG displacement, Peak shaving, ToD arbitrage, Solar shifting)
   - **Data Confidence Rating** (High / Medium / Low)
   - **3 Sizing Options** (Minimum, Recommended, Extended) with binding constraints.
4. **Export Engine**: One-click CSV/Excel report generation and print-ready PDF view.

---

## 🛠 Tech Stack

- **Framework**: Next.js 15 (App Router) + TypeScript
- **Styling**: Tailwind CSS (Dark Mode Design System)
- **Charts**: Recharts
- **Offline Storage**: Dexie.js (IndexedDB)
- **CSV Parser**: PapaParse
- **Database**: PostgreSQL Schema (DDL provided)

---

## 📦 Quickstart & Running Locally

### Prerequisites
- Node.js 18.x or higher
- npm 9.x or higher

### Installation & Setup

```bash
# Clone repository
git clone https://github.com/lith-on/besstimate.git
cd besstimate

# Install dependencies
npm install

# Run development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser (or use Mobile View in Chrome DevTools set to 360px width).

### Running Unit Tests

To run the pure calculation engine unit tests:

```bash
npx tsx --test src/lib/engine/engine.test.ts
```

### Production Build

```bash
npm run build
npm run start
```

---

## 📁 Repository Navigation & Artifacts

- **Database DDL & ER Diagram**: [`database_schema.md`](file:///C:/Users/91721/.gemini/antigravity-ide/brain/4d445810-2225-4679-954c-cad208d67395/database_schema.md)
- **Viability & Sizing Logic Specification**: [`logic_spec.md`](file:///C:/Users/91721/.gemini/antigravity-ide/brain/4d445810-2225-4679-954c-cad208d67395/logic_spec.md)
- **Calculation Engine Core**: [`src/lib/engine/index.ts`](file:///d:/Projects/npo-jibb/besstimate/src/lib/engine/index.ts)
- **Engine Unit Tests**: [`src/lib/engine/engine.test.ts`](file:///d:/Projects/npo-jibb/besstimate/src/lib/engine/engine.test.ts)

---

## ⚡ License
Internal tool developed for Lith-On Energy Systems. All outputs are labelled **Preliminary**.
