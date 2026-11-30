/**
 * @file Constants.js
 * @description Centralized game constants, runes, audio keys, story cutscenes, and 5-level configuration
 * based on Google Doodle Halloween 2016 (Magic Cat Academy).
 */

export const GAME_STATES = {
  MENU: 'MENU',
  STORY: 'STORY',
  PLAYING: 'PLAYING',
  PAUSE: 'PAUSE',
  GAMEOVER: 'GAMEOVER',
  VICTORY: 'VICTORY',
  PRACTICE: 'PRACTICE'
};

export const RUNES = {
  horizontal: {
    id: 'horizontal',
    symbol: '—',
    name: 'Arcane Slash',
    color: '#fbbf24',
    glow: '#f59e0b',
    lightColor: '#fef3c7',
    baseScore: 100,
    description: 'Chém ngang dũng mãnh'
  },
  vertical: {
    id: 'vertical',
    symbol: '|',
    name: 'Piercing Bolt',
    color: '#38bdf8',
    glow: '#0284c7',
    lightColor: '#e0f2fe',
    baseScore: 100,
    description: 'Tia đạn xuyên thấu'
  },
  caret: {
    id: 'caret',
    symbol: '∧',
    name: 'Apex Inversion',
    color: '#f97316',
    glow: '#ea580c',
    lightColor: '#ffedd5',
    baseScore: 150,
    description: 'Đỉnh núi ma thuật'
  },
  v_shape: {
    id: 'v_shape',
    symbol: '∨',
    name: 'Abyss Inversion',
    color: '#c084fc',
    glow: '#9333ea',
    lightColor: '#f3e8ff',
    baseScore: 150,
    description: 'Vực sâu trọng lực'
  },
  lightning: {
    id: 'lightning',
    symbol: '⚡',
    name: 'Overload Chain',
    color: '#34d399',
    glow: '#059669',
    lightColor: '#d1fae5',
    baseScore: 300,
    description: 'Tia sét hủy diệt'
  },
  heart: {
    id: 'heart',
    symbol: '❤️',
    name: 'Purifying Heart',
    color: '#f43f5e',
    glow: '#e11d48',
    lightColor: '#ffe4e6',
    baseScore: 200,
    description: 'Hồi phục sinh mệnh'
  },
  circle: {
    id: 'circle',
    symbol: '❄️',
    name: 'Frost Nova',
    color: '#38bdf8',
    glow: '#0284c7',
    lightColor: '#e0f2fe',
    baseScore: 250,
    description: 'Đóng băng ngưng đọng tất cả u linh (khi có U Linh Băng Giá)'
  },
  spiral: {
    id: 'spiral',
    symbol: '🌀',
    name: 'Gale Shockwave',
    color: '#34d399',
    glow: '#059669',
    lightColor: '#d1fae5',
    baseScore: 250,
    description: 'Đẩy lùi u linh ra xa (khi có U Linh Cuồng Phong)'
  }
};

export const ENEMY_TYPES = {
  REGULAR: {
    type: 'REGULAR',
    name: 'U Linh Thường',
    baseSpeed: 68,
    minSymbols: 1,
    maxSymbols: 4,
    radius: 28,
    color: '#e0e7ff',
    glowColor: '#818cf8',
    score: 100
  },
  FREEZE: {
    type: 'FREEZE',
    name: 'U Linh Băng Giá',
    baseSpeed: 45,
    minSymbols: 1,
    maxSymbols: 1,
    radius: 27,
    color: '#bae6fd',
    glowColor: '#38bdf8',
    score: 300
  },
  BLAST: {
    type: 'BLAST',
    name: 'U Linh Cuồng Phong',
    baseSpeed: 48,
    minSymbols: 1,
    maxSymbols: 1,
    radius: 27,
    color: '#a7f3d0',
    glowColor: '#10b981',
    score: 300
  },
  SPEEDSTER: {
    type: 'SPEEDSTER',
    name: 'Bóng Ma Tốc Độ',
    baseSpeed: 110,
    minSymbols: 1,
    maxSymbols: 3,
    radius: 20,
    color: '#f472b6',
    glowColor: '#ec4899',
    score: 250
  },
  ARMORED: {
    type: 'ARMORED',
    name: 'Hắc Giáp Tướng Quân',
    baseSpeed: 42,
    minSymbols: 3,
    maxSymbols: 6,
    radius: 40,
    color: '#a78bfa',
    glowColor: '#7c3aed',
    score: 500
  },
  // Generic Boss fallback
  BOSS: {
    type: 'BOSS',
    name: 'Chúa Tể U Linh',
    baseSpeed: 30,
    minSymbols: 5,
    maxSymbols: 7,
    radius: 54,
    color: '#f43f5e',
    glowColor: '#be123c',
    score: 1500
  },
  // Level-specific Boss Archetypes matching Google Doodle 2016
  BOSS_LIBRARIAN: {
    type: 'BOSS_LIBRARIAN',
    isBoss: true,
    name: 'Bóng Ma Thủ Thư',
    enName: 'Librarian Ghost',
    baseSpeed: 28,
    radius: 50,
    color: '#93c5fd',
    glowColor: '#3b82f6',
    score: 1000
  },
  BOSS_CHEF: {
    type: 'BOSS_CHEF',
    isBoss: true,
    name: 'Bóng Ma Đầu Bếp',
    enName: 'Chef Ghost',
    baseSpeed: 30,
    radius: 52,
    color: '#fdba74',
    glowColor: '#f97316',
    score: 1200
  },
  BOSS_PLANETARIUM: {
    type: 'BOSS_PLANETARIUM',
    isBoss: true,
    name: 'Bóng Ma Thiên Văn',
    enName: 'Astronomy Ghost',
    baseSpeed: 30,
    radius: 52,
    color: '#c084fc',
    glowColor: '#9333ea',
    score: 1500
  },
  BOSS_COACH: {
    type: 'BOSS_COACH',
    isBoss: true,
    name: 'Bóng Ma Huấn Luyện Viên',
    enName: 'Coach Ghost',
    baseSpeed: 34,
    radius: 54,
    color: '#6ee7b7',
    glowColor: '#10b981',
    score: 1800
  },
  BOSS_MASTER: {
    type: 'BOSS_MASTER',
    isBoss: true,
    isFinalBoss: true,
    name: 'Chúa Tể Bóng Ma',
    enName: 'Master Ghost',
    baseSpeed: 28,
    radius: 140,
    color: '#f43f5e',
    glowColor: '#e11d48',
    score: 3000
  }
};

