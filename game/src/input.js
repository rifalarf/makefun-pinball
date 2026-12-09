// NEON TIDE — Keyboard and mouse/touch input controller for flippers, plunger, nudge, pause, and mute.

import { TABLE, VIEWPORT } from './config.js';

/**
 * Bind keyboard and pointer controls to the game canvas.
 */
export function createInputController(canvas, handlers) {
  let leftKey = false;
  let rightKey = false;
  let leftMouse = false;
  let rightMouse = false;
  let spaceHeld = false;
  let plungerPull = 0;
  let plungerDragging = false;
  let dragStartY = 0;
  let prevLeft = false;
  let prevRight = false;

  function emitFlippers() {
    const left = leftKey || leftMouse;
    const right = rightKey || rightMouse;
    if (left !== prevLeft || right !== prevRight) {
      handlers.onFlipperChange(left, right, {
        leftTriggered: left && !prevLeft,
        rightTriggered: right && !prevRight,
      });
      prevLeft = left;
      prevRight = right;
    }
  }

  function toLogicalCoords(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: VIEWPORT.width * 0.5, y: VIEWPORT.height * 0.5 };
    return {
      x: ((clientX - rect.left) / rect.width) * VIEWPORT.width,
      y: ((clientY - rect.top) / rect.height) * VIEWPORT.height,
    };
  }

  function isInShooterZone(lx, ly) {
    const shooterMinX = TABLE.offsetX + 470 * TABLE.scale;
    const shooterMaxX = TABLE.offsetX + TABLE.width * TABLE.scale + 40;
    return lx >= shooterMinX && lx <= shooterMaxX && ly >= 260;
  }

  function onKeyDown(e) {
    const code = e.code;
    if (['Space', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Slash'].includes(code)) {
      e.preventDefault();
    }
    handlers.onUserGesture?.();

    const phase = handlers.getPhase();
    if (code === 'KeyP' && !e.repeat) {
      handlers.onPause();
      return;
    }
    if (code === 'KeyM' && !e.repeat) {
      handlers.onMute();
      return;
    }

    if (phase === 'title' || phase === 'gameover') {
      if ((code === 'Space' || code === 'Enter') && !e.repeat) {
        handlers.onStart();
      }
      return;
    }
    if (phase !== 'playing') return;

    if (code === 'KeyZ' || code === 'ShiftLeft') {
      leftKey = true;
      emitFlippers();
    } else if (code === 'Slash' || code === 'ShiftRight') {
      rightKey = true;
      emitFlippers();
    } else if (code === 'Space') {
      if (handlers.canPlunge()) {
        spaceHeld = true;
      }
    } else if (code === 'ArrowLeft' && !e.repeat) {
      handlers.onNudge(-1, -0.35);
    } else if (code === 'ArrowRight' && !e.repeat) {
      handlers.onNudge(1, -0.35);
    } else if (code === 'ArrowUp' && !e.repeat) {
      handlers.onNudge(0, -1);
    }
  }

  function onKeyUp(e) {
    const code = e.code;
    if (code === 'KeyZ' || code === 'ShiftLeft') {
      leftKey = false;
      emitFlippers();
    } else if (code === 'Slash' || code === 'ShiftRight') {
      rightKey = false;
      emitFlippers();
    } else if (code === 'Space' && spaceHeld) {
      spaceHeld = false;
      const power = Math.max(0.45, plungerPull);
      plungerPull = 0;
      handlers.onPlungeRelease(power);
    }
  }

  function onPointerDown(e) {
    handlers.onUserGesture?.();
    const phase = handlers.getPhase();
    if (phase === 'title' || phase === 'gameover') {
      handlers.onStart();
      return;
    }
    if (phase !== 'playing') return;

    const pt = toLogicalCoords(e.clientX, e.clientY);
    if (handlers.canPlunge() && isInShooterZone(pt.x, pt.y)) {
      plungerDragging = true;
      dragStartY = pt.y;
      plungerPull = 0.25;
      return;
    }

    if (pt.x < VIEWPORT.width * 0.5) {
      leftMouse = true;
    } else {
      rightMouse = true;
    }
    emitFlippers();
  }

  function onPointerMove(e) {
    if (!plungerDragging) return;
    const pt = toLogicalCoords(e.clientX, e.clientY);
    const delta = Math.max(0, pt.y - dragStartY);
    plungerPull = Math.min(1, 0.25 + delta / 110);
  }

  function onPointerUp() {
    if (plungerDragging) {
      plungerDragging = false;
      const power = Math.max(0.45, plungerPull);
      plungerPull = 0;
      handlers.onPlungeRelease(power);
    }
    if (leftMouse || rightMouse) {
      leftMouse = false;
      rightMouse = false;
      emitFlippers();
    }
  }

  function update(dt) {
    if (spaceHeld) {
      plungerPull = Math.min(1, plungerPull + dt * 1.45);
    }
    return plungerPull;
  }

  function reset() {
    const hadFlipper = prevLeft || prevRight;
    leftKey = false;
    rightKey = false;
    leftMouse = false;
    rightMouse = false;
    spaceHeld = false;
    plungerDragging = false;
    plungerPull = 0;
    if (hadFlipper) {
      emitFlippers();
    } else {
      prevLeft = false;
      prevRight = false;
    }
  }

  function onBlur() {
    reset();
  }

  function onVisibilityChange() {
    if (document.hidden) reset();
  }

  function onContextMenu(e) {
    e.preventDefault();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  document.addEventListener('visibilitychange', onVisibilityChange);
  canvas.addEventListener('contextmenu', onContextMenu);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);

  return {
    update,
    reset,
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      canvas.removeEventListener('contextmenu', onContextMenu);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    },
  };
}
