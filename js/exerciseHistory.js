import { getSessionSetsForExercise, getSessionNotesForExercise } from './db.js';

export function initExerciseHistory() {
  document.getElementById('exercise-history-close').addEventListener('click', closeExerciseHistory);
}

export async function openExerciseHistory(exerciseName) {
  const overlay = document.getElementById('exercise-history-overlay');
  const titleEl = document.getElementById('exercise-history-title');
  const bodyEl = document.getElementById('exercise-history-body');

  titleEl.textContent = exerciseName;
  bodyEl.innerHTML = '<p class="muted">Loading...</p>';
  overlay.classList.add('visible');

  try {
    const [rows, notes] = await Promise.all([
      getSessionSetsForExercise(exerciseName),
      getSessionNotesForExercise(exerciseName),
    ]);
    if (rows.length === 0 && notes.length === 0) {
      bodyEl.innerHTML = '<p class="muted">No past sessions logged for this exercise yet.</p>';
      return;
    }

    // Group by session (not date) so sets and comments from the same workout
    // stay together, and a comment-only session still gets its own entry.
    const bySession = {};
    const entryFor = (sessionId, date) => {
      if (!bySession[sessionId]) bySession[sessionId] = { date, sets: [], notes: [] };
      return bySession[sessionId];
    };
    rows.forEach((r) => entryFor(r.session_id, r.sessions.session_date).sets.push(r));
    notes.forEach((n) => entryFor(n.session_id, n.sessions.session_date).notes.push(n.note));

    const entries = Object.values(bySession).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

    bodyEl.innerHTML = entries
      .map(({ date, sets, notes: sessionNotes }) => {
        sets.sort((a, b) => a.set_number - b.set_number);
        const best = sets.length > 0 ? ` <span class="muted">· best ${Math.max(...sets.map((s) => Number(s.weight)))} kg</span>` : '';
        const setsHtml =
          sets.length > 0
            ? `<div class="exercise-history-sets">${sets.map((s) => `${s.weight}×${s.reps}`).join(', ')}</div>`
            : '<div class="exercise-history-sets muted">No sets logged</div>';
        const notesHtml = sessionNotes.map((n) => `<div class="exercise-history-note">${escapeHtml(n)}</div>`).join('');
        return `
          <div class="exercise-history-session">
            <div class="exercise-history-date">${formatDate(date)}${best}</div>
            ${setsHtml}
            ${notesHtml}
          </div>`;
      })
      .join('');
  } catch (e) {
    bodyEl.innerHTML = `<p class="error">Could not load history: ${e.message}</p>`;
  }
}

function closeExerciseHistory() {
  document.getElementById('exercise-history-overlay').classList.remove('visible');
}

function formatDate(iso) {
  const d = new Date(`${iso}T00:00:00`);
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}
