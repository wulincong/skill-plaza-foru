// requestAnimationFrame that still ticks when the tab is not being painted.
//
// The self-test and eval pages are often run while the in-app browser pane is hidden or the
// app window is in the background. The browser then pauses requestAnimationFrame, and with it
// every Recharts entrance animation: a pie never draws its sectors, although nothing is wrong
// with it. Each frame here races the native callback against a short timer, so animations
// finish whether or not the tab is on screen. Only installed on the test pages.

let nativeFrameSeen = false;
const nativeRequest = window.requestAnimationFrame.bind(window);
const nativeCancel = window.cancelAnimationFrame.bind(window);
// Asked before the fallback is installed, so `nativeFrameSeen` reflects the real browser.
nativeRequest(() => {
  nativeFrameSeen = true;
});

/** Whether the browser is painting this tab (frames arrive without the timer's help). */
export function isNativeAnimationRunning() {
  return nativeFrameSeen;
}

export function installAnimationFrameFallback() {
  const timers = new Map<number, number>();

  window.requestAnimationFrame = (callback: FrameRequestCallback) => {
    let settled = false;
    const id = nativeRequest(time => {
      if (settled) return;
      settled = true;
      timers.delete(id);
      callback(time);
    });
    timers.set(
      id,
      window.setTimeout(() => {
        if (settled) return;
        settled = true;
        callback(performance.now());
      }, 33),
    );
    return id;
  };

  window.cancelAnimationFrame = (id: number) => {
    nativeCancel(id);
    const timer = timers.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timers.delete(id);
    }
  };
}
