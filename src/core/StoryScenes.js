import { storyLines } from '../../shared/story/runtime.js';
/**
 * @file StoryScenes.js
 * @description In-run story: who says what, and when, during a Story level. Pure data plus two small
 * builders (no DOM), so StoryDirector and the tests can use it without a browser.
 *
 * A level has up to six "beats". Each beat is a short list of lines spoken one after another:
 *   intro          the level starts
 *   mid            half of the ordinary ghosts have appeared
 *   bossSpawn      the boss walks in
 *   bossHurtFirst  the boss loses its first life
 *   bossHurtLast   the boss is down to its last life
 *   bossDefeat     the boss is purified (the memory shard itself is shown on the upgrade screen)
 *
 * A line is { who, text } or { who, quote } where `quote` names a field of the level's LEVEL_CONFIGS entry
 * (the quotes shown in the story review screen live there, so they are written once). `once: true` marks lines
 * that are skipped on replays, i.e. once the level's memory shard is already in the journal.
 */

import { LEVEL_CONFIGS, ACADEMY_CHARACTERS } from './Constants.js';

/** Beat names, in the order they can happen in a level */
export const BEATS = ['intro', 'mid', 'bossSpawn', 'bossHurtFirst', 'bossHurtLast', 'bossDefeat'];

const BOSS_IDS = { 1: 'boss_librarian', 2: 'boss_chef', 3: 'boss_planetarium', 4: 'boss_coach', 5: 'boss_master' };

/** Speakers that do not depend on the level */
export const SPEAKERS = {
  momo: { name: 'Momo', role: 'Pháp Sư Mèo Đen', avatar: '🐱', color: '#c084fc', characterId: 'momo' },
  barnaby: { name: 'Viện Trưởng Barnaby', role: 'Đại Pháp Sư Cú Già', avatar: '🦉', color: '#60a5fa', characterId: 'barnaby' },
  oliver: { name: 'Oliver Cam Cam', role: 'Dược Sĩ Bánh Quy', avatar: '🐱', color: '#fb923c', characterId: 'oliver' },
  luna: { name: 'Luna Bạch Miêu', role: 'Chiêm Tinh Học Giả', avatar: '🐱', color: '#38bdf8', characterId: 'luna' },
  nyx: { name: 'Nyx Tam Thể', role: 'Đạo Tặc Tốc Độ', avatar: '🐱', color: '#34d399', characterId: 'nyx' },
  allies: { name: 'Liên Minh Mèo Phép Thuật', role: 'Momo & Những Người Bạn', avatar: '🐾', color: '#f43f5e', characterId: null },
  grimoire: { name: 'Cổ Thư Nhật Thực', role: 'Tiếng Thì Thầm', avatar: '📖', color: '#fbbf24', characterId: null },
  umbra: { name: 'Lord Umbra', role: 'Bóng Hộ Vệ', avatar: '👑', color: '#f43f5e', characterId: 'boss_master' }
};

/**
 * Story scenes by level. 'boss' is the level's boss while hostile, 'freed' the same boss once purified.
 */
