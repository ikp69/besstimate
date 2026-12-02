import React from "react";
import { AppIcon } from "@/components/Icon";

interface PageHeaderProps {
  icon?: React.ReactNode;
  iconName?: string;
  title: string;
  description: string;
  whyItMatters?: string;
  showRequiredNotice?: boolean;
}

export function PageHeader({ icon, iconName, title, description, whyItMatters, showRequiredNotice = true }: PageHeaderProps) {
  return (
    <div className="mb-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold text-surface-900 flex items-center gap-2.5">
          {iconName ? <AppIcon name={iconName} className="w-6 h-6 text-brand-500" /> : icon ? <span className="text-2xl">{icon}</span> : null}
          {title}
        </h2>
        {showRequiredNotice && (
          <span className="text-[11px] text-red-600 font-bold bg-red-50 border border-red-200 px-2.5 py-1 rounded-full flex items-center gap-1 shadow-2xs">
            <span className="text-sm leading-none">*</span>
            <span>Indicates required fields</span>
          </span>
        )}
      </div>
      <p className="text-sm text-surface-600 mt-1.5 leading-relaxed">
        {description}
      </p>
      {whyItMatters && (
        <div className="mt-3 p-3 bg-brand-50 border border-brand-200/80 rounded-xl text-xs text-surface-700">
          <span className="font-bold text-brand-brightblue">Why this matters: </span>
          {whyItMatters}
        </div>
      )}
    </div>
  );
}
