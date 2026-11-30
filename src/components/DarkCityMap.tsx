import React, { useState } from 'react';
import { MapPin } from 'lucide-react';

export interface MapPinItem {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  areaName?: string;
  statusLabel: string;
  tone: 'danger' | 'amber' | 'emerald';
}

const AMBIENT_PINS = [
  { id: 'a1', x: 24, y: 34, label: 'Quận 1 · Nút giao Lê Lợi', state: 'Chờ nghiệm thu', tone: 'amber' as const },
  { id: 'a2', x: 58, y: 26, label: 'Bình Thạnh · Ngã tư Hàng Xanh', state: 'Sự cố khẩn cấp', tone: 'danger' as const },
  { id: 'a3', x: 38, y: 66, label: 'Quận 3 · Võ Thị Sáu', state: 'Đang thi công', tone: 'amber' as const },
  { id: 'a4', x: 76, y: 52, label: 'TP. Thủ Đức · Thảo Điền', state: 'Đã nghiệm thu', tone: 'emerald' as const },
  { id: 'a5', x: 16, y: 62, label: 'Quận 1 · Công viên Tao Đàn', state: 'Đã đóng hồ sơ', tone: 'emerald' as const },
  { id: 'a6', x: 67, y: 74, label: 'Quận 1 · Bến Nghé', state: 'Phản ánh mới', tone: 'danger' as const },
];

function getAreaAnchor(areaName = ''): { x: number; y: number } {
  const lower = areaName.toLowerCase();
  if (lower.includes('quận 1') || lower.includes('bến nghé')) return { x: 32, y: 46 };
  if (lower.includes('quận 3') || lower.includes('võ thị sáu')) return { x: 26, y: 28 };
  if (lower.includes('bình thạnh')) return { x: 56, y: 32 };
  if (lower.includes('thủ đức') || lower.includes('thảo điền')) return { x: 75, y: 48 };
  return { x: 48, y: 54 };
}

function hashOffset(code: string): { dx: number; dy: number } {
  let hash = 0;
  for (let i = 0; i < code.length; i++) {
    hash = (hash * 31 + code.charCodeAt(i)) % 997;
  }
  const dx = ((hash % 15) - 7) * 1.4;
  const dy = (((hash >> 3) % 15) - 7) * 1.3;
  return { dx, dy };
}

const TONE_CLASSES = {
  danger: {
    ring: 'bg-rose-500/35',
    dot: 'bg-rose-500 border-rose-200',
    badge: 'text-rose-300',
  },
  amber: {
    ring: 'bg-amber-400/35',
    dot: 'bg-amber-400 border-amber-100',
    badge: 'text-amber-300',
  },
  emerald: {
    ring: 'bg-emerald-400/35',
    dot: 'bg-emerald-400 border-emerald-100',
    badge: 'text-emerald-300',
  },
};

function UrbanVectorBackdrop() {
  return (
    <svg
      className="absolute inset-0 w-full h-full"
      viewBox="0 0 1200 760"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="city-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#070B14" />
          <stop offset="55%" stopColor="#0B1120" />
          <stop offset="100%" stopColor="#0F172A" />
        </linearGradient>
        <linearGradient id="river-grad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#0D1B2E" />
          <stop offset="50%" stopColor="#122640" />
          <stop offset="100%" stopColor="#0B1628" />
        </linearGradient>
      </defs>

      <rect width="1200" height="760" fill="url(#city-bg)" />

      {/* Urban parcel blocks */}
      <g fill="#111A2E" stroke="#1E293B" strokeWidth="1" opacity="0.85">
        <rect x="60" y="70" width="140" height="90" rx="6" />
        <rect x="225" y="70" width="165" height="90" rx="6" />
        <rect x="420" y="65" width="130" height="110" rx="6" />
        <rect x="580" y="80" width="170" height="85" rx="6" />
        <rect x="780" y="65" width="180" height="100" rx="6" />
        <rect x="990" y="75" width="150" height="95" rx="6" />

        <rect x="65" y="195" width="130" height="115" rx="6" />
        <rect x="220" y="190" width="175" height="125" rx="6" />
        <rect x="425" y="205" width="125" height="105" rx="6" />
        <rect x="585" y="195" width="160" height="115" rx="6" />
        <rect x="775" y="195" width="185" height="110" rx="6" />

        <rect x="70" y="345" width="160" height="110" rx="6" />
        <rect x="260" y="345" width="145" height="120" rx="6" />
        <rect x="435" y="340" width="155" height="100" rx="6" />
        <rect x="860" y="350" width="160" height="125" rx="6" />

        <rect x="80" y="495" width="150" height="130" rx="6" />
        <rect x="260" y="495" width="180" height="110" rx="6" />
        <rect x="470" y="510" width="150" height="120" rx="6" />
        <rect x="655" y="535" width="175" height="115" rx="6" />
        <rect x="865" y="505" width="190" height="125" rx="6" />
      </g>

      {/* Winding river channel */}
      <path
        d="M -20 470 C 210 420, 390 540, 620 440 C 790 365, 920 260, 1220 290"
        fill="none"
        stroke="url(#river-grad)"
        strokeWidth="52"
        strokeLinecap="round"
      />
      <path
        d="M -20 470 C 210 420, 390 540, 620 440 C 790 365, 920 260, 1220 290"
        fill="none"
        stroke="#1E3A5F"
        strokeWidth="1.5"
        opacity="0.55"
      />

      {/* Primary arterial roads */}
      <g fill="none" stroke="#1E293B" strokeWidth="5">
        <path d="M 0 175 L 1200 175" />
        <path d="M 0 328 L 1200 328" />
        <path d="M 0 645 L 1200 645" />
        <path d="M 208 0 L 208 760" />
        <path d="M 410 0 L 410 760" />
        <path d="M 762 0 L 762 760" />
        <path d="M 975 0 L 975 760" />
      </g>

      {/* Subtle cyan/blue smart-city telemetry corridors */}
      <g fill="none" stroke="#38BDF8" strokeWidth="1.5" opacity="0.24">
        <path d="M 0 328 L 1200 328" strokeDasharray="8 10" />
        <path d="M 410 0 L 410 760" strokeDasharray="8 10" />
        <path d="M 110 175 L 410 328 L 762 328 L 975 175" />
      </g>
    </svg>
  );
}