/**
 * Game Difficulty Modes
 */
export const DIFFICULTY_LEVELS = {
  NORMAL: {
    id: 'NORMAL',
    name: 'Tiêu Chuẩn',
    badge: '🔥 TIÊU CHUẨN',
    speedMult: 1.0,
    spawnIntervalMult: 1.0,
    heartMult: 1.0,
    freezeMult: 1.0,
    blastMult: 1.0,
    squadBonus: 0,
    description: 'Thử thách cân bằng: U linh tấn công đông đảo theo bầy, tốc độ vừa phải dễ vẽ.'
  },
  HARDCORE: {
    id: 'HARDCORE',
    name: 'Ác Mộng',
    badge: '💀 ÁC MỘNG',
    speedMult: 1.15,
    spawnIntervalMult: 0.82,
    heartMult: 0.80,
    freezeMult: 0.85,
    blastMult: 0.85,
    squadBonus: 1,
    description: 'Ác mộng: Bầy ma đông đúc, ra liên tục nhiều con, ấn ký dài và hiểm!'
  },
  INFERNO: {
    id: 'INFERNO',
    name: 'Địa Ngục',
    badge: '⚡ ĐỊA NGỤC',
    speedMult: 1.30,
    spawnIntervalMult: 0.68,
    heartMult: 0.65,
    freezeMult: 0.75,
    blastMult: 0.75,
    squadBonus: 2,
    description: 'Thử thách cực hạn: Bão u linh 4-6 con ập vào 4 phía, ấn ký đa dạng!'
  }
};

/**
 * 5 Progressive Stages directly modeled after Google Doodle Halloween 2016:
 * Level 1: The Library (Thư viện)
 * Level 2: The Cafeteria (Phòng ăn / Nhà bếp)
 * Level 3: The Classroom (Lớp học / Phòng Thiên văn)
 * Level 4: The Gymnasium (Phòng thể dục)
 * Level 5: The Rooftop (Sân thượng lâu đài - Final Boss)
 */
