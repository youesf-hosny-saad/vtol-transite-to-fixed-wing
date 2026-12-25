import React, { useMemo } from 'react';
import {
  CORRIDOR_END_KMH,
  CORRIDOR_START_KMH,
  MAX_AIRSPEED_KMH,
  computeAirfoilCL,
} from '../physics/vtolPhysics';
import type { PhysicsState } from '../types/simulation';

interface LiftCurveChartProps {
  physics: PhysicsState;
  onSelectAirspeed: (kmh: number) => void;
}

const W = 340;
const H = 148;
const PAD = { top: 18, right: 16, bottom: 26, left: 36 };

export const LiftCurveChart: React.FC<LiftCurveChartProps> = ({
  physics,
  onSelectAirspeed,
}) => {
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;

  const xOf = (kmh: number) => PAD.left + (kmh / MAX_AIRSPEED_KMH) * innerW;
  // Normalize vertical axis 0..1.35 * W
  const yOf = (ratio: number) =>
    PAD.top + innerH - Math.min(1.35, Math.max(0, ratio)) / 1.35 * innerH;

  const { wingPath, thrustPath } = useMemo(() => {
    const steps = 44;
    const wPts: string[] = [];
    const tPts: string[] = [];
    const clRef = computeAirfoilCL(Math.max(4, Math.min(11, physics.aoaDeg)));

    for (let i = 0; i <= steps; i++) {
      const kmh = (i / steps) * MAX_AIRSPEED_KMH;
      const ms = kmh / 3.6;
      const q = Math.pow(ms / 25.0, 2);
      const liftRatio = Math.min(1.15, q * clRef * 0.62);
      const reqThrust = Math.max(0, 1.0 - liftRatio);

      const cmd = i === 0 ? 'M' : 'L';
      wPts.push(`${cmd}${xOf(kmh).toFixed(1)},${yOf(liftRatio).toFixed(1)}`);
      tPts.push(`${cmd}${xOf(kmh).toFixed(1)},${yOf(reqThrust).toFixed(1)}`);
    }
    return {
      wingPath: wPts.join(' '),
      thrustPath: tPts.join(' '),
    };
  }, [physics.aoaDeg]);

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * W;
    const ratio = (relX - PAD.left) / innerW;
    const clamped = Math.max(0, Math.min(1, ratio));
    onSelectAirspeed(Math.round(clamped * MAX_AIRSPEED_KMH));
  };

  const curX = xOf(physics.airspeedKmh);
  const curWingY = yOf(physics.wingLift);
  const curThrustY = yOf(physics.rotorLiftVertical);
  const weightY = yOf(1.0);

  return (
    <div className="rounded-lg bg-[#0D1622] border border-slate-700/60 p-3">
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-xs font-semibold text-slate-200">
          Lift Transition Curve
        </span>
        <div
          className="flex items-center gap-3 text-[11px] font-mono tabular-nums text-slate-400"
          dir="ltr"
        >
          <span className="text-sky-400">Ty</span>
          <span className="text-emerald-400">L</span>
          <span className="text-amber-400">W</span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto cursor-crosshair select-none"
        onClick={handleSvgClick}
        role="img"
        aria-label="Lift transfer curve from rotors to wings across airspeed"
      >
        {/* Shaded Dangerous Stall Corridor */}
        <rect
          x={xOf(CORRIDOR_START_KMH)}
          y={PAD.top}
          width={xOf(CORRIDOR_END_KMH) - xOf(CORRIDOR_START_KMH)}
          height={innerH}
          fill="rgba(245, 158, 11, 0.11)"
        />
        <text
          x={(xOf(CORRIDOR_START_KMH) + xOf(CORRIDOR_END_KMH)) / 2}
          y={PAD.top + 11}
          fill="rgba(251, 191, 36, 0.85)"
          fontSize="8.5"
          textAnchor="middle"
        >
          Stall Zone
        </text>

        {/* Horizontal grid lines */}
        {[0, 0.5, 1.0].map((v) => (
          <g key={v}>
            <line
              x1={PAD.left}
              y1={yOf(v)}
              x2={W - PAD.right}
              y2={yOf(v)}
              stroke={v === 1 ? 'rgba(245, 158, 11, 0.65)' : 'rgba(148, 163, 184, 0.16)'}
              strokeDasharray={v === 1 ? '4 3' : undefined}
              strokeWidth={v === 1 ? 1.2 : 1}
            />
            <text
              x={PAD.left - 6}
              y={yOf(v) + 3}
              fill="#94a3b8"
              fontSize="9"
              textAnchor="end"
              fontFamily="IBM Plex Mono, monospace"
            >
              {Math.round(v * 100)}%
            </text>
          </g>
        ))}

        {/* W = 100% label */}
        <text
          x={W - PAD.right - 2}
          y={weightY - 4}
          fill="#fbbf24"
          fontSize="8.5"
          textAnchor="end"
          fontFamily="IBM Plex Mono, monospace"
        >
          W = 100%
        </text>

        {/* Wing Lift Curve (L) */}
        <path
          d={wingPath}
          fill="none"
          stroke="#10b981"
          strokeWidth={2.2}
          strokeLinejoin="round"
        />

        {/* Required Rotor Vertical Thrust Curve (Ty) */}
        <path
          d={thrustPath}
          fill="none"
          stroke="#38bdf8"
          strokeWidth={2.2}
          strokeLinejoin="round"
        />

        {/* Live Operating Airspeed Cursor Line */}
        <line
          x1={curX}
          y1={PAD.top}
          x2={curX}
          y2={PAD.top + innerH}
          stroke="rgba(226, 232, 240, 0.55)"
          strokeWidth={1}
          strokeDasharray="2 2"
        />

        {/* Actual current Wing Lift point */}
        <circle
          cx={curX}
          cy={curWingY}
          r={4.2}
          fill="#10b981"
          stroke="#0b121b"
          strokeWidth={1.5}
        />

        {/* Actual current Rotor Vertical Thrust point */}
        <circle
          cx={curX}
          cy={curThrustY}
          r={4.2}
          fill={physics.liftImbalance < -0.14 ? '#ef4444' : '#38bdf8'}
          stroke="#0b121b"
          strokeWidth={1.5}
        />

        {/* X Axis Airspeed Ticks */}
        {[0, 60, 120, 180, 220].map((spd) => (
          <text
            key={spd}
            x={xOf(spd)}
            y={H - 8}
            fill="#94a3b8"
            fontSize="9"
            textAnchor="middle"
            fontFamily="IBM Plex Mono, monospace"
          >
            {spd}
          </text>
        ))}
        <text
          x={PAD.left + innerW / 2}
          y={H - 0}
          fill="#64748b"
          fontSize="7.5"
          textAnchor="middle"
        >
          Click curve to set airspeed (km/h)
        </text>
      </svg>
    </div>
  );
};
