// Stable lesson IDs and a bounded save format; tutorial practice never changes run records.
export const TUTORIAL_LESSONS = [
  { id: 'horizontal', runes: ['horizontal'], prompt: 'Vẽ — để đánh u linh đầu tiên.' },
  { id: 'vertical', runes: ['vertical'], prompt: 'U linh mới mang |. Thử một nét dọc!' },
  { id: 'combo', runes: ['horizontal', 'vertical', 'horizontal'], prompt: 'Gỡ lần lượt — → | → — để nối combo.' },
  { id: 'caret', runes: ['caret'], prompt: 'Vẽ ∧: đi lên, rồi đi xuống trong một nét.' },
  { id: 'v_shape', runes: ['v_shape'], prompt: 'Đổi hướng: vẽ ∨ để đánh u linh này.' },
  { id: 'lightning', runes: ['lightning'], prompt: 'Hai u linh cùng mang ⚡. Vẽ Z để đánh cả hai!' },
  { id: 'heal', runes: ['heart'], prompt: 'Momo thiếu một tim. Vẽ ♥ để hồi phục.' },
  { id: 'freeze', runes: ['circle'], prompt: 'U linh đang tới! Vẽ O lên phép ❄ để đóng băng chúng.' },
  { id: 'gale', runes: ['spiral'], prompt: 'Bị vây rồi! Vẽ xoắn ốc 🌀 để đẩy u linh ra xa.' }
];

const RUNES = ['horizontal', 'vertical', 'caret', 'v_shape', 'lightning', 'heart', 'circle', 'spiral'];
const count = n => Number.isFinite(n) ? Math.max(0, Math.min(100000, Math.floor(n))) : 0;

export function sanitizeTutorial(value = {}) {
  const status = ['new', 'in_progress', 'skipped', 'completed'].includes(value?.status) ? value.status : 'new';
  const step = Math.min(TUTORIAL_LESSONS.length, count(value?.step));
  const data = { version: 1, status: status === 'completed' && step < TUTORIAL_LESSONS.length ? 'in_progress' : status,
    step, profiles: {} };
  for (const rune of RUNES) {
    const p = value?.profiles?.[rune];
    if (!p || typeof p !== 'object') continue;
    const attempts = count(p.attempts);
    data.profiles[rune] = { attempts, successes: Math.min(attempts, count(p.successes)),
      failStreak: Math.min(attempts, count(p.failStreak)),
      responseSeconds: Number.isFinite(p.responseSeconds) ? Math.max(0, Math.min(60, p.responseSeconds)) : 0 };
  }
  return data;
}

export function tutorialHintLevel(profile = {}, idleSeconds = 0) {
  // A slower learner gets more thinking time; experienced players see fewer prompts.
  const patience = Math.max(8, Math.min(18, (profile.responseSeconds || 4) * 2));
  const failures = profile.failStreak || 0;
  return failures >= 4 || idleSeconds >= patience * 3 ? 3
    : failures >= 2 || idleSeconds >= patience * 2 ? 2
      : failures >= 1 || idleSeconds >= patience ? 1 : 0;
}
