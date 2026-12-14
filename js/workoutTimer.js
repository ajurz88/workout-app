// Total workout timer. Like the rest timer, it stores the start time
// (in localStorage) and computes elapsed time from the clock, so it keeps
// counting while the app is in the background, the phone is locked, or the
// app is closed and reopened.

const STORAGE_KEY = 'workout-tracker-workout-timer-v1';
let intervalId = null;
let visibilityWired = false;

export function getWorkoutTimer() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)); // { startedAt, day } | null
  } catch (e) {
    return null;
  }
}

export function startWorkoutTimer(day) {
  if (getWorkoutTimer()) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ startedAt: Date.now(), day }));
  } catch (e) {
    // Storage unavailable — nothing to keep the start time in.
  }
  renderWorkoutTimer();
}

export function stopWorkoutTimer() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (e) {
    // ignore
  }
  renderWorkoutTimer();
}

// Fills #workout-timer-bar (on Today) and keeps it ticking while shown.
export function renderWorkoutTimer() {
  const bar = document.getElementById('workout-timer-bar');
  if (intervalId) {
    clearInterval(intervalId);
    intervalId = null;
  }
  if (!bar) return;

  if (!visibilityWired) {
    visibilityWired = true;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') updateTime();
    });
  }

  const timer = getWorkoutTimer();
  if (!timer) {
    bar.classList.remove('running');
    bar.innerHTML = `
      <span class="workout-timer-label">Workout timer</span>
      <span class="workout-timer-time">0:00</span>
      <button id="workout-timer-start" class="secondary-btn workout-timer-btn">Start</button>`;
    document.getElementById('workout-timer-start').addEventListener('click', () => {
      const activeDay = document.querySelector('.day-btn.active')?.dataset.day || null;
      startWorkoutTimer(activeDay);
    });
    return;
  }

  bar.classList.add('running');
  bar.innerHTML = `
    <span class="workout-timer-label">${timer.day ? `${timer.day} · ` : ''}Workout</span>
    <span class="workout-timer-time" id="workout-timer-time"></span>
    <button id="workout-timer-stop" class="secondary-btn workout-timer-btn">Reset</button>`;
  document.getElementById('workout-timer-stop').addEventListener('click', () => {
    if (confirm('Reset the workout timer?')) stopWorkoutTimer();
  });
  updateTime();
  intervalId = setInterval(updateTime, 500);
}

export function formatElapsed(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

function updateTime() {
  const el = document.getElementById('workout-timer-time');
  const timer = getWorkoutTimer();
  if (!el || !timer) return;
  el.textContent = formatElapsed(Date.now() - timer.startedAt);
}
