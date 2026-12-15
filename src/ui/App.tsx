import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { WORLD_PACKS } from '../data/worlds';
import { createAudioController, type AudioController } from '../platform/audio';
import { createInputController, type ActionName, type InputController } from '../platform/input';
import { createSaveStorage, type SaveStorage } from '../platform/storage';
import { mountStage, type IsometricStage } from '../render/stage';
import type { BoonRewardOffer, SynergyDefinition, SynergyTag } from '../sim/boons/types';
import { createFixedTimestepLoop } from '../sim/loop';
import type { DialogueEntry } from '../sim/narrative/queue';
import type { RunStatus, WorldPack } from '../sim/state/types';
import { createWorldRun, type WorldRun, type WorldRunSnapshot } from '../sim/world/run';
import { BoonSelectModal } from './BoonSelectModal';
import { BreakthroughModal } from './BreakthroughModal';
import { DialogueOverlay } from './DialogueOverlay';
import { TouchControls } from './TouchControls';

interface BossHudState {
  name: string;
  title: string;
  hp: number;
  maxHp: number;
  phase: number;
  phaseCount: number;
  phaseName: string;
}

interface HudSnapshot {
  hp: number;
  maxHp: number;
  status: RunStatus;
  worldId: string;
  worldName: string;
  nextWorldName: string | null;
  chamberIndex: number;
  chamberCount: number;
  chamberName: string;
  bossDefName: string;
  kills: number;
  fps: number;
  boonCount: number;
  activeSynergyNames: readonly string[];
  activeSynergyIds: readonly string[];
  activeTags: readonly SynergyTag[];
  qiDeviation: number;
  pendingReward: BoonRewardOffer | null;
  synergies: readonly SynergyDefinition[];
  daoInsight: number;
  ascensionCount: number;
  totalDeaths: number;
  lastKiller: string | null;
  unlockedWorldIds: readonly string[];
  boss: BossHudState | null;
  activeDialogue: DialogueEntry | null;
  cooldowns: {
    dash: number;
    technique: number;
    artifact: number;
  };
}

function buildHudSnapshot(snap: WorldRunSnapshot, pack: WorldPack, fps: number): HudSnapshot {
  const activeBoss = snap.combat.enemies.find((e) => e.kind === 'boss');
  return {
    hp: Math.ceil(snap.run.hp),
    maxHp: snap.run.maxHp,
    status: snap.run.status,
    worldId: snap.world.id,
    worldName: snap.world.name,
    nextWorldName: snap.world.nextWorldName,
    chamberIndex: snap.world.chamberIndex,
    chamberCount: snap.world.chamberCount,
    chamberName: snap.world.chamberName,
    bossDefName: pack.boss.name,
    kills: snap.run.kills,
    fps,
    boonCount: snap.combat.boons.equipped.reduce((sum, b) => sum + b.stacks, 0),
    activeSynergyNames: snap.combat.boons.activeSynergies.map((s) => s.name),
    activeSynergyIds: snap.combat.boons.activeSynergies.map((s) => s.id),
    activeTags: snap.combat.boons.tags,
    qiDeviation: snap.run.qiDeviation,
    pendingReward: snap.combat.pendingReward,
    synergies: pack.synergies,
    daoInsight: snap.daoMeta.daoInsight,
    ascensionCount: snap.daoMeta.ascensionCount,
    totalDeaths: snap.daoMeta.totalDeaths,
    lastKiller: snap.daoMeta.lastKiller,
    unlockedWorldIds: snap.daoMeta.unlockedWorldIds,
    boss: activeBoss
      ? {
          name: activeBoss.bossName ?? pack.boss.name,
          title: snap.world.bossTitle ?? pack.boss.title,
          hp: Math.ceil(activeBoss.hp),
          maxHp: activeBoss.maxHp,
          phase: activeBoss.bossPhase ?? 1,
          phaseCount: activeBoss.bossPhaseCount ?? pack.boss.phases.length,
          phaseName: activeBoss.bossPhaseName ?? '',
        }
      : null,
    activeDialogue: snap.activeDialogue,
    cooldowns: {
      dash: snap.combat.player.dashCooldown,
      technique: snap.combat.player.techniqueCooldown,
      artifact: snap.combat.player.artifactCooldown,
    },
  };
}