export const STORY_SCENES = {
  1: {
    intro: [
      { who: 'barnaby', quote: 'storyIntroQuote' },
      { who: 'momo', once: true, text: 'Oliver nhớ lại rồi. Con sẽ đưa những người khác trở về nữa. Từng nét một.' },
      { who: 'grimoire', once: true, text: '…trang cuối… đừng để họ… xóa lần nữa…' }
    ],
    mid: [
      { who: 'barnaby', once: true, text: 'Trang giấy này có hai dấu chân… một hiệp sĩ và một học trò. Ta… không nhớ. Con hãy giữ nó.' }
    ],
    bossSpawn: [{ who: 'boss', quote: 'bossSpawnQuote' }],
    bossHurtFirst: [
      { who: 'boss', once: true, text: 'Tên ta… cháu vừa đọc tên ta? Khoan, đừng đóng sách. Ta còn nhớ một trang nữa!' }
    ],
    bossHurtLast: [],
    bossDefeat: [{ who: 'freed', quote: 'bossDefeatQuote' }]
  },
  2: {
    intro: [
      { who: 'oliver', quote: 'storyIntroQuote' },
      { who: 'momo', once: true, text: 'Bàn nào cũng phủ bụi, chỉ chiếc ghế kia có bát súp nóng. Ai vẫn đến ăn ở đây?' }
    ],
    mid: [
      { who: 'oliver', once: true, text: 'Ông ấy dọn hai bát mỗi đêm. Như tớ luôn để dành hai chiếc bánh cho cậu… Ơ, tớ vừa nhớ ra rồi!' }
    ],
    bossSpawn: [{ who: 'boss', quote: 'bossSpawnQuote' }],
    bossHurtFirst: [
      { who: 'boss', once: true, text: 'Đừng dọn chiếc bát ấy! Ngài hứa sẽ về… ta chỉ không nhớ ngài là ai nữa.' }
    ],
    bossHurtLast: [],
    bossDefeat: [{ who: 'freed', quote: 'bossDefeatQuote' }]
  },
  3: {
    intro: [
      { who: 'luna', quote: 'storyIntroQuote' },
      { who: 'luna', once: true, text: 'Chòm sao biến mất, nhưng vết kim trên bản đồ còn đây. Giữ trang này nhé, tớ sẽ tìm cách đọc lại.' }
    ],
    mid: [
      { who: 'grimoire', once: true, text: '…nếu quên đường về… hãy nhìn lên… ta đã hẹn…' }
    ],
    bossSpawn: [{ who: 'boss', quote: 'bossSpawnQuote' }],
    bossHurtFirst: [
      { who: 'boss', once: true, text: 'Không phải sao tắt… có ai đang xóa tên chòm sao! Ta phải giữ lại nét cuối này!' }
    ],
    bossHurtLast: [],
    bossDefeat: [{ who: 'freed', quote: 'bossDefeatQuote' }]
  },
  4: {
    intro: [
      { who: 'nyx', quote: 'storyIntroQuote' },
      { who: 'nyx', once: true, text: 'Nếu tớ chạy xa quá thì gọi nhé. Hôm nay tớ sẽ quay lại. Hứa đấy.' }
    ],
    mid: [
      { who: 'momo', once: true, text: 'Họ không đuổi theo mình. Họ đang chạy về một chỗ trống trong đội hình!' }
    ],
    bossSpawn: [{ who: 'boss', quote: 'bossSpawnQuote' }],
    bossHurtFirst: [
      { who: 'boss', once: true, text: 'Huy hiệu này có một chiếc lông cú nhỏ… người học trò ấy vẫn chưa đến đón thầy mình sao?' }
    ],
    bossHurtLast: [],
    bossDefeat: [{ who: 'freed', quote: 'bossDefeatQuote' }]
  },
  5: {
    intro: [
      { who: 'allies', quote: 'storyIntroQuote' },
      { who: 'momo', once: true, text: 'Thưa thầy, dấu chân nhỏ và chiếc lông cú… thầy biết người trong cuốn sách, phải không?' },
      { who: 'barnaby', once: true, text: 'Ta đã quay lưng một lần rồi. Đêm nay ta ở lại, dù sương có hóa đá cả tiếng nói.' }
    ],
    mid: [
      { who: 'momo', once: true, text: 'Vết cào trên cửa đều hướng vào trong… Umbra đang giữ thứ gì ở phía bên kia?' }
    ],
    bossSpawn: [{ who: 'boss', quote: 'bossSpawnQuote' }],
    bossHurtFirst: [
      { who: 'umbra', once: true, text: 'Ta không mang sách đi để hại các con. Ta nghe thứ bị nhốt bên trong… gọi bằng giọng của ta.' }
    ],
    bossHurtLast: [
      { who: 'barnaby', once: true, text: 'Thưa thầy… con đến muộn. Momo, hãy tách sương khỏi ngài ấy!' },
      { who: 'umbra', once: true, text: 'Cậu học trò cầm bút… con vẫn ở đây sao?' }
    ],
    bossDefeat: [{ who: 'freed', quote: 'bossDefeatQuote' }]
  }
};

/**
 * Reactions of whoever Momo brought along. Two lines per event; BARK pick rotates through them.
 * `momo` speaks to herself when no companion is equipped.
 */
