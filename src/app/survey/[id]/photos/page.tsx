"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import { usePathname } from "next/navigation";
import { useSurveys } from "@/lib/survey-context";
import { PHOTO_TAG_LABELS, type Photo, type PhotoTag } from "@/lib/types";
import { AppIcon } from "@/components/Icon";
import { PageHeader, SectionCard, ConfirmationModal, PhotoLightboxModal } from "@/components/besstimate";
import { useAutosaveStatus } from "../layout";

const REQUIRED_PHOTO_CONFIG: { tag: PhotoTag; label: string; required: boolean; description: string }[] = [
  { tag: "bess_location", label: "Proposed BESS Location", required: true, description: "Yard / land area cleared for containerized BESS" },
  { tag: "main_panel", label: "Main Switchgear / Incomer Panel", required: true, description: "Main circuit breaker, busbar & rating plate" },
  { tag: "transformer", label: "Main Substation / Transformer", required: true, description: "Transformer rating plate & HT/LT bushings" },
  { tag: "meter", label: "Utility Energy Meter", required: true, description: "Grid billing meter & CT/PT ratio plate" },
  { tag: "dg", label: "DG Set (if available)", required: false, description: "Generator controller & alternator badge" },
  { tag: "cable_route", label: "Cable Route & Trench", required: false, description: "Pathway from transformer to BESS yard" },
  { tag: "electrical_room", label: "Electrical Control Room", required: false, description: "Indoor panel room layout and clearance" },
  { tag: "access_road", label: "Site Access Road", required: false, description: "Entry road for heavy crane & BESS delivery truck" },
];

