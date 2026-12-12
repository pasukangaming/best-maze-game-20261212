// Keyboard, mouse and touch, all feeding the same small input state.
// WASD/arrows walk, a click sets a path through explored corridors,
// E blasts a cracked wall, Space pulses the compass, P pauses, M mutes.

const KEY_DIRS = {
  ArrowUp: { x: 0, y: -1 }, KeyW: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 }, KeyS: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 }, KeyA: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 }, KeyD: { x: 1, y: 0 },
};

export function createInput(canvas, handlers) {
  const held = new Set();
  const state = { x: 0, y: 0, touchDir: null };

  const refresh = () => {
    let x = 0;
    let y = 0;
    for (const code of held) {
      x += KEY_DIRS[code].x;
      y += KEY_DIRS[code].y;
    }
    if (state.touchDir) { x = state.touchDir.x; y = state.touchDir.y; }
    state.x = Math.max(-1, Math.min(1, x));
    state.y = Math.max(-1, Math.min(1, y));
  };

  window.addEventListener('keydown', (event) => {
    if (KEY_DIRS[event.code]) {
      held.add(event.code);
      refresh();
      event.preventDefault();
      handlers.onAnyKey?.();
      return;
    }
    if (event.repeat) return;
    if (event.code === 'KeyE') handlers.onBlast?.();
    else if (event.code === 'Space') { handlers.onCompass?.(); event.preventDefault(); }
    else if (event.code === 'KeyP' || event.code === 'Escape') handlers.onPause?.();
    else if (event.code === 'KeyM') handlers.onMute?.();
    else if (event.code === 'KeyR') handlers.onRestart?.();
    else if (event.code === 'Enter') handlers.onConfirm?.();
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
    refresh();
  });
  window.addEventListener('blur', () => { held.clear(); state.touchDir = null; refresh(); });

  // Pointer: a click/tap on the maze walks there; a drag steers like a stick.
  let dragStart = null;
  const toView = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };
  canvas.addEventListener('pointerdown', (event) => {
    dragStart = toView(event);
    canvas.setPointerCapture?.(event.pointerId);
    handlers.onPointerDown?.(dragStart);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!dragStart) return;
    const now = toView(event);
    const dx = now.x - dragStart.x;
    const dy = now.y - dragStart.y;
    if (Math.hypot(dx, dy) > 26) {
      state.touchDir = Math.abs(dx) > Math.abs(dy)
        ? { x: Math.sign(dx), y: 0 }
        : { x: 0, y: Math.sign(dy) };
      refresh();
    }
  });
  const endPointer = (event) => {
    if (!dragStart) return;
    const now = toView(event);
    const wasDrag = Math.hypot(now.x - dragStart.x, now.y - dragStart.y) > 26;
    dragStart = null;
    state.touchDir = null;
    refresh();
    if (!wasDrag) handlers.onTap?.(now);
  };
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', () => {
    dragStart = null;
    state.touchDir = null;
    refresh();
  });

  return state;
}
