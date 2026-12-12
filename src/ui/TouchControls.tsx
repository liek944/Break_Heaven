import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { ActionName } from '../platform/input';

export interface TouchControlsProps {
  onMove: (x: number, y: number) => void;
  onAction: (action: ActionName) => void;
  cooldowns: {
    dash: number;
    technique: number;
    artifact: number;
  };
}

interface StickState {
  active: boolean;
  originX: number;
  originY: number;
  knobX: number;
  knobY: number;
}

const STICK_MAX_RADIUS = 52;
const STICK_DEADZONE = 0.12;

export function TouchControls({ onMove, onAction, cooldowns }: TouchControlsProps) {
  const zoneRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const originRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [stick, setStick] = useState<StickState>({
    active: false,
    originX: 0,
    originY: 0,
    knobX: 0,
    knobY: 0,
  });

  function updateStick(clientX: number, clientY: number, originX: number, originY: number): void {
    const zone = zoneRef.current;
    if (!zone) return;
    const rect = zone.getBoundingClientRect();
    const dx = clientX - rect.left - originX;
    const dy = clientY - rect.top - originY;
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(STICK_MAX_RADIUS, dist);
    const angle = dist > 1e-6 ? Math.atan2(dy, dx) : 0;
    const knobX = Math.cos(angle) * clampedDist;
    const knobY = Math.sin(angle) * clampedDist;

    setStick({ active: true, originX, originY, knobX, knobY });

    const norm = clampedDist / STICK_MAX_RADIUS;
    if (norm <= STICK_DEADZONE) {
      onMove(0, 0);
      return;
    }
    const scaled = (norm - STICK_DEADZONE) / (1 - STICK_DEADZONE);
    onMove(Math.cos(angle) * scaled, Math.sin(angle) * scaled);
  }

  function handleZonePointerDown(e: ReactPointerEvent<HTMLDivElement>): void {
    if (pointerIdRef.current !== null) return;
    const zone = zoneRef.current;
    if (!zone) return;
    e.preventDefault();
    e.stopPropagation();
    zone.setPointerCapture(e.pointerId);
    pointerIdRef.current = e.pointerId;

    const rect = zone.getBoundingClientRect();
    const originX = e.clientX - rect.left;
    const originY = e.clientY - rect.top;
    originRef.current = { x: originX, y: originY };
    setStick({ active: true, originX, originY, knobX: 0, knobY: 0 });
    onMove(0, 0);
  }

  function handleZonePointerMove(e: ReactPointerEvent<HTMLDivElement>): void {
    if (pointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    updateStick(e.clientX, e.clientY, originRef.current.x, originRef.current.y);
  }

  function handleZonePointerEnd(e: ReactPointerEvent<HTMLDivElement>): void {
    if (pointerIdRef.current !== e.pointerId) return;
    pointerIdRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setStick((prev) => ({ ...prev, active: false, knobX: 0, knobY: 0 }));
    onMove(0, 0);
  }

  function triggerBtn(action: ActionName, e: ReactPointerEvent<HTMLButtonElement>): void {
    e.preventDefault();
    e.stopPropagation();
    onAction(action);
  }

  return (
    <div className="bh-touch-layer" aria-label="Touch controls">
      <div
        ref={zoneRef}
        className="bh-stick-zone"
        role="application"
        aria-label="Movement thumbstick"
        onPointerDown={handleZonePointerDown}
        onPointerMove={handleZonePointerMove}
        onPointerUp={handleZonePointerEnd}
        onPointerCancel={handleZonePointerEnd}
      >
        {!stick.active && (
          <div className="bh-stick-base bh-stick-idle">
            <div className="bh-stick-knob" />
          </div>
        )}
        {stick.active && (
          <div
            className="bh-stick-base bh-stick-active"
            style={{ left: `${stick.originX}px`, top: `${stick.originY}px` }}
          >
            <div
              className="bh-stick-knob"
              style={{ transform: `translate(${stick.knobX}px, ${stick.knobY}px)` }}
            />
          </div>
        )}
      </div>

      <div className="bh-action-cluster">
        <button
          type="button"
          className="bh-action-btn bh-btn-attack"
          aria-label="Attack"
          onPointerDown={(e) => triggerBtn('attack', e)}
        >
          <span className="bh-btn-title">Strike</span>
          <span className="bh-btn-key">J / LMB</span>
        </button>

        <button
          type="button"
          className={`bh-action-btn bh-btn-dash ${cooldowns.dash > 0 ? 'is-cooling' : ''}`}
          aria-label="Dash"
          onPointerDown={(e) => triggerBtn('dash', e)}
        >
          <span className="bh-btn-title">Dash</span>
          <span className="bh-btn-key">
            {cooldowns.dash > 0 ? `${cooldowns.dash.toFixed(1)}s` : 'Space'}
          </span>
        </button>

        <button
          type="button"
          className={`bh-action-btn bh-btn-tech ${cooldowns.technique > 0 ? 'is-cooling' : ''}`}
          aria-label="Technique"
          onPointerDown={(e) => triggerBtn('technique', e)}
        >
          <span className="bh-btn-title">Qi Art</span>
          <span className="bh-btn-key">
            {cooldowns.technique > 0 ? `${cooldowns.technique.toFixed(1)}s` : 'Q / RMB'}
          </span>
        </button>

        <button
          type="button"
          className={`bh-action-btn bh-btn-artifact ${cooldowns.artifact > 0 ? 'is-cooling' : ''}`}
          aria-label="Artifact"
          onPointerDown={(e) => triggerBtn('artifact', e)}
        >
          <span className="bh-btn-title">Relic</span>
          <span className="bh-btn-key">
            {cooldowns.artifact > 0 ? `${cooldowns.artifact.toFixed(1)}s` : 'E'}
          </span>
        </button>
      </div>
    </div>
  );
}
