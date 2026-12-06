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
    BENCH_SLOTS: 8,

    // --- Cấp độ & Kinh nghiệm ---
    START_LEVEL: 3,
    MAX_LEVEL: 9,
    AUTO_XP_PER_ROUND: 2,
    BUY_XP_COST: 4,
    BUY_XP_AMOUNT: 4,
    XP_TO_NEXT_LEVEL: {
      3: 6,
      4: 10,
      5: 16,
      6: 24,
      7: 34,
      8: 46,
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
      2: 1.8,
      3: 3.24,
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

    // --- Máu người chơi & Sát thương vòng ---
    START_HP: 20,
    MAX_HP_LOSS_PER_ROUND: 20,
    STAR_PLAYER_DAMAGE: {
      1: 1,
      2: 2,
      3: 3,
    },
    ROUND_DAMAGE_MILESTONES: [
      { minRound: 1, maxRound: 5, baseDamage: 0 },
      { minRound: 6, maxRound: 10, baseDamage: 1 },
      { minRound: 11, maxRound: 15, baseDamage: 2 },
      { minRound: 16, maxRound: Infinity, baseDamage: 3 },
    ],

    // --- Synergy Phe (mốc 3-4-5) ---
    FACTION_SYNERGY_THRESHOLDS: [3, 4, 5],
    FACTION_SYNERGY_BONUS_8_UNITS: {
      3: 0.10,
      4: 0.20,
      5: 0.35, // + mở kích ẩn phe
    },
    FACTION_SYNERGY_BONUS_5_UNITS: {
      3: 0.15,
      4: 0.25,
      5: 0.35, // + mở kích ẩn phe
    },

    // --- Synergy Nghề (mốc 2-3-4) ---
    CLASS_SYNERGY_THRESHOLDS: [2, 3, 4],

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
    PVE_WIN_GOLD: 3,
    PVE_BOSS_BONUS_GOLD: 5,
    PVE_MONSTERS: {
      1: {
        id: 'slime-rung-lam',
        name: 'Slime Rừng Lam',
        isBoss: false,
        sizeCells: 1,
        hp: 600,
        atk: 40,
        armor: 5,
        atkSpeed: 0.7,
        range: 1,
        special: {
          type: 'split-on-death',
          count: 2,
          childHp: 150,
          childAtk: 25,
          childArmor: 0,
          maxSplits: 1,
        },
        desc: 'Chết tách thành 2 Slime nhỏ (HP 150), 1 lần.',
      },
      5: {
        id: 'nhen-chua-sa-mac',
        name: 'Nhện Chúa Sa Mạc',
        isBoss: true,
        sizeCells: 1,
        hp: 1200,
        atk: 70,
        armor: 10,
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
        hp: 2000,
        atk: 95,
        armor: 15,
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
        hp: 3000,
        atk: 120,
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
        hp: 4200,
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
        hp: 5800,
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
        hp: 8000,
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
    PVE_MINI_ROUNDS: [3, 7, 13, 17, 23, 27],
    PVE_MINI_WIN_GOLD: 3,
    PVE_MINI_DROP_COUNT: 2,
    PVE_MINI_WAVES: {
      3: { id: 'mini-slime', name: 'Bầy Slime Con', hp: 250, atk: 30, armor: 3, atkSpeed: 0.75, range: 1, count: 3 },
      7: { id: 'mini-nhen', name: 'Bầy Nhện Con', hp: 500, atk: 50, armor: 5, atkSpeed: 0.8, range: 1, count: 3 },
      13: { id: 'mini-ran', name: 'Bầy Rắn Biển Con', hp: 900, atk: 70, armor: 8, atkSpeed: 0.8, range: 1, count: 3 },
      17: { id: 'mini-golem', name: 'Bầy Golem Băng Con', hp: 1300, atk: 85, armor: 15, atkSpeed: 0.7, range: 1, count: 3 },
      23: { id: 'mini-rong', name: 'Bầy Rồng Con Hoang', hp: 1800, atk: 110, armor: 12, atkSpeed: 0.8, range: 1, count: 3 },
      27: { id: 'mini-quy', name: 'Bầy Quỷ Con Hỗn Mang', hp: 2400, atk: 135, armor: 15, atkSpeed: 0.85, range: 1, count: 3 },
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
