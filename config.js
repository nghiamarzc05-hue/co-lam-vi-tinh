/**
 * config.js — Toàn bộ hằng số luật game "Cờ Lam Vi Tinh"
 * Mọi con số cân bằng đều nằm tại đây để chủ dự án dễ chỉnh sửa.
 */
(function (global) {
  'use strict';

  const CONFIG = {
    // --- Bàn cờ & Hàng chờ ---
    BOARD_ROWS_PER_SIDE: 4,
    BOARD_COLS: 9,
    BENCH_SLOTS: 10,

    // --- Cấp độ & Kinh nghiệm ---
    START_LEVEL: 3,
    MAX_LEVEL: 9,
    AUTO_XP_PER_ROUND: 4, // Brief 10: +2 -> +4 XP tự động mỗi vòng
    BUY_XP_COST: 4,
    BUY_XP_AMOUNT: 4,
    XP_TO_NEXT_LEVEL: {
      3: 4,
      4: 8,
      5: 14,
      6: 22,
      7: 32,
      8: 44,
    },

    // --- Shop ---
    SHOP_SLOTS: 5,
    REROLL_COST: 2,
    // Tỉ lệ (%) ra tướng giá [1v, 2v, 3v, 4v] theo cấp
    SHOP_ODDS_BY_LEVEL: {
      3: [70, 30, 0, 0],
      4: [55, 35, 10, 0],
      5: [40, 35, 20, 5],
      6: [30, 35, 25, 10],
      7: [22, 32, 28, 18],
      8: [16, 28, 32, 24],
      9: [10, 24, 34, 32],
    },

    // --- Bể tướng (Pool dùng chung 2 bên) ---
    POOL_COPIES_BY_COST: {
      1: 36,
      2: 28,
      3: 20,
      4: 10,
    },

    // --- Kinh tế & Vàng ---
    START_GOLD: 5,
    BASE_INCOME_PER_ROUND: 5,
    WIN_BONUS_GOLD: 1,
    STREAK_THRESHOLD: 3,
    STREAK_BONUS_GOLD: 1,
    INTEREST_STEP: 10,
    INTEREST_PER_STEP: 2,
    INTEREST_MAX_GOLD: 30, // Chỉ tính lãi tối đa tới 30 vàng (+6 vàng)
    INTEREST_MAX_BONUS: 6,
    // Hoàn vàng khi bán theo sao (1 sao = giá, 2 sao = giá x3, 3 sao = giá x9)
    SELL_REFUND_MULTIPLIER: {
      1: 1,
      2: 3,
      3: 9,
    },
    // Số bản sao trả về bể khi bán theo sao
    POOL_RETURN_BY_STAR: {
      1: 1,
      2: 3,
      3: 9,
    },

    // --- Hệ thống Sao ---
    STAR_MERGE_COUNT: 3,
    MAX_STAR: 3,
    STAR_STAT_MULTIPLIER: {
      1: 1.0,
      2: 2.5,
      3: 9.0,
    },
    STAR_DISPLAY_SCALE: {
      1: 1.0,
      2: 1.1,
      3: 1.3,
    },

    // --- Mana & Chiến đấu ---
    MANA_ON_ATTACK: 10,
    MANA_ON_HIT: 5,
    BATTLE_DURATION_SEC: 30,
    // Tốc độ di chuyển: qua hết chiều sâu bàn (8 ô) khoảng 4-6 giây (~1.6 ô/giây)
    UNIT_MOVE_SPEED_CELLS_PER_SEC: 1.6,
    // Độc mặc định = 20% công người gây độc / giây, không qua giáp
    // (Chỉ Bò Cạp Hoàng Kim 3% maxHP/s và Nhện Chúa V5 2% maxHP/s tính theo % HP tối đa)
    DEFAULT_POISON_ATK_RATIO: 0.20,

    // --- Máu người chơi & Sát thương vòng (Brief 7: Máu 100, bỏ trần 20) ---
    START_HP: 100,
    STAR_PLAYER_DAMAGE: {
      1: 1,
      2: 2,
      3: 3,
    },
    PVE_BOSS_SURVIVING_DAMAGE: 3, // Boss tính như 1 tướng 3 sao (3 máu)
    PVE_MINION_SURVIVING_DAMAGE: 1, // Mỗi quái nhỏ còn sống = 1 máu
    ROUND_DAMAGE_MILESTONES: [
      { minRound: 1, maxRound: 5, baseDamage: 1 },
      { minRound: 6, maxRound: 10, baseDamage: 3 },
      { minRound: 11, maxRound: 15, baseDamage: 5 },
      { minRound: 16, maxRound: 20, baseDamage: 8 },
      { minRound: 21, maxRound: Infinity, baseDamage: 10 },
    ],

    // --- Synergy Phe (Fix 2 Mục 1: Phe 8 loài mốc 3-5-8, Phe 5 loài mốc 3-4-5) ---
    FACTION_SYNERGY_THRESHOLDS_8_UNITS: [3, 5, 8],
    FACTION_SYNERGY_THRESHOLDS_5_UNITS: [3, 4, 5],
    FACTION_SYNERGY_THRESHOLDS: [3, 5, 8],
    FACTION_SYNERGY_BONUS_8_UNITS: {
      3: 0.10,
      5: 0.20,
      8: 0.35, // + mở kích ẩn phe ở mốc 8
    },
    FACTION_SYNERGY_BONUS_5_UNITS: {
      3: 0.10,
      4: 0.20,
      5: 0.30, // + mở kích ẩn phe ở mốc 5
    },

    // --- Synergy Nghề (Fix 4 Mục 3: mốc 4-5-6) ---
    CLASS_SYNERGY_THRESHOLDS: [4, 5, 6],
    UNIT_BASE_STAT_MULTIPLIER: 2.0, // Fix 4 Mục 1: HP & Công gốc toàn bộ tướng đã ×2 trong data.js

    // --- Trụ súng Cơ Tượng (khai báo sẵn) ---
    TURRET_BASE_STATS: {
      hp: 300,
      atk: 35,
      armor: 10,
      atkSpeed: 0.8,
      range: 3,
    },

    // --- Khắc phe (Thiên Sứ <-> Hỗn Mang x2 sát thương qua lại) ---
    FACTION_COUNTER_PAIRS: [['thien-su', 'hon-mang']],
    FACTION_COUNTER_MULTIPLIER: 2.0,

    // --- Hằng số nội tại riêng (Brief 2) ---
    HAI_VUONG_ATK_PER_ROUND: 0.02, // Hải Vương Thương Hải: mỗi vòng +2% công cộng dồn tới hết ván

    // --- Vòng Quái (PvE) ---
    PVE_ROUNDS: [1, 5, 10, 15, 20, 25, 30],
    PVE_BOSS_ROUNDS: [5, 10, 15, 20, 25, 30],
    // Ánh xạ sprite dự phòng cho Quái/Boss khi chưa có file sprites/<boss-id>.png riêng (Fix 2 Mục 2)
    PVE_MONSTER_SPRITE_FALLBACK: {
      'slime-rung-lam': 'tinh-the-con',
      'nhen-chua-sa-mac': 'nhen-sa-mac',
      'ran-bien-sau': 'ran-chua-sa-mac',
      'golem-bang-han': 'golem-han-tinh',
      'rong-hoang-da': 'hac-long',
      'quy-hon-mang': 'chua-te-hon-mang',
      'co-than-lam-vi': 'vua-cu-nhan',
      'mini-ran': 'ran-ho-mang',
      'mini-golem': 'nguoi-pha-le',
      'mini-rong': 'au-long',
      'mini-quy': 'quy-nho-hon-mang',
    },
    PVE_WIN_GOLD: 3,
    PVE_BOSS_BONUS_GOLD: 5,
    PVE_MONSTERS: {
      1: {
        id: 'slime-rung-lam',
        name: 'Slime Rừng Lam',
        isBoss: false,
        sizeCells: 1,
        hp: 800,
        atk: 48,
        armor: 5,
        atkSpeed: 0.7,
        range: 1,
        special: {
          type: 'split-on-death',
          count: 2,
          childHp: 200,
          childAtk: 25,
          childArmor: 0,
          maxSplits: 1,
        },
        desc: 'Chết tách thành 2 Slime nhỏ (HP 200), 1 lần.',
      },
      5: {
        id: 'nhen-chua-sa-mac',
        name: 'Nhện Chúa Sa Mạc',
        isBoss: true,
        sizeCells: 1,
        hp: 10000,
        atk: 82,
        armor: 12,
        atkSpeed: 0.8,
        range: 1,
        special: {
          type: 'on-hit-poison',
          percentMaxHpPerSec: 0.02,
          durationSec: 3,
        },
        desc: 'Boss: Đòn đánh gây độc 2% HP tối đa/giây trong 3 giây.',
      },
      10: {
        id: 'ran-bien-sau',
        name: 'Rắn Biển Sâu',
        isBoss: true,
        sizeCells: 1,
        hp: 20000,
        atk: 110,
        armor: 18,
        atkSpeed: 0.75,
        range: 2,
        special: {
          type: 'periodic-wave',
          intervalSec: 6,
          atkRatio: 0.8,
          slowPercent: 0.3,
          slowDurationSec: 2,
        },
        desc: 'Boss: Mỗi 6 giây tung sóng 80% công lên hàng trước + chậm 30% trong 2 giây.',
      },
      15: {
        id: 'golem-bang-han',
        name: 'Golem Băng Hàn',
        isBoss: true,
        sizeCells: 1,
        hp: 30000,
        atk: 138,
        armor: 35,
        atkSpeed: 0.65,
        range: 1,
        special: {
          type: 'ice-golem',
          lowHpThreshold: 0.5,
          bonusArmor: 20,
          deathFreezeRadius: 2.2,
          deathFreezeSec: 1.0,
        },
        desc: 'Boss: Dưới 50% HP +20 giáp; chết đóng băng địch xung quanh 1 giây.',
      },
      20: {
        id: 'rong-hoang-da',
        name: 'Rồng Hoang Dã',
        isBoss: true,
        sizeCells: 1,
        hp: 40000,
        atk: 150,
        armor: 20,
        atkSpeed: 0.8,
        range: 2,
        special: {
          type: 'wild-dragon',
          maxAtkBonus: 0.4,
          minHpRatioForMax: 0.2,
        },
        desc: 'Boss: Máu càng thấp công càng cao, tối đa +40% công khi còn 20% HP.',
      },
      25: {
        id: 'quy-hon-mang',
        name: 'Quỷ Hỗn Mang',
        isBoss: true,
        sizeCells: 1,
        hp: 50000,
        atk: 185,
        armor: 25,
        atkSpeed: 0.85,
        range: 1,
        special: {
          type: 'chaos-demon',
          lifestealRatio: 0.2,
          onKillHealPct: 0.08,
        },
        desc: 'Boss: Hút máu 20%; hạ 1 tướng địch hồi 8% HP tối đa.',
      },
      30: {
        id: 'co-than-lam-vi',
        name: 'Cổ Thần Lam Vi',
        isBoss: true,
        sizeCells: 2, // Ngoại lệ duy nhất: chiếm ô 2x2
        hp: 100000,
        atk: 230,
        armor: 30,
        atkSpeed: 0.8,
        range: 2,
        special: {
          type: 'ancient-god',
          lightningIntervalSec: 10,
          lightningAtkRatio: 1.2,
          lightningRadius: 3.0,
          lowHpThreshold: 0.3,
          lowHpAtkSpeedBonus: 0.3,
        },
        desc: 'Boss cuối (2×2): Mỗi 10s giáng sét diện rộng 120% công; dưới 30% HP +30% tốc đánh.',
      },
    },

    // --- Trang bị & Chiến đấu mở rộng (Brief 3) ---
    MAX_ITEMS_PER_UNIT: 3,
    DODGE_MAX_CAP: 0.60, // Trần né tối đa 60% (đề xuất của Út)
    CC_MIN_DURATION_SEC: 0.3, // Khống chế sau giảm làm tròn 0.1s, tối thiểu 0.3s (đề xuất của Út)
    BOSS_PICK_CHOICES: 3,
    // Brief 9: bỏ vòng quái nhỏ V3 & V7 (chuyển thành PvP thường)
    PVE_MINI_ROUNDS: [13, 17, 23, 27],
    PVE_MINI_WIN_GOLD: 3,
    PVE_MINI_DROP_COUNT: 1,
    // Số món thường ngẫu nhiên rơi khi thắng từng vòng quái (Brief 9 Mục 5.2)
    PVE_NORMAL_DROP_BY_ROUND: {
      1: 1,  // V1: 1 đồ phe chắc chắn + 1 món thường
      5: 1,
      10: 1,
      13: 1,
      15: 2,
      17: 1,
      20: 1,
      23: 1,
      25: 2,
      27: 1,
      30: 2,
    },
    PVE_MINI_WAVES: {
      13: { id: 'mini-ran', name: 'Bầy Rắn Biển Con', hp: 1250, atk: 82, armor: 10, atkSpeed: 0.8, range: 1, count: 3 },
      17: { id: 'mini-golem', name: 'Bầy Golem Băng Con', hp: 1300, atk: 85, armor: 15, atkSpeed: 0.7, range: 1, count: 3 },
      23: { id: 'mini-rong', name: 'Bầy Rồng Con Hoang', hp: 1800, atk: 110, armor: 12, atkSpeed: 0.8, range: 1, count: 3 },
      27: { id: 'mini-quy', name: 'Bầy Quỷ Con Hỗn Mang', hp: 2400, atk: 135, armor: 15, atkSpeed: 0.85, range: 1, count: 3 },
    },

    // --- Tên hiển thị người chơi & 120 Nickname Bot (Brief 9 + Brief 11 Mục 3) ---
    PLAYER_DISPLAY_NAME: 'Nghĩa',
    LOBBY_BOT_REVEAL_MS: 300, // Nhịp xuất hiện từng ô bot trong phòng chờ (~0.3s/ô)
    BOT_NICKNAMES: [
      'Tiến_Kĩ_năng', 'Cáo_giản_dị', '_đức.anh.', 'BéMây', 'KenShin99', 'HổBáoĐen',
      'MèoLười', 'SóiĐêm', 'KaitoVN', 'LunaX', 'BánhMìChả', 'TràSữa',
      'ĐạiCaX', 'PhongBa', 'TiểuHổ', 'MưaRào', 'AnhHùngBànPhím', 'CuaHoàngĐế',
      'GàChiến', 'BóngMa', 'ĐôngLào', 'MịNương', 'ThạchSanh', 'LạcTrôi',
      'VôDanhKiếm', 'KiếmKhách', 'NắngChiều', 'BắpNgô', 'ThợSănĐêm', 'CôBaSàiGòn',
      'ÔngKẹ', 'HuyềnThoạiSống', 'ChanhSả', 'TíNị', 'MèoĐen', 'RồngCon',
      'SóiCôĐộc', 'HổMangChúa', 'ĐạiBàngĐen', 'CáMậpTrắng', 'BáoSăn', 'LinhMiêu',
      'DiềuHâu', 'ÓĐen', 'QuạĐen', 'CúĐêm', 'DơiQuỷ', 'NhệnĐộc',
      'BọCạpVàng', 'RắnHổMang', 'TrănGấm', 'CáSấuĐầmLầy', 'KhủngLongCon', 'TêGiácMộtSừng',
      'VoiMaMút', 'GấuBắcCực', 'ThỏTuyết', 'NaiSừngTấm', 'HươuSao', 'KhỉVàng',
      'CáoChínĐuôi', 'MèoTamThể', 'ChóCỏ', 'GàTre', 'VịtBầu', 'NgỗngTrời',
      'CôngXanh', 'PhượngHoàng', 'KỳLânBé', 'RồngXanh', 'LongVương', 'HắcKỳLân',
      'ThiênMã', 'PegasusVN', 'BánhXèo', 'PhởBò', 'BúnChả', 'CơmTấm',
      'HủTiếu', 'MìÝ', 'XôiGà', 'ChèBaMàu', 'CàPhêSữa', 'TràĐá',
      'NướcMía', 'SinhTốBơ', 'KemDâu', 'BánhFlan', 'KẹoKéo', 'ÔMai',
      'HạtDẻ', 'KhoaiLang', 'BắpNướng', 'SữaChua', 'ĐậuPhộng', 'MèXửng',
      'ThánhNhọ', 'VuaMayMắn', 'KẻMayMắn', 'NgườiHùngThầmLặng', 'BóngĐêm', 'ÁnhSao',
      'MặtTrăng', 'MặtTrời', 'SaoBăng', 'ThiênHà', 'VũTrụ', 'HốĐen',
      'SiêuTânTinh', 'BắcCựcTinh', 'MâyTrắng', 'GióLốc', 'SấmSét', 'TiaChớp',
      'BãoTố', 'CầuVồng', 'HoàngHôn', 'BìnhMinh', 'NửaĐêm', 'ChạngVạng',
    ],

    // --- Đội hình của tôi, Ảnh chụp Bóng ma & Nhiệm vụ / Thành tựu (Brief 11) ---
    PRESETS_STORAGE_KEY: 'clvt_player_presets_v1',
    PRESETS_MAX_COUNT: 10,
    SNAPSHOTS_STORAGE_KEY: 'clvt_board_snapshots_v1',
    SNAPSHOTS_MAX_COUNT: 20,
    QUESTS_STORAGE_KEY: 'clvt_quests_v1',
    DAILY_QUESTS_COUNT: 3,
    DAILY_QUEST_POINTS: 10,
    DAILY_ALL_CLEAR_BONUS: 15,
    // --- Bảng màu giao diện chuẩn game (Fix 1 Lỗi 5 & 6) ---
    UI_COST_COLORS: {
      1: '#C0C7D1', // 1 vàng: xám bạc
      2: '#35C4FF', // 2 vàng: xanh dương
      3: '#B26BFF', // 3 vàng: tím
      4: '#FFC93C', // 4 vàng: vàng kim
    },
    UI_THEME: {
      bgStart: '#0B1026',
      bgEnd: '#102A3D',
      accentCyan: '#35C4FF',
      accentGold: '#FFC93C',
      accentPurple: '#B26BFF',
      accentGreen: '#3DDC84',
      accentRed: '#FF5A6E',
      playerAvatarDefault: 'sprites/e-lan.png',
    },

    AVATAR_FRAMES: [
      { id: 'none', name: 'Mặc định', minPoints: 0, color: '#94a3b8' },
      { id: 'dong', name: 'Khung Đồng', minPoints: 50, color: '#cd7f32' },
      { id: 'bac', name: 'Khung Bạc', minPoints: 120, color: '#cbd5e1' },
      { id: 'vang', name: 'Khung Vàng', minPoints: 220, color: '#fbbf24' },
      { id: 'bach-kim', name: 'Khung Bạch Kim', minPoints: 350, color: '#38bdf8' },
      { id: 'kim-cuong', name: 'Khung Kim Cương', minPoints: 500, color: '#a78bfa' },
    ],
    DAILY_QUEST_POOL: [
      { id: 'play-2', title: 'Đấu 2 ván bất kỳ (Đấu đơn hoặc 8 người)', target: 2 },
      { id: 'win-1v1', title: 'Thắng 1 ván Đấu đơn', target: 1 },
      { id: 'top4-8p', title: 'Đạt hạng 4 trở lên trong 1 ván Đấu 8 người', target: 1 },
      { id: 'trigger-hidden', title: 'Kích hoạt 1 kích ẩn phe trong 1 ván', target: 1 },
      { id: 'create-3star', title: 'Tạo 1 tướng 3 sao', target: 1 },
      { id: 'win-3-boss', title: 'Thắng 3 vòng boss quái trong ngày', target: 3 },
      { id: 'two-factions', title: 'Dùng 2 phe đã chọn khác nhau trong 2 ván', target: 2 },
      { id: 'win-tourney', title: 'Vô địch 1 Giải đấu (hạng 1 chung cuộc)', target: 1, requireTournamentHistory: true },
    ],
    ACHIEVEMENT_GROUPS: [
      {
        id: 'total-wins',
        name: 'Chiến thắng tổng',
        counterKey: 'totalWins',
        titleReward: 'Chiến Tướng',
        milestones: [
          { target: 10, points: 10 },
          { target: 50, points: 20 },
          { target: 100, points: 30 },
          { target: 250, points: 50 },
        ],
      },
      {
        id: 'top1-8p',
        name: 'Hạng 1 Đấu 8 người',
        counterKey: 'top1Count8p',
        titleReward: 'Vua Cờ',
        milestones: [
          { target: 1, points: 10 },
          { target: 10, points: 20 },
          { target: 25, points: 30 },
          { target: 50, points: 50 },
        ],
      },
      {
        id: 'tourney-wins',
        name: 'Vô địch Giải đấu',
        counterKey: 'tournamentWins',
        titleReward: 'Quán Quân',
        milestones: [
          { target: 1, points: 15 },
          { target: 5, points: 30 },
          { target: 15, points: 50 },
        ],
      },
      {
        id: 'three-stars',
        name: 'Tạo tướng 3 sao',
        counterKey: 'threeStarsCreated',
        titleReward: 'Bậc Thầy Lên Sao',
        milestones: [
          { target: 10, points: 10 },
          { target: 50, points: 20 },
          { target: 150, points: 40 },
        ],
      },
      {
        id: 'hidden-triggers',
        name: 'Kích hoạt kích ẩn',
        counterKey: 'hiddenTriggers',
        titleReward: 'Kẻ Đánh Thức',
        milestones: [
          { target: 5, points: 10 },
          { target: 25, points: 20 },
          { target: 75, points: 40 },
        ],
      },
      {
        id: 'boss-wins',
        name: 'Thắng vòng Boss quái',
        counterKey: 'bossWins',
        titleReward: 'Thợ Săn Boss',
        milestones: [
          { target: 10, points: 10 },
          { target: 50, points: 20 },
          { target: 150, points: 40 },
        ],
      },
      {
        id: 'rank-reached',
        name: 'Đạt mốc Rank',
        counterKey: 'maxRankReached',
        titleReward: 'Cao Thủ Lam Vi',
        milestones: [
          { target: 2, points: 10, label: 'Bạc' },
          { target: 3, points: 20, label: 'Vàng' },
          { target: 4, points: 30, label: 'Bạch Kim' },
          { target: 5, points: 40, label: 'Kim Cương' },
          { target: 7, points: 60, label: 'Cao Thủ' },
        ],
      },
    ],

    // --- Lịch sử đấu & Giải đấu nhỏ (Brief 8 + 10) ---
    HISTORY_STORAGE_KEY: 'clvt_match_history_v1',
    HISTORY_MAX_ENTRIES: 100,
    TOURNAMENT_MATCH_COUNT: 3,
    TOURNAMENT_POINTS_BY_PLACEMENT: {
      1: 8,
      2: 7,
      3: 6,
      4: 5,
      5: 4,
      6: 3,
      7: 2,
      8: 1,
    },

    // --- Hệ Rank & Bot theo Rank (Brief 3 + Brief 5 bảng điểm theo Rank) ---
    RANK_STORAGE_KEY: 'clvt_rank_state_v1',
    RANK_POINTS_PER_DIVISION: 300,
    // Đấu đơn: điểm thắng / thua phụ thuộc Rank hiện tại lúc kết ván
    RANK_1V1_POINTS_BY_TIER: {
      sat: { win: 50, lose: -20 },
      dong: { win: 45, lose: -30 },
      bac: { win: 40, lose: -35 },
      vang: { win: 35, lose: -40 },
      'bach-kim': { win: 30, lose: -45 },
      'kim-cuong': { win: 30, lose: -50 },
      'cao-thu': { win: 30, lose: -50 },
    },

    // --- Chế độ 8 người kiểu TFT (Brief 5) ---
    MODE_1V1: '1v1',
    MODE_8P: '8p',
    LOBBY_8P_COUNT: 8, // 1 người chơi + 7 bot
    // Đấu 8 người: điểm theo thứ hạng 1->8 phụ thuộc Rank hiện tại lúc kết ván
    RANK_8P_POINTS_BY_TIER: {
      sat: { 1: 150, 2: 100, 3: 60, 4: 30, 5: -10, 6: -20, 7: -30, 8: -50 },
      dong: { 1: 140, 2: 90, 3: 50, 4: 20, 5: -10, 6: -30, 7: -50, 8: -70 },
      bac: { 1: 130, 2: 80, 3: 50, 4: 20, 5: -20, 6: -40, 7: -60, 8: -80 },
      vang: { 1: 120, 2: 80, 3: 40, 4: 10, 5: -20, 6: -40, 7: -70, 8: -90 },
      'bach-kim': { 1: 110, 2: 70, 3: 40, 4: 10, 5: -30, 6: -50, 7: -80, 8: -100 },
      'kim-cuong': { 1: 100, 2: 60, 3: 30, 4: 0, 5: -30, 6: -60, 7: -90, 8: -110 },
      'cao-thu': { 1: 90, 2: 50, 3: 20, 4: 0, 5: -40, 6: -70, 7: -100, 8: -130 },
    },
    // Ván Qua Cổng Người Giữ Cửa ở chế độ 8 người: cần xếp hạng 1-2-3 để qua cổng (không cộng/trừ điểm)
    RANK_8P_GATEKEEPER_TOP: 3,
    // Biến thiên ngẫu nhiên nhỏ cho từng bot trong sảnh 8 người (đề xuất của Út — chủ dự án có thể sửa)
    BOT_8P_VARIANCE: {
      maxRerollsDelta: [-1, 0, 1],
      interestFloorDelta: [-5, 0, 5],
      buyXpThresholdDelta: [-4, 0, 4],
    },
    RANK_TIERS: [
      { id: 'sat', name: 'Sắt', divisions: 3, isGatekeeper: false, isMaster: false, color: '#94a3b8' },
      { id: 'dong', name: 'Đồng', divisions: 3, isGatekeeper: false, isMaster: false, color: '#cd7f32' },
      { id: 'bac', name: 'Bạc', divisions: 4, isGatekeeper: false, isMaster: false, color: '#cbd5e1' },
      { id: 'vang', name: 'Vàng', divisions: 4, isGatekeeper: false, isMaster: false, color: '#fbbf24' },
      { id: 'bach-kim', name: 'Bạch Kim', divisions: 5, isGatekeeper: false, isMaster: false, color: '#38bdf8' },
      { id: 'kim-cuong', name: 'Kim Cương', divisions: 5, isGatekeeper: false, isMaster: false, color: '#a78bfa' },
      { id: 'nguoi-giu-cua', name: 'Người Giữ Cửa', divisions: 0, isGatekeeper: true, isMaster: false, color: '#f43f5e' },
      { id: 'cao-thu', name: 'Cao Thủ', divisions: 0, isGatekeeper: false, isMaster: true, color: '#facc15' },
    ],
    BOT_PROFILES_BY_RANK: {
      sat: {
        label: 'Sắt',
        randomBuyChance: 0.25,
        buySkipChance: 0.19,
        targetFactionSynergy: 3,
        keepInterest: false,
        interestFloor: 0,
        maxRerolls: 1,
        buyXpGoldThreshold: 44,
        earlyLevelPush: false,
        starHuntPriority: 0.72,
        arrangeSmart: true,
        itemSmartness: 'random',
        equipChance: 0.75,
        combineItems: false,
        bonusStartGold: 0,
      },
      dong: {
        label: 'Đồng',
        randomBuyChance: 0.18,
        buySkipChance: 0.16,
        targetFactionSynergy: 3,
        keepInterest: false,
        interestFloor: 10,
        maxRerolls: 1,
        buyXpGoldThreshold: 40,
        earlyLevelPush: false,
        starHuntPriority: 0.77,
        arrangeSmart: true,
        itemSmartness: 'random',
        equipChance: 0.82,
        combineItems: false,
        bonusStartGold: 0,
      },
      bac: {
        label: 'Bạc',
        randomBuyChance: 0.12,
        buySkipChance: 0.11,
        targetFactionSynergy: 4,
        keepInterest: false,
        interestFloor: 15,
        maxRerolls: 1,
        buyXpGoldThreshold: 38,
        earlyLevelPush: false,
        starHuntPriority: 0.84,
        arrangeSmart: true,
        itemSmartness: 'carry',
        equipChance: 0.90,
        combineItems: false,
        bonusStartGold: 0,
      },
      vang: {
        label: 'Vàng',
        randomBuyChance: 0.08,
        buySkipChance: 0.10,
        targetFactionSynergy: 4,
        keepInterest: true,
        interestFloor: 25,
        maxRerolls: 2,
        buyXpGoldThreshold: 36,
        earlyLevelPush: false,
        starHuntPriority: 0.86,
        arrangeSmart: true,
        itemSmartness: 'carry',
        equipChance: 0.94,
        combineItems: false,
        bonusStartGold: 0,
      },
      'bach-kim': {
        label: 'Bạch Kim',
        randomBuyChance: 0.02,
        buySkipChance: 0.05,
        targetFactionSynergy: 5,
        keepInterest: true,
        interestFloor: 30,
        maxRerolls: 2,
        buyXpGoldThreshold: 34,
        earlyLevelPush: false,
        starHuntPriority: 0.92,
        arrangeSmart: true,
        itemSmartness: 'carry',
        equipChance: 1.0,
        combineItems: true,
        bonusStartGold: 0,
      },
      'kim-cuong': {
        label: 'Kim Cương',
        randomBuyChance: 0.0,
        buySkipChance: 0.02,
        targetFactionSynergy: 5,
        keepInterest: true,
        interestFloor: 30,
        maxRerolls: 3,
        buyXpGoldThreshold: 34,
        earlyLevelPush: false,
        starHuntPriority: 0.98,
        arrangeSmart: true,
        itemSmartness: 'optimal',
        equipChance: 1.0,
        combineItems: true,
        bonusStartGold: 0,
      },
      'nguoi-giu-cua': {
        label: 'Người Giữ Cửa',
        randomBuyChance: 0.0,
        buySkipChance: 0.0,
        targetFactionSynergy: 5,
        keepInterest: true,
        interestFloor: 30,
        maxRerolls: 4,
        buyXpGoldThreshold: 28,
        earlyLevelPush: true,
        starHuntPriority: 1.0,
        arrangeSmart: true,
        itemSmartness: 'optimal',
        equipChance: 1.0,
        combineItems: true,
        bonusStartGold: 10,
      },
      'cao-thu': {
        label: 'Cao Thủ',
        randomBuyChance: 0.0,
        buySkipChance: 0.04,
        targetFactionSynergy: 5,
        keepInterest: true,
        interestFloor: 30,
        maxRerolls: 3,
        buyXpGoldThreshold: 34,
        earlyLevelPush: false,
        starHuntPriority: 0.96,
        arrangeSmart: true,
        itemSmartness: 'optimal',
        equipChance: 1.0,
        combineItems: true,
        bonusStartGold: 0,
        highVariance: true,
      },
    },

    // --- Đường dẫn hình ảnh & Cài đặt ---
    SPRITE_DIR: 'sprites/',
    SPRITE_FALLBACK_DIR: 'assets/sprites/',
    ITEM_ICON_DIR: 'items/',
    BOARD_BG_IMAGE: 'ban-do-ban-dau.png',
    SETTINGS_STORAGE_KEY: 'clvt_settings_v1',
  };

  global.CLVT = global.CLVT || {};
  global.CLVT.CONFIG = CONFIG;
})(window);
