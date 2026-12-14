import { DAYS, getExercisesForDay, getLastLoggedSets, getMostRecentSession, groupIntoBlocks, saveSession } from './db.js';
import { startRestTimer } from './timer.js';
import { openExerciseHistory } from './exerciseHistory.js';
import { openGymBarcode } from './gymBarcode.js';
import { formatElapsed, getWorkoutTimer, renderWorkoutTimer, startWorkoutTimer, stopWorkoutTimer } from './workoutTimer.js';

const root = () => document.getElementById('view-today');
const DRAFT_KEY = 'workout-tracker-draft-v1';

let currentDay = null;
let exercises = [];
let lastLogged = {}; // exerciseId -> { date, sets } | null

// Per-day in-memory + persisted state: { logs: {exId: [{weight,reps},...]}, notes: {exId: string}, date }
let dayState = {};

export async function renderToday() {
  const container = root();
  container.innerHTML = `
    <h1 class="view-title">Today</h1>
    <div id="workout-timer-bar" class="workout-timer-bar"></div>
    <button id="gym-checkin-btn" class="secondary-btn">🎫 Gym Check-In</button>
    <div class="day-picker">
      ${DAYS.map((d) => `<button class="day-btn" data-day="${d}"><span class="day-btn-next">Next</span>${d}</button>`).join('')}
    </div>
    <div id="today-log"></div>
  `;

  document.getElementById('gym-checkin-btn').addEventListener('click', openGymBarcode);
  renderWorkoutTimer();

  container.querySelectorAll('.day-btn').forEach((btn) => {
    btn.addEventListener('click', () => selectDay(btn.dataset.day));
  });

  if (currentDay) {
    highlightDay(currentDay);
    await selectDay(currentDay);
  }

  highlightSuggestedDay();
}

async function highlightSuggestedDay() {
  let suggestedDay = DAYS[0];
  try {
    const lastSession = await getMostRecentSession();
    if (lastSession) {
      const idx = DAYS.indexOf(lastSession.day);
      suggestedDay = DAYS[(idx + 1) % DAYS.length];
    }
  } catch (e) {
    return; // no suggestion if we can't determine it — not critical
  }

  root()
    .querySelectorAll('.day-btn')
    .forEach((b) => b.classList.toggle('suggested', b.dataset.day === suggestedDay));
}

function highlightDay(day) {
  root()
    .querySelectorAll('.day-btn')
    .forEach((b) => b.classList.toggle('active', b.dataset.day === day));
}

async function selectDay(day) {
  currentDay = day;
  highlightDay(day);

  const logEl = document.getElementById('today-log');
  logEl.innerHTML = '<p class="muted">Loading...</p>';

  try {
    exercises = await getExercisesForDay(day);
  } catch (e) {
    logEl.innerHTML = `<p class="error">Could not load exercises: ${e.message}</p>`;
    return;
  }

  if (exercises.length === 0) {
    logEl.innerHTML = '<p class="muted">No exercises set up for this day yet. Add some in Manage.</p>';
    return;
  }

  const alreadyInMemory = !!dayState[day];
  const draft = loadDraft()[day];
  const restoredFromDraft = !alreadyInMemory && !!draft;

  if (!dayState[day]) {
    dayState[day] = draft || { logs: {}, notes: {}, date: todayISO() };
  }
  const state = dayState[day];
  if (!state.date) state.date = todayISO();

  lastLogged = {};
  try {
    const results = await Promise.all(
      exercises.map((ex) => getLastLoggedSets(ex.name).catch(() => null))
    );
    exercises.forEach((ex, i) => {
      lastLogged[ex.id] = results[i];
    });
  } catch (e) {
    // Non-fatal — logging still works without "last time" reference data.
  }

  // New rows start with last session's weight for the same set, so you only
  // type reps (or adjust the weight). Reps stay empty, and a set is only
  // saved once it has reps, so pre-filled sets you skip aren't logged.
  // Rows restored from a draft keep whatever you had typed.
  exercises.forEach((ex) => {
    if (!state.logs[ex.id]) {
      state.logs[ex.id] = Array.from({ length: ex.target_sets }, (_, i) => ({
        weight: prefillWeight(lastLogged[ex.id], i),
        reps: '',
      }));
    }
    if (state.notes[ex.id] === undefined) state.notes[ex.id] = '';
  });

  logEl.innerHTML = `
    ${restoredFromDraft ? '<p class="muted draft-restored">Draft restored from earlier.</p>' : ''}
    ${groupIntoBlocks(exercises).map(renderBlock).join('')}
    <div class="save-session-bar">
      <input type="date" id="session-date" value="${state.date}" />
      <button id="save-session-btn" class="primary-btn">Save Session</button>
      <button id="clear-draft-btn" class="secondary-btn">Clear Draft</button>
    </div>
  `;

  wireExerciseInputs();
  exercises.forEach((ex) => updateActiveHighlight(ex.id));

  document.getElementById('session-date').addEventListener('change', (e) => {
    state.date = e.target.value;
    persistDraft();
  });
  document.getElementById('save-session-btn').addEventListener('click', handleSave);
  document.getElementById('clear-draft-btn').addEventListener('click', handleClearDraft);
}

