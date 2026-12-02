import React from "react";

interface SectionCardProps {
  title?: string;
  description?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export function SectionCard({ title, description, icon, action, children, className = "" }: SectionCardProps) {
  return (
    <div className={`section-card ${className}`}>
      {(title || action) && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            {title && (
              <div className="section-card-title flex items-center gap-2">
                {icon && <span>{icon}</span>}
                {title}
              </div>
            )}
            {description && (
              <p className="text-xs text-surface-400 mt-1">{description}</p>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      {children}
    </div>
  );
}
