import { screenDirToWorld, type Vec2 } from '../sim/iso';
import type { CombatInput } from '../sim/combat';

export type ActionName = 'attack' | 'dash' | 'technique' | 'artifact';

export interface InputController {
  setTouchMove(x: number, y: number): void;
  triggerAction(action: ActionName): void;
  triggerPointerAction(
    action: ActionName,
    clientX: number,
    clientY: number,
    playerScreenPos: Vec2,
  ): void;
  consume(): CombatInput;
  dispose(): void;
}

const PREVENT_DEFAULT_CODES = new Set([
  'Space',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

const ACTION_BY_KEY: Record<string, ActionName> = {
  KeyJ: 'attack',
  Space: 'dash',
  ShiftLeft: 'dash',
  ShiftRight: 'dash',
  KeyK: 'dash',
  KeyQ: 'technique',
  KeyL: 'technique',
  KeyE: 'artifact',
  KeyF: 'artifact',
};

/**
 * Unifies keyboard, mouse-aimed pointer clicks, and mobile touch stick/buttons
 * into per-tick CombatInput snapshots with tap-latching so fast taps are never lost.
 */
export function createInputController(target: Window | undefined = typeof window !== 'undefined' ? window : undefined): InputController {
  const heldKeys = new Set<string>();
  const latched: Record<ActionName, boolean> = {
    attack: false,
    dash: false,
    technique: false,
    artifact: false,
  };

  let touchX = 0;
  let touchY = 0;
  let pendingAim: Vec2 | undefined;

  function onKeyDown(event: KeyboardEvent): void {
    if (
      typeof Element !== 'undefined' &&
      event.target instanceof Element &&
      event.target.closest('dialog[open]')
    ) {
      return;
    }
    if (PREVENT_DEFAULT_CODES.has(event.code)) {
      event.preventDefault();
    }
    heldKeys.add(event.code);
    const mapped = ACTION_BY_KEY[event.code];
    if (mapped && !event.repeat) {
      latched[mapped] = true;
    }
  }

  function onKeyUp(event: KeyboardEvent): void {
    heldKeys.delete(event.code);
  }

  function onBlur(): void {
    heldKeys.clear();
    touchX = 0;
    touchY = 0;
  }

  if (target) {
    target.addEventListener('keydown', onKeyDown);
    target.addEventListener('keyup', onKeyUp);
    target.addEventListener('blur', onBlur);
  }

  function setTouchMove(x: number, y: number): void {
    touchX = Number.isFinite(x) ? x : 0;
    touchY = Number.isFinite(y) ? y : 0;
  }

  function triggerAction(action: ActionName): void {
    latched[action] = true;
  }

  function triggerPointerAction(
    action: ActionName,
    clientX: number,
    clientY: number,
    playerScreenPos: Vec2,
  ): void {
    const worldAim = screenDirToWorld(clientX - playerScreenPos.x, clientY - playerScreenPos.y);
    if (Math.hypot(worldAim.x, worldAim.y) > 1e-4) {
      pendingAim = worldAim;
    }
    latched[action] = true;
  }

  function isHeld(action: ActionName): boolean {
    for (const code of heldKeys) {
      if (ACTION_BY_KEY[code] === action) {
        return true;
      }
    }
    return false;
  }

  function consume(): CombatInput {
    let moveX = touchX;
    let moveY = touchY;

    if (Math.hypot(moveX, moveY) <= 1e-4) {
      const right = heldKeys.has('KeyD') || heldKeys.has('ArrowRight') ? 1 : 0;
      const left = heldKeys.has('KeyA') || heldKeys.has('ArrowLeft') ? 1 : 0;
      const down = heldKeys.has('KeyS') || heldKeys.has('ArrowDown') ? 1 : 0;
      const up = heldKeys.has('KeyW') || heldKeys.has('ArrowUp') ? 1 : 0;
      moveX = right - left;
      moveY = down - up;
      const mag = Math.hypot(moveX, moveY);
      if (mag > 1) {
        moveX /= mag;
        moveY /= mag;
      }
    }

    const input: CombatInput = {
      moveX,
      moveY,
      aimX: pendingAim?.x,
      aimY: pendingAim?.y,
      attack: latched.attack || isHeld('attack'),
      dash: latched.dash || isHeld('dash'),
      technique: latched.technique || isHeld('technique'),
      artifact: latched.artifact || isHeld('artifact'),
    };

    latched.attack = false;
    latched.dash = false;
    latched.technique = false;
    latched.artifact = false;
    pendingAim = undefined;

    return input;
  }

  function dispose(): void {
    if (target) {
      target.removeEventListener('keydown', onKeyDown);
      target.removeEventListener('keyup', onKeyUp);
      target.removeEventListener('blur', onBlur);
    }
    heldKeys.clear();
  }

  return {
    setTouchMove,
    triggerAction,
    triggerPointerAction,
    consume,
    dispose,
  };
}
