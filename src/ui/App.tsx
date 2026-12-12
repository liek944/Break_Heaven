import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { MORTAL_REALM_BOONS, MORTAL_REALM_SYNERGIES } from '../data/worlds/mortal-realm/boons';
import { createInputController, type ActionName, type InputController } from '../platform/input';
import { mountStage, type IsometricStage } from '../render/stage';
import type { BoonRewardOffer, SynergyTag } from '../sim/boons/types';
import { createCombatSim, type CombatSim } from '../sim/combat';
import { createFixedTimestepLoop } from '../sim/loop';
import { BoonSelectModal } from './BoonSelectModal';
import { TouchControls } from './TouchControls';

interface HudSnapshot {
  hp: number;
  maxHp: number;
  alive: boolean;
  wave: number;
  kills: number;
  fps: number;
  boonCount: number;
  activeSynergyNames: readonly string[];
  activeSynergyIds: readonly string[];
  activeTags: readonly SynergyTag[];
  qiDeviation: number;
  pendingReward: BoonRewardOffer | null;
  cooldowns: {
    dash: number;
    technique: number;
    artifact: number;
  };
}

export function App() {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const simRef = useRef<CombatSim | null>(null);
  const inputRef = useRef<InputController | null>(null);
  const stageRef = useRef<IsometricStage | null>(null);

  const [hud, setHud] = useState<HudSnapshot>({
    hp: 100,
    maxHp: 100,
    alive: true,
    wave: 1,
    kills: 0,
    fps: 60,
    boonCount: 0,
    activeSynergyNames: [],
    activeSynergyIds: [],
    activeTags: [],
    qiDeviation: 0,
    pendingReward: null,
    cooldowns: { dash: 0, technique: 0, artifact: 0 },
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const sim = createCombatSim({
      seed: 10801,
      boonPool: MORTAL_REALM_BOONS,
      synergyPool: MORTAL_REALM_SYNERGIES,
    });
    const input = createInputController();
    const loop = createFixedTimestepLoop();
    const stage = mountStage(host);

    simRef.current = sim;
    inputRef.current = input;
    stageRef.current = stage;

    let rafId = 0;
    let lastNow = performance.now();
    let lastHudSync = 0;
    let lastHp = -1;
    let lastWave = -1;
    let lastKills = -1;
    let lastAlive = true;
    let lastBoonCount = -1;
    let lastRewardWave = -1;
    let fpsSmoothed = 60;

    function frame(now: number): void {
      const deltaMs = now - lastNow;
      lastNow = now;

      if (deltaMs > 0 && deltaMs < 250) {
        const instFps = 1000 / deltaMs;
        fpsSmoothed = fpsSmoothed * 0.9 + instFps * 0.1;
      }

      if (sim.getSnapshot().pendingReward === null) {
        loop.advance(deltaMs, (info) => {
          sim.step(input.consume(), info.dt);
        });
      }

      const snap = sim.getSnapshot();
      stage.render(snap);

      const boonCount = snap.boons.equipped.reduce((sum, b) => sum + b.stacks, 0);
      const rewardWave = snap.pendingReward ? snap.pendingReward.waveCleared : -1;

      const stateChanged =
        snap.player.hp !== lastHp ||
        snap.wave !== lastWave ||
        snap.kills !== lastKills ||
        snap.player.alive !== lastAlive ||
        boonCount !== lastBoonCount ||
        rewardWave !== lastRewardWave;

      if (stateChanged || now - lastHudSync >= 66) {
        lastHudSync = now;
        lastHp = snap.player.hp;
        lastWave = snap.wave;
        lastKills = snap.kills;
        lastAlive = snap.player.alive;
        lastBoonCount = boonCount;
        lastRewardWave = rewardWave;
        setHud({
          hp: Math.ceil(snap.player.hp),
          maxHp: snap.player.maxHp,
          alive: snap.player.alive,
          wave: snap.wave,
          kills: snap.kills,
          fps: Math.round(fpsSmoothed),
          boonCount,
          activeSynergyNames: snap.boons.activeSynergies.map((s) => s.name),
          activeSynergyIds: snap.boons.activeSynergies.map((s) => s.id),
          activeTags: snap.boons.tags,
          qiDeviation: snap.boons.qiDeviation,
          pendingReward: snap.pendingReward,
          cooldowns: {
            dash: snap.player.dashCooldown,
            technique: snap.player.techniqueCooldown,
            artifact: snap.player.artifactCooldown,
          },
        });
      }

      rafId = window.requestAnimationFrame(frame);
    }

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      input.dispose();
      stage.destroy();
      simRef.current = null;
      inputRef.current = null;
      stageRef.current = null;
    };
  }, []);

  const handleTouchMove = useCallback((x: number, y: number) => {
    inputRef.current?.setTouchMove(x, y);
  }, []);

  const handleAction = useCallback((action: ActionName) => {
    inputRef.current?.triggerAction(action);
  }, []);

  const handleRestart = useCallback(() => {
    inputRef.current?.consume();
    simRef.current?.reset();
  }, []);

  const handleSelectBoon = useCallback((boonId: string) => {
    const sim = simRef.current;
    if (!sim) return;
    if (sim.chooseBoon(boonId)) {
      inputRef.current?.consume();
      const snap = sim.getSnapshot();
      setHud((prev) => ({
        ...prev,
        hp: Math.ceil(snap.player.hp),
        maxHp: snap.player.maxHp,
        wave: snap.wave,
        boonCount: snap.boons.equipped.reduce((sum, b) => sum + b.stacks, 0),
        activeSynergyNames: snap.boons.activeSynergies.map((s) => s.name),
        activeSynergyIds: snap.boons.activeSynergies.map((s) => s.id),
        activeTags: snap.boons.tags,
        qiDeviation: snap.boons.qiDeviation,
        pendingReward: snap.pendingReward,
      }));
    }
  }, []);

  const handleStagePointerDown = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    const input = inputRef.current;
    const stage = stageRef.current;
    if (!input || !stage) return;

    if (e.button === 2) {
      e.preventDefault();
      input.triggerPointerAction('technique', e.clientX, e.clientY, stage.getPlayerScreenPos());
    } else if (e.button === 0) {
      input.triggerPointerAction('attack', e.clientX, e.clientY, stage.getPlayerScreenPos());
    }
  }, []);

  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));

  return (
    <main className="bh-shell" onContextMenu={(e) => e.preventDefault()}>
      <div
        ref={hostRef}
        className="bh-stage-host"
        onPointerDown={handleStagePointerDown}
      />

      <header className="bh-hud">
        <div className="bh-hp-panel">
          <div className="bh-hp-label">
            <span>Vital Qi</span>
            <span>
              {hud.hp}/{hud.maxHp}
            </span>
          </div>
          <div className="bh-hp-track">
            <div className="bh-hp-fill" style={{ width: `${hpPct}%` }} />
          </div>
        </div>

        <div className="bh-hud-stats">
          <span className="bh-badge">Wave {hud.wave}</span>
          <span className="bh-badge">Foes {hud.kills}</span>
          <span className="bh-badge">Boons {hud.boonCount}</span>
          {hud.activeSynergyNames.length > 0 && (
            <span className="bh-badge bh-synergy-badge" title={hud.activeSynergyNames.join(', ')}>
              Resonance {hud.activeSynergyNames.length}
            </span>
          )}
          {hud.qiDeviation > 0 && (
            <span className="bh-badge bh-deviation-badge">Deviation {hud.qiDeviation}</span>
          )}
          <span className="bh-badge bh-fps">{hud.fps} FPS</span>
          <button type="button" className="bh-reset-btn" onClick={handleRestart}>
            Reset
          </button>
        </div>
      </header>

      <div className="bh-controls-hint">
        WASD Move · LMB/J Strike · Space Dash · Q/RMB Qi Art · E Relic
      </div>

      <TouchControls
        onMove={handleTouchMove}
        onAction={handleAction}
        cooldowns={hud.cooldowns}
      />

      <BoonSelectModal
        offer={hud.pendingReward}
        activeTags={hud.activeTags}
        activeSynergyIds={hud.activeSynergyIds}
        synergies={MORTAL_REALM_SYNERGIES}
        onSelect={handleSelectBoon}
      />

      {!hud.alive && (
        <section className="bh-defeat-overlay" role="dialog" aria-label="Defeat">
          <div className="bh-defeat-card">
            <h2>Qi Shattered</h2>
            <p>
              Fell on Wave {hud.wave} · {hud.kills} foes vanquished
            </p>
            <button type="button" className="bh-rise-btn" onClick={handleRestart}>
              Rise Again
            </button>
          </div>
        </section>
      )}
    </main>
  );
}