export default function PhotosStep() {
  const pathname = usePathname();
  const surveyId = pathname.split("/")[2] || "srv-001";
  const { getSurvey, updateSurveyData } = useSurveys();
  const record = getSurvey(surveyId);
  const { triggerSave } = useAutosaveStatus();

  const photos: Photo[] = record.photos || [];
  const setPhotos = useCallback(
    (newPhotos: Photo[]) => {
      updateSurveyData(surveyId, "photos", newPhotos);
      triggerSave();
    },
    [surveyId, updateSurveyData, triggerSave]
  );

  const [selectedTag, setSelectedTag] = useState<PhotoTag>("bess_location");
  const [isCapturingGeo, setIsCapturingGeo] = useState(false);
  const [photoToDelete, setPhotoToDelete] = useState<string | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  // Live WebRTC Camera Viewfinder state
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, [stopCameraStream]);

  const openCameraViewfinder = async (tag: PhotoTag) => {
    setSelectedTag(tag);
    setCameraError(null);
    setIsCameraOpen(true);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
    } catch (err: any) {
      console.warn("Camera access failed or denied:", err);
      setCameraError("Unable to access live camera stream. You can use native camera input fallback.");
    }
  };

  const closeCameraViewfinder = () => {
    stopCameraStream();
    setIsCameraOpen(false);
    setCameraError(null);
  };

  const snapPhotoFromCamera = () => {
    if (!videoRef.current) return;

    setIsCapturingGeo(true);
    const video = videoRef.current;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    }
    const dataUrl = canvas.toDataURL("image/jpeg", 0.85);

    const savePhoto = (lat?: number, lng?: number) => {
      setPhotos([
        {
          id: `ph-${Date.now()}`,
          surveyId,
          tag: selectedTag,
          caption: `${PHOTO_TAG_LABELS[selectedTag]} live camera photo`,
          dataUrl,
          latitude: lat,
          longitude: lng,
          capturedAt: new Date().toISOString(),
          syncStatus: "local",
        },
        ...photos,
      ]);
      setIsCapturingGeo(false);
      closeCameraViewfinder();
    };

    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => savePhoto(pos.coords.latitude, pos.coords.longitude),
        () => savePhoto(),
        { enableHighAccuracy: true, timeout: 6000, maximumAge: 0 }
      );
    } else {
      savePhoto();
    }
  };

  const compressImage = (file: File): Promise<string> => {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (event) => {
        const rawDataUrl = event.target?.result as string;
        const img = new Image();
        img.onload = () => {
          const MAX_WIDTH = 1280;
          const MAX_HEIGHT = 960;
          let width = img.width;
          let height = img.height;

          if (width > height) {
            if (width > MAX_WIDTH) {
              height = Math.round((height * MAX_WIDTH) / width);
              width = MAX_WIDTH;
            }
          } else {
            if (height > MAX_HEIGHT) {
              width = Math.round((width * MAX_HEIGHT) / height);
              height = MAX_HEIGHT;
            }
          }

          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(img, 0, 0, width, height);
            resolve(canvas.toDataURL("image/jpeg", 0.75));
          } else {
            resolve(rawDataUrl);
          }
        };
        img.onerror = () => resolve(rawDataUrl);
        img.src = rawDataUrl;
      };
      reader.onerror = () => resolve("");
      reader.readAsDataURL(file);
    });
  };

  const handleNativeFileInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsCapturingGeo(true);

    const compressedDataUrl = await compressImage(file);
    if (!compressedDataUrl) {
      setIsCapturingGeo(false);
      return;
    }

    const processPhoto = (lat?: number, lng?: number) => {
      setPhotos([
        {
          id: `ph-${Date.now()}`,
          surveyId,
          tag: selectedTag,
          caption: `${PHOTO_TAG_LABELS[selectedTag]} camera photo`,
          dataUrl: compressedDataUrl,
          latitude: lat,
          longitude: lng,
          capturedAt: new Date().toISOString(),
          syncStatus: "local",
        },
        ...photos,
      ]);
      setIsCapturingGeo(false);
      closeCameraViewfinder();
      if (fileInputRef.current) fileInputRef.current.value = "";
    };

    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => processPhoto(pos.coords.latitude, pos.coords.longitude),
        () => processPhoto(),
        { enableHighAccuracy: true, timeout: 6000, maximumAge: 0 }
      );
    } else {
      processPhoto();
    }
  };

  const confirmDeletePhoto = () => {
    if (photoToDelete) {
      setPhotos(photos.filter((p) => p.id !== photoToDelete));
      setPhotoToDelete(null);
    }
  };

  const capturedTagsSet = new Set(photos.map((p) => p.tag));
  const missingRequired = REQUIRED_PHOTO_CONFIG.filter((item) => item.required && !capturedTagsSet.has(item.tag));
  const isAllRequiredCaptured = missingRequired.length === 0;

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      <PageHeader
        iconName="photos"
        title="Geo-Tagged Site Photos"
        description="Capture key electrical components, substation, and proposed BESS location using device camera with live GPS coordinates."
        whyItMatters="Camera-captured geo-tagged site photos verify spatial clearances, cable route feasibility, and equipment condition for engineering review prior to procurement."
      />

      {/* Hidden Native Camera Input Fallback */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handleNativeFileInput}
      />

      {/* Required Stage Progress Banner */}
      {isAllRequiredCaptured ? (
        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-emerald-900 dark:text-emerald-200 shadow-sm">
          <div className="flex items-center gap-2.5 font-semibold">
            <span className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center text-xs font-bold shadow-sm">
              ✓
            </span>
            <span>All required component site photos captured! Ready to move to Summary stage.</span>
          </div>
          <span className="font-mono text-[11px] font-bold bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 px-2.5 py-1 rounded-lg">
            4 / 4 Required Captured
          </span>
        </div>
      ) : (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200 shadow-sm">
          <div className="flex items-center gap-2.5 font-semibold">
            <span className="w-6 h-6 rounded-full bg-amber-500 text-white flex items-center justify-center text-xs font-bold shadow-sm">
              !
            </span>
            <span>
              Every required photo must be captured via camera to complete this stage ({missingRequired.length} remaining).
            </span>
          </div>
          <span className="font-mono text-[11px] font-bold bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 px-2.5 py-1 rounded-lg shrink-0">
            {4 - missingRequired.length} / 4 Required Captured
          </span>
        </div>
      )}

      {/* Required Checklist Grid */}
      <SectionCard
        title="Camera Photo Checklist by Component"
        description="Tap camera button next to each required component to launch live camera viewfinder (Storage upload disabled)"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {REQUIRED_PHOTO_CONFIG.map((item) => {
            const hasCaptured = capturedTagsSet.has(item.tag);
            const count = photos.filter((p) => p.tag === item.tag).length;

            return (
              <div
                key={item.tag}
                className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 transition-all ${
                  hasCaptured
                    ? "bg-emerald-50/40 dark:bg-emerald-950/15 border-emerald-200 dark:border-emerald-800/50"
                    : item.required
                    ? "bg-amber-50/40 dark:bg-amber-950/15 border-amber-200 dark:border-amber-800/50"
                    : "bg-surface-50 dark:bg-surface-800/40 border-surface-200 dark:border-surface-700"
                }`}
              >
                <div className="space-y-0.5 flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        hasCaptured ? "bg-emerald-500" : item.required ? "bg-amber-500" : "bg-surface-300"
                      }`}
                    />
                    <span className="text-xs font-bold text-surface-900 dark:text-surface-100 truncate">
                      {item.label}
                    </span>
                    {item.required && (
                      <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-rose-100 text-rose-700">
                        Req
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 truncate">{item.description}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {count > 0 && (
                    <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700 shadow-2xs">
                      {count} {count === 1 ? "photo" : "photos"}
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => openCameraViewfinder(item.tag)}
                    disabled={isCapturingGeo}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all ${
                      hasCaptured
                        ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                        : "bg-brand-brightblue hover:bg-brand-blue text-white"
                    } ${isCapturingGeo ? "opacity-75 cursor-not-allowed" : ""}`}
                  >
                    <AppIcon name="photos" className="w-3.5 h-3.5 text-white" />
                    <span>{hasCaptured ? "Retake" : "Camera"}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </SectionCard>

      {/* Captured Photo Gallery Grid */}
      <SectionCard
        title={`Captured Site Photos (${photos.length})`}
        description="Live camera evidence gallery attached with GPS coordinates (Click any photo to open Lightbox)"
      >
        {photos.length === 0 ? (
          <div className="text-center py-10 space-y-3">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center text-brand-brightblue shadow-xs">
              <AppIcon name="photos" className="w-6 h-6 text-brand-brightblue" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900">No Camera Photos Captured Yet</p>
              <p className="text-xs text-slate-600 mt-1 max-w-sm mx-auto">
                Tap the <strong>"Camera"</strong> button next to each required component above to launch live device camera and snap geo-tagged photos.
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {photos.map((photo, idx) => (
              <div
                key={photo.id}
                className="p-3 rounded-xl border border-slate-200 bg-white space-y-2.5 overflow-hidden shadow-xs hover:border-brand-brightblue/60 transition-colors group cursor-pointer"
                onClick={() => setLightboxIndex(idx)}
              >
                <div className="h-48 bg-slate-100 rounded-lg overflow-hidden relative flex items-center justify-center text-3xl shadow-inner">
                  {photo.dataUrl ? (
                    <img src={photo.dataUrl} alt={photo.caption} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200" />
                  ) : (
                    <AppIcon name="electrical" className="w-8 h-8 text-slate-400" />
                  )}

                  <span className="absolute top-2 left-2 text-[10px] font-bold uppercase bg-white/95 backdrop-blur-xs px-2 py-0.5 rounded-md text-brand-brightblue border border-blue-200 shadow-xs">
                    {PHOTO_TAG_LABELS[photo.tag] || photo.tag}
                  </span>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setPhotoToDelete(photo.id);
                    }}
                    className="absolute top-2 right-2 p-1.5 rounded-lg bg-rose-500/90 hover:bg-rose-600 text-white transition-colors shadow-sm"
                    title="Delete photo"
                  >
                    <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                      <path d="M2 2L10 10M10 2L2 10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                    </svg>
                  </button>

                  <span className="absolute top-2 right-10 bg-black/60 backdrop-blur-xs text-[9px] font-bold text-white px-1.5 py-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity">
                    🔍 Expand
                  </span>

                  {photo.latitude && photo.longitude ? (
                    <span className="absolute bottom-2 left-2 text-[10px] font-mono font-bold bg-slate-900/80 backdrop-blur-xs px-2 py-0.5 rounded-md text-emerald-400 border border-emerald-500/40 flex items-center gap-1 shadow-sm">
                      <AppIcon name="location" className="w-3 h-3 text-emerald-400" />
                      {photo.latitude.toFixed(5)}°, {photo.longitude.toFixed(5)}°
                    </span>
                  ) : (
                    <span className="absolute bottom-2 left-2 text-[10px] font-mono bg-slate-900/80 backdrop-blur-xs px-2 py-0.5 rounded text-slate-300">
                      GPS Acquired
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 text-xs">
                  <p className="font-semibold text-slate-900 truncate flex-1">{photo.caption}</p>
                  <span className="text-[10px] text-slate-500 font-mono shrink-0">
                    {new Date(photo.capturedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      {/* Lightbox Modal */}
      {lightboxIndex !== null && (
        <PhotoLightboxModal
          isOpen={lightboxIndex !== null}
          photos={photos}
          currentIndex={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
          onNavigate={(idx) => setLightboxIndex(idx)}
        />
      )}

      {/* Live WebRTC Camera Viewfinder Modal */}
      {isCameraOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-3 bg-black/80 backdrop-blur-md">
          <div className="relative w-full max-w-lg bg-surface-900 rounded-2xl overflow-hidden border border-surface-700 shadow-2xl flex flex-col">
            {/* Modal Header */}
            <div className="p-3.5 bg-surface-950 border-b border-surface-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" />
                <span className="text-xs font-bold text-white uppercase tracking-wider">
                  Live Camera: {PHOTO_TAG_LABELS[selectedTag]}
                </span>
              </div>
              <button
                type="button"
                onClick={closeCameraViewfinder}
                className="text-surface-400 hover:text-white p-1 rounded-lg hover:bg-surface-800 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            {/* Video Viewfinder Area */}
            <div className="relative aspect-[4/3] bg-black flex items-center justify-center overflow-hidden">
              {cameraError ? (
                <div className="p-6 text-center space-y-3 max-w-xs">
                  <AppIcon name="photos" className="w-10 h-10 text-amber-400 mx-auto" />
                  <p className="text-xs font-semibold text-amber-200">{cameraError}</p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-4 py-2 bg-brand-500 text-white rounded-lg text-xs font-bold hover:bg-brand-600 shadow"
                  >
                    Open Camera Input
                  </button>
                </div>
              ) : (
                <>
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />
                  {/* Target Reticle Overlay */}
                  <div className="absolute inset-8 border-2 border-white/30 rounded-xl pointer-events-none flex items-center justify-center">
                    <div className="w-8 h-8 border-t-2 border-l-2 border-emerald-400 absolute top-0 left-0" />
                    <div className="w-8 h-8 border-t-2 border-r-2 border-emerald-400 absolute top-0 right-0" />
                    <div className="w-8 h-8 border-b-2 border-l-2 border-emerald-400 absolute bottom-0 left-0" />
                    <div className="w-8 h-8 border-b-2 border-r-2 border-emerald-400 absolute bottom-0 right-0" />
                  </div>
                  <div className="absolute top-3 left-3 bg-black/60 backdrop-blur-sm px-2.5 py-1 rounded-md text-[10px] font-mono text-emerald-400 flex items-center gap-1 border border-emerald-500/30">
                    <AppIcon name="location" className="w-3 h-3 text-emerald-400 animate-pulse" />
                    <span>GPS Auto-Geotagging Active</span>
                  </div>
                </>
              )}
            </div>

            {/* Camera Controls Footer */}
            <div className="p-4 bg-surface-950 border-t border-surface-800 flex items-center justify-around">
              <button
                type="button"
                onClick={closeCameraViewfinder}
                className="text-xs font-bold text-surface-400 hover:text-white px-3 py-2"
              >
                Cancel
              </button>

              {!cameraError && (
                <button
                  type="button"
                  onClick={snapPhotoFromCamera}
                  disabled={isCapturingGeo}
                  className="w-16 h-16 rounded-full bg-white border-4 border-emerald-500 flex items-center justify-center text-surface-900 shadow-xl hover:scale-105 active:scale-95 transition-transform font-bold text-xs"
                >
                  <span className="w-12 h-12 rounded-full bg-emerald-500 flex items-center justify-center text-white">
                    📷
                  </span>
                </button>
              )}

              <div className="w-16" aria-hidden="true" />
            </div>
          </div>
        </div>
      )}

      <ConfirmationModal
        isOpen={!!photoToDelete}
        title="Delete Photo"
        message="Are you sure you want to delete this site photo? This action cannot be undone."
        confirmText="Delete Photo"
        confirmVariant="danger"
        onConfirm={confirmDeletePhoto}
        onCancel={() => setPhotoToDelete(null)}
      />
    </div>
  );
}