export const LEVEL_CONFIGS = [
  {
    level: 1,
    id: 'library',
    name: 'Thư Viện Cổ Kính',
    enName: 'The Library',
    tagline: 'Màn đêm buông xuống thư viện học viện...',
    description: 'Nơi khởi nguồn tai họa! U linh tràn ngập các kệ sách cổ.',
    themeColor: '#3b82f6',
    ambientColor: '#1e1b4b',
    totalMinions: 12,
    baseSpawnInterval: 1.75,
    speedMultiplier: 0.85,
    allowedRunes: ['horizontal', 'vertical'],
    hasSpeedster: false,
    hasArmored: false,
    bossType: 'BOSS_LIBRARIAN',
    bossName: 'Bóng Ma Thủ Thư (Madame Libraria)',
    bossLives: 3,
    bossPhases: [
      ['horizontal', 'vertical'],
      ['vertical', 'horizontal', 'vertical'],
      ['horizontal', 'vertical', 'horizontal', 'vertical']
    ],
    bossSymbols: ['horizontal', 'vertical', 'horizontal', 'vertical'],
    companion: {
      name: 'Viện Trưởng Barnaby',
      role: 'Đại Pháp Sư Cú Già',
      icon: '🦉',
      color: '#60a5fa'
    },
    storyIntroQuote: 'Momo, sương đang xóa tên trên gáy sách! Vẽ [—] và [|] để mở đường tới Libraria. Bà ấy giữ trang sách cuối cùng.',
    bossSpawnQuote: 'Im lặng! Sách không còn tên thì không được rời khỏi đây. Cả các ngươi cũng vậy!',
    bossDefeatQuote: 'Trang này có dấu bột mì… hãy xuống Nhà Bếp! Hiệp sĩ trong tranh luôn để dành một chỗ ở bàn ăn.'
  },
  {
    level: 2,
    id: 'cafeteria',
    name: 'Nhà Ăn & Bếp Ma',
    enName: 'The Cafeteria',
    tagline: 'Vạc ma thuật sôi sùng sục...',
    description: 'Mùi hương phép thuật quái đản bốc lên từ các nồi súp ma ám.',
    themeColor: '#f97316',
    ambientColor: '#271206',
    totalMinions: 20,
    baseSpawnInterval: 1.40,
    speedMultiplier: 0.95,
    allowedRunes: ['horizontal', 'vertical', 'caret', 'v_shape'],
    hasSpeedster: true,
    hasArmored: false,
    bossType: 'BOSS_CHEF',
    bossName: 'Bóng Ma Đầu Bếp (Chef Bouillon)',
    bossLives: 3,
    bossPhases: [
      ['caret', 'v_shape', 'horizontal'],
      ['horizontal', 'caret', 'v_shape', 'vertical'],
      ['v_shape', 'caret', 'horizontal', 'vertical', 'caret']
    ],
    bossSymbols: ['caret', 'v_shape', 'horizontal', 'vertical', 'caret'],
    companion: {
      name: 'Oliver Cam Cam',
      role: 'Dược Sĩ Bánh Quy',
      icon: '🐱🥐',
      color: '#fb923c'
    },
    storyIntroQuote: 'Tớ mang súp hồi máu [❤️] đây! Dùng [∧] và [∨] mở đường nhé. Tớ còn nợ cậu một bữa bánh quy.',
    bossSpawnQuote: 'Ngồi xuống! Chừng nào chiếc ghế kia còn trống, không ai được rời bàn ăn!',
    bossDefeatQuote: 'Người ngồi ghế ấy từng nhờ Stella vẽ một chòm sao. Hãy lên Tháp Thiên Văn, trước khi bà quên mất.'
  },
  {
    level: 3,
    id: 'classroom',
    name: 'Lớp Học Phép Thuật',
    enName: 'The Classroom',
    tagline: 'Bảng phấn cổ xưa & bầu trời thiên văn...',
    description: 'Các mô hình hành tinh xoay vần và ống nghiệm phát sáng huyền bí.',
    themeColor: '#c084fc',
    ambientColor: '#1d0b36',
    totalMinions: 26,
    baseSpawnInterval: 1.15,
    speedMultiplier: 1.05,
    allowedRunes: ['horizontal', 'vertical', 'caret', 'v_shape', 'lightning'],
    hasSpeedster: true,
    hasArmored: true,
    bossType: 'BOSS_PLANETARIUM',
    bossName: 'Bóng Ma Thiên Văn (Professor Stella)',
    bossLives: 4,
    bossPhases: [
      ['v_shape', 'caret', 'lightning'],
      ['lightning', 'horizontal', 'vertical', 'caret'],
      ['caret', 'v_shape', 'lightning', 'horizontal', 'vertical'],
      ['lightning', 'vertical', 'v_shape', 'caret', 'lightning']
    ],
    bossSymbols: ['v_shape', 'caret', 'lightning', 'horizontal', 'v_shape'],
    companion: {
      name: 'Luna Bạch Miêu',
      role: 'Chiêm Tinh Học Giả',
      icon: '🐱✨',
      color: '#c084fc'
    },
    storyIntroQuote: 'Bản đồ sao đang mất nét! Dùng [⚡] phá giáp u linh. Tớ sẽ giữ lại đường tới chòm sao bị xóa.',
    bossSpawnQuote: 'Ta đã đếm đủ mọi vì sao… tại sao chỗ ấy vẫn trống? Trả bầu trời lại cho ta!',
    bossDefeatQuote: 'Chòm sao ấy là một lời hẹn. Striker giữ huy hiệu của người đã hẹn… hãy tìm ông ở Nhà Đấu.'
  },
  {
    level: 4,
    id: 'gymnasium',
    name: 'Nhà Thi Đấu Thể Thao',
    enName: 'The Gymnasium',
    tagline: 'Tiếng còi ma quái vang vọng...',
    description: 'Sàn gỗ rực lửa và những dụng cụ thể thao ma ám bay lượn.',
    themeColor: '#34d399',
    ambientColor: '#06281c',
    totalMinions: 34,
    baseSpawnInterval: 0.90,
    speedMultiplier: 1.15,
    allowedRunes: ['horizontal', 'vertical', 'caret', 'v_shape', 'lightning'],
    hasSpeedster: true,
    hasArmored: true,
    bossType: 'BOSS_COACH',
    bossName: 'Bóng Ma Huấn Luyện Viên (Coach Striker)',
    bossLives: 4,
    bossPhases: [
      ['horizontal', 'caret', 'v_shape', 'lightning'],
      ['lightning', 'vertical', 'caret', 'horizontal'],
      ['v_shape', 'lightning', 'horizontal', 'vertical', 'lightning'],
      ['lightning', 'caret', 'v_shape', 'horizontal', 'vertical', 'lightning']
    ],
    bossSymbols: ['lightning', 'horizontal', 'caret', 'vertical', 'v_shape', 'lightning'],
    companion: {
      name: 'Nyx Tam Thể',
      role: 'Đạo Tặc Tốc Độ',
      icon: '🐱⚡',
      color: '#34d399'
    },
    storyIntroQuote: 'Bám theo tớ, Momo! Vẽ dứt khoát, đừng vội. Mình còn phải lấy huy hiệu và chìa khóa lên Sân Thượng.',
    bossSpawnQuote: 'Tuýt! Đội hình còn thiếu một người. Không ai được về trước khi ta tìm thấy người ấy!',
    bossDefeatQuote: 'Huy hiệu này là của người gác tháp. Đi đi, Momo. Lần này, đừng để ai phải chờ một mình.'
  },
  {
    level: 5,
    id: 'rooftop',
    name: 'Sân Thượng Lâu Đài',
    enName: 'The Rooftop',
    tagline: 'Trận chiến định mệnh dưới trăng máu!',
    description: 'Chúa tể hắc ám đang giữ cuốn sách thần chú cổ đại trên đỉnh tháp.',
    themeColor: '#f43f5e',
    ambientColor: '#2b0713',
    totalMinions: 0, // Level 5 is directly the Colossal Boss Battle right from the start!
    baseSpawnInterval: 0.65,
    speedMultiplier: 1.25,
    allowedRunes: ['horizontal', 'vertical', 'caret', 'v_shape', 'lightning'],
    hasSpeedster: true,
    hasArmored: true,
    bossType: 'BOSS_MASTER',
    bossName: 'Chúa Tể Bóng Ma (Lord Umbra)',
    bossLives: 5,
    bossPhases: [
      ['horizontal', 'vertical', 'lightning', 'caret'],
      ['caret', 'v_shape', 'lightning', 'horizontal', 'vertical'],
      ['lightning', 'horizontal', 'vertical', 'caret', 'v_shape'],
      ['v_shape', 'caret', 'lightning', 'vertical', 'horizontal', 'lightning'],
      ['lightning', 'caret', 'v_shape', 'horizontal', 'vertical', 'lightning', 'horizontal']
    ],
    bossSymbols: ['lightning', 'horizontal', 'vertical', 'caret', 'v_shape', 'lightning', 'horizontal'],
    companion: {
      name: 'Liên Minh Mèo Phép Thuật',
      role: 'Momo & Những Người Bạn',
      icon: '🐾🌟',
      color: '#f43f5e'
    },
    storyIntroQuote: 'Oliver, Luna, Nyx và Barnaby đều ở đây! Momo, bọn mình sẽ gọi tên cậu nếu sương lại tràn tới!',
    bossSpawnQuote: 'Đừng bước thêm! Nếu ta buông cuốn sách này… thứ bên trong sẽ thoát ra!',
    bossDefeatQuote: 'Các con… vẫn nhớ nhau sao? Ta đã giữ cánh cửa ấy lâu đến mức quên cả đường về.'
  }
];

