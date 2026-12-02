import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SurveyProvider } from "@/lib/survey-context";

export const metadata: Metadata = {
  title: "BESStimate — BESS Survey & Sizing | Lith-On",
  description:
    "Site survey, viability assessment, and battery energy storage system sizing tool for C&I customers in India.",
  manifest: "/manifest.json",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#f8fafc",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-surface-900 text-surface-50">
        <SurveyProvider>{children}</SurveyProvider>
      </body>
    </html>
  );
}