// A block is one exercise, or a superset of exercises done back-to-back.
// In a superset the rest timer only appears on the set that ends a round:
// the last exercise in the group that has a set at that position (so if
// the second exercise has fewer sets, the first one's extra sets keep it).
function renderBlock(block) {
  if (!block.superset) {
    const { item, label } = block.members[0];
    return renderExerciseCard(item, label, () => true, false);
  }

  const setCounts = block.members.map((m) => dayState[currentDay].logs[m.item.id].length);
  const cards = block.members
    .map(({ item, label }, mi) =>
      renderExerciseCard(item, label, (setIdx) => !setCounts.slice(mi + 1).some((n) => n > setIdx), true)
    )
    .join('');
  const lastEx = block.members[block.members.length - 1].item;
  const names = block.members.map((m) => m.label).join(' + ');

  return `
    <div class="superset-group">
      <div class="superset-header">
        <span class="superset-badge">Superset ${names}</span>
        <span class="superset-rest">rest ${lastEx.rest_label} after each round</span>
      </div>
      ${cards}
    </div>
  `;
}

function renderExerciseCard(ex, label, showRestForSet, inSuperset) {
  const state = dayState[currentDay];
  const last = lastLogged[ex.id];

  const rows = state.logs[ex.id]
    .map((set, i) => {
      const lastSet = last && last.sets.find((s) => s.set_number === i + 1);
      const lastLabel = lastSet ? `${lastSet.weight}×${lastSet.reps}` : '—';
      return `
      <div class="set-row" data-exercise="${ex.id}" data-set="${i}">
        <span class="set-number">${i + 1}</span>
        <span class="last-set-value">${lastLabel}</span>
        <input type="number" inputmode="decimal" class="weight-input" placeholder="kg" value="${set.weight}" />
        <input type="number" inputmode="numeric" class="reps-input" placeholder="reps" value="${set.reps}" />
        ${
          showRestForSet(i)
            ? '<button class="rest-btn" title="Start rest timer">⏱</button>'
            : '<span class="rest-btn-placeholder" title="Go straight to the next exercise">→</span>'
        }
      </div>`;
    })
    .join('');

  return `
    <div class="exercise-card">
      <div class="exercise-header">
        <div class="exercise-header-top">
          <span class="exercise-name"><span class="exercise-label">${label}</span>${ex.name}</span>
          <button class="history-btn" data-exercise-id="${ex.id}" data-exercise-name="${ex.name}" title="View history">📈 History</button>
        </div>
        <span class="exercise-target">${ex.sets_label} × ${ex.reps_label}${
          inSuperset ? '' : ` · rest ${ex.rest_label}`
        }</span>
        ${ex.cue ? `<span class="exercise-cue">${ex.cue}</span>` : ''}
      </div>
      ${rows}
      <textarea class="exercise-note" data-exercise="${ex.id}" placeholder="Notes (optional)">${state.notes[ex.id]}</textarea>
    </div>
  `;
}

function wireExerciseInputs() {
  const logEl = document.getElementById('today-log');
  const state = dayState[currentDay];

  logEl.querySelectorAll('.set-row').forEach((row) => {
    const exId = row.dataset.exercise;
    const setIdx = Number(row.dataset.set);
    const weightInput = row.querySelector('.weight-input');
    const repsInput = row.querySelector('.reps-input');
    const restBtn = row.querySelector('.rest-btn');

    weightInput.addEventListener('input', () => {
      startWorkoutTimer(currentDay); // no-op if already running
      state.logs[exId][setIdx].weight = weightInput.value;
      persistDraft();
      updateActiveHighlight(exId);
    });
    repsInput.addEventListener('input', () => {
      startWorkoutTimer(currentDay);
      state.logs[exId][setIdx].reps = repsInput.value;
      persistDraft();
      updateActiveHighlight(exId);
    });
    restBtn?.addEventListener('click', () => {
      const ex = exercises.find((e) => e.id === exId);
      startRestTimer(ex.rest_seconds, ex.name);
    });
  });

  logEl.querySelectorAll('.exercise-note').forEach((textarea) => {
    textarea.addEventListener('input', () => {
      state.notes[textarea.dataset.exercise] = textarea.value;
      persistDraft();
    });
  });

  logEl.querySelectorAll('.history-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      openExerciseHistory(btn.dataset.exerciseName);
    });
  });
}