export const STORY_SLIDES = {
  INTRO: [
    {
      title: 'Oliver Vừa Quên Tên Bạn',
      enTitle: 'Oliver Just Forgot Your Name',
      text: '“Cậu… là ai nhỉ?” Oliver hỏi. Momo bật cười, rồi khựng lại: tên mình trên thẻ thư viện đang nhạt đi. Giữa Cổ Thư Nhật Thực, một cái tên khác đã bị gạch xóa từ ba trăm năm trước. Dưới vết mực, có ai đang viết: “Đừng để chuyện ấy xảy ra lần nữa.”',
      enText: '“Who… are you?” Oliver asks. Momo laughs, then freezes: her name is fading from her library card. In the Eclipse Grimoire, another name was scratched out three hundred years ago. Beneath the ink, someone is writing: “Do not let it happen again.”',
      illustration: 'library_reading',
      actionPrompt: 'Ai Đang Viết Trong Sách? ➜'
    },
    {
      title: 'Kẻ Cướp Sách Và Lời Cảnh Báo',
      enTitle: 'The Thief and the Warning',
      text: 'Trăng Máu ló qua ô kính. Một bóng hiệp sĩ xé màn đêm, ôm lấy Cổ Thư rồi biến lên đỉnh tháp. “Đừng đi theo ta!” Sương trắng tràn vào; tên sách, khuôn mặt trong tranh, cả tiếng gọi của Oliver đều nhòe đi. Barnaby hóa đá khi cố thốt ra một cái tên.',
      enText: 'The Blood Moon rises. A spectral knight bursts through the window, seizes the Grimoire and vanishes toward the tower. “Do not follow me!” White fog pours in, blurring book titles, painted faces and even Oliver’s voice. Barnaby turns to stone as he tries to speak a name.',
      illustration: 'ghost_theft',
      actionPrompt: 'Làm Sao Cứu Mọi Người? ➜'
    },
    {
      title: 'Từng Nét Vẽ, Giữ Lại Một Người',
      enTitle: 'Every Stroke Holds Someone Close',
      text: 'Momo vẽ tên Oliver lên bàn tay bạn. “Tớ là Momo. Cậu còn nợ tớ bánh quy.” Oliver chớp mắt: “Hai chiếc, đúng không?” Luna và Nyx mở đường; ý niệm của Barnaby dẫn lối. Năm nơi đã chìm trong sương. Mỗi người được cứu có thể giữ một mảnh của cái tên trong sách.',
      enText: 'Momo traces Oliver’s name on his paw. “I am Momo. You owe me cookies.” Oliver blinks. “Two, right?” Luna and Nyx clear a path while Barnaby’s thoughts guide them. Five places have fallen to the fog. Each person they save may hold a piece of the name in the book.',
      illustration: 'cat_wand_ready',
      actionPrompt: 'VẼ NÉT ĐẦU TIÊN! ⚡'
    }
  ],
  VICTORY: [
    {
      title: 'Thanh Kiếm Hạ Xuống',
      enTitle: 'The Sword Comes Down',
      text: 'Momo vẽ nét cuối. Màn sương tách khỏi Umbra; thanh kiếm rơi xuống nền đá. Cổ Thư khép lại, tiếng các bạn vang lên từ cầu thang. Hiệp sĩ nhìn những bàn tay đang níu lấy nhau: “Tốt rồi. Lần này, không ai phải ở lại một mình.” Momo chìa tay về phía ngài.',
      enText: 'Momo draws the final stroke. The fog releases Umbra and his sword falls to the stone floor. The Grimoire closes; her friends call from the stairs. The knight watches them hold one another close. “Good. This time, no one has to stay behind alone.” Momo offers him her paw.',
      illustration: 'boss_defeated'
    },
    {
      title: 'Cứu Được Ngài, Chưa Tìm Được Tên',
      enTitle: 'A Guardian Saved, a Name Still Missing',
      text: 'Cổ Thư trở về, ánh đèn khắp học viện sáng lại. “Umbra là tên màn sương đặt cho ta,” hiệp sĩ nói. “Tên trước đó… ta không tìm thấy nữa.” Dưới nét mực đen là năm ô trống. Những ký ức đã cứu được còn đó, nhưng phải giữ những Lời Hứa trong chúng mới đọc được cái tên.',
      enText: 'The Grimoire returns and the academy lights come back on. “Umbra is the name the fog gave me,” the knight says. “The one before that… I cannot find it.” Five empty spaces lie beneath the black ink. The rescued memories remain, but their pledges must be kept to read the name.',
      illustration: 'book_recovered'
    },
    {
      title: 'Chiếc Ghế Không Còn Trống',
      enTitle: 'No More Empty Chairs',
      text: 'Bouillon mang thêm một chiếc bát. Libraria mở sách, Stella kéo rèm ngắm sao, Striker thôi đếm người thiếu. Oliver dúi hai bánh quy vào tay Momo. Học viện đã được cứu. Còn một lời hẹn: mở Nhật Ký Ký Ức, giữ đủ năm Lời Hứa rồi trở lại Sân Thượng để gọi hiệp sĩ về bằng tên thật.',
      enText: 'Bouillon brings another bowl. Libraria opens a book, Stella draws the curtains for stargazing, and Striker stops counting missing teammates. Oliver hands Momo two cookies. The academy is safe. One promise remains: open the Memory Journal, keep all five pledges, then win at the Rooftop again to call the knight home by his real name.',
      illustration: 'happy_celebration'
    }
  ],
  'TRUE_ENDING': [
    {
      title: 'Một Cái Tên Không Thể Bị Xóa',
      enTitle: 'A Name the Fog Cannot Erase',
      text: 'Năm Lời Hứa sáng lên trên Cổ Thư: L, U, M, E, N. Momo khẽ gọi: “Lumen.” Sương đen cố nuốt tiếng gọi, nhưng Oliver nhắc lại, rồi Luna, Nyx và các thầy cô. Một cái tên có thể bị xóa khỏi trang giấy. Đêm nay, nó được giữ trong tiếng nói của cả học viện.',
      enText: 'Five kept pledges shine on the Grimoire: L, U, M, E, N. “Lumen,” Momo whispers. The fog tries to swallow the sound, but Oliver repeats it, then Luna, Nyx and the teachers. A name can be erased from a page. Tonight, the whole academy carries it in their voices.',
      illustration: 'name_restored'
    },
    {
      title: 'Lần Này, Người Học Trò Lên Tiếng',
      enTitle: 'This Time, the Apprentice Speaks',
      text: '“Thưa thầy Lumen…” Barnaby cất tiếng. Tượng đá rạn nứt. “Con là đứa học trò đã hứa gọi tên thầy. Mỗi lần con thử, sương lại hóa đá cổ họng. Rồi con sợ đến mức thôi thử.” Momo nắm cánh ông. Barnaby ngẩng lên: “Con xin lỗi vì đã để thầy chờ. Lần này, con sẽ gọi cùng mọi người.”',
      enText: '“Master Lumen…” Barnaby says, his stone shell cracking. “I was the apprentice who promised to call your name. Each time I tried, the fog turned my throat to stone. Then I grew too afraid to try.” Momo holds his wing. “I am sorry I kept you waiting. This time, I will call with everyone.”',
      illustration: 'barnaby_confession'
    },
    {
      title: 'Người Gác Tháp Được Về Nhà',
      enTitle: 'The Watcher Comes Home',
      text: 'Chòm sao hiệp sĩ sáng lại. Lumen đặt kiếm bên cửa, ngồi xuống chiếc ghế Bouillon đã kéo sẵn. Oliver chia đôi ổ bánh; lần đầu sau ba trăm năm, người gác tháp không ăn một mình. Momo viết tên ngài vào trang đầu Cổ Thư. Dưới đó, một dòng chữ mới hiện lên: “Có mặt.”',
      enText: 'The knight’s constellation returns. Lumen leaves his sword by the door and takes the chair Bouillon has set out. Oliver breaks a loaf in two; for the first time in three hundred years, the watcher does not eat alone. Momo writes his name on the Grimoire’s first page. Beneath it, a new word appears: “Present.”',
      illustration: 'constellation_lumen',
      actionPrompt: 'Về Kết Quả ➜'
    }
  ]
};

