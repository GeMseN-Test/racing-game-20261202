// Input: one job — keyboard and mouse state, nothing else. The game loop
// reads this; the game never touches window events directly.

export function makeInput() {
  const keys = new Set();
  const input = {
    keys,
    // Mouse click target (set by the page, consumed by the game loop).
    clickedButton: null,
    attach() {
      window.addEventListener('keydown', (e) => {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
          e.preventDefault();
        }
        keys.add(e.key.toLowerCase());
      });
      window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
      window.addEventListener('blur', () => keys.clear());
    },
    down(...names) {
      return names.some((n) => keys.has(n));
    },
  };
  return input;
}

// Translate raw input into one car's driving controls.
export function readDriveInput(input) {
  const up = input.down('arrowup', 'w');
  const down = input.down('arrowdown', 's');
  const left = input.down('arrowleft', 'a');
  const right = input.down('arrowright', 'd');
  return {
    throttle: up ? 1 : 0,
    brake: down ? 1 : 0,
    steer: (left ? -1 : 0) + (right ? 1 : 0),
    drift: input.down(' '),
    nitroKey: input.down('shift'),
  };
}
