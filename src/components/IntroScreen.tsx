import React, { useEffect, useState } from 'react';
import { Building2 } from 'lucide-react';

const BRAND_LETTERS = ['I', 'N', 'F', 'R', 'A', 'C', 'A', 'R', 'E'];

const STAGGER_DELAYS = [
  '[animation-delay:120ms]',
  '[animation-delay:180ms]',
  '[animation-delay:240ms]',
  '[animation-delay:300ms]',
  '[animation-delay:360ms]',
  '[animation-delay:420ms]',
  '[animation-delay:480ms]',
  '[animation-delay:540ms]',
  '[animation-delay:600ms]',
];

export function IntroScreen({ onComplete }: { onComplete: () => void }) {
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const exitTimer = window.setTimeout(() => {
      setExiting(true);
    }, 2400);

    const doneTimer = window.setTimeout(() => {
      onComplete();
    }, 2950);

    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onComplete]);

  function handleSkip() {
    if (exiting) return;
    setExiting(true);
    window.setTimeout(onComplete, 420);
  }

  return (
    <div
      className={`fixed inset-0 z-50 bg-[#060A12] text-white flex flex-col items-center justify-center overflow-hidden select-none transition-all duration-550 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        exiting
          ? 'opacity-0 scale-105 pointer-events-none'
          : 'opacity-100 scale-100'
      }`}
      aria-label="Màn hình khởi động InfraCare"
    >
      {/* Subtle architectural coordinate grid & radial center aura */}
      <div className="absolute inset-0 command-grid-bg opacity-60 pointer-events-none" />
      <svg
        className="absolute inset-0 w-full h-full pointer-events-none opacity-35"
        viewBox="0 0 1200 800"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="intro-coord-fade" cx="50%" cy="50%" r="55%">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.35" />
            <stop offset="60%" stopColor="#1D4ED8" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#060A12" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="600" cy="400" r="190" fill="none" stroke="url(#intro-coord-fade)" strokeWidth="1" />
        <circle cx="600" cy="400" r="320" fill="none" stroke="url(#intro-coord-fade)" strokeWidth="1" strokeDasharray="6 8" />
        <line x1="0" y1="400" x2="1200" y2="400" stroke="url(#intro-coord-fade)" strokeWidth="1" />
        <line x1="600" y1="0" x2="600" y2="800" stroke="url(#intro-coord-fade)" strokeWidth="1" />
      </svg>
      <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_50%_46%,rgba(14,165,233,0.18)_0%,rgba(37,99,235,0.08)_35%,transparent_68%)]" />

      {/* Center Command Emblem & Kinetic Title */}
      <div className="relative z-10 flex flex-col items-center px-6">
        <div className="mb-6 relative animate-intro-logo">
          <div className="absolute -inset-3 rounded-2xl bg-cyan-500/20 blur-xl" />
          <div className="relative w-14 h-14 rounded-xl bg-gradient-to-br from-blue-500 to-cyan-400 p-px shadow-[0_0_28px_rgba(56,189,248,0.35)]">
            <div className="w-full h-full rounded-[11px] bg-[#091120] flex items-center justify-center">
              <Building2 className="w-7 h-7 text-cyan-300" />
            </div>
          </div>
        </div>

        <div
          className="font-display flex items-center justify-center gap-2 sm:gap-3.5 text-3xl sm:text-5xl font-bold tracking-[0.22em] text-white"
          aria-label="INFRACARE"
        >
          {BRAND_LETTERS.map((char, idx) => (
            <span
              key={`${char}-${idx}`}
              className={`inline-block animate-intro-letter ${STAGGER_DELAYS[idx] || ''}`}
            >
              {char}
            </span>
          ))}
        </div>

        {/* Thin horizontal progress bar */}
        <div className="mt-5 w-60 sm:w-80 h-[2px] bg-slate-800/80 rounded-full overflow-hidden">
          <div className="h-full w-full origin-left animate-intro-progress bg-gradient-to-r from-blue-500 via-cyan-400 to-blue-400 shadow-[0_0_12px_rgba(34,211,238,0.8)]" />
        </div>

        <p className="mt-3.5 text-[11px] sm:text-xs font-mono tracking-[0.28em] text-cyan-200/75 text-center animate-intro-subtitle">
          URBAN INFRASTRUCTURE COMMAND
        </p>
      </div>

      {/* Skip button */}
      <button
        type="button"
        onClick={handleSkip}
        className="fixed bottom-6 right-6 z-20 px-3.5 py-1.5 text-xs font-medium text-slate-400 hover:text-white border border-white/10 hover:border-white/25 rounded-lg bg-slate-900/70 backdrop-blur-md transition-colors"
      >
        Bỏ qua
      </button>
    </div>
  );
}