// Weight from the same set number last time; if last time had fewer sets,
// the weight of its final set.
function prefillWeight(last, setIdx) {
  if (!last || !last.sets || last.sets.length === 0) return '';
  const same = last.sets.find((st) => st.set_number === setIdx + 1);
  const weight = same ? same.weight : last.sets[last.sets.length - 1].weight;
  return weight === null || weight === undefined ? '' : String(weight);
}

function updateActiveHighlight(exId) {
  const logEl = document.getElementById('today-log');
  const rows = logEl.querySelectorAll(`.set-row[data-exercise="${exId}"]`);
  let currentFound = false;
  rows.forEach((row) => {
    const setIdx = Number(row.dataset.set);
    const set = dayState[currentDay].logs[exId][setIdx];
    const complete = set.weight !== '' && set.reps !== '';
    const isCurrent = !complete && !currentFound;
    if (isCurrent) currentFound = true;
    row.classList.toggle('current', isCurrent);
  });
}

async function handleSave() {
  const state = dayState[currentDay];
  const sessionDate = state.date || todayISO();

  const sets = [];
  exercises.forEach((ex) => {
    state.logs[ex.id].forEach((set, i) => {
      const weight = parseFloat(set.weight);
      const reps = parseInt(set.reps, 10);
      if (!Number.isNaN(weight) && !Number.isNaN(reps)) {
        sets.push({ exerciseId: ex.id, exerciseName: ex.name, setNumber: i + 1, weight, reps });
      }
    });
  });

  // Comments are saved even for exercises with no sets logged (e.g. one
  // skipped because of a sore shoulder), so a session only needs one or
  // the other to be worth saving.
  const notes = exercises
    .filter((ex) => state.notes[ex.id] && state.notes[ex.id].trim() !== '')
    .map((ex) => ({ exerciseId: ex.id, exerciseName: ex.name, note: state.notes[ex.id].trim() }));

  if (sets.length === 0 && notes.length === 0) {
    alert('Log at least one set or comment before saving.');
    return;
  }

  const btn = document.getElementById('save-session-btn');
  btn.disabled = true;
  btn.textContent = 'Saving...';

  // Only a timer started for this day counts towards this session.
  const timer = getWorkoutTimer();
  const timerForThisDay = timer && (!timer.day || timer.day === currentDay) ? timer : null;
  const durationMs = timerForThisDay ? Date.now() - timerForThisDay.startedAt : null;
  const durationSeconds = durationMs ? Math.round(durationMs / 1000) : null;

  try {
    await saveSession(currentDay, sessionDate, sets, notes, durationSeconds);
    delete dayState[currentDay];
    clearDraft(currentDay);
    if (timerForThisDay) stopWorkoutTimer();
    alert(durationMs ? `Session saved. Workout time: ${formatElapsed(durationMs)}` : 'Session saved.');
    await selectDay(currentDay);
  } catch (e) {
    alert(`Could not save session: ${e.message}`);
    btn.disabled = false;
    btn.textContent = 'Save Session';
  }
}

function handleClearDraft() {
  if (!confirm('Clear all unsaved entries for this day?')) return;
  delete dayState[currentDay];
  clearDraft(currentDay);
  if (getWorkoutTimer()?.day === currentDay) stopWorkoutTimer();
  selectDay(currentDay);
}

// ---------------------------------------------------------------------------
// draft persistence (localStorage)
// ---------------------------------------------------------------------------
function loadDraft() {
  try {
    return JSON.parse(localStorage.getItem(DRAFT_KEY)) || {};
  } catch (e) {
    return {};
  }
}

function persistDraft() {
  if (!currentDay) return;
  const all = loadDraft();
  all[currentDay] = dayState[currentDay];
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(all));
  } catch (e) {
    // Storage unavailable/full — draft just won't persist across reloads.
  }
}

function clearDraft(day) {
  const all = loadDraft();
  delete all[day];
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(all));
  } catch (e) {
    // ignore
  }
}

function todayISO() {
  const d = new Date();
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10);
}
