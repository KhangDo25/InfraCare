import React, { useEffect, useState } from 'react';
import { MoveHorizontal, X } from 'lucide-react';

export function KpiSparkCard({
  label,
  value,
  sublabel,
  icon,
  accentClass = 'text-blue-600 bg-blue-50 border-blue-100',
  strokeColor = '#2563EB',
  sparkPoints = [28, 36, 32, 48, 42, 60, 56],
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  icon: React.ReactNode;
  accentClass?: string;
  strokeColor?: string;
  sparkPoints?: number[];
}) {
  const max = Math.max(...sparkPoints, 1);
  const min = Math.min(...sparkPoints, 0);
  const span = Math.max(max - min, 1);
  const coords = sparkPoints
    .map((pt, idx) => {
      const x = (idx / Math.max(sparkPoints.length - 1, 1)) * 100;
      const y = 30 - ((pt - min) / span) * 24;
      return `${x},${y}`;
    })
    .join(' ');

  return (
    <div className="bg-white border border-slate-200/90 rounded-xl p-4 shadow-xs flex items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="flex items-center gap-2 mb-2">
          <span
            className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${accentClass}`}
          >
            {icon}
          </span>
          <span className="text-xs font-medium text-slate-500 truncate">{label}</span>
        </div>
        <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">{value}</div>
        {sublabel && <div className="text-[11px] text-slate-500 mt-0.5 truncate">{sublabel}</div>}
      </div>

      <svg className="w-20 h-9 shrink-0" viewBox="0 0 100 34" aria-hidden="true">
        <polyline
          fill="none"
          stroke={strokeColor}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={coords}
        />
      </svg>
    </div>
  );
}

export function SlideOverDrawer({
  open,
  onClose,
  title,
  subtitle,
  children,
  widthClass = 'max-w-2xl',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  widthClass?: string;
}) {
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-slate-950/55 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
      />
      <aside
        className={`relative z-10 w-full ${widthClass} bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col animate-drawer-in`}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4 shrink-0 bg-slate-50/70">
          <div className="min-w-0">
            {subtitle && (
              <div className="text-xs font-mono text-slate-500 mb-0.5 truncate">{subtitle}</div>
            )}
            <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors"
            aria-label="Đóng ngăn kéo"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-6 space-y-6">{children}</div>
      </aside>
    </div>
  );
}

export function BeforeAfterSlider({
  beforeUrl,
  afterUrl,
  beforeLabel = 'TRƯỚC XỬ LÝ',
  afterLabel = 'SAU XỬ LÝ',
}: {
  beforeUrl: string;
  afterUrl: string;
  beforeLabel?: string;
  afterLabel?: string;
}) {
  const [position, setPosition] = useState(50);

  return (
    <div className="space-y-2">
      <div className="relative w-full h-64 sm:h-72 rounded-xl overflow-hidden border border-slate-200 bg-slate-900 select-none">
        {/* Base Layer: AFTER */}
        <img
          src={afterUrl}
          alt={afterLabel}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />

        {/* Clipped Layer: BEFORE */}
        <div
          className="absolute inset-0 overflow-hidden"
          style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
        >
          <img
            src={beforeUrl}
            alt={beforeLabel}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>

        {/* Labels */}
        <span className="absolute top-3 left-3 px-2 py-1 rounded bg-slate-950/75 text-white text-[11px] font-mono font-medium backdrop-blur-sm pointer-events-none">
          {beforeLabel}
        </span>
        <span className="absolute top-3 right-3 px-2 py-1 rounded bg-emerald-950/80 text-emerald-200 text-[11px] font-mono font-medium backdrop-blur-sm pointer-events-none">
          {afterLabel}
        </span>

        {/* Divider Line & Handle */}
        <div
          className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_12px_rgba(0,0,0,0.6)] pointer-events-none"
          style={{ left: `${position}%` }}
        >
          <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-white text-slate-900 shadow-lg border border-slate-200 flex items-center justify-center">
            <MoveHorizontal className="w-4 h-4" />
          </div>
        </div>

        {/* Invisible Full-Area Range Scrub */}
        <input
          type="range"
          min={0}
          max={100}
          value={position}
          onChange={(e) => setPosition(Number(e.target.value))}
          aria-label="Thanh kéo so sánh ảnh Trước và Sau xử lý"
          className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize z-20"
        />
      </div>
      <div className="flex items-center justify-between text-[11px] text-slate-500">
        <span>Kéo thanh trượt để đối chiếu hiện trạng Trước / Sau xử lý</span>
        <span className="font-mono tabular-nums">{position}% / {100 - position}%</span>
      </div>
    </div>
  );
}