export function App() {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const runRef = useRef<WorldRun | null>(null);
  const storageRef = useRef<SaveStorage | null>(null);
  const inputRef = useRef<InputController | null>(null);
  const stageRef = useRef<IsometricStage | null>(null);
  const audioRef = useRef<AudioController | null>(null);
  const fpsRef = useRef(60);
  const [muted, setMuted] = useState(false);

  const [hud, setHud] = useState<HudSnapshot>({
    hp: 100,
    maxHp: 100,
    status: 'playing',
    worldId: WORLD_PACKS[0]!.id,
    worldName: WORLD_PACKS[0]!.name,
    nextWorldName: WORLD_PACKS[1]?.name ?? null,
    chamberIndex: 0,
    chamberCount: WORLD_PACKS[0]!.chambers.length,
    chamberName: WORLD_PACKS[0]!.chambers[0]!.name,
    bossDefName: WORLD_PACKS[0]!.boss.name,
    kills: 0,
    fps: 60,
    boonCount: 0,
    activeSynergyNames: [],
    activeSynergyIds: [],
    activeTags: [],
    qiDeviation: 0,
    pendingReward: null,
    synergies: WORLD_PACKS[0]!.synergies,
    daoInsight: 0,
    ascensionCount: 0,
    totalDeaths: 0,
    lastKiller: null,
    unlockedWorldIds: [WORLD_PACKS[0]!.id],
    boss: null,
    activeDialogue: null,
    cooldowns: { dash: 0, technique: 0, artifact: 0 },
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const storage = createSaveStorage();
    const run = createWorldRun({
      worlds: WORLD_PACKS,
      initialSave: storage.load(),
      seed: 10801,
      onPersist: (save) => {
        storage.save(save);
      },
    });
    const input = createInputController();
    const loop = createFixedTimestepLoop();
    const stage = mountStage(host);
    const audio = createAudioController();

    storageRef.current = storage;
    runRef.current = run;
    inputRef.current = input;
    stageRef.current = stage;
    audioRef.current = audio;
    const initSnap = run.getSnapshot();
    setHud(buildHudSnapshot(initSnap, run.getActiveWorldPack(), 60));

    let rafId = 0;
    let lastNow = performance.now();
    let lastHudSync = 0;
    let lastHp = initSnap.run.hp;
    let lastRunId = initSnap.run.runId;
    let lastWorldId = initSnap.world.id;
    let lastChamberIndex = initSnap.world.chamberIndex;
    let lastKills = initSnap.run.kills;
    let lastStatus: RunStatus = initSnap.run.status;
    let lastBoonCount = -1;
    let lastRewardWave = -1;
    let lastInsight = -1;
    let lastAscension = -1;
    let lastBossHp = -1;
    let lastBossPhase = -1;
    let lastDialogueId = '';
    let lastSlashId = initSnap.combat.slashes.reduce((max, s) => Math.max(max, s.id), 0);
    let lastDashTimer = initSnap.combat.player.dashTimer;
    const prevEnemyFlash = new Map<number, number>();
    let fpsSmoothed = 60;

    function frame(now: number): void {
      const deltaMs = now - lastNow;
      lastNow = now;

      if (deltaMs > 0 && deltaMs < 250) {
        const instFps = 1000 / deltaMs;
        fpsSmoothed = fpsSmoothed * 0.9 + instFps * 0.1;
        fpsRef.current = Math.round(fpsSmoothed);
      }

      const preSnap = run.getSnapshot();
      if (preSnap.run.status === 'playing' && !preSnap.activeDialogue) {
        loop.advance(deltaMs, (info) => {
          run.step(input.consume(), info.dt);
        });
      }

      const snap = run.getSnapshot();
      const pack = run.getActiveWorldPack();
      stage.render(snap.combat, pack.palette);

      for (const slash of snap.combat.slashes) {
        if (slash.id > lastSlashId) {
          lastSlashId = slash.id;
          if (slash.kind === 'technique') {
            audio.play('technique');
          } else if (slash.kind === 'artifact') {
            audio.play('artifact');
          } else if (slash.kind === 'combo1' || slash.kind === 'combo2' || slash.kind === 'combo3') {
            audio.play('attack');
          }
        }
      }
      if (snap.combat.player.dashTimer > lastDashTimer + 1e-4) {
        audio.play('dash');
      }
      lastDashTimer = snap.combat.player.dashTimer;

      let enemyHit = snap.run.kills > lastKills;
      const activeEnemyIds = new Set<number>();
      for (const enemy of snap.combat.enemies) {
        activeEnemyIds.add(enemy.id);
        const prevFlash = prevEnemyFlash.get(enemy.id) ?? 0;
        if (enemy.hitFlashTimer > prevFlash + 1e-4) {
          enemyHit = true;
        }
        prevEnemyFlash.set(enemy.id, enemy.hitFlashTimer);
      }
      for (const id of prevEnemyFlash.keys()) {
        if (!activeEnemyIds.has(id)) {
          prevEnemyFlash.delete(id);
        }
      }
      if (enemyHit) {
        audio.play('hit');
      }
      if (
        lastHp >= 0 &&
        snap.run.hp < lastHp &&
        snap.run.runId === lastRunId &&
        snap.world.id === lastWorldId
      ) {
        audio.play('damage');
      }
      if (snap.run.status === 'breakthrough' && lastStatus !== 'breakthrough') {
        audio.play('breakthrough');
      }

      const boonCount = snap.combat.boons.equipped.reduce((sum, b) => sum + b.stacks, 0);
      const rewardWave = snap.combat.pendingReward ? snap.combat.pendingReward.waveCleared : -1;
      const activeBoss = snap.combat.enemies.find((e) => e.kind === 'boss');
      const bossHp = activeBoss ? Math.ceil(activeBoss.hp) : -1;
      const bossPhase = activeBoss?.bossPhase ?? -1;
      const dialogueId = snap.activeDialogue?.id ?? '';

      const stateChanged =
        snap.run.hp !== lastHp ||
        snap.run.runId !== lastRunId ||
        snap.world.id !== lastWorldId ||
        snap.world.chamberIndex !== lastChamberIndex ||
        snap.run.kills !== lastKills ||
        snap.run.status !== lastStatus ||
        boonCount !== lastBoonCount ||
        rewardWave !== lastRewardWave ||
        snap.daoMeta.daoInsight !== lastInsight ||
        snap.daoMeta.ascensionCount !== lastAscension ||
        bossHp !== lastBossHp ||
        bossPhase !== lastBossPhase ||
        dialogueId !== lastDialogueId;

      if (stateChanged || now - lastHudSync >= 66) {
        lastHudSync = now;
        lastHp = snap.run.hp;
        lastRunId = snap.run.runId;
        lastWorldId = snap.world.id;
        lastChamberIndex = snap.world.chamberIndex;
        lastKills = snap.run.kills;
        lastStatus = snap.run.status;
        lastBoonCount = boonCount;
        lastRewardWave = rewardWave;
        lastInsight = snap.daoMeta.daoInsight;
        lastAscension = snap.daoMeta.ascensionCount;
        lastBossHp = bossHp;
        lastBossPhase = bossPhase;
        lastDialogueId = dialogueId;
        setHud(buildHudSnapshot(snap, pack, fpsRef.current));
      }

      rafId = window.requestAnimationFrame(frame);
    }

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      input.dispose();
      stage.destroy();
      audio.dispose();
      runRef.current = null;
      storageRef.current = null;
      inputRef.current = null;
      stageRef.current = null;
      audioRef.current = null;
    };
  }, []);

  const syncHud = useCallback((run: WorldRun) => {
    setHud(buildHudSnapshot(run.getSnapshot(), run.getActiveWorldPack(), fpsRef.current));
  }, []);

  const handleTouchMove = useCallback((x: number, y: number) => {
    inputRef.current?.setTouchMove(x, y);
  }, []);

  const handleAction = useCallback((action: ActionName) => {
    inputRef.current?.triggerAction(action);
  }, []);

  const handleRestart = useCallback(() => {
    const run = runRef.current;
    if (!run) return;
    inputRef.current?.consume();
    run.restartAfterDeath();
    syncHud(run);
  }, [syncHud]);

  const handleSelectBoon = useCallback(
    (boonId: string) => {
      const run = runRef.current;
      if (!run) return;
      if (run.chooseBoon(boonId)) {
        audioRef.current?.unlock();
        audioRef.current?.play('boon');
        inputRef.current?.consume();
        syncHud(run);
      }
    },
    [syncHud],
  );

  const handleAscend = useCallback(() => {
    const run = runRef.current;
    if (!run) return;
    if (run.ascendToNextWorld()) {
      audioRef.current?.unlock();
      audioRef.current?.play('breakthrough');
      inputRef.current?.consume();
      syncHud(run);
    }
  }, [syncHud]);

  const handleToggleMute = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.unlock();
    setMuted(audio.toggleMute());
  }, []);

  const handleReturnMortal = useCallback(() => {
    const run = runRef.current;
    if (!run) return;
    if (run.travelToWorld('mortal-realm')) {
      inputRef.current?.consume();
      syncHud(run);
    }
  }, [syncHud]);

  const handleDismissDialogue = useCallback(() => {
    const run = runRef.current;
    if (!run) return;
    if (run.dismissDialogue()) {
      inputRef.current?.consume();
      syncHud(run);
    }
  }, [syncHud]);

  const handleStagePointerDown = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    const run = runRef.current;
    if (run?.getSnapshot().activeDialogue) return;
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
  const bossHpPct = hud.boss
    ? Math.max(0, Math.min(100, (hud.boss.hp / Math.max(1, hud.boss.maxHp)) * 100))
    : 0;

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
          <span className="bh-badge bh-realm-badge">{hud.worldName}</span>
          <span className="bh-badge">
            Chamber {hud.chamberIndex + 1}/{hud.chamberCount}
          </span>
          <span className="bh-badge">Foes {hud.kills}</span>
          <span className="bh-badge">Boons {hud.boonCount}</span>
          <span className="bh-badge bh-insight-badge">Insight {hud.daoInsight}</span>
          {hud.ascensionCount > 0 && (
            <span className="bh-badge bh-ascension-badge">Asc {hud.ascensionCount}</span>
          )}
          {hud.activeSynergyNames.length > 0 && (
            <span className="bh-badge bh-synergy-badge" title={hud.activeSynergyNames.join(', ')}>
              Resonance {hud.activeSynergyNames.length}
            </span>
          )}
          {hud.qiDeviation > 0 && (
            <span className="bh-badge bh-deviation-badge">Deviation {hud.qiDeviation}</span>
          )}
          <span className="bh-badge bh-fps">{hud.fps} FPS</span>
          <button
            type="button"
            className="bh-audio-btn"
            aria-pressed={muted}
            aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
            onClick={handleToggleMute}
          >
            {muted ? 'Muted' : 'SFX'}
          </button>
          <button type="button" className="bh-reset-btn" onClick={handleRestart}>
            Reset
          </button>
        </div>

        {hud.boss && (
          <div className="bh-boss-row">
            <section className="bh-boss-bar" aria-label={hud.boss.name}>
              <div className="bh-boss-head">
                <div>
                  <strong className="bh-boss-name">{hud.boss.name}</strong>
                  <span className="bh-boss-title">{hud.boss.title}</span>
                </div>
                <span className="bh-boss-phase">
                  Phase {hud.boss.phase}/{hud.boss.phaseCount}
                  {hud.boss.phaseName ? ` · ${hud.boss.phaseName}` : ''}
                </span>
              </div>
              <div className="bh-boss-track">
                <div className="bh-boss-fill" style={{ width: `${bossHpPct}%` }} />
              </div>
            </section>
          </div>
        )}
      </header>

      <div className="bh-controls-hint">
        WASD Move · LMB/J Strike · Space Dash · Q/RMB Qi Art · E Relic
      </div>

      <TouchControls
        onMove={handleTouchMove}
        onAction={handleAction}
        cooldowns={hud.cooldowns}
      />

      <DialogueOverlay
        dialogue={hud.activeDialogue}
        onComplete={handleDismissDialogue}
      />

      <BoonSelectModal
        offer={hud.activeDialogue ? null : hud.pendingReward}
        activeTags={hud.activeTags}
        activeSynergyIds={hud.activeSynergyIds}
        synergies={hud.synergies}
        onSelect={handleSelectBoon}
      />

      <BreakthroughModal
        open={hud.status === 'breakthrough' && !hud.activeDialogue}
        worldName={hud.worldName}
        bossName={hud.bossDefName}
        nextWorldName={hud.nextWorldName}
        daoInsight={hud.daoInsight}
        ascensionCount={hud.ascensionCount}
        onAscend={handleAscend}
        onRestartRealm={handleRestart}
        onReturnMortal={handleReturnMortal}
      />

      {hud.status === 'dead' && (
        <section className="bh-defeat-overlay" role="dialog" aria-label="Defeat">
          <div className="bh-defeat-card">
            <h2>Qi Shattered</h2>
            <p>
              Fell in {hud.worldName} · Chamber {hud.chamberIndex + 1}/{hud.chamberCount}
              {hud.lastKiller ? ` · Slain by ${hud.lastKiller}` : ''}
            </p>
            <p className="bh-defeat-meta">
              Dao Insight {hud.daoInsight} · Deaths {hud.totalDeaths} · Realms{' '}
              {hud.unlockedWorldIds.length}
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
