import React from 'react';
import {
  ChevronDown,
  ChevronUp,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { SCENARIOS } from '../data/chapters';
import type {
  CameraPresetId,
  PhysicsState,
  ScenarioId,
  SimulationControls,
  VisualizerVisibility,
} from '../types/simulation';

interface ControlDockProps {
  controls: SimulationControls;
  physics: PhysicsState;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onChangeControls: (patch: Partial<SimulationControls>) => void;
  onTiltChange: (tiltDeg: number) => void;
  onAirspeedChange: (kmh: number) => void;
  onToggleVisual: (key: keyof VisualizerVisibility) => void;
  onSelectScenario: (id: ScenarioId) => void;
  onReset: () => void;
}

const CAMERA_LABELS: { id: CameraPresetId; label: string }[] = [
  { id: 'chase', label: 'Chase' },
  { id: 'profile', label: 'Profile' },
  { id: 'top', label: 'Top' },
  { id: 'nacelle', label: 'Rotor' },
  { id: 'tail', label: 'Tail' },
];

const VISUAL_TOGGLES: { key: keyof VisualizerVisibility; label: string }[] = [
  { key: 'forces', label: 'Forces' },
  { key: 'airflow', label: 'Airflow' },
  { key: 'downwash', label: 'Downwash' },
  { key: 'cpMarkers', label: 'CP Shift' },
  { key: 'controlSurfaces', label: 'Surfaces' },
  { key: 'gyroTorque', label: 'Gyro Torque' },
];

export const ControlDock: React.FC<ControlDockProps> = ({
  controls,
  physics,
  collapsed,
  onToggleCollapse,
  onChangeControls,
  onTiltChange,
  onAirspeedChange,
  onToggleVisual,
  onSelectScenario,
  onReset,
}) => {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex flex-col items-center px-3">
      {/* Collapse / Expand Toggle Button attached to top of dock */}
      <button
        type="button"
        onClick={onToggleCollapse}
        className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 rounded-t-md rounded-b-sm border border-slate-700/80 bg-[#0B131E]/92 px-3 py-1 text-xs font-medium text-slate-200 hover:bg-[#132032] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        aria-expanded={!collapsed}
        aria-label={collapsed ? 'Show Controls' : 'Hide Controls'}
      >
        {collapsed ? (
          <>
            <ChevronUp className="w-3.5 h-3.5 text-sky-400" />
            <span>Show Controls</span>
          </>
        ) : (
          <>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            <span>Hide Controls</span>
          </>
        )}
      </button>

      {/* Main Dock Panel (solid dark rgba, zero backdrop-blur over WebGL) */}
      <div
        className={`pointer-events-auto w-full max-w-[960px] rounded-xl border border-slate-700/80 bg-[#0B131E]/92 shadow-2xl transition-all duration-200 ${
          collapsed
            ? 'opacity-0 translate-y-4 pointer-events-none h-0 overflow-hidden p-0 border-0'
            : 'opacity-100 translate-y-0 p-3'
        }`}
      >
        {/* Row 1: Playback + Primary Interactive Sliders */}
        <div className="flex flex-wrap items-center gap-3 pb-2.5 border-b border-slate-800/90">
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                onChangeControls({ isPlaying: !controls.isPlaying })
              }
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                controls.isPlaying
                  ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                  : 'bg-sky-500 text-slate-950 hover:bg-sky-400'
              }`}
            >
              {controls.isPlaying ? (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  <span>Play Transition</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center justify-center rounded-lg border border-slate-700 bg-slate-800/80 p-2 text-slate-200 hover:bg-slate-700 transition-colors shrink-0 cursor-pointer"
              title="Reset Simulation"
              aria-label="Reset Simulation"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() =>
                onChangeControls({ audioEnabled: !controls.audioEnabled })
              }
              className={`inline-flex items-center justify-center rounded-lg border p-2 transition-colors shrink-0 cursor-pointer ${
                controls.audioEnabled
                  ? 'border-sky-500/60 bg-sky-500/20 text-sky-300'
                  : 'border-slate-700 bg-slate-800/80 text-slate-400 hover:text-slate-200'
              }`}
              title={controls.audioEnabled ? 'Mute Audio' : 'Enable Audio'}
              aria-label={controls.audioEnabled ? 'Mute Audio' : 'Enable Audio'}
            >
              {controls.audioEnabled ? (
                <Volume2 className="w-3.5 h-3.5" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {/* Slider: Nacelle Tilt Angle */}
          <label className="flex-1 min-w-[140px] flex flex-col gap-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-300">Rotor Tilt</span>
              <span className="font-mono tabular-nums text-sky-300 font-medium">
                {Math.round(physics.tiltDeg)}°
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={90}
              step={1}
              value={Math.round(controls.tiltDeg)}
              onChange={(e) => onTiltChange(Number(e.target.value))}
              className="aero-slider w-full"
            />
          </label>

          {/* Slider: Airspeed */}
          <label className="flex-1 min-w-[140px] flex flex-col gap-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-300">Airspeed</span>
              <span className="font-mono tabular-nums text-emerald-300 font-medium">
                {Math.round(physics.airspeedKmh)} km/h
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={220}
              step={1}
              value={Math.round(controls.airspeedKmh)}
              onChange={(e) => onAirspeedChange(Number(e.target.value))}
              className="aero-slider w-full"
            />
          </label>

          {/* Slider: Angle of Attack */}
          <label className="flex-1 min-w-[125px] flex flex-col gap-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-300">Angle of Attack</span>
              <span
                className={`font-mono tabular-nums font-medium ${
                  physics.aoaDeg > 12 ? 'text-rose-400' : 'text-amber-300'
                }`}
              >
                {physics.aoaDeg.toFixed(1)}°
              </span>
            </div>
            <input
              type="range"
              min={-4}
              max={18}
              step={0.5}
              value={controls.aoaBiasDeg}
              onChange={(e) =>
                onChangeControls({ aoaBiasDeg: Number(e.target.value) })
              }
              className="aero-slider w-full"
            />
          </label>
        </div>

        {/* Row 2: Failure Scenarios + Camera View Presets + Visualizers */}
        <div className="pt-2.5 flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Scenarios */}
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              <span className="text-[11px] text-slate-400 mr-1 shrink-0">
                Scenario:
              </span>
              {SCENARIOS.map((sc) => {
                const active = controls.scenario === sc.id;
                const isCrash = sc.id === 'stallCrash';
                const isDanger = sc.id !== 'optimal';
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => onSelectScenario(sc.id)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? isCrash
                          ? 'bg-rose-600/35 text-rose-200 border border-rose-500/80'
                          : isDanger
                          ? 'bg-amber-500/25 text-amber-300 border border-amber-500/60'
                          : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50'
                        : isCrash
                        ? 'bg-rose-950/50 text-rose-300 border border-rose-800/60 hover:bg-rose-900/60'
                        : 'bg-slate-800/70 text-slate-300 border border-transparent hover:bg-slate-700/80'
                    }`}
                    title={sc.descriptionAr}
                  >
                    {sc.shortLabelAr}
                  </button>
                );
              })}
            </div>

            {/* Camera Views */}
            <div className="flex items-center gap-1 shrink-0">
              <span className="text-[11px] text-slate-400 mr-1">Camera:</span>
              {CAMERA_LABELS.map((cam) => {
                const active = controls.cameraPreset === cam.id;
                return (
                  <button
                    key={cam.id}
                    type="button"
                    onClick={() =>
                      onChangeControls({ cameraPreset: cam.id })
                    }
                    className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-slate-100 text-slate-950'
                        : 'bg-slate-800/70 text-slate-300 hover:bg-slate-700/80'
                    }`}
                  >
                    {cam.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Vector & Airflow Overlay Toggles */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-800/60">
            <span className="text-[11px] text-slate-400 mr-1">Overlays:</span>
            {VISUAL_TOGGLES.map((v) => {
              const on = controls.visuals[v.key];
              return (
                <button
                  key={v.key}
                  type="button"
                  onClick={() => onToggleVisual(v.key)}
                  className={`rounded-md px-2.5 py-0.5 text-[11px] transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                    on
                      ? 'border-sky-500/50 bg-sky-500/15 text-sky-200'
                      : 'border-slate-800 bg-transparent text-slate-500 hover:text-slate-300'
                  }`}
                >
                  {v.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
