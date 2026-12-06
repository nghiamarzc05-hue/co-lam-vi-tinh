/**
 * bot.js — AI Bot nhiều mức khôn theo Rank (Brief 3 Mục 5.3 & 6.2)
 * Toàn bộ thông số mức khôn đọc từ CONFIG.BOT_PROFILES_BY_RANK, không hard-code rải rác.
 * Bot dùng chung shop, bể tướng, kinh tế, cấp, gộp sao và trang bị như người chơi.
 */
(function (global) {
  'use strict';

  const CLVT = (global.CLVT = global.CLVT || {});
  const CONFIG = CLVT.CONFIG;
  const DATA = CLVT.DATA;

  function pickRandomFaction() {
    const ids = Object.keys(DATA.FACTIONS);
    return ids[Math.floor(Math.random() * ids.length)];
  }

  function pickOne(arr) {
    if (!arr || !arr.length) return 0;
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function getProfile(bot) {
    const key = bot.rankKey || 'sat';
    const base =
      (CONFIG.BOT_PROFILES_BY_RANK && CONFIG.BOT_PROFILES_BY_RANK[key]) ||
      CONFIG.BOT_PROFILES_BY_RANK.sat;
    let prof = base;
    if (base.highVariance) {
      // Cao Thủ: biến thiên ngẫu nhiên cao giữa các ván (có ván cực mạnh)
      prof = Object.assign({}, base, {
        maxRerolls: base.maxRerolls + (bot.masterBoost ? 2 : 0),
      });
    }
    if (bot.variance) {
      prof = Object.assign({}, prof, {
        maxRerolls: Math.max(0, prof.maxRerolls + (bot.variance.maxRerollsDelta || 0)),
        interestFloor: Math.max(0, prof.interestFloor + (bot.variance.interestFloorDelta || 0)),
        buyXpGoldThreshold: Math.max(8, prof.buyXpGoldThreshold + (bot.variance.buyXpThresholdDelta || 0)),
      });
    }
    return prof;
  }

  function countOwnedById(game, bot) {
    const counts = {};
    game.getAllOwnedUnits(bot).forEach(({ inst }) => {
      const copies = inst.star === 3 ? 9 : inst.star === 2 ? 3 : 1;
      counts[inst.unitId] = (counts[inst.unitId] || 0) + copies;
    });
    return counts;
  }

  function scoreUnitForBot(unitDef, mainFaction, ownedCounts, needFill, profile) {
    let score = 0;
    const owned = ownedCounts[unitDef.id] || 0;
    if (profile.targetFactionSynergy > 0 && unitDef.faction === mainFaction) {
      score += 40 + profile.targetFactionSynergy * 4;
    }
    // Hệ số sao mới ×2.5 (2★) / ×9 (3★) — ưu tiên cực mạnh cho gộp 2★ và đặc biệt 3★ (Fix 3 Mục 6)
    if (owned >= 6) score += Math.round(145 * profile.starHuntPriority);
    else if (owned >= 3) score += Math.round(85 * profile.starHuntPriority);
    else if (owned >= 2) score += Math.round(70 * profile.starHuntPriority);
    else if (owned === 1) score += Math.round(35 * profile.starHuntPriority);
    score += unitDef.cost * 6;
    if (needFill) score += 18;
    if (profile.randomBuyChance > 0) {
      score += Math.random() * 45 * profile.randomBuyChance;
    }
    return score;
  }

  function freeBenchIfNeeded(game, bot, mainFaction) {
    if (bot.bench.indexOf(null) !== -1) return true;
    const ownedCounts = countOwnedById(game, bot);
    let worstIdx = -1;
    let worstScore = Infinity;

    for (let i = 0; i < bot.bench.length; i++) {
      const inst = bot.bench[i];
      if (!inst || inst.star >= 2) continue;
      const def = DATA.getUnitById(inst.unitId);
      let s = def.cost * 10 + (ownedCounts[def.id] || 1) * 20;
      if (def.faction === mainFaction) s += 60;
      if (s < worstScore) {
        worstScore = s;
        worstIdx = i;
      }
    }

    if (worstIdx !== -1 && worstScore < 85) {
      game.sellUnit(bot, { zone: 'bench', index: worstIdx });
      return true;
    }
    return false;
  }

  function buyPass(game, bot, profile, desperate) {
    let boughtAny = false;
    const ownedCounts = countOwnedById(game, bot);
    const totalOwned = game.getAllOwnedUnits(bot).length;
    const needFill = totalOwned < bot.level;

    const candidates = [];
    bot.shop.forEach((slot, idx) => {
      if (!slot || slot.bought) return;
      const def = DATA.getUnitById(slot.unitId);
      if (!def) return;
      const owned = ownedCounts[def.id] || 0;
      const isMain = def.faction === bot.mainFaction;
      const isUpgrade = owned > 0;

      // Rank thấp có tỉ lệ mua ngẫu nhiên
      const allowRandom = Math.random() < profile.randomBuyChance;
      if (!isMain && !isUpgrade && !needFill && !allowRandom) return;

      const score = scoreUnitForBot(def, bot.mainFaction, ownedCounts, needFill, profile);
      candidates.push({ idx, def, score, isUpgrade });
    });

    candidates.sort((a, b) => b.score - a.score);

    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      if (bot.gold < c.def.cost) continue;

      // Mức săn sao thấp (Sắt/Đồng/Bạc): có tỉ lệ bỏ lỡ bản sao nâng sao
      if (c.isUpgrade && Math.random() > profile.starHuntPriority) {
        continue;
      }

      // Rank thấp có tỉ lệ bỏ lỡ thẻ tốt trong shop (vẫn đảm bảo có ít nhất 2 tướng ra sân)
      if (profile.buySkipChance > 0 && totalOwned >= 2 && Math.random() < profile.buySkipChance) {
        continue;
      }

      if (profile.keepInterest && !desperate && !needFill && !c.isUpgrade && bot.gold >= 10) {
        const interestBefore = game.calculateInterest(bot.gold);
        const interestAfter = game.calculateInterest(bot.gold - c.def.cost);
        if (interestAfter < interestBefore && bot.gold < profile.interestFloor && c.def.cost >= 3) {
          continue;
        }
      }

      if (bot.bench.indexOf(null) === -1) {
        const canDirectMerge =
          game
            .getAllOwnedUnits(bot)
            .filter((x) => x.inst.unitId === c.def.id && x.inst.star === 1).length >= 2;
        if (!canDirectMerge && !freeBenchIfNeeded(game, bot, bot.mainFaction)) {
          continue;
        }
      }

      const res = game.buyFromShop(bot, c.idx);
      if (res.ok) boughtAny = true;
    }

    return boughtAny;
  }

  function arrangeBoard(game, bot, profile) {
    const allUnits = [];
    for (let r = 0; r < CONFIG.BOARD_ROWS_PER_SIDE; r++) {
      for (let c = 0; c < CONFIG.BOARD_COLS; c++) {
        if (bot.board[r][c]) {
          allUnits.push(bot.board[r][c]);
          bot.board[r][c] = null;
        }
      }
    }
    for (let i = 0; i < CONFIG.BENCH_SLOTS; i++) {
      if (bot.bench[i]) {
        allUnits.push(bot.bench[i]);
        bot.bench[i] = null;
      }
    }

    const scored = allUnits.map((inst) => {
      const def = DATA.getUnitById(inst.unitId);
      const cls = DATA.getClassById(def.classId);
      const isRanged = cls && cls.stats.range >= 3;
      const itemPower = (inst.items ? inst.items.length : 0) * 18;
      const starPower = inst.star === 3 ? 900 : inst.star === 2 ? 260 : 100;
      const priority = profile.arrangeSmart
        ? starPower + (def.faction === bot.mainFaction ? 55 : 0) + def.cost * 14 + itemPower
        : Math.random() * 100 + starPower * 0.4;
      return { inst, def, isRanged, priority };
    });

    scored.sort((a, b) => b.priority - a.priority);

    const chosen = [];
    const leftovers = [];
    const seenSpecies = new Set();

    for (let i = 0; i < scored.length; i++) {
      if (chosen.length < bot.level && (!profile.arrangeSmart || !seenSpecies.has(scored[i].def.id))) {
        chosen.push(scored[i]);
        seenSpecies.add(scored[i].def.id);
      } else {
        leftovers.push(scored[i]);
      }
    }

    while (chosen.length < bot.level && leftovers.length > 0) {
      chosen.push(leftovers.shift());
    }

    const frontCols = [4, 3, 5, 2, 6, 1, 7, 0, 8];
    const backCols = [4, 2, 6, 1, 7, 3, 5, 0, 8];
    let fIdx = 0;
    let bIdx = 0;

    const placeSafe = (prefRow, prefCol, inst) => {
      if (!bot.board[prefRow][prefCol]) {
        bot.board[prefRow][prefCol] = inst;
        return;
      }
      for (let r = 0; r < CONFIG.BOARD_ROWS_PER_SIDE; r++) {
        for (let c = 0; c < CONFIG.BOARD_COLS; c++) {
          if (!bot.board[r][c]) {
            bot.board[r][c] = inst;
            return;
          }
        }
      }
    };

    chosen.forEach((item) => {
      if (!profile.arrangeSmart) {
        // Sắt / Đồng: xếp gần ngẫu nhiên
        const row = Math.floor(Math.random() * CONFIG.BOARD_ROWS_PER_SIDE);
        for (let c = 0; c < CONFIG.BOARD_COLS; c++) {
          const col = (c + fIdx) % CONFIG.BOARD_COLS;
          if (!bot.board[row][col]) {
            bot.board[row][col] = item.inst;
            fIdx++;
            return;
          }
        }
      }

      if (item.isRanged) {
        const row = bIdx < 9 ? 0 : 1;
        const col = backCols[bIdx % backCols.length];
        bIdx++;
        placeSafe(row, col, item.inst);
      } else {
        const row = fIdx < 9 ? CONFIG.BOARD_ROWS_PER_SIDE - 1 : CONFIG.BOARD_ROWS_PER_SIDE - 2;
        const col = frontCols[fIdx % frontCols.length];
        fIdx++;
        placeSafe(row, col, item.inst);
      }
    });

    let benchIdx = 0;
    leftovers.forEach((item) => {
      if (benchIdx < CONFIG.BENCH_SLOTS) {
        bot.bench[benchIdx++] = item.inst;
      }
    });
  }

  function equipItemsForBot(game, bot, profile) {
    if (!bot.inventory || bot.inventory.length === 0) return;

    const boardEntries = [];
    for (let r = 0; r < CONFIG.BOARD_ROWS_PER_SIDE; r++) {
      for (let c = 0; c < CONFIG.BOARD_COLS; c++) {
        if (bot.board[r][c]) {
          boardEntries.push({ loc: { zone: 'board', row: r, col: c }, inst: bot.board[r][c] });
        }
      }
    }
    if (!boardEntries.length) return;

    // Sắp xếp chủ lực: sao cao > giá cao > đúng phe chính
    const sortedCarries = boardEntries.slice().sort((a, b) => {
      const da = DATA.getUnitById(a.inst.unitId);
      const db = DATA.getUnitById(b.inst.unitId);
      const spa = a.inst.star === 3 ? 900 : a.inst.star === 2 ? 260 : 100;
      const spb = b.inst.star === 3 ? 900 : b.inst.star === 2 ? 260 : 100;
      const sa = spa + da.cost * 20 + (da.faction === bot.mainFaction ? 30 : 0);
      const sb = spb + db.cost * 20 + (db.faction === bot.mainFaction ? 30 : 0);
      return sb - sa;
    });

    let guard = 0;
    const equipChance = profile.equipChance != null ? profile.equipChance : 1.0;
    while (bot.inventory.length > 0 && guard < 12) {
      guard++;
      if (equipChance < 1.0 && Math.random() > equipChance) {
        break;
      }
      const itemId = bot.inventory[0];
      const itemDef = DATA.getItemById(itemId);
      if (!itemDef) {
        bot.inventory.shift();
        continue;
      }

      let targetEntry = null;

      if (profile.itemSmartness === 'random') {
        // Sắt / Đồng: gắn ngẫu nhiên cho 1 tướng còn chỗ
        const avail = boardEntries.filter((e) => (e.inst.items || []).length < CONFIG.MAX_ITEMS_PER_UNIT);
        if (avail.length) targetEntry = avail[Math.floor(Math.random() * avail.length)];
      } else {
        // 1. Đồ phe: ưu tiên gắn cho tướng đúng phe để kích nội tại
        if (itemDef.type === 'faction') {
          targetEntry = sortedCarries.find(
            (e) =>
              DATA.getUnitById(e.inst.unitId).faction === itemDef.faction &&
              (e.inst.items || []).length < CONFIG.MAX_ITEMS_PER_UNIT
          );
        }

        // 2. Bạch Kim / Kim Cương / Giữ Cửa / Cao Thủ: ưu tiên ghép món hoàn chỉnh cho chủ lực
        if (!targetEntry && profile.combineItems && itemDef.type === 'component') {
          targetEntry = sortedCarries.find((e) =>
            (e.inst.items || []).some((exId) => Boolean(DATA.findItemRecipe(exId, itemId)))
          );
        }

        // 3. Nếu chưa có mục tiêu ghép, gắn cho chủ lực mạnh nhất còn ô trống
        if (!targetEntry) {
          targetEntry = sortedCarries.find((e) => (e.inst.items || []).length < CONFIG.MAX_ITEMS_PER_UNIT);
        }
      }

      if (!targetEntry) break;
      const res = game.equipItem(bot, 0, targetEntry.loc);
      if (!res.ok) break;
    }
  }

  const Bot = {
    isImplemented: true,

    initBot(bot, rankKey = 'sat', enableVariance = false) {
      bot.rankKey = rankKey;
      bot.mainFaction = pickRandomFaction();
      bot.masterBoost = rankKey === 'cao-thu' && Math.random() < 0.45;
      if (enableVariance && CONFIG.BOT_8P_VARIANCE) {
        const v = CONFIG.BOT_8P_VARIANCE;
        bot.variance = {
          maxRerollsDelta: pickOne(v.maxRerollsDelta),
          interestFloorDelta: pickOne(v.interestFloorDelta),
          buyXpThresholdDelta: pickOne(v.buyXpThresholdDelta),
        };
      } else {
        bot.variance = null;
      }
    },

    chooseLootComponent(bot, choices) {
      if (!choices || !choices.length) return null;
      const profile = getProfile(bot);
      if (!profile.combineItems) return choices[Math.floor(Math.random() * choices.length)];
      // Ưu tiên chọn linh kiện có thể ghép ngay với đồ đang có trong kho hoặc trên sân
      const existing = bot.inventory.slice();
      for (let r = 0; r < CONFIG.BOARD_ROWS_PER_SIDE; r++) {
        for (let c = 0; c < CONFIG.BOARD_COLS; c++) {
          if (bot.board[r][c] && bot.board[r][c].items) {
            bot.board[r][c].items.forEach((id) => existing.push(id));
          }
        }
      }
      for (let i = 0; i < choices.length; i++) {
        if (existing.some((ex) => Boolean(DATA.findItemRecipe(ex, choices[i])))) {
          return choices[i];
        }
      }
      return choices[0];
    },

    takePrepTurn(game, targetBot = null) {
      const s = game.state;
      const bot = targetBot || s.bot;
      if (!bot || bot.alive === false) return;
      if (!bot.mainFaction) this.initBot(bot, s.botRankKey || 'sat');
      const profile = getProfile(bot);
      const desperate = bot.hp <= Math.round((CONFIG.START_HP || 100) * 0.3);

      // 1. Mua tướng từ shop hiện có
      buyPass(game, bot, profile, desperate);

      // 2. Mua XP theo profile rank
      let xpGuard = 0;
      while (
        bot.level < CONFIG.MAX_LEVEL &&
        xpGuard < 3 &&
        (bot.gold >= profile.buyXpGoldThreshold ||
          (profile.earlyLevelPush && s.round >= 4 && bot.level < 5 && bot.gold >= 16))
      ) {
        const res = game.buyXp(bot);
        if (!res.ok) break;
        xpGuard++;
      }

      // 3. Reroll theo profile rank (giữ lãi nếu profile.keepInterest)
      let rerollGuard = 0;
      const maxRerolls = desperate ? Math.max(2, profile.maxRerolls + 1) : profile.maxRerolls;
      while (rerollGuard < maxRerolls) {
        const minGold = desperate
          ? CONFIG.REROLL_COST
          : profile.keepInterest
          ? profile.interestFloor + CONFIG.REROLL_COST
          : CONFIG.REROLL_COST;
        if (bot.gold < minGold) break;
        const r = game.rerollShop(bot);
        if (!r.ok) break;
        rerollGuard++;
        buyPass(game, bot, profile, desperate);
      }

      // 4. Xếp đội hình
      arrangeBoard(game, bot, profile);

      // 5. Gắn / ghép trang bị theo mức khôn của rank
      equipItemsForBot(game, bot, profile);
    },
  };

  CLVT.Bot = Bot;
})(window);
