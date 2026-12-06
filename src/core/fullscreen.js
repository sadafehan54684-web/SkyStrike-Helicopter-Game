export function isFullscreenActive() {
  return !!(document.fullscreenElement || document.webkitFullscreenElement);
}

export async function toggleFullscreenLandscape() {
  const docEl = document.documentElement;
  try {
    if (!isFullscreenActive()) {
      if (docEl.requestFullscreen) await docEl.requestFullscreen();
      else if (docEl.webkitRequestFullscreen) await docEl.webkitRequestFullscreen();
      try {
        await screen.orientation?.lock?.('landscape');
      } catch {
        /* Orientation lock is optional outside supported mobile browsers / Android WebView */
      }
      return true;
    } else {
      if (document.exitFullscreen) await document.exitFullscreen();
      else if (document.webkitExitFullscreen) await document.webkitExitFullscreen();
      try {
        screen.orientation?.unlock?.();
      } catch {
        /* ignore */
      }
      return false;
    }
  } catch {
    return isFullscreenActive();
  }
}

export function onFullscreenChange(cb) {
  document.addEventListener('fullscreenchange', cb);
  document.addEventListener('webkitfullscreenchange', cb);
  return () => {
    document.removeEventListener('fullscreenchange', cb);
    document.removeEventListener('webkitfullscreenchange', cb);
  };
}
