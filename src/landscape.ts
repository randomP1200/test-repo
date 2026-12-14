// Phones and tablets play sideways. A web page can't turn the screen by itself, but where the
// browser allows it (Android's), the first tap goes fullscreen and locks the screen to landscape;
// anywhere else (iPhones, iPads), held upright, a "turn your phone sideways" screen covers the
// game until it's turned (#rotate in index.html).

type Lockable = ScreenOrientation & { lock?: (o: 'landscape') => Promise<void> };

const touchOnly = window.matchMedia('(hover: none) and (pointer: coarse)').matches;

/** Once per visit: if the player leaves fullscreen, that's their choice. */
let tried = false;

function goSideways(): void {
  if (tried || document.fullscreenElement || !document.documentElement.requestFullscreen) return;
  tried = true;
  document.documentElement
    .requestFullscreen({ navigationUI: 'hide' })
    .then(() => (screen.orientation as Lockable).lock?.('landscape'))
    .catch(() => {
      // Not allowed here: the turn-it-sideways screen does the asking instead.
    });
}

export function preferLandscape(): void {
  if (!touchOnly) return;
  // Fullscreen needs a tap to ask from: the end of one counts, its start doesn't.
  window.addEventListener('touchend', goSideways, { passive: true });
  window.addEventListener('pointerup', goSideways, { passive: true });
}
