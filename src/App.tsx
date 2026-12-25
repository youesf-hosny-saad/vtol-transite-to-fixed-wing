import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertOctagon, BookOpen, Plane, RotateCcw } from 'lucide-react';
import { ControlDock } from './components/ControlDock';
import { EngineeringGuide } from './components/EngineeringGuide';
import { ENGINEERING_CHAPTERS } from './data/chapters';
import {
  computeVtolPhysics,
  nominalAirspeedForTilt,
  nominalTiltForAirspeed,
} from './physics/vtolPhysics';
import { VtolSceneController } from './three/VtolSceneController';
import type {
  EngineeringChapter,
  PhysicsState,
  ScenarioId,
  SimulationControls,
  VisualizerVisibility,
} from './types/simulation';

const INITIAL_CONTROLS: SimulationControls = {
  tiltDeg: 52,
  airspeedKmh: 78,
  aoaBiasDeg: 5.5,
  isPlaying: false,
  scenario: 'optimal',
  cameraPreset: 'chase',
  activeChapter: 'lift-shift',
  visuals: {
    forces: true,
    airflow: true,
    downwash: true,
    cpMarkers: true,
    controlSurfaces: true,
    gyroTorque: true,
  },
  audioEnabled: false,
};

const INITIAL_PHYSICS: PhysicsState = computeVtolPhysics({
  tiltDeg: INITIAL_CONTROLS.tiltDeg,
  tiltRateDegPerSec: 0,
  airspeedKmh: INITIAL_CONTROLS.airspeedKmh,
  aoaBiasDeg: INITIAL_CONTROLS.aoaBiasDeg,
  scenario: INITIAL_CONTROLS.scenario,
  simTimeSec: 0,
});