export function AmbientCityMapCanvas() {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  return (
    <div className="fixed inset-0 z-0 overflow-hidden bg-[#080D18]">
      <UrbanVectorBackdrop />
      <div className="absolute inset-0 bg-gradient-to-r from-[#060A12]/85 via-[#060A12]/55 to-[#060A12]/75 pointer-events-none" />

      {/* Pulse Radar Pins */}
      <div className="absolute inset-0">
        {AMBIENT_PINS.map((pin) => {
          const cls = TONE_CLASSES[pin.tone];
          return (
            <div
              key={pin.id}
              style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
              className="absolute -translate-x-1/2 -translate-y-1/2 z-10"
              onMouseEnter={() => setHoveredId(pin.id)}
              onMouseLeave={() => setHoveredId(null)}
            >
              <button
                type="button"
                aria-label={pin.label}
                className="relative flex items-center justify-center w-7 h-7 focus:outline-none"
              >
                <span className={`absolute w-6 h-6 rounded-full animate-ping ${cls.ring}`} />
                <span className={`relative w-3 h-3 rounded-full border ${cls.dot} shadow-lg`} />
              </button>

              {hoveredId === pin.id && (
                <div className="absolute left-1/2 -translate-x-1/2 bottom-8 px-3 py-1.5 rounded-lg bg-slate-900/95 border border-white/15 backdrop-blur-md text-xs whitespace-nowrap shadow-xl pointer-events-none">
                  <div className="font-semibold text-white">{pin.label}</div>
                  <div className={`text-[11px] ${cls.badge}`}>{pin.state}</div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function HotspotMapView({
  items,
  onSelectItem,
  emptyLabel = 'Chưa có điểm dữ liệu phù hợp bộ lọc.',
}: {
  items: MapPinItem[];
  onSelectItem: (id: string) => void;
  emptyLabel?: string;
}) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  return (
    <div className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden shadow-sm">
      <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-900/80">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-200">
          <MapPin className="w-4 h-4 text-cyan-400" />
          <span>Bản đồ điểm nóng hạ tầng ({items.length} đối tượng)</span>
        </div>
        <div className="flex items-center gap-4 text-[11px] text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
            Mới / Quá hạn / Từ chối
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
            Đang xử lý / Chờ nghiệm thu
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
            Đã xác minh / Nghiệm thu đạt
          </span>
        </div>
      </div>

      <div className="relative h-[440px] w-full overflow-hidden">
        <UrbanVectorBackdrop />

        {/* District Labels */}
        <div className="absolute left-[26%] top-[22%] text-[11px] font-mono text-slate-500 pointer-events-none">
          QUẬN 3
        </div>
        <div className="absolute left-[30%] top-[44%] text-[11px] font-mono text-slate-500 pointer-events-none">
          QUẬN 1
        </div>
        <div className="absolute left-[54%] top-[28%] text-[11px] font-mono text-slate-500 pointer-events-none">
          BÌNH THẠNH
        </div>
        <div className="absolute left-[73%] top-[44%] text-[11px] font-mono text-slate-500 pointer-events-none">
          TP. THỦ ĐỨC
        </div>

        {items.length === 0 ? (
          <div className="absolute inset-0 flex items-center justify-center text-sm text-slate-400">
            {emptyLabel}
          </div>
        ) : (
          items.map((item) => {
            const base = getAreaAnchor(item.areaName);
            const offset = hashOffset(item.code);
            const left = Math.min(90, Math.max(10, base.x + offset.dx));
            const top = Math.min(86, Math.max(14, base.y + offset.dy));
            const cls = TONE_CLASSES[item.tone];

            return (
              <div
                key={item.id}
                style={{ left: `${left}%`, top: `${top}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 z-10"
                onMouseEnter={() => setHoveredId(item.id)}
                onMouseLeave={() => setHoveredId(null)}
              >
                <button
                  type="button"
                  onClick={() => onSelectItem(item.id)}
                  className="group relative flex items-center justify-center w-8 h-8 focus:outline-none"
                >
                  <span className={`absolute w-7 h-7 rounded-full animate-ping ${cls.ring}`} />
                  <span
                    className={`relative w-3.5 h-3.5 rounded-full border-2 transition-transform group-hover:scale-125 ${cls.dot}`}
                  />
                </button>

                {hoveredId === item.id && (
                  <div className="absolute left-1/2 -translate-x-1/2 bottom-9 z-30 w-64 p-3 rounded-lg bg-slate-900/95 border border-white/15 backdrop-blur-md text-xs shadow-2xl pointer-events-none">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-mono font-semibold text-cyan-300">{item.code}</span>
                      <span className={`text-[11px] font-medium ${cls.badge}`}>
                        {item.statusLabel}
                      </span>
                    </div>
                    <div className="font-medium text-white line-clamp-2">{item.title}</div>
                    <div className="text-[11px] text-slate-400 mt-1 truncate">{item.subtitle}</div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
