/**
 * game.js — Trạng thái ván chơi, bể tướng, shop, kinh tế, cấp, kho đồ/trang bị,
 * rơi đồ, vòng quái nhỏ (3/7/13/17/23/27) và Hệ Rank lưu localStorage (Brief 1 + 2 + 3).
 */
(function (global) {
  'use strict';

  const CLVT = (global.CLVT = global.CLVT || {});
  const CONFIG = CLVT.CONFIG;
  const DATA = CLVT.DATA;

  let nextUnitUid = 1;

  // =========================================================================
  // HỆ RANK (lưu localStorage)
  // =========================================================================
  const ROMAN = ['', 'III', 'II', 'I', 'IV', 'V'];

  function formatDivision(tier, division) {
    // Bậc 1 là thấp nhất, bậc = tier.divisions là cao nhất (vd 3 bậc: III -> II -> I; 5 bậc: V -> IV -> III -> II -> I)
    if (!tier.divisions) return '';
    const rev = tier.divisions - division + 1;
    const labels = ['', 'I', 'II', 'III', 'IV', 'V'];
    return labels[rev] || String(division);
  }

  function createDefaultRankState() {
    return {
      tierIndex: 0, // 0=Sắt .. 5=Kim Cương, 6=Người Giữ Cửa (chỉ là rank cổng), 7=Cao Thủ
      division: 1, // 1..tier.divisions
      points: 0, // 0..300 điểm mỗi bậc
      shieldActive: false, // Khiên rớt hạng 1 ván khi ở 0 điểm bậc thấp nhất của 1 rank
      inGatekeeperMatch: false,
      masterPoints: 0, // Tổng điểm tích luỹ ở Cao Thủ
    };
  }

  const Rank = {
    state: null,

    load() {
      let loaded = null;
      try {
        if (global.localStorage) {
          const raw = global.localStorage.getItem(CONFIG.RANK_STORAGE_KEY);
          if (raw) loaded = JSON.parse(raw);
        }
      } catch (e) {
        loaded = null;
      }
      if (loaded && typeof loaded.tierIndex === 'number') {
        let migrated = false;
        if (typeof loaded.points !== 'number' && typeof loaded.stars === 'number') {
          loaded.points = Math.max(0, Math.round(loaded.stars) * 100);
          migrated = true;
        }
        if (typeof loaded.masterPoints !== 'number' && typeof loaded.masterStars === 'number') {
          loaded.masterPoints = Math.max(0, Math.round(loaded.masterStars) * 100);
          migrated = true;
        }
        delete loaded.stars;
        delete loaded.masterStars;
        this.state = Object.assign(createDefaultRankState(), loaded);
        if (migrated) this.save();
      } else {
        this.state = createDefaultRankState();
      }
      return this.state;
    },

    save() {
      try {
        if (global.localStorage && this.state) {
          global.localStorage.setItem(CONFIG.RANK_STORAGE_KEY, JSON.stringify(this.state));
        }
      } catch (e) {
        // Ignore storage errors in restricted environments
      }
    },

    reset() {
      this.state = createDefaultRankState();
      this.save();
      return this.state;
    },

    getState() {
      if (!this.state) this.load();
      return this.state;
    },

    getCurrentTier(rs = this.getState()) {
      return CONFIG.RANK_TIERS[rs.tierIndex] || CONFIG.RANK_TIERS[0];
    },

    getActiveBotRankKey(rs = this.getState()) {
      if (rs.inGatekeeperMatch) return 'nguoi-giu-cua';
      const tier = this.getCurrentTier(rs);
      return tier.id;
    },

    formatLabel(rs = this.getState()) {
      if (rs.inGatekeeperMatch) {
        return 'Người Giữ Cửa (Ván Qua Cổng)';
      }
      const tier = this.getCurrentTier(rs);
      if (tier.isMaster) {
        return `Cao Thủ (${rs.masterPoints} điểm)`;
      }
      const divStr = formatDivision(tier, rs.division);
      const shieldTxt = rs.shieldActive ? ' 🛡️' : '';
      return `${tier.name} ${divStr} (${rs.points}/${CONFIG.RANK_POINTS_PER_DIVISION} điểm)${shieldTxt}`;
    },

    recordMatchResult(result) {
      const rs = this.getState();
      const beforeLabel = this.formatLabel(rs);
      const perDiv = CONFIG.RANK_POINTS_PER_DIVISION;
      let deltaPoints = 0;
      let note = '';

      if (result === 'draw') {
        note = 'Hoà ván — giữ nguyên điểm rank.';
        return { beforeLabel, afterLabel: beforeLabel, deltaPoints: 0, note };
      }

      const tier = this.getCurrentTier(rs);
      const kimCuongIdx = CONFIG.RANK_TIERS.findIndex((t) => t.id === 'kim-cuong');
      const caoThuIdx = CONFIG.RANK_TIERS.findIndex((t) => t.isMaster);
      const tierPts =
        (CONFIG.RANK_1V1_POINTS_BY_TIER && CONFIG.RANK_1V1_POINTS_BY_TIER[tier.id]) ||
        { win: 50, lose: -20 };
      const winPts = tierPts.win;
      const losePts = Math.abs(tierPts.lose);

      if (rs.inGatekeeperMatch) {
        // Rank cổng KHÔNG cộng/trừ điểm: thắng lên Cao Thủ, thua ở lại Người Giữ Cửa nguyên trạng
        if (result === 'win') {
          rs.inGatekeeperMatch = false;
          rs.tierIndex = caoThuIdx;
          rs.division = 0;
          rs.points = 0;
          rs.masterPoints = 0;
          rs.shieldActive = false;
          deltaPoints = 0;
          note = 'VƯỢT CỔNG THÀNH CÔNG! Chào mừng lên Cao Thủ!';
        } else {
          deltaPoints = 0;
          note = 'Chưa qua cổng — ở lại Người Giữ Cửa nguyên trạng (không trừ điểm).';
        }
      } else if (result === 'win') {
        deltaPoints = winPts;
        if (tier.isMaster) {
          rs.masterPoints += winPts;
          note = `+${winPts} điểm Cao Thủ!`;
        } else {
          rs.points += winPts;
          rs.shieldActive = false;
          if (rs.points >= perDiv) {
            if (rs.tierIndex === kimCuongIdx && rs.division === tier.divisions) {
              rs.points = perDiv;
              rs.inGatekeeperMatch = true;
              note = `Đủ ${perDiv} điểm Kim Cương I! Ván kế tiếp là VÁN QUA CỔNG gặp Người Giữ Cửa!`;
            } else if (rs.division < tier.divisions) {
              rs.division += 1;
              rs.points -= perDiv;
              note = `+${winPts} điểm — Thăng bậc lên ${tier.name} ${formatDivision(tier, rs.division)}!`;
            } else {
              rs.tierIndex += 1;
              rs.division = 1;
              rs.points -= perDiv;
              const nextTier = this.getCurrentTier(rs);
              note = `+${winPts} điểm — THĂNG HẠNG lên ${nextTier.name} ${formatDivision(nextTier, 1)}!`;
            }
          } else {
            note = `+${winPts} điểm!`;
          }
        }
      } else if (result === 'lose') {
        if (tier.isMaster) {
          if (rs.masterPoints > 0) {
            const drop = Math.min(rs.masterPoints, losePts);
            rs.masterPoints -= drop;
            deltaPoints = -drop;
            note = `-${drop} điểm Cao Thủ.`;
          } else {
            deltaPoints = 0;
            note = 'Cao Thủ 0 điểm (không rớt khỏi Cao Thủ).';
          }
        } else if (rs.points > 0) {
          const drop = Math.min(rs.points, losePts);
          rs.points -= drop;
          deltaPoints = -drop;
          note = `-${drop} điểm.`;
        } else if (rs.division > 1) {
          rs.division -= 1;
          rs.points = Math.max(0, perDiv - losePts);
          deltaPoints = -losePts;
          note = `Xuống bậc ${tier.name} ${formatDivision(tier, rs.division)} (-${losePts} điểm).`;
        } else if (rs.tierIndex === 0) {
          deltaPoints = 0;
          note = 'Đang ở đáy Sắt III (0 điểm).';
        } else if (!rs.shieldActive) {
          // Khiên rớt hạng cho 1 ván khi ở 0 điểm bậc thấp nhất của 1 rank
          rs.shieldActive = true;
          deltaPoints = 0;
          note = 'Khiên rớt hạng đã bảo vệ bạn khỏi rớt rank (chỉ 1 lần)!';
        } else {
          rs.shieldActive = false;
          rs.tierIndex -= 1;
          const prevTier = this.getCurrentTier(rs);
          rs.division = prevTier.divisions;
          rs.points = Math.max(0, perDiv - losePts);
          deltaPoints = -losePts;
          note = `Rớt hạng xuống ${prevTier.name} ${formatDivision(prevTier, rs.division)} (-${losePts} điểm).`;
        }
      }

      this.save();
      const afterLabel = this.formatLabel(rs);
      return { beforeLabel, afterLabel, deltaPoints, note };
    },

    // Cập nhật Rank cho chế độ 8 người (Brief 5 Mục 5 — bảng điểm theo Rank hiện tại)
    recordMatchResult8p(placement) {
      const rs = this.getState();
      const beforeLabel = this.formatLabel(rs);
      const perDiv = CONFIG.RANK_POINTS_PER_DIVISION;
      const topGate = CONFIG.RANK_8P_GATEKEEPER_TOP || 3;
      const tier = this.getCurrentTier(rs);
      const kimCuongIdx = CONFIG.RANK_TIERS.findIndex((t) => t.id === 'kim-cuong');
      const caoThuIdx = CONFIG.RANK_TIERS.findIndex((t) => t.isMaster);

      const tierTable =
        (CONFIG.RANK_8P_POINTS_BY_TIER && CONFIG.RANK_8P_POINTS_BY_TIER[tier.id]) ||
        CONFIG.RANK_8P_POINTS_BY_TIER.sat;
      const clampedPlace = Math.max(1, Math.min(8, Number(placement) || 8));
      const rawDelta = tierTable[clampedPlace] != null ? tierTable[clampedPlace] : 0;

      let deltaPoints = 0;
      let note = '';

      if (rs.inGatekeeperMatch) {
        // Rank cổng KHÔNG cộng/trừ điểm: Top 1-2-3 lên Cao Thủ; hạng 4-8 ở lại Người Giữ Cửa nguyên trạng
        if (clampedPlace <= topGate) {
          rs.inGatekeeperMatch = false;
          rs.tierIndex = caoThuIdx;
          rs.division = 0;
          rs.points = 0;
          rs.masterPoints = 0;
          rs.shieldActive = false;
          deltaPoints = 0;
          note = `VƯỢT CỔNG 8 NGƯỜI THÀNH CÔNG (Hạng #${clampedPlace})! Chào mừng lên Cao Thủ!`;
        } else {
          deltaPoints = 0;
          note = `Chưa qua cổng (Hạng #${clampedPlace}, cần Top ${topGate}) — ở lại Người Giữ Cửa nguyên trạng (không trừ điểm).`;
        }
      } else if (tier.isMaster) {
        if (rawDelta > 0) {
          rs.masterPoints += rawDelta;
          deltaPoints = rawDelta;
          note = `Hạng #${clampedPlace}: +${rawDelta} điểm Cao Thủ!`;
        } else if (rawDelta === 0) {
          deltaPoints = 0;
          note = `Hạng #${clampedPlace}: 0 điểm (giữ nguyên).`;
        } else {
          const loss = -rawDelta;
          if (rs.masterPoints > 0) {
            const drop = Math.min(rs.masterPoints, loss);
            rs.masterPoints -= drop;
            deltaPoints = -drop;
            note = `Hạng #${clampedPlace}: -${drop} điểm Cao Thủ.`;
          } else {
            deltaPoints = 0;
            note = 'Cao Thủ 0 điểm (không rớt khỏi Cao Thủ).';
          }
        }
      } else if (rawDelta > 0) {
        deltaPoints = rawDelta;
        rs.points += rawDelta;
        rs.shieldActive = false;
        if (rs.points >= perDiv) {
          if (rs.tierIndex === kimCuongIdx && rs.division === tier.divisions) {
            rs.points = perDiv;
            rs.inGatekeeperMatch = true;
            note = `Đủ ${perDiv} điểm Kim Cương I! Ván kế tiếp là VÁN QUA CỔNG gặp Người Giữ Cửa!`;
          } else if (rs.division < tier.divisions) {
            rs.division += 1;
            rs.points -= perDiv;
            note = `Hạng #${clampedPlace} (+${rawDelta} điểm) — Thăng bậc lên ${tier.name} ${formatDivision(tier, rs.division)}!`;
          } else {
            rs.tierIndex += 1;
            rs.division = 1;
            rs.points -= perDiv;
            const nextTier = this.getCurrentTier(rs);
            note = `Hạng #${clampedPlace} (+${rawDelta} điểm) — THĂNG HẠNG lên ${nextTier.name} ${formatDivision(nextTier, 1)}!`;
          }
        } else {
          note = `Hạng #${clampedPlace}: +${rawDelta} điểm!`;
        }
      } else if (rawDelta === 0) {
        deltaPoints = 0;
        note = `Hạng #${clampedPlace}: 0 điểm (giữ nguyên).`;
      } else if (rawDelta < 0) {
        const loss = -rawDelta;
        if (rs.points > 0) {
          const drop = Math.min(rs.points, loss);
          rs.points -= drop;
          deltaPoints = -drop;
          note = `Hạng #${clampedPlace}: -${drop} điểm.`;
        } else if (rs.division > 1) {
          rs.division -= 1;
          rs.points = Math.max(0, perDiv - loss);
          deltaPoints = -loss;
          note = `Hạng #${clampedPlace} (-${loss} điểm) — Xuống bậc ${tier.name} ${formatDivision(tier, rs.division)}.`;
        } else if (rs.tierIndex === 0) {
          deltaPoints = 0;
          note = 'Đang ở đáy Sắt III (0 điểm).';
        } else if (!rs.shieldActive) {
          rs.shieldActive = true;
          deltaPoints = 0;
          note = 'Khiên rớt hạng đã bảo vệ bạn khỏi rớt rank (chỉ 1 lần)!';
        } else {
          rs.shieldActive = false;
          rs.tierIndex -= 1;
          const prevTier = this.getCurrentTier(rs);
          rs.division = prevTier.divisions;
          rs.points = Math.max(0, perDiv - loss);
          deltaPoints = -loss;
          note = `Hạng #${clampedPlace} (-${loss} điểm) — Rớt hạng xuống ${prevTier.name} ${formatDivision(prevTier, rs.division)}.`;
        }
      }

      this.save();
      const afterLabel = this.formatLabel(rs);
      return { beforeLabel, afterLabel, deltaPoints, note };
    },
  };

  CLVT.Rank = Rank;

  // =========================================================================
  // CÀI ĐẶT NGƯỜI CHƠI (tốc độ mặc định ×1/×2/×4, bật/tắt số bay, nhạc nền — lưu localStorage)
  // =========================================================================
  function createDefaultSettings() {
    return {
      battleSpeed: 1, // 1 | 2 | 4
      showFloatText: true,
      bgmVolume: 0.5, // Mặc định 50% (Brief 6)
      bgmMuted: false,
    };
  }

  const Settings = {
    state: null,

    load() {
      let loaded = null;
      try {
        if (global.localStorage) {
          const raw = global.localStorage.getItem(CONFIG.SETTINGS_STORAGE_KEY || 'clvt_settings_v1');
          if (raw) loaded = JSON.parse(raw);
        }
      } catch (e) {
        loaded = null;
      }
      this.state = Object.assign(createDefaultSettings(), loaded || {});
      if (![1, 2, 4].includes(this.state.battleSpeed)) this.state.battleSpeed = 1;
      this.state.showFloatText = Boolean(this.state.showFloatText);
      if (typeof this.state.bgmVolume !== 'number' || Number.isNaN(this.state.bgmVolume)) {
        this.state.bgmVolume = 0.5;
      } else {
        this.state.bgmVolume = Math.max(0, Math.min(1, this.state.bgmVolume));
      }
      this.state.bgmMuted = Boolean(this.state.bgmMuted);
      return this.state;
    },

    save() {
      try {
        if (global.localStorage && this.state) {
          global.localStorage.setItem(
            CONFIG.SETTINGS_STORAGE_KEY || 'clvt_settings_v1',
            JSON.stringify(this.state)
          );
        }
      } catch (e) {
        // Ignore storage errors
      }
    },

    getState() {
      if (!this.state) this.load();
      return this.state;
    },

    setBattleSpeed(speed) {
      const s = this.getState();
      if ([1, 2, 4].includes(speed)) {
        s.battleSpeed = speed;
        this.save();
      }
      return s;
    },

    setShowFloatText(enabled) {
      const s = this.getState();
      s.showFloatText = Boolean(enabled);
      this.save();
      return s;
    },

    setBgmVolume(vol) {
      const s = this.getState();
      const v = Number(vol);
      if (!Number.isNaN(v)) {
        s.bgmVolume = Math.max(0, Math.min(1, v));
        this.save();
      }
      return s;
    },

    setBgmMuted(muted) {
      const s = this.getState();
      s.bgmMuted = Boolean(muted);
      this.save();
      return s;
    },
  };

  CLVT.Settings = Settings;

  // =========================================================================
  // TRẠNG THÁI BÀN CỜ & NGƯỜI CHƠI
  // =========================================================================
  function createEmptyBoard() {
    const rows = [];
    for (let r = 0; r < CONFIG.BOARD_ROWS_PER_SIDE; r++) {
      rows.push(new Array(CONFIG.BOARD_COLS).fill(null));
    }
    return rows;
  }

  function createActorState(id, name, isPlayer = false) {
    return {
      id,
      name,
      isPlayer: Boolean(isPlayer),
      hp: CONFIG.START_HP,
      gold: CONFIG.START_GOLD,
      level: CONFIG.START_LEVEL,
      xp: 0,
      winStreak: 0,
      lossStreak: 0,
      board: createEmptyBoard(),
      bench: new Array(CONFIG.BENCH_SLOTS).fill(null),
      shop: [],
      inventory: [], // danh sách itemId trong kho đồ
      factionDropDone: false,
      // Trạng thái sảnh 8 người (Brief 5)
      alive: true,
      eliminatedRound: null,
      eliminatedHp: null,
      placement: null,
      lastOpponentId: null,
      currentOpponentId: null,
      isGhostOpponent: false,
      mainFaction: null,
    };
  }

  function createInitialPool() {
    const pool = {};
    DATA.UNITS.forEach((unit) => {
      pool[unit.id] = CONFIG.POOL_COPIES_BY_COST[unit.cost] || 0;
    });
    return pool;
  }

  function createUnitInstance(unitId, star = 1, items = []) {
    return {
      uid: `u_${nextUnitUid++}`,
      unitId,
      star,
      items: items.slice(),
    };
  }

  function getXpNeeded(level) {
    if (level >= CONFIG.MAX_LEVEL) return 0;
    return CONFIG.XP_TO_NEXT_LEVEL[level] || 0;
  }

  function calculateInterest(gold) {
    const cappedGold = Math.min(Math.max(0, gold), CONFIG.INTEREST_MAX_GOLD);
    const steps = Math.floor(cappedGold / CONFIG.INTEREST_STEP);
    return Math.min(steps * CONFIG.INTEREST_PER_STEP, CONFIG.INTEREST_MAX_BONUS);
  }

  function addXp(actor, amount) {
    if (actor.level >= CONFIG.MAX_LEVEL) {
      actor.xp = 0;
      return { leveledUp: false, levelsGained: 0 };
    }
    actor.xp += amount;
    let levelsGained = 0;
    while (actor.level < CONFIG.MAX_LEVEL) {
      const needed = getXpNeeded(actor.level);
      if (actor.xp >= needed) {
        actor.xp -= needed;
        actor.level += 1;
        levelsGained += 1;
      } else {
        break;
      }
    }
    if (actor.level >= CONFIG.MAX_LEVEL) {
      actor.xp = 0;
    }
    return { leveledUp: levelsGained > 0, levelsGained };
  }

  function getSellValue(unitInstance) {
    const unit = DATA.getUnitById(unitInstance.unitId);
    if (!unit) return 0;
    const mult = CONFIG.SELL_REFUND_MULTIPLIER[unitInstance.star] || 1;
    return unit.cost * mult;
  }

  function getBoardUnitCount(actor) {
    let count = 0;
    for (let r = 0; r < actor.board.length; r++) {
      for (let c = 0; c < actor.board[r].length; c++) {
        if (actor.board[r][c]) count++;
      }
    }
    return count;
  }

  function getBenchUnitCount(actor) {
    return actor.bench.filter(Boolean).length;
  }

  function pickRandom(arr) {
    if (!arr || !arr.length) return null;
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function rollComponentChoices(count = CONFIG.BOSS_PICK_CHOICES || 3) {
    const comps = DATA.ITEMS_BY_TYPE.component || [];
    const shuffled = comps.slice().sort(() => Math.random() - 0.5);
    const out = [];
    for (let i = 0; i < count; i++) {
      out.push(shuffled[i % shuffled.length].id);
    }
    return out;
  }

  // =========================================================================
  // SHOP & BỂ TƯỚNG
  // =========================================================================
  function pickWeightedCost(level, tempPool) {
    const odds = CONFIG.SHOP_ODDS_BY_LEVEL[level] || CONFIG.SHOP_ODDS_BY_LEVEL[CONFIG.START_LEVEL];
    const availableTiers = [];
    let totalWeight = 0;

    for (let i = 0; i < odds.length; i++) {
      const cost = i + 1;
      const weight = odds[i];
      if (weight <= 0) continue;
      const hasAny = DATA.getUnitsByCost(cost).some((u) => (tempPool[u.id] || 0) > 0);
      if (hasAny) {
        availableTiers.push({ cost, weight });
        totalWeight += weight;
      }
    }

    if (availableTiers.length === 0) {
      for (let cost = 1; cost <= 4; cost++) {
        const hasAny = DATA.getUnitsByCost(cost).some((u) => (tempPool[u.id] || 0) > 0);
        if (hasAny) {
          availableTiers.push({ cost, weight: 1 });
          totalWeight += 1;
        }
      }
    }

    if (totalWeight <= 0) return null;

    let roll = Math.random() * totalWeight;
    for (let i = 0; i < availableTiers.length; i++) {
      roll -= availableTiers[i].weight;
      if (roll <= 0) return availableTiers[i].cost;
    }
    return availableTiers[availableTiers.length - 1].cost;
  }

  function pickUnitFromCost(cost, tempPool) {
    const candidates = DATA.getUnitsByCost(cost).filter((u) => (tempPool[u.id] || 0) > 0);
    if (candidates.length === 0) return null;

    let totalCopies = 0;
    candidates.forEach((u) => {
      totalCopies += tempPool[u.id];
    });

    let roll = Math.random() * totalCopies;
    for (let i = 0; i < candidates.length; i++) {
      roll -= tempPool[candidates[i].id];
      if (roll <= 0) return candidates[i];
    }
    return candidates[candidates.length - 1];
  }

  function rollShopFor(state, actor) {
    const tempPool = Object.assign({}, state.pool);
    const slots = [];

    for (let i = 0; i < CONFIG.SHOP_SLOTS; i++) {
      const cost = pickWeightedCost(actor.level, tempPool);
      if (cost == null) {
        slots.push(null);
        continue;
      }
      const unit = pickUnitFromCost(cost, tempPool);
      if (!unit) {
        slots.push(null);
        continue;
      }
      tempPool[unit.id] -= 1;
      slots.push({
        unitId: unit.id,
        bought: false,
      });
    }

    actor.shop = slots;
    return slots;
  }

  // =========================================================================
  // GAME ENGINE
  // =========================================================================
  const Game = {
    state: null,

    init(mode = CONFIG.MODE_1V1) {
      nextUnitUid = 1;
      Rank.load();
      const gameMode = mode === CONFIG.MODE_8P ? CONFIG.MODE_8P : CONFIG.MODE_1V1;
      const activeRankKey = Rank.getActiveBotRankKey();
      const botProfile =
        (CONFIG.BOT_PROFILES_BY_RANK && CONFIG.BOT_PROFILES_BY_RANK[activeRankKey]) ||
        CONFIG.BOT_PROFILES_BY_RANK.sat;

      const player = createActorState('player', 'Người chơi', true);
      const pool = createInitialPool();
      let participants = [];
      let primaryBot = null;

      if (gameMode === CONFIG.MODE_8P) {
        participants.push(player);
        const botCount = (CONFIG.LOBBY_8P_COUNT || 8) - 1;
        for (let i = 1; i <= botCount; i++) {
          const b = createActorState(`bot-${i}`, `Bot ${i}`, false);
          if (CLVT.Bot && CLVT.Bot.isImplemented) {
            CLVT.Bot.initBot(b, activeRankKey, true);
          }
          const fInfo = b.mainFaction && DATA.FACTIONS[b.mainFaction];
          b.name = fInfo ? `Bot ${i} (${fInfo.name})` : `Bot ${i}`;
          if (botProfile.bonusStartGold > 0) {
            b.gold += botProfile.bonusStartGold;
          }
          participants.push(b);
        }
        primaryBot = participants[1];
      } else {
        const botName =
          activeRankKey === 'nguoi-giu-cua'
            ? 'Người Giữ Cửa'
            : `Bot (${botProfile.label})`;
        primaryBot = createActorState('bot', botName, false);
        if (botProfile.bonusStartGold > 0) {
          primaryBot.gold += botProfile.bonusStartGold;
        }
        participants = [player, primaryBot];
      }

      const startLog =
        gameMode === CONFIG.MODE_8P
          ? activeRankKey === 'nguoi-giu-cua'
            ? 'VÁN QUA CỔNG 8 NGƯỜI! Xếp hạng Top 3 trở lên trước 7 Bot Giữ Cửa để lên Cao Thủ! Vòng 1 (PvE): Mua tướng, đặt lên bàn rồi bấm Đấu!'
            : 'Chế độ 8 người (1 bạn + 7 Bot) — Bể tướng dùng chung! Vòng 1 (PvE): Mua tướng, đặt lên bàn rồi bấm Đấu!'
          : activeRankKey === 'nguoi-giu-cua'
          ? 'VÁN QUA CỔNG! Thắng Người Giữ Cửa để thăng hạng Cao Thủ! Vòng 1 (PvE): Mua tướng, đặt lên bàn rồi bấm Đấu!'
          : 'Vòng 1 (PvE): Mua tướng, đặt lên bàn cờ rồi bấm Đấu!';

      this.state = {
        mode: gameMode, // '1v1' | '8p'
        round: 1,
        phase: 'prep', // 'prep' | 'battle' | 'gameover'
        gameResult: null,
        playerPlacement: null,
        rankUpdate: null,
        botRankKey: activeRankKey,
        pool,
        participants,
        player,
        bot: primaryBot,
        pairings: [],
        scoutingId: null, // id bên đang xem đội hình ở giai đoạn chuẩn bị (null = bàn của mình)
        selected: null, // { zone: 'bench'|'board', index?, row?, col? }
        selectedItemIndex: null, // index trong player.inventory đang chọn để gắn
        pendingItemPick: null, // [compId1, compId2, compId3] sau khi thắng Boss
        playerMatchStats: {}, // { [unitId]: { unitId, name, star, items, damageDealt, damageTaken, healingDone } }
        lastLog: startLog,
      };

      // Roll shop ban đầu từ bể chung cho mọi bên & cho các bot chuẩn bị vòng 1
      rollShopFor(this.state, player);
      if (gameMode === CONFIG.MODE_8P) {
        for (let i = 1; i < participants.length; i++) {
          const b = participants[i];
          rollShopFor(this.state, b);
          if (CLVT.Bot && CLVT.Bot.isImplemented) {
            CLVT.Bot.takePrepTurn(this, b);
          }
        }
      } else {
        rollShopFor(this.state, primaryBot);
        if (CLVT.Bot && CLVT.Bot.isImplemented) {
          CLVT.Bot.initBot(primaryBot, activeRankKey);
          CLVT.Bot.takePrepTurn(this, primaryBot);
        }
      }
      return this.state;
    },

    isEightPlayerMode() {
      return Boolean(this.state && this.state.mode === CONFIG.MODE_8P);
    },

    getParticipantById(id) {
      if (!this.state || !this.state.participants) return null;
      return this.state.participants.find((p) => p.id === id) || null;
    },

    // Trả toàn bộ tướng trên bàn + hàng chờ của 1 bên về bể tướng chung (dùng khi bot bị loại)
    returnActorUnitsToPool(actor) {
      if (!this.state || !actor) return 0;
      let returnedCopies = 0;
      for (let r = 0; r < actor.board.length; r++) {
        for (let c = 0; c < actor.board[r].length; c++) {
          const inst = actor.board[r][c];
          if (inst) {
            const copies = CONFIG.POOL_RETURN_BY_STAR[inst.star] || 1;
            this.state.pool[inst.unitId] = (this.state.pool[inst.unitId] || 0) + copies;
            returnedCopies += copies;
            actor.board[r][c] = null;
          }
        }
      }
      for (let i = 0; i < actor.bench.length; i++) {
        const inst = actor.bench[i];
        if (inst) {
          const copies = CONFIG.POOL_RETURN_BY_STAR[inst.star] || 1;
          this.state.pool[inst.unitId] = (this.state.pool[inst.unitId] || 0) + copies;
          returnedCopies += copies;
          actor.bench[i] = null;
        }
      }
      actor.inventory = [];
      actor.shop = [];
      return returnedCopies;
    },

    // Bảng xếp hạng tạm tính / cuối ván của tất cả các bên
    getStandings() {
      if (!this.state || !this.state.participants) return [];
      const list = this.state.participants.map((p, idx) => ({ p, idx }));
      list.sort((a, b) => {
        const pa = a.p;
        const pb = b.p;
        // Bên còn sống xếp trên bên đã loại
        if (pa.alive !== pb.alive) return pa.alive ? -1 : 1;
        if (pa.alive) {
          // Còn sống: xếp theo máu giảm dần
          if (pb.hp !== pa.hp) return pb.hp - pa.hp;
          return a.idx - b.idx;
        }
        // Đã loại: ưu tiên placement nếu đã gán, sau đó vòng loại muộn hơn, rồi máu ít âm hơn
        if (pa.placement != null && pb.placement != null && pa.placement !== pb.placement) {
          return pa.placement - pb.placement;
        }
        const ra = pa.eliminatedRound || 0;
        const rb = pb.eliminatedRound || 0;
        if (rb !== ra) return rb - ra;
        const ha = pa.eliminatedHp != null ? pa.eliminatedHp : pa.hp;
        const hb = pb.eliminatedHp != null ? pb.eliminatedHp : pb.hp;
        if (hb !== ha) return hb - ha;
        return a.idx - b.idx;
      });

      return list.map((entry, i) => {
        const p = entry.p;
        const fInfo = p.mainFaction && DATA.FACTIONS[p.mainFaction];
        return {
          rank: p.placement != null ? p.placement : i + 1,
          id: p.id,
          name: p.name,
          isPlayer: p.isPlayer,
          hp: p.hp,
          alive: p.alive,
          eliminatedRound: p.eliminatedRound,
          mainFaction: p.mainFaction,
          factionName: fInfo ? fInfo.name : null,
          participant: p,
        };
      });
    },

    // Kiểm tra bảo toàn tổng số bản sao trong bể tướng chung + toàn bộ các bên
    getPoolIntegrityReport() {
      const s = this.state;
      const inHands = {};
      (s.participants || []).forEach((actor) => {
        this.getAllOwnedUnits(actor).forEach(({ inst }) => {
          const copies = CONFIG.POOL_RETURN_BY_STAR[inst.star] || 1;
          inHands[inst.unitId] = (inHands[inst.unitId] || 0) + copies;
        });
      });
      const issues = [];
      DATA.UNITS.forEach((u) => {
        const expected = CONFIG.POOL_COPIES_BY_COST[u.cost] || 0;
        const inPool = s.pool[u.id] || 0;
        const owned = inHands[u.id] || 0;
        if (inPool < 0 || inPool + owned !== expected) {
          issues.push({ unitId: u.id, expected, inPool, owned });
        }
      });
      return { ok: issues.length === 0, issues };
    },

    isPveRound(round = this.state.round) {
      return CONFIG.PVE_ROUNDS.includes(round);
    },

    isMiniPveRound(round = this.state.round) {
      return Boolean(CONFIG.PVE_MINI_ROUNDS && CONFIG.PVE_MINI_ROUNDS.includes(round));
    },

    isAnyPveRound(round = this.state.round) {
      return this.isPveRound(round) || this.isMiniPveRound(round);
    },

    isBossRound(round = this.state.round) {
      return CONFIG.PVE_BOSS_ROUNDS.includes(round);
    },

    getUnitAt(actor, loc) {
      if (!loc) return null;
      if (loc.zone === 'bench') return actor.bench[loc.index] || null;
      if (loc.zone === 'board') {
        return (actor.board[loc.row] && actor.board[loc.row][loc.col]) || null;
      }
      return null;
    },

    setUnitAt(actor, loc, inst) {
      if (loc.zone === 'bench') {
        actor.bench[loc.index] = inst;
      } else if (loc.zone === 'board') {
        actor.board[loc.row][loc.col] = inst;
      }
    },

    moveOrSwapUnit(actor, from, to) {
      if (this.state.phase !== 'prep') {
        return { ok: false, message: 'Không thể xếp đội hình khi đang giao tranh.' };
      }
      if (!from || !to) return { ok: false, message: 'Vị trí không hợp lệ.' };
      if (
        from.zone === to.zone &&
        from.index === to.index &&
        from.row === to.row &&
        from.col === to.col
      ) {
        return { ok: true, message: '' };
      }

      const fromUnit = this.getUnitAt(actor, from);
      const toUnit = this.getUnitAt(actor, to);
      if (!fromUnit) return { ok: false, message: 'Không có tướng ở ô nguồn.' };

      if (from.zone === 'bench' && to.zone === 'board' && !toUnit) {
        const onBoard = getBoardUnitCount(actor);
        if (onBoard >= actor.level) {
          return {
            ok: false,
            message: `Đã đạt giới hạn tướng ra sân (${onBoard}/${actor.level}). Hãy lên cấp hoặc đổi chỗ tướng trên bàn.`,
          };
        }
      }

      this.setUnitAt(actor, to, fromUnit);
      this.setUnitAt(actor, from, toUnit);

      const unitData = DATA.getUnitById(fromUnit.unitId);
      const msg =
        to.zone === 'board'
          ? `Đã đặt ${unitData.name} lên bàn cờ (hàng ${to.row + 1}, cột ${to.col + 1}).`
          : `Đã đưa ${unitData.name} về hàng chờ (ô ${to.index + 1}).`;
      if (actor.id === 'player') {
        this.state.selected = null;
        this.state.lastLog = msg;
      }
      return { ok: true, message: msg };
    },

    // =========================================================================
    // KHO ĐỒ & TRANG BỊ (gắn / tháo / tự ghép 9 công thức)
    // =========================================================================
    equipItem(actor, invIndex, unitLoc) {
      if (this.state.phase !== 'prep' && actor.id === 'player') {
        return { ok: false, message: 'Chỉ được gắn/tháo trang bị ngoài trận (giai đoạn chuẩn bị).' };
      }
      if (invIndex < 0 || invIndex >= actor.inventory.length) {
        return { ok: false, message: 'Không tìm thấy trang bị trong kho đồ.' };
      }
      const inst = this.getUnitAt(actor, unitLoc);
      if (!inst) return { ok: false, message: 'Không tìm thấy tướng để gắn trang bị.' };
      if (!inst.items) inst.items = [];

      const itemId = actor.inventory[invIndex];
      const itemDef = DATA.getItemById(itemId);
      const unitDef = DATA.getUnitById(inst.unitId);
      if (!itemDef || !unitDef) return { ok: false, message: 'Dữ liệu không hợp lệ.' };

      // Kiểm tra tự ghép với linh kiện đang có trên cùng 1 tướng (6 cặp giống nhau + 3 cặp khác nhau)
      if (itemDef.type === 'component') {
        for (let i = 0; i < inst.items.length; i++) {
          const combinedId = DATA.findItemRecipe(inst.items[i], itemId);
          if (combinedId) {
            const combinedDef = DATA.getItemById(combinedId);
            inst.items[i] = combinedId;
            actor.inventory.splice(invIndex, 1);
            const msg = `GHÉP ĐỒ: ${unitDef.name} ghép thành ${combinedDef.icon} ${combinedDef.name}!`;
            if (actor.id === 'player') {
              this.state.selectedItemIndex = null;
              this.state.lastLog = msg;
            }
            return { ok: true, combined: true, combinedId, message: msg };
          }
        }
      }

      if (inst.items.length >= CONFIG.MAX_ITEMS_PER_UNIT) {
        return {
          ok: false,
          message: `${unitDef.name} đã cầm tối đa ${CONFIG.MAX_ITEMS_PER_UNIT} trang bị.`,
        };
      }

      actor.inventory.splice(invIndex, 1);
      inst.items.push(itemId);

      let extra = '';
      if (itemDef.type === 'faction') {
        extra =
          itemDef.faction === unitDef.faction
            ? ' (Nội tại phe ĐÃ KÍCH HOẠT!)'
            : ' (Khác phe: chỉ cộng chỉ số, chưa kích nội tại)';
      }

      const msg = `Đã gắn ${itemDef.icon} ${itemDef.name} cho ${unitDef.name}${extra}.`;
      if (actor.id === 'player') {
        this.state.selectedItemIndex = null;
        this.state.lastLog = msg;
      }
      return { ok: true, combined: false, message: msg };
    },

    unequipItem(actor, unitLoc, itemSlotIndex) {
      if (this.state.phase !== 'prep' && actor.id === 'player') {
        return { ok: false, message: 'Chỉ được tháo trang bị ngoài trận (giai đoạn chuẩn bị).' };
      }
      const inst = this.getUnitAt(actor, unitLoc);
      if (!inst || !inst.items || itemSlotIndex < 0 || itemSlotIndex >= inst.items.length) {
        return { ok: false, message: 'Ô trang bị không hợp lệ.' };
      }

      const [removedId] = inst.items.splice(itemSlotIndex, 1);
      actor.inventory.push(removedId);
      const itemDef = DATA.getItemById(removedId);
      const unitDef = DATA.getUnitById(inst.unitId);
      const msg = `Đã tháo ${itemDef.icon} ${itemDef.name} từ ${unitDef.name} về kho đồ.`;
      if (actor.id === 'player') this.state.lastLog = msg;
      return { ok: true, itemId: removedId, message: msg };
    },

    pickBossItem(choiceIndex) {
      const choices = this.state.pendingItemPick;
      if (!choices || !choices.length) {
        return { ok: false, message: 'Không có bảng chọn trang bị.' };
      }
      const idx =
        typeof choiceIndex === 'number' && choiceIndex >= 0 && choiceIndex < choices.length
          ? choiceIndex
          : Math.floor(Math.random() * choices.length);
      const pickedId = choices[idx];
      this.state.player.inventory.push(pickedId);
      this.state.pendingItemPick = null;
      const def = DATA.getItemById(pickedId);
      const msg = `Đã nhận ${def.icon} ${def.name} vào kho đồ!`;
      this.state.lastLog = msg;
      return { ok: true, itemId: pickedId, message: msg };
    },

    // =========================================================================
    // GỘP SAO & DỒN TRANG BỊ
    // =========================================================================
    getAllOwnedUnits(actor) {
      const list = [];
      for (let r = 0; r < CONFIG.BOARD_ROWS_PER_SIDE; r++) {
        for (let c = 0; c < CONFIG.BOARD_COLS; c++) {
          if (actor.board[r][c]) {
            list.push({ loc: { zone: 'board', row: r, col: c }, inst: actor.board[r][c] });
          }
        }
      }
      for (let i = 0; i < CONFIG.BENCH_SLOTS; i++) {
        if (actor.bench[i]) {
          list.push({ loc: { zone: 'bench', index: i }, inst: actor.bench[i] });
        }
      }
      return list;
    },

    mergeItemsOntoKeeper(actor, keeper, absorbedList) {
      if (!keeper.items) keeper.items = [];
      const combinedPool = keeper.items.slice();
      absorbedList.forEach((inst) => {
        if (inst && inst.items && inst.items.length) {
          inst.items.forEach((id) => combinedPool.push(id));
        }
      });
      keeper.items = combinedPool.slice(0, CONFIG.MAX_ITEMS_PER_UNIT);
      // Đồ thừa quá 3 món trả về kho đồ
      for (let i = CONFIG.MAX_ITEMS_PER_UNIT; i < combinedPool.length; i++) {
        actor.inventory.push(combinedPool[i]);
      }
    },

    tryAutoMerge(actor) {
      const merges = [];
      let mergedAny = true;

      while (mergedAny) {
        mergedAny = false;
        const owned = this.getAllOwnedUnits(actor);
        const groups = {};

        for (let i = 0; i < owned.length; i++) {
          const item = owned[i];
          if (item.inst.star >= CONFIG.MAX_STAR) continue;
          const key = `${item.inst.unitId}|${item.inst.star}`;
          if (!groups[key]) groups[key] = [];
          groups[key].push(item);
        }

        const keys = Object.keys(groups);
        for (let i = 0; i < keys.length; i++) {
          const group = groups[keys[i]];
          if (group.length >= CONFIG.STAR_MERGE_COUNT) {
            const keeper = group[0];
            const absorbed = [];
            keeper.inst.star += 1;
            for (let k = 1; k < CONFIG.STAR_MERGE_COUNT; k++) {
              absorbed.push(group[k].inst);
              this.setUnitAt(actor, group[k].loc, null);
            }
            this.mergeItemsOntoKeeper(actor, keeper.inst, absorbed);
            merges.push({
              unitId: keeper.inst.unitId,
              newStar: keeper.inst.star,
              loc: keeper.loc,
            });
            mergedAny = true;
            break;
          }
        }
      }

      if (actor.id === 'player' && merges.length > 0) {
        this.state.selected = null;
      }
      return merges;
    },

    computeSynergies(board) {
      const seenUnitIds = new Set();
      const factionCounts = {};
      const classCounts = {};

      for (let r = 0; r < CONFIG.BOARD_ROWS_PER_SIDE; r++) {
        for (let c = 0; c < CONFIG.BOARD_COLS; c++) {
          const inst = board[r] && board[r][c];
          if (!inst) continue;
          if (seenUnitIds.has(inst.unitId)) continue;
          seenUnitIds.add(inst.unitId);

          const def = DATA.getUnitById(inst.unitId);
          if (!def) continue;
          factionCounts[def.faction] = (factionCounts[def.faction] || 0) + 1;
          classCounts[def.classId] = (classCounts[def.classId] || 0) + 1;
        }
      }

      const factions = {};
      const factionList = [];
      Object.keys(factionCounts).forEach((fId) => {
        const count = factionCounts[fId];
        const fDef = DATA.getFactionById(fId);
        if (!fDef) return;
        const tier = count >= 5 ? 5 : count >= 4 ? 4 : count >= 3 ? 3 : 0;
        const bonusMap =
          fDef.sizeType === 5
            ? CONFIG.FACTION_SYNERGY_BONUS_5_UNITS
            : CONFIG.FACTION_SYNERGY_BONUS_8_UNITS;
        const statBonus = tier ? bonusMap[tier] || 0 : 0;
        const hiddenActive = count >= 5;
        const entry = {
          id: fId,
          name: fDef.name,
          color: fDef.color,
          count,
          tier,
          statBonus,
          hiddenActive,
          hiddenName: fDef.hiddenSynergy ? fDef.hiddenSynergy.name : '',
          hiddenDesc: fDef.hiddenSynergy ? fDef.hiddenSynergy.desc : '',
        };
        factions[fId] = entry;
        factionList.push(entry);
      });

      const classes = {};
      const classList = [];
      Object.keys(classCounts).forEach((cId) => {
        const count = classCounts[cId];
        const cDef = DATA.getClassById(cId);
        if (!cDef) return;
        const tier = count >= 4 ? 4 : count >= 3 ? 3 : count >= 2 ? 2 : 0;
        const hiddenActive = count >= 4;
        const entry = {
          id: cId,
          name: cDef.name,
          count,
          tier,
          hiddenActive,
          hiddenName: cDef.synergy[4] ? cDef.synergy[4].hiddenName : '',
          hiddenDesc: cDef.synergy[4] ? cDef.synergy[4].label : '',
        };
        classes[cId] = entry;
        classList.push(entry);
      });

      factionList.sort((a, b) => b.tier - a.tier || b.count - a.count);
      classList.sort((a, b) => b.tier - a.tier || b.count - a.count);

      return { factions, classes, factionList, classList };
    },

    // =========================================================================
    // MUA / BÁN / REROLL / XP
    // =========================================================================
    buyFromShop(actor, slotIndex) {
      const slot = actor.shop[slotIndex];
      if (!slot || slot.bought) return { ok: false, message: 'Ô shop này trống hoặc đã mua.' };
      const unit = DATA.getUnitById(slot.unitId);
      if (!unit) return { ok: false, message: 'Không tìm thấy dữ liệu tướng.' };
      if ((this.state.pool[unit.id] || 0) <= 0) {
        return { ok: false, message: `${unit.name} đã hết trong bể tướng.` };
      }
      if (actor.gold < unit.cost) {
        return { ok: false, message: `Không đủ vàng (cần ${unit.cost}v, đang có ${actor.gold}v).` };
      }

      const emptyBenchIndex = actor.bench.indexOf(null);
      const existingOneStars = this.getAllOwnedUnits(actor).filter(
        (item) => item.inst.unitId === unit.id && item.inst.star === 1
      );
      const canMergeDirectly =
        emptyBenchIndex === -1 && existingOneStars.length >= CONFIG.STAR_MERGE_COUNT - 1;

      if (emptyBenchIndex === -1 && !canMergeDirectly) {
        return { ok: false, message: `Hàng chờ đã đầy (${CONFIG.BENCH_SLOTS}/${CONFIG.BENCH_SLOTS}).` };
      }

      actor.gold -= unit.cost;
      this.state.pool[unit.id] -= 1;
      slot.bought = true;

      let merges = [];
      let instance = null;

      if (canMergeDirectly) {
        const keeper = existingOneStars[0];
        keeper.inst.star += 1;
        this.mergeItemsOntoKeeper(actor, keeper.inst, [existingOneStars[1].inst]);
        this.setUnitAt(actor, existingOneStars[1].loc, null);
        merges.push({ unitId: unit.id, newStar: keeper.inst.star, loc: keeper.loc });
        merges = merges.concat(this.tryAutoMerge(actor));
        instance = keeper.inst;
      } else {
        instance = createUnitInstance(unit.id, 1, []);
        actor.bench[emptyBenchIndex] = instance;
        merges = this.tryAutoMerge(actor);
      }

      let msg = `Đã mua ${unit.name} (-${unit.cost}v). Còn trong bể: ${this.state.pool[unit.id]}.`;
      if (merges.length > 0) {
        const lastMerge = merges[merges.length - 1];
        const mUnit = DATA.getUnitById(lastMerge.unitId);
        msg += ` ★ GỘP SAO: ${mUnit.name} lên ${lastMerge.newStar}★!`;
      }

      if (actor.id === 'player') this.state.lastLog = msg;
      return { ok: true, message: msg, instance, benchIndex: emptyBenchIndex, merges };
    },

    sellUnit(actor, location) {
      if (!location) return { ok: false, message: 'Chưa chọn tướng để bán.' };

      let instance = null;
      if (location.zone === 'bench') {
        instance = actor.bench[location.index];
        if (!instance) return { ok: false, message: 'Ô hàng chờ trống.' };
        actor.bench[location.index] = null;
      } else if (location.zone === 'board') {
        instance = actor.board[location.row] && actor.board[location.row][location.col];
        if (!instance) return { ok: false, message: 'Ô bàn cờ trống.' };
        actor.board[location.row][location.col] = null;
      } else {
        return { ok: false, message: 'Chỉ có thể bán tướng trên hàng chờ hoặc bàn cờ.' };
      }

      // Trả toàn bộ trang bị trên người tướng về kho đồ
      const returnedItems = instance.items ? instance.items.slice() : [];
      returnedItems.forEach((id) => actor.inventory.push(id));

      const unit = DATA.getUnitById(instance.unitId);
      const refund = getSellValue(instance);
      const copiesReturned = CONFIG.POOL_RETURN_BY_STAR[instance.star] || 1;

      actor.gold += refund;
      this.state.pool[instance.unitId] = (this.state.pool[instance.unitId] || 0) + copiesReturned;

      if (actor.id === 'player') {
        this.state.selected = null;
        const itemNote = returnedItems.length > 0 ? ` • Trả ${returnedItems.length} trang bị về kho` : '';
        this.state.lastLog = `Đã bán ${unit.name} (${instance.star}★) nhận +${refund}v${itemNote}.`;
      }

      return { ok: true, refund, copiesReturned, returnedItems, unit };
    },

    rerollShop(actor) {
      if (actor.gold < CONFIG.REROLL_COST) {
        return { ok: false, message: `Không đủ vàng để làm mới shop (cần ${CONFIG.REROLL_COST}v).` };
      }
      actor.gold -= CONFIG.REROLL_COST;
      rollShopFor(this.state, actor);
      const msg = `Đã làm mới shop (-${CONFIG.REROLL_COST}v).`;
      if (actor.id === 'player') this.state.lastLog = msg;
      return { ok: true, message: msg };
    },

    buyXp(actor) {
      if (actor.level >= CONFIG.MAX_LEVEL) {
        return { ok: false, message: `Đã đạt cấp tối đa (Lv.${CONFIG.MAX_LEVEL}).` };
      }
      if (actor.gold < CONFIG.BUY_XP_COST) {
        return { ok: false, message: `Không đủ vàng mua XP (cần ${CONFIG.BUY_XP_COST}v).` };
      }
      actor.gold -= CONFIG.BUY_XP_COST;
      const result = addXp(actor, CONFIG.BUY_XP_AMOUNT);
      const msg = result.leveledUp
        ? `Mua +${CONFIG.BUY_XP_AMOUNT} XP (-${CONFIG.BUY_XP_COST}v) → Lên cấp ${actor.level}!`
        : `Mua +${CONFIG.BUY_XP_AMOUNT} XP (-${CONFIG.BUY_XP_COST}v).`;
      if (actor.id === 'player') this.state.lastLog = msg;
      return { ok: true, message: msg, ...result };
    },

    // =========================================================================
    // TRỪ MÁU, RƠI ĐỒ, BOT PVE NỀN & KẾT THÚC VÁN
    // =========================================================================
    getRoundBaseDamage(round) {
      const m = CONFIG.ROUND_DAMAGE_MILESTONES.find(
        (x) => round >= x.minRound && round <= x.maxRound
      );
      return m ? m.baseDamage : 0;
    },

    calculateHpLoss(round, opponentSurvivingStars, isDraw = false) {
      const base = this.getRoundBaseDamage(round);
      const raw = (isDraw ? base * 2 : base) + Math.max(0, opponentSurvivingStars);
      return Math.min(CONFIG.MAX_HP_LOSS_PER_ROUND, raw);
    },

    applyEconomyForActor(actor, outcome, isPve, isBoss, isMiniPve) {
      const interest = calculateInterest(actor.gold);
      const baseIncome = CONFIG.BASE_INCOME_PER_ROUND;
      let winBonus = 0;
      let pveBonus = 0;
      let streakBonus = 0;

      if (isPve || isMiniPve) {
        if (outcome === 'win') {
          if (isMiniPve) {
            pveBonus += CONFIG.PVE_MINI_WIN_GOLD || 3;
          } else {
            pveBonus += CONFIG.PVE_WIN_GOLD;
            if (isBoss) pveBonus += CONFIG.PVE_BOSS_BONUS_GOLD;
          }
        }
      } else {
        if (outcome === 'win') {
          winBonus = CONFIG.WIN_BONUS_GOLD;
          actor.winStreak += 1;
          actor.lossStreak = 0;
          if (actor.winStreak >= CONFIG.STREAK_THRESHOLD) {
            streakBonus = CONFIG.STREAK_BONUS_GOLD;
          }
        } else if (outcome === 'lose') {
          actor.lossStreak += 1;
          actor.winStreak = 0;
          if (actor.lossStreak >= CONFIG.STREAK_THRESHOLD) {
            streakBonus = CONFIG.STREAK_BONUS_GOLD;
          }
        } else {
          actor.winStreak = 0;
          actor.lossStreak = 0;
        }
      }

      const totalGoldGained = baseIncome + interest + winBonus + pveBonus + streakBonus;
      actor.gold += totalGoldGained;
      const xpResult = addXp(actor, CONFIG.AUTO_XP_PER_ROUND);

      return {
        baseIncome,
        interest,
        winBonus,
        pveBonus,
        streakBonus,
        totalGoldGained,
        leveledUp: xpResult.leveledUp,
      };
    },

    grantPveDrops(actor, round, outcome) {
      const dropped = [];
      let pickChoices = null;
      if (outcome !== 'win') return { dropped, pickChoices };

      if (round === 1) {
        // Thắng V1: chắc chắn rơi 1 trang bị phe ngẫu nhiên (duy nhất cả ván) + chọn 1 trong 3 linh kiện
        if (!actor.factionDropDone) {
          actor.factionDropDone = true;
          const fItem = pickRandom(DATA.ITEMS_BY_TYPE.faction);
          if (fItem) {
            actor.inventory.push(fItem.id);
            dropped.push(fItem.id);
          }
        }
        pickChoices = rollComponentChoices(CONFIG.BOSS_PICK_CHOICES || 3);
      } else if (this.isBossRound(round)) {
        // Thắng Boss 5/10/15/20/25/30: chọn 1 trong 3 linh kiện
        pickChoices = rollComponentChoices(CONFIG.BOSS_PICK_CHOICES || 3);
      } else if (this.isMiniPveRound(round)) {
        // Thắng Quái nhỏ 3/7/13/17/23/27: rơi thẳng 2 món ngẫu nhiên từ linh kiện + món ghép (không có đồ phe)
        const poolItems = DATA.ITEMS_BY_TYPE.component.concat(DATA.ITEMS_BY_TYPE.combined);
        const count = CONFIG.PVE_MINI_DROP_COUNT || 2;
        for (let i = 0; i < count; i++) {
          const it = pickRandom(poolItems);
          if (it) {
            actor.inventory.push(it.id);
            dropped.push(it.id);
          }
        }
      }

      return { dropped, pickChoices };
    },

    simulateBotPveRoundFor(bot, round) {
      const isBossPve = this.isPveRound(round);
      const isMini = this.isMiniPveRound(round);
      if (!isBossPve && !isMini) return { outcome: 'win', hpLoss: 0 };

      if (!CLVT.Battle || !CLVT.Battle.simulateSync) return { outcome: 'win', hpLoss: 0 };
      const opts = isMini
        ? { pveMiniWave: DATA.getPveMiniWaveByRound(round), round }
        : { pveMonster: DATA.getPveMonsterByRound(round), round };

      const sim = CLVT.Battle.simulateSync(bot.board, null, opts);
      let hpLoss = 0;
      if (sim.outcome === 'win') {
        const res = this.grantPveDrops(bot, round, 'win');
        if (res.pickChoices && res.pickChoices.length) {
          // Bot tự chọn 1 linh kiện (ưu tiên linh kiện ghép được nếu rank cao)
          const chosen =
            CLVT.Bot && CLVT.Bot.chooseLootComponent
              ? CLVT.Bot.chooseLootComponent(bot, res.pickChoices)
              : res.pickChoices[0];
          bot.inventory.push(chosen);
        }
      } else {
        // Bot thua quái PvE cũng bị trừ máu đúng luật
        hpLoss = this.calculateHpLoss(
          round,
          isMini ? sim.enemySurvivingStars : 1,
          sim.outcome === 'draw'
        );
      }
      return { outcome: sim.outcome, hpLoss };
    },

    simulateBotPveRound(round) {
      const bot = this.state.bot;
      const res = this.simulateBotPveRoundFor(bot, round);
      if (res.hpLoss > 0) {
        bot.hp = Math.max(0, bot.hp - res.hpLoss);
      }
      return res.outcome;
    },

    // =========================================================================
    // ENGINE VÒNG ĐẤU 8 NGƯỜI (GHÉP CẶP, BÓNG MA, MÔ PHỎNG NỀN, LOẠI & XẾP HẠNG)
    // =========================================================================
    cloneBoardSnapshot(board) {
      if (!board) return createEmptyBoard();
      return board.map((row) =>
        row.map((inst) =>
          inst
            ? {
                uid: `${inst.uid}_ghost`,
                unitId: inst.unitId,
                star: inst.star,
                items: (inst.items || []).slice(),
              }
            : null
        )
      );
    },

    generateRoundPairings(round = this.state.round) {
      const s = this.state;
      if (!this.isEightPlayerMode()) return [];
      s.participants.forEach((p) => {
        p.currentOpponentId = null;
        p.isGhostOpponent = false;
      });

      if (this.isAnyPveRound(round)) {
        s.pairings = [];
        return [];
      }

      const alive = s.participants.filter((p) => p.alive);
      if (alive.length <= 1) {
        s.pairings = [];
        return [];
      }

      const shuffle = (arr) => {
        const out = arr.slice();
        for (let i = out.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          const tmp = out[i];
          out[i] = out[j];
          out[j] = tmp;
        }
        return out;
      };

      let bestPairings = null;
      let bestRematches = Infinity;

      const buildAttempt = () => {
        const poolAlive = shuffle(alive);
        let ghostSolo = null;
        if (poolAlive.length % 2 === 1) {
          // Ưu tiên chọn bên vòng trước chưa đánh bóng ma
          const nonGhostIdx = poolAlive.findIndex((p) => !p.wasGhostLastRound);
          const pickIdx = nonGhostIdx !== -1 ? nonGhostIdx : 0;
          ghostSolo = poolAlive.splice(pickIdx, 1)[0];
        }

        // Ghép cặp phần chẵn còn lại (tránh gặp lại lastOpponentId)
        const remaining = poolAlive.slice();
        const pairs = [];
        let rematches = 0;

        while (remaining.length >= 2) {
          const a = remaining.shift();
          let partnerIdx = remaining.findIndex(
            (cand) => a.lastOpponentId !== cand.id && cand.lastOpponentId !== a.id
          );
          if (partnerIdx === -1) {
            partnerIdx = 0;
            rematches++;
          }
          const b = remaining.splice(partnerIdx, 1)[0];
          pairs.push({ aId: a.id, bId: b.id, isGhost: false });
        }

        if (ghostSolo) {
          const others = alive.filter((p) => p.id !== ghostSolo.id);
          const freshOthers = others.filter((p) => p.id !== ghostSolo.lastOpponentId);
          const sourceList = freshOthers.length ? freshOthers : others;
          const source = sourceList[Math.floor(Math.random() * sourceList.length)];
          if (source.id === ghostSolo.lastOpponentId) rematches++;
          pairs.push({
            aId: ghostSolo.id,
            bId: source.id,
            isGhost: true,
          });
        }
        return { pairs, rematches };
      };

      const attempts = alive.length <= 2 ? 1 : 24;
      for (let t = 0; t < attempts; t++) {
        const res = buildAttempt();
        if (res.rematches < bestRematches) {
          bestRematches = res.rematches;
          bestPairings = res.pairs;
          if (bestRematches === 0) break;
        }
      }

      s.pairings = bestPairings || [];

      // Ghi nhận đối thủ hiện tại cho từng bên & cập nhật s.bot cho trận của người chơi
      s.pairings.forEach((pair) => {
        const a = this.getParticipantById(pair.aId);
        const b = this.getParticipantById(pair.bId);
        if (!a || !b) return;
        a.currentOpponentId = b.id;
        a.isGhostOpponent = Boolean(pair.isGhost);
        if (!pair.isGhost) {
          b.currentOpponentId = a.id;
          b.isGhostOpponent = false;
        }
      });

      this.syncPlayerCurrentOpponent();
      return s.pairings;
    },

    syncPlayerCurrentOpponent() {
      const s = this.state;
      if (!this.isEightPlayerMode()) return;
      const player = s.player;
      if (!player || !player.alive) return;
      const pair = (s.pairings || []).find(
        (pr) => pr.aId === player.id || (!pr.isGhost && pr.bId === player.id)
      );
      if (!pair) return;
      if (pair.aId === player.id && pair.isGhost) {
        const source = this.getParticipantById(pair.bId);
        if (source) {
          s.bot = {
            id: `${source.id}_ghost`,
            sourceId: source.id,
            name: `${source.name} (Bóng ma)`,
            hp: source.hp,
            gold: source.gold,
            level: source.level,
            board: this.cloneBoardSnapshot(source.board),
            bench: [],
            inventory: [],
            isGhostProxy: true,
          };
        }
      } else {
        const oppId = pair.aId === player.id ? pair.bId : pair.aId;
        const opp = this.getParticipantById(oppId);
        if (opp) s.bot = opp;
      }
    },

    processEliminations8p(currentRound, rawHpMap) {
      const s = this.state;
      const aliveBefore = s.participants.filter((p) => p.alive);
      const aliveCountBefore = aliveBefore.length;
      const newlyEliminated = [];

      aliveBefore.forEach((p) => {
        const rawHp = rawHpMap.has(p.id) ? rawHpMap.get(p.id) : p.hp;
        if (rawHp <= 0) {
          newlyEliminated.push({ p, rawHp });
        }
      });

      if (newlyEliminated.length === 0) return [];

      // Sắp xếp từ ít âm nhất (xếp trên) -> âm nhiều nhất (xếp dưới)
      newlyEliminated.sort((a, b) => b.rawHp - a.rawHp);

      const basePlacement = aliveCountBefore - newlyEliminated.length + 1;
      for (let i = 0; i < newlyEliminated.length; i++) {
        const item = newlyEliminated[i];
        let assignedPlacement = basePlacement + i;
        if (i > 0 && item.rawHp === newlyEliminated[i - 1].rawHp) {
          // Bằng máu nhau trong cùng 1 vòng -> xếp chung hạng
          assignedPlacement = newlyEliminated[i - 1].p.placement;
        }
        const p = item.p;
        p.alive = false;
        p.hp = 0;
        p.eliminatedRound = currentRound;
        p.eliminatedHp = item.rawHp;
        p.placement = assignedPlacement;

        // Trả toàn bộ tướng của bên bị loại về bể tướng chung
        this.returnActorUnitsToPool(p);
      }

      return newlyEliminated.map((x) => x.p);
    },

    simulateRemainingLobbyToEnd(startRound) {
      const s = this.state;
      let simRound = startRound;
      const maxSimRound = Math.max(60, startRound + 40);

      while (simRound < maxSimRound) {
        const alive = s.participants.filter((p) => p.alive);
        if (alive.length <= 1) break;

        // Sang vòng mới cho các bot còn sống
        simRound += 1;
        const isPve = this.isPveRound(simRound);
        const isBoss = this.isBossRound(simRound);
        const isMiniPve = this.isMiniPveRound(simRound);
        const anyPve = isPve || isMiniPve;

        alive.forEach((b) => {
          rollShopFor(s, b);
          if (CLVT.Bot && CLVT.Bot.isImplemented) {
            CLVT.Bot.takePrepTurn(this, b);
          }
        });

        const roundOutcomes = new Map();
        const rawHpMap = new Map();
        alive.forEach((b) => rawHpMap.set(b.id, b.hp));

        if (anyPve) {
          alive.forEach((b) => {
            const res = this.simulateBotPveRoundFor(b, simRound);
            roundOutcomes.set(b.id, res.outcome);
            const nextHp = b.hp - res.hpLoss;
            rawHpMap.set(b.id, nextHp);
            b.hp = Math.max(0, nextHp);
          });
        } else {
          const pairs = this.generateRoundPairings(simRound);
          pairs.forEach((pair) => {
            const a = this.getParticipantById(pair.aId);
            const b = this.getParticipantById(pair.bId);
            if (!a || !b) return;
            const boardB = pair.isGhost ? this.cloneBoardSnapshot(b.board) : b.board;
            const sim = CLVT.Battle.simulateSync(a.board, boardB, { round: simRound });

            let lossA = 0;
            let lossB = 0;
            if (sim.outcome === 'lose') {
              lossA = this.calculateHpLoss(simRound, sim.enemySurvivingStars, false);
            } else if (sim.outcome === 'win') {
              lossB = this.calculateHpLoss(simRound, sim.playerSurvivingStars, false);
            } else {
              lossA = this.calculateHpLoss(simRound, sim.enemySurvivingStars, true);
              lossB = this.calculateHpLoss(simRound, sim.playerSurvivingStars, true);
            }

            const nextHpA = a.hp - lossA;
            rawHpMap.set(a.id, nextHpA);
            a.hp = Math.max(0, nextHpA);
            roundOutcomes.set(a.id, sim.outcome);
            a.lastOpponentId = b.id;
            a.wasGhostLastRound = Boolean(pair.isGhost);

            if (!pair.isGhost) {
              const nextHpB = b.hp - lossB;
              rawHpMap.set(b.id, nextHpB);
              b.hp = Math.max(0, nextHpB);
              const outB = sim.outcome === 'win' ? 'lose' : sim.outcome === 'lose' ? 'win' : 'draw';
              roundOutcomes.set(b.id, outB);
              b.lastOpponentId = a.id;
              b.wasGhostLastRound = false;
            }
          });
        }

        this.processEliminations8p(simRound, rawHpMap);

        const stillAlive = s.participants.filter((p) => p.alive);
        if (stillAlive.length <= 1) break;

        stillAlive.forEach((b) => {
          const out = roundOutcomes.get(b.id) || 'draw';
          this.applyEconomyForActor(b, out, isPve, isBoss, isMiniPve);
        });
      }

      // Gán hạng cuối cho bên còn sống sót cuối cùng (hoặc còn nhiều hơn 1 nếu chạm trần vòng)
      const survivors = s.participants.filter((p) => p.alive);
      if (survivors.length === 1) {
        survivors[0].placement = 1;
      } else if (survivors.length > 1) {
        survivors.sort((a, b) => b.hp - a.hp);
        survivors.forEach((p, idx) => {
          p.placement = idx + 1;
        });
      }
      return simRound;
    },

    resolveRoundResult8p(playerBattleState) {
      this.recordPlayerBattleStats(playerBattleState);
      const s = this.state;
      const player = s.player;
      const currentRound = s.round;
      const isPve = this.isPveRound(currentRound);
      const isBoss = this.isBossRound(currentRound);
      const isMiniPve = this.isMiniPveRound(currentRound);
      const anyPve = isPve || isMiniPve;
      const outcome = playerBattleState.outcome;

      const alive = s.participants.filter((p) => p.alive);
      const roundOutcomes = new Map();
      const rawHpMap = new Map();
      alive.forEach((p) => rawHpMap.set(p.id, p.hp));

      let playerHpLoss = 0;
      let oppHpLoss = 0;
      let playerOppName = s.bot ? s.bot.name : 'Địch';

      if (anyPve) {
        // 1. Trận PvE của người chơi
        const surv = isMiniPve ? playerBattleState.enemySurvivingStars : 1;
        if (outcome === 'lose') {
          playerHpLoss = this.calculateHpLoss(currentRound, surv, false);
        } else if (outcome === 'draw') {
          playerHpLoss = this.calculateHpLoss(currentRound, surv, true);
        }
        const nextPlayerHp = player.hp - playerHpLoss;
        rawHpMap.set(player.id, nextPlayerHp);
        player.hp = Math.max(0, nextPlayerHp);
        roundOutcomes.set(player.id, outcome);

        // 2. Tất cả các bot còn sống đánh phần quái của mình
        alive.forEach((b) => {
          if (b.isPlayer) return;
          const res = this.simulateBotPveRoundFor(b, currentRound);
          roundOutcomes.set(b.id, res.outcome);
          const nextHp = b.hp - res.hpLoss;
          rawHpMap.set(b.id, nextHp);
          b.hp = Math.max(0, nextHp);
        });
      } else {
        // Vòng thường PvP: đảm bảo đã có ghép cặp
        if (!s.pairings || s.pairings.length === 0) {
          this.generateRoundPairings(currentRound);
        }

        s.pairings.forEach((pair) => {
          const a = this.getParticipantById(pair.aId);
          const b = this.getParticipantById(pair.bId);
          if (!a || !b) return;

          const playerIsA = a.id === player.id;
          const playerIsB = !pair.isGhost && b.id === player.id;

          if (playerIsA || playerIsB) {
            const opp = playerIsA ? b : a;
            playerOppName = pair.isGhost ? `${opp.name} (Bóng ma)` : opp.name;
            let lossP = 0;
            let lossO = 0;
            if (outcome === 'lose') {
              lossP = this.calculateHpLoss(currentRound, playerBattleState.enemySurvivingStars, false);
            } else if (outcome === 'win') {
              lossO = this.calculateHpLoss(currentRound, playerBattleState.playerSurvivingStars, false);
            } else {
              lossP = this.calculateHpLoss(currentRound, playerBattleState.enemySurvivingStars, true);
              lossO = this.calculateHpLoss(currentRound, playerBattleState.playerSurvivingStars, true);
            }

            playerHpLoss = lossP;
            const nextPlayerHp = player.hp - lossP;
            rawHpMap.set(player.id, nextPlayerHp);
            player.hp = Math.max(0, nextPlayerHp);
            roundOutcomes.set(player.id, outcome);
            player.lastOpponentId = opp.id;
            player.wasGhostLastRound = Boolean(pair.isGhost && playerIsA);

            if (!pair.isGhost) {
              oppHpLoss = lossO;
              const nextOppHp = opp.hp - lossO;
              rawHpMap.set(opp.id, nextOppHp);
              opp.hp = Math.max(0, nextOppHp);
              const oppOut = outcome === 'win' ? 'lose' : outcome === 'lose' ? 'win' : 'draw';
              roundOutcomes.set(opp.id, oppOut);
              opp.lastOpponentId = player.id;
              opp.wasGhostLastRound = false;
            }
          } else {
            // Trận giữa 2 bot (hoặc bot vs bóng ma) — mô phỏng nền bằng engine thật
            const boardB = pair.isGhost ? this.cloneBoardSnapshot(b.board) : b.board;
            const sim = CLVT.Battle.simulateSync(a.board, boardB, { round: currentRound });
            let lossA = 0;
            let lossB = 0;
            if (sim.outcome === 'lose') {
              lossA = this.calculateHpLoss(currentRound, sim.enemySurvivingStars, false);
            } else if (sim.outcome === 'win') {
              lossB = this.calculateHpLoss(currentRound, sim.playerSurvivingStars, false);
            } else {
              lossA = this.calculateHpLoss(currentRound, sim.enemySurvivingStars, true);
              lossB = this.calculateHpLoss(currentRound, sim.playerSurvivingStars, true);
            }

            const nextHpA = a.hp - lossA;
            rawHpMap.set(a.id, nextHpA);
            a.hp = Math.max(0, nextHpA);
            roundOutcomes.set(a.id, sim.outcome);
            a.lastOpponentId = b.id;
            a.wasGhostLastRound = Boolean(pair.isGhost);

            if (!pair.isGhost) {
              const nextHpB = b.hp - lossB;
              rawHpMap.set(b.id, nextHpB);
              b.hp = Math.max(0, nextHpB);
              const outB = sim.outcome === 'win' ? 'lose' : sim.outcome === 'lose' ? 'win' : 'draw';
              roundOutcomes.set(b.id, outB);
              b.lastOpponentId = a.id;
              b.wasGhostLastRound = false;
            }
          }
        });
      }

      // Chụp bảng thống kê tướng của người chơi trước khi có thể trả tướng về bể nếu bị loại
      const summaryBeforeElim = this.getMatchSummaryList();

      // Xử lý loại & trả tướng về bể chung
      const eliminatedNow = this.processEliminations8p(currentRound, rawHpMap);
      const remainingAlive = s.participants.filter((p) => p.alive);

      // Kiểm tra kết thúc ván: còn <= 1 bên HOẶC người chơi bị loại
      if (remainingAlive.length <= 1 || !player.alive) {
        if (remainingAlive.length === 1) {
          remainingAlive[0].placement = 1;
        } else if (!player.alive && remainingAlive.length > 1) {
          // Mô phỏng nhanh các vòng còn lại trong nền để có bảng xếp hạng cuối 1-8
          // Cộng kinh tế vòng hiện tại cho các bot còn sống trước khi tiếp tục
          remainingAlive.forEach((b) => {
            const out = roundOutcomes.get(b.id) || 'draw';
            this.applyEconomyForActor(b, out, isPve, isBoss, isMiniPve);
          });
          this.simulateRemainingLobbyToEnd(currentRound);
        }

        s.phase = 'gameover';
        s.playerPlacement = player.placement || 1;
        s.gameResult = s.playerPlacement <= 4 ? 'win' : 'lose';
        s.finalStandings = this.getStandings();
        s.cachedMatchSummary = summaryBeforeElim;
        s.rankUpdate = Rank.recordMatchResult8p(s.playerPlacement);

        const endMsg =
          s.playerPlacement === 1
            ? `TOP 1 CHIẾN THẮNG SẢNH 8 NGƯỜI ở Vòng ${currentRound}! ${s.rankUpdate.note}`
            : `KẾT THÚC VÁN 8 NGƯỜI — Bạn đạt HẠNG #${s.playerPlacement} (Vòng ${currentRound}). ${s.rankUpdate.note}`;
        s.lastLog = endMsg;

        return {
          ok: true,
          gameOver: true,
          mode: CONFIG.MODE_8P,
          gameResult: s.gameResult,
          playerPlacement: s.playerPlacement,
          finalStandings: s.finalStandings,
          rankUpdate: s.rankUpdate,
          playerHpLoss,
          botHpLoss: oppHpLoss,
          eliminatedNames: eliminatedNow.map((p) => p.name),
          message: endMsg,
        };
      }

      // Rơi trang bị cho Người chơi nếu thắng vòng PvE
      let playerLoot = { dropped: [], pickChoices: null };
      if (anyPve && outcome === 'win') {
        playerLoot = this.grantPveDrops(player, currentRound, 'win');
        if (playerLoot.pickChoices) {
          s.pendingItemPick = playerLoot.pickChoices;
        }
      }

      // Cộng kinh tế & XP cho TẤT CẢ các bên còn sống
      const pEco = this.applyEconomyForActor(player, outcome, isPve, isBoss, isMiniPve);
      remainingAlive.forEach((b) => {
        if (b.isPlayer) return;
        const out = roundOutcomes.get(b.id) || 'draw';
        this.applyEconomyForActor(b, out, isPve, isBoss, isMiniPve);
      });

      // Sang vòng mới
      s.round += 1;
      s.phase = 'prep';
      s.selected = null;
      s.selectedItemIndex = null;

      remainingAlive.forEach((p) => {
        rollShopFor(s, p);
        if (!p.isPlayer && CLVT.Bot && CLVT.Bot.isImplemented) {
          CLVT.Bot.takePrepTurn(this, p);
        }
      });

      // Ghép cặp cho vòng kế tiếp (nếu là vòng thường)
      this.generateRoundPairings(s.round);

      const parts = [`+${pEco.baseIncome} gốc`];
      if (pEco.interest > 0) parts.push(`+${pEco.interest} lãi`);
      if (pEco.winBonus > 0) parts.push(`+${pEco.winBonus} thắng`);
      if (pEco.pveBonus > 0) {
        parts.push(`+${pEco.pveBonus} ${isMiniPve ? 'quái nhỏ' : isBoss ? 'Boss' : 'quái'}`);
      }
      if (pEco.streakBonus > 0) parts.push(`+${pEco.streakBonus} chuỗi`);

      const hpNote =
        playerHpLoss > 0 && oppHpLoss > 0
          ? ` • Bạn -${playerHpLoss}❤, ${playerOppName} -${oppHpLoss}❤`
          : playerHpLoss > 0
          ? ` • Bạn -${playerHpLoss}❤`
          : oppHpLoss > 0
          ? ` • ${playerOppName} -${oppHpLoss}❤`
          : '';

      const elimNote =
        eliminatedNow.length > 0
          ? ` • Loại: ${eliminatedNow.map((e) => e.name).join(', ')}`
          : '';

      const lootNames = playerLoot.dropped
        .map((id) => {
          const it = DATA.getItemById(id);
          return it ? `${it.icon}${it.name}` : id;
        })
        .join(', ');
      const lootNote = lootNames ? ` • Rơi: ${lootNames}` : '';

      const outcomeText = outcome === 'win' ? 'Thắng' : outcome === 'lose' ? 'Thua' : 'Hoà';
      const roundLabel = isMiniPve
        ? `Vòng ${currentRound} (Quái nhỏ)`
        : isPve
        ? `Vòng ${currentRound} (PvE)`
        : `Vòng ${currentRound} (vs ${playerOppName})`;
      const lvText = pEco.leveledUp ? ` • Lên Lv.${player.level}!` : '';
      const msg = `${roundLabel} [${outcomeText}]${hpNote}${elimNote}${lootNote} | +${pEco.totalGoldGained}v (${parts.join(', ')}) • +${CONFIG.AUTO_XP_PER_ROUND} XP${lvText} (Còn ${remainingAlive.length}/8)`;
      s.lastLog = msg;

      return {
        ok: true,
        gameOver: false,
        mode: CONFIG.MODE_8P,
        roundCompleted: currentRound,
        nextRound: s.round,
        playerHpLoss,
        botHpLoss: oppHpLoss,
        eliminatedNames: eliminatedNow.map((p) => p.name),
        droppedItems: playerLoot.dropped,
        pendingItemPick: s.pendingItemPick,
        ...pEco,
        message: msg,
      };
    },

    recordPlayerBattleStats(battleState) {
      if (!battleState || !battleState.units) return;
      const map = this.state.playerMatchStats || (this.state.playerMatchStats = {});
      battleState.units.forEach((u) => {
        if (u.team !== 'player' || u.isTurret || u.isPveMonster) return;
        const st = u.stats || { damageDealt: 0, damageTaken: 0, healingDone: 0 };
        if (!map[u.unitId]) {
          map[u.unitId] = {
            unitId: u.unitId,
            name: u.name,
            star: u.star,
            items: (u.items || []).slice(),
            damageDealt: 0,
            damageTaken: 0,
            healingDone: 0,
          };
        }
        const entry = map[u.unitId];
        entry.star = Math.max(entry.star, u.star);
        if (u.items && u.items.length >= entry.items.length) {
          entry.items = u.items.slice();
        }
        entry.damageDealt += Math.round(st.damageDealt || 0);
        entry.damageTaken += Math.round(st.damageTaken || 0);
        entry.healingDone += Math.round(st.healingDone || 0);
      });
    },

    getMatchSummaryList() {
      if (this.state && this.state.cachedMatchSummary) {
        return this.state.cachedMatchSummary;
      }
      const map = this.state.playerMatchStats || {};
      // Cập nhật lại trang bị & sao mới nhất đang có trên bàn/hàng chờ của người chơi
      this.getAllOwnedUnits(this.state.player).forEach(({ inst }) => {
        if (map[inst.unitId]) {
          map[inst.unitId].star = Math.max(map[inst.unitId].star, inst.star);
          map[inst.unitId].items = (inst.items || []).slice();
        }
      });
      return Object.values(map).sort((a, b) => b.damageDealt - a.damageDealt);
    },

    resolveRoundResult(battleState) {
      if (this.isEightPlayerMode()) {
        return this.resolveRoundResult8p(battleState);
      }
      this.recordPlayerBattleStats(battleState);
      const player = this.state.player;
      const bot = this.state.bot;
      const currentRound = this.state.round;
      const isPve = this.isPveRound(currentRound);
      const isBoss = this.isBossRound(currentRound);
      const isMiniPve = this.isMiniPveRound(currentRound);
      const anyPve = isPve || isMiniPve;
      const outcome = battleState.outcome;

      let playerHpLoss = 0;
      let botHpLoss = 0;

      if (anyPve) {
        const surv = isMiniPve ? battleState.enemySurvivingStars : 1;
        if (outcome === 'lose') {
          playerHpLoss = this.calculateHpLoss(currentRound, surv, false);
        } else if (outcome === 'draw') {
          playerHpLoss = this.calculateHpLoss(currentRound, surv, true);
        }
      } else {
        if (outcome === 'lose') {
          playerHpLoss = this.calculateHpLoss(currentRound, battleState.enemySurvivingStars, false);
        } else if (outcome === 'win') {
          botHpLoss = this.calculateHpLoss(currentRound, battleState.playerSurvivingStars, false);
        } else {
          playerHpLoss = this.calculateHpLoss(currentRound, battleState.enemySurvivingStars, true);
          botHpLoss = this.calculateHpLoss(currentRound, battleState.playerSurvivingStars, true);
        }
      }

      player.hp = Math.max(0, player.hp - playerHpLoss);
      bot.hp = Math.max(0, bot.hp - botHpLoss);

      // Trên vòng PvE, mô phỏng nền vòng PvE của chính Bot để Bot nhận đồ & chịu sát thương nếu thua
      let botOutcome = anyPve
        ? 'win'
        : outcome === 'win'
        ? 'lose'
        : outcome === 'lose'
        ? 'win'
        : 'draw';
      if (anyPve && player.hp > 0 && bot.hp > 0) {
        botOutcome = this.simulateBotPveRound(currentRound);
      }

      // Kiểm tra kết thúc ván
      if (player.hp <= 0 || bot.hp <= 0) {
        this.state.phase = 'gameover';
        if (player.hp <= 0 && bot.hp <= 0) {
          this.state.gameResult = 'draw';
        } else if (bot.hp <= 0) {
          this.state.gameResult = 'win';
        } else {
          this.state.gameResult = 'lose';
        }

        const rankUpdate = Rank.recordMatchResult(this.state.gameResult);
        this.state.rankUpdate = rankUpdate;

        const endMsg =
          this.state.gameResult === 'win'
            ? `CHIẾN THẮNG ở Vòng ${currentRound}! ${rankUpdate.note}`
            : this.state.gameResult === 'lose'
            ? `THẤT BẠI ở Vòng ${currentRound}. ${rankUpdate.note}`
            : `HOÀ VÁN ở Vòng ${currentRound}. ${rankUpdate.note}`;
        this.state.lastLog = endMsg;
        return {
          ok: true,
          gameOver: true,
          gameResult: this.state.gameResult,
          rankUpdate,
          playerHpLoss,
          botHpLoss,
          message: endMsg,
        };
      }

      // Rơi trang bị cho Người chơi nếu thắng vòng PvE
      let playerLoot = { dropped: [], pickChoices: null };
      if (anyPve && outcome === 'win') {
        playerLoot = this.grantPveDrops(player, currentRound, 'win');
        if (playerLoot.pickChoices) {
          this.state.pendingItemPick = playerLoot.pickChoices;
        }
      }

      // Cộng kinh tế & XP cho 2 bên
      const pEco = this.applyEconomyForActor(player, outcome, isPve, isBoss, isMiniPve);
      this.applyEconomyForActor(bot, botOutcome, isPve, isBoss, isMiniPve);

      // Sang vòng mới
      this.state.round += 1;
      this.state.phase = 'prep';
      this.state.selected = null;
      this.state.selectedItemIndex = null;
      rollShopFor(this.state, player);
      rollShopFor(this.state, bot);

      if (CLVT.Bot && CLVT.Bot.isImplemented) {
        CLVT.Bot.takePrepTurn(this);
      }

      const parts = [`+${pEco.baseIncome} gốc`];
      if (pEco.interest > 0) parts.push(`+${pEco.interest} lãi`);
      if (pEco.winBonus > 0) parts.push(`+${pEco.winBonus} thắng`);
      if (pEco.pveBonus > 0) {
        parts.push(`+${pEco.pveBonus} ${isMiniPve ? 'quái nhỏ' : isBoss ? 'Boss' : 'quái'}`);
      }
      if (pEco.streakBonus > 0) parts.push(`+${pEco.streakBonus} chuỗi`);

      const hpNote =
        playerHpLoss > 0 && botHpLoss > 0
          ? ` • Bạn -${playerHpLoss}❤, Bot -${botHpLoss}❤`
          : playerHpLoss > 0
          ? ` • Bạn -${playerHpLoss}❤`
          : botHpLoss > 0
          ? ` • Bot -${botHpLoss}❤`
          : '';

      const lootNames = playerLoot.dropped
        .map((id) => {
          const it = DATA.getItemById(id);
          return it ? `${it.icon}${it.name}` : id;
        })
        .join(', ');
      const lootNote = lootNames ? ` • Rơi: ${lootNames}` : '';

      const outcomeText = outcome === 'win' ? 'Thắng' : outcome === 'lose' ? 'Thua' : 'Hoà';
      const roundLabel = isMiniPve
        ? `Vòng ${currentRound} (Quái nhỏ)`
        : isPve
        ? `Vòng ${currentRound} (PvE)`
        : `Vòng ${currentRound}`;
      const lvText = pEco.leveledUp ? ` • Lên Lv.${player.level}!` : '';
      const msg = `${roundLabel} [${outcomeText}]${hpNote}${lootNote} | +${pEco.totalGoldGained}v (${parts.join(', ')}) • +${CONFIG.AUTO_XP_PER_ROUND} XP${lvText}`;
      this.state.lastLog = msg;

      return {
        ok: true,
        gameOver: false,
        roundCompleted: currentRound,
        nextRound: this.state.round,
        playerHpLoss,
        botHpLoss,
        droppedItems: playerLoot.dropped,
        pendingItemPick: this.state.pendingItemPick,
        ...pEco,
        message: msg,
      };
    },

    getSelectedInstance() {
      const sel = this.state.selected;
      if (!sel) return null;
      if (sel.zone === 'bench') return this.state.player.bench[sel.index] || null;
      if (sel.zone === 'board') {
        return (this.state.player.board[sel.row] && this.state.player.board[sel.row][sel.col]) || null;
      }
      return null;
    },

    getXpNeeded,
    calculateInterest,
    getSellValue,
    getBoardUnitCount,
    getBenchUnitCount,
  };

  CLVT.Game = Game;
})(window);