export const STORY_CHAPTERS = [
  {
    chapter: 1,
    level: 1,
    levelId: 'library',
    badge: 'CHƯƠNG 1 • THƯ VIỆN CỔ KÍNH',
    title: 'Trang Cuối Không Có Tên',
    enTitle: 'The Nameless Last Page',
    slideIndex: 3,
    companion: {
      name: 'Viện Trưởng Barnaby',
      role: 'Đại Pháp Sư Cú Già',
      icon: '🦉',
      color: '#60a5fa'
    },
    bossName: 'Bóng Ma Thủ Thư (Madame Libraria)',
    bossIcon: '👻📚',
    runes: 'Ngang [—] và Dọc [|]',
    text: 'Tên Oliver vừa trở lại, nhưng cả thư viện đang mất chữ. Barnaby dẫn Momo tìm Madame Libraria bằng hai nét [—] và [|]. Giữa những kệ sách nổi giận, một trang giấy có hai dấu chân vẫn chưa bị sương nuốt. Vì sao viện trưởng nhất quyết không nhìn vào nó?',
    enText: 'Oliver remembers again, but words are vanishing across the library. Barnaby guides Momo toward Madame Libraria with [—] and [|]. Among the raging shelves, a page bearing two pawprints still resists the fog. Why will the headmaster not look at it?',
    quotes: {
      intro: LEVEL_CONFIGS[0].storyIntroQuote,
      boss: LEVEL_CONFIGS[0].bossSpawnQuote,
      defeat: LEVEL_CONFIGS[0].bossDefeatQuote
    }
  },
  {
    chapter: 2,
    level: 2,
    levelId: 'cafeteria',
    badge: 'CHƯƠNG 2 • NHÀ ĂN & BẾP MA',
    title: 'Bàn Ăn Dành Cho Người Vắng Mặt',
    enTitle: 'A Place Set for Someone Missing',
    slideIndex: 4,
    companion: {
      name: 'Oliver Cam Cam',
      role: 'Dược Sĩ Bánh Quy',
      icon: '🐱🥐',
      color: '#fb923c'
    },
    bossName: 'Bóng Ma Đầu Bếp (Chef Bouillon)',
    bossIcon: '👻🍲',
    runes: 'Caret [∧], V-Shape [∨] & Hồi Máu [❤️]',
    text: 'Trang sách dẫn tới một chiếc ghế được dọn sẵn mỗi đêm. Bouillon giam cả gian bếp trong bữa tối không kết thúc. Oliver mang súp hồi máu [❤️], Momo chuẩn bị [∧] và [∨]. Họ cần cứu bếp trưởng để biết ông đang chờ ai, trước khi chính Oliver quên mất lời hẹn bánh quy.',
    enText: 'The page leads to a chair set out every night. Bouillon has trapped the kitchen in a dinner that never ends. Oliver brings healing [❤️] soup while Momo readies [∧] and [∨]. They must save the chef to learn whom he awaits, before Oliver forgets his own cookie promise.',
    quotes: {
      intro: LEVEL_CONFIGS[1].storyIntroQuote,
      boss: LEVEL_CONFIGS[1].bossSpawnQuote,
      defeat: LEVEL_CONFIGS[1].bossDefeatQuote
    }
  },
  {
    chapter: 3,
    level: 3,
    levelId: 'classroom',
    badge: 'CHƯƠNG 3 • LỚP HỌC THIÊN VĂN',
    title: 'Khoảng Trống Giữa Những Vì Sao',
    enTitle: 'The Gap Between the Stars',
    slideIndex: 5,
    companion: {
      name: 'Luna Bạch Miêu',
      role: 'Chiêm Tinh Học Giả',
      icon: '🐱✨',
      color: '#c084fc'
    },
    bossName: 'Bóng Ma Thiên Văn (Professor Stella)',
    bossIcon: '👻🪐',
    runes: 'Ấn Ký Sấm Sét [⚡]',
    text: 'Người khách của Bouillon từng đặt vẽ một chòm sao, nhưng bản đồ của Stella chỉ còn khoảng trống hình mèo. Luna tin đó là dấu vết có thể đọc lại. Dùng Ấn Ký Sét [⚡] xuyên qua lớp giáp u linh và đưa giáo sư ra khỏi những quỹ đạo đang giam bà. Ai đã xóa cả một lời hẹn khỏi bầu trời?',
    enText: 'Bouillon’s guest once commissioned a constellation, yet Stella’s chart shows only a cat-shaped gap. Luna believes the trace can still be read. Use [⚡] to break ghost armor and free the professor from her orbiting prison. Who erased an entire promise from the sky?',
    quotes: {
      intro: LEVEL_CONFIGS[2].storyIntroQuote,
      boss: LEVEL_CONFIGS[2].bossSpawnQuote,
      defeat: LEVEL_CONFIGS[2].bossDefeatQuote
    }
  },
  {
    chapter: 4,
    level: 4,
    levelId: 'gymnasium',
    badge: 'CHƯƠNG 4 • NHÀ THI ĐẤU MA ÁM',
    title: 'Người Cuối Cùng Chưa Về Đích',
    enTitle: 'The Teammate Still Missing',
    slideIndex: 6,
    companion: {
      name: 'Nyx Tam Thể',
      role: 'Đạo Tặc Tốc Độ',
      icon: '🐱⚡',
      color: '#34d399'
    },
    bossName: 'Bóng Ma Huấn Luyện Viên (Coach Striker)',
    bossIcon: '👻🏀',
    runes: 'Phản Xạ Cực Nhanh & Ấn Ký Hỗn Hợp',
    text: 'Striker giữ huy hiệu của người trong bản đồ sao và chìa khóa lên Sân Thượng. Ông bắt các u linh chạy mãi, đợi đủ một đội hình không ai còn nhớ. Nyx vốn luôn về nhất phải học cách chờ Momo. Vượt qua lũ ma siêu tốc để tìm người đang thiếu trong tiếng còi điểm danh.',
    enText: 'Striker holds the star knight’s badge and the Rooftop key. He makes the ghosts run endlessly, waiting for a team no one remembers. Nyx, always first to finish, must learn to wait for Momo. Face the speedster ghosts and discover whom the coach is still calling for.',
    quotes: {
      intro: LEVEL_CONFIGS[3].storyIntroQuote,
      boss: LEVEL_CONFIGS[3].bossSpawnQuote,
      defeat: LEVEL_CONFIGS[3].bossDefeatQuote
    }
  },
  {
    chapter: 5,
    level: 5,
    levelId: 'rooftop',
    badge: 'CHƯƠNG 5 • SÂN THƯỢNG LÂU ĐÀI',
    title: 'Kẻ Cướp Hay Người Giữ Cửa?',
    enTitle: 'Thief or Keeper of the Door?',
    slideIndex: 7,
    companion: {
      name: 'Liên Minh Mèo Phép Thuật',
      role: 'Momo & Những Người Bạn',
      icon: '🐾🌟',
      color: '#f43f5e'
    },
    bossName: 'Chúa Tể Bóng Ma (Lord Umbra)',
    bossIcon: '👑👻',
    runes: 'Phối Hợp Toàn Bộ Ấn Ký Cổ Ngữ',
    text: 'Mọi manh mối dẫn đến Umbra và Cổ Thư trên đỉnh tháp. Nhưng thanh kiếm của hắn hướng vào màn sương phía sau, còn Barnaby run rẩy khi nhìn chiếc huy hiệu. Oliver, Luna và Nyx sát cánh cùng Momo. Hãy dùng toàn bộ ấn ký mở đường tới hiệp sĩ: hắn đang đe dọa học viện, hay cố cảnh báo điều gì?',
    enText: 'Every clue leads to Umbra and the Grimoire atop the tower. Yet his sword points toward the fog behind him, and Barnaby trembles at the badge. Oliver, Luna and Nyx stand with Momo. Use every rune to reach the knight: is he threatening the academy, or trying to warn it?',
    quotes: {
      intro: LEVEL_CONFIGS[4].storyIntroQuote,
      boss: LEVEL_CONFIGS[4].bossSpawnQuote,
      defeat: LEVEL_CONFIGS[4].bossDefeatQuote
    }
  }
];