export default function App() {
  const canvasContainerRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<VtolSceneController | null>(null);

  const [controls, setControls] = useState<SimulationControls>(INITIAL_CONTROLS);
  const [physics, setPhysics] = useState<PhysicsState>(INITIAL_PHYSICS);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [guideOpen, setGuideOpen] = useState(true);
  const [webglLost, setWebglLost] = useState(false);

  // Mount Three.js controller once inside dedicated ref container
  useEffect(() => {
    const container = canvasContainerRef.current;
    if (!container) return;

    const controller = new VtolSceneController(container, INITIAL_CONTROLS, {
      onTelemetryUpdate: (nextPhysics) => setPhysics(nextPhysics),
      onAutoControlsSync: (tiltDeg, airspeedKmh) => {
        setControls((prev) => ({ ...prev, tiltDeg, airspeedKmh }));
      },
      onWebGLContextLost: () => setWebglLost(true),
    });
    controllerRef.current = controller;

    return () => {
      controller.dispose();
      controllerRef.current = null;
    };
  }, []);

  // Push control updates into imperative 3D controller without tearing down canvas
  useEffect(() => {
    controllerRef.current?.updateControls(controls);
  }, [controls]);

  // Keyboard shortcuts: Space (Play/Pause), H (Toggle HUD Dock)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setControls((prev) => ({ ...prev, isPlaying: !prev.isPlaying }));
      } else if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((c) => !c);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handlePatchControls = useCallback(
    (patch: Partial<SimulationControls>) => {
      setControls((prev) => ({ ...prev, ...patch }));
    },
    []
  );

  const handleTiltChange = useCallback((tiltDeg: number) => {
    setControls((prev) => ({
      ...prev,
      isPlaying: false,
      tiltDeg,
      airspeedKmh:
        prev.scenario === 'optimal'
          ? Math.round(nominalAirspeedForTilt(tiltDeg))
          : prev.airspeedKmh,
    }));
  }, []);

  const handleAirspeedChange = useCallback((kmh: number) => {
    setControls((prev) => ({
      ...prev,
      isPlaying: false,
      airspeedKmh: kmh,
      tiltDeg:
        prev.scenario === 'optimal'
          ? Math.round(nominalTiltForAirspeed(kmh))
          : prev.tiltDeg,
    }));
  }, []);

  const handleToggleVisual = useCallback((key: keyof VisualizerVisibility) => {
    setControls((prev) => ({
      ...prev,
      visuals: {
        ...prev.visuals,
        [key]: !prev.visuals[key],
      },
    }));
  }, []);

  const handleSelectScenario = useCallback((scenario: ScenarioId) => {
    setControls((prev) => {
      const base: Partial<SimulationControls> = { scenario, isPlaying: false };
      if (scenario === 'earlyDrop') {
        return {
          ...prev,
          ...base,
          tiltDeg: 38,
          airspeedKmh: 62,
          aoaBiasDeg: 7.5,
          cameraPreset: 'profile',
        };
      }
      if (scenario === 'asymmetricStall') {
        return {
          ...prev,
          ...base,
          tiltDeg: 52,
          airspeedKmh: 76,
          aoaBiasDeg: 14.5,
          cameraPreset: 'chase',
        };
      }
      if (scenario === 'controlOscillation') {
        return {
          ...prev,
          ...base,
          tiltDeg: 40,
          airspeedKmh: 105,
          aoaBiasDeg: 4.5,
          cameraPreset: 'tail',
        };
      }
      if (scenario === 'downwashPitch') {
        return {
          ...prev,
          ...base,
          tiltDeg: 60,
          airspeedKmh: 64,
          aoaBiasDeg: 5.5,
          cameraPreset: 'profile',
        };
      }
      if (scenario === 'gyroPrecession') {
        return {
          ...prev,
          ...base,
          tiltDeg: 48,
          airspeedKmh: 92,
          aoaBiasDeg: 3.5,
          cameraPreset: 'nacelle',
        };
      }
      if (scenario === 'stallCrash') {
        return {
          ...prev,
          ...base,
          tiltDeg: 42,
          airspeedKmh: 82,
          aoaBiasDeg: 14.5,
          cameraPreset: 'chase',
          visuals: {
            forces: true,
            airflow: true,
            downwash: true,
            cpMarkers: false,
            controlSurfaces: true,
            gyroTorque: true,
          },
        };
      }
      return { ...prev, ...base };
    });
  }, []);

  const handleRestartCrash = useCallback(() => {
    controllerRef.current?.restartCrash();
  }, []);

  const applyChapter = useCallback(
    (chapter: EngineeringChapter, triggerScenario: boolean) => {
      setControls((prev) => ({
        ...prev,
        isPlaying: false,
        activeChapter: chapter.id,
        cameraPreset: chapter.recommendedCamera,
        tiltDeg: chapter.recommendedTiltDeg,
        airspeedKmh: chapter.recommendedAirspeedKmh,
        aoaBiasDeg: chapter.recommendedAoaDeg,
        scenario: triggerScenario ? chapter.recommendedScenario : 'optimal',
        visuals: {
          ...prev.visuals,
          ...chapter.highlightVisuals,
        },
      }));
      controllerRef.current?.focusCameraPreset(chapter.recommendedCamera);
    },
    []
  );

  const handleReset = useCallback(() => {
    setControls(INITIAL_CONTROLS);
    controllerRef.current?.focusCameraPreset('chase');
  }, []);

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0B121B] text-[#E6EDF5] overflow-hidden">
      {/* Minimal Single-Row Header Bar */}
      <header className="h-14 shrink-0 px-4 md:px-6 flex items-center justify-between gap-8 border-b border-slate-800/90 bg-[#0B121B]">
        {/* Brand Zone */}
        <h1 className="text-base md:text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0">
          VTOL Transition Sim
        </h1>

        {/* Center Unboxed Quick Chapter Links */}
        <nav className="hidden xl:flex items-center gap-6 text-xs font-medium text-slate-400">
          {ENGINEERING_CHAPTERS.map((ch) => {
            const active = controls.activeChapter === ch.id;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => applyChapter(ch, false)}
                className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors cursor-pointer ${
                  active
                    ? 'text-sky-400 border-b border-sky-400'
                    : 'hover:text-slate-100 border-b border-transparent'
                }`}
              >
                {ch.shortTitleAr}
              </button>
            );
          })}
        </nav>

        {/* Action Zone: Single Primary Toggle for Guide Rail */}
        <button
          type="button"
          onClick={() => setGuideOpen((v) => !v)}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 px-3.5 py-1.5 text-xs font-semibold text-slate-100 hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <BookOpen className="w-3.5 h-3.5 text-sky-400" />
          <span>{guideOpen ? 'Hide Guide' : 'Engineering Guide'}</span>
        </button>
      </header>

      {/* Main Split Workspace: Structural Flex (No Floating Side Cards Covering 3D Model) */}
      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        {/* Primary 3D Interactive Stage */}
        <main className="flex-1 min-w-0 relative bg-[#16273B]">
          {/* Isolated WebGL Canvas Container */}
          <div
            ref={canvasContainerRef}
            className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing"
          />

          {/* Subtle Top-Left Telemetry Strip inside Viewport (Compact, No Blurs) */}
          <div className="pointer-events-none absolute top-3 left-3 z-10 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-slate-700/70 bg-[#0B131E]/86 px-3 py-1.5 text-xs">
            <span className="font-semibold text-slate-100">
              {physics.phaseLabelAr}
            </span>
            <span aria-hidden="true" className="text-slate-600">
              |
            </span>
            <span className="font-mono tabular-nums text-sky-300">
              {Math.round(physics.airspeedKmh)} km/h
            </span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span className="font-mono tabular-nums text-emerald-300">
              Tilt {Math.round(physics.tiltDeg)}°
            </span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span className="font-mono tabular-nums text-amber-300">
              AoA {physics.aoaDeg.toFixed(1)}°
            </span>
          </div>

          {/* Post-Crash Compact Black-Box Summary Banner (keeps wreckage clear in center) */}
          {physics.isCrashed && (
            <div className="pointer-events-auto absolute top-14 left-3 z-20 w-[min(92vw,390px)] rounded-xl border border-rose-500/70 bg-[#140B0E]/92 p-3.5 shadow-2xl">
              <div className="flex items-start gap-2.5">
                <AlertOctagon className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <h2 className="text-xs font-bold text-rose-200">
                    Black Box Report: Unrecoverable Stall Crash
                  </h2>
                  <p className="text-[11px] text-rose-100/85 leading-relaxed mt-1">
                    An asymmetric right-wing stall at low airspeed and critical angle of attack saturated all control surfaces at 100%, leaving the flight controller unable to arrest the spiral dive or recover vertical lift before runway impact.
                  </p>
                  <div className="mt-2.5 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleRestartCrash}
                      className="inline-flex items-center gap-1.5 rounded-md bg-rose-500 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-rose-400 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Replay Crash</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectScenario('optimal')}
                      className="inline-flex items-center rounded-md border border-slate-600 bg-slate-800/90 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Return to Safe Transition
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Graceful Fallback if WebGL Context Fails */}
          {webglLost && (
            <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#0B121B]/95 p-6 text-center">
              <Plane className="w-10 h-10 text-sky-400 mb-3" />
              <h2 className="text-base font-bold text-slate-100 mb-1">
                3D Viewport Temporarily Unavailable
              </h2>
              <p className="text-xs text-slate-400 max-w-sm">
                The browser lost its WebGL rendering context. Reload the page to restore the 3D scene or keep exploring the interactive lift curve and engineering guide.
              </p>
            </div>
          )}

          {/* Unified Collapsible Bottom Control Dock */}
          <ControlDock
            controls={controls}
            physics={physics}
            collapsed={dockCollapsed}
            onToggleCollapse={() => setDockCollapsed((c) => !c)}
            onChangeControls={handlePatchControls}
            onTiltChange={handleTiltChange}
            onAirspeedChange={handleAirspeedChange}
            onToggleVisual={handleToggleVisual}
            onSelectScenario={handleSelectScenario}
            onReset={handleReset}
          />
        </main>

        {/* Collapsible Engineering Guide Side Rail (Structural sibling on desktop, drawer on mobile) */}
        {guideOpen && (
          <div className="absolute inset-y-0 right-0 z-30 w-[min(92vw,390px)] lg:static lg:z-auto lg:w-[375px] xl:w-[405px] shrink-0 h-full shadow-2xl lg:shadow-none">
            <EngineeringGuide
              physics={physics}
              activeChapterId={controls.activeChapter}
              onSelectChapter={(ch) => applyChapter(ch, false)}
              onRunChapterDemo={(ch) => applyChapter(ch, true)}
              onSelectAirspeed={handleAirspeedChange}
              onCloseMobile={() => setGuideOpen(false)}
            />
          </div>
        )}
      </div>
    </div>
  );
}
