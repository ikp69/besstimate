"use client";

import { useEffect } from "react";
import { PHOTO_TAG_LABELS, type Photo, type PhotoTag } from "@/lib/types";
import { AppIcon } from "@/components/Icon";
import { FormattedDate } from "@/components/besstimate/FormattedDate";

interface PhotoLightboxModalProps {
  isOpen: boolean;
  photos: Photo[];
  currentIndex: number;
  onClose: () => void;
  onNavigate: (index: number) => void;
}

export function PhotoLightboxModal({
  isOpen,
  photos,
  currentIndex,
  onClose,
  onNavigate,
}: PhotoLightboxModalProps) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft" && currentIndex > 0) onNavigate(currentIndex - 1);
      if (e.key === "ArrowRight" && currentIndex < photos.length - 1) onNavigate(currentIndex + 1);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, currentIndex, photos.length, onClose, onNavigate]);

  if (!isOpen || photos.length === 0) return null;

  const currentPhoto = photos[currentIndex] || photos[0];
  const tagLabel = PHOTO_TAG_LABELS[currentPhoto.tag as PhotoTag] || currentPhoto.tag;

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center p-3 sm:p-6 bg-black/90 backdrop-blur-md transition-all duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative max-w-5xl w-full max-h-[95vh] flex flex-col items-center justify-between space-y-3">
        {/* Header Bar */}
        <div className="w-full flex items-center justify-between text-white px-2">
          <div className="flex items-center gap-2.5">
            <span className="px-2.5 py-1 text-xs font-bold uppercase rounded-md bg-brand-500 text-white shadow-sm tracking-wider">
              {tagLabel}
            </span>
            <span className="text-xs text-slate-300 font-mono font-semibold">
              Photo {currentIndex + 1} of {photos.length}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors text-sm font-bold shadow-md cursor-pointer"
            title="Close Lightbox (Esc)"
          >
            ✕
          </button>
        </div>

        {/* Main Image Container & Navigation Overlay */}
        <div className="relative w-full flex-1 min-h-[50vh] max-h-[72vh] flex items-center justify-center bg-black/60 rounded-2xl overflow-hidden border border-white/10 shadow-2xl">
          {currentPhoto.dataUrl ? (
            <img
              src={currentPhoto.dataUrl}
              alt={currentPhoto.caption || tagLabel}
              className="max-h-[70vh] w-auto max-w-full object-contain rounded-xl select-none"
            />
          ) : (
            <div className="flex flex-col items-center justify-center py-20 text-slate-400 space-y-2">
              <AppIcon name="photos" className="w-12 h-12 text-slate-500" />
              <p className="text-xs font-semibold">Image unavailable</p>
            </div>
          )}

          {/* Previous Arrow */}
          {currentIndex > 0 && (
            <button
              type="button"
              onClick={() => onNavigate(currentIndex - 1)}
              className="absolute left-3 top-1/2 -translate-y-1/2 p-3 rounded-full bg-black/60 hover:bg-black/90 text-white transition-all backdrop-blur-sm border border-white/20 shadow-lg hover:scale-110 active:scale-95 cursor-pointer"
              title="Previous Photo (←)"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M15 18l-6-6 6-6" />
              </svg>
            </button>
          )}

          {/* Next Arrow */}
          {currentIndex < photos.length - 1 && (
            <button
              type="button"
              onClick={() => onNavigate(currentIndex + 1)}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-3 rounded-full bg-black/60 hover:bg-black/90 text-white transition-all backdrop-blur-sm border border-white/20 shadow-lg hover:scale-110 active:scale-95 cursor-pointer"
              title="Next Photo (→)"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M9 18l6-6-6-6" />
              </svg>
            </button>
          )}
        </div>

        {/* Footer Meta Details */}
        <div className="w-full bg-slate-900/95 border border-slate-800 rounded-xl p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-slate-200">
          <div className="space-y-0.5">
            <p className="font-semibold text-white text-sm">{currentPhoto.caption || tagLabel}</p>
            <p className="text-[11px] text-slate-400 font-mono">
              Captured: <FormattedDate date={currentPhoto.capturedAt} type="datetime" />
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {currentPhoto.latitude && currentPhoto.longitude ? (
              <a
                href={`https://www.google.com/maps?q=${currentPhoto.latitude},${currentPhoto.longitude}`}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1.5 rounded-lg bg-emerald-950/80 hover:bg-emerald-900 text-emerald-400 border border-emerald-500/40 font-mono font-bold text-[11px] flex items-center gap-1.5 transition-colors shadow-sm"
              >
                <AppIcon name="location" className="w-3.5 h-3.5 text-emerald-400" />
                <span>
                  {currentPhoto.latitude.toFixed(5)}°, {currentPhoto.longitude.toFixed(5)}°
                </span>
                <span className="text-[9px] underline text-emerald-300 ml-1">Map ↗</span>
              </a>
            ) : (
              <span className="text-[11px] font-mono text-slate-400 bg-slate-800 px-2.5 py-1 rounded-md">
                No GPS Metadata
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
