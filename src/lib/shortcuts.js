// Keyboard shortcuts.
//
//   O       enter or leave overlay mode
//   Esc     leave overlay mode
//   Space   play / pause (overlay mode only, where there are no buttons)
//   R       restart (overlay mode only)
//   V       cycle the video layout: off, inset, main (overlay mode, with a video)
//   H       show the shortcut hint again (overlay mode only)
//
// Keys typed into a text field, or pressed with Ctrl/Cmd/Alt, are ignored.

const isTyping = (target) =>
  !!target &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

/**
 * The action for a keydown event, or null if it isn't a shortcut.
 * @param {{ key: string, target?: any, ctrlKey?: boolean, metaKey?: boolean, altKey?: boolean }} event
 * @param {{ overlay: boolean }} context
 * @returns {'toggleOverlay' | 'exitOverlay' | 'togglePause' | 'restart' | 'cycleOverlayVideo' | 'showHint' | null}
 */
export const shortcutFor = (event, { overlay }) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  if (isTyping(event.target)) return null;
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (key === 'o') return 'toggleOverlay';
  if (!overlay) return null;
  if (key === 'Escape') return 'exitOverlay';
  if (key === ' ') return 'togglePause';
  if (key === 'r') return 'restart';
  if (key === 'v') return 'cycleOverlayVideo';
  if (key === 'h') return 'showHint';
  return null;
};