STORY_SLIDES.CHAPTERS = STORY_CHAPTERS;

export const ACADEMY_CHARACTERS = [
  {
    id: 'momo',
    name: 'Momo',
    title: 'Pháp Sư Mèo Đen',
    enTitle: 'The Arcane Shadowblade',
    faction: 'ally',
    icon: '🐱🪄',
    themeColor: '#c084fc',
    element: 'Âm Dương Ma Pháp (Arcane Balance)',
    quote: 'Nét vẽ quyết đoán sẽ cắt đứt mọi bóng tối!',
    bio: 'Momo thường phải tập một ấn ký lâu hơn các bạn, nhưng luôn nhớ ai đã ngồi tập cùng mình. Khi tên cô nhạt đi trên thẻ thư viện, cô chọn cầm bút: nếu sương có thể xóa một người, nét vẽ của cô sẽ giữ người ấy lại.'
  },
  {
    id: 'oliver',
    name: 'Oliver Cam Cam',
    title: 'Dược Sĩ Bánh Quy',
    enTitle: 'The Pastry Alchemist',
    faction: 'ally',
    icon: '🐱🥐',
    themeColor: '#fb923c',
    element: 'Sinh Lực & Thảo Dược (Heart Rune ❤️)',
    quote: 'Đừng lo Momo! Bánh quy bơ mật ong hồi phục 100% sinh lực đây!',
    bio: 'Bạn thân của Momo, thiên tài nấu súp và hay quên bài tập. Khi sương khiến cậu quên cả tên bạn, lời hẹn hai chiếc bánh quy kéo ký ức trở lại. Cậu mang súp hồi máu đi theo Momo, nhất quyết tự tay trả món nợ nhỏ ấy.'
  },
  {
    id: 'luna',
    name: 'Luna Bạch Miêu',
    title: 'Học Giả Thiên Văn',
    enTitle: 'The Starlight Astrologer',
    faction: 'ally',
    icon: '🐱✨',
    themeColor: '#38bdf8',
    element: 'Thiên Cầu & Sấm Sét (Lightning Rune ⚡)',
    quote: 'Chuyển động của các vì sao không bao giờ nói dối.',
    bio: 'Luna thuộc lòng bản đồ sao và ghét những câu hỏi chưa có lời giải. Khoảng trống hình mèo khiến cô lần đầu nghi ngờ chính tấm bản đồ mình tin nhất. Cô dùng kiến thức về sét để giúp Momo phá giáp u linh, lần theo một lời hẹn bị xóa.'
  },
  {
    id: 'nyx',
    name: 'Nyx Tam Thể',
    title: 'Đạo Tặc Tốc Độ',
    enTitle: 'The Calico Shadow-Striker',
    faction: 'ally',
    icon: '🐱⚡',
    themeColor: '#34d399',
    element: 'Phong Lôi Vận Tốc (Agility Rush)',
    quote: 'Nhanh hơn một cái chớp mắt, đó mới là nghệ thuật vung đũa!',
    bio: 'Nyx chưa bao giờ chịu về nhì, kể cả khi chẳng ai thi với mình. Đêm Trăng Máu, cô quay lại tìm Momo thay vì chạy thẳng lên đỉnh tháp. Cô vẫn khoe mình nhanh nhất, chỉ là bây giờ luôn nhìn xem các bạn có theo kịp không.'
  },
  {
    id: 'barnaby',
    name: 'Viện Trưởng Barnaby',
    title: 'Đại Pháp Sư Cú Già',
    enTitle: 'The Guardian Archmage',
    faction: 'ally',
    icon: '🦉📜',
    themeColor: '#60a5fa',
    element: 'Cổ Ngữ Viện Trưởng (Ancient Wisdom)',
    quote: 'Lòng can đảm của các em chính là phong ấn mạnh nhất trên đời.',
    bio: 'Viện trưởng bị hóa đá khi cố nói một cái tên trong đêm Trăng Máu. Ý niệm của ông vẫn dẫn Momo qua những trang giấy bay. Ông biết quá nhiều về Cổ Thư, nhưng cứ nhắc đến dấu chân nhỏ trên trang cuối là lại im lặng.'
  },
  {
    id: 'boss_librarian',
    name: 'Madame Libraria',
    title: 'Bóng Ma Thủ Thư',
    enTitle: 'The Keeper of Lost Pages',
    faction: 'spirit',
    icon: '👻📚',
    themeColor: '#3b82f6',
    element: 'Trang Sách Cuồng Nộ (Horizontal & Vertical)',
    quote: 'Ai cho phép các ngươi gập góc cuốn bách khoa toàn thư?!',
    bio: 'Linh hồn thủ thư hơn 200 tuổi, cực kỳ yêu quý từng trang sách. Bị tà khí trăng máu kích động thành cơn thịnh nộ kệ sách bay. Khi được thanh tẩy, bà lại là người dẫn đường ân cần.'
  },
  {
    id: 'boss_chef',
    name: 'Chef Bouillon',
    title: 'Bóng Ma Đầu Bếp',
    enTitle: 'The Phantom Gourmand',
    faction: 'spirit',
    icon: '👻🍲',
    themeColor: '#f97316',
    element: 'Vạc Súp Lửa Ma (Caret & V-Shape)',
    quote: 'Chưa nếm cạn nồi súp này thì không ai được rời khỏi bàn ăn!',
    bio: 'Bếp trưởng ma quái ngự trị gian bếp khổng lồ. Nỗi ám ảnh phải nấu món ngon cho cả trường khiến ông bị u mê. Cây muôi ma thuật của ông có thể khuấy động cả một cơn bão linh hồn.'
  },
  {
    id: 'boss_planetarium',
    name: 'Professor Stella',
    title: 'Bóng Ma Thiên Văn',
    enTitle: 'The Orbit Master',
    faction: 'spirit',
    icon: '👻🪐',
    themeColor: '#c084fc',
    element: 'Quỹ Đạo Thiên Thể (Cosmic Barriers)',
    quote: 'Vũ trụ sắp va chạm! Hãy để các hành tinh nghiền nát tất cả!',
    bio: 'Giáo sư chiêm tinh bị kẹt giữa các vòng quay của mô hình thiên văn cổ. Các quả cầu xoay quanh tạo thành lớp giáp vững chắc chỉ có thể phá vỡ bằng ấn ký sấm sét liên hoàn.'
  },
  {
    id: 'boss_coach',
    name: 'Coach Striker',
    title: 'Bóng Ma Huấn Luyện Viên',
    enTitle: 'The Spectral Whistle-Master',
    faction: 'spirit',
    icon: '👻🏀',
    themeColor: '#34d399',
    element: 'Kỷ Luật Phản Xạ (Speed Trials)',
    quote: 'Hít đất 500 cái hoặc bị u linh dí chạy quanh sân!',
    bio: 'Hồn ma thầy dạy thể thao nghiêm khắc nhất lịch sử học viện. Ông chỉ trao chìa khóa lên sân thượng cho học trò nào chứng minh được tốc độ vẽ nét và phản xạ đỉnh cao.'
  },
  {
    id: 'boss_master',
    name: 'Lord Umbra',
    title: 'Chúa Tể Bóng Đêm / Hiệp Sĩ Hộ Vệ Cổ',
    enTitle: 'The Forgotten Sovereign',
    faction: 'spirit',
    icon: '👑👻',
    themeColor: '#f43f5e',
    element: 'Bão Lốc Hỗn Mang (All Elemental Runes)',
    quote: '300 năm cô độc dưới bóng tối... Đã đến lúc các ngươi phải nhớ tên ta!',
    bio: 'Kẻ đã cướp Cổ Thư và mang nó lên đỉnh tháp. Hắn đòi cả học viện phải nhớ mình, nhưng không nói nổi tên nào ngoài Umbra. Điều kỳ lạ là thanh kiếm của hắn luôn chĩa vào màn sương, kể cả khi Momo đang tiến đến sau lưng.'
  }
];

