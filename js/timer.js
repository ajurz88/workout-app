let overlay, timeEl, labelEl, dismissBtn, addBtn;
let intervalId = null;
let endAt = 0; // epoch ms when the current rest ends
let audioCtx = null;

// The timer is driven by the wall clock, not by counting ticks: iOS pauses
// a backgrounded web app completely, so ticks stop while you're in another
// app. Storing the end time (also in localStorage, so it survives the app
// being closed) means the countdown is correct the moment you come back.
const STORAGE_KEY = 'workout-tracker-rest-timer-v1';
// If you come back to a rest that ended within this window, still show
// "Rest done" so you know; older ones are just cleared.
const STALE_AFTER_MS = 10 * 60 * 1000;

export function initTimer() {
  overlay = document.getElementById('rest-timer-overlay');
  timeEl = document.getElementById('rest-timer-time');
  labelEl = document.getElementById('rest-timer-label');
  dismissBtn = document.getElementById('rest-timer-dismiss');
  addBtn = document.getElementById('rest-timer-add15');

  dismissBtn.addEventListener('click', stopRestTimer);
  addBtn.addEventListener('click', () => {
    // After the rest has ended, +15s restarts from now rather than from the
    // (already past) end time.
    endAt = Math.max(endAt, Date.now()) + 15000;
    if (!intervalId) {
      labelEl.textContent = loadStored()?.label || 'Rest';
      overlay.classList.remove('flash');
      intervalId = setInterval(tick, 250);
    }
    persist(labelEl.textContent);
    render();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && intervalId) tick();
  });

  restoreFromStorage();
}

export function startRestTimer(seconds, label) {
  if (!seconds || seconds <= 0) return;
  stopRestTimer();

  // iOS only allows audio to play if the AudioContext was created/resumed
  // directly inside a user-gesture handler (this tap). Doing that here means
  // the beep at timeout — which fires from a setInterval, not a gesture —
  // is actually allowed to play.
  unlockAudio();

  run(Date.now() + seconds * 1000, label || 'Rest');
  persist(label || 'Rest');
}

export function stopRestTimer() {
  if (intervalId) {
    clearInterval(intervalId);
    intervalId = null;
  }
  clearStored();
  overlay.classList.remove('visible');
  overlay.classList.remove('flash');
}

function run(end, label) {
  endAt = end;
  labelEl.textContent = label;
  overlay.classList.add('visible');
  render();
  // Ticks more often than once a second so the display never skips a second
  // when a tick lands late.
  intervalId = setInterval(tick, 250);
}

function tick() {
  if (remainingSeconds() <= 0) {
    render();
    onTimerDone();
    return;
  }
  render();
}

function remainingSeconds() {
  return Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
}

function render() {
  const remaining = remainingSeconds();
  const m = Math.floor(remaining / 60);
  const s = remaining % 60;
  timeEl.textContent = `${m}:${String(s).padStart(2, '0')}`;
}

function onTimerDone() {
  clearInterval(intervalId);
  intervalId = null;
  labelEl.textContent = 'Rest done';
  // If the rest ran out while the app was in the background, the beep can't
  // play then (iOS suspends the page) — it plays now, on return, if audio
  // was unlocked; the flash shows either way.
  playBeep();
  flashOverlay();
  if (navigator.vibrate) navigator.vibrate([300, 100, 300]);
}

function restoreFromStorage() {
  const stored = loadStored();
  if (!stored) return;
  if (stored.endAt > Date.now()) {
    run(stored.endAt, stored.label);
  } else if (Date.now() - stored.endAt < STALE_AFTER_MS) {
    endAt = stored.endAt;
    overlay.classList.add('visible');
    render();
    labelEl.textContent = 'Rest done';
    flashOverlay();
  } else {
    clearStored();
  }
}

function persist(label) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ endAt, label }));
  } catch (e) {
    // Storage unavailable — the timer still works while the app is open.
  }
}

function loadStored() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY));
  } catch (e) {
    return null;
  }
}

function clearStored() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (e) {
    // ignore
  }
}

function flashOverlay() {
  overlay.classList.remove('flash');
  // Force a reflow so re-adding the class restarts the animation even if
  // the timer is started again quickly after the last flash.
  void overlay.offsetWidth;
  overlay.classList.add('flash');
}

function unlockAudio() {
  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    // Play an inaudible blip immediately, inside this tap's gesture. Calling
    // resume() alone doesn't reliably unlock playback on every iOS version —
    // actually starting a sound (even silent) is the more reliable unlock.
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    gain.gain.value = 0.0001;
    osc.connect(gain).connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.05);
  } catch (e) {
    // Web Audio unavailable — the beep just won't play.
  }
}

function playBeep() {
  if (!audioCtx) return;
  try {
    const playTone = (delay) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.3, audioCtx.currentTime + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + delay + 0.4);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(audioCtx.currentTime + delay);
      osc.stop(audioCtx.currentTime + delay + 0.4);
    };
    playTone(0);
    playTone(0.5);
  } catch (e) {
    // Web Audio unavailable — silently skip the beep.
  }
}
