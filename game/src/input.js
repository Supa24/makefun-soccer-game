// input.js — keyboard and mouse state for Turf Clash 5v5.
// One job: listen to the window and canvas, expose a plain state object the
// game loop reads every frame. No game logic lives here.

export function createInput(canvas) {
  const state = {
    keys: new Set(),          // currently held KeyboardEvent.code values
    pressed: new Set(),       // codes that went down this frame (edge trigger)
    mouseX: 620,              // mouse position in canvas coordinates
    mouseY: 330,
    mouseDown: false,         // left button held
    mouseClicked: false,      // left button went down this frame
    rightDown: false,
    rightReleased: false,     // right button released this frame
    anyGesture: false,        // first interaction (used to unlock audio)
  };

  function toCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    state.mouseX = (event.clientX - rect.left) * scaleX;
    state.mouseY = (event.clientY - rect.top) * scaleY;
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (!state.keys.has(event.code)) state.pressed.add(event.code);
    state.keys.add(event.code);
    state.anyGesture = true;
  });
  window.addEventListener('keyup', (event) => {
    state.keys.delete(event.code);
  });
  canvas.addEventListener('mousemove', toCanvas);
  canvas.addEventListener('mousedown', (event) => {
    state.anyGesture = true;
    toCanvas(event);
    if (event.button === 0) { state.mouseDown = true; state.mouseClicked = true; }
    if (event.button === 2) { state.rightDown = true; }
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) state.mouseDown = false;
    if (event.button === 2 && state.rightDown) { state.rightDown = false; state.rightReleased = true; }
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  // Movement vector from WASD or arrow keys, normalised to length <= 1.
  state.moveVector = function moveVector() {
    let x = 0;
    let y = 0;
    if (state.keys.has('KeyA') || state.keys.has('ArrowLeft')) x -= 1;
    if (state.keys.has('KeyD') || state.keys.has('ArrowRight')) x += 1;
    if (state.keys.has('KeyW') || state.keys.has('ArrowUp')) y -= 1;
    if (state.keys.has('KeyS') || state.keys.has('ArrowDown')) y += 1;
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    return { x, y };
  };

  state.sprinting = function sprinting() {
    return state.keys.has('ShiftLeft') || state.keys.has('ShiftRight');
  };

  // Call once at the end of every frame to clear edge-triggered flags.
  state.endFrame = function endFrame() {
    state.pressed.clear();
    state.mouseClicked = false;
    state.rightReleased = false;
  };

  return state;
}
