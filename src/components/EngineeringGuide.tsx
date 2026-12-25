import React from 'react';
import { AlertTriangle, CheckCircle2, PlayCircle, X } from 'lucide-react';
import { ENGINEERING_CHAPTERS } from '../data/chapters';
import type {
  ChapterId,
  EngineeringChapter,
  PhysicsState,
} from '../types/simulation';
import { LiftCurveChart } from './LiftCurveChart';

interface EngineeringGuideProps {
  physics: PhysicsState;
  activeChapterId: ChapterId;
  onSelectChapter: (chapter: EngineeringChapter) => void;
  onRunChapterDemo: (chapter: EngineeringChapter) => void;
  onSelectAirspeed: (kmh: number) => void;
  onCloseMobile: () => void;
}

export const EngineeringGuide: React.FC<EngineeringGuideProps> = ({
  physics,
  activeChapterId,
  onSelectChapter,
  onRunChapterDemo,
  onSelectAirspeed,
  onCloseMobile,
}) => {
  const activeChapter =
    ENGINEERING_CHAPTERS.find((c) => c.id === activeChapterId) ??
    ENGINEERING_CHAPTERS[0];

  const tyPct = Math.round(physics.rotorLiftVertical * 100);
  const wingPct = Math.round(physics.wingLift * 100);
  const rpmBlendPct = Math.round(
    (physics.rotorAuthority /
      Math.max(0.01, physics.rotorAuthority + physics.aeroAuthority)) *
      100
  );
  const aeroBlendPct = 100 - rpmBlendPct;

  return (
    <aside className="flex flex-col h-full w-full bg-[#0E1724] border-l border-slate-800 overflow-hidden">
      {/* Guide Header */}
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-800 shrink-0">
        <div>
          <h2 className="text-sm font-bold text-slate-100">
            Transition Engineering Guide
          </h2>
          <p className="text-[11px] text-slate-400">
            Select a topic to focus the camera and inspect live forces
          </p>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden rounded-md p-1.5 text-slate-400 hover:text-slate-100 hover:bg-slate-800 cursor-pointer"
          aria-label="Close Guide"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto guide-scroll p-4 flex flex-col gap-4">
        {/* Live State Severity Summary (paired icon + text, no hue-only signaling) */}
        <div
          className={`rounded-lg border px-3 py-2.5 flex items-start gap-2.5 ${
            physics.severity === 'critical'
              ? 'border-rose-500/45 bg-rose-500/10 text-rose-200'
              : physics.severity === 'caution'
              ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
              : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
          }`}
        >
          {physics.severity === 'nominal' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
          ) : (
            <AlertTriangle
              className={`w-4 h-4 shrink-0 mt-0.5 ${
                physics.severity === 'critical'
                  ? 'text-rose-400'
                  : 'text-amber-400'
              }`}
            />
          )}
          <div className="min-w-0">
            <div className="text-xs font-semibold leading-snug">
              {physics.phaseLabelAr}
            </div>
            <div className="text-[11px] opacity-90 leading-relaxed mt-0.5">
              {physics.phaseStatusAr}
            </div>
            {physics.controllerSaturated && (
              <div className="mt-1.5 text-[11px] font-semibold text-rose-300 border-t border-rose-500/30 pt-1">
                Control Surfaces Saturated: 100% — Unrecoverable
              </div>
            )}
          </div>
        </div>

        {/* Live Telemetry Compact Readout Grid */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-lg bg-[#0B121B] border border-slate-800/80 p-2.5">
            <div className="text-[10px] text-slate-400">Rotor Lift (Ty)</div>
            <div className="text-sm font-mono tabular-nums font-semibold text-sky-400 mt-0.5">
              {tyPct}% W
            </div>
          </div>
          <div className="rounded-lg bg-[#0B121B] border border-slate-800/80 p-2.5">
            <div className="text-[10px] text-slate-400">Wing Lift (L)</div>
            <div className="text-sm font-mono tabular-nums font-semibold text-emerald-400 mt-0.5">
              {wingPct}% W
            </div>
          </div>
          <div className="rounded-lg bg-[#0B121B] border border-slate-800/80 p-2.5">
            <div className="text-[10px] text-slate-400">CP Offset</div>
            <div className="text-sm font-mono tabular-nums font-semibold text-violet-300 mt-0.5">
              {physics.cpOffsetZ.toFixed(2)} m
            </div>
          </div>
        </div>

        {/* Control Authority Blending Bar (RPM vs Aero Surfaces) */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-300 font-medium">
              Control Authority Blend
            </span>
            <span className="font-mono tabular-nums text-slate-400">
              RPM {rpmBlendPct}% · Aero {aeroBlendPct}%
            </span>
          </div>
          <div className="h-2 w-full rounded-full overflow-hidden bg-slate-800 flex">
            <div
              className="bg-sky-400 transition-all duration-150"
              style={{ width: `${rpmBlendPct}%` }}
            />
            <div
              className="bg-amber-400 transition-all duration-150"
              style={{ width: `${aeroBlendPct}%` }}
            />
          </div>
        </div>

        {/* Interactive Lift Transition SVG Chart */}
        <LiftCurveChart
          physics={physics}
          onSelectAirspeed={onSelectAirspeed}
        />

        {/* 5 Interactive Engineering Chapter Tabs */}
        <div className="flex flex-col gap-1.5">
          <div className="text-[11px] font-medium text-slate-400">
            Five Core Engineering Challenges
          </div>
          <div className="flex flex-col gap-1">
            {ENGINEERING_CHAPTERS.map((ch) => {
              const isActive = ch.id === activeChapterId;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => onSelectChapter(ch)}
                  className={`w-full text-left rounded-lg px-3 py-2 flex items-center gap-2.5 border transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#142235] border-sky-500/50 text-slate-50'
                      : 'bg-transparent border-slate-800/70 text-slate-300 hover:bg-slate-800/45'
                  }`}
                >
                  <span
                    className={`font-mono text-xs tabular-nums shrink-0 ${
                      isActive ? 'text-sky-400 font-semibold' : 'text-slate-500'
                    }`}
                  >
                    {ch.number}
                  </span>
                  <span className="text-xs font-medium truncate">
                    {ch.shortTitleAr}
                  </span>
                  <span className="ml-auto text-[10px] text-sky-400 shrink-0">
                    {isActive ? 'Active' : ''}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Chapter Detailed Engineering Breakdown */}
        <section className="rounded-lg bg-[#0B121B] border border-slate-800 p-3.5 flex flex-col gap-2.5">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-100 leading-snug">
              {activeChapter.number}. {activeChapter.titleAr}
            </h3>
          </div>

          <div className="rounded-md bg-[#111C2B] border border-slate-800 px-2.5 py-1.5 text-[11px] font-mono text-sky-300 overflow-x-auto whitespace-nowrap">
            {activeChapter.equation}
          </div>

          <p className="text-xs text-slate-300 leading-relaxed">
            {activeChapter.summaryAr}
          </p>

          <ul className="flex flex-col gap-1.5 text-[11.5px] text-slate-300 leading-relaxed pl-4 list-disc marker:text-sky-400">
            {activeChapter.mechanismPointsAr.map((pt, idx) => (
              <li key={idx}>{pt}</li>
            ))}
          </ul>

          <p className="text-[11px] text-amber-200/90 leading-relaxed pt-2 border-t border-slate-800/80">
            {activeChapter.failureNoteAr}
          </p>

          <button
            type="button"
            onClick={() => onRunChapterDemo(activeChapter)}
            className="mt-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-sky-500/15 border border-sky-500/45 px-3 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 transition-colors cursor-pointer"
          >
            <PlayCircle className="w-3.5 h-3.5" />
            <span>Demonstrate on 3D Model</span>
          </button>
        </section>

        {/* Live Color Legend for 3D Force Vectors */}
        <div className="text-[11px] text-slate-400 flex flex-wrap gap-x-3 gap-y-1.5 pb-2 border-t border-slate-800/70 pt-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-sky-400 inline-block" />
            Rotor Thrust (T)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-emerald-400 inline-block" />
            Wing Lift (L)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-amber-400 inline-block" />
            Weight / Torque
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-rose-400 inline-block" />
            Drag / Stall
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-violet-400 inline-block" />
            Center of Pressure
          </span>
        </div>
      </div>
    </aside>
  );
};
