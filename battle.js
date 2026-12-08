/**
 * battle.js — Mô phỏng trận đấu thời gian thực (Brief 1 + Brief 2 Bước 2)
 * - Đủ 68 chiêu cuối & nội tại của 10 phe.
 * - Đủ 10 kích ẩn phe + 10 kích ẩn nghề.
 * - Khắc phe Thiên Sứ <-> Hỗn Mang x2 sát thương hai chiều (đòn thường, chiêu cuối, DoT).
 * - 3 cơ chế mới: Né đòn (chỉ đánh thường), Hất lui (1 ô, không ngắt chiêu), Hồi sinh mở rộng theo thứ tự ưu tiên.
 */
(function (global) {
  'use strict';

  const CLVT = (global.CLVT = global.CLVT || {});
  const CONFIG = CLVT.CONFIG;
  const DATA = CLVT.DATA;

  const TOTAL_ROWS = CONFIG.BOARD_ROWS_PER_SIDE * 2; // 8 hàng (0..3 địch, 4..7 bạn)
  const TOTAL_COLS = CONFIG.BOARD_COLS; // 9 cột (0..8)

  let effectIdSeq = 1;
  let rafId = null;
  let lastFrameTime = 0;

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function dist(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function isFactionCounter(factionA, factionB) {
    if (!factionA || !factionB) return false;
    const pairs = CONFIG.FACTION_COUNTER_PAIRS || [];
    for (let i = 0; i < pairs.length; i++) {
      const [f1, f2] = pairs[i];
      if ((factionA === f1 && factionB === f2) || (factionA === f2 && factionB === f1)) {
        return true;
      }
    }
    return false;
  }

  function createCombatUnit(inst, team, boardRow, boardCol, teamSynergy, currentRound) {
    const def = DATA.getUnitById(inst.unitId);
    const stats = DATA.getUnitStats(inst.unitId, inst.star);
    const y = team === 'enemy' ? boardRow : CONFIG.BOARD_ROWS_PER_SIDE + boardRow;
    const x = boardCol;

    // 1. Áp Synergy Phe (chỉ cho tướng thuộc phe đó)
    const fSyn = teamSynergy && teamSynergy.factions[def.faction];
    const factionStatBonus = fSyn ? fSyn.statBonus : 0;

    // 2. Áp Synergy Nghề (chỉ cho tướng thuộc nghề đó)
    const cSyn = teamSynergy && teamSynergy.classes[def.classId];
    const classTier = cSyn ? cSyn.tier : 0;
    const classHidden = Boolean(cSyn && cSyn.hiddenActive);

    let hpMult = 1 + factionStatBonus;
    let atkMult = 1 + factionStatBonus;

    if (def.classId === 'thuan-ve') {
      if (classTier >= 5) hpMult += 0.35;
      else if (classTier >= 4) hpMult += 0.20;
    } else if (def.classId === 'hoa-linh') {
      if (classTier >= 5) hpMult += 0.24;
      else if (classTier >= 4) hpMult += 0.14;
    } else if (def.classId === 'dau-tuong') {
      if (classTier >= 5) atkMult += 0.28;
      else if (classTier >= 4) atkMult += 0.16;
    } else if (def.classId === 'than-xa') {
      if (classTier >= 5) atkMult += 0.24;
      else if (classTier >= 4) atkMult += 0.14;
    }

    // Nội tại Hải Vương Thương Hải: mỗi vòng trôi qua +2% công (cộng dồn tới hết ván)
    let atkBonusRatio = 0;
    if (def.id === 'hai-vuong-thuong-hai' && currentRound > 1) {
      atkBonusRatio += (currentRound - 1) * (CONFIG.HAI_VUONG_ATK_PER_ROUND || 0.02);
    }

    // 3. Áp chỉ số TRANG BỊ (cộng SAU sao và synergy theo Brief 3 Mục 4)
    const equippedIds = (inst.items || []).slice(0, CONFIG.MAX_ITEMS_PER_UNIT || 3);
    const activePassives = {};
    let itemHpPct = 0;
    let itemAtkPct = 0;
    let itemArmorFlat = 0;
    let itemAtkSpeedPct = 0;
    let itemDodgePct = 0;
    let itemUltDmgPct = 0;
    let itemLifestealPct = 0;
    let itemStartManaFlat = 0;
    let itemStartManaPct = 0;
    let itemRegenPctPerSec = 0;

    equippedIds.forEach((itId) => {
      const it = DATA.getItemById(itId);
      if (!it) return;
      const st = it.stats || {};
      if (st.hpPct) itemHpPct += st.hpPct;
      if (st.atkPct) itemAtkPct += st.atkPct;
      if (st.armorFlat) itemArmorFlat += st.armorFlat;
      if (st.atkSpeedPct) itemAtkSpeedPct += st.atkSpeedPct;
      if (st.dodgePct) itemDodgePct += st.dodgePct;
      if (st.ultDmgPct) itemUltDmgPct += st.ultDmgPct;
      if (st.lifestealPct) itemLifestealPct += st.lifestealPct;
      if (st.startManaFlat) itemStartManaFlat += st.startManaFlat;
      if (st.startManaPct) itemStartManaPct = Math.max(itemStartManaPct, st.startManaPct);
      if (st.regenPctPerSec) itemRegenPctPerSec += st.regenPctPerSec;

      // Nội tại trang bị phe CHỈ kích hoạt khi người cầm thuộc đúng phe của món đó
      const passiveActive = it.type !== 'faction' || it.faction === def.faction;
      if (passiveActive) {
        activePassives[it.id] = (activePassives[it.id] || 0) + 1;
      }
    });

    const maxHp = Math.round(stats.hp * hpMult * (1 + itemHpPct));
    const baseAtk = Math.round(stats.atk * atkMult * (1 + itemAtkPct));
    const startMana = Math.min(
      stats.manaMax,
      Math.round(stats.manaMax * itemStartManaPct) + itemStartManaFlat
    );

    return {
      uid: inst.uid,
      unitId: inst.unitId,
      name: def.name,
      faction: def.faction,
      classId: def.classId,
      skillName: def.skillName,
      star: inst.star,
      team,
      x,
      y,
      alive: true,
      deadAt: null,

      maxHp,
      hp: maxHp,
      baseAtk,
      atkBonusRatio,
      baseArmor: stats.armor + itemArmorFlat,
      armorReductionFlat: 0,
      baseAtkSpeed: stats.atkSpeed,
      atkSpeedBonusRatio: itemAtkSpeedPct,
      range: stats.range,
      manaMax: stats.manaMax,
      mana: startMana,

      attackCooldown: 0.25 + Math.random() * 0.2,
      targetUid: null,

      // Synergy & Trang bị cache trên từng tướng
      items: equippedIds,
      activePassives,
      itemUltDmgPct,
      itemRegenPctPerSec,
      satYStacks: 0,
      basicAttackCount: 0,
      dodgeCount: 0,
      ghostStealthUntil: 0, // Áo Choàng Vô Ảnh: địch mất mục tiêu, người cầm vẫn đánh/tung chiêu
      hanTamStacks: 0, // Tim Băng Vĩnh Cửu
      thuyTrieuTimer: 0,
      thuyTrieuEmpowered: false,
      thanhHoStacks: 0, // Thánh Vũ Quang Minh (tối đa 3 lần)
      phoenixReviveUsed: false, // Tim Phượng Huyết (Không Gục)
      regenAccum: 0,

      classTier,
      classHidden,
      cost: def.cost || 1,
      factionHidden: Boolean(fSyn && fSyn.hiddenActive),
      firstAttackDone: false,
      usedFactionDoubleCast: false,
      hasRevived: false,
      lifestealRatio: itemLifestealPct,
      dodgeBase: itemDodgePct,

      // Trạng thái & Buff/Debuff
      shields: [], // [{ amount, expiresAt, explodeOnBreak?, explodeDamage?, reflectRatio? }]
      poisons: [], // [{ mode: 'atk'|'maxHpPct', dps?, pctPerSec?, expiresAt, sourceUid, sourceFaction }]
      slows: [], // [{ pct, expiresAt }]
      atkSpeedDebuffs: [], // [{ pct, expiresAt }]
      armorDebuffs: [], // [{ pct, expiresAt }]
      armorFlatDebuffs: [], // [{ flat, expiresAt }]
      healReductions: [], // [{ pct, expiresAt }]
      atkSpeedBuffs: [], // [{ pct, expiresAt, tag }]
      atkBuffs: [], // [{ pct, expiresAt }]
      atkDebuffs: [], // [{ pct, expiresAt }]
      dodgeBuffs: [], // [{ pct, expiresAt }]
      dmgReductions: [], // [{ pct, expiresAt }]
      dmgAmpDebuffs: [], // [{ pct, expiresAt }]

      frostStacks: 0, // Kích ẩn Băng Giá (đủ 5 lớp đóng băng 1.5s)
      stunUntil: 0,
      sealUntil: 0,
      grappleUntil: 0,
      freezeUntil: 0,
      blindUntil: 0,
      petrifyUntil: 0,
      iceStatueUntil: 0, // Nữ Vương Hàn Tinh đang hoá tượng băng chờ sống lại
      reflectUntil: 0,
      reflectRatio: 0,
      absorbHealUntil: 0, // Hỗn Mang Thú: hút lại 30% sát thương nhận vào thành HP
      absorbHealRatio: 0,
      ccImmuneUntil: 0,
      stealthUntil: 0,

      transformed: false,
      molted: false,
      reformed: false, // Golem Hàn Tinh Tái Hợp (hồi máu, KHÔNG tính hồi sinh)
      dragonFormUntil: 0, // Hỗn Long Hoàng: hoá dạng hỗn mang 8s (đòn đánh nổ AoE nhỏ)
      onHitPoisonDuration: 0,
      frenzyUntil: 0,
      lastAttackAnimAt: -10,
      lastCastAnimAt: -10,
      stats: { damageDealt: 0, damageTaken: 0, healingDone: 0 },
    };
  }

  // =========================================================================
  // TÍNH CHỈ SỐ HIỆN TẠI & TRẠNG THÁI
  // =========================================================================
  function isHardCC(u, now) {
    return (
      u.stunUntil > now ||
      u.sealUntil > now ||
      u.grappleUntil > now ||
      u.freezeUntil > now
    );
  }

  function isPetrified(u, now) {
    return u.petrifyUntil > now || u.iceStatueUntil > now;
  }

  function isStealthed(u, now) {
    return u.stealthUntil > now;
  }

  function hasShieldCCImmune(u, now) {
    for (let i = 0; i < u.shields.length; i++) {
      const sh = u.shields[i];
      if (sh.expiresAt > now && sh.amount > 0 && sh.ccImmuneWhileShield) return true;
    }
    return false;
  }

  function isCCImmune(u, now) {
    return u.ccImmuneUntil > now || isPetrified(u, now) || hasShieldCCImmune(u, now);
  }

  function isTargetable(u, now) {
    return (
      u.alive &&
      !isStealthed(u, now) &&
      !(u.ghostStealthUntil > now) &&
      !(u.iceStatueUntil > now) &&
      !(u.jumpingUntil > now)
    );
  }

  function adjustCCDuration(target, dur) {
    let d = dur;
    // Giáp Sơn Thần (Kiên Cố - Fix 3 Mục 8): giảm 65% thời gian khống chế
    if (target && target.activePassives && target.activePassives['giap-son-than']) {
      d *= 0.35;
    }
    // Kích ẩn Phe Thiên Sứ (Fix 3 Mục 9): tướng Thiên Sứ giảm 50% thời gian bị debuff/CC
    if (target && target.faction === 'thien-su' && target.factionHidden) {
      d *= 0.50;
    }
    if (d !== dur) {
      const reduced = Math.round(d * 10) / 10;
      return Math.max(CONFIG.CC_MIN_DURATION_SEC || 0.3, reduced);
    }
    return dur;
  }

  function getEffectiveAtk(u, now = 0) {
    let bonus = u.atkBonusRatio + (u.satYStacks || 0) * 0.02;
    // Long Châu (Rồng - Long Uy - Fix 3 Mục 8): máu dưới 50% -> +25% công
    if (u.activePassives && u.activePassives['long-chau'] && u.hp < u.maxHp * 0.5) {
      bonus += 0.25;
    }
    // Thánh Vũ Quang Minh (Thánh Hộ): +20% sát thương mỗi tầng (tối đa 3 tầng - GIỮ NGUYÊN)
    if (u.thanhHoStacks > 0) {
      bonus += u.thanhHoStacks * 0.20;
    }
    for (let i = 0; i < u.atkBuffs.length; i++) {
      if (u.atkBuffs[i].expiresAt > now) bonus += u.atkBuffs[i].pct;
    }
    // Kích ẩn Phe Rồng (Long Huyết Cuồng Nộ - Fix 3 Mục 9): mỗi 10% HP mất +10% công
    if (u.faction === 'rong' && u.factionHidden && u.maxHp > 0) {
      const lostSteps = Math.floor(Math.max(0, u.maxHp - u.hp) / (u.maxHp * 0.10) + 1e-9);
      bonus += lostSteps * 0.10;
    }
    // Boss V20 Rồng Hoang Dã: máu càng thấp công càng cao, tối đa +40% công khi còn 20% HP
    if (u.isPveMonster && u.monsterSpecial && u.monsterSpecial.type === 'wild-dragon' && u.maxHp > 0) {
      const sp = u.monsterSpecial;
      const hpRatio = clamp(u.hp / u.maxHp, 0, 1);
      const scale = clamp((1 - hpRatio) / (1 - (sp.minHpRatioForMax || 0.2)), 0, 1);
      bonus += scale * (sp.maxAtkBonus || 0.4);
    }
    let maxDebuff = 0;
    for (let i = 0; i < u.atkDebuffs.length; i++) {
      if (u.atkDebuffs[i].expiresAt > now) {
        maxDebuff = Math.max(maxDebuff, u.atkDebuffs[i].pct);
      }
    }
    return Math.max(1, u.baseAtk * (1 + bonus) * (1 - Math.min(0.75, maxDebuff)));
  }

  function getEffectiveArmor(u, now) {
    let maxPctDebuff = 0;
    for (let i = 0; i < u.armorDebuffs.length; i++) {
      if (u.armorDebuffs[i].expiresAt > now) {
        maxPctDebuff = Math.max(maxPctDebuff, u.armorDebuffs[i].pct);
      }
    }
    let flatDebuff = u.armorReductionFlat;
    for (let i = 0; i < u.armorFlatDebuffs.length; i++) {
      if (u.armorFlatDebuffs[i].expiresAt > now) flatDebuff += u.armorFlatDebuffs[i].flat;
    }
    const afterPct = u.baseArmor * (1 - maxPctDebuff);
    let finalArmor = Math.max(0, afterPct - flatDebuff);
    // Boss V15 Golem Băng Hàn: dưới 50% HP +20 giáp
    if (
      u.isPveMonster &&
      u.monsterSpecial &&
      u.monsterSpecial.type === 'ice-golem' &&
      u.hp <= u.maxHp * (u.monsterSpecial.lowHpThreshold || 0.5)
    ) {
      finalArmor += u.monsterSpecial.bonusArmor || 20;
    }
    return finalArmor;
  }

  function getMaxSlow(u, now) {
    let maxSlow = 0;
    for (let i = 0; i < u.slows.length; i++) {
      if (u.slows[i].expiresAt > now) {
        maxSlow = Math.max(maxSlow, u.slows[i].pct);
      }
    }
    // Lớp Băng (Kích ẩn Băng Giá): mỗi lớp chậm 10%
    if (u.frostStacks > 0) {
      maxSlow = Math.max(maxSlow, u.frostStacks * 0.10);
    }
    return Math.min(0.75, maxSlow);
  }

  function getEffectiveAtkSpeed(u, now) {
    let buffSum = u.atkSpeedBonusRatio;
    for (let i = 0; i < u.atkSpeedBuffs.length; i++) {
      if (u.atkSpeedBuffs[i].expiresAt > now) buffSum += u.atkSpeedBuffs[i].pct;
    }
    // Kích ẩn Nghề Đấu Tướng (Cuồng Chiến - Fix 4 Mục 3): dưới 50% máu -> +35% tốc đánh
    if (u.classId === 'dau-tuong' && u.classHidden && u.hp <= u.maxHp * 0.5) {
      buffSum += 0.35;
    }
    // Kích ẩn Phe Rồng (Long Huyết Cuồng Nộ - Fix 3 Mục 9): mỗi 10% HP mất +6% tốc đánh
    if (u.faction === 'rong' && u.factionHidden && u.maxHp > 0) {
      const lostSteps = Math.floor(Math.max(0, u.maxHp - u.hp) / (u.maxHp * 0.10) + 1e-9);
      buffSum += lostSteps * 0.06;
    }
    // Kích ẩn Phe Vân Lưu (Mắt Bão): trong 5s đầu trận, tướng Vân Lưu +50% tốc đánh
    if (u.faction === 'van-luu' && u.factionHidden && now <= 5.0) {
      buffSum += 0.50;
    }
    // Boss V30 Cổ Thần Lam Vi: dưới 30% HP +30% tốc đánh
    if (
      u.isPveMonster &&
      u.monsterSpecial &&
      u.monsterSpecial.type === 'ancient-god' &&
      u.hp <= u.maxHp * (u.monsterSpecial.lowHpThreshold || 0.3)
    ) {
      buffSum += u.monsterSpecial.lowHpAtkSpeedBonus || 0.3;
    }

    let maxDebuff = getMaxSlow(u, now);
    for (let i = 0; i < u.atkSpeedDebuffs.length; i++) {
      if (u.atkSpeedDebuffs[i].expiresAt > now) {
        maxDebuff = Math.max(maxDebuff, u.atkSpeedDebuffs[i].pct);
      }
    }
    // Long Châu (Rồng - Long Uy - Fix 3 Mục 8): địch kề bên (<= 1.6 ô) giảm 15% tốc đánh
    if (Battle.state && Battle.state.units) {
      for (let i = 0; i < Battle.state.units.length; i++) {
        const other = Battle.state.units[i];
        if (
          other.alive &&
          other.team !== u.team &&
          other.activePassives &&
          other.activePassives['long-chau'] &&
          dist(u, other) <= 1.6
        ) {
          maxDebuff = Math.max(maxDebuff, 0.15);
          break;
        }
      }
    }
    return Math.max(0.15, u.baseAtkSpeed * (1 + buffSum) * (1 - maxDebuff));
  }

  function getEffectiveMoveSpeed(u, now) {
    const slow = getMaxSlow(u, now);
    return CONFIG.UNIT_MOVE_SPEED_CELLS_PER_SEC * (1 - slow);
  }

  function getEffectiveDodge(u, now) {
    let dodge = u.dodgeBase || 0;
    for (let i = 0; i < u.dodgeBuffs.length; i++) {
      if (u.dodgeBuffs[i].expiresAt > now) dodge += u.dodgeBuffs[i].pct;
    }
    return Math.min(CONFIG.DODGE_MAX_CAP || 0.60, dodge);
  }

  function getTotalShield(u, now) {
    let sum = 0;
    for (let i = 0; i < u.shields.length; i++) {
      if (u.shields[i].expiresAt > now && u.shields[i].amount > 0) {
        sum += u.shields[i].amount;
      }
    }
    return sum;
  }

  function getMaxHealReduction(u, now) {
    let maxRed = 0;
    for (let i = 0; i < u.healReductions.length; i++) {
      if (u.healReductions[i].expiresAt > now) {
        maxRed = Math.max(maxRed, u.healReductions[i].pct);
      }
    }
    return Math.min(0.9, maxRed);
  }

  function getEffectiveRange(u) {
    return u.range <= 1 ? 1.35 : u.range + 0.35;
  }

  function getCurseMultiplier(source) {
    if (!source || source.classId !== 'chu-su') return 1;
    if (source.classTier >= 5) return 1.40;
    if (source.classTier >= 4) return 1.25;
    return 1;
  }

  function getCurseExpiry(source, now, durationSec) {
    if (source && source.classId === 'chu-su' && source.classHidden) {
      return Infinity;
    }
    return now + durationSec;
  }

  function getCCDurationMultiplier(source) {
    if (!source || source.classId !== 'phong-an') return 1;
    if (source.classTier >= 5) return 1.40;
    if (source.classTier >= 4) return 1.25;
    return 1;
  }

  // =========================================================================
  // BATTLE ENGINE
  // =========================================================================
  const Battle = {
    isImplemented: true,
    state: null,
    onUpdate: null,
    onFinish: null,
    speed: 1,
    paused: false,

    setSpeed(mult) {
      if ([1, 2, 4].includes(mult)) this.speed = mult;
      return this.speed;
    },

    setPaused(val) {
      this.paused = Boolean(val);
      return this.paused;
    },

    skipToEnd() {
      if (!this.state || !this.state.running) return null;
      this.paused = false;
      if (rafId != null && typeof global.cancelAnimationFrame === 'function') {
        global.cancelAnimationFrame(rafId);
      }
      rafId = null;

      let guard = 0;
      while (this.state.running && guard < 1200) {
        this.step(0.05);
        guard++;
      }
      this.state.skipped = true;
      if (this.onUpdate) this.onUpdate(this.state);
      if (this.onFinish) this.onFinish(this.state);
      return this.state;
    },

    start(playerBoard, enemyBoard, callbacks = {}) {
      this.stop();
      this.paused = false;
      if (callbacks.speed && [1, 2, 4].includes(callbacks.speed)) {
        this.speed = callbacks.speed;
      }
      effectIdSeq = 1;

      const currentRound =
        callbacks.round || (CLVT.Game && CLVT.Game.state ? CLVT.Game.state.round : 1);

      const computeSyn =
        CLVT.Game && CLVT.Game.computeSynergies
          ? CLVT.Game.computeSynergies
          : () => ({ factions: {}, classes: {}, factionList: [], classList: [] });

      const playerSynergy = computeSyn(playerBoard);
      const isMiniPve = Boolean(callbacks.pveMiniWave);
      const isPve = Boolean(callbacks.pveMonster) || isMiniPve;
      const enemySynergy = isPve
        ? { factions: {}, classes: {}, factionList: [], classList: [] }
        : computeSyn(enemyBoard);

      const units = [];
      if (isMiniPve) {
        const wave = callbacks.pveMiniWave;
        const count = wave.count || 3;
        const cols = [2, 4, 6, 1, 7];
        for (let i = 0; i < count; i++) {
          units.push(
            this.createPveMonsterUnit(
              {
                id: wave.id,
                name: wave.name,
                isBoss: false,
                sizeCells: 1,
                hp: wave.hp,
                atk: wave.atk,
                armor: wave.armor,
                atkSpeed: wave.atkSpeed || 0.75,
                range: wave.range || 1,
                special: null,
              },
              cols[i % cols.length],
              2,
              `mini_${wave.id}_${i}_${effectIdSeq++}`
            )
          );
        }
      } else if (callbacks.pveMonster) {
        units.push(this.createPveMonsterUnit(callbacks.pveMonster));
      } else {
        for (let r = 0; r < CONFIG.BOARD_ROWS_PER_SIDE; r++) {
          for (let c = 0; c < CONFIG.BOARD_COLS; c++) {
            if (enemyBoard[r] && enemyBoard[r][c]) {
              units.push(createCombatUnit(enemyBoard[r][c], 'enemy', r, c, enemySynergy, currentRound));
            }
          }
        }
      }

      for (let r = 0; r < CONFIG.BOARD_ROWS_PER_SIDE; r++) {
        for (let c = 0; c < CONFIG.BOARD_COLS; c++) {
          if (playerBoard[r] && playerBoard[r][c]) {
            units.push(createCombatUnit(playerBoard[r][c], 'player', r, c, playerSynergy, currentRound));
          }
        }
      }

      this.state = {
        running: true,
        isPve,
        isMiniPve,
        pveMonster: callbacks.pveMonster || null,
        pveMiniWave: callbacks.pveMiniWave || null,
        round: currentRound,
        elapsed: 0,
        duration: CONFIG.BATTLE_DURATION_SEC,
        outcome: null,
        playerSurvivingStars: 0,
        enemySurvivingStars: 0,
        units,
        zones: [],
        pendingActions: [],
        effects: [],
        floatTexts: [],
        poisonTickAccum: 0,
        synergies: {
          player: playerSynergy,
          enemy: enemySynergy,
        },
        teamFlags: {
          player: {
            desertReviveCount: 0,
            angelReviveUsed: false,
            hanTinhReviveCount: 0,
            guardianImmortalUsed: false,
            daiThienSuReviveUsed: false,
            nuVuongHanTinhReviveUsed: false,
            haiTocWaveTimer: 0,
          },
          enemy: {
            desertReviveCount: 0,
            angelReviveUsed: false,
            hanTinhReviveCount: 0,
            guardianImmortalUsed: false,
            daiThienSuReviveUsed: false,
            nuVuongHanTinhReviveUsed: false,
            haiTocWaveTimer: 0,
          },
        },
      };

      this.onUpdate = callbacks.onUpdate || null;
      this.onFinish = callbacks.onFinish || null;

      this.applyBattleStartEffects();

      this.checkOutcome();
      if (!this.state.running) {
        if (this.onUpdate) this.onUpdate(this.state);
        if (this.onFinish) this.onFinish(this.state);
        return this.state;
      }

      if (typeof global.requestAnimationFrame === 'function' && !callbacks.manualStep) {
        lastFrameTime = global.performance ? global.performance.now() : Date.now();
        const loop = (ts) => {
          if (!this.state || !this.state.running) return;
          const rawDt = Math.min(0.05, Math.max(0.001, (ts - lastFrameTime) / 1000));
          lastFrameTime = ts;

          if (!this.paused) {
            let totalDt = rawDt * (this.speed || 1);
            while (totalDt > 0 && this.state.running) {
              const chunk = Math.min(0.05, totalDt);
              this.step(chunk);
              totalDt -= chunk;
            }
          }

          if (this.onUpdate) this.onUpdate(this.state);
          if (this.state.running) {
            rafId = global.requestAnimationFrame(loop);
          } else if (this.onFinish) {
            this.onFinish(this.state);
          }
        };
        rafId = global.requestAnimationFrame(loop);
      }

      return this.state;
    },

    applyBattleStartEffects() {
      const s = this.state;

      ['player', 'enemy'].forEach((team) => {
        const syn = s.synergies[team];
        const teamUnits = s.units.filter((u) => u.team === team && u.alive);

        // Hiệu ứng đầu trận từ Trang bị: Khiên Thiên Thuẫn (30%) & Vũ Thiên Kình (+12% né)
        teamUnits.forEach((u) => {
          if (u.activePassives && u.activePassives['khien-thien-thuan']) {
            const shieldAmt = Math.round(u.maxHp * 0.30);
            u.shields.push({
              amount: shieldAmt,
              expiresAt: Infinity,
              ccImmuneWhileShield: true,
            });
            this.spawnFloat(u.x, u.y, 'Thiên Thuẫn!', '#bae6fd', 0.9);
          }
          if (u.activePassives && u.activePassives['vu-thien-kinh']) {
            teamUnits
              .filter((a) => a.faction === u.faction)
              .forEach((a) => {
                a.dodgeBase += 0.12 * u.activePassives['vu-thien-kinh'];
              });
          }
        });

        // Kích ẩn Phe Khoa Học (Quá Tải Hệ Thống - Fix 3 Mục 9): tướng Khoa Học nhận khiên 50% HP; vỡ thì nổ
        if (syn.factions['khoa-hoc'] && syn.factions['khoa-hoc'].hiddenActive) {
          teamUnits.forEach((u) => {
            if (u.faction !== 'khoa-hoc') return;
            const shieldAmt = Math.round(u.maxHp * 0.50);
            u.shields.push({
              amount: shieldAmt,
              expiresAt: Infinity,
              explodeOnBreak: true,
              explodeDamage: shieldAmt,
            });
            this.spawnFloat(u.x, u.y, 'Quá Tải +50% Khiên!', '#38bdf8', 0.95);
          });
        }

        // Kích ẩn Phe Hàn Tinh (Băng Chết - Fix 3 Mục 9): +10% ST chiêu cuối cho mỗi tướng Hàn Tinh trên sân
        if (syn.factions['han-tinh'] && syn.factions['han-tinh'].hiddenActive) {
          const htUnits = teamUnits.filter((u) => u.faction === 'han-tinh');
          const ultBonus = 0.10 * htUnits.length;
          htUnits.forEach((u) => {
            u.ultDmgBonusRatio = (u.ultDmgBonusRatio || 0) + ultBonus;
          });
        }

        // Kích ẩn Phe Vân Lưu (Mắt Bão): cả đội +25% né; 5s đầu tướng Vân Lưu +50% tốc đánh
        if (syn.factions['van-luu'] && syn.factions['van-luu'].hiddenActive) {
          teamUnits.forEach((u) => {
            u.dodgeBase += 0.25;
            this.spawnFloat(u.x, u.y, 'Mắt Bão +25% né!', '#a3e635', 0.95);
          });
        }

        // Ảnh Sát nhảy hàng sau địch đầu trận (Brief 9 Mục 4 — mặc định cho MỌI Ảnh Sát)
        // Mốc 4 kích ẩn (Ám Sát): nhảy thẳng tới tướng địch thấp máu nhất (mọi hàng) + đòn đầu +50%
        const assassins = teamUnits.filter((u) => u.classId === 'anh-sat');
        if (assassins.length > 0) {
          const hasTier4 = Boolean(syn.classes['anh-sat'] && syn.classes['anh-sat'].hiddenActive);
          const jumpDur = 0.4;
          const reserved = new Set();
          this.state.units.forEach((other) => {
            if (other.alive && other.classId !== 'anh-sat') {
              reserved.add(`${Math.round(other.x)},${Math.round(other.y)}`);
            }
          });

          const enemies = this.state.units.filter((o) => o.alive && o.team !== team);
          assassins.forEach((u) => {
            if (enemies.length === 0) return;
            let prey = null;
            if (hasTier4) {
              // Mốc 4: nhắm tướng địch thấp máu nhất bất kể hàng nào
              prey = enemies.slice().sort((a, b) => a.hp - b.hp || Math.hypot(a.x - u.x, a.y - u.y) - Math.hypot(b.x - u.x, b.y - u.y))[0];
            } else {
              // Mặc định: nhắm tướng địch ở hàng sau cùng phía địch (gần u.x nhất)
              const isPlayerTeam = team === 'player';
              prey = enemies.slice().sort((a, b) => {
                const depthDiff = isPlayerTeam ? a.y - b.y : b.y - a.y;
                if (Math.abs(depthDiff) > 0.2) return depthDiff;
                return Math.abs(a.x - u.x) - Math.abs(b.x - u.x);
              })[0];
            }
            if (!prey) return;

            const backRow = team === 'player' ? 0 : TOTAL_ROWS - 1;
            const prefRow = hasTier4
              ? clamp(Math.round(prey.y + (prey.team === 'enemy' ? -1 : 1)), 0, TOTAL_ROWS - 1)
              : backRow;

            let bestSpot = null;
            let bestScore = Infinity;

            for (let r = 0; r < TOTAL_ROWS; r++) {
              for (let c = 0; c < TOTAL_COLS; c++) {
                const key = `${c},${r}`;
                if (reserved.has(key)) continue;
                const rowPenalty = r === prefRow ? 0 : 12 + Math.abs(r - prefRow) * 4;
                const distToPrey = Math.hypot(c - prey.x, r - prey.y);
                const score = rowPenalty + distToPrey;
                if (score < bestScore) {
                  bestScore = score;
                  bestSpot = { x: c, y: r };
                }
              }
            }

            const tx = bestSpot ? bestSpot.x : clamp(Math.round(prey.x), 0, TOTAL_COLS - 1);
            const ty = bestSpot ? bestSpot.y : prefRow;
            reserved.add(`${tx},${ty}`);

            u.jumpStartX = u.x;
            u.jumpStartY = u.y;
            u.jumpTargetX = tx;
            u.jumpTargetY = ty;
            u.jumpDuration = jumpDur;
            u.jumpingUntil = jumpDur;
            u.jumpedTier4 = hasTier4;
            u.jumpPreyUid = prey.uid;

            this.spawnFloat(u.x, u.y, hasTier4 ? 'Ám Sát!' : 'Nhảy!', '#f472b6', 0.85);
            if (!this.state.manualStep) {
              this.spawnEffect('beam', {
                x: u.x,
                y: u.y,
                x2: tx,
                y2: ty,
                color: '#f472b6',
                duration: jumpDur,
              });
            }
          });
        }
      });
    },

    stop() {
      if (rafId != null && typeof global.cancelAnimationFrame === 'function') {
        global.cancelAnimationFrame(rafId);
      }
      rafId = null;
      if (this.state) this.state.running = false;
    },

    spawnFloat(x, y, text, color = '#ffffff', duration = 0.75, kind = 'info') {
      if (!this.state) return;
      this.state.floatTexts.push({
        id: effectIdSeq++,
        x: x + (Math.random() - 0.5) * 0.25,
        y: y - 0.2,
        text,
        color,
        kind, // 'basic' | 'skill' | 'heal' | 'shield' | 'info'
        createdAt: this.state.elapsed,
        duration,
      });
    },

    spawnEffect(type, opts) {
      if (!this.state) return;
      this.state.effects.push(
        Object.assign(
          {
            id: effectIdSeq++,
            type,
            createdAt: this.state.elapsed,
            duration: 0.45,
          },
          opts
        )
      );
    },

    gainMana(u, amount) {
      const now = this.state.elapsed;
      if (!u.alive || isHardCC(u, now) || isPetrified(u, now)) return;
      u.mana = Math.min(u.manaMax, u.mana + amount);
    },

    addShield(target, amount, durationSec, extra = {}) {
      if (!target.alive || amount <= 0) return;
      target.shields.push(
        Object.assign(
          {
            amount,
            expiresAt: this.state.elapsed + durationSec,
          },
          extra
        )
      );
      this.spawnFloat(target.x, target.y, `+${Math.round(amount)} khiên`, '#bae6fd', 0.8);
    },

    healUnit(target, rawAmount, healer = null) {
      const now = this.state.elapsed;
      if (!target.alive || rawAmount <= 0) return 0;

      let healAmt = rawAmount;
      if (healer && healer.classId === 'ho-phap') {
        if (healer.classTier >= 5) healAmt *= 1.40;
        else if (healer.classTier >= 4) healAmt *= 1.25;
        if (healer.classHidden && target.hp < target.maxHp * 0.30) {
          healAmt *= 2;
          this.spawnFloat(target.x, target.y - 0.2, 'Phúc Lành x2!', '#4ade80', 0.85);
        }
      }

      const reduction = getMaxHealReduction(target, now);
      const effective = healAmt * (1 - reduction);
      if (effective <= 0) return 0;
      const before = target.hp;
      target.hp = Math.min(target.maxHp, target.hp + effective);
      const actual = target.hp - before;
      if (actual >= 1) {
        const credit = healer || target;
        if (credit && credit.stats) credit.stats.healingDone += actual;
        this.spawnFloat(target.x, target.y, `+${Math.round(actual)}`, '#4ade80', 0.75, 'heal');
      }
      return actual;
    },

    cleanseDebuffs(target) {
      const now = this.state.elapsed;
      target.poisons = [];
      target.slows = [];
      target.atkSpeedDebuffs = [];
      target.armorDebuffs = [];
      target.armorFlatDebuffs = [];
      target.healReductions = [];
      target.atkDebuffs = [];
      target.dmgAmpDebuffs = [];
      target.armorReductionFlat = 0;
      target.frostStacks = 0;
      if (target.stunUntil > now) target.stunUntil = 0;
      if (target.sealUntil > now) target.sealUntil = 0;
      if (target.grappleUntil > now) target.grappleUntil = 0;
      if (target.freezeUntil > now) target.freezeUntil = 0;
      if (target.blindUntil > now) target.blindUntil = 0;
      this.spawnFloat(target.x, target.y, 'Giải hiệu ứng!', '#7dd3fc', 0.85);
    },

    // --- Cơ chế mới: HẤT LUI / ĐẨY LÙI 1 ô (không ngắt chiêu, dừng ở rìa bàn hoặc ô có tướng) ---
    applyKnockback(source, target, cells = 1) {
      const now = this.state.elapsed;
      if (!target.alive || isCCImmune(target, now)) return false;

      let dx = target.x - source.x;
      let dy = target.y - source.y;
      const len = Math.hypot(dx, dy);
      if (len < 0.001) {
        dx = 0;
        dy = source.team === 'player' ? -1 : 1;
      } else {
        dx /= len;
        dy /= len;
      }

      const destX = clamp(target.x + dx * cells, 0, TOTAL_COLS - 1);
      const destY = clamp(target.y + dy * cells, 0, TOTAL_ROWS - 1);

      // Kiểm tra rìa bàn (không dịch chuyển được nữa)
      if (Math.hypot(destX - target.x, destY - target.y) < 0.05) return false;

      // Kiểm tra ô đích đã có tướng khác đang sống chưa
      const blocked = this.state.units.some(
        (o) =>
          o !== target &&
          o.alive &&
          !isStealthed(o, now) &&
          Math.hypot(o.x - destX, o.y - destY) < 0.65
      );
      if (blocked) return false;

      target.x = destX;
      target.y = destY;
      this.spawnFloat(target.x, target.y, 'Hất lui!', '#93c5fd', 0.65);
      return true;
    },

    // --- Cộng lớp Băng cho Kích ẩn Phe Băng Giá (Băng Phong Vĩnh Cửu) ---
    applyFrostStackIfHidden(attacker, target) {
      const now = this.state.elapsed;
      if (!attacker || attacker.faction !== 'bang-gia' || !attacker.factionHidden) return;
      if (!target.alive || isCCImmune(target, now)) return;

      target.frostStacks = (target.frostStacks || 0) + 1;
      if (target.frostStacks >= 5) {
        target.frostStacks = 0;
        this.applyFreeze(target, 1.5, attacker);
        this.spawnFloat(target.x, target.y - 0.25, 'Băng Phong!', '#67e8f9', 0.9);
      }
    },

    applyPoison(target, opts) {
      const now = this.state.elapsed;
      if (!target.alive || isCCImmune(target, now)) return;

      const source = opts.source || null;
      const curseMult = getCurseMultiplier(source);
      const expiresAt = getCurseExpiry(source, now, opts.durationSec);
      const sourceFaction = opts.sourceFaction || (source ? source.faction : null);

      if (opts.mode === 'maxHpPct') {
        target.poisons.push({
          mode: 'maxHpPct',
          pctPerSec: opts.pctPerSec * curseMult,
          expiresAt,
          sourceUid: source ? source.uid : null,
          sourceFaction,
        });
      } else {
        const baseDps =
          opts.dps != null
            ? opts.dps
            : (source ? getEffectiveAtk(source, now) : 50) * CONFIG.DEFAULT_POISON_ATK_RATIO;
        target.poisons.push({
          mode: 'atk',
          dps: baseDps * curseMult,
          expiresAt,
          sourceUid: source ? source.uid : null,
          sourceFaction,
        });
      }
    },

    applySlow(target, pct, durationSec, source = null) {
      const now = this.state.elapsed;
      if (!target.alive || isCCImmune(target, now)) return;
      let dur = durationSec * getCCDurationMultiplier(source);
      if (target.faction === 'thien-su' && target.factionHidden) dur *= 0.50;
      const expiresAt =
        source && source.classId === 'chu-su' && source.classHidden ? Infinity : now + dur;
      target.slows.push({ pct: pct * getCurseMultiplier(source), expiresAt });
    },

    spreadCCIfPhongAnHidden(source, primaryTarget, type, baseDurationSec) {
      if (!source || source.classId !== 'phong-an' || !source.classHidden) return;
      if (Math.random() >= 0.35) return;

      const neighbors = this.getEnemies(source).filter(
        (e) => e.uid !== primaryTarget.uid && dist(primaryTarget, e) <= 2.2
      );
      if (!neighbors.length) return;
      neighbors.sort((a, b) => dist(primaryTarget, a) - dist(primaryTarget, b));
      const spreadTarget = neighbors[0];
      const spreadDur = baseDurationSec * 0.5;

      if (type === 'seal') this.applySeal(spreadTarget, spreadDur, source, true);
      else if (type === 'stun') this.applyStun(spreadTarget, spreadDur, source, true);
      else if (type === 'freeze') this.applyFreeze(spreadTarget, spreadDur, source, true);
      else if (type === 'bind') this.applyBind(spreadTarget, spreadDur, source, true);

      this.spawnFloat(spreadTarget.x, spreadTarget.y - 0.2, 'Phong Ấn Kép!', '#d8b4fe', 0.85);
    },

    applyStun(target, durationSec, source = null, isSpread = false) {
      const now = this.state.elapsed;
      if (!target.alive || isCCImmune(target, now)) return;
      const dur = adjustCCDuration(target, durationSec * getCCDurationMultiplier(source));
      target.stunUntil = Math.max(target.stunUntil, now + dur);
      this.spawnFloat(target.x, target.y, 'Choáng!', '#fde047', 0.75);
      if (!isSpread) this.spreadCCIfPhongAnHidden(source, target, 'stun', durationSec);
    },

    applySeal(target, durationSec, source = null, isSpread = false) {
      const now = this.state.elapsed;
      if (!target.alive || isCCImmune(target, now)) return;
      const dur = adjustCCDuration(target, durationSec * getCCDurationMultiplier(source));
      target.sealUntil = Math.max(target.sealUntil, now + dur);
      this.spawnFloat(target.x, target.y, 'Phong ấn!', '#d8b4fe', 0.85);
      if (!isSpread) this.spreadCCIfPhongAnHidden(source, target, 'seal', durationSec);
    },

    applyFreeze(target, durationSec, source = null, isSpread = false) {
      const now = this.state.elapsed;
      if (!target.alive || isCCImmune(target, now)) return;
      // Kích ẩn Băng Giá & Hàn Tinh (Fix 3 Mục 9): miễn nhiễm đóng băng
      if ((target.faction === 'bang-gia' || target.faction === 'han-tinh') && target.factionHidden) {
        this.spawnFloat(target.x, target.y, 'Miễn đóng băng!', '#67e8f9', 0.7);
        return;
      }
      const dur = adjustCCDuration(target, durationSec * getCCDurationMultiplier(source));
      target.freezeUntil = Math.max(target.freezeUntil, now + dur);
      this.spawnFloat(target.x, target.y, 'Đóng băng!', '#67e8f9', 0.8);
      if (!isSpread) this.spreadCCIfPhongAnHidden(source, target, 'freeze', durationSec);
    },

    applyBind(target, durationSec, source = null, isSpread = false) {
      const now = this.state.elapsed;
      if (!target.alive || isCCImmune(target, now)) return;
      const dur = adjustCCDuration(target, durationSec * getCCDurationMultiplier(source));
      target.grappleUntil = Math.max(target.grappleUntil, now + dur);
      this.spawnFloat(target.x, target.y, 'Trói!', '#93c5fd', 0.8);
      if (!isSpread) this.spreadCCIfPhongAnHidden(source, target, 'bind', durationSec);
    },

    // =========================================================================
    // HỒI SINH MỞ RỘNG THEO THỨ TỰ ƯU TIÊN (Brief 3 Mục 4):
    // 1. Trang bị (Tim Phượng Huyết - Không Gục)
    // 2. Kích ẩn phe (Sa Mạc -> Thiên Sứ -> Hàn Tinh)
    // 3. Kích ẩn nghề (Thuẫn Vệ Bất Tử Thành)
    // 4. Nội tại nhân vật (Đại Thiên Sứ -> Nữ Vương Hàn Tinh)
    // =========================================================================
    tryReviveOnFatal(target) {
      if (target.hasRevived || target.isTurret || target.isPveMonster) return false;
      const now = this.state.elapsed;
      const syn = this.state.synergies[target.team];
      const flags = this.state.teamFlags[target.team];

      // 1. TRANG BỊ: Tim Phượng Huyết (Không Gục - Fix 3 Mục 8): giữ 1 máu + hồi 25% máu trong 3 giây, 1 lần/trận
      if (
        target.activePassives &&
        target.activePassives['tim-phuong-huyet'] &&
        !target.phoenixReviveUsed
      ) {
        target.phoenixReviveUsed = true;
        target.hasRevived = true;
        target.hp = 1;
        target.alive = true;
        this.spawnFloat(target.x, target.y, 'Không Gục!', '#f97316', 1.2);
        this.spawnEffect('ring', { x: target.x, y: target.y, radius: 1.4, color: '#f97316', duration: 0.65 });
        for (let i = 1; i <= 3; i++) {
          this.state.pendingActions.push({
            triggerAt: now + i,
            fn: () => {
              if (target.alive && this.state.running) {
                this.healUnit(target, (target.maxHp * 0.25) / 3);
              }
            },
          });
        }
        return true;
      }

      // 2a. Kích ẩn Phe Sa Mạc (Thần Thụ Hồi Sinh - Fix 3 Mục 9): pet 1 hồi sinh 50% HP, 2 pet tiếp theo 20% HP (tối đa 3 lần)
      if (syn.factions['sa-mac'] && syn.factions['sa-mac'].hiddenActive && flags.desertReviveCount < 3) {
        flags.desertReviveCount += 1;
        const reviveRatio = flags.desertReviveCount === 1 ? 0.50 : 0.20;
        target.hasRevived = true;
        target.hp = Math.round(target.maxHp * reviveRatio);
        target.alive = true;
        this.cleanseDebuffs(target);
        this.spawnFloat(target.x, target.y, `Thần Thụ Hồi Sinh (${Math.round(reviveRatio * 100)}%)!`, '#fbbf24', 1.2);
        this.spawnEffect('ring', { x: target.x, y: target.y, radius: 1.4, color: '#fbbf24', duration: 0.65 });
        return true;
      }

      // 2b. Kích ẩn Phe Thiên Sứ: Thánh Quang Phục Sinh (40% HP + xoá mọi hiệu ứng xấu cả đội)
      if (syn.factions['thien-su'] && syn.factions['thien-su'].hiddenActive && !flags.angelReviveUsed) {
        flags.angelReviveUsed = true;
        target.hasRevived = true;
        target.hp = Math.round(target.maxHp * 0.40);
        target.alive = true;
        this.getAllies(target).forEach((ally) => this.cleanseDebuffs(ally));
        this.spawnFloat(target.x, target.y, 'Thánh Quang Phục Sinh!', '#fef08a', 1.2);
        this.spawnEffect('ring', { x: target.x, y: target.y, radius: 1.5, color: '#fef08a', duration: 0.65 });
        return true;
      }

      // 2c. Kích ẩn Phe Hàn Tinh (Băng Chết - Fix 3 Mục 9): 2 pet đầu tiên chết sống lại dạng băng 30% HP
      if (
        target.faction === 'han-tinh' &&
        syn.factions['han-tinh'] &&
        syn.factions['han-tinh'].hiddenActive &&
        flags.hanTinhReviveCount < 2
      ) {
        flags.hanTinhReviveCount += 1;
        target.hasRevived = true;
        target.hp = Math.round(target.maxHp * 0.30);
        target.alive = true;
        this.cleanseDebuffs(target);
        this.triggerHanTinhDeathFreeze(target);
        this.spawnFloat(target.x, target.y, 'Băng Chết Hồi Sinh!', '#93c5fd', 1.2);
        this.spawnEffect('ring', { x: target.x, y: target.y, radius: 1.4, color: '#93c5fd', duration: 0.65 });
        return true;
      }

      // 3. Kích ẩn Nghề Thuẫn Vệ: Bất Tử Thành (giữ 1 máu + khiên 40% HP - Fix 4 Mục 3)
      if (target.classId === 'thuan-ve' && target.classHidden && !flags.guardianImmortalUsed) {
        flags.guardianImmortalUsed = true;
        target.hasRevived = true;
        target.hp = 1;
        target.alive = true;
        this.addShield(target, target.maxHp * 0.40, 5);
        this.spawnFloat(target.x, target.y, 'Bất Tử Thành!', '#e2e8f0', 1.2);
        this.spawnEffect('ring', { x: target.x, y: target.y, radius: 1.3, color: '#e2e8f0', duration: 0.65 });
        return true;
      }

      // 4a. Nội tại Đại Thiên Sứ: đồng đội đầu tiên chết được hồi sinh 30% HP (1 lần/trận)
      const hasDaiThienSu = this.state.units.some(
        (u) => u.team === target.team && u.unitId === 'dai-thien-su'
      );
      if (hasDaiThienSu && !flags.daiThienSuReviveUsed) {
        flags.daiThienSuReviveUsed = true;
        target.hasRevived = true;
        target.hp = Math.round(target.maxHp * 0.30);
        target.alive = true;
        this.cleanseDebuffs(target);
        this.spawnFloat(target.x, target.y, 'Đại Thiên Sứ Hồi Sinh!', '#fef08a', 1.2);
        this.spawnEffect('ring', { x: target.x, y: target.y, radius: 1.4, color: '#fef08a', duration: 0.65 });
        return true;
      }

      // 4b. Nội tại Nữ Vương Hàn Tinh: khi chết lần đầu hoá tượng băng 3s rồi sống lại 30% HP
      if (target.unitId === 'nu-vuong-han-tinh' && !flags.nuVuongHanTinhReviveUsed) {
        flags.nuVuongHanTinhReviveUsed = true;
        target.hasRevived = true;
        target.hp = 1;
        target.alive = true;
        target.iceStatueUntil = now + 3.0;
        this.cleanseDebuffs(target);
        this.spawnFloat(target.x, target.y, 'Tượng Băng (3s)...', '#93c5fd', 1.2);
        this.state.pendingActions.push({
          triggerAt: now + 3.0,
          fn: () => {
            if (!target.alive || !this.state.running) return;
            target.iceStatueUntil = 0;
            target.hp = Math.round(target.maxHp * 0.30);
            this.spawnFloat(target.x, target.y, 'Nữ Vương Sống Lại!', '#67e8f9', 1.1);
            this.spawnEffect('ring', { x: target.x, y: target.y, radius: 1.4, color: '#67e8f9', duration: 0.6 });
          },
        });
        return true;
      }

      return false;
    },

    triggerHanTinhDeathFreeze(deadUnit) {
      const syn = this.state.synergies[deadUnit.team];
      if (
        deadUnit.faction === 'han-tinh' &&
        syn &&
        syn.factions['han-tinh'] &&
        syn.factions['han-tinh'].hiddenActive
      ) {
        this.spawnEffect('aoe', { x: deadUnit.x, y: deadUnit.y, radius: 2.2, color: '#93c5fd', duration: 0.55 });
        this.getEnemies(deadUnit).forEach((e) => {
          if (dist(deadUnit, e) <= 2.2) {
            this.applyFreeze(e, 2.0, deadUnit);
          }
        });
      }
    },

    triggerHonMangSoulAbsorb(deadUnit) {
      const syn = this.state.synergies[deadUnit.team];
      if (syn && syn.factions['hon-mang'] && syn.factions['hon-mang'].hiddenActive) {
        this.state.units.forEach((ally) => {
          if (ally.team === deadUnit.team && ally.alive && ally.faction === 'hon-mang') {
            ally.atkBonusRatio += 0.20;
            this.healUnit(ally, ally.maxHp * 0.20);
            this.spawnFloat(ally.x, ally.y - 0.25, 'Nuốt Linh Hồn!', '#f43f5e', 0.9);
          }
        });
      }
    },

    dealDamage(attacker, target, rawDamage, opts = {}) {
      const now = this.state.elapsed;
      if (!target.alive || isStealthed(target, now)) return 0;
      if (isPetrified(target, now)) {
        this.spawnFloat(target.x, target.y, 'Miễn ST', '#cbd5e1', 0.6);
        return 0;
      }

      // Synergy Nghề Thuật Sĩ + Trang bị tăng sát thương chiêu cuối
      let scaledRaw = rawDamage;
      if (opts.isSkill && attacker) {
        if (attacker.classId === 'thuat-si') {
          if (attacker.classTier >= 5) scaledRaw *= 1.35;
          else if (attacker.classTier >= 4) scaledRaw *= 1.20;
        }
        if (attacker.itemUltDmgPct > 0) {
          scaledRaw *= 1 + attacker.itemUltDmgPct;
        }
      }

      // Giáp Nhẹ (Da Dày - Fix 3 Mục 8): giảm 10% sát thương đòn thường nhận vào
      if (opts.isBasic && target.activePassives && target.activePassives['giap-nhe']) {
        scaledRaw *= Math.max(0.4, 1 - 0.10 * target.activePassives['giap-nhe']);
      }

      // KHẮC PHE Thiên Sứ <-> Hỗn Mang: x2 sát thương qua lại (đòn thường, chiêu cuối, DoT)
      const atkFaction = opts.sourceFaction || (attacker ? attacker.faction : null);
      if (isFactionCounter(atkFaction, target.faction)) {
        scaledRaw *= CONFIG.FACTION_COUNTER_MULTIPLIER || 2.0;
      }

      // Hiệu ứng tăng sát thương nhận vào (Pháp Sư Vực Thẳm: +15% ST từ mọi nguồn)
      let ampSum = 0;
      for (let i = 0; i < target.dmgAmpDebuffs.length; i++) {
        if (target.dmgAmpDebuffs[i].expiresAt > now) ampSum += target.dmgAmpDebuffs[i].pct;
      }
      if (ampSum > 0) scaledRaw *= 1 + ampSum;

      // Hiệu ứng giảm sát thương nhận vào (Rùa Biển Cổ: -20% ST cho đồng đội sau lưng)
      let maxDmgRed = 0;
      for (let i = 0; i < target.dmgReductions.length; i++) {
        if (target.dmgReductions[i].expiresAt > now) {
          maxDmgRed = Math.max(maxDmgRed, target.dmgReductions[i].pct);
        }
      }
      if (maxDmgRed > 0) scaledRaw *= 1 - Math.min(0.80, maxDmgRed);

      let dmg = scaledRaw;
      if (!opts.bypassArmor) {
        const armor = getEffectiveArmor(target, now);
        dmg = (scaledRaw * 100) / (100 + armor);
      }
      dmg = Math.max(1, dmg);

      // Kiểm tra phản đòn từ khiên (Long Nhân Cận Vệ: khiên còn phản 15% ST)
      let shieldReflectRatio = 0;
      for (let i = 0; i < target.shields.length; i++) {
        const sh = target.shields[i];
        if (sh.expiresAt > now && sh.amount > 0 && sh.reflectRatio) {
          shieldReflectRatio = Math.max(shieldReflectRatio, sh.reflectRatio);
        }
      }

      // Khiên hấp thụ trước máu (kiểm tra nổ khiên Quá Tải Hệ Thống & Vỏ Pha Lê)
      let remaining = dmg;
      let shieldAbsorbed = 0;
      const explodedShields = [];
      for (let i = 0; i < target.shields.length && remaining > 0; i++) {
        const sh = target.shields[i];
        if (sh.expiresAt <= now || sh.amount <= 0) continue;
        const absorbed = Math.min(sh.amount, remaining);
        sh.amount -= absorbed;
        shieldAbsorbed += absorbed;
        remaining -= absorbed;
        if (sh.amount <= 0 && sh.explodeOnBreak) {
          sh.explodeOnBreak = false;
          explodedShields.push({
            dmg: sh.explodeDamage || target.maxHp * 0.20,
            radius: sh.explodeRadius || 1.8,
            label: sh.explodeLabel || 'Nổ Quá Tải!',
            color: sh.explodeColor || '#38bdf8',
          });
        }
      }

      if (remaining > 0) {
        target.hp -= remaining;
      }

      // Ghi nhận thống kê trận đấu
      if (attacker && attacker.stats) attacker.stats.damageDealt += dmg;
      if (target && target.stats) target.stats.damageTaken += dmg;

      // Hỗn Mang Thú (Thân Thể Hỗn Loạn): hút lại 30% sát thương nhận vào thành HP
      if (target.alive && target.hp > 0 && target.absorbHealUntil > now && !opts.isReflect) {
        this.healUnit(target, dmg * target.absorbHealRatio);
      }

      // Hút máu người đánh (Hoá Linh ẩn / Chúa Tể Hỗn Mang / Quỷ Nhỏ / Vuốt Huyết Ma 30% / Rồng kích ẩn <40% HP +20%)
      const hasVuotHuyetMa = Boolean(attacker && attacker.activePassives && attacker.activePassives['vuot-huyet-ma']);
      const dragonLowHpLifesteal =
        attacker && attacker.faction === 'rong' && attacker.factionHidden && attacker.hp < attacker.maxHp * 0.40
          ? 0.20
          : 0;
      const totalLifesteal =
        (attacker ? attacker.lifestealRatio : 0) +
        (opts.extraLifesteal || 0) +
        (hasVuotHuyetMa ? 0.30 : 0) +
        dragonLowHpLifesteal;
      if (attacker && attacker.alive && totalLifesteal > 0 && !opts.isReflect) {
        const rawHeal = dmg * totalLifesteal;
        const actualHeal = this.healUnit(attacker, rawHeal);
        // Vuốt Huyết Ma (Huyết Thực - Fix 3 Mục 8): phần hút dư thành khiên, tối đa 15% máu
        if (hasVuotHuyetMa) {
          const overflow = rawHeal * (1 - getMaxHealReduction(attacker, now)) - actualHeal;
          if (overflow > 1) {
            const cap = attacker.maxHp * 0.15;
            const existing = attacker.shields.find((sh) => sh.tag === 'huyet-thuc' && sh.expiresAt > now);
            if (existing) {
              existing.amount = Math.min(cap, existing.amount + overflow);
              existing.expiresAt = now + 5;
            } else {
              attacker.shields.push({ amount: Math.min(cap, overflow), expiresAt: now + 5, tag: 'huyet-thuc' });
            }
          }
        }
      }

      // Số bay chuẩn Brief 4: ST thường = trắng, ST chiêu cuối = vàng to, ST bị khiên chặn = xám xanh
      if (shieldAbsorbed >= 1) {
        this.spawnFloat(target.x, target.y - 0.1, `-${Math.round(shieldAbsorbed)}`, '#94b8c8', 0.7, 'shield');
      }
      if (remaining >= 1) {
        if (opts.isSkill) {
          this.spawnFloat(target.x, target.y, `-${Math.round(remaining)}`, '#facc15', 0.85, 'skill');
        } else if (opts.isPoison) {
          this.spawnFloat(target.x, target.y, `-${Math.round(remaining)}`, '#a3e635', 0.7, 'basic');
        } else {
          this.spawnFloat(target.x, target.y, `-${Math.round(remaining)}`, '#ffffff', 0.7, 'basic');
        }
      }

      if (!opts.noManaOnHit && !opts.isPoison) {
        // Đá Mana (Nạp Năng - Fix 3 Mục 8): dính đòn được +10 mana thay vì +5
        const hitMana =
          target.activePassives && target.activePassives['da-mana'] ? 10 : CONFIG.MANA_ON_HIT;
        this.gainMana(target, hitMana);
      }

      // Lõi Mana Tinh Hạch (Chấn Động - Fix 3 Mục 8): khi tung chiêu cuối, mỗi địch trúng chiêu 30% bị choáng 1.2s
      if (
        opts.isSkill &&
        attacker &&
        attacker.activePassives &&
        attacker.activePassives['loi-mana-tinh-hach'] &&
        target.alive &&
        Math.random() < 0.30
      ) {
        this.applyStun(target, 1.2, attacker);
      }

      // Kích ẩn Băng Giá: đòn thường & chiêu cộng 1 lớp Băng
      if (!opts.isPoison && !opts.isReflect && attacker) {
        this.applyFrostStackIfHidden(attacker, target);
      }

      // Nổ khiên (Quá Tải Hệ Thống / Tinh Thể Con)
      if (explodedShields.length > 0) {
        explodedShields.forEach((ex) => {
          this.spawnFloat(target.x, target.y, ex.label, ex.color, 0.95);
          this.spawnEffect('aoe', { x: target.x, y: target.y, radius: ex.radius, color: ex.color, duration: 0.55 });
          this.getEnemies(target).forEach((e) => {
            if (dist(target, e) <= ex.radius) {
              this.dealDamage(target, e, ex.dmg, { isSkill: true, noManaOnHit: true });
            }
          });
        });
      }

      // Phản đòn (Cự Nhân Hoang Cự / Hỗn Mang Thú / Long Nhân Cận Vệ)
      const totalReflect =
        (target.reflectUntil > now ? target.reflectRatio : 0) + shieldReflectRatio;
      if (!opts.isReflect && !opts.isPoison && attacker && attacker.alive && totalReflect > 0) {
        const reflected = dmg * totalReflect;
        if (reflected >= 1) {
          this.dealDamage(target, attacker, reflected, {
            bypassArmor: true,
            isReflect: true,
            noManaOnHit: true,
          });
        }
      }

      if (target.hp <= 0) {
        const revived = this.tryReviveOnFatal(target);
        if (!revived) {
          target.hp = 0;
          target.alive = false;
          target.deadAt = now;

          // Kích ẩn Phe Hàn Tinh (đóng băng địch xung quanh 2s khi tướng Hàn Tinh chết)
          this.triggerHanTinhDeathFreeze(target);

          // Kích ẩn Phe Hỗn Mang (mỗi đồng đội chết, tướng Hỗn Mang còn sống +15% công & hồi 15% HP)
          this.triggerHonMangSoulAbsorb(target);

          // Trang bị Nhánh Cây Thần (Sa Mạc - Che Chở - Fix 3 Mục 8): người cầm chết -> hồi 30% HP đồng đội cùng phe thấp máu nhất
          if (target.activePassives && target.activePassives['nhanh-cay-than']) {
            const sameFactionAllies = this.getAllies(target).filter((a) => a.faction === target.faction);
            if (sameFactionAllies.length > 0) {
              sameFactionAllies.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
              this.healUnit(sameFactionAllies[0], sameFactionAllies[0].maxHp * 0.30);
              this.spawnFloat(sameFactionAllies[0].x, sameFactionAllies[0].y, 'Che Chở!', '#4ade80', 0.9);
            }
          }

          // Trang bị Tinh Thể Hàn Tâm (Hàn Tinh - Pha Lê Vỡ - Fix 3 Mục 8): người cầm chết -> đóng băng địch xung quanh 1.8s
          if (target.activePassives && target.activePassives['tinh-the-han-tam']) {
            this.spawnEffect('aoe', { x: target.x, y: target.y, radius: 2.2, color: '#93c5fd', duration: 0.55 });
            this.getEnemies(target).forEach((e) => {
              if (dist(target, e) <= 2.2) this.applyFreeze(e, 1.8, target);
            });
          }

          // Trang bị Thánh Vũ Quang Minh (Thiên Sứ - Thánh Hộ): GIỮ NGUYÊN (25% HP & +20% ST, tối đa 3 lần)
          this.state.units.forEach((ally) => {
            if (
              ally.team === target.team &&
              ally.alive &&
              ally.activePassives &&
              ally.activePassives['thanh-vu-quang-minh'] &&
              ally.thanhHoStacks < 3
            ) {
              ally.thanhHoStacks += 1;
              this.healUnit(ally, ally.maxHp * 0.25);
              this.spawnFloat(ally.x, ally.y - 0.25, `Thánh Hộ x${ally.thanhHoStacks}!`, '#fef08a', 0.9);
            }
          });

          // Trang bị Tim Vực Thẳm (Hỗn Mang - Nuốt Chửng - Fix 3 Mục 8): hạ 1 địch -> hồi 15% maxHP và +8% công cộng dồn
          if (attacker && attacker.alive && attacker.activePassives && attacker.activePassives['tim-vuc-tham']) {
            attacker.atkBonusRatio += 0.08;
            this.healUnit(attacker, attacker.maxHp * 0.15);
            this.spawnFloat(attacker.x, attacker.y - 0.25, 'Nuốt Chửng!', '#f43f5e', 0.9);
          }

          // Boss V25 Quỷ Hỗn Mang: hạ 1 tướng địch hồi 8% HP tối đa
          if (
            attacker &&
            attacker.alive &&
            attacker.isPveMonster &&
            attacker.monsterSpecial &&
            attacker.monsterSpecial.type === 'chaos-demon'
          ) {
            this.healUnit(attacker, attacker.maxHp * (attacker.monsterSpecial.onKillHealPct || 0.08));
            this.spawnFloat(attacker.x, attacker.y - 0.25, 'Hạ gục +8% HP!', '#f43f5e', 0.9);
          }

          // Boss V15 Golem Băng Hàn: chết đóng băng địch xung quanh 1 giây
          if (
            target.isPveMonster &&
            target.monsterSpecial &&
            target.monsterSpecial.type === 'ice-golem'
          ) {
            const sp = target.monsterSpecial;
            const rad = sp.deathFreezeRadius || 2.2;
            const dur = sp.deathFreezeSec || 1.0;
            this.spawnEffect('aoe', { x: target.x, y: target.y, radius: rad, color: '#67e8f9', duration: 0.6 });
            this.getEnemies(target).forEach((e) => {
              if (dist(target, e) <= rad) this.applyFreeze(e, dur, target);
            });
          }

          // Quái V1 Slime Rừng Lam: chết tách thành 2 Slime nhỏ (HP 150), 1 lần
          if (
            target.isPveMonster &&
            target.monsterSpecial &&
            target.monsterSpecial.type === 'split-on-death' &&
            target.splitsRemaining > 0
          ) {
            target.splitsRemaining -= 1;
            const sp = target.monsterSpecial;
            this.spawnFloat(target.x, target.y, 'Tách đôi!', '#4ade80', 1.0);
            [-0.65, 0.65].forEach((dx, idx) => {
              const child = this.createPveMonsterUnit(
                {
                  id: `${target.unitId}-nho`,
                  name: 'Slime Nhỏ',
                  isBoss: false,
                  hp: sp.childHp,
                  atk: sp.childAtk || 25,
                  armor: sp.childArmor || 0,
                  atkSpeed: 0.75,
                  range: 1,
                  special: null,
                },
                clamp(target.x + dx, 0, TOTAL_COLS - 1),
                clamp(target.y, 0, TOTAL_ROWS - 1),
                `slime_child_${effectIdSeq++}_${idx}`
              );
              this.state.units.push(child);
            });
          }
        }
      } else {
        this.checkLowHpPassives(target);
      }

      return dmg;
    },

    // --- Nội tại dưới 50% HP (Hoá Linh: 60% HP + 10% hút máu nếu có Kích ẩn Cuồng Hóa) ---
    checkLowHpPassives(u) {
      const threshold = u.classId === 'hoa-linh' && u.classHidden ? 0.60 : 0.50;
      if (!u.alive || u.hp > u.maxHp * threshold) return;

      if (u.unitId === 'e-lan' && !u.transformed) {
        u.transformed = true;
        u.range = 4;
        u.atkBonusRatio += 0.30;
        if (u.classHidden) u.lifestealRatio += 0.15;
        this.spawnFloat(u.x, u.y, 'Pháo kích (+30% công)!', '#38bdf8', 1.1);
        this.spawnEffect('ring', { x: u.x, y: u.y, radius: 1.2, color: '#38bdf8', duration: 0.6 });
      } else if (u.unitId === 'ho-ly-huyen-tinh' && !u.transformed) {
        u.transformed = true;
        u.atkBonusRatio += 0.30;
        u.onHitPoisonDuration = 3;
        if (u.classHidden) u.lifestealRatio += 0.15;
        this.spawnFloat(u.x, u.y, 'Hoá dạng thật!', '#c084fc', 1.1);
        this.spawnEffect('ring', { x: u.x, y: u.y, radius: 1.2, color: '#c084fc', duration: 0.6 });
      } else if (u.unitId === 'ran-chua-sa-mac' && !u.molted) {
        u.molted = true;
        this.healUnit(u, u.maxHp * 0.20);
        u.atkSpeedBonusRatio += 0.30;
        if (u.classHidden) u.lifestealRatio += 0.15;
        this.spawnFloat(u.x, u.y, 'Lột xác (+30% tốc)!', '#fbbf24', 1.1);
        this.spawnEffect('ring', { x: u.x, y: u.y, radius: 1.2, color: '#fbbf24', duration: 0.6 });
      } else if (u.unitId === 'hon-long-hoang' && !u.transformed) {
        // Hỗn Long Hoàng: dưới 50% HP vào dạng cuồng hỗn mang +20% tốc đánh
        u.transformed = true;
        u.atkSpeedBonusRatio += 0.20;
        if (u.classHidden) u.lifestealRatio += 0.15;
        this.spawnFloat(u.x, u.y, 'Cuồng Hỗn Mang (+20% tốc)!', '#f97316', 1.1);
        this.spawnEffect('ring', { x: u.x, y: u.y, radius: 1.2, color: '#f97316', duration: 0.6 });
      } else if (u.unitId === 'golem-han-tinh' && !u.reformed) {
        // Golem Hàn Tinh Tái Hợp: dưới 50% HP hồi 25% HP, 1 lần/trận (HỒI MÁU, không tính hồi sinh)
        u.reformed = true;
        this.healUnit(u, u.maxHp * 0.25);
        if (u.classHidden) u.lifestealRatio += 0.15;
        this.spawnFloat(u.x, u.y, 'Tái Hợp (+25% HP)!', '#93c5fd', 1.1);
        this.spawnEffect('ring', { x: u.x, y: u.y, radius: 1.2, color: '#93c5fd', duration: 0.6 });
      } else if (u.unitId === 'chua-te-hon-mang' && !u.transformed) {
        // Chúa Tể Hỗn Mang: dưới 50% HP hoá dạng quỷ lớn: +35% công, hút máu 25%
        u.transformed = true;
        u.atkBonusRatio += 0.35;
        u.lifestealRatio += 0.25 + (u.classHidden ? 0.15 : 0);
        this.spawnFloat(u.x, u.y, 'Quỷ Lớn (+35% công)!', '#f43f5e', 1.1);
        this.spawnEffect('ring', { x: u.x, y: u.y, radius: 1.3, color: '#f43f5e', duration: 0.6 });
      }
    },

    getEnemies(u) {
      const now = this.state.elapsed;
      return this.state.units.filter((o) => o.team !== u.team && isTargetable(o, now));
    },

    getAllies(u) {
      return this.state.units.filter((o) => o.team === u.team && o.alive);
    },

    findNearestEnemy(u) {
      const enemies = this.getEnemies(u);
      let best = null;
      let bestD = Infinity;
      for (let i = 0; i < enemies.length; i++) {
        const d = dist(u, enemies[i]);
        if (d < bestD) {
          bestD = d;
          best = enemies[i];
        }
      }
      return best;
    },

    findLowestHpEnemy(u) {
      const enemies = this.getEnemies(u);
      if (!enemies.length) return null;
      return enemies.reduce((a, b) => (b.hp < a.hp ? b : a));
    },

    findHighestHpEnemy(u) {
      const enemies = this.getEnemies(u);
      if (!enemies.length) return null;
      return enemies.reduce((a, b) => (b.hp > a.hp ? b : a));
    },

    findFarthestEnemy(u) {
      const enemies = this.getEnemies(u);
      if (!enemies.length) return null;
      return enemies.reduce((a, b) => (dist(u, b) > dist(u, a) ? b : a));
    },

    findHighestAtkEnemy(u) {
      const now = this.state.elapsed;
      const enemies = this.getEnemies(u);
      if (!enemies.length) return null;
      return enemies.reduce((a, b) => (getEffectiveAtk(b, now) > getEffectiveAtk(a, now) ? b : a));
    },

    findFastestEnemy(u) {
      const now = this.state.elapsed;
      const enemies = this.getEnemies(u);
      if (!enemies.length) return null;
      return enemies.reduce((a, b) =>
        getEffectiveAtkSpeed(b, now) > getEffectiveAtkSpeed(a, now) ? b : a
      );
    },

    findStrongestEnemy(u) {
      const now = this.state.elapsed;
      const enemies = this.getEnemies(u);
      if (!enemies.length) return null;
      return enemies.reduce((a, b) => {
        const scoreA = getEffectiveAtk(a, now) * a.star + a.maxHp * 0.05;
        const scoreB = getEffectiveAtk(b, now) * b.star + b.maxHp * 0.05;
        return scoreB > scoreA ? b : a;
      });
    },

    findDensestEnemyClusterCenter(u, radius = 2.0) {
      const enemies = this.getEnemies(u);
      if (!enemies.length) return null;
      let bestTarget = enemies[0];
      let bestCount = -1;
      for (let i = 0; i < enemies.length; i++) {
        let count = 0;
        for (let j = 0; j < enemies.length; j++) {
          if (dist(enemies[i], enemies[j]) <= radius) count++;
        }
        if (count > bestCount) {
          bestCount = count;
          bestTarget = enemies[i];
        }
      }
      return { x: bestTarget.x, y: bestTarget.y, primary: bestTarget };
    },

    findLowestHpAlly(u) {
      const allies = this.getAllies(u);
      if (!allies.length) return null;
      return allies.reduce((a, b) => (b.hp / b.maxHp < a.hp / a.maxHp ? b : a));
    },

    findAllyBehind(u) {
      const alliesBehind = this.getAllies(u).filter((a) => {
        if (a.uid === u.uid) return false;
        return u.team === 'player' ? a.y > u.y - 0.2 : a.y < u.y + 0.2;
      });
      if (!alliesBehind.length) return null;
      alliesBehind.sort((a, b) => dist(u, a) - dist(u, b));
      return alliesBehind[0];
    },

    // --- Đánh thường ---
    performBasicAttack(u, target) {
      const now = this.state.elapsed;
      u.lastAttackAnimAt = now;

      // Hiệu ứng mù (30% đánh trượt)
      if (u.blindUntil > now && Math.random() < 0.30) {
        this.spawnFloat(target.x, target.y, 'Trượt!', '#94a3b8', 0.65);
        return;
      }

      // Cơ chế NÉ ĐÒN (chỉ áp cho đòn đánh thường; không gây ST, không tích mana cho cả 2 bên)
      const dodgeChance = getEffectiveDodge(target, now);
      if (dodgeChance > 0 && Math.random() < dodgeChance) {
        this.spawnFloat(target.x, target.y, 'Né!', '#a3e635', 0.65);
        target.dodgeCount = (target.dodgeCount || 0) + 1;

        // Dây Tốc Độ (Tàn Ảnh - Fix 3 Mục 8): né thành công -> +20% tốc đánh trong 4s
        if (target.activePassives && target.activePassives['day-toc-do']) {
          target.atkSpeedBuffs.push({ pct: 0.20, expiresAt: now + 4, tag: 'tan-anh' });
        }
        // Găng Né (Phản Xạ - Fix 3 Mục 8): né thành công -> hồi 10 mana
        if (target.activePassives && target.activePassives['gang-ne']) {
          this.gainMana(target, 10);
        }
        // Áo Choàng Vô Ảnh (Bóng Ma - Fix 3 Mục 8): né đủ 2 lần -> tàng hình 2s, địch mất mục tiêu
        if (
          target.activePassives &&
          target.activePassives['ao-choang-vo-anh'] &&
          target.dodgeCount % 2 === 0
        ) {
          target.ghostStealthUntil = now + 2.0;
          this.spawnFloat(target.x, target.y - 0.2, 'Bóng Ma (2s)!', '#cbd5e1', 0.9);
        }
        return;
      }

      // Hiệu ứng đạn bay / vệt chém + chớp trúng đòn (chỉ hiển thị, không ảnh hưởng kết quả — Brief 8)
      if (!this.state.manualStep) {
        const isRanged = u.range >= 3;
        const projColor = u.team === 'player' ? '#7dd3fc' : '#fca5a5';
        this.spawnEffect('projectile', {
          x: u.x,
          y: u.y,
          x2: target.x,
          y2: target.y,
          color: projColor,
          isRanged,
          duration: isRanged ? 0.18 : 0.12,
        });
        this.spawnEffect('hit', {
          x: target.x,
          y: target.y,
          color: projColor,
          duration: 0.16,
        });
        if (CLVT.Sfx) CLVT.Sfx.play('hit');
      }

      u.basicAttackCount = (u.basicAttackCount || 0) + 1;
      // Kiếm Gỉ (Sát Ý): mỗi đòn đánh +1% công, tối đa 10 tầng
      if (u.activePassives && u.activePassives['kiem-gi'] && u.satYStacks < 10) {
        u.satYStacks += 1;
      }

      let atk = getEffectiveAtk(u, now);

      // Đại Kiếm Đoạn Thiên (Chém Đôi - Fix 3 Mục 8): 25% tỉ lệ đòn đánh gây 180% sát thương
      if (u.activePassives && u.activePassives['dai-kiem-doan-thien'] && Math.random() < 0.25) {
        atk *= 1.80;
        this.spawnFloat(u.x, u.y - 0.25, 'Chém Đôi!', '#facc15', 0.75);
      }

      // Ngọc Hải Thần (Thủy Triều - Fix 3 Mục 8): đòn đánh kế tiếp +80% sát thương
      if (u.thuyTrieuEmpowered) {
        u.thuyTrieuEmpowered = false;
        atk *= 1.80;
        this.spawnFloat(u.x, u.y - 0.25, 'Thủy Triều +80%!', '#2dd4bf', 0.8);
      }

      // Synergy Nghề Ảnh Sát: tăng sát thương đòn đầu
      if (!u.firstAttackDone) {
        u.firstAttackDone = true;
        if (u.classId === 'anh-sat') {
          if (u.classHidden) atk *= 1.70;
          else if (u.classTier >= 5) atk *= 1.35;
          else if (u.classTier >= 4) atk *= 1.20;
        }
      }

      this.dealDamage(u, target, atk, { isBasic: true });
      this.gainMana(u, CONFIG.MANA_ON_ATTACK);

      // Tim Băng Vĩnh Cửu (Băng Giá - Hàn Tâm - Fix 3 Mục 8): đòn đánh làm chậm 15%; 3 lần liên tiếp -> đóng băng 1.2s
      if (u.activePassives && u.activePassives['tim-bang-vinh-cuu'] && target.alive) {
        this.applySlow(target, 0.15, 2.0, u);
        target.hanTamStacks = (target.hanTamStacks || 0) + 1;
        if (target.hanTamStacks >= 3) {
          target.hanTamStacks = 0;
          this.applyFreeze(target, 1.2, u);
        }
      }

      // Động Cơ Lôi Tâm (Quá Tải - Fix 3 Mục 8): 15% tỉ lệ đánh thêm 1 đòn bằng 75% sát thương
      if (
        u.activePassives &&
        u.activePassives['dong-co-loi-tam'] &&
        target.alive &&
        Math.random() < 0.15
      ) {
        this.dealDamage(u, target, atk * 0.75, { isBasic: true, noManaOnHit: true });
        this.spawnFloat(u.x, u.y - 0.25, 'Quá Tải!', '#38bdf8', 0.7);
      }

      // Song Kiếm Lôi Phong (Liên Hoàn - Fix 3 Mục 8): mỗi đòn thứ 3 đánh thêm 1 đòn 100% ST vào địch khác gần nhất
      if (
        u.activePassives &&
        u.activePassives['song-kiem-loi-phong'] &&
        u.basicAttackCount % 3 === 0
      ) {
        const others = this.getEnemies(u)
          .filter((e) => e.uid !== target.uid)
          .sort((a, b) => dist(u, a) - dist(u, b));
        if (others.length > 0) {
          this.dealDamage(u, others[0], atk * 1.00, { isBasic: true });
          this.spawnFloat(others[0].x, others[0].y - 0.2, 'Liên Hoàn!', '#38bdf8', 0.75);
        }
      }

      // Hỗn Long Hoàng dạng hỗn mang: đòn đánh nổ diện rộng nhỏ (bán kính 1.4, 50% công)
      if (u.dragonFormUntil > now) {
        this.spawnEffect('aoe', { x: target.x, y: target.y, radius: 1.4, color: '#f97316', duration: 0.25 });
        this.getEnemies(u).forEach((e) => {
          if (e.uid !== target.uid && dist(target, e) <= 1.4) {
            this.dealDamage(u, e, atk * 0.50, { isBasic: true, noManaOnHit: true });
          }
        });
      }

      // Kích ẩn Nghề Thần Xạ (Xuyên Tâm)
      if (u.classId === 'than-xa' && u.classHidden) {
        const dx = target.x - u.x;
        const dy = target.y - u.y;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len;
        const uy = dy / len;
        this.getEnemies(u).forEach((e) => {
          if (e.uid === target.uid) return;
          const ex = e.x - target.x;
          const ey = e.y - target.y;
          const proj = ex * ux + ey * uy;
          if (proj > 0 && proj <= 2.6) {
            const perp = Math.abs(ex * uy - ey * ux);
            if (perp <= 0.75) {
              this.dealDamage(u, e, atk * 0.75, { isBasic: true });
            }
          }
        });
      }

      // Kích ẩn Nghề Cơ Tượng (Pháo Đài - Fix 4 Mục 3): đòn bắn của tháp pháo lan 40% sát thương
      if (u.isTurret && u.classHidden) {
        this.getEnemies(u).forEach((e) => {
          if (e.uid === target.uid) return;
          if (dist(target, e) <= 1.6) {
            this.dealDamage(u, e, atk * 0.40, { isBasic: true, noManaOnHit: true });
          }
        });
      }

      // Quái V5 Nhện Chúa Sa Mạc: đòn đánh gây độc 2% HP tối đa/giây trong 3 giây
      if (
        u.isPveMonster &&
        u.monsterSpecial &&
        u.monsterSpecial.type === 'on-hit-poison' &&
        target.alive
      ) {
        this.applyPoison(target, {
          mode: 'maxHpPct',
          pctPerSec: u.monsterSpecial.percentMaxHpPerSec,
          durationSec: u.monsterSpecial.durationSec,
          source: u,
        });
      }

      // Nội tại Hồ Ly Huyền Tinh
      if (u.onHitPoisonDuration > 0 && target.alive) {
        this.applyPoison(target, { mode: 'atk', source: u, durationSec: u.onHitPoisonDuration });
      }

      // Chiêu Cuồng Sa của Chiến Binh Thằn Lằn
      if (u.frenzyUntil > now && target.alive && !isCCImmune(target, now)) {
        target.armorReductionFlat += 2;
      }
    },

    // =========================================================================
    // 68 CHIÊU CUỐI (24 Brief 1 + 44 Brief 2)
    // =========================================================================
    castUltimate(u, currentTarget, powerScale = 1.0, isBonusCast = false) {
      const now = this.state.elapsed;
      const atk = getEffectiveAtk(u, now) * powerScale;
      if (!isBonusCast) {
        u.mana = 0;
      }
      u.lastCastAnimAt = now;
      const uDef = DATA.getUnitById ? DATA.getUnitById(u.unitId) : null;
      const uCost = u.cost || (uDef ? uDef.cost : 1);
      const isFourCost = uCost >= 4;
      this.spawnFloat(
        u.x,
        u.y - 0.25,
        isBonusCast ? `${u.skillName} (${Math.round(powerScale * 100)}%)` : u.skillName,
        isFourCost ? '#fef08a' : '#fde047',
        isFourCost ? 1.25 : 1.0,
        'ult-name'
      );

      const enemies = this.getEnemies(u);
      const target =
        currentTarget && isTargetable(currentTarget, now) ? currentTarget : this.findNearestEnemy(u);

      // Hiệu ứng chiêu cuối riêng từng tướng (68 loài) + bản 4 vàng hoành tráng (chỉ hiển thị — Brief 10)
      if (!this.state.manualStep) {
        const fInfo = DATA.FACTIONS && DATA.FACTIONS[u.faction];
        this.spawnEffect('ult', {
          unitId: u.unitId,
          classId: u.classId,
          faction: u.faction || 'khoa-hoc',
          cost: uCost,
          isFourCost,
          x: u.x,
          y: u.y,
          x2: target ? target.x : u.x,
          y2: target ? target.y : u.y,
          color: fInfo ? fInfo.color : '#fde047',
          duration: isFourCost ? 0.72 : 0.55,
        });
        if (isFourCost) {
          this.state.lastFourCostUltId = effectIdSeq++;
        }
        if (CLVT.Sfx) CLVT.Sfx.play('ult');
      }

      switch (u.unitId) {
        // ==================== PHE 1: KHOA HỌC ====================
        case 'thiet-khuyen': {
          this.addShield(u, u.maxHp * 0.25 * powerScale, 5);
          const behind = this.findAllyBehind(u);
          if (behind) this.addShield(behind, behind.maxHp * 0.25 * powerScale, 5);
          this.spawnEffect('ring', { x: u.x, y: u.y, radius: 1.2, color: '#38bdf8', duration: 0.5 });
          break;
        }
        case 'binh-si-thien-duong': {
          for (let i = 0; i < 5; i++) {
            this.state.pendingActions.push({
              triggerAt: now + i * 0.1,
              fn: () => {
                if (!u.alive) return;
                const t = target && target.alive ? target : this.findNearestEnemy(u);
                if (!t) return;
                this.spawnEffect('beam', { x: u.x, y: u.y, x2: t.x, y2: t.y, color: '#38bdf8', duration: 0.14 });
                this.dealDamage(u, t, getEffectiveAtk(u, this.state.elapsed) * 0.40 * powerScale, { isSkill: true });
              },
            });
          }
          break;
        }
        case 'thiet-hung': {
          const cx = target ? (u.x + target.x) * 0.5 : u.x;
          const cy = target ? (u.y + target.y) * 0.5 : u.y + (u.team === 'player' ? -1 : 1);
          this.spawnEffect('aoe', { x: cx, y: cy, radius: 1.8, color: '#38bdf8', duration: 0.5 });
          enemies.forEach((e) => {
            if (Math.hypot(e.x - cx, e.y - cy) <= 1.8) this.dealDamage(u, e, atk * 2.0, { isSkill: true });
          });
          u.atkBonusRatio += 0.10 * powerScale;
          break;
        }
        case 'co-mieu': {
          u.stealthUntil = now + 1.0;
          this.spawnEffect('ring', { x: u.x, y: u.y, radius: 0.8, color: '#94a3b8', duration: 0.4 });
          this.state.pendingActions.push({
            triggerAt: now + 1.0,
            fn: () => {
              if (!u.alive) return;
              const prey = this.findLowestHpEnemy(u);
              if (!prey) return;
              const backOffset = prey.team === 'enemy' ? -0.8 : 0.8;
              u.x = clamp(prey.x, 0, TOTAL_COLS - 1);
              u.y = clamp(prey.y + backOffset, 0, TOTAL_ROWS - 1);
              this.spawnEffect('ring', { x: prey.x, y: prey.y, radius: 1.0, color: '#38bdf8', duration: 0.4 });
              this.dealDamage(u, prey, getEffectiveAtk(u, this.state.elapsed) * 2.5 * powerScale, { isSkill: true });
            },
          });
          break;
        }
        case 'dien-ung': {
          if (!target) break;
          const dx = target.x - u.x;
          const dy = target.y - u.y;
          const len = Math.hypot(dx, dy) || 1;
          const ux = dx / len;
          const uy = dy / len;
          const endX = clamp(u.x + ux * 9, 0, TOTAL_COLS - 1);
          const endY = clamp(u.y + uy * 9, 0, TOTAL_ROWS - 1);
          this.spawnEffect('beam', { x: u.x, y: u.y, x2: endX, y2: endY, color: '#38bdf8', duration: 0.4 });
          enemies.forEach((e) => {
            const ex = e.x - u.x;
            const ey = e.y - u.y;
            if (ex * ux + ey * uy > 0 && Math.abs(ex * uy - ey * ux) <= 0.85) {
              this.dealDamage(u, e, atk * 1.8, { isSkill: true });
            }
          });
          break;
        }
        case 'co-cu': {
          // Chiến Cơ Thiên Dương — Oanh Tạc Tên Lửa (Brief 11 Mục 2.2: 140% công diện rộng, thuần sát thương)
          const center = this.findDensestEnemyClusterCenter(u, 2.2);
          if (!center) break;
          this.spawnEffect('aoe', { x: center.x, y: center.y, radius: 2.2, color: '#fb923c', duration: 0.6 });
          enemies.forEach((e) => {
            if (Math.hypot(e.x - center.x, e.y - center.y) <= 2.2) {
              this.dealDamage(u, e, atk * 1.4, { isSkill: true });
            }
          });
          break;
        }
        case 'ky-su-thien-duong': {
          const ally = this.findLowestHpAlly(u);
          if (!ally) break;
          this.healUnit(ally, ally.maxHp * 0.30 * powerScale, u);
          this.cleanseDebuffs(ally);
          this.spawnEffect('ring', { x: ally.x, y: ally.y, radius: 1.1, color: '#4ade80', duration: 0.5 });
          break;
        }
        case 'e-lan': {
          const center =
            this.findDensestEnemyClusterCenter(u, 2.2) || (target ? { x: target.x, y: target.y } : null);
          if (!center) break;
          this.spawnEffect('beam', { x: u.x, y: u.y, x2: center.x, y2: center.y, color: '#38bdf8', duration: 0.25 });
          this.spawnEffect('aoe', { x: center.x, y: center.y, radius: 2.2, color: '#0ea5e9', duration: 0.6 });
          enemies.forEach((e) => {
            if (Math.hypot(e.x - center.x, e.y - center.y) <= 2.2) this.dealDamage(u, e, atk * 2.8, { isSkill: true });
          });
          break;
        }

        // ==================== PHE 2: MA PHÁP ====================
        case 'hoc-do-huyen-tinh': {
          const picked = enemies.slice().sort((a, b) => dist(u, a) - dist(u, b)).slice(0, 3);
          picked.forEach((e) => {
            this.spawnEffect('beam', { x: u.x, y: u.y, x2: e.x, y2: e.y, color: '#c084fc', duration: 0.3 });
            this.dealDamage(u, e, atk * 0.8, { isSkill: true });
          });
          break;
        }
        case 'qua-huyen-tinh': {
          const prey = this.findLowestHpEnemy(u);
          if (!prey) break;
          u.x = clamp(prey.x + (u.x < prey.x ? -0.6 : 0.6), 0, TOTAL_COLS - 1);
          u.y = clamp(prey.y + (u.team === 'player' ? 0.6 : -0.6), 0, TOTAL_ROWS - 1);
          this.spawnEffect('ring', { x: prey.x, y: prey.y, radius: 1.0, color: '#c084fc', duration: 0.45 });
          this.dealDamage(u, prey, atk * 2.2, { isSkill: true });
          if (prey.alive && !isCCImmune(prey, now)) {
            prey.blindUntil = Math.max(prey.blindUntil, now + 3);
            this.spawnFloat(prey.x, prey.y, 'Mù 3s!', '#c084fc', 0.8);
          }
          break;
        }
        case 'phap-su-dong-phu': {
          const center = this.findDensestEnemyClusterCenter(u, 2.0);
          if (!center) break;
          const curseMult = getCurseMultiplier(u) * powerScale;
          const expiresAt = getCurseExpiry(u, now, 6);
          this.spawnEffect('aoe', { x: center.x, y: center.y, radius: 2.0, color: '#a855f7', duration: 0.6 });
          enemies.forEach((e) => {
            if (Math.hypot(e.x - center.x, e.y - center.y) <= 2.0 && !isCCImmune(e, now)) {
              e.armorDebuffs.push({ pct: Math.min(0.85, 0.30 * curseMult), expiresAt });
              e.healReductions.push({ pct: Math.min(0.85, 0.30 * curseMult), expiresAt });
              this.spawnFloat(e.x, e.y, 'Suy yếu!', '#d8b4fe', 0.75);
            }
          });
          break;
        }
        case 'ho-ly-huyen-tinh': {
          const cx = target ? target.x : u.x;
          const cy = target ? target.y : u.y + (u.team === 'player' ? -1.2 : 1.2);
          this.spawnEffect('aoe', { x: cx, y: cy, radius: 1.9, color: '#e879f9', duration: 0.5 });
          enemies.forEach((e) => {
            if (Math.hypot(e.x - cx, e.y - cy) <= 1.9) this.dealDamage(u, e, atk * 1.8, { isSkill: true });
          });
          break;
        }
        case 'tuong-da-huyen-tinh': {
          u.petrifyUntil = now + 3.0;
          this.spawnEffect('ring', { x: u.x, y: u.y, radius: 1.0, color: '#94a3b8', duration: 0.7 });
          for (let i = 1; i <= 3; i++) {
            this.state.pendingActions.push({
              triggerAt: now + i,
              fn: () => {
                if (u.alive) this.healUnit(u, (u.maxHp * 0.25 * powerScale) / 3);
              },
            });
          }
          break;
        }
        case 'phap-su-dong-chinh': {
          const strongest = this.findStrongestEnemy(u);
          if (!strongest) break;
          this.spawnEffect('beam', { x: u.x, y: u.y, x2: strongest.x, y2: strongest.y, color: '#c084fc', duration: 0.35 });
          this.applySeal(strongest, 2.5 * powerScale, u);
          break;
        }
        case 'ky-lan-huyen-tinh': {
          const center = this.findDensestEnemyClusterCenter(u, 1.8);
          if (!center) break;
          u.x = clamp(center.x, 0, TOTAL_COLS - 1);
          u.y = clamp(center.y, 0, TOTAL_ROWS - 1);
          this.spawnEffect('aoe', { x: u.x, y: u.y, radius: 1.8, color: '#c084fc', duration: 0.55 });
          enemies.forEach((e) => {
            if (dist(u, e) <= 1.8) {
              this.dealDamage(u, e, atk * 1.8, { isSkill: true });
              this.applySlow(e, 0.40, 2, u);
            }
          });
          break;
        }
        case 'nguoi-thua-ke': {
          const center = this.findDensestEnemyClusterCenter(u, 2.4);
          if (!center) break;
          this.spawnEffect('aoe', { x: center.x, y: center.y, radius: 2.4, color: '#f43f5e', duration: 0.75 });
          enemies.forEach((e) => {
            if (Math.hypot(e.x - center.x, e.y - center.y) <= 2.4) this.dealDamage(u, e, atk * 3.2, { isSkill: true });
          });
          this.state.zones.push({
            x: center.x,
            y: center.y,
            radius: 2.2,
            team: u.team,
            expiresAt: now + 5.0,
            tickAccum: 0,
            dps: atk * CONFIG.DEFAULT_POISON_ATK_RATIO,
            sourceUid: u.uid,
            sourceFaction: u.faction,
          });
          break;
        }

        // ==================== PHE 3: SA MẠC ====================
        case 'nhen-sa-mac': {
          const far = this.findFarthestEnemy(u);
          if (!far) break;
          this.spawnEffect('beam', { x: u.x, y: u.y, x2: far.x, y2: far.y, color: '#fbbf24', duration: 0.3 });
          u.x = clamp(far.x + (u.x < far.x ? -0.65 : 0.65), 0, TOTAL_COLS - 1);
          u.y = clamp(far.y + (u.team === 'player' ? 0.65 : -0.65), 0, TOTAL_ROWS - 1);
          this.dealDamage(u, far, atk * 2.0, { isSkill: true });
          this.applyPoison(far, { mode: 'atk', dps: atk * CONFIG.DEFAULT_POISON_ATK_RATIO, source: u, durationSec: 4 });
          break;
        }
        case 'chien-binh-than-lan': {
          u.atkSpeedBuffs.push({ pct: 0.40 * powerScale, expiresAt: now + 5, tag: 'cuong-sa' });
          u.frenzyUntil = Math.max(u.frenzyUntil, now + 5);
          this.spawnEffect('ring', { x: u.x, y: u.y, radius: 1.0, color: '#fbbf24', duration: 0.45 });
          break;
        }
        case 'bo-cap-hoang-kim': {
          const tank = this.findHighestHpEnemy(u);
          if (!tank) break;
          this.spawnEffect('beam', { x: u.x, y: u.y, x2: tank.x, y2: tank.y, color: '#a3e635', duration: 0.3 });
          this.applyPoison(tank, { mode: 'maxHpPct', pctPerSec: 0.03 * powerScale, source: u, durationSec: 5 });
          if (!isCCImmune(tank, now)) {
            const curseMult = getCurseMultiplier(u);
            tank.healReductions.push({
              pct: Math.min(0.90, 0.50 * curseMult * powerScale),
              expiresAt: getCurseExpiry(u, now, 5),
            });
          }
          this.spawnFloat(tank.x, tank.y, 'Độc 3% HP + Giảm hồi!', '#a3e635', 0.85);
          break;
        }
        case 'te-tu-cay-than': {
          const ally = this.findLowestHpAlly(u);
          if (!ally) break;
          this.healUnit(ally, ally.maxHp * 0.25 * powerScale, u);
          this.addShield(ally, ally.maxHp * 0.15 * powerScale, 6);
          this.spawnEffect('ring', { x: ally.x, y: ally.y, radius: 1.1, color: '#4ade80', duration: 0.5 });
          break;
        }
        case 'ran-ho-mang': {
          const center = this.findDensestEnemyClusterCenter(u, 2.0);
          if (!center) break;
          this.spawnEffect('aoe', { x: center.x, y: center.y, radius: 2.0, color: '#84cc16', duration: 0.55 });
          enemies.forEach((e) => {
            if (Math.hypot(e.x - center.x, e.y - center.y) <= 2.0) {
              this.dealDamage(u, e, atk * 1.2, { isSkill: true });
              this.applyPoison(e, { mode: 'atk', dps: atk * CONFIG.DEFAULT_POISON_ATK_RATIO, source: u, durationSec: 3 });
              this.applySlow(e, 0.30, 3, u);
            }
          });
          break;
        }
        case 'ran-chua-sa-mac': {
          const strongest = this.findStrongestEnemy(u);
          if (!strongest) break;
          this.applyBind(strongest, 1.5, u);
          for (let i = 0; i < 3; i++) {
            this.state.pendingActions.push({
              triggerAt: now + i * 0.5,
              fn: () => {
                if (u.alive && strongest.alive) {
                  this.dealDamage(u, strongest, getEffectiveAtk(u, this.state.elapsed) * 0.30 * powerScale, { isSkill: true });
                }
              },
            });
          }
          break;
        }
        case 'cu-nhan-hoang-cu': {
          u.reflectUntil = now + 6;
          u.reflectRatio = 0.40 * powerScale;
          u.ccImmuneUntil = now + 6;
          this.spawnEffect('ring', { x: u.x, y: u.y, radius: 1.2, color: '#fb923c', duration: 0.6 });
          break;
        }
        case 'vua-cu-nhan': {
          const cx = target ? (u.x + target.x) * 0.5 : u.x;
          const cy = target ? (u.y + target.y) * 0.5 : u.y + (u.team === 'player' ? -1 : 1);
          this.spawnEffect('aoe', { x: cx, y: cy, radius: 2.0, color: '#f59e0b', duration: 0.6 });
          enemies.forEach((e) => {
            if (Math.hypot(e.x - cx, e.y - cy) <= 2.0) {
              this.dealDamage(u, e, atk * 2.6, { isSkill: true });
              this.applyStun(e, 1.0, u);
            }
          });
          break;
        }

        // ==================== PHE 4: RỒNG (8) ====================
        case 'long-nhan-can-ve': {
          // Vảy Hỗn Long: khiên 25% HP; khiên còn thì phản 15% sát thương nhận vào
          this.addShield(u, u.maxHp * 0.25 * powerScale, 6, { reflectRatio: 0.15 });
          this.spawnEffect('ring', { x: u.x, y: u.y, radius: 1.1, color: '#f97316', duration: 0.5 });
          break;
        }
        case 'au-long': {
          // Hơi Thở Hắc Hoả: phun lửa hình nón trước mặt, 160% công
          if (!target) break;
          const dx = target.x - u.x;
          const dy = target.y - u.y;
          const len = Math.hypot(dx, dy) || 1;
          const ux = dx / len;
          const uy = dy / len;
          this.spawnEffect('aoe', { x: u.x + ux * 1.6, y: u.y + uy * 1.6, radius: 1.8, color: '#f97316', duration: 0.5 });
          enemies.forEach((e) => {
            const d = dist(u, e);
            if (d <= 3.5) {
              const dot = ((e.x - u.x) * ux + (e.y - u.y) * uy) / (d || 1);
              if (dot >= 0.55) {
                this.dealDamage(u, e, atk * 1.6, { isSkill: true });
              }
            }
          });
          break;
        }
        case 'long-nhan-te-ti': {
          // Tế Long Mộ: hồi 20% HP cho 2 đồng đội thấp máu nhất, +10% công trong 5s
          const allies = this.getAllies(u)
            .slice()
            .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)
            .slice(0, 2);
          allies.forEach((ally) => {
            this.healUnit(ally, ally.maxHp * 0.20 * powerScale, u);
            ally.atkBuffs.push({ pct: 0.10 * powerScale, expiresAt: now + 5 });
            this.spawnEffect('ring', { x: ally.x, y: ally.y, radius: 1.0, color: '#fb923c', duration: 0.45 });
          });
          break;
        }
        case 'song-dau-long': {
          // Song Đầu Cắn Xé: cắn 2 địch kề bên, mỗi đầu 140% công
          const near = enemies.slice().sort((a, b) => dist(u, a) - dist(u, b)).slice(0, 2);
          near.forEach((e) => {
            this.spawnEffect('ring', { x: e.x, y: e.y, radius: 0.9, color: '#f97316', duration: 0.4 });
            this.dealDamage(u, e, atk * 1.4, { isSkill: true });
          });
          break;
        }
        case 'long-nhan-thich-khach': {
          // Trảo Long Ám Sát: nhảy sau lưng địch công cao nhất, cào 260% công, giảm 20 giáp 4s
          const carry = this.findHighestAtkEnemy(u);
          if (!carry) break;
          const backOffset = carry.team === 'enemy' ? -0.75 : 0.75;
          u.x = clamp(carry.x, 0, TOTAL_COLS - 1);
          u.y = clamp(carry.y + backOffset, 0, TOTAL_ROWS - 1);
          this.spawnEffect('ring', { x: carry.x, y: carry.y, radius: 1.0, color: '#f97316', duration: 0.45 });
          this.dealDamage(u, carry, atk * 2.6, { isSkill: true });
          if (carry.alive && !isCCImmune(carry, now)) {
            carry.armorFlatDebuffs.push({ flat: 20 * powerScale, expiresAt: now + 4 });
          }
          break;
        }
        case 'hac-long': {
          // Quét Đuôi Long: diện rộng quanh mình 190% công + hất lui địch
          this.spawnEffect('aoe', { x: u.x, y: u.y, radius: 2.0, color: '#ea580c', duration: 0.5 });
          enemies.forEach((e) => {
            if (dist(u, e) <= 2.0) {
              this.dealDamage(u, e, atk * 1.9, { isSkill: true });
              if (e.alive) this.applyKnockback(u, e, 1);
            }
          });
          break;
        }
        case 'hon-long-hoang': {
          // Hỗn Long Giáng Thế: hoá dạng hỗn mang 8s: +30% công, đòn đánh nổ diện rộng nhỏ
          u.atkBuffs.push({ pct: 0.30 * powerScale, expiresAt: now + 8 });
          u.dragonFormUntil = Math.max(u.dragonFormUntil, now + 8);
          this.spawnEffect('ring', { x: u.x, y: u.y, radius: 1.4, color: '#f97316', duration: 0.6 });
          break;
        }
        case 'hoang-de-huyet-long': {
          // Long Lệnh: mưa lửa vùng lớn 240% công + đốt 2% HP tối đa/giây trong 3s (không qua giáp)
          const center = this.findDensestEnemyClusterCenter(u, 2.6);
          if (!center) break;
          this.spawnEffect('aoe', { x: center.x, y: center.y, radius: 2.6, color: '#dc2626', duration: 0.7 });
          enemies.forEach((e) => {
            if (Math.hypot(e.x - center.x, e.y - center.y) <= 2.6) {
              this.dealDamage(u, e, atk * 2.4, { isSkill: true });
              if (e.alive) {
                this.applyPoison(e, { mode: 'maxHpPct', pctPerSec: 0.02 * powerScale, source: u, durationSec: 3 });
              }
            }
          });
          break;
        }

        // ==================== PHE 5: BĂNG GIÁ (8) ====================
        case 'tho-san-bang': {
          if (!target) break;
          this.spawnEffect('beam', { x: u.x, y: u.y, x2: target.x, y2: target.y, color: '#67e8f9', duration: 0.3 });
          this.dealDamage(u, target, atk * 1.8, { isSkill: true });
          this.applySlow(target, 0.40, 3, u);
          break;
        }
        case 'soi-bang': {
          // Cắn Cổ: lao tới địch ít máu nhất, 220% công; địch đang bị chậm chịu thêm 50% ST
          const prey = this.findLowestHpEnemy(u);
          if (!prey) break;
          u.x = clamp(prey.x + (u.x < prey.x ? -0.6 : 0.6), 0, TOTAL_COLS - 1);
          u.y = clamp(prey.y + (u.team === 'player' ? 0.6 : -0.6), 0, TOTAL_ROWS - 1);
          const isSlowed = getMaxSlow(prey, now) > 0;
          const mult = isSlowed ? 2.2 * 1.5 : 2.2;
          this.spawnEffect('ring', { x: prey.x, y: prey.y, radius: 1.0, color: '#67e8f9', duration: 0.45 });
          this.dealDamage(u, prey, atk * mult, { isSkill: true });
          break;
        }
        case 'gau-trang': {
          // Tường Băng: khiên 30% HP cho bản thân và đồng đội sau lưng, 5s
          this.addShield(u, u.maxHp * 0.30 * powerScale, 5);
          const behind = this.findAllyBehind(u);
          if (behind) this.addShield(behind, behind.maxHp * 0.30 * powerScale, 5);
          this.spawnEffect('ring', { x: u.x, y: u.y, radius: 1.3, color: '#67e8f9', duration: 0.5 });
          break;
        }
        case 'phap-su-bang': {
          const center = this.findDensestEnemyClusterCenter(u, 2.0);
          if (!center) break;
          this.spawnEffect('aoe', { x: center.x, y: center.y, radius: 2.0, color: '#67e8f9', duration: 0.55 });
          enemies.forEach((e) => {
            if (Math.hypot(e.x - center.x, e.y - center.y) <= 2.0) {
              this.dealDamage(u, e, atk * 1.2, { isSkill: true });
              this.applySlow(e, 0.30, 4, u);
            }
          });
          break;
        }
        case 'cao-tuyet': {
          // Hơi Ấm: hồi 20% HP cho đồng đội thấp máu nhất và xoá làm chậm/đóng băng
          const ally = this.findLowestHpAlly(u);
          if (!ally) break;
          this.healUnit(ally, ally.maxHp * 0.20 * powerScale, u);
          ally.slows = [];
          ally.frostStacks = 0;
          if (ally.freezeUntil > now) ally.freezeUntil = 0;
          this.spawnFloat(ally.x, ally.y, 'Xoá Băng!', '#67e8f9', 0.8);
          break;
        }
        case 'te-tu-bang-ha': {
          const strongest = this.findStrongestEnemy(u);
          if (!strongest) break;
          this.spawnEffect('beam', { x: u.x, y: u.y, x2: strongest.x, y2: strongest.y, color: '#67e8f9', duration: 0.35 });
          this.applyFreeze(strongest, 2.0 * powerScale, u);
          break;
        }
        case 'voi-ma-mut': {
          const cx = target ? (u.x + target.x) * 0.5 : u.x;
          const cy = target ? (u.y + target.y) * 0.5 : u.y + (u.team === 'player' ? -1 : 1);
          this.spawnEffect('aoe', { x: cx, y: cy, radius: 2.0, color: '#67e8f9', duration: 0.55 });
          enemies.forEach((e) => {
            if (Math.hypot(e.x - cx, e.y - cy) <= 2.0) {
              this.dealDamage(u, e, atk * 1.9, { isSkill: true });
              this.applySlow(e, 0.30, 2, u);
            }
          });
          break;
        }
        case 'nu-hoang-bang-gia': {
          // Bão Tuyết Vĩnh Hằng: toàn sân địch 260% công, chậm 50% 4s; đang chậm sẵn -> đóng băng 1.5s
          this.spawnEffect('aoe', { x: 4, y: u.team === 'player' ? 2 : 5, radius: 4.5, color: '#22d3ee', duration: 0.75 });
          enemies.forEach((e) => {
            const wasSlowed = getMaxSlow(e, now) > 0;
            this.dealDamage(u, e, atk * 2.6, { isSkill: true });
            if (e.alive) {
              this.applySlow(e, 0.50, 4, u);
              if (wasSlowed) this.applyFreeze(e, 1.5 * powerScale, u);
            }
          });
          break;
        }

        // ==================== PHE 6: HẢI TỘC (8) ====================
        case 'ca-map': {
          // Hàm Cá Mập: cắn địch ít máu nhất 220% công; hạ gục hồi 50% mana
          const prey = this.findLowestHpEnemy(u);
          if (!prey) break;
          this.spawnEffect('ring', { x: prey.x, y: prey.y, radius: 1.0, color: '#2dd4bf', duration: 0.45 });
          this.dealDamage(u, prey, atk * 2.2, { isSkill: true });
          if (!prey.alive) {
            this.gainMana(u, u.manaMax * 0.50);
            this.spawnFloat(u.x, u.y, '+50% Mana!', '#38bdf8', 0.85);
          }
          break;
        }
        case 'ngu-nhan-ho-ve': {
          const ally = this.findLowestHpAlly(u);
          if (!ally) break;
          this.healUnit(ally, ally.maxHp * 0.18 * powerScale, u);
          this.addShield(ally, ally.maxHp * 0.10 * powerScale, 5);
          break;
        }
        case 'rua-bien-co': {
          // Mai Biển Sâu: khiên 30% HP bản thân; đồng đội sau lưng giảm 20% ST nhận vào 5s
          this.addShield(u, u.maxHp * 0.30 * powerScale, 5);
          const behind = this.findAllyBehind(u);
          if (behind) {
            behind.dmgReductions.push({ pct: 0.20 * powerScale, expiresAt: now + 5 });
            this.spawnFloat(behind.x, behind.y, '-20% ST nhận!', '#2dd4bf', 0.85);
          }
          break;
        }
        case 'ngu-nhan-chien-binh': {
          // Đâm Đinh Ba: đâm xuyên 2 địch theo hàng dọc, 170% công
          if (!target) break;
          const dx = target.x - u.x;
          const dy = target.y - u.y;
          const len = Math.hypot(dx, dy) || 1;
          const ux = dx / len;
          const uy = dy / len;
          this.spawnEffect('beam', { x: u.x, y: u.y, x2: clamp(u.x + ux * 3.5, 0, 8), y2: clamp(u.y + uy * 3.5, 0, 7), color: '#2dd4bf', duration: 0.35 });
          const inLine = enemies
            .filter((e) => {
              const ex = e.x - u.x;
              const ey = e.y - u.y;
              return ex * ux + ey * uy > 0 && Math.abs(ex * uy - ey * ux) <= 0.9;
            })
            .sort((a, b) => dist(u, a) - dist(u, b))
            .slice(0, 2);
          inLine.forEach((e) => this.dealDamage(u, e, atk * 1.7, { isSkill: true }));
          break;
        }
        case 'sua-phat-sang': {
          // Xúc Tu Tê Liệt: vùng địch đông nhất -35% tốc đánh và trúng độc 4s (20% công/s)
          const center = this.findDensestEnemyClusterCenter(u, 2.0);
          if (!center) break;
          const curseMult = getCurseMultiplier(u) * powerScale;
          const expiresAt = getCurseExpiry(u, now, 4);
          this.spawnEffect('aoe', { x: center.x, y: center.y, radius: 2.0, color: '#2dd4bf', duration: 0.55 });
          enemies.forEach((e) => {
            if (Math.hypot(e.x - center.x, e.y - center.y) <= 2.0 && !isCCImmune(e, now)) {
              e.atkSpeedDebuffs.push({ pct: Math.min(0.75, 0.35 * curseMult), expiresAt });
              this.applyPoison(e, { mode: 'atk', dps: atk * CONFIG.DEFAULT_POISON_ATK_RATIO, source: u, durationSec: 4 });
            }
          });
          break;
        }
        case 'bach-tuoc-khong-lo': {
          // Xúc Tu Trói: trói 2 địch gần nhất trong 1.8 giây
          const near = enemies.slice().sort((a, b) => dist(u, a) - dist(u, b)).slice(0, 2);
          near.forEach((e) => this.applyBind(e, 1.8 * powerScale, u));
          break;
        }
        case 'te-tu-hai-than': {
          // Sóng Biển: 130% công lên địch trước mặt + hồi 10% HP cho đồng đội phía trước
          const cx = target ? target.x : u.x;
          const cy = target ? target.y : u.y + (u.team === 'player' ? -1.5 : 1.5);
          this.spawnEffect('aoe', { x: cx, y: cy, radius: 2.2, color: '#2dd4bf', duration: 0.55 });
          enemies.forEach((e) => {
            if (Math.hypot(e.x - cx, e.y - cy) <= 2.2) this.dealDamage(u, e, atk * 1.3, { isSkill: true });
          });
          this.getAllies(u).forEach((ally) => {
            const isFront = u.team === 'player' ? ally.y <= u.y : ally.y >= u.y;
            if (isFront) this.healUnit(ally, ally.maxHp * 0.10 * powerScale, u);
          });
          break;
        }
        case 'hai-vuong-thuong-hai': {
          // Sóng Thần: quét toàn sân địch 300% công + hất lùi địch
          this.spawnEffect('aoe', { x: 4, y: u.team === 'player' ? 2 : 5, radius: 4.5, color: '#14b8a6', duration: 0.75 });
          enemies.forEach((e) => {
            this.dealDamage(u, e, atk * 3.0, { isSkill: true });
            if (e.alive) this.applyKnockback(u, e, 1);
          });
          break;
        }

        // ==================== PHE 7: VÂN LƯU (5) ====================
        case 'van-dieu': {
          // Lông Vũ Bão: 3 lông vũ vào 3 địch ngẫu nhiên (70% công); tự +20% né 4s
          const shuffled = enemies.slice().sort(() => Math.random() - 0.5).slice(0, 3);
          shuffled.forEach((e) => {
            this.spawnEffect('beam', { x: u.x, y: u.y, x2: e.x, y2: e.y, color: '#a3e635', duration: 0.3 });
            this.dealDamage(u, e, atk * 0.7, { isSkill: true });
          });
          u.dodgeBuffs.push({ pct: 0.20 * powerScale, expiresAt: now + 4 });
          this.spawnFloat(u.x, u.y, '+20% Né!', '#a3e635', 0.8);
          break;
        }
        case 'van-nhan-du-hanh': {
          // Lướt Gió: lướt tới chủ lực phía sau (địch công cao nhất), chém 230% công
          const carry = this.findHighestAtkEnemy(u);
          if (!carry) break;
          const backOffset = carry.team === 'enemy' ? -0.7 : 0.7;
          u.x = clamp(carry.x, 0, TOTAL_COLS - 1);
          u.y = clamp(carry.y + backOffset, 0, TOTAL_ROWS - 1);
          this.spawnEffect('ring', { x: carry.x, y: carry.y, radius: 1.0, color: '#a3e635', duration: 0.4 });
          this.dealDamage(u, carry, atk * 2.3, { isSkill: true });
          break;
        }
        case 'van-long': {
          // Xoáy Mây: lốc quanh mình 170% công + đẩy lùi địch kề bên
          this.spawnEffect('aoe', { x: u.x, y: u.y, radius: 1.9, color: '#a3e635', duration: 0.5 });
          enemies.forEach((e) => {
            if (dist(u, e) <= 1.9) {
              this.dealDamage(u, e, atk * 1.7, { isSkill: true });
              if (e.alive) this.applyKnockback(u, e, 1);
            }
          });
          break;
        }
        case 'tinh-linh-bao': {
          // Sét Bão: 3 địch 130% công + giảm 20% tốc đánh 3s
          const picked = enemies.slice().sort((a, b) => dist(u, a) - dist(u, b)).slice(0, 3);
          picked.forEach((e) => {
            this.spawnEffect('beam', { x: u.x, y: u.y, x2: e.x, y2: e.y, color: '#bef264', duration: 0.3 });
            this.dealDamage(u, e, atk * 1.3, { isSkill: true });
            if (e.alive && !isCCImmune(e, now)) {
              e.atkSpeedDebuffs.push({ pct: 0.20 * powerScale, expiresAt: now + 3 });
            }
          });
          break;
        }
        case 'thien-quan-van-luu': {
          // Kình Vân Che Phủ: cả đội +30% né 5s + khiên mây 10% HP
          this.getAllies(u).forEach((ally) => {
            ally.dodgeBuffs.push({ pct: 0.30 * powerScale, expiresAt: now + 5 });
            this.addShield(ally, ally.maxHp * 0.10 * powerScale, 5);
          });
          this.spawnEffect('ring', { x: u.x, y: u.y, radius: 2.2, color: '#a3e635', duration: 0.6 });
          break;
        }

        // ==================== PHE 8: HÀN TINH (5) ====================
        case 'tinh-the-con': {
          // Vỏ Pha Lê: khiên 30% HP; vỡ bắn mảnh gây 80% công quanh mình
          this.addShield(u, u.maxHp * 0.30 * powerScale, 6, {
            explodeOnBreak: true,
            explodeDamage: atk * 0.80,
            explodeRadius: 1.9,
            explodeLabel: 'Mảnh Pha Lê!',
            explodeColor: '#93c5fd',
          });
          break;
        }
        case 'nguoi-pha-le': {
          if (!target) break;
          this.dealDamage(u, target, atk * 2.0, { isSkill: true });
          this.applySlow(target, 0.30, 3, u);
          break;
        }
        case 'nhen-pha-le': {
          // Mạng Pha Lê: trói địch nhanh nhất 1.8s
          const fastest = this.findFastestEnemy(u);
          if (!fastest) break;
          this.spawnEffect('beam', { x: u.x, y: u.y, x2: fastest.x, y2: fastest.y, color: '#93c5fd', duration: 0.35 });
          this.applyBind(fastest, 1.8 * powerScale, u);
          break;
        }
        case 'golem-han-tinh': {
          if (!target) break;
          this.dealDamage(u, target, atk * 2.1, { isSkill: true });
          this.applySlow(target, 0.40, 3, u);
          break;
        }
        case 'nu-vuong-han-tinh': {
          // Băng Hà Tuyệt Đối: đóng băng diện rộng 240% công + đóng băng 1.2s
          const center = this.findDensestEnemyClusterCenter(u, 2.3);
          if (!center) break;
          this.spawnEffect('aoe', { x: center.x, y: center.y, radius: 2.3, color: '#60a5fa', duration: 0.65 });
          enemies.forEach((e) => {
            if (Math.hypot(e.x - center.x, e.y - center.y) <= 2.3) {
              this.dealDamage(u, e, atk * 2.4, { isSkill: true });
              this.applyFreeze(e, 1.2 * powerScale, u);
            }
          });
          break;
        }

        // ==================== PHE 9: THIÊN SỨ (5) ====================
        case 'tieu-thien-su': {
          const ally = this.findLowestHpAlly(u);
          if (ally) this.healUnit(ally, ally.maxHp * 0.20 * powerScale, u);
          break;
        }
        case 'thien-su-chien-binh': {
          // Thánh Kiếm: 210% công; địch trúng giảm 15% công 4s
          if (!target) break;
          this.dealDamage(u, target, atk * 2.1, { isSkill: true });
          if (target.alive && !isCCImmune(target, now)) {
            target.atkDebuffs.push({ pct: 0.15 * powerScale, expiresAt: now + 4 });
          }
          break;
        }
        case 'thien-su-gac-cong': {
          // Cánh Che Thánh: khiên thánh 20% HP cho cả hàng trước
          const allies = this.getAllies(u);
          if (!allies.length) break;
          const frontY =
            u.team === 'player'
              ? Math.min(...allies.map((a) => a.y))
              : Math.max(...allies.map((a) => a.y));
          allies.forEach((ally) => {
            if (Math.abs(ally.y - frontY) <= 1.35) {
              this.addShield(ally, ally.maxHp * 0.20 * powerScale, 5);
            }
          });
          break;
        }
        case 'thien-su-ca-tung': {
          // Thánh Ca: hồi 15% HP cho CẢ đội + xoá mọi hiệu ứng xấu
          this.getAllies(u).forEach((ally) => {
            this.healUnit(ally, ally.maxHp * 0.15 * powerScale, u);
            this.cleanseDebuffs(ally);
          });
          this.spawnEffect('ring', { x: u.x, y: u.y, radius: 2.5, color: '#fef08a', duration: 0.6 });
          break;
        }
        case 'dai-thien-su': {
          // Phán Xét Thánh: tia sáng 300% công lên địch mạnh nhất
          const strongest = this.findStrongestEnemy(u);
          if (!strongest) break;
          this.spawnEffect('beam', { x: u.x, y: u.y, x2: strongest.x, y2: strongest.y, color: '#fef08a', duration: 0.45 });
          this.dealDamage(u, strongest, atk * 3.0, { isSkill: true });
          break;
        }

        // ==================== PHE 10: HỖN MANG (5) ====================
        case 'quy-nho-hon-mang': {
          // Cắn Nuốt: cắn địch ít máu nhất 220% công, hút máu 40% sát thương gây ra
          const prey = this.findLowestHpEnemy(u);
          if (!prey) break;
          this.dealDamage(u, prey, atk * 2.2, { isSkill: true, extraLifesteal: 0.40 });
          break;
        }
        case 'ky-si-vuc-sau': {
          // Đánh Đổi Máu: tự mất 10% HP hiện tại, tung đòn 280% công
          if (!target) break;
          u.hp = Math.max(1, u.hp - u.hp * 0.10);
          this.dealDamage(u, target, atk * 2.8, { isSkill: true });
          this.checkLowHpPassives(u);
          break;
        }
        case 'phap-su-vuc-tham': {
          // Nguyền Hỗn Mang: nguyền địch mạnh nhất chịu thêm 15% ST từ mọi nguồn trong 6s
          const strongest = this.findStrongestEnemy(u);
          if (!strongest) break;
          const curseMult = getCurseMultiplier(u) * powerScale;
          const expiresAt = getCurseExpiry(u, now, 6);
          if (!isCCImmune(strongest, now)) {
            strongest.dmgAmpDebuffs.push({ pct: 0.15 * curseMult, expiresAt });
            this.spawnFloat(strongest.x, strongest.y, '+15% ST nhận!', '#f43f5e', 0.85);
          }
          break;
        }
        case 'hon-mang-thu': {
          // Thân Thể Hỗn Loạn: 6s hút lại 30% sát thương nhận vào thành HP + phản 20% ST
          u.absorbHealUntil = now + 6;
          u.absorbHealRatio = 0.30 * powerScale;
          u.reflectUntil = Math.max(u.reflectUntil, now + 6);
          u.reflectRatio = Math.max(u.reflectRatio, 0.20 * powerScale);
          this.spawnEffect('ring', { x: u.x, y: u.y, radius: 1.2, color: '#f43f5e', duration: 0.55 });
          break;
        }
        case 'chua-te-hon-mang': {
          // Nuốt Chửng Linh Hồn: 300% công lên địch ít máu nhất; hạ gục hồi 30% HP
          const prey = this.findLowestHpEnemy(u);
          if (!prey) break;
          this.spawnEffect('beam', { x: u.x, y: u.y, x2: prey.x, y2: prey.y, color: '#f43f5e', duration: 0.35 });
          this.dealDamage(u, prey, atk * 3.0, { isSkill: true });
          if (!prey.alive) {
            this.healUnit(u, u.maxHp * 0.30 * powerScale);
          }
          break;
        }

        default:
          break;
      }

      // Nội tại trang bị khi tung chiêu cuối (chỉ khi không phải bonus cast)
      if (!isBonusCast) {
        // Lõi Thiên Dương (Khoa Học - Quá Tải Lõi - Fix 3 Mục 8): đồng đội cùng phe gần nhất nhận khiên 25% HP
        if (u.activePassives && u.activePassives['loi-thien-duong']) {
          const sameFaction = this.getAllies(u)
            .filter((a) => a.uid !== u.uid && a.faction === u.faction)
            .sort((a, b) => dist(u, a) - dist(u, b));
          const shieldTarget = sameFaction[0] || u;
          this.addShield(shieldTarget, shieldTarget.maxHp * 0.25, 5);
        }

        // Mảnh Sao Chổi Huyền Tinh (Ma Pháp - Dư Âm - Fix 3 Mục 8): vùng cháy độc 4s tại chỗ tung chiêu (18% công/s)
        if (u.activePassives && u.activePassives['manh-sao-choi']) {
          this.state.zones.push({
            x: u.x,
            y: u.y,
            radius: 1.9,
            team: u.team,
            expiresAt: now + 4.0,
            tickAccum: 0,
            dps: getEffectiveAtk(u, now) * 0.18,
            sourceUid: u.uid,
            sourceFaction: u.faction,
          });
        }

        const syn = this.state.synergies[u.team];

        if (
          syn.factions['ma-phap'] &&
          syn.factions['ma-phap'].hiddenActive &&
          !u.usedFactionDoubleCast
        ) {
          u.usedFactionDoubleCast = true;
          this.state.pendingActions.push({
            triggerAt: now + 0.35,
            fn: () => {
              if (!u.alive || !this.state.running) return;
              this.spawnFloat(u.x, u.y - 0.35, 'Ma Pháp Hạt Nhân!', '#c084fc', 0.9);
              this.castUltimate(u, this.findNearestEnemy(u), 0.60, true);
            },
          });
        }

        if (u.classId === 'thuat-si' && u.classHidden && Math.random() < 0.30) {
          this.state.pendingActions.push({
            triggerAt: now + 0.45,
            fn: () => {
              if (!u.alive || !this.state.running) return;
              this.spawnFloat(u.x, u.y - 0.35, 'Song Chú!', '#a78bfa', 0.9);
              this.castUltimate(u, this.findNearestEnemy(u), 0.50, true);
            },
          });
        }
      }
    },

    // =========================================================================
    // MỘT BƯỚC MÔ PHỎNG (dt giây)
    // =========================================================================
    step(dt) {
      const s = this.state;
      if (!s || !s.running) return;

      s.elapsed += dt;
      const now = s.elapsed;

      // 0. Kích ẩn Phe Hải Tộc (Sóng Thần Tích Tụ): mỗi 8s hồi 8% HP cả đội, gây 30% tổng HP hồi chia đều địch
      ['player', 'enemy'].forEach((team) => {
        const syn = s.synergies[team];
        if (syn && syn.factions['hai-toc'] && syn.factions['hai-toc'].hiddenActive) {
          const flags = s.teamFlags[team];
          flags.haiTocWaveTimer += dt;
          if (flags.haiTocWaveTimer >= 8.0) {
            flags.haiTocWaveTimer -= 8.0;
            const allies = s.units.filter((u) => u.team === team && u.alive);
            const enemies = s.units.filter((u) => u.team !== team && isTargetable(u, now));
            let totalHealed = 0;
            allies.forEach((a) => {
              totalHealed += this.healUnit(a, a.maxHp * 0.08);
            });
            if (totalHealed > 0 && enemies.length > 0) {
              const dmgEach = (totalHealed * 0.30) / enemies.length;
              this.spawnEffect('aoe', { x: 4, y: team === 'player' ? 2 : 5, radius: 4.2, color: '#2dd4bf', duration: 0.6 });
              enemies.forEach((e) => {
                this.dealDamage(null, e, dmgEach, { bypassArmor: true, isSkill: true, noManaOnHit: true });
              });
              // Fix 3 Mục 9.3: Sóng Thần Tích Tụ thêm làm choáng ngẫu nhiên 3 địch trong 1 giây
              const shuffled = enemies.filter((e) => e.alive).sort(() => Math.random() - 0.5);
              shuffled.slice(0, 3).forEach((e) => {
                this.applyStun(e, 1.0, allies[0] || null);
              });
            }
          }
        }
      });

      // 1. Hành động hẹn giờ
      if (s.pendingActions.length > 0) {
        const remaining = [];
        for (let i = 0; i < s.pendingActions.length; i++) {
          const act = s.pendingActions[i];
          if (act.triggerAt <= now) {
            act.fn();
          } else {
            remaining.push(act);
          }
        }
        s.pendingActions = remaining;
      }

      // 2. Xử lý sát thương độc / đốt (mỗi 0.5 giây, không qua giáp, có tính khắc phe x2!)
      s.poisonTickAccum += dt;
      if (s.poisonTickAccum >= 0.5) {
        const tickDt = s.poisonTickAccum;
        s.poisonTickAccum = 0;
        for (let i = 0; i < s.units.length; i++) {
          const u = s.units[i];
          if (!u.alive) continue;
          u.poisons = u.poisons.filter((p) => p.expiresAt > now);
          for (let j = 0; j < u.poisons.length; j++) {
            const p = u.poisons[j];
            const dmg = p.mode === 'maxHpPct' ? u.maxHp * p.pctPerSec * tickDt : p.dps * tickDt;
            if (dmg >= 1 && u.alive) {
              this.dealDamage(null, u, dmg, {
                bypassArmor: true,
                isPoison: true,
                noManaOnHit: true,
                sourceFaction: p.sourceFaction,
              });
            }
          }
        }
      }

      // Vùng cháy
      s.zones = s.zones.filter((z) => z.expiresAt > now);
      for (let i = 0; i < s.zones.length; i++) {
        const z = s.zones[i];
        z.tickAccum += dt;
        if (z.tickAccum >= 0.5) {
          const tickDt = z.tickAccum;
          z.tickAccum = 0;
          s.units.forEach((e) => {
            if (e.alive && e.team !== z.team && Math.hypot(e.x - z.x, e.y - z.y) <= z.radius) {
              const dmg = z.dps * tickDt;
              if (dmg >= 1) {
                this.dealDamage(null, e, dmg, {
                  bypassArmor: true,
                  isPoison: true,
                  noManaOnHit: true,
                  sourceFaction: z.sourceFaction,
                });
              }
            }
          });
        }
      }

      // 3. Hành vi từng tướng
      for (let i = 0; i < s.units.length; i++) {
        const u = s.units[i];
        if (!u.alive) continue;

        // Cú nhảy mở màn của Ảnh Sát (trong lúc nhảy chưa đánh & chưa bị đánh)
        if (u.jumpingUntil > 0) {
          if (now < u.jumpingUntil) {
            const p = Math.min(1, now / (u.jumpDuration || 0.4));
            u.x = u.jumpStartX + (u.jumpTargetX - u.jumpStartX) * p;
            u.y = u.jumpStartY + (u.jumpTargetY - u.jumpStartY) * p;
            continue;
          } else {
            u.x = u.jumpTargetX;
            u.y = u.jumpTargetY;
            u.jumpingUntil = 0;
            if (!this.state.manualStep) {
              this.spawnEffect('ring', { x: u.x, y: u.y, radius: 0.85, color: '#f472b6', duration: 0.35 });
            }
          }
        }

        u.shields = u.shields.filter((sh) => sh.expiresAt > now && sh.amount > 0);
        u.slows = u.slows.filter((x) => x.expiresAt > now);
        u.atkSpeedDebuffs = u.atkSpeedDebuffs.filter((x) => x.expiresAt > now);
        u.armorDebuffs = u.armorDebuffs.filter((x) => x.expiresAt > now);
        u.armorFlatDebuffs = u.armorFlatDebuffs.filter((x) => x.expiresAt > now);
        u.healReductions = u.healReductions.filter((x) => x.expiresAt > now);
        u.atkSpeedBuffs = u.atkSpeedBuffs.filter((x) => x.expiresAt > now);
        u.atkBuffs = u.atkBuffs.filter((x) => x.expiresAt > now);
        u.atkDebuffs = u.atkDebuffs.filter((x) => x.expiresAt > now);
        u.dodgeBuffs = u.dodgeBuffs.filter((x) => x.expiresAt > now);
        u.dmgReductions = u.dmgReductions.filter((x) => x.expiresAt > now);
        u.dmgAmpDebuffs = u.dmgAmpDebuffs.filter((x) => x.expiresAt > now);

        // Hồi máu định kỳ từ Trang bị + Kích ẩn Sa Mạc (3%/s, thủ lĩnh 4 vàng 5%/s) mỗi 1 giây
        const desertHiddenRegen =
          u.faction === 'sa-mac' && u.factionHidden ? (u.cost === 4 ? 0.05 : 0.03) : 0;
        if (u.itemRegenPctPerSec > 0 || desertHiddenRegen > 0) {
          u.regenAccum = (u.regenAccum || 0) + dt;
          if (u.regenAccum >= 1.0) {
            u.regenAccum -= 1.0;
            let pct = (u.itemRegenPctPerSec || 0) + desertHiddenRegen;
            // Tim Nhỏ (Nhịp Sống - Fix 3 Mục 8): dưới 50% máu gấp 3 tốc độ hồi của Tim Nhỏ (+1.0%/s thêm trên 0.5%/s gốc)
            if (u.activePassives && u.activePassives['tim-nho'] && u.hp < u.maxHp * 0.5) {
              pct += 0.010 * u.activePassives['tim-nho'];
            }
            this.healUnit(u, u.maxHp * pct);
          }
        }

        // Ngọc Hải Thần (Hải Tộc - Thủy Triều - Fix 3 Mục 8): mỗi 4s hồi 8% máu, đòn đánh kế tiếp +80% sát thương
        if (u.activePassives && u.activePassives['ngoc-hai-than']) {
          u.thuyTrieuTimer = (u.thuyTrieuTimer || 0) + dt;
          if (u.thuyTrieuTimer >= 4.0) {
            u.thuyTrieuTimer -= 4.0;
            this.healUnit(u, u.maxHp * 0.08);
            u.thuyTrieuEmpowered = true;
          }
        }

        if (isHardCC(u, now) || isPetrified(u, now) || isStealthed(u, now)) {
          continue;
        }

        // Quái V10 Rắn Biển Sâu: mỗi 6s tung sóng
        if (u.isPveMonster && u.monsterSpecial && u.monsterSpecial.type === 'periodic-wave') {
          u.waveAccum = (u.waveAccum || 0) + dt;
          if (u.waveAccum >= u.monsterSpecial.intervalSec) {
            u.waveAccum -= u.monsterSpecial.intervalSec;
            const playerUnits = this.getEnemies(u);
            if (playerUnits.length > 0) {
              const minY = Math.min(...playerUnits.map((p) => p.y));
              const frontRowUnits = playerUnits.filter((p) => p.y <= minY + 1.35);
              this.spawnFloat(u.x, u.y - 0.3, 'Sóng Biển Sâu!', '#38bdf8', 1.1);
              this.spawnEffect('aoe', { x: 4, y: minY, radius: 3.5, color: '#0284c7', duration: 0.65 });
              frontRowUnits.forEach((p) => {
                this.dealDamage(u, p, getEffectiveAtk(u, now) * u.monsterSpecial.atkRatio, { isSkill: true });
                this.applySlow(p, u.monsterSpecial.slowPercent, u.monsterSpecial.slowDurationSec, u);
              });
            }
          }
        }

        // Boss V30 Cổ Thần Lam Vi: mỗi 10 giây giáng sét diện rộng 120% công
        if (u.isPveMonster && u.monsterSpecial && u.monsterSpecial.type === 'ancient-god') {
          u.waveAccum = (u.waveAccum || 0) + dt;
          const interval = u.monsterSpecial.lightningIntervalSec || 10;
          if (u.waveAccum >= interval) {
            u.waveAccum -= interval;
            const center = this.findDensestEnemyClusterCenter(u, u.monsterSpecial.lightningRadius || 3.0);
            if (center) {
              const rad = u.monsterSpecial.lightningRadius || 3.0;
              this.spawnFloat(u.x, u.y - 0.35, 'Thiên Lôi Lam Vi!', '#fde047', 1.15);
              this.spawnEffect('aoe', { x: center.x, y: center.y, radius: rad, color: '#facc15', duration: 0.7 });
              this.getEnemies(u).forEach((p) => {
                if (Math.hypot(p.x - center.x, p.y - center.y) <= rad) {
                  this.dealDamage(u, p, getEffectiveAtk(u, now) * (u.monsterSpecial.lightningAtkRatio || 1.2), {
                    isSkill: true,
                  });
                }
              });
            }
          }
        }

        const target = this.findNearestEnemy(u);
        if (!target) continue;
        u.targetUid = target.uid;

        if (u.mana >= u.manaMax) {
          this.castUltimate(u, target, 1.0, false);
          continue;
        }

        const d = dist(u, target);
        // Boss chiếm 3x3 (hoặc 2x2) cộng thêm tầm chạm thân để tướng cận chiến đánh được từ viền ngoài
        const maxSize = Math.max(u.sizeCells || 1, target.sizeCells || 1);
        const sizeBonus = maxSize >= 3 ? 1.05 : maxSize === 2 ? 0.55 : 0;
        const effRange = getEffectiveRange(u) + sizeBonus;

        if (d <= effRange) {
          u.attackCooldown -= dt;
          if (u.attackCooldown <= 0) {
            this.performBasicAttack(u, target);
            u.attackCooldown = 1 / getEffectiveAtkSpeed(u, now);
          }
        } else if (!u.isTurret) {
          const moveSpeed = getEffectiveMoveSpeed(u, now);
          const vx = (target.x - u.x) / d;
          const vy = (target.y - u.y) / d;

          let sepX = 0;
          let sepY = 0;
          for (let j = 0; j < s.units.length; j++) {
            const other = s.units[j];
            if (other === u || !other.alive || isStealthed(other, now)) continue;
            const od = dist(u, other);
            if (od > 0.001 && od < 0.65) {
              const push = (0.65 - od) * 1.4;
              sepX += ((u.x - other.x) / od) * push;
              sepY += ((u.y - other.y) / od) * push;
            }
          }

          u.x = clamp(u.x + (vx * moveSpeed + sepX) * dt, 0, TOTAL_COLS - 1);
          u.y = clamp(u.y + (vy * moveSpeed + sepY) * dt, 0, TOTAL_ROWS - 1);
        }
      }

      s.effects = s.effects.filter((ef) => now - ef.createdAt < ef.duration);
      s.floatTexts = s.floatTexts.filter((ft) => now - ft.createdAt < ft.duration);

      this.checkOutcome();
    },

    checkOutcome() {
      const s = this.state;
      if (!s || !s.running) return;

      const alivePlayers = s.units.filter((u) => u.team === 'player' && u.alive && !u.isTurret);
      const aliveEnemies = s.units.filter((u) => u.team === 'enemy' && u.alive && !u.isTurret);

      if (alivePlayers.length === 0 && aliveEnemies.length === 0) {
        s.outcome = 'draw';
        s.running = false;
      } else if (aliveEnemies.length === 0) {
        s.outcome = 'win';
        s.running = false;
      } else if (alivePlayers.length === 0) {
        s.outcome = 'lose';
        s.running = false;
      } else if (s.elapsed >= s.duration) {
        s.outcome = 'draw';
        s.running = false;
      }

      if (!s.running) {
        s.playerSurvivingStars = alivePlayers.reduce(
          (sum, u) => sum + (CONFIG.STAR_PLAYER_DAMAGE[u.star] || 1),
          0
        );
        if (s.isMiniPve) {
          // Thua vòng quái nhỏ: mỗi con quái nhỏ còn sống tính 1
          s.enemySurvivingStars = aliveEnemies.length;
        } else if (s.isPve) {
          s.enemySurvivingStars = aliveEnemies.length > 0 ? 1 : 0;
        } else {
          s.enemySurvivingStars = aliveEnemies.reduce(
            (sum, u) => sum + (CONFIG.STAR_PLAYER_DAMAGE[u.star] || 1),
            0
          );
        }
      }
    },

    /**
     * Mô phỏng trận đấu chạy nền đồng bộ (không đụng RAF hay Battle.state hiện tại),
     * dùng cho Bot tự đánh các vòng Quái PvE để nhận rơi đồ như người chơi.
     */
    simulateSync(playerBoard, enemyBoard, opts = {}) {
      const prevState = this.state;
      const prevOnUpdate = this.onUpdate;
      const prevOnFinish = this.onFinish;
      const prevRaf = rafId;
      rafId = null;

      const simState = this.start(
        playerBoard,
        enemyBoard,
        Object.assign({}, opts, { manualStep: true })
      );
      let ticks = 0;
      while (simState.running && ticks < 700) {
        this.step(0.05);
        ticks++;
      }

      this.state = prevState;
      this.onUpdate = prevOnUpdate;
      this.onFinish = prevOnFinish;
      rafId = prevRaf;
      return simState;
    },

    createPveMonsterUnit(monsterDef, x = null, y = null, customUid = null) {
      const sizeCells = monsterDef.sizeCells || 1;
      // Quái 1x1 đặt tại (4, 2); Boss 3x3 đặt tại tâm khối 3x3 (4, 1) (col 3..5, row 0..2); 2x2 tại (3.5, 1.5)
      const posX = x != null ? x : sizeCells === 3 ? 4 : sizeCells === 2 ? 3.5 : 4;
      const posY = y != null ? y : sizeCells === 3 ? 1 : sizeCells === 2 ? 1.5 : 2;
      const lifestealRatio =
        monsterDef.special && monsterDef.special.type === 'chaos-demon'
          ? monsterDef.special.lifestealRatio || 0.2
          : 0;

      return {
        uid: customUid || `pve_${monsterDef.id}_${effectIdSeq++}`,
        unitId: monsterDef.id,
        name: monsterDef.name,
        faction: 'pve',
        classId: 'pve',
        skillName: '',
        star: monsterDef.isBoss ? 2 : 1,
        team: 'enemy',
        isPveMonster: true,
        isBoss: Boolean(monsterDef.isBoss),
        sizeCells,
        monsterSpecial: monsterDef.special || null,
        splitsRemaining:
          monsterDef.special && monsterDef.special.type === 'split-on-death'
            ? monsterDef.special.maxSplits || 1
            : 0,
        waveAccum: 0,
        x: posX,
        y: posY,
        alive: true,
        deadAt: null,

        maxHp: monsterDef.hp,
        hp: monsterDef.hp,
        baseAtk: monsterDef.atk,
        atkBonusRatio: 0,
        baseArmor: monsterDef.armor,
        armorReductionFlat: 0,
        baseAtkSpeed: monsterDef.atkSpeed || 0.75,
        atkSpeedBonusRatio: 0,
        range: monsterDef.range || 1,
        manaMax: 9999,
        mana: 0,

        attackCooldown: 0.35,
        targetUid: null,

        classTier: 0,
        classHidden: false,
        factionHidden: false,
        items: [],
        activePassives: {},
        itemUltDmgPct: 0,
        itemRegenPctPerSec: 0,
        ghostStealthUntil: 0,
        firstAttackDone: true,
        usedFactionDoubleCast: true,
        hasRevived: true,
        lifestealRatio,
        dodgeBase: 0,

        shields: [],
        poisons: [],
        slows: [],
        atkSpeedDebuffs: [],
        armorDebuffs: [],
        armorFlatDebuffs: [],
        healReductions: [],
        atkSpeedBuffs: [],
        atkBuffs: [],
        atkDebuffs: [],
        dodgeBuffs: [],
        dmgReductions: [],
        dmgAmpDebuffs: [],

        frostStacks: 0,
        stunUntil: 0,
        sealUntil: 0,
        grappleUntil: 0,
        freezeUntil: 0,
        blindUntil: 0,
        petrifyUntil: 0,
        iceStatueUntil: 0,
        reflectUntil: 0,
        reflectRatio: 0,
        absorbHealUntil: 0,
        absorbHealRatio: 0,
        ccImmuneUntil: 0,
        stealthUntil: 0,

        transformed: false,
        molted: false,
        reformed: false,
        dragonFormUntil: 0,
        onHitPoisonDuration: 0,
        frenzyUntil: 0,
        lastAttackAnimAt: -10,
        lastCastAnimAt: -10,
      };
    },

    spawnTurret(owner, x, y) {
      if (!this.state || !owner || !owner.alive) return null;
      const syn = this.state.synergies[owner.team];
      const cSyn = syn && syn.classes['co-tuong'];
      const tier = cSyn ? cSyn.tier : 0;
      const hidden = Boolean(cSyn && cSyn.hiddenActive);

      let statMult = 1;
      if (tier >= 5) statMult = 1.45;
      else if (tier >= 4) statMult = 1.30;

      const base = CONFIG.TURRET_BASE_STATS;
      const maxHp = Math.round(base.hp * statMult);
      const baseAtk = Math.round(base.atk * statMult);
      const range = base.range + (hidden ? 1 : 0);

      const turret = {
        uid: `turret_${effectIdSeq++}`,
        unitId: 'co-tuong-turret',
        name: 'Tháp Pháo',
        faction: owner.faction,
        classId: 'co-tuong',
        skillName: '',
        star: owner.star,
        team: owner.team,
        isTurret: true,
        x: clamp(x, 0, TOTAL_COLS - 1),
        y: clamp(y, 0, TOTAL_ROWS - 1),
        alive: true,
        deadAt: null,

        maxHp,
        hp: maxHp,
        baseAtk,
        atkBonusRatio: 0,
        baseArmor: base.armor,
        armorReductionFlat: 0,
        baseAtkSpeed: base.atkSpeed,
        atkSpeedBonusRatio: 0,
        range,
        manaMax: 9999,
        mana: 0,

        attackCooldown: 0.3,
        targetUid: null,

        classTier: tier,
        classHidden: hidden,
        factionHidden: false,
        firstAttackDone: true,
        usedFactionDoubleCast: true,
        hasRevived: true,
        lifestealRatio: 0,
        dodgeBase: 0,

        shields: [],
        poisons: [],
        slows: [],
        atkSpeedDebuffs: [],
        armorDebuffs: [],
        armorFlatDebuffs: [],
        healReductions: [],
        atkSpeedBuffs: [],
        atkBuffs: [],
        atkDebuffs: [],
        dodgeBuffs: [],
        dmgReductions: [],
        dmgAmpDebuffs: [],

        frostStacks: 0,
        stunUntil: 0,
        sealUntil: 0,
        grappleUntil: 0,
        freezeUntil: 0,
        blindUntil: 0,
        petrifyUntil: 0,
        iceStatueUntil: 0,
        reflectUntil: 0,
        reflectRatio: 0,
        absorbHealUntil: 0,
        absorbHealRatio: 0,
        ccImmuneUntil: 0,
        stealthUntil: 0,

        transformed: false,
        molted: false,
        reformed: false,
        dragonFormUntil: 0,
        onHitPoisonDuration: 0,
        frenzyUntil: 0,
        lastAttackAnimAt: -10,
        lastCastAnimAt: -10,
      };

      this.state.units.push(turret);
      this.spawnFloat(turret.x, turret.y, hidden ? 'Pháo Đài!' : 'Tháp Pháo', '#38bdf8', 0.9);
      return turret;
    },

    getTotalShield,
    getEffectiveAtk,
    getEffectiveArmor,
    getEffectiveAtkSpeed,
    getEffectiveDodge,
    isFactionCounter,
    isHardCC,
    isPetrified,
    isStealthed,
  };

  CLVT.Battle = Battle;
})(window);