export const PLAYER_CONFIG = {
  MAX_HP: 5,
  HITBOX_RADIUS: 36,
  INVULNERABLE_DURATION: 1.2, // seconds
  DANGER_RADIUS: 140
};

/**
 * Timing of the on-screen announcements at the start of a stage / a boss fight. Banner and spawner share
 * these so the first ghost (or the boss) never arrives while the banner is still on screen.
 */
export const INTRO_TIMING = {
  READY_MS: 1000,          // "CHUẨN BỊ SẴN SÀNG" before the DRAW cue
  DRAW_MS: 700,            // the "VẼ!" cue
  BOSS_WARNING_MS: 900,    // short warning banner, shown immediately when the last minion falls
  BOSS_ENTRANCE_S: 1.2,    // let the banner clear before the boss arrives
  FIRST_SPAWN_S: 2.3       // first ghost of a stage: banner (READY + DRAW = 1.7 s) + a short breather
};

export const COMBO_CONFIG = {
  DECAY_TIME: 2.4, // seconds to keep combo alive
  TIERS: [
    { min: 1, max: 4, mult: 1 },
    { min: 5, max: 9, mult: 2 },
    { min: 10, max: 19, mult: 3 },
    { min: 20, max: 34, mult: 4 },
    { min: 35, max: Infinity, mult: 5 }
  ]
};

export const STORAGE_KEYS = {
  HIGH_SCORE: 'arcane_paws_high_score_v1',
  UNLOCKED_LEVEL: 'arcane_paws_unlocked_level_v1',
  TUTORIAL_COMPLETED: 'arcane_paws_tutorial_completed_v1',
  DIFFICULTY: 'arcane_paws_difficulty_v1',
  SETTINGS: 'arcane_paws_settings_v1',
  PROGRESS: 'arcane_paws_progress_v1',
  ENDLESS_SAVE: 'arcane_paws_endless_save_v1'
};

