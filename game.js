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
      let gatekeeperOutcome = null;

      if (result === 'draw') {
        note = 'Hoà ván — giữ nguyên điểm rank.';
        return { beforeLabel, afterLabel: beforeLabel, deltaPoints: 0, gatekeeperOutcome: null, note };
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
          gatekeeperOutcome = 'passed';
          note = 'VƯỢT CỔNG THÀNH CÔNG! Chào mừng lên Cao Thủ!';
        } else {
          deltaPoints = 0;
          gatekeeperOutcome = 'stayed';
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
      return { beforeLabel, afterLabel, deltaPoints, gatekeeperOutcome, note };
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
      let gatekeeperOutcome = null;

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
          gatekeeperOutcome = 'passed';
          note = `VƯỢT CỔNG 8 NGƯỜI THÀNH CÔNG (Hạng #${clampedPlace})! Chào mừng lên Cao Thủ!`;
        } else {
          deltaPoints = 0;
          gatekeeperOutcome = 'stayed';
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
      return { beforeLabel, afterLabel, deltaPoints, gatekeeperOutcome, note };
    },
  };

  CLVT.Rank = Rank;

  // =========================================================================
  // LỊCH SỬ ĐẤU & THỐNG KÊ (Brief 8 — lưu localStorage tối đa 100 ván gần nhất)
  // =========================================================================
  const MatchHistory = {
    entries: null,

    load() {
      let loaded = [];
      try {
        if (global.localStorage) {
          const raw = global.localStorage.getItem(CONFIG.HISTORY_STORAGE_KEY || 'clvt_match_history_v1');
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) loaded = parsed;
          }
        }
      } catch (e) {
        loaded = [];
      }
      this.entries = loaded;
      return this.entries;
    },

    save() {
      try {
        if (global.localStorage && Array.isArray(this.entries)) {
          global.localStorage.setItem(
            CONFIG.HISTORY_STORAGE_KEY || 'clvt_match_history_v1',
            JSON.stringify(this.entries)
          );
        }
      } catch (e) {
        // Ignore storage errors
      }
    },

    getAll() {
      if (!this.entries) this.load();
      return this.entries;
    },

    recordMatch(data) {
      const list = this.getAll();
      const entry = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
        mode: data.mode === CONFIG.MODE_8P ? CONFIG.MODE_8P : CONFIG.MODE_1V1,
        result: data.result || 'lose',
        placement: data.placement != null ? data.placement : null,
        round: Number(data.round) || 1,
        deltaPoints: Number(data.deltaPoints) || 0,
        gatekeeperOutcome: data.gatekeeperOutcome || null, // 'passed' | 'stayed' | null
        // Brief 10 Mục 6: trường thống kê sâu
        preferredFaction: data.preferredFaction || null,
        usedUnits: Array.isArray(data.usedUnits) ? data.usedUnits.slice() : null,
        mvpUnitId: data.mvpUnitId || null,
        isTournament: Boolean(data.isTournament),
      };
      list.unshift(entry);
      const max = CONFIG.HISTORY_MAX_ENTRIES || 100;
      if (list.length > max) list.length = max;
      this.save();
      return entry;
    },

    clear() {
      this.entries = [];
      this.save();
    },

    getStats() {
      const list = this.getAll();
      const totalGames = list.length;
      let games1v1 = 0;
      let wins1v1 = 0;
      let games8p = 0;
      let top4Count8p = 0;
      let top1Count8p = 0;
      let bestPlacement8p = null;

      list.forEach((e) => {
        if (e.mode === CONFIG.MODE_8P) {
          games8p++;
          const pl = Number(e.placement) || 8;
          if (pl <= 4) top4Count8p++;
          if (pl === 1) top1Count8p++;
          if (bestPlacement8p === null || pl < bestPlacement8p) bestPlacement8p = pl;
        } else {
          games1v1++;
          if (e.result === 'win') wins1v1++;
        }
      });

      // Chuỗi thắng hiện tại & chuỗi thắng dài nhất (Đấu đơn = thắng, 8 người = Top 4)
      let currentWinStreak = 0;
      let longestWinStreak = 0;
      let runStreak = 0;
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        const isWin = e.mode === CONFIG.MODE_8P ? Number(e.placement) <= 4 : e.result === 'win';
        if (isWin) {
          runStreak++;
          if (runStreak > longestWinStreak) longestWinStreak = runStreak;
        } else {
          runStreak = 0;
        }
      }
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        const isWin = e.mode === CONFIG.MODE_8P ? Number(e.placement) <= 4 : e.result === 'win';
        if (isWin) currentWinStreak++;
        else break;
      }

      // Thống kê sâu (Brief 10 Mục 6 — bỏ qua an toàn các bản ghi cũ thiếu trường)
      let detailedGamesCount = 0;
      const factionMap = {};
      const unitUseMap = {};
      const mvpMap = {};

      list.forEach((e) => {
        const hasDetail = e.usedUnits !== undefined || e.preferredFaction !== undefined || e.mvpUnitId !== undefined;
        if (hasDetail) detailedGamesCount++;

        if (e.preferredFaction && DATA.FACTIONS[e.preferredFaction]) {
          const fid = e.preferredFaction;
          if (!factionMap[fid]) {
            factionMap[fid] = {
              factionId: fid,
              name: DATA.FACTIONS[fid].name,
              color: DATA.FACTIONS[fid].color,
              count: 0,
              games1v1: 0,
              wins1v1: 0,
              games8p: 0,
              top4Count8p: 0,
              placementSum8p: 0,
            };
          }
          const fm = factionMap[fid];
          fm.count++;
          if (e.mode === CONFIG.MODE_8P) {
            fm.games8p++;
            const pl = Number(e.placement) || 8;
            fm.placementSum8p += pl;
            if (pl <= 4) fm.top4Count8p++;
          } else {
            fm.games1v1++;
            if (e.result === 'win') fm.wins1v1++;
          }
        }

        if (Array.isArray(e.usedUnits)) {
          e.usedUnits.forEach((uid) => {
            if (uid && DATA.getUnitById(uid)) {
              unitUseMap[uid] = (unitUseMap[uid] || 0) + 1;
            }
          });
        }
        if (e.mvpUnitId && DATA.getUnitById(e.mvpUnitId)) {
          mvpMap[e.mvpUnitId] = (mvpMap[e.mvpUnitId] || 0) + 1;
        }
      });

      const factionStats = Object.values(factionMap)
        .map((fm) => ({
          ...fm,
          winRate1v1: fm.games1v1 > 0 ? Math.round((fm.wins1v1 / fm.games1v1) * 100) : null,
          avgPlacement8p: fm.games8p > 0 ? Math.round((fm.placementSum8p / fm.games8p) * 10) / 10 : null,
          top4Rate8p: fm.games8p > 0 ? Math.round((fm.top4Count8p / fm.games8p) * 100) : null,
        }))
        .sort((a, b) => b.count - a.count);

      const pickTop = (map) => {
        let bestId = null;
        let bestCount = 0;
        Object.keys(map).forEach((id) => {
          if (map[id] > bestCount) {
            bestCount = map[id];
            bestId = id;
          }
        });
        if (!bestId) return null;
        const u = DATA.getUnitById(bestId);
        return { unitId: bestId, name: u ? u.name : bestId, count: bestCount };
      };

      return {
        totalGames,
        games1v1,
        wins1v1,
        winRate1v1: games1v1 > 0 ? Math.round((wins1v1 / games1v1) * 100) : 0,
        games8p,
        top4Count8p,
        top4Rate8p: games8p > 0 ? Math.round((top4Count8p / games8p) * 100) : 0,
        top1Count8p,
        top1Rate8p: games8p > 0 ? Math.round((top1Count8p / games8p) * 100) : 0,
        bestPlacement8p,
        currentWinStreak,
        longestWinStreak,
        detailedGamesCount,
        factionStats,
        mostUsedUnit: pickTop(unitUseMap),
        mostMvpUnit: pickTop(mvpMap),
      };
    },
  };

  CLVT.MatchHistory = MatchHistory;

  // =========================================================================
  // GIẢI ĐẤU NHỎ (3 VÁN 8 NGƯỜI LIÊN TIẾP VỚI CÙNG 7 BOT — BRIEF 10 MỤC 5)
  // =========================================================================
  const Tournament = {
    state: null,

    start(roster, preferredFaction = null) {
      const botCount = (CONFIG.LOBBY_8P_COUNT || 8) - 1;
      const fixedRoster =
        Array.isArray(roster) && roster.length === botCount
          ? roster.map((r) => Object.assign({}, r))
          : Game.prepareLobbyRoster(botCount);
      const playerName = CONFIG.PLAYER_DISPLAY_NAME || 'Nghĩa';
      const scores = {};
      scores.player = {
        id: 'player',
        name: playerName,
        isPlayer: true,
        avatarUnitId: null,
        displayRankLabel: Rank ? Rank.formatLabel() : '',
        totalPts: 0,
        matchPts: [],
        placements: [],
      };
      fixedRoster.forEach((b) => {
        scores[b.id] = {
          id: b.id,
          name: b.name,
          isPlayer: false,
          avatarUnitId: b.avatarUnitId,
          displayRankLabel: b.displayRankLabel,
          mainFaction: b.mainFaction,
          totalPts: 0,
          matchPts: [],
          placements: [],
        };
      });

      this.state = {
        active: true,
        currentMatch: 1,
        totalMatches: CONFIG.TOURNAMENT_MATCH_COUNT || 3,
        preferredFaction,
        roster: fixedRoster,
        scores,
        finished: false,
      };
      return this.state;
    },

    isActive() {
      return Boolean(this.state && this.state.active);
    },

    recordMatchStandings(finalStandings) {
      if (!this.isActive() || !Array.isArray(finalStandings)) return null;
      const ptsMap = CONFIG.TOURNAMENT_POINTS_BY_PLACEMENT || { 1: 8, 2: 7, 3: 6, 4: 5, 5: 4, 6: 3, 7: 2, 8: 1 };
      finalStandings.forEach((st) => {
        const entry = this.state.scores[st.id];
        if (!entry) return;
        const pts = ptsMap[st.rank] != null ? ptsMap[st.rank] : 1;
        entry.totalPts += pts;
        entry.matchPts.push(pts);
        entry.placements.push(st.rank);
      });
      if (this.state.currentMatch >= this.state.totalMatches) {
        this.state.finished = true;
        const lb = this.getLeaderboard();
        if (lb.length && lb[0].isPlayer) {
          Quests.onTournamentWon();
          const latest = BoardSnapshots.getLatest();
          if (latest) {
            latest.isTournamentWin = true;
            BoardSnapshots.saveStore();
          }
        }
        return lb;
      }
      return this.getLeaderboard();
    },

    advanceToNextMatch() {
      if (!this.isActive() || this.state.finished) return false;
      this.state.currentMatch += 1;
      return true;
    },

    getLeaderboard() {
      if (!this.state) return [];
      const arr = Object.values(this.state.scores).slice();
      arr.sort((a, b) => {
        if (b.totalPts !== a.totalPts) return b.totalPts - a.totalPts;
        const bestA = a.placements.length ? Math.min(...a.placements) : 9;
        const bestB = b.placements.length ? Math.min(...b.placements) : 9;
        if (bestA !== bestB) return bestA - bestB;
        return a.isPlayer ? -1 : b.isPlayer ? 1 : 0;
      });
      return arr.map((item, idx) => Object.assign({ tournamentRank: idx + 1 }, item));
    },

    cancel() {
      this.state = null;
    },
  };

  CLVT.Tournament = Tournament;

  // =========================================================================
  // ĐỘI HÌNH CỦA TÔI (LUYỆN TẬP — TỐI ĐA 10 MẪU, LƯU LOCALSTORAGE — BRIEF 11 MỤC 5)
  // =========================================================================
  function serializeBoardUnits(board) {
    const out = [];
    if (!board) return out;
    for (let r = 0; r < CONFIG.BOARD_ROWS_PER_SIDE; r++) {
      for (let c = 0; c < CONFIG.BOARD_COLS; c++) {
        const inst = board[r] && board[r][c];
        if (inst) {
          out.push({
            row: r,
            col: c,
            unitId: inst.unitId,
            star: inst.star || 1,
            items: (inst.items || []).slice(),
          });
        }
      }
    }
    return out;
  }

  function deserializeBoardUnits(units) {
    const board = createEmptyBoard();
    (units || []).forEach((u) => {
      if (
        u &&
        DATA.getUnitById(u.unitId) &&
        u.row >= 0 &&
        u.row < CONFIG.BOARD_ROWS_PER_SIDE &&
        u.col >= 0 &&
        u.col < CONFIG.BOARD_COLS
      ) {
        board[u.row][u.col] = createUnitInstance(u.unitId, u.star || 1, u.items || []);
      }
    });
    return board;
  }

  const PlayerPresets = {
    entries: null,

    load() {
      let loaded = [];
      try {
        if (global.localStorage) {
          const raw = global.localStorage.getItem(CONFIG.PRESETS_STORAGE_KEY || 'clvt_player_presets_v1');
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) loaded = parsed;
          }
        }
      } catch (e) {
        loaded = [];
      }
      this.entries = loaded;
      return this.entries;
    },

    saveStore() {
      try {
        if (global.localStorage && Array.isArray(this.entries)) {
          global.localStorage.setItem(
            CONFIG.PRESETS_STORAGE_KEY || 'clvt_player_presets_v1',
            JSON.stringify(this.entries)
          );
        }
      } catch (e) {}
    },

    list() {
      if (!this.entries) this.load();
      return this.entries;
    },

    save(name, board, allowOverwrite = false) {
      const cleanName = String(name || '').trim();
      if (!cleanName) return { ok: false, message: 'Tên đội hình không được để trống.' };
      const units = serializeBoardUnits(board);
      if (units.length === 0) return { ok: false, message: 'Bàn cờ đang trống, không thể lưu.' };

      const list = this.list();
      const idx = list.findIndex((p) => p.name.toLowerCase() === cleanName.toLowerCase());
      if (idx !== -1 && !allowOverwrite) {
        return { ok: false, exists: true, message: `Đã có mẫu tên "${cleanName}". Bạn có muốn lưu đè không?` };
      }
      const maxCount = CONFIG.PRESETS_MAX_COUNT || 10;
      if (idx === -1 && list.length >= maxCount) {
        return {
          ok: false,
          full: true,
          message: `Đã đạt tối đa ${maxCount} đội hình mẫu! Hãy xoá bớt hoặc lưu đè mẫu cũ.`,
        };
      }

      const item = { name: cleanName, units, savedAt: new Date().toISOString() };
      if (idx !== -1) list[idx] = item;
      else list.unshift(item);
      this.saveStore();
      return { ok: true, preset: item, message: `Đã lưu đội hình "${cleanName}".` };
    },

    remove(name) {
      const list = this.list();
      const next = list.filter((p) => p.name !== name);
      if (next.length === list.length) return false;
      this.entries = next;
      this.saveStore();
      return true;
    },

    toBoard(preset) {
      return deserializeBoardUnits(preset ? preset.units : []);
    },
  };

  CLVT.PlayerPresets = PlayerPresets;

  // =========================================================================
  // ẢNH CHỤP ĐỘI HÌNH & BÓNG MA CỦA CHÍNH MÌNH (TỐI ĐA 20 VÁN — BRIEF 11 MỤC 6)
  // =========================================================================
  const BoardSnapshots = {
    entries: null,

    load() {
      let loaded = [];
      try {
        if (global.localStorage) {
          const raw = global.localStorage.getItem(CONFIG.SNAPSHOTS_STORAGE_KEY || 'clvt_board_snapshots_v1');
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) loaded = parsed;
          }
        }
      } catch (e) {
        loaded = [];
      }
      this.entries = loaded;
      return this.entries;
    },

    saveStore() {
      try {
        if (global.localStorage && Array.isArray(this.entries)) {
          global.localStorage.setItem(
            CONFIG.SNAPSHOTS_STORAGE_KEY || 'clvt_board_snapshots_v1',
            JSON.stringify(this.entries)
          );
        }
      } catch (e) {}
    },

    list() {
      if (!this.entries) this.load();
      return this.entries;
    },

    record(board, meta = {}) {
      const units = serializeBoardUnits(board);
      if (units.length === 0) return null;
      const list = this.list();
      const snap = {
        id: `snap_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        timestamp: new Date().toISOString(),
        mode: meta.mode || CONFIG.MODE_1V1,
        result: meta.result || 'lose',
        placement: meta.placement != null ? meta.placement : null,
        hp: Number(meta.hp) || 0,
        round: Number(meta.round) || 1,
        isTournamentWin: Boolean(meta.isTournamentWin),
        units,
      };
      list.unshift(snap);
      const max = CONFIG.SNAPSHOTS_MAX_COUNT || 20;
      if (list.length > max) list.length = max;
      this.saveStore();
      return snap;
    },

    getLatest() {
      const list = this.list();
      return list.length > 0 ? list[0] : null;
    },

    getStrongest() {
      const list = this.list();
      if (list.length === 0) return null;
      const isWinSnap = (s) =>
        s.isTournamentWin ||
        (s.mode === CONFIG.MODE_8P ? Number(s.placement) === 1 : s.result === 'win');
      const wins = list.filter(isWinSnap);
      if (wins.length === 0) return list[0];
      let best = wins[0];
      for (let i = 1; i < wins.length; i++) {
        if ((wins[i].hp || 0) > (best.hp || 0)) best = wins[i];
      }
      return best;
    },

    toBoard(snap) {
      return deserializeBoardUnits(snap ? snap.units : []);
    },
  };

  CLVT.BoardSnapshots = BoardSnapshots;

  // =========================================================================
  // NHIỆM VỤ NGÀY + THÀNH TỰU + DANH HIỆU + KHUNG AVATAR (BRIEF 11 MỤC 4)
  // =========================================================================
  function getLocalDateStr(d = new Date()) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function createDefaultQuestsState() {
    return {
      points: 0,
      selectedFrameId: 'none',
      selectedTitle: null,
      unlockedTitles: [],
      claimedMilestones: {},
      counters: {
        totalWins: 0,
        top1Count8p: 0,
        tournamentWins: 0,
        threeStarsCreated: 0,
        hiddenTriggers: 0,
        bossWins: 0,
        maxRankReached: 0,
        tournamentsPlayed: 0,
      },
      daily: {
        dateStr: '',
        quests: [],
        allClearClaimed: false,
        factionsUsedToday: [],
      },
    };
  }

  const Quests = {
    state: null,
    toastHandler: null,

    setToastHandler(fn) {
      this.toastHandler = typeof fn === 'function' ? fn : null;
    },

    emitToast(title, subtitle) {
      if (this.toastHandler) {
        try {
          this.toastHandler({ title, subtitle });
        } catch (e) {}
      }
    },

    load(dateObj = new Date()) {
      let loaded = null;
      try {
        if (global.localStorage) {
          const raw = global.localStorage.getItem(CONFIG.QUESTS_STORAGE_KEY || 'clvt_quests_v1');
          if (raw) loaded = JSON.parse(raw);
        }
      } catch (e) {
        loaded = null;
      }
      const base = createDefaultQuestsState();
      if (loaded && typeof loaded === 'object') {
        this.state = Object.assign(base, loaded);
        this.state.counters = Object.assign(createDefaultQuestsState().counters, loaded.counters || {});
        this.state.daily = Object.assign(createDefaultQuestsState().daily, loaded.daily || {});
        if (!Array.isArray(this.state.unlockedTitles)) this.state.unlockedTitles = [];
        if (!this.state.claimedMilestones || typeof this.state.claimedMilestones !== 'object') {
          this.state.claimedMilestones = {};
        }
      } else {
        this.state = base;
      }
      this.ensureDailyForDate(dateObj);
      this.syncRankAchievement();
      return this.state;
    },

    save() {
      try {
        if (global.localStorage && this.state) {
          global.localStorage.setItem(
            CONFIG.QUESTS_STORAGE_KEY || 'clvt_quests_v1',
            JSON.stringify(this.state)
          );
        }
      } catch (e) {}
    },

    getState(dateObj = new Date()) {
      if (!this.state) this.load(dateObj);
      else this.ensureDailyForDate(dateObj);
      return this.state;
    },

    ensureDailyForDate(dateObj = new Date()) {
      if (!this.state) return;
      const today = getLocalDateStr(dateObj);
      if (this.state.daily.dateStr === today && this.state.daily.quests.length === (CONFIG.DAILY_QUESTS_COUNT || 3)) {
        return;
      }
      const pool = (CONFIG.DAILY_QUEST_POOL || []).filter(
        (q) => !q.requireTournamentHistory || this.state.counters.tournamentsPlayed > 0
      );
      const shuffled = pool.slice();
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = shuffled[i];
        shuffled[i] = shuffled[j];
        shuffled[j] = tmp;
      }
      const picked = shuffled.slice(0, CONFIG.DAILY_QUESTS_COUNT || 3).map((q) => ({
        id: q.id,
        title: q.title,
        target: q.target,
        progress: 0,
        completed: false,
      }));
      this.state.daily = {
        dateStr: today,
        quests: picked,
        allClearClaimed: false,
        factionsUsedToday: [],
      };
      this.save();
    },

    addPoints(pts, reason) {
      if (!pts || pts <= 0) return;
      const prevMaxFrame = this.getHighestUnlockedFrame();
      this.state.points += pts;
      const nextMaxFrame = this.getHighestUnlockedFrame();
      if (nextMaxFrame.minPoints > prevMaxFrame.minPoints) {
        // Đạt khung cao hơn thì tự động nâng lên khung mới
        this.state.selectedFrameId = nextMaxFrame.id;
        this.emitToast(`🏅 Mở khoá ${nextMaxFrame.name}!`, `Đạt ${this.state.points} điểm thành tựu`);
      }
      if (reason) {
        this.emitToast(reason, `+${pts} điểm thành tựu (Tổng: ${this.state.points})`);
      }
      this.save();
    },

    getUnlockedFrames() {
      const pts = this.getState().points;
      return (CONFIG.AVATAR_FRAMES || []).filter((f) => pts >= f.minPoints);
    },

    getHighestUnlockedFrame() {
      const unlocked = this.getUnlockedFrames();
      return unlocked[unlocked.length - 1] || { id: 'none', name: 'Mặc định', minPoints: 0, color: '#94a3b8' };
    },

    getSelectedFrame() {
      const s = this.getState();
      const unlocked = this.getUnlockedFrames();
      return unlocked.find((f) => f.id === s.selectedFrameId) || unlocked[0];
    },

    selectFrame(frameId) {
      const unlocked = this.getUnlockedFrames();
      if (!unlocked.some((f) => f.id === frameId)) return false;
      this.state.selectedFrameId = frameId;
      this.save();
      return true;
    },

    selectTitle(title) {
      const s = this.getState();
      if (title === null || title === '') {
        s.selectedTitle = null;
        this.save();
        return true;
      }
      if (!s.unlockedTitles.includes(title)) return false;
      s.selectedTitle = title;
      this.save();
      return true;
    },

    advanceDaily(questId, amount = 1, setExact = false, dateObj = undefined) {
      const s = dateObj ? this.getState(dateObj) : this.state || this.getState();
      const q = s.daily.quests.find((x) => x.id === questId);
      if (!q || q.completed) return;
      q.progress = setExact ? Math.min(q.target, amount) : Math.min(q.target, q.progress + amount);
      if (q.progress >= q.target) {
        q.completed = true;
        this.addPoints(CONFIG.DAILY_QUEST_POINTS || 10, `✅ Nhiệm vụ ngày: ${q.title}`);
        if (!s.daily.allClearClaimed && s.daily.quests.every((x) => x.completed)) {
          s.daily.allClearClaimed = true;
          this.addPoints(CONFIG.DAILY_ALL_CLEAR_BONUS || 15, '🌟 Hoàn thành cả 3 nhiệm vụ ngày!');
        }
      }
      this.save();
    },

    checkAchievements() {
      const s = this.getState();
      (CONFIG.ACHIEVEMENT_GROUPS || []).forEach((grp) => {
        const val = s.counters[grp.counterKey] || 0;
        let allDone = true;
        grp.milestones.forEach((m) => {
          const key = `${grp.id}_${m.target}`;
          if (val >= m.target) {
            if (!s.claimedMilestones[key]) {
              s.claimedMilestones[key] = true;
              const lbl = m.label ? `${grp.name}: ${m.label}` : `${grp.name} (${m.target})`;
              this.addPoints(m.points, `🏆 Thành tựu: ${lbl}`);
            }
          } else {
            allDone = false;
          }
        });
        if (allDone && grp.titleReward && !s.unlockedTitles.includes(grp.titleReward)) {
          s.unlockedTitles.push(grp.titleReward);
          if (!s.selectedTitle) s.selectedTitle = grp.titleReward;
          this.emitToast(`👑 Mở khoá danh hiệu: ${grp.titleReward}`, `Hoàn thành nhóm "${grp.name}"`);
        }
      });
      this.save();
    },

    syncRankAchievement() {
      const s = this.state;
      if (!s || !Rank) return;
      const rs = Rank.getState();
      if (rs && typeof rs.tierIndex === 'number' && rs.tierIndex > (s.counters.maxRankReached || 0)) {
        s.counters.maxRankReached = rs.tierIndex;
        this.checkAchievements();
      }
    },

    onThreeStarCreated() {
      const s = this.getState();
      s.counters.threeStarsCreated += 1;
      this.advanceDaily('create-3star', 1);
      this.checkAchievements();
    },

    onBossRoundWon() {
      const s = this.getState();
      s.counters.bossWins += 1;
      this.advanceDaily('win-3-boss', 1);
      this.checkAchievements();
    },

    onHiddenSynergyTriggered(isFactionHidden) {
      const s = this.getState();
      s.counters.hiddenTriggers += 1;
      if (isFactionHidden) this.advanceDaily('trigger-hidden', 1);
      this.checkAchievements();
    },

    onMatchFinished({ mode, result, placement, preferredFaction, isTournament }) {
      const s = this.getState();
      this.advanceDaily('play-2', 1);
      if (mode === CONFIG.MODE_1V1 && result === 'win') {
        s.counters.totalWins += 1;
        this.advanceDaily('win-1v1', 1);
      } else if (mode === CONFIG.MODE_8P) {
        if (Number(placement) <= 4) this.advanceDaily('top4-8p', 1);
        if (Number(placement) === 1) {
          s.counters.totalWins += 1;
          s.counters.top1Count8p += 1;
        }
      }
      if (preferredFaction && !s.daily.factionsUsedToday.includes(preferredFaction)) {
        s.daily.factionsUsedToday.push(preferredFaction);
        this.advanceDaily('two-factions', s.daily.factionsUsedToday.length, true);
      }
      if (isTournament) {
        s.counters.tournamentsPlayed += 1;
      }
      this.syncRankAchievement();
      this.checkAchievements();
    },

    onTournamentWon() {
      const s = this.getState();
      s.counters.tournamentWins += 1;
      this.advanceDaily('win-tourney', 1);
      this.checkAchievements();
    },
  };

  CLVT.Quests = Quests;

  // =========================================================================
  // CÀI ĐẶT NGƯỜI CHƠI (tốc độ mặc định ×1/×2/×4, bật/tắt số bay, nhạc nền — lưu localStorage)
  // =========================================================================
  function createDefaultSettings() {
    return {
      battleSpeed: 1, // 1 | 2 | 4
      showFloatText: true,
      bgmVolume: 0.5, // Mặc định 50% (Brief 6)
      bgmMuted: false,
      sfxVolume: 0.5, // Mặc định 50% (Brief 8)
      sfxMuted: false,
      showBattleVfx: true, // Mặc định bật hiệu ứng hình ảnh khi đánh (Brief 8)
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
      if (typeof this.state.sfxVolume !== 'number' || Number.isNaN(this.state.sfxVolume)) {
        this.state.sfxVolume = 0.5;
      } else {
        this.state.sfxVolume = Math.max(0, Math.min(1, this.state.sfxVolume));
      }
      this.state.sfxMuted = Boolean(this.state.sfxMuted);
      this.state.showBattleVfx = this.state.showBattleVfx !== false;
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

    setSfxVolume(vol) {
      const s = this.getState();
      const v = Number(vol);
      if (!Number.isNaN(v)) {
        s.sfxVolume = Math.max(0, Math.min(1, v));
        this.save();
      }
      return s;
    },

    setSfxMuted(muted) {
      const s = this.getState();
      s.sfxMuted = Boolean(muted);
      this.save();
      return s;
    },

    setShowBattleVfx(enabled) {
      const s = this.getState();
      s.showBattleVfx = Boolean(enabled);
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
      shopLocked: false,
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

  function pickUniqueBotNicknames(count) {
    const pool = (CONFIG.BOT_NICKNAMES || []).slice();
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    const out = [];
    for (let i = 0; i < count; i++) {
      out.push(pool[i] || `ChiếnBinh${i + 1}`);
    }
    return out;
  }

  function pickAvatarForFaction(factionId) {
    const units = DATA.UNITS.filter((u) => u.faction === factionId);
    if (!units.length) return DATA.UNITS[0].id;
    return units[Math.floor(Math.random() * units.length)].id;
  }

  function pickDisplayRankAroundPlayer() {
    const rs = Rank.getState();
    if (rs.inGatekeeperMatch) return 'Người Giữ Cửa';
    const nonGateTiers = CONFIG.RANK_TIERS.filter((t) => !t.isGatekeeper);
    const curTier = Rank.getCurrentTier(rs);
    let idx = nonGateTiers.findIndex((t) => t.id === curTier.id);
    if (idx === -1) idx = 0;
    const delta = [-1, 0, 0, 1][Math.floor(Math.random() * 4)];
    const targetIdx = Math.max(0, Math.min(nonGateTiers.length - 1, idx + delta));
    const t = nonGateTiers[targetIdx];
    if (t.isMaster) return 'Cao Thủ';
    const div = 1 + Math.floor(Math.random() * t.divisions);
    return `${t.name} ${formatDivision(t, div)}`;
  }

  function pickGuaranteedFactionUnit(factionId, level, tempPool) {
    const odds = CONFIG.SHOP_ODDS_BY_LEVEL[level] || CONFIG.SHOP_ODDS_BY_LEVEL[CONFIG.START_LEVEL];
    const tiers = [];
    let totalWeight = 0;
    for (let i = 0; i < odds.length; i++) {
      const cost = i + 1;
      const w = odds[i];
      if (w <= 0) continue;
      const cands = DATA.getUnitsByCost(cost).filter(
        (u) => u.faction === factionId && (tempPool[u.id] || 0) > 0
      );
      if (cands.length > 0) {
        tiers.push({ cands, weight: w });
        totalWeight += w;
      }
    }
    if (totalWeight <= 0) return null;
    let roll = Math.random() * totalWeight;
    let pickedCands = tiers[tiers.length - 1].cands;
    for (let i = 0; i < tiers.length; i++) {
      roll -= tiers[i].weight;
      if (roll <= 0) {
        pickedCands = tiers[i].cands;
        break;
      }
    }
    let totalCopies = 0;
    pickedCands.forEach((u) => { totalCopies += tempPool[u.id]; });
    let uRoll = Math.random() * totalCopies;
    for (let i = 0; i < pickedCands.length; i++) {
      uRoll -= tempPool[pickedCands[i].id];
      if (uRoll <= 0) return pickedCands[i];
    }
    return pickedCands[pickedCands.length - 1];
  }

  function rollShopFor(state, actor, isRoundStartRoll = false) {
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

    // Đảm bảo shop đầu vòng (Brief 9 Mục 6): chắc chắn >= 1 tướng thuộc phe đang chơi (tuân theo tỉ lệ giá cấp & bể còn bản sao)
    if (isRoundStartRoll) {
      const targetFaction = actor.isPlayer ? actor.preferredFaction : actor.mainFaction;
      if (targetFaction && DATA.FACTIONS[targetFaction]) {
        const hasFaction = slots.some((sl) => {
          if (!sl) return false;
          const u = DATA.getUnitById(sl.unitId);
          return u && u.faction === targetFaction;
        });
        if (!hasFaction) {
          const guaranteed = pickGuaranteedFactionUnit(targetFaction, actor.level, tempPool);
          if (guaranteed) {
            const replaceIdx = Math.floor(Math.random() * slots.length);
            const oldSlot = slots[replaceIdx];
            if (oldSlot) tempPool[oldSlot.unitId] = (tempPool[oldSlot.unitId] || 0) + 1;
            tempPool[guaranteed.id] -= 1;
            slots[replaceIdx] = { unitId: guaranteed.id, bought: false };
          }
        }
      }
    }

    actor.shop = slots;
    return slots;
  }

  // =========================================================================
  // GAME ENGINE
  // =========================================================================
  const Game = {
    state: null,

    prepareLobbyRoster(count = (CONFIG.LOBBY_8P_COUNT || 8) - 1) {
      Rank.load();
      const activeRankKey = Rank.getActiveBotRankKey();
      const names = pickUniqueBotNicknames(count);
      const factionIds = Object.keys(DATA.FACTIONS);
      const roster = [];
      for (let i = 0; i < count; i++) {
        const mainFaction = factionIds[Math.floor(Math.random() * factionIds.length)];
        roster.push({
          id: `bot-${i + 1}`,
          name: names[i],
          mainFaction,
          avatarUnitId: pickAvatarForFaction(mainFaction),
          displayRankLabel: pickDisplayRankAroundPlayer(),
          rankKey: activeRankKey,
        });
      }
      return roster;
    },

    init(mode = CONFIG.MODE_1V1, options = {}) {
      nextUnitUid = 1;
      Rank.load();
      const gameMode = mode === CONFIG.MODE_8P ? CONFIG.MODE_8P : CONFIG.MODE_1V1;
      const activeRankKey = Rank.getActiveBotRankKey();
      const botProfile =
        (CONFIG.BOT_PROFILES_BY_RANK && CONFIG.BOT_PROFILES_BY_RANK[activeRankKey]) ||
        CONFIG.BOT_PROFILES_BY_RANK.sat;

      const playerDisplayName = CONFIG.PLAYER_DISPLAY_NAME || 'Nghĩa';
      const preferredFaction =
        options && options.preferredFaction && DATA.FACTIONS[options.preferredFaction]
          ? options.preferredFaction
          : null;

      const player = createActorState('player', playerDisplayName, true);
      player.preferredFaction = preferredFaction;
      const pool = createInitialPool();
      let participants = [];
      let primaryBot = null;

      if (gameMode === CONFIG.MODE_8P) {
        participants.push(player);
        const botCount = (CONFIG.LOBBY_8P_COUNT || 8) - 1;
        const roster =
          options && Array.isArray(options.roster) && options.roster.length === botCount
            ? options.roster
            : this.prepareLobbyRoster(botCount);

        for (let i = 0; i < botCount; i++) {
          const rInfo = roster[i];
          const b = createActorState(rInfo.id || `bot-${i + 1}`, rInfo.name, false);
          if (CLVT.Bot && CLVT.Bot.isImplemented) {
            CLVT.Bot.initBot(b, activeRankKey, true);
          }
          if (rInfo.mainFaction && DATA.FACTIONS[rInfo.mainFaction]) {
            b.mainFaction = rInfo.mainFaction;
          }
          b.name = rInfo.name;
          b.avatarUnitId = rInfo.avatarUnitId || pickAvatarForFaction(b.mainFaction);
          b.displayRankLabel = rInfo.displayRankLabel || pickDisplayRankAroundPlayer();
          if (botProfile.bonusStartGold > 0) {
            b.gold += botProfile.bonusStartGold;
          }
          participants.push(b);
        }
        primaryBot = participants[1];
      } else {
        const oppName = pickUniqueBotNicknames(1)[0];
        primaryBot = createActorState('bot', oppName, false);
        if (CLVT.Bot && CLVT.Bot.isImplemented) {
          CLVT.Bot.initBot(primaryBot, activeRankKey, false);
        }
        primaryBot.avatarUnitId = pickAvatarForFaction(primaryBot.mainFaction);
        primaryBot.displayRankLabel = pickDisplayRankAroundPlayer();
        if (botProfile.bonusStartGold > 0) {
          primaryBot.gold += botProfile.bonusStartGold;
        }
        participants = [player, primaryBot];
      }

      const startLog =
        gameMode === CONFIG.MODE_8P
          ? activeRankKey === 'nguoi-giu-cua'
            ? 'VÁN QUA CỔNG 8 NGƯỜI! Xếp hạng Top 3 trở lên để lên Cao Thủ! Vòng 1 (PvE): Mua tướng, đặt lên bàn rồi bấm Đấu!'
            : 'Chế độ 8 người — Bể tướng dùng chung! Vòng 1 (PvE): Mua tướng, đặt lên bàn rồi bấm Đấu!'
          : activeRankKey === 'nguoi-giu-cua'
          ? 'VÁN QUA CỔNG! Thắng ván này để thăng hạng Cao Thủ! Vòng 1 (PvE): Mua tướng, đặt lên bàn rồi bấm Đấu!'
          : 'Vòng 1 (PvE): Mua tướng, đặt lên bàn cờ rồi bấm Đấu!';

      this.state = {
        mode: gameMode, // '1v1' | '8p'
        preferredFaction,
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
        pendingItemPick: null, // Brief 9: luôn null (rơi đồ ngẫu nhiên thẳng vào kho)
        playerMatchStats: {}, // { [unitId]: { unitId, name, star, items, damageDealt, damageTaken, healingDone } }
        triggeredHiddenKeys: {}, // Theo dõi kích ẩn đã kích trong ván để ghi thành tựu (Brief 11)
        lastLog: startLog,
      };

      // Roll shop đầu vòng từ bể chung cho mọi bên (có áp dụng đảm bảo phe) & cho các bot chuẩn bị vòng 1
      rollShopFor(this.state, player, true);
      if (gameMode === CONFIG.MODE_8P) {
        for (let i = 1; i < participants.length; i++) {
          const b = participants[i];
          rollShopFor(this.state, b, true);
          if (CLVT.Bot && CLVT.Bot.isImplemented) {
            CLVT.Bot.takePrepTurn(this, b);
          }
        }
      } else {
        rollShopFor(this.state, primaryBot, true);
        if (CLVT.Bot && CLVT.Bot.isImplemented) {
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
        const isFiveUnit = fDef.sizeType === 5;
        const thresholds = isFiveUnit
          ? CONFIG.FACTION_SYNERGY_THRESHOLDS_5_UNITS || [3, 4, 5]
          : CONFIG.FACTION_SYNERGY_THRESHOLDS_8_UNITS || [3, 5, 8];
        const bonusMap = isFiveUnit
          ? CONFIG.FACTION_SYNERGY_BONUS_5_UNITS
          : CONFIG.FACTION_SYNERGY_BONUS_8_UNITS;
        let tier = 0;
        for (let i = thresholds.length - 1; i >= 0; i--) {
          if (count >= thresholds[i]) {
            tier = thresholds[i];
            break;
          }
        }
        const maxTier = thresholds[thresholds.length - 1];
        const statBonus = tier ? bonusMap[tier] || 0 : 0;
        const hiddenActive = count >= maxTier;
        const entry = {
          id: fId,
          name: fDef.name,
          color: fDef.color,
          sizeType: fDef.sizeType || 8,
          thresholds,
          maxTier,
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
        const cThs = CONFIG.CLASS_SYNERGY_THRESHOLDS || [4, 5, 6];
        let tier = 0;
        for (let i = cThs.length - 1; i >= 0; i--) {
          if (count >= cThs[i]) {
            tier = cThs[i];
            break;
          }
        }
        const maxTier = cThs[cThs.length - 1];
        const hiddenActive = count >= maxTier;
        const entry = {
          id: cId,
          name: cDef.name,
          thresholds: cThs,
          maxTier,
          count,
          tier,
          hiddenActive,
          hiddenName: cDef.synergy[maxTier] ? cDef.synergy[maxTier].hiddenName : '',
          hiddenDesc: cDef.synergy[maxTier] ? cDef.synergy[maxTier].label : '',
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
      const mergedStar = merges.length > 0 ? merges[merges.length - 1].newStar : 0;
      if (actor.isPlayer && mergedStar >= 3) {
        Quests.onThreeStarCreated();
      }
      return { ok: true, message: msg, instance, benchIndex: emptyBenchIndex, merges, mergedStar };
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

    toggleShopLock(actor = this.state.player) {
      if (!actor || !actor.isPlayer) return { ok: false, message: 'Không thể khoá shop.' };
      actor.shopLocked = !actor.shopLocked;
      const msg = actor.shopLocked
        ? 'Đã KHOÁ cửa hàng (sang vòng sau giữ nguyên các ô chưa mua).'
        : 'Đã MỞ KHOÁ cửa hàng (sang vòng sau sẽ tự làm mới).';
      this.state.lastLog = msg;
      return { ok: true, shopLocked: actor.shopLocked, message: msg };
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
      // Brief 7: bỏ giới hạn trừ tối đa 20/vòng; Hoà nhân đôi phần mốc vòng + tướng địch còn sống
      return (isDraw ? base * 2 : base) + Math.max(0, opponentSurvivingStars);
    },

    getPveSurvivingDamage(round, battleState) {
      if (this.isBossRound(round)) {
        return CONFIG.PVE_BOSS_SURVIVING_DAMAGE || 3;
      }
      if (this.isMiniPveRound(round)) {
        return Math.max(0, battleState ? battleState.enemySurvivingStars : 0);
      }
      // Vòng 1 (Quái Hoang): mỗi quái nhỏ còn sống = 1 máu
      return Math.max(1, battleState ? battleState.enemySurvivingStars : CONFIG.PVE_MINION_SURVIVING_DAMAGE || 1);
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
      if (outcome !== 'win') return { dropped, pickChoices: null };

      // Brief 9 Mục 5.2: bỏ hoàn toàn chọn 1-trong-3; toàn bộ rơi thẳng ngẫu nhiên vào kho
      const normalPool = DATA.ITEMS_BY_TYPE.component.concat(DATA.ITEMS_BY_TYPE.combined);
      if (round === 1 && !actor.factionDropDone) {
        // V1: chắc chắn 1 trang bị phe ngẫu nhiên (duy nhất cả ván)
        actor.factionDropDone = true;
        const fItem = pickRandom(DATA.ITEMS_BY_TYPE.faction);
        if (fItem) {
          actor.inventory.push(fItem.id);
          dropped.push(fItem.id);
        }
      }

      const normalCount =
        (CONFIG.PVE_NORMAL_DROP_BY_ROUND && CONFIG.PVE_NORMAL_DROP_BY_ROUND[round]) || 0;
      for (let i = 0; i < normalCount; i++) {
        const it = pickRandom(normalPool);
        if (it) {
          actor.inventory.push(it.id);
          dropped.push(it.id);
        }
      }

      return { dropped, pickChoices: null };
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
        // Bot thua quái PvE cũng bị trừ máu đúng luật Brief 7 (Boss = 3 máu, quái nhỏ = 1 máu/con)
        hpLoss = this.calculateHpLoss(
          round,
          this.getPveSurvivingDamage(round, sim),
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
      const maxSimRound = Math.max(120, startRound + 90);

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
          rollShopFor(s, b, true);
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

      // Ghi nhận thành tựu kích ẩn phe/nghề & thắng boss (Brief 11)
      this.trackPlayerRoundQuests(player.board, isBoss, outcome);

      const alive = s.participants.filter((p) => p.alive);
      const roundOutcomes = new Map();
      const rawHpMap = new Map();
      alive.forEach((p) => rawHpMap.set(p.id, p.hp));

      let playerHpLoss = 0;
      let oppHpLoss = 0;
      let playerOppName = s.bot ? s.bot.name : 'Địch';

      if (anyPve) {
        // 1. Trận PvE của người chơi (Boss = 3 máu, quái nhỏ = 1 máu/con)
        const surv = this.getPveSurvivingDamage(currentRound, playerBattleState);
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

      // Chụp bảng thống kê tướng & ảnh chụp đội hình cuối ván của người chơi trước khi trả tướng về bể
      const summaryBeforeElim = this.getMatchSummaryList();
      const playerBoardSnapshotBeforeElim = this.cloneBoardSnapshot(player.board);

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
        const usedUnits8p = Object.keys(s.playerMatchStats || {});
        const mvp8p = summaryBeforeElim && summaryBeforeElim.length ? summaryBeforeElim[0].unitId : null;
        MatchHistory.recordMatch({
          mode: CONFIG.MODE_8P,
          result: s.gameResult,
          placement: s.playerPlacement,
          round: currentRound,
          deltaPoints: s.rankUpdate.deltaPoints,
          gatekeeperOutcome: s.rankUpdate.gatekeeperOutcome,
          preferredFaction: s.preferredFaction || null,
          usedUnits: usedUnits8p,
          mvpUnitId: mvp8p,
          isTournament: Tournament.isActive(),
        });
        BoardSnapshots.record(playerBoardSnapshotBeforeElim, {
          mode: CONFIG.MODE_8P,
          result: s.gameResult,
          placement: s.playerPlacement,
          hp: player.hp,
          round: currentRound,
          isTournamentWin: false,
        });
        Quests.onMatchFinished({
          mode: CONFIG.MODE_8P,
          result: s.gameResult,
          placement: s.playerPlacement,
          preferredFaction: s.preferredFaction || null,
          isTournament: Tournament.isActive(),
        });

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
        if (!p.isPlayer || !p.shopLocked) {
          rollShopFor(s, p, true);
        }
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

      this.trackPlayerRoundQuests(player.board, isBoss, outcome);

      let playerHpLoss = 0;
      let botHpLoss = 0;

      if (anyPve) {
        const surv = this.getPveSurvivingDamage(currentRound, battleState);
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
        const sum1v1 = this.getMatchSummaryList();
        MatchHistory.recordMatch({
          mode: CONFIG.MODE_1V1,
          result: this.state.gameResult,
          placement: null,
          round: currentRound,
          deltaPoints: rankUpdate.deltaPoints,
          gatekeeperOutcome: rankUpdate.gatekeeperOutcome,
          preferredFaction: this.state.preferredFaction || null,
          usedUnits: Object.keys(this.state.playerMatchStats || {}),
          mvpUnitId: sum1v1.length ? sum1v1[0].unitId : null,
          isTournament: false,
        });
        BoardSnapshots.record(player.board, {
          mode: CONFIG.MODE_1V1,
          result: this.state.gameResult,
          placement: null,
          hp: player.hp,
          round: currentRound,
          isTournamentWin: false,
        });
        Quests.onMatchFinished({
          mode: CONFIG.MODE_1V1,
          result: this.state.gameResult,
          placement: null,
          preferredFaction: this.state.preferredFaction || null,
          isTournament: false,
        });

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
      if (!player.shopLocked) {
        rollShopFor(this.state, player, true);
      }
      rollShopFor(this.state, bot, true);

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

    trackPlayerRoundQuests(board, isBoss, outcome) {
      if (!this.state) return;
      if (isBoss && outcome === 'win') {
        Quests.onBossRoundWon();
      }
      const syn = this.computeSynergies(board);
      const seen = this.state.triggeredHiddenKeys || (this.state.triggeredHiddenKeys = {});
      Object.values(syn.factions || {}).forEach((f) => {
        if (f.hiddenActive && !seen[`f_${f.id}`]) {
          seen[`f_${f.id}`] = true;
          Quests.onHiddenSynergyTriggered(true);
        }
      });
      Object.values(syn.classes || {}).forEach((c) => {
        if (c.hiddenActive && !seen[`c_${c.id}`]) {
          seen[`c_${c.id}`] = true;
          Quests.onHiddenSynergyTriggered(false);
        }
      });
    },

    // Xây đội hình mẫu đủ 9/9 tướng theo phe cho chế độ Luyện tập (Fix 1 Lỗi 2)
    buildPresetTeamForFaction(factionId) {
      const board = createEmptyBoard();
      const roster = DATA.UNITS.filter((u) => u.faction === factionId);
      if (!roster.length) return board;

      const TARGET_COUNT = CONFIG.MAX_LEVEL || 9;
      const frontClasses = ['thuan-ve', 'dau-tuong', 'hoa-linh', 'sat-thu'];
      const fourCost = roster.find((u) => u.cost === 4) || roster[roster.length - 1];

      // 1. Lấy toàn bộ loài thuộc phe này (8 loài với phe 8, 5 loài với phe 5)
      const picked = [];
      const usedIds = new Set();
      const sortedRoster = roster.slice().sort((a, b) => b.cost - a.cost);
      sortedRoster.forEach((u) => {
        if (picked.length < TARGET_COUNT) {
          picked.push({
            u,
            front: frontClasses.includes(u.classId),
            isCommander: u.id === fourCost.id,
          });
          usedIds.add(u.id);
        }
      });

      // 2. Bổ sung tướng đồng hành (ưu tiên trùng nghề đang có để kích thêm Synergy Nghề) cho đủ 9/9
      if (picked.length < TARGET_COUNT) {
        const classCounts = {};
        picked.forEach((p) => {
          classCounts[p.u.classId] = (classCounts[p.u.classId] || 0) + 1;
        });
        const others = DATA.UNITS.filter((u) => !usedIds.has(u.id)).sort((a, b) => {
          const ca = classCounts[a.classId] || 0;
          const cb = classCounts[b.classId] || 0;
          if (cb !== ca) return cb - ca;
          return b.cost - a.cost;
        });
        for (let i = 0; i < others.length && picked.length < TARGET_COUNT; i++) {
          const u = others[i];
          picked.push({
            u,
            front: frontClasses.includes(u.classId),
            isCommander: false,
          });
          usedIds.add(u.id);
          classCounts[u.classId] = (classCounts[u.classId] || 0) + 1;
        }
      }

      const factionItem = DATA.ITEMS.find((it) => it.type === 'faction' && it.faction === factionId);
      const frontSlots = [
        [0, 4], [0, 3], [0, 5], [0, 2], [0, 6],
        [1, 3], [1, 5], [1, 2], [1, 6],
      ];
      const backSlots = [
        [3, 4], [3, 2], [3, 6], [3, 1], [3, 7],
        [2, 4], [2, 2], [2, 6], [3, 0],
      ];
      let fIdx = 0;
      let bIdx = 0;

      picked.forEach((entry) => {
        const items = [];
        if (entry.isCommander) {
          if (factionItem) items.push(factionItem.id);
          items.push('dai-kiem-doan-thien');
        } else if (entry.front && fIdx === 0) {
          items.push('giap-son-than');
        }
        const star = entry.isCommander ? 2 : entry.u.cost >= 3 ? 2 : 1;
        const inst = createUnitInstance(entry.u.id, star, items);

        const slotList = entry.front ? frontSlots : backSlots;
        let placed = false;
        while ((entry.front ? fIdx : bIdx) < slotList.length) {
          const idx = entry.front ? fIdx++ : bIdx++;
          const [r, c] = slotList[idx];
          if (!board[r][c]) {
            board[r][c] = inst;
            placed = true;
            break;
          }
        }
        if (!placed) {
          outer: for (let r = 0; r < CONFIG.BOARD_ROWS_PER_SIDE; r++) {
            for (let c = 0; c < CONFIG.BOARD_COLS; c++) {
              if (!board[r][c]) {
                board[r][c] = inst;
                break outer;
              }
            }
          }
        }
      });

      return board;
    },

    // Đổi hệ trang bị phe còn nằm trong kho sang món của phe đích (Fix 2 Mục 3)
    changeFactionItem(actor, invIndex, targetFactionId) {
      if (this.state.phase !== 'prep') {
        return { ok: false, message: 'Chỉ được chỉnh hệ trang bị phe ngoài trận (giai đoạn chuẩn bị).' };
      }
      if (!actor || !Array.isArray(actor.inventory) || invIndex == null || invIndex < 0 || invIndex >= actor.inventory.length) {
        return { ok: false, message: 'Không tìm thấy trang bị trong kho.' };
      }
      const curId = actor.inventory[invIndex];
      const curItem = DATA.getItemById(curId);
      if (!curItem || curItem.type !== 'faction') {
        return { ok: false, message: 'Chỉ trang bị PHE mới có thể chỉnh hệ.' };
      }
      const targetItem = DATA.ITEMS.find((it) => it.type === 'faction' && it.faction === targetFactionId);
      if (!targetItem) {
        return { ok: false, message: 'Không tìm thấy trang bị cho phe đã chọn.' };
      }
      if (targetItem.id === curItem.id) {
        return { ok: true, item: targetItem, message: `Trang bị đã thuộc hệ ${DATA.getFactionById(targetFactionId).name}.` };
      }
      actor.inventory[invIndex] = targetItem.id;
      const fac = DATA.getFactionById(targetFactionId);
      const msg = `Đã chỉnh hệ: ${curItem.name} → ${targetItem.name} (Phe ${fac ? fac.name : targetFactionId})!`;
      this.state.lastLog = msg;
      return { ok: true, item: targetItem, message: msg };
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