export const BARKS = {
  momo: {
    combo: ['Nét vẽ đang chảy như nước! Tiếp nào!', 'Mình cảm nhận được nhịp rồi!'],
    lowHp: ['Một trái tim vẫn đủ để vẽ nét tiếp theo. Bình tĩnh nào.', 'Thở sâu nào, Momo. Từng nét một.']
  },
  oliver: {
    combo: ['Ôi chao, combo đẹp như bánh vừa ra lò!', 'Đẹp quá! Thêm nét nữa, rồi mình về ăn bánh nhé!'],
    lowHp: ['Momo! Vẽ trái tim [❤️] đi, tớ đang giữ súp ấm cho cậu!', 'Momo, tớ nhớ tên cậu! Vẽ [❤️] nào, rồi mình cùng về!']
  },
  luna: {
    combo: ['Các vì sao đang xếp thẳng hàng theo nét bút của cậu!', 'Quỹ đạo hoàn hảo, Momo!'],
    lowHp: ['Trăng máu đang lên, đừng hoảng. Ánh sao vẫn ở phía cậu.', 'Một ❤️ thôi. Hít sâu, vẽ chậm và chính xác.']
  },
  nyx: {
    combo: ['Hê, nhanh phết đấy! Suýt đuổi kịp tớ rồi!', 'Combo kìa! Tớ không trêu cậu nữa đâu… hôm nay thôi.'],
    lowHp: ['Tớ ở ngay đây, Momo. Bình tĩnh nhìn nét tiếp theo!', 'Còn một ❤️! Tớ canh chừng cho cậu đây.']
  },
  barnaby: {
    combo: ['Nét bút vững vàng. Ta rất tự hào, Momo.', 'Lòng can đảm đang hiện rõ trong từng nét vẽ.'],
    lowHp: ['Bình tĩnh, Momo. Phong ấn mạnh nhất là lòng can đảm.', 'Đừng sợ. Ta vẫn ở trong từng ấn ký của con.']
  }
};

/** @typedef {{ name: string, role: string, avatar: string, color: string, characterId: string|null }} Speaker */

/**
 * Who a line belongs to, resolved for a level.
 * @param {string} who key of SPEAKERS, or 'boss' / 'freed'
 * @param {number} level
 * @returns {Speaker}
 */
export function resolveSpeaker(who, level) {
  if (SPEAKERS[who]) return SPEAKERS[who];
  if (who === 'boss' || who === 'freed') {
    const id = BOSS_IDS[level] || 'boss_master';
    const char = ACADEMY_CHARACTERS.find(c => c.id === id);
    const cfg = LEVEL_CONFIGS[level - 1];
    return {
      name: (char && char.name) || (cfg && cfg.bossName) || 'U Linh',
      role: who === 'freed' ? '✨ Đã Được Thanh Tẩy' : 'U Linh Thống Lĩnh',
      avatar: who === 'freed' ? '🌟' : '👻',
      color: who === 'freed' ? '#34d399' : '#f43f5e',
      characterId: id
    };
  }
  return SPEAKERS.momo;
}

/** How long a line stays on screen (ms): enough to skim it mid-fight, never a wall of waiting */
export function lineDuration(text) {
  const len = (text || '').length;
  return Math.max(2800, Math.min(6000, 2200 + len * 32));
}

/**
 * The lines of one beat, with speakers resolved and quotes looked up.
 * @param {number} level Story level 1..5
 * @param {string} beat one of BEATS
 * @param {{ replay?: boolean }} [opts] replay = the level's memory shard is already owned: `once` lines are dropped
 * @returns {Array<Speaker & { who: string, text: string, ms: number }>}
 */
export function buildScene(level, beat, opts = {}) {
  const resolve = line => ({
    ...resolveSpeaker(line.who, level), ...line, ms: lineDuration(line.text),
    ...(line.choices ? { choices: line.choices.map(choice => ({...choice,resume:()=>choice.resume().map(resolve)})) } : {}),
    ...(line.resume ? {resume:()=>line.resume().map(resolve)} : {})
  });
  return storyLines(`chapter.${level}.${beat}`, opts).map(resolve);
}

/**
 * A companion's reaction to something that just happened.
 * @param {string} companionId equipped companion id ('momo' when none)
 * @param {'combo'|'lowHp'} event
 * @param {number} [count] how many times this event has already produced a bark (rotates the wording)
 * @returns {(Speaker & { who: string, text: string, ms: number })|null}
 */
export function buildBark(companionId, event, count = 0) {
  const who = BARKS[companionId] ? companionId : 'momo';
  const lines = BARKS[who][event];
  if (!lines || lines.length === 0) return null;
  const text = storyLines(`reaction.${who}.${event}.${count % lines.length}`)[0]?.text || lines[count % lines.length];
  return { ...resolveSpeaker(who, 1), who, text, ms: Math.max(2600, lineDuration(text) - 500) };
}
