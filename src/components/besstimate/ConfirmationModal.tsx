"use client";

import React from "react";

interface ConfirmationModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  confirmText?: string;
  cancelLabel?: string;
  confirmVariant?: "danger" | "primary";
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmationModal({
  isOpen,
  title,
  message,
  confirmLabel,
  confirmText,
  cancelLabel = "Cancel",
  confirmVariant = "danger",
  onConfirm,
  onCancel,
}: ConfirmationModalProps) {
  const finalConfirmLabel = confirmText || confirmLabel || "Confirm";
  if (!isOpen) return null;

  return (
    <div className="confirm-overlay" onClick={onCancel} role="dialog" aria-modal="true" aria-label={title}>
      <div className="confirm-dialog" onClick={(e) => e.stopPropagation()}>
        <h3 className="confirm-dialog-title">{title}</h3>
        <p className="confirm-dialog-text">{message}</p>
        <div className="confirm-dialog-actions">
          <button
            type="button"
            className="btn-secondary text-sm px-5 py-2.5 min-h-0"
            onClick={onCancel}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`text-sm px-5 py-2.5 min-h-0 font-bold rounded-xl border-none cursor-pointer transition-all ${
              confirmVariant === "danger"
                ? "bg-danger-500 text-white hover:bg-danger-600"
                : "btn-primary"
            }`}
            onClick={onConfirm}
          >
            {finalConfirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
