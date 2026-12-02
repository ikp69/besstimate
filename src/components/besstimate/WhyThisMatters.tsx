"use client";

import React, { useState } from "react";

interface WhyThisMattersProps {
  children: React.ReactNode;
  defaultOpen?: boolean;
}

export function WhyThisMatters({ children, defaultOpen = true }: WhyThisMattersProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <div className="why-panel mb-5">
      <button
        type="button"
        className="why-panel-title w-full text-left cursor-pointer"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
          <circle cx="8" cy="8" r="7" stroke="currentColor" strokeWidth="1.5" />
          <path d="M8 7V11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="8" cy="5" r="0.75" fill="currentColor" />
        </svg>
        <span>Why we ask this</span>
        <svg
          width="12"
          height="12"
          viewBox="0 0 12 12"
          fill="none"
          className={`ml-auto transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
        >
          <path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {isOpen && (
        <div className="why-panel-text mt-1 animate-fade-in">
          {children}
        </div>
      )}
    </div>
  );
}
