/**
 * ui.js — Render giao diện, đặt tướng lên bàn & hiển thị trận đấu thời gian thực (Bước 2)
 */
(function (global) {
  'use strict';

  const CLVT = (global.CLVT = global.CLVT || {});
  const CONFIG = CLVT.CONFIG;
  const DATA = CLVT.DATA;
  const Game = CLVT.Game;
  const Battle = CLVT.Battle;
  const Rank = CLVT.Rank;
  const Settings = CLVT.Settings;
  const MatchHistory = CLVT.MatchHistory;
  const Tournament = CLVT.Tournament;
  const PlayerPresets = CLVT.PlayerPresets;
  const BoardSnapshots = CLVT.BoardSnapshots;
  const Quests = CLVT.Quests;

  const els = {};
  let battleUnitEls = {}; // uid -> DOM node cache trong trận để mượt 60fps
  let finishTimeoutId = null;
  let dragSource = null; // { zone: 'board'|'bench', row?, col?, index? }
  let touchDragState = null; // Trạng thái kéo thả cảm ứng cho mobile (Brief 8)
  let wasAutoPausedBySettings = false;
  let selectedPreferredFaction = null; // Phe người chơi chọn trước ván (Brief 9 Mục 6)
  let pendingLobbyRoster = null; // 7 bot đang hiện trong Phòng chờ 8 người
  let pendingLobbyIsTournament = false;
  let lobbyRevealTimers = [];
  let lastTriggeredFourCostUltId = 0;
  let inPracticeMode = false;
  let inPracticeBattle = false;

  function cacheDom() {
    els.modeBadge = document.getElementById('mode-badge');
    els.rankBadge = document.getElementById('rank-badge');
    els.roundBadge = document.getElementById('round-badge');
    els.playerHp = document.getElementById('player-hp');
    els.playerGold = document.getElementById('player-gold');
    els.playerInterest = document.getElementById('player-interest');
    els.playerLevel = document.getElementById('player-level');
    els.playerXp = document.getElementById('player-xp');
    els.playerStreak = document.getElementById('player-streak');

    els.enemyName = document.getElementById('enemy-name');
    els.botHp = document.getElementById('bot-hp');
    els.botGold = document.getElementById('bot-gold');
    els.botLevel = document.getElementById('bot-level');

    els.statusLog = document.getElementById('status-log');
    els.synergyList = document.getElementById('synergy-list');
    els.standingsPanel = document.getElementById('standings-panel');
    els.standingsList = document.getElementById('standings-list');
    els.scoutBanner = document.getElementById('scout-banner');
    els.scoutBannerText = document.getElementById('scout-banner-text');
    els.btnExitScout = document.getElementById('btn-exit-scout');
    els.enemyBoardLabel = document.getElementById('enemy-board-label');
    els.battleTimer = document.getElementById('battle-timer');
    els.boardCapLabel = document.getElementById('board-cap-label');
    els.boardStage = document.getElementById('board-stage');
    els.boardEnemy = document.getElementById('board-enemy');
    els.boardPlayer = document.getElementById('board-player');

    els.battleLayer = document.getElementById('battle-layer');
    els.battleSvg = document.getElementById('battle-svg');
    els.battleUnits = document.getElementById('battle-units');
    els.battleFloats = document.getElementById('battle-floats');
    els.battleBanner = document.getElementById('battle-banner');

    els.unitInspector = document.getElementById('unit-inspector');
    els.benchCount = document.getElementById('bench-count');
    els.benchGrid = document.getElementById('bench-grid');
    els.inventoryCount = document.getElementById('inventory-count');
    els.inventoryGrid = document.getElementById('inventory-grid');

    els.shopSection = document.getElementById('shop-section');
    els.btnLockShop = document.getElementById('btn-lock-shop');
    els.shopLockBadge = document.getElementById('shop-lock-badge');
    els.shopFactionBadge = document.getElementById('shop-faction-badge');
    els.shopOdds = document.getElementById('shop-odds');
    els.shopGrid = document.getElementById('shop-grid');

    els.btnReroll = document.getElementById('btn-reroll');
    els.btnBuyXp = document.getElementById('btn-buy-xp');
    els.btnSell = document.getElementById('btn-sell');
    els.btnFight = document.getElementById('btn-fight');
    els.btnMode = document.getElementById('btn-mode');
    els.btnPool = document.getElementById('btn-pool');
    els.btnReset = document.getElementById('btn-reset');
    els.btnSettings = document.getElementById('btn-settings');

    els.speedBtns = Array.from(document.querySelectorAll('.speed-btn'));
    els.btnPause = document.getElementById('btn-pause');
    els.btnSkip = document.getElementById('btn-skip');
    els.chkFloatText = document.getElementById('chk-float-text');
    els.btnBgmToggle = document.getElementById('btn-bgm-toggle');
    els.rngBgmVolume = document.getElementById('rng-bgm-volume');
    els.bgmVolumeLabel = document.getElementById('bgm-volume-label');
    els.btnSfxToggle = document.getElementById('btn-sfx-toggle');
    els.rngSfxVolume = document.getElementById('rng-sfx-volume');
    els.sfxVolumeLabel = document.getElementById('sfx-volume-label');
    els.chkBattleVfx = document.getElementById('chk-battle-vfx');

    els.poolModal = document.getElementById('pool-modal');
    els.poolModalBody = document.getElementById('pool-modal-body');
    els.btnClosePool = document.getElementById('btn-close-pool');

    els.lootModal = document.getElementById('loot-modal');
    els.lootChoices = document.getElementById('loot-choices');
    els.btnSkipLoot = document.getElementById('btn-skip-loot');

    els.gameoverModal = document.getElementById('gameover-modal');
    els.gameoverTitle = document.getElementById('gameover-title');
    els.gameoverDesc = document.getElementById('gameover-desc');
    els.gameoverRank = document.getElementById('gameover-rank');
    els.gameoverStats = document.getElementById('gameover-stats');
    els.gameoverStandings = document.getElementById('gameover-standings');
    els.gameoverUnitTable = document.getElementById('gameover-unit-table');
    els.btnPlayAgain = document.getElementById('btn-play-again');
    els.btnChangeMode = document.getElementById('btn-change-mode');

    els.startModal = document.getElementById('start-modal');
    els.homePlayerAvatar = document.getElementById('home-player-avatar');
    els.homePlayerName = document.getElementById('home-player-name');
    els.homePlayerTitle = document.getElementById('home-player-title');
    els.startRankBadge = document.getElementById('start-rank-badge');
    els.btnLobby1v1 = document.getElementById('btn-lobby-1v1');
    els.btnLobby8p = document.getElementById('btn-lobby-8p');
    els.btnLobbyTournament = document.getElementById('btn-lobby-tournament');
    els.btnOpenPractice = document.getElementById('btn-open-practice');
    els.btnOpenQuestsStart = document.getElementById('btn-open-quests-start');
    els.btnOpenCodexStart = document.getElementById('btn-open-codex-start');
    els.btnOpenHistoryStart = document.getElementById('btn-open-history-start');
    els.btnOpenSettingsStart = document.getElementById('btn-open-settings-start');

    els.modeModal = document.getElementById('mode-modal');
    els.modeRankBadge = document.getElementById('mode-rank-badge');
    els.factionPick1v1 = document.getElementById('faction-pick-1v1');
    els.btnStart1v1 = document.getElementById('btn-start-1v1');
    els.btnBackStart = document.getElementById('btn-back-start');

    els.lobbyModal = document.getElementById('lobby-modal');
    els.lobbyModalTitle = document.getElementById('lobby-modal-title');
    els.lobbySlots = document.getElementById('lobby-slots');
    els.factionPick8p = document.getElementById('faction-pick-8p');
    els.btnLobbyBack = document.getElementById('btn-lobby-back');
    els.btnStart8p = document.getElementById('btn-start-8p');

    els.codexModal = document.getElementById('codex-modal');
    els.tabCodexUnits = document.getElementById('tab-codex-units');
    els.tabCodexItems = document.getElementById('tab-codex-items');
    els.codexBody = document.getElementById('codex-body');
    els.btnCloseCodex = document.getElementById('btn-close-codex');

    els.settingsModal = document.getElementById('settings-modal');
    els.btnCloseSettings = document.getElementById('btn-close-settings');

    els.historyModal = document.getElementById('history-modal');
    els.historyStats = document.getElementById('history-stats');
    els.historyDeepStats = document.getElementById('history-deep-stats');
    els.historyList = document.getElementById('history-list');
    els.btnClearHistory = document.getElementById('btn-clear-history');
    els.btnCloseHistory = document.getElementById('btn-close-history');

    els.tournamentModal = document.getElementById('tournament-modal');
    els.tournamentModalTitle = document.getElementById('tournament-modal-title');
    els.tournamentSubtitle = document.getElementById('tournament-subtitle');
    els.tournamentTableWrap = document.getElementById('tournament-table-wrap');
    els.btnTournamentNext = document.getElementById('btn-tournament-next');
    els.btnTournamentExit = document.getElementById('btn-tournament-exit');

    els.practiceModal = document.getElementById('practice-modal');
    els.practiceModalTitle = document.getElementById('practice-modal-title');
    els.btnPracticeExit = document.getElementById('btn-practice-exit');
    els.btnPracSidePlayer = document.getElementById('btn-prac-side-player');
    els.btnPracSideEnemy = document.getElementById('btn-prac-side-enemy');
    els.btnPracModeCustom = document.getElementById('btn-prac-mode-custom');
    els.btnPracModeBoss = document.getElementById('btn-prac-mode-boss');
    els.btnPracGhostBest = document.getElementById('btn-prac-ghost-best');
    els.btnPracGhostLast = document.getElementById('btn-prac-ghost-last');
    els.pracGhostHint = document.getElementById('prac-ghost-hint');
    els.selPracBoss = document.getElementById('sel-prac-boss');
    els.selPracPreset = document.getElementById('sel-prac-preset');
    els.btnPracLoadPreset = document.getElementById('btn-prac-load-preset');
    els.btnPracSavePreset = document.getElementById('btn-prac-save-preset');
    els.btnPracDelPreset = document.getElementById('btn-prac-del-preset');
    els.btnPracClearSide = document.getElementById('btn-prac-clear-side');
    els.pracSynEnemy = document.getElementById('prac-syn-enemy');
    els.pracSynPlayer = document.getElementById('prac-syn-player');
    els.pracBoardEnemy = document.getElementById('prac-board-enemy');
    els.pracBoardPlayer = document.getElementById('prac-board-player');
    els.pracUnitEditor = document.getElementById('prac-unit-editor');
    els.selPracFactionFilter = document.getElementById('sel-prac-faction-filter');
    els.pracUnitCatalog = document.getElementById('prac-unit-catalog');
    els.btnPracFight = document.getElementById('btn-prac-fight');

    els.questsModal = document.getElementById('quests-modal');
    els.questsTotalPoints = document.getElementById('quests-total-points');
    els.tabQuestsDaily = document.getElementById('tab-quests-daily');
    els.tabQuestsAch = document.getElementById('tab-quests-ach');
    els.questsBody = document.getElementById('quests-body');
    els.btnCloseQuests = document.getElementById('btn-close-quests');
    els.questToastContainer = document.getElementById('quest-toast-container');

    els.itemTooltip = document.getElementById('item-tooltip');

    // Fix 1 — các phần tử HUD mới, Shop overlay, Synergy detail overlay & Practice chips
    els.hudPlayerAvatar = document.getElementById('hud-player-avatar');
    els.playerHpBar = document.getElementById('player-hp-bar');
    els.enemySectionTitle = document.getElementById('enemy-section-title');
    els.hudOppCard = document.getElementById('hud-opp-card');
    els.hudOppAvatar = document.getElementById('hud-opp-avatar');
    els.hudOppFaction = document.getElementById('hud-opp-faction');
    els.btnToggleShop = document.getElementById('btn-toggle-shop');
    els.btnCloseShop = document.getElementById('btn-close-shop');
    els.shopBtnGold = document.getElementById('shop-btn-gold');
    els.synergyTrigger = document.getElementById('synergy-trigger');
    els.synergyDetailPanel = document.getElementById('synergy-detail-panel');
    els.synergyDetailBody = document.getElementById('synergy-detail-body');
    els.btnCloseSynergy = document.getElementById('btn-close-synergy');
    els.pracFactionChips = document.getElementById('prac-faction-chips');
    els.pracBenchLbl = document.getElementById('prac-bench-lbl');
    els.pracBenchGrid = document.getElementById('prac-bench-grid');
    els.invFactionBar = document.getElementById('inv-faction-bar');
    els.btnChangeItemFaction = document.getElementById('btn-change-item-faction');
    els.factionItemPanel = document.getElementById('faction-item-panel');
    els.factionItemTitle = document.getElementById('faction-item-title');
    els.factionItemGrid = document.getElementById('faction-item-grid');
    els.btnCloseFactionItem = document.getElementById('btn-close-faction-item');
  }

  // =========================================================================
  // CHÚ THÍCH TRANG BỊ (TOOLTIP 25/25 MÓN — HOVER CHUỘT & CHẠM CẢM ỨNG — BRIEF 8)
  // =========================================================================
  const ItemTooltip = {
    currentItemId: null,

    buildHtml(itemId) {
      const it = DATA.getItemById(itemId);
      if (!it) return '';
      let typeLabel = 'Linh kiện';
      let factionNote = '';
      if (it.type === 'combined') {
        typeLabel = 'Món ghép';
      } else if (it.type === 'faction') {
        const f = DATA.getFactionById(it.faction);
        const fName = f ? f.name : it.faction;
        typeLabel = `Đồ phe ${fName}`;
        factionNote = `<div class="tooltip-faction-note">★ Chỉ kích hoạt hiệu ứng khi tướng phe <b>${fName}</b> đeo.</div>`;
      }
      return `
        <div class="tooltip-head">
          <span class="tooltip-name">${it.name}</span>
          <span class="tooltip-type type-${it.type}">${typeLabel}</span>
        </div>
        <div class="tooltip-stats">Chỉ số: <b>${it.statsText}</b></div>
        <div class="tooltip-passive"><b>${it.passiveName}:</b> ${it.passiveDesc}</div>
        ${factionNote}
      `;
    },

    show(itemId, anchorEl) {
      if (!els.itemTooltip || !itemId || !anchorEl) return;
      const html = this.buildHtml(itemId);
      if (!html) return;
      this.currentItemId = itemId;
      els.itemTooltip.innerHTML = html;
      els.itemTooltip.classList.remove('hidden');

      const rect = anchorEl.getBoundingClientRect();
      const vw = window.innerWidth || 390;
      const vh = window.innerHeight || 844;
      const margin = 8;
      const tipW = Math.min(260, vw - margin * 2);
      els.itemTooltip.style.maxWidth = `${tipW}px`;

      const tipRect = els.itemTooltip.getBoundingClientRect();
      let left = rect.left + rect.width / 2 - tipRect.width / 2;
      left = Math.max(margin, Math.min(vw - tipRect.width - margin, left));

      // Ưu tiên hiện phía trên icon; nếu thiếu chỗ thì hiện phía dưới
      let top = rect.top - tipRect.height - 8;
      if (top < margin) {
        top = rect.bottom + 8;
      }
      if (top + tipRect.height > vh - margin) {
        top = Math.max(margin, vh - tipRect.height - margin);
      }

      els.itemTooltip.style.left = `${Math.round(left)}px`;
      els.itemTooltip.style.top = `${Math.round(top)}px`;
    },

    hide() {
      this.currentItemId = null;
      if (els.itemTooltip) {
        els.itemTooltip.classList.add('hidden');
      }
    },

    bindElement(el, itemId) {
      if (!el || !itemId) return;
      el.dataset.itemTooltipId = itemId;
      el.addEventListener('mouseenter', () => this.show(itemId, el));
      el.addEventListener('mouseleave', () => this.hide());
      el.addEventListener(
        'touchstart',
        () => {
          this.show(itemId, el);
        },
        { passive: true }
      );
    },
  };

  CLVT.ItemTooltip = ItemTooltip;

  // =========================================================================
  // HIỆU ỨNG ÂM THANH SFX (WEBAUDIO API — 10 SỰ KIỆN, ĐỘC LẬP NHẠC NỀN — BRIEF 8)
  // =========================================================================
  const Sfx = {
    ctx: null,
    interacted: false,
    lastHitAt: 0,
    activeVoices: 0,

    init() {
      this.syncUi();
      const unlock = () => {
        this.interacted = true;
        this.ensureContext();
        window.removeEventListener('pointerdown', unlock, true);
        window.removeEventListener('keydown', unlock, true);
        window.removeEventListener('touchstart', unlock, true);
        window.removeEventListener('click', unlock, true);
      };
      window.addEventListener('pointerdown', unlock, true);
      window.addEventListener('keydown', unlock, true);
      window.addEventListener('touchstart', unlock, true);
      window.addEventListener('click', unlock, true);
    },

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (AudioCtx) {
          try {
            this.ctx = new AudioCtx();
          } catch (e) {
            this.ctx = null;
          }
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    },

    tone(freqStart, freqEnd, duration, type, gainScale, delay = 0) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const cfg = Settings ? Settings.getState() : { sfxVolume: 0.5, sfxMuted: false };
      if (cfg.sfxMuted || cfg.sfxVolume <= 0) return;
      if (this.activeVoices >= 8) return;

      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type || 'triangle';
      osc.frequency.setValueAtTime(Math.max(60, freqStart), now);
      if (freqEnd && freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(60, freqEnd), now + duration);
      }
      const peak = Math.min(0.32, cfg.sfxVolume * (gainScale || 0.28));
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      this.activeVoices++;
      osc.onended = () => {
        this.activeVoices = Math.max(0, this.activeVoices - 1);
      };
      osc.start(now);
      osc.stop(now + duration + 0.02);
    },

    play(kind) {
      if (!this.interacted) return;
      const cfg = Settings ? Settings.getState() : { sfxVolume: 0.5, sfxMuted: false };
      if (cfg.sfxMuted || cfg.sfxVolume <= 0) return;

      // Tiết chế tiếng đánh trúng để tốc độ ×4 không thành tiếng ồn liên tục
      if (kind === 'hit') {
        const nowMs = Date.now();
        const spd = Battle && Battle.speed ? Battle.speed : 1;
        const minGap = spd >= 4 ? 115 : spd >= 2 ? 75 : 48;
        if (nowMs - this.lastHitAt < minGap) return;
        this.lastHitAt = nowMs;
        this.tone(260, 110, 0.07, 'triangle', 0.16);
        return;
      }

      switch (kind) {
        case 'ult':
          this.tone(360, 720, 0.16, 'sine', 0.24, 0);
          this.tone(540, 880, 0.22, 'triangle', 0.20, 0.06);
          break;
        case 'buy':
          this.tone(520, 780, 0.11, 'sine', 0.22, 0);
          this.tone(780, 960, 0.09, 'sine', 0.18, 0.06);
          break;
        case 'sell':
          this.tone(640, 380, 0.13, 'triangle', 0.20, 0);
          break;
        case 'merge2':
          this.tone(523, 659, 0.12, 'triangle', 0.24, 0);
          this.tone(659, 784, 0.16, 'sine', 0.26, 0.09);
          break;
        case 'merge3':
          this.tone(523, 659, 0.12, 'triangle', 0.26, 0);
          this.tone(659, 784, 0.12, 'triangle', 0.26, 0.09);
          this.tone(784, 1046, 0.24, 'sine', 0.30, 0.18);
          break;
        case 'place':
          this.tone(220, 150, 0.08, 'sine', 0.20, 0);
          break;
        case 'win':
          this.tone(440, 554, 0.14, 'triangle', 0.24, 0);
          this.tone(554, 659, 0.14, 'triangle', 0.24, 0.1);
          this.tone(659, 880, 0.22, 'sine', 0.28, 0.2);
          break;
        case 'lose':
          this.tone(330, 260, 0.18, 'sawtooth', 0.14, 0);
          this.tone(260, 196, 0.24, 'triangle', 0.16, 0.14);
          break;
        case 'loot':
          this.tone(660, 880, 0.10, 'sine', 0.22, 0);
          this.tone(880, 1175, 0.16, 'sine', 0.22, 0.08);
          break;
        case 'click':
        default:
          this.tone(480, 420, 0.045, 'sine', 0.12, 0);
          break;
      }
    },

    setVolumePercent(pct) {
      const clamped = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
      const vol = clamped / 100;
      if (Settings) {
        Settings.setSfxVolume(vol);
        Settings.setSfxMuted(clamped === 0);
      }
      this.interacted = true;
      this.syncUi();
      if (clamped > 0) this.play('click');
    },

    toggleMute() {
      const cur = Settings ? Settings.getState() : { sfxVolume: 0.5, sfxMuted: false };
      const nextMuted = !cur.sfxMuted;
      if (Settings) {
        Settings.setSfxMuted(nextMuted);
        if (!nextMuted && cur.sfxVolume <= 0) {
          Settings.setSfxVolume(0.5);
        }
      }
      this.interacted = true;
      this.syncUi();
      if (!nextMuted) this.play('click');
    },

    syncUi() {
      const cur = Settings ? Settings.getState() : { sfxVolume: 0.5, sfxMuted: false };
      const pct = Math.round(cur.sfxVolume * 100);
      const isMuted = cur.sfxMuted || pct === 0;
      if (els.btnSfxToggle) {
        els.btnSfxToggle.textContent = isMuted ? '🔇' : '🔊';
        els.btnSfxToggle.classList.toggle('is-muted', isMuted);
        els.btnSfxToggle.title = isMuted ? 'Mở SFX' : 'Tắt SFX';
      }
      if (els.rngSfxVolume) {
        const val = isMuted ? 0 : pct;
        els.rngSfxVolume.value = String(val);
        els.rngSfxVolume.style.setProperty('--val', `${val}%`);
      }
      if (els.sfxVolumeLabel) {
        els.sfxVolumeLabel.textContent = isMuted ? 'Tắt' : `${pct}%`;
      }
    },
  };

  CLVT.Sfx = Sfx;

  // Tạo khung icon trang bị thật từ items/<id>.png (fallback emoji nếu thiếu/hỏng file)
  function createItemIconEl(itemId, sizeClass = 'size-sm') {
    const it = DATA.getItemById(itemId);
    const frame = document.createElement('span');
    frame.className = `item-icon-frame type-${it ? it.type : 'component'} ${sizeClass}`;
    if (!it) return frame;

    frame.title = `${it.name} (${it.statsText})`;
    const img = document.createElement('img');
    img.className = 'item-icon-img';
    img.alt = it.name;
    img.src = `${CONFIG.ITEM_ICON_DIR || 'items/'}${it.id}.png`;
    img.addEventListener('error', () => {
      img.remove();
      const fb = document.createElement('span');
      fb.className = 'item-icon-fallback';
      fb.textContent = it.icon || '?';
      frame.appendChild(fb);
    });
    frame.appendChild(img);
    ItemTooltip.bindElement(frame, it.id);
    return frame;
  }

  // Tải ảnh theo thứ tự: sprites/<id>.png -> sprites/<id_gach_duoi>.png -> assets/sprites/<id>.png -> placeholder
  function createSpriteOrPlaceholder(unit, container) {
    const faction = DATA.getFactionById(unit.faction);
    if (faction) {
      container.style.setProperty('--fac-color', faction.color);
    }

    const label = document.createElement('span');
    label.className = 'unit-placeholder-name';
    label.textContent = unit.name;

    const img = document.createElement('img');
    img.className = 'unit-sprite';
    img.alt = unit.name;
    img.style.display = 'none';

    const spriteKey = unit.sprite || unit.id;
    const underscoreId = spriteKey.replace(/-/g, '_');
    const candidates = [`${CONFIG.SPRITE_DIR}${spriteKey}.png`];
    if (underscoreId !== spriteKey) {
      candidates.push(`${CONFIG.SPRITE_DIR}${underscoreId}.png`);
    }
    if (CONFIG.SPRITE_FALLBACK_DIR) {
      candidates.push(`${CONFIG.SPRITE_FALLBACK_DIR}${spriteKey}.png`);
    }

    let attempt = 0;
    img.addEventListener('load', () => {
      img.style.display = 'block';
      label.style.display = 'none';
    });

    img.addEventListener('error', () => {
      attempt += 1;
      if (attempt < candidates.length) {
        img.src = candidates[attempt];
      } else {
        img.remove();
        label.style.display = '';
      }
    });

    img.src = candidates[0];
    container.appendChild(img);
    container.appendChild(label);
  }

  // Tạo token hiển thị Quái/Boss PvE có sprite thật & hỗ trợ cỡ lớn 2×2 (Fix 2 Mục 2)
  function getPveSpriteSrc(monsterId) {
    const map = CONFIG.PVE_MONSTER_SPRITE_FALLBACK || {};
    const idStr = String(monsterId || '');
    const mapped =
      map[idStr] ||
      (idStr.endsWith('-nho') ? map[idStr.slice(0, -4)] : null) ||
      'slime-rung-lam';
    return `${CONFIG.SPRITE_DIR || 'sprites/'}${mapped}.png`;
  }

  function createPveMonsterTokenEl(def, opts = {}) {
    const isBoss = Boolean(def && def.isBoss);
    const sizeCells = opts.sizeCells || (def && def.sizeCells) || 1;
    const sizeCls =
      !opts.isCombat && sizeCells === 3
        ? ' pve-token-3x3'
        : !opts.isCombat && sizeCells === 2
        ? ' pve-token-2x2'
        : '';
    const sizeTag = sizeCells > 1 ? ` (${sizeCells}×${sizeCells})` : '';
    const tok = document.createElement('div');
    tok.className = `${opts.isCombat ? 'combat-token ' : ''}pve-token${isBoss ? ' is-boss' : ''}${sizeCls}`;
    if (def && def.desc) {
      tok.title = `${def.name}${sizeTag} — ${def.desc}`;
    }

    const img = document.createElement('img');
    img.className = 'pve-sprite';
    img.alt = def ? def.name : 'Boss';
    img.src = getPveSpriteSrc(def ? def.id : '');
    img.addEventListener('error', () => {
      img.style.display = 'none';
    });
    tok.appendChild(img);

    const lbl = document.createElement('span');
    lbl.className = 'pve-name-pill';
    lbl.textContent = `${def ? def.name : 'Quái'}${!opts.isCombat ? sizeTag : ''}`;
    tok.appendChild(lbl);

    return tok;
  }

  function createUnitTokenEl(inst) {
    const unit = DATA.getUnitById(inst.unitId);
    const faction = unit ? DATA.getFactionById(unit.faction) : null;
    const token = document.createElement('div');
    token.className = `unit-token star-${inst.star} cost-${unit ? unit.cost : 1}`;
    if (faction) token.style.setProperty('--fac-color', faction.color);
    createSpriteOrPlaceholder(unit, token);

    const starBadge = document.createElement('span');
    starBadge.className = 'unit-star-badge';
    starBadge.textContent = '★'.repeat(inst.star);
    token.appendChild(starBadge);

    if (inst.items && inst.items.length > 0) {
      const itemsRow = document.createElement('div');
      itemsRow.className = 'unit-items-row';
      inst.items.forEach((id) => itemsRow.appendChild(createItemIconEl(id, 'size-xs')));
      token.appendChild(itemsRow);
    }

    return token;
  }

  // =========================================================================
  // NHẠC NỀN TOÀN GAME (Brief 6 — assets/audio/bgm.mp3, lặp vòng, lưu localStorage)
  // =========================================================================
  const Bgm = {
    audio: null,
    interacted: false,

    init() {
      if (this.audio) return;
      const cfg = Settings ? Settings.getState() : { bgmVolume: 0.5, bgmMuted: false };
      const audio = new Audio('assets/audio/bgm.mp3');
      audio.loop = true;
      audio.preload = 'auto';
      audio.volume = cfg.bgmMuted ? 0 : cfg.bgmVolume;
      this.audio = audio;
      this.syncUi();

      const onFirstInteract = () => {
        this.interacted = true;
        const cur = Settings ? Settings.getState() : { bgmVolume: 0.5, bgmMuted: false };
        if (!cur.bgmMuted && cur.bgmVolume > 0) {
          this.playIfAllowed();
        }
        window.removeEventListener('pointerdown', onFirstInteract, true);
        window.removeEventListener('keydown', onFirstInteract, true);
        window.removeEventListener('touchstart', onFirstInteract, true);
        window.removeEventListener('click', onFirstInteract, true);
      };

      window.addEventListener('pointerdown', onFirstInteract, true);
      window.addEventListener('keydown', onFirstInteract, true);
      window.addEventListener('touchstart', onFirstInteract, true);
      window.addEventListener('click', onFirstInteract, true);
    },

    playIfAllowed() {
      if (!this.audio) return;
      const cur = Settings ? Settings.getState() : { bgmVolume: 0.5, bgmMuted: false };
      if (cur.bgmMuted || cur.bgmVolume <= 0) {
        this.audio.pause();
        return;
      }
      this.audio.volume = cur.bgmVolume;
      if (this.audio.paused) {
        const p = this.audio.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            // Trình duyệt chặn autoplay trước khi có tương tác — sẽ tự phát ở tương tác kế tiếp
          });
        }
      }
    },

    setVolumePercent(pct) {
      const clamped = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
      const vol = clamped / 100;
      if (Settings) {
        Settings.setBgmVolume(vol);
        Settings.setBgmMuted(clamped === 0);
      }
      this.interacted = true;
      if (this.audio) {
        this.audio.volume = vol;
        if (clamped === 0) {
          this.audio.pause();
        } else {
          this.playIfAllowed();
        }
      }
      this.syncUi();
    },

    toggleMute() {
      const cur = Settings ? Settings.getState() : { bgmVolume: 0.5, bgmMuted: false };
      const nextMuted = !cur.bgmMuted;
      if (Settings) {
        Settings.setBgmMuted(nextMuted);
        if (!nextMuted && cur.bgmVolume <= 0) {
          Settings.setBgmVolume(0.5);
        }
      }
      this.interacted = true;
      if (this.audio) {
        if (nextMuted) {
          this.audio.pause();
        } else {
          this.playIfAllowed();
        }
      }
      this.syncUi();
    },

    syncUi() {
      const cur = Settings ? Settings.getState() : { bgmVolume: 0.5, bgmMuted: false };
      const pct = Math.round(cur.bgmVolume * 100);
      const isMuted = cur.bgmMuted || pct === 0;
      if (els.btnBgmToggle) {
        els.btnBgmToggle.textContent = isMuted ? '🔇' : '🔊';
        els.btnBgmToggle.classList.toggle('is-muted', isMuted);
        els.btnBgmToggle.title = isMuted ? 'Mở nhạc nền' : 'Tắt nhạc nền';
      }
      if (els.rngBgmVolume) {
        const val = isMuted ? 0 : pct;
        els.rngBgmVolume.value = String(val);
        els.rngBgmVolume.style.setProperty('--val', `${val}%`);
      }
      if (els.bgmVolumeLabel) {
        els.bgmVolumeLabel.textContent = isMuted ? 'Tắt' : `${pct}%`;
      }
    },
  };

  CLVT.Bgm = Bgm;

  function showLog(message, isError = false) {
    els.statusLog.textContent = message;
    els.statusLog.classList.toggle('is-error', isError);
  }

  // Tính kích thước ô vuông 1:1 cho 2 bàn cờ 9×4 dựa trên chiều cao khung giữa (Fix 1 Lỗi 3)
  function updateBoardCellSize() {
    if (!els.boardStage) return;
    const stageH = els.boardStage.clientHeight;
    const stageW = els.boardStage.clientWidth;
    if (stageH < 60 || stageW < 100) return;

    const dividerEl = els.boardStage.querySelector('.board-divider');
    const dividerH = dividerEl ? dividerEl.offsetHeight : 18;
    const padY = 12;
    const padX = 12;
    const maxByH = Math.floor((stageH - dividerH - padY) / 8);
    const maxByW = Math.floor((stageW - padX) / 9);
    const cell = Math.max(22, Math.min(maxByH, maxByW));

    els.boardStage.style.setProperty('--cell-size', `${cell}px`);

    if (els.battleLayer) {
      const gridW = cell * 9;
      const gridH = cell * 8 + dividerH;
      const leftOff = Math.max(0, Math.floor((stageW - gridW) / 2));
      const topOff = Math.max(0, Math.floor((stageH - gridH) / 2));
      els.battleLayer.style.left = `${leftOff}px`;
      els.battleLayer.style.top = `${topOff}px`;
      els.battleLayer.style.width = `${gridW}px`;
      els.battleLayer.style.height = `${gridH}px`;
    }
  }

  function openShopOverlay() {
    if (!els.shopSection) return;
    if (els.synergyDetailPanel) els.synergyDetailPanel.classList.add('hidden');
    els.shopSection.classList.remove('hidden');
    if (els.btnToggleShop) els.btnToggleShop.classList.add('is-active');
    renderShop();
  }

  function closeShopOverlay() {
    if (!els.shopSection) return;
    els.shopSection.classList.add('hidden');
    if (els.btnToggleShop) els.btnToggleShop.classList.remove('is-active');
  }

  function toggleShopOverlay() {
    if (!els.shopSection) return;
    if (els.shopSection.classList.contains('hidden')) openShopOverlay();
    else closeShopOverlay();
  }

  function openSynergyDetail() {
    if (!els.synergyDetailPanel) return;
    if (els.shopSection) {
      els.shopSection.classList.add('hidden');
      if (els.btnToggleShop) els.btnToggleShop.classList.remove('is-active');
    }
    renderSynergyDetailPanel();
    els.synergyDetailPanel.classList.remove('hidden');
  }

  function closeSynergyDetail() {
    if (!els.synergyDetailPanel) return;
    els.synergyDetailPanel.classList.add('hidden');
  }

  function openFactionItemPanel() {
    if (!els.factionItemPanel || !els.factionItemGrid) return;
    const s = Game.state;
    const inv = s.player.inventory || [];
    const idx = s.selectedItemIndex;
    if (s.phase !== 'prep' || idx == null || !inv[idx]) return;
    const curItem = DATA.getItemById(inv[idx]);
    if (!curItem || curItem.type !== 'faction') return;

    closeShopOverlay();
    closeSynergyDetail();
    if (els.factionItemTitle) {
      els.factionItemTitle.textContent = `🔄 CHỈNH HỆ: ${curItem.name}`;
    }

    els.factionItemGrid.innerHTML = '';
    Object.values(DATA.FACTIONS).forEach((fac) => {
      const targetIt = DATA.ITEMS.find((it) => it.type === 'faction' && it.faction === fac.id);
      if (!targetIt) return;
      const isCur = targetIt.id === curItem.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `faction-item-choice${isCur ? ' is-current' : ''}`;
      btn.style.setProperty('--fac-color', fac.color);
      btn.appendChild(createItemIconEl(targetIt.id, 'size-sm'));

      const info = document.createElement('div');
      info.className = 'faction-item-choice-info';
      info.innerHTML = `
        <div class="faction-item-choice-head">
          <span style="color:${fac.color}">${fac.name}</span>
          <b>${targetIt.name}</b>
        </div>
        <div class="faction-item-choice-stats">${targetIt.statsText} · ${targetIt.passiveName}</div>
      `;
      btn.appendChild(info);
      ItemTooltip.bindElement(btn, targetIt.id);

      btn.addEventListener('click', () => {
        const res = Game.changeFactionItem(s.player, idx, fac.id);
        if (res.ok) Sfx.play('loot');
        showLog(res.message, !res.ok);
        closeFactionItemPanel();
        renderAll();
      });
      els.factionItemGrid.appendChild(btn);
    });

    els.factionItemPanel.classList.remove('hidden');
  }

  function closeFactionItemPanel() {
    if (els.factionItemPanel) els.factionItemPanel.classList.add('hidden');
  }

  function renderSynergyDetailPanel() {
    if (!els.synergyDetailBody) return;
    const syn = Game.computeSynergies(Game.state.player.board);
    const factions = syn.factionList || [];
    const classes = syn.classList || [];

    if (factions.length === 0 && classes.length === 0) {
      els.synergyDetailBody.innerHTML =
        '<div class="syn-detail-empty">Chưa có tướng nào trên bàn cờ. Đặt tướng lên sân để xem chi tiết mốc kích hoạt Phe (8 loài: 3·5·8 | 5 loài: 3·4·5) và Nghề (4·5·6).</div>';
      return;
    }

    const renderSegs = (count, thresholds) =>
      `<div class="syn-segs">${thresholds
        .map((t) => `<span class="syn-seg ${count >= t ? 'is-on' : ''}"></span>`)
        .join('')}</div>`;

    let html = '';
    if (factions.length > 0) {
      html += '<div class="syn-detail-group-title">PHE — 8 loài: mốc 3 · 5 · 8 | 5 loài: mốc 3 · 4 · 5 (đếm loài khác nhau trên bàn)</div>';
      factions.forEach((f) => {
        const fDef = DATA.getFactionById(f.id);
        const isSmall = fDef && fDef.sizeType === 5;
        const ths = isSmall
          ? CONFIG.FACTION_SYNERGY_THRESHOLDS_5_UNITS || [3, 4, 5]
          : CONFIG.FACTION_SYNERGY_THRESHOLDS_8_UNITS || [3, 5, 8];
        const bMap = isSmall ? CONFIG.FACTION_SYNERGY_BONUS_5_UNITS : CONFIG.FACTION_SYNERGY_BONUS_8_UNITS;
        const b0 = Math.round((bMap[ths[0]] || 0.1) * 100);
        const b1 = Math.round((bMap[ths[1]] || 0.2) * 100);
        const b2 = Math.round((bMap[ths[2]] || (isSmall ? 0.3 : 0.35)) * 100);
        const hidName = fDef && fDef.hiddenSynergy ? fDef.hiddenSynergy.name : f.hiddenName || '';
        const hidDesc = fDef && fDef.hiddenSynergy ? fDef.hiddenSynergy.desc : f.hiddenDesc || '';
        const counterNote =
          f.id === 'thien-su'
            ? ' · Khắc phe: ×2 ST qua lại với Hỗn Mang'
            : f.id === 'hon-mang'
            ? ' · Khắc phe: ×2 ST qua lại với Thiên Sứ'
            : '';

        const tierLine = (idx, text) => {
          const req = ths[idx];
          const nextReq = ths[idx + 1] || Infinity;
          const active = f.count >= req;
          const isCurrent = f.count >= req && f.count < nextReq;
          return `<div class="syn-tier-line ${active ? 'is-on' : ''}">
            ${active ? '<span class="syn-check">✓</span>' : '<span class="syn-bullet">○</span>'}
            <span class="${isCurrent ? 'syn-tier-active-lbl' : ''}">Mốc ${req}${isCurrent ? ' — ĐANG BẬT' : ''}:</span> ${text}
          </div>`;
        };

        html += `<div class="syn-detail-card">
          <div class="syn-detail-card-head">
            <div class="syn-detail-name-row">
              <span class="syn-dot" style="background:${f.color};box-shadow:0 0 8px ${f.color}"></span>
              <b class="syn-detail-name">${f.name}</b>
              <span class="syn-detail-count">Đang có ${f.count}/${ths[2]} loài</span>
            </div>
            ${renderSegs(f.count, ths)}
          </div>
          <div class="syn-detail-tiers">
            ${tierLine(0, `tướng ${f.name} +${b0}% HP và Công${counterNote}`)}
            ${tierLine(1, `+${b1}% HP và Công`)}
            ${tierLine(2, `+${b2}% HP và Công · <span class="syn-hidden-tag">KÍCH ẨN "${hidName}"</span> — ${hidDesc}`)}
          </div>
        </div>`;
      });
    }

    if (classes.length > 0) {
      html += '<div class="syn-detail-group-title">NGHỀ — mốc 4 · 5 · 6</div>';
      const cThs = CONFIG.CLASS_SYNERGY_THRESHOLDS || [4, 5, 6];
      classes.forEach((c) => {
        const cDef = DATA.getClassById(c.id);
        const s0 = cDef && cDef.synergy && cDef.synergy[cThs[0]] ? cDef.synergy[cThs[0]].label : '+hiệu ứng mốc 4';
        const s1 = cDef && cDef.synergy && cDef.synergy[cThs[1]] ? cDef.synergy[cThs[1]].label : '+hiệu ứng mốc 5';
        const s2 = cDef && cDef.synergy && cDef.synergy[cThs[2]] ? cDef.synergy[cThs[2]] : null;
        const hidName = (s2 && s2.hiddenName) || c.hiddenName || '';
        const hidDesc = (s2 && s2.label) || c.hiddenDesc || '';

        const tierLine = (idx, text) => {
          const req = cThs[idx];
          const nextReq = cThs[idx + 1] || Infinity;
          const active = c.count >= req;
          const isCurrent = c.count >= req && c.count < nextReq;
          return `<div class="syn-tier-line ${active ? 'is-on' : ''}">
            ${active ? '<span class="syn-check">✓</span>' : '<span class="syn-bullet">○</span>'}
            <span class="${isCurrent ? 'syn-tier-active-lbl' : ''}">Mốc ${req}${isCurrent ? ' — ĐANG BẬT' : ''}:</span> ${text}
          </div>`;
        };

        html += `<div class="syn-detail-card">
          <div class="syn-detail-card-head">
            <div class="syn-detail-name-row">
              <span class="syn-dot" style="background:#B26BFF;box-shadow:0 0 8px #B26BFF"></span>
              <b class="syn-detail-name">${c.name}</b>
              <span class="syn-detail-count">Đang có ${c.count}/${cThs[2]} tướng</span>
            </div>
            ${renderSegs(c.count, cThs)}
          </div>
          <div class="syn-detail-tiers">
            ${tierLine(0, s0)}
            ${tierLine(1, s1)}
            ${tierLine(2, `<span class="syn-hidden-tag">KÍCH ẨN "${hidName}"</span> — ${hidDesc}`)}
          </div>
        </div>`;
      });
    }

    els.synergyDetailBody.innerHTML = html;
  }

  function renderHeader() {
    const s = Game.state;
    const p = s.player;
    const b = s.bot;
    const is8p = Game.isEightPlayerMode();

    if (els.modeBadge) {
      els.modeBadge.textContent = is8p ? '8 người' : 'Đấu đơn';
      els.modeBadge.classList.toggle('is-8p', is8p);
    }

    if (els.rankBadge && Rank) {
      els.rankBadge.textContent = Rank.formatLabel();
    }

    if (els.enemySectionTitle) {
      els.enemySectionTitle.textContent = is8p ? 'ĐỐI THỦ VÒNG NÀY' : 'ĐỐI THỦ';
    }

    const isPve = Game.isPveRound(s.round);
    const isMiniPve = Game.isMiniPveRound(s.round);
    const monster = isPve ? DATA.getPveMonsterByRound(s.round) : null;
    const miniWave = isMiniPve ? DATA.getPveMiniWaveByRound(s.round) : null;

    let oppFactionColor = '#B26BFF';
    let oppFactionLabel = 'PvP';
    let oppAvatarSrc = 'sprites/nguoi-thua-ke.png';

    if (isPve && monster) {
      els.roundBadge.textContent = `VÒNG ${s.round} · ${monster.isBoss ? 'BOSS' : 'QUÁI'}`;
      els.roundBadge.classList.add('is-pve');
      els.enemyName.textContent = monster.name;
      els.enemyBoardLabel.textContent = `Quái Vòng ${s.round}: ${monster.name}`;
      oppFactionLabel = monster.isBoss ? 'Boss' : 'Quái PvE';
      oppFactionColor = monster.isBoss ? '#FF5A6E' : '#B26BFF';
      oppAvatarSrc = getPveSpriteSrc(monster.id);
    } else if (isMiniPve && miniWave) {
      els.roundBadge.textContent = `VÒNG ${s.round} · QUÁI`;
      els.roundBadge.classList.add('is-pve');
      els.enemyName.textContent = miniWave.name;
      els.enemyBoardLabel.textContent = `Quái nhỏ Vòng ${s.round}: ${miniWave.name}`;
      oppFactionLabel = 'Quái nhỏ';
      oppFactionColor = '#B26BFF';
      oppAvatarSrc = getPveSpriteSrc(miniWave.id);
    } else {
      els.roundBadge.textContent = `VÒNG ${s.round}`;
      els.roundBadge.classList.remove('is-pve');
      els.enemyName.textContent = b.name;
      els.enemyBoardLabel.textContent = `Đội hình ${b.name}`;
      const fObj = b.mainFaction && DATA.FACTIONS[b.mainFaction];
      oppFactionLabel = fObj ? fObj.name : 'Đấu thủ';
      oppFactionColor = fObj ? fObj.color : '#B26BFF';
      if (b.avatarUnitId) oppAvatarSrc = `sprites/${b.avatarUnitId}.png`;
      else if (fObj) {
        const rep = DATA.UNITS.find((u) => u.faction === fObj.id && u.cost === 4) || DATA.UNITS.find((u) => u.faction === fObj.id);
        if (rep) oppAvatarSrc = `sprites/${rep.id}.png`;
      }
    }

    if (els.hudOppCard) {
      els.hudOppCard.style.setProperty('--opp-color', oppFactionColor);
    }
    if (els.hudOppAvatar && els.hudOppAvatar.getAttribute('src') !== oppAvatarSrc) {
      els.hudOppAvatar.src = oppAvatarSrc;
    }
    if (els.hudOppFaction) {
      els.hudOppFaction.textContent = oppFactionLabel;
    }

    els.playerHp.textContent = `❤ ${p.hp}`;
    if (els.playerHpBar) {
      const pct = Math.max(0, Math.min(100, Math.round((p.hp / (CONFIG.START_HP || 100)) * 100)));
      els.playerHpBar.style.width = `${pct}%`;
      els.playerHpBar.classList.toggle('is-warn', pct <= 50 && pct > 25);
      els.playerHpBar.classList.toggle('is-low', pct <= 25);
    }
    els.playerGold.textContent = `🪙 ${p.gold}`;
    if (els.shopBtnGold) els.shopBtnGold.textContent = `🪙 ${p.gold}`;
    els.playerInterest.textContent = `+${Game.calculateInterest(p.gold)} lãi`;
    els.playerLevel.textContent = `CẤP ${p.level}`;

    if (p.level >= CONFIG.MAX_LEVEL) {
      els.playerXp.textContent = 'XP MAX';
    } else {
      els.playerXp.textContent = `XP ${p.xp}/${Game.getXpNeeded(p.level)}`;
    }

    if (p.winStreak > 0) {
      els.playerStreak.textContent = `Thắng: ${p.winStreak}`;
    } else if (p.lossStreak > 0) {
      els.playerStreak.textContent = `Thua: ${p.lossStreak}`;
    } else {
      els.playerStreak.textContent = 'Chuỗi: 0';
    }

    els.botHp.textContent = `❤ ${isPve && monster ? monster.hp : isMiniPve && miniWave ? miniWave.hp : b.hp}`;
    els.botGold.textContent = `🪙 ${b.gold}`;
    els.botLevel.textContent = `Cấp ${b.level}`;

    els.boardCapLabel.textContent = `Đội ${Game.getBoardUnitCount(p)}/${p.level}`;
  }

  function getScoutTarget() {
    const s = Game.state;
    if (!s || !Game.isEightPlayerMode() || s.phase !== 'prep' || !s.scoutingId) {
      if (s && s.scoutingId) s.scoutingId = null;
      return null;
    }
    const target = Game.getParticipantById(s.scoutingId);
    if (!target || target.isPlayer) {
      s.scoutingId = null;
      return null;
    }
    return target;
  }

  function renderStandingsPanel() {
    if (!els.standingsPanel || !els.standingsList) return;
    const s = Game.state;
    const is8p = Game.isEightPlayerMode();
    if (!is8p) {
      els.standingsPanel.classList.add('hidden');
      if (els.scoutBanner) els.scoutBanner.classList.add('hidden');
      return;
    }

    els.standingsPanel.classList.remove('hidden');
    const scoutTarget = getScoutTarget();
    if (els.scoutBanner) {
      if (scoutTarget) {
        const fInfo = scoutTarget.mainFaction && DATA.FACTIONS[scoutTarget.mainFaction];
        const fTxt = fInfo ? ` · ${fInfo.name}` : '';
        els.scoutBanner.classList.remove('hidden');
        els.scoutBannerText.textContent = `👁️ Đang xem bàn: ${scoutTarget.name} (❤ ${scoutTarget.hp} · Cấp ${scoutTarget.level}${fTxt})`;
      } else {
        els.scoutBanner.classList.add('hidden');
      }
    }

    const standings = Game.getStandings();
    const isPrep = s.phase === 'prep';
    const isPvp = !Game.isAnyPveRound(s.round);
    const playerOppId = s.player && s.player.currentOpponentId;

    els.standingsList.innerHTML = '';
    standings.forEach((entry) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'standing-item';
      if (entry.isPlayer) row.classList.add('is-player');
      if (!entry.alive) row.classList.add('is-eliminated');
      if (scoutTarget && scoutTarget.id === entry.id) row.classList.add('is-scouting');
      const isCurrentOpp = !entry.isPlayer && isPvp && entry.alive && playerOppId === entry.id;
      if (isCurrentOpp) row.classList.add('is-next-opp');

      const medalClass =
        entry.rank === 1 ? 'medal-1' : entry.rank === 2 ? 'medal-2' : entry.rank === 3 ? 'medal-3' : 'medal-other';

      const participant = Game.getParticipantById(entry.id);
      const avatarSrc = entry.isPlayer
        ? (CONFIG.UI_THEME && CONFIG.UI_THEME.playerAvatarDefault) || 'sprites/e-lan.png'
        : participant && participant.avatarUnitId
        ? `sprites/${participant.avatarUnitId}.png`
        : 'sprites/nguoi-thua-ke.png';

      const hpPct = entry.alive ? Math.max(0, Math.min(100, Math.round((entry.hp / (CONFIG.START_HP || 100)) * 100))) : 0;
      const hpBarClass = hpPct <= 25 ? 'is-low' : hpPct <= 50 ? 'is-warn' : '';
      const badgeHtml = !entry.alive
        ? '<span class="standing-tag tag-dead">ĐÃ LOẠI</span>'
        : isCurrentOpp
        ? '<span class="standing-tag tag-fight">ĐANG ĐẤU</span>'
        : '';

      row.innerHTML = `
        <span class="standing-medal ${medalClass}">${entry.rank}</span>
        <img class="standing-avatar" src="${avatarSrc}" alt="" onerror="this.style.display='none'" />
        <span class="standing-name">${entry.name}</span>
        ${badgeHtml}
        ${
          entry.alive
            ? `<span class="standing-hp-wrap"><span class="standing-hp-track"><span class="standing-hp-fill ${hpBarClass}" style="width:${hpPct}%"></span></span><span class="standing-hp">${entry.hp}</span></span>`
            : ''
        }
      `;

      row.addEventListener('click', () => {
        if (!isPrep) return;
        if (entry.isPlayer) {
          s.scoutingId = null;
        } else if (entry.alive) {
          s.scoutingId = s.scoutingId === entry.id ? null : entry.id;
          s.selected = null;
          s.selectedItemIndex = null;
        }
        renderAll();
      });

      els.standingsList.appendChild(row);
    });
  }

  // =========================================================================
  // KÉO THẢ DI CHUYỂN TƯỚNG (Brief 7 — giữ nguyên cách ấn chọn cũ làm dự phòng)
  // =========================================================================
  function isValidDropTarget(actor, src, dst) {
    if (!src || !dst) return false;
    if (
      src.zone === dst.zone &&
      src.index === dst.index &&
      src.row === dst.row &&
      src.col === dst.col
    ) {
      return false;
    }
    if (src.zone === 'bench' && dst.zone === 'board') {
      const dstUnit = Game.getUnitAt(actor, dst);
      if (!dstUnit && Game.getBoardUnitCount(actor) >= actor.level) {
        return false; // Vượt giới hạn số tướng theo cấp (chỉ đổi chỗ được ô đã có tướng)
      }
    }
    return true;
  }

  function clearDropHighlights() {
    document
      .querySelectorAll('.drop-valid, .drop-hover, .is-dragging')
      .forEach((el) => el.classList.remove('drop-valid', 'drop-hover', 'is-dragging'));
  }

  function clearTouchGhost() {
    if (touchDragState && touchDragState.ghostEl) {
      touchDragState.ghostEl.remove();
    }
    touchDragState = null;
  }

  function attachTouchDrag(el, loc, actor) {
    el.addEventListener(
      'touchstart',
      (e) => {
        if (!e.touches || e.touches.length !== 1) return;
        const t = e.touches[0];
        touchDragState = {
          src: loc,
          actor,
          el,
          startX: t.clientX,
          startY: t.clientY,
          dragging: false,
          ghostEl: null,
          lastHoverEl: null,
        };
      },
      { passive: true }
    );

    el.addEventListener(
      'touchmove',
      (e) => {
        if (!touchDragState || touchDragState.el !== el || !e.touches || !e.touches.length) return;
        const t = e.touches[0];
        const dx = t.clientX - touchDragState.startX;
        const dy = t.clientY - touchDragState.startY;
        if (!touchDragState.dragging && Math.hypot(dx, dy) > 10) {
          touchDragState.dragging = true;
          Game.state.selected = null;
          Game.state.selectedItemIndex = null;
          ItemTooltip.hide();
          el.classList.add('is-dragging');
          applyDropHighlights(actor, loc);

          const ghost = document.createElement('div');
          ghost.className = 'touch-drag-ghost';
          const inst = Game.getUnitAt(actor, loc);
          const uDef = inst ? DATA.getUnitById(inst.unitId) : null;
          ghost.textContent = uDef ? `${uDef.name} ${'★'.repeat(inst.star)}` : 'Tướng';
          document.body.appendChild(ghost);
          touchDragState.ghostEl = ghost;
        }
        if (touchDragState.dragging) {
          e.preventDefault(); // Chặn cuộn trang khi đang kéo tướng trên mobile
          if (touchDragState.ghostEl) {
            touchDragState.ghostEl.style.left = `${t.clientX}px`;
            touchDragState.ghostEl.style.top = `${t.clientY}px`;
          }
          if (touchDragState.lastHoverEl) {
            touchDragState.lastHoverEl.classList.remove('drop-hover');
            touchDragState.lastHoverEl = null;
          }
          const hit = document.elementFromPoint(t.clientX, t.clientY);
          const targetCell = hit && hit.closest('#board-player .board-cell, #bench-grid .bench-slot');
          if (targetCell) {
            const dst = targetCell.classList.contains('board-cell')
              ? { zone: 'board', row: Number(targetCell.dataset.row), col: Number(targetCell.dataset.col) }
              : { zone: 'bench', index: Number(targetCell.dataset.index) };
            if (isValidDropTarget(actor, loc, dst)) {
              targetCell.classList.add('drop-hover');
              touchDragState.lastHoverEl = targetCell;
            }
          }
        }
      },
      { passive: false }
    );

    const finishTouch = (e) => {
      if (!touchDragState || touchDragState.el !== el) return;
      const wasDragging = touchDragState.dragging;
      const src = touchDragState.src;
      const t = e.changedTouches && e.changedTouches[0];
      clearTouchGhost();
      clearDropHighlights();

      if (wasDragging && t) {
        const hit = document.elementFromPoint(t.clientX, t.clientY);
        const targetCell = hit && hit.closest('#board-player .board-cell, #bench-grid .bench-slot');
        if (targetCell) {
          const dst = targetCell.classList.contains('board-cell')
            ? { zone: 'board', row: Number(targetCell.dataset.row), col: Number(targetCell.dataset.col) }
            : { zone: 'bench', index: Number(targetCell.dataset.index) };
          if (isValidDropTarget(actor, src, dst)) {
            const res = Game.moveOrSwapUnit(actor, src, dst);
            if (res.ok) Sfx.play('place');
            if (res.message || !res.ok) showLog(res.message || Game.state.lastLog, !res.ok);
            renderAll();
          }
        }
      }
    };

    el.addEventListener('touchend', finishTouch);
    el.addEventListener('touchcancel', () => {
      clearTouchGhost();
      clearDropHighlights();
    });
  }

  function applyDropHighlights(actor, src) {
    clearDropHighlights();
    if (!src) return;
    document.querySelectorAll('#board-player .board-cell').forEach((cell) => {
      const r = Number(cell.dataset.row);
      const c = Number(cell.dataset.col);
      if (isValidDropTarget(actor, src, { zone: 'board', row: r, col: c })) {
        cell.classList.add('drop-valid');
      }
    });
    document.querySelectorAll('#bench-grid .bench-slot').forEach((slot) => {
      const idx = Number(slot.dataset.index);
      if (isValidDropTarget(actor, src, { zone: 'bench', index: idx })) {
        slot.classList.add('drop-valid');
      }
    });
  }

  function renderBoards() {
    const s = Game.state;
    const scoutTarget = getScoutTarget();
    const viewActor = scoutTarget || s.player;
    const isScouting = Boolean(scoutTarget);
    const p = s.player;
    const isPrep = s.phase === 'prep';
    const isPve = Game.isPveRound(s.round);
    const isMiniPve = Game.isMiniPveRound(s.round);
    const monster = isPve ? DATA.getPveMonsterByRound(s.round) : null;
    const miniWave = isMiniPve ? DATA.getPveMiniWaveByRound(s.round) : null;
    const hasSelected = !isScouting && Boolean(s.selected);
    const hasSelectedItem = !isScouting && s.selectedItemIndex != null;

    if (isScouting) {
      els.enemyBoardLabel.textContent = `👁️ Đang xem sân của ${scoutTarget.name} (chỉ xem)`;
      els.boardCapLabel.textContent = `Sân địch: ${Game.getBoardUnitCount(scoutTarget)} / ${scoutTarget.level}`;
    }

    els.boardEnemy.innerHTML = '';
    els.boardPlayer.innerHTML = '';

    for (let r = 0; r < CONFIG.BOARD_ROWS_PER_SIDE; r++) {
      for (let c = 0; c < CONFIG.BOARD_COLS; c++) {
        // Ô địch (trên): khi scouting hoặc ở LUYỆN TẬP thì để trống; bình thường hiện quái PvE
        const enemyCell = document.createElement('div');
        enemyCell.className = 'board-cell';
        if (!inPracticeMode && !isScouting && isPve && monster) {
          if (monster.sizeCells === 3 && r >= 0 && r <= 2 && c >= 3 && c <= 5) {
            enemyCell.classList.add('is-boss-3x3-cell');
            if (r === 0 && c === 3) {
              enemyCell.appendChild(createPveMonsterTokenEl(monster, { sizeCells: 3 }));
            }
          } else if (monster.sizeCells === 2 && (r === 1 || r === 2) && (c === 3 || c === 4)) {
            enemyCell.classList.add('is-boss-2x2-cell');
            if (r === 1 && c === 3) {
              enemyCell.appendChild(createPveMonsterTokenEl(monster, { sizeCells: 2 }));
            }
          } else if ((monster.sizeCells || 1) === 1 && r === 2 && c === 4) {
            enemyCell.appendChild(createPveMonsterTokenEl(monster));
          }
        } else if (!inPracticeMode && !isScouting && isMiniPve && miniWave && r === 2 && (c === 2 || c === 4 || c === 6)) {
          enemyCell.appendChild(createPveMonsterTokenEl(miniWave));
        }
        els.boardEnemy.appendChild(enemyCell);

        // Ô bàn cờ dưới (của mình, hoặc của bên đang xem đội hình)
        const playerCell = document.createElement('div');
        playerCell.className = 'board-cell';
        playerCell.dataset.row = String(r);
        playerCell.dataset.col = String(c);
        if (isScouting) playerCell.classList.add('is-scout-readonly');
        const playerInst = inPracticeMode ? null : viewActor.board[r][c];
        const isSelected =
          !isScouting &&
          s.selected &&
          s.selected.zone === 'board' &&
          s.selected.row === r &&
          s.selected.col === c;

        if (isSelected) playerCell.classList.add('is-selected');
        if (!isScouting && isPrep && ((hasSelected && !isSelected) || (hasSelectedItem && playerInst))) {
          playerCell.classList.add('can-place');
        }

        if (playerInst) {
          playerCell.appendChild(createUnitTokenEl(playerInst));
        }

        // Kéo thả tướng trên bàn cờ (chỉ ở giai đoạn chuẩn bị & không phải scouting)
        if (isPrep && !isScouting) {
          const cellLoc = { zone: 'board', row: r, col: c };
          if (playerInst) {
            playerCell.draggable = true;
            attachTouchDrag(playerCell, cellLoc, p);
            playerCell.addEventListener('dragstart', (e) => {
              dragSource = cellLoc;
              s.selected = null;
              s.selectedItemIndex = null;
              if (e.dataTransfer) {
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', JSON.stringify(cellLoc));
              }
              playerCell.classList.add('is-dragging');
              applyDropHighlights(p, cellLoc);
            });
            playerCell.addEventListener('dragend', () => {
              dragSource = null;
              clearDropHighlights();
            });
          }

          playerCell.addEventListener('dragover', (e) => {
            if (!dragSource) return;
            if (isValidDropTarget(p, dragSource, cellLoc)) {
              e.preventDefault();
              if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
              playerCell.classList.add('drop-hover');
            }
          });
          playerCell.addEventListener('dragleave', () => {
            playerCell.classList.remove('drop-hover');
          });
          playerCell.addEventListener('drop', (e) => {
            e.preventDefault();
            playerCell.classList.remove('drop-hover');
            if (!dragSource) return;
            const src = dragSource;
            dragSource = null;
            clearDropHighlights();
            const res = Game.moveOrSwapUnit(p, src, cellLoc);
            if (res.ok) Sfx.play('place');
            if (res.message || !res.ok) showLog(res.message || s.lastLog, !res.ok);
            renderAll();
          });
        }

        playerCell.addEventListener('click', () => {
          if (!isPrep || isScouting) return;
          const targetLoc = { zone: 'board', row: r, col: c };
          if (s.selectedItemIndex != null) {
            if (playerInst) {
              const res = Game.equipItem(p, s.selectedItemIndex, targetLoc);
              if (res.ok) Sfx.play('loot');
              showLog(res.message, !res.ok);
              renderAll();
              return;
            }
            s.selectedItemIndex = null;
          }
          if (s.selected) {
            if (isSelected) {
              s.selected = null;
              renderAll();
              return;
            }
            const res = Game.moveOrSwapUnit(p, s.selected, targetLoc);
            if (res.ok) Sfx.play('place');
            showLog(res.message || s.lastLog, !res.ok);
            renderAll();
          } else if (playerInst) {
            s.selected = targetLoc;
            renderAll();
          }
        });

        els.boardPlayer.appendChild(playerCell);
      }
    }
  }

  function renderBench() {
    const s = Game.state;
    const scoutTarget = getScoutTarget();
    const viewActor = scoutTarget || s.player;
    const isScouting = Boolean(scoutTarget);
    const p = s.player;
    const isPrep = s.phase === 'prep';

    els.benchCount.textContent = isScouting
      ? `Hàng chờ địch: ${Game.getBenchUnitCount(viewActor)} / ${CONFIG.BENCH_SLOTS}`
      : `${Game.getBenchUnitCount(p)} / ${CONFIG.BENCH_SLOTS}`;
    els.benchGrid.innerHTML = '';

    for (let i = 0; i < CONFIG.BENCH_SLOTS; i++) {
      const inst = viewActor.bench[i];
      const slotEl = document.createElement('button');
      slotEl.type = 'button';
      slotEl.className = 'bench-slot';
      slotEl.dataset.index = String(i);
      if (isScouting) slotEl.classList.add('is-scout-readonly');

      const isSelected = !isScouting && s.selected && s.selected.zone === 'bench' && s.selected.index === i;
      if (isSelected) slotEl.classList.add('is-selected');

      if (inst) {
        const uDef = DATA.getUnitById(inst.unitId);
        const fDef = uDef ? DATA.getFactionById(uDef.faction) : null;
        slotEl.classList.add('has-unit', `cost-${uDef ? uDef.cost : 1}`);
        if (fDef) slotEl.style.setProperty('--fac-color', fDef.color);
        slotEl.appendChild(createUnitTokenEl(inst));
      }

      // Kéo thả tướng từ/xuống hàng chờ (chỉ ở giai đoạn chuẩn bị & không phải scouting)
      if (isPrep && !isScouting) {
        const slotLoc = { zone: 'bench', index: i };
        if (inst) {
          slotEl.draggable = true;
          attachTouchDrag(slotEl, slotLoc, p);
          slotEl.addEventListener('dragstart', (e) => {
            dragSource = slotLoc;
            s.selected = null;
            s.selectedItemIndex = null;
            if (e.dataTransfer) {
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData('text/plain', JSON.stringify(slotLoc));
            }
            slotEl.classList.add('is-dragging');
            applyDropHighlights(p, slotLoc);
          });
          slotEl.addEventListener('dragend', () => {
            dragSource = null;
            clearDropHighlights();
          });
        }

        slotEl.addEventListener('dragover', (e) => {
          if (!dragSource) return;
          if (isValidDropTarget(p, dragSource, slotLoc)) {
            e.preventDefault();
            if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
            slotEl.classList.add('drop-hover');
          }
        });
        slotEl.addEventListener('dragleave', () => {
          slotEl.classList.remove('drop-hover');
        });
        slotEl.addEventListener('drop', (e) => {
          e.preventDefault();
          slotEl.classList.remove('drop-hover');
          if (!dragSource) return;
          const src = dragSource;
          dragSource = null;
          clearDropHighlights();
          const res = Game.moveOrSwapUnit(p, src, slotLoc);
          if (res.ok) Sfx.play('place');
          if (res.message || !res.ok) showLog(res.message || s.lastLog, !res.ok);
          renderAll();
        });
      }

      slotEl.addEventListener('click', () => {
        if (isScouting) return;
        const targetLoc = { zone: 'bench', index: i };
        if (isPrep && s.selectedItemIndex != null) {
          if (inst) {
            const res = Game.equipItem(p, s.selectedItemIndex, targetLoc);
            if (res.ok) Sfx.play('loot');
            showLog(res.message, !res.ok);
            renderAll();
            return;
          }
          s.selectedItemIndex = null;
        }
        if (s.selected) {
          if (isSelected) {
            s.selected = null;
            renderAll();
            return;
          }
          if (isPrep) {
            const res = Game.moveOrSwapUnit(p, s.selected, targetLoc);
            if (res.ok) Sfx.play('place');
            showLog(res.message || s.lastLog, !res.ok);
            renderAll();
          } else {
            s.selected = inst ? targetLoc : null;
            renderAll();
          }
        } else if (inst) {
          s.selected = targetLoc;
          renderAll();
        }
      });

      els.benchGrid.appendChild(slotEl);
    }
  }

  function renderInventory() {
    const s = Game.state;
    const inv = s.player.inventory || [];
    const isPrep = s.phase === 'prep';

    els.inventoryCount.textContent = `${inv.length} MÓN`;
    els.inventoryGrid.innerHTML = '';

    // Luôn hiển thị ít nhất 10 ô (5×2) làm khung chuẩn game; vượt 10 món tự mở rộng và cuộn dọc (không giới hạn!)
    const totalSlots = Math.max(10, Math.ceil(inv.length / 5) * 5);
    for (let idx = 0; idx < totalSlots; idx++) {
      const itemId = inv[idx];
      if (!itemId) {
        const emptySlot = document.createElement('div');
        emptySlot.className = 'inv-slot is-empty';
        els.inventoryGrid.appendChild(emptySlot);
        continue;
      }
      const it = DATA.getItemById(itemId);
      if (!it) continue;
      const slot = document.createElement('button');
      slot.type = 'button';
      slot.className = `inv-slot item-chip type-${it.type}`;
      if (s.selectedItemIndex === idx) slot.classList.add('is-selected');
      slot.appendChild(createItemIconEl(itemId, 'size-md'));
      slot.title = `${it.name} (${it.statsText})`;
      ItemTooltip.bindElement(slot, itemId);

      slot.addEventListener('click', () => {
        if (!isPrep) {
          showLog('Chỉ được gắn/tháo trang bị ngoài trận (giai đoạn chuẩn bị).', true);
          return;
        }
        if (s.selectedItemIndex === idx) {
          s.selectedItemIndex = null;
        } else {
          s.selectedItemIndex = idx;
          s.selected = null;
        }
        renderAll();
      });

      els.inventoryGrid.appendChild(slot);
    }

    // Hiện nút "Chỉnh hệ đồ phe" nếu đang chọn 1 trang bị phe còn trong kho (Fix 2 Mục 3)
    if (els.invFactionBar) {
      const selIt =
        isPrep && s.selectedItemIndex != null && inv[s.selectedItemIndex]
          ? DATA.getItemById(inv[s.selectedItemIndex])
          : null;
      els.invFactionBar.classList.toggle('hidden', !(selIt && selIt.type === 'faction'));
    }
  }

  function renderInspector() {
    const s = Game.state;
    const isPrep = s.phase === 'prep';

    // Nếu đang chọn 1 trang bị trong kho đồ -> hiện chi tiết trang bị
    if (s.selectedItemIndex != null && s.player.inventory[s.selectedItemIndex]) {
      const it = DATA.getItemById(s.player.inventory[s.selectedItemIndex]);
      if (it) {
        const typeLabel =
          it.type === 'component'
            ? 'Linh kiện'
            : it.type === 'combined'
            ? 'Món ghép'
            : `Đồ phe ${DATA.getFactionById(it.faction).name}`;
        els.unitInspector.classList.remove('hidden');
        els.unitInspector.innerHTML = `
          <div class="inspector-head">
            <span class="inspector-name" id="inspector-item-title" style="display:inline-flex;align-items:center;gap:6px;"></span>
            <div class="inspector-tags">
              <span class="tag">${typeLabel}</span>
              <span class="tag" style="color:#fde047">Bấm vào tướng để gắn / ghép</span>
            </div>
          </div>
          <div class="inspector-stats"><span>Chỉ số: <b>${it.statsText}</b></span></div>
          <div class="inspector-skill"><b>${it.passiveName}:</b> ${it.passiveDesc}</div>
        `;
        const titleSlot = els.unitInspector.querySelector('#inspector-item-title');
        if (titleSlot) {
          titleSlot.appendChild(createItemIconEl(it.id, 'size-md'));
          const sp = document.createElement('span');
          sp.textContent = it.name;
          titleSlot.appendChild(sp);
        }
        return;
      }
    }

    const inst = Game.getSelectedInstance();
    if (!inst) {
      els.unitInspector.classList.add('hidden');
      els.unitInspector.innerHTML = '';
      return;
    }

    const unit = DATA.getUnitById(inst.unitId);
    const faction = DATA.getFactionById(unit.faction);
    const cls = DATA.getClassById(unit.classId);
    const stats = DATA.getUnitStats(unit.id, inst.star);
    const poolLeft = Game.state.pool[unit.id] || 0;
    const items = inst.items || [];

    els.unitInspector.classList.remove('hidden');
    els.unitInspector.innerHTML = `
      <div class="inspector-head">
        <div class="inspector-portrait" id="inspector-unit-portrait" style="--fac-color:${faction.color}"></div>
        <div class="inspector-title-col">
          <span class="inspector-name">${unit.name} (${inst.star}★)</span>
          <div class="inspector-tags">
            <span class="tag" style="color:${faction.color}">${faction.name}</span>
            <span class="tag">${cls.name}</span>
            <span class="tag" style="color:#fbbf24">${unit.cost} vàng</span>
            <span class="tag">Bể còn: ${poolLeft}</span>
            <span class="tag">Đồ: ${items.length}/${CONFIG.MAX_ITEMS_PER_UNIT}</span>
          </div>
        </div>
      </div>
      <div class="inspector-stats">
        <span>HP: <b>${stats.hp}</b></span>
        <span>Công: <b>${stats.atk}</b></span>
        <span>Giáp: <b>${stats.armor}</b></span>
        <span>Tốc: <b>${stats.atkSpeed}/s</b></span>
        <span>Tầm: <b>${stats.range}</b></span>
        <span>Mana: <b>${stats.manaMax}</b></span>
      </div>
      <div class="inspector-skill"><b>${unit.skillName}:</b> ${unit.skillDesc}</div>
      ${unit.passiveDesc ? `<div class="inspector-passive"><b>Nội tại:</b> ${unit.passiveDesc}</div>` : ''}
    `;
    const portraitSlot = els.unitInspector.querySelector('#inspector-unit-portrait');
    if (portraitSlot) {
      createSpriteOrPlaceholder(unit, portraitSlot);
    }

    if (items.length > 0) {
      const itemsWrap = document.createElement('div');
      itemsWrap.className = 'inspector-items';

      items.forEach((itId, slotIdx) => {
        const it = DATA.getItemById(itId);
        if (!it) return;
        const row = document.createElement('div');
        row.className = `inspector-item-row type-${it.type}`;

        let stateHtml = '';
        if (it.type === 'faction') {
          const active = it.faction === unit.faction;
          stateHtml = active
            ? ' <span class="passive-state-active">[Nội tại: ĐÃ KÍCH HOẠT]</span>'
            : ' <span class="passive-state-inactive">[Nội tại: Chưa kích hoạt (khác phe)]</span>';
        }

        const info = document.createElement('div');
        info.style.display = 'flex';
        info.style.alignItems = 'center';
        info.style.gap = '6px';
        info.appendChild(createItemIconEl(it.id, 'size-sm'));
        const textWrap = document.createElement('span');
        textWrap.innerHTML = `<b>${it.name}</b> (${it.statsText}) — <i>${it.passiveName}:</i> ${it.passiveDesc}${stateHtml}`;
        info.appendChild(textWrap);
        row.appendChild(info);

        if (isPrep) {
          const btnUnequip = document.createElement('button');
          btnUnequip.type = 'button';
          btnUnequip.className = 'btn-util';
          btnUnequip.textContent = 'Tháo';
          btnUnequip.addEventListener('click', () => {
            const res = Game.unequipItem(s.player, s.selected, slotIdx);
            showLog(res.message, !res.ok);
            renderAll();
          });
          row.appendChild(btnUnequip);
        }

        itemsWrap.appendChild(row);
      });

      els.unitInspector.appendChild(itemsWrap);
    }
  }

  function renderControls() {
    const s = Game.state;
    const p = s.player;
    const isBattle = s.phase === 'battle';
    const isOver = s.phase === 'gameover';
    const selectedInst = Game.getSelectedInstance();

    els.btnReroll.disabled = isOver || p.gold < CONFIG.REROLL_COST;
    els.btnBuyXp.disabled = isOver || p.level >= CONFIG.MAX_LEVEL || p.gold < CONFIG.BUY_XP_COST;
    els.btnFight.disabled = isBattle || isOver || Boolean(s.pendingItemPick);
    els.btnFight.textContent = isBattle ? '⚔ ĐANG ĐẤU...' : s.pendingItemPick ? '🎁 CHỌN ĐỒ...' : '⚔ ĐẤU';

    if (els.btnPause) {
      els.btnPause.disabled = !isBattle;
      els.btnPause.textContent = Battle.paused ? '▶' : '⏸';
      els.btnPause.title = Battle.paused ? 'Tiếp tục trận' : 'Tạm dừng trận';
      els.btnPause.classList.toggle('is-active', isBattle && Battle.paused);
    }
    if (els.btnSkip) {
      els.btnSkip.disabled = !isBattle;
    }
    if (els.speedBtns && Settings) {
      const curSpd = Settings.getState().battleSpeed;
      els.speedBtns.forEach((btn) => {
        btn.classList.toggle('is-active', Number(btn.dataset.speed) === curSpd);
      });
    }
    if (els.chkFloatText && Settings) {
      els.chkFloatText.checked = Settings.getState().showFloatText;
    }

    if (!isOver && selectedInst && !(isBattle && s.selected && s.selected.zone === 'board')) {
      const refund = Game.getSellValue(selectedInst);
      els.btnSell.disabled = false;
      els.btnSell.innerHTML = `Bán <span class="btn-cost">+${refund}v</span>`;
    } else {
      els.btnSell.disabled = true;
      els.btnSell.textContent = 'Bán';
    }
  }

  function renderShop() {
    const p = Game.state.player;
    const odds = CONFIG.SHOP_ODDS_BY_LEVEL[p.level] || CONFIG.SHOP_ODDS_BY_LEVEL[CONFIG.START_LEVEL];
    els.shopOdds.textContent = `Cấp ${p.level} — 1 vàng: ${odds[0]}% · 2 vàng: ${odds[1]}% · 3 vàng: ${odds[2]}% · 4 vàng: ${odds[3]}%`;
    if (els.shopFactionBadge) {
      const pf = p.preferredFaction && DATA.FACTIONS[p.preferredFaction];
      els.shopFactionBadge.textContent = pf ? `Phe đang chơi: ${pf.name}` : 'Phe đang chơi: Ngẫu nhiên';
      els.shopFactionBadge.style.color = pf ? pf.color : '#94a3b8';
    }

    const isLocked = Boolean(p.shopLocked);
    if (els.shopSection) els.shopSection.classList.toggle('is-locked', isLocked);
    if (els.btnLockShop) {
      els.btnLockShop.textContent = isLocked ? '🔒 Mở khoá' : '🔓 Khoá shop';
      els.btnLockShop.classList.toggle('is-locked', isLocked);
    }
    if (els.shopLockBadge) {
      els.shopLockBadge.classList.toggle('hidden', !isLocked);
    }

    els.shopGrid.innerHTML = '';

    p.shop.forEach((slot, idx) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'shop-card';

      if (!slot) {
        card.classList.add('is-empty');
        card.disabled = true;
        card.textContent = 'Hết bể';
        els.shopGrid.appendChild(card);
        return;
      }

      if (slot.bought) {
        card.classList.add('is-bought');
        card.disabled = true;
        card.textContent = 'Đã mua';
        els.shopGrid.appendChild(card);
        return;
      }

      const unit = DATA.getUnitById(slot.unitId);
      const faction = DATA.getFactionById(unit.faction);
      const cls = DATA.getClassById(unit.classId);
      const poolLeft = Game.state.pool[unit.id] || 0;

      card.classList.add(`cost-${unit.cost}`);
      if (faction) card.style.setProperty('--fac-color', faction.color);
      if (p.gold < unit.cost) card.classList.add('cannot-afford');

      const avatar = document.createElement('div');
      avatar.className = 'shop-avatar';
      createSpriteOrPlaceholder(unit, avatar);

      // Hiện nhãn gợi ý trực quan nếu mua thẻ này sẽ gộp sao (2★ hoặc 3★)
      const ownedList = Game.getAllOwnedUnits(p).filter((x) => x.inst.unitId === unit.id);
      const count1 = ownedList.filter((x) => x.inst.star === 1).length;
      const count2 = ownedList.filter((x) => x.inst.star === 2).length;
      if (count1 >= 2) {
        card.classList.add('can-merge');
        const badge = document.createElement('span');
        badge.className = 'shop-merge-badge';
        badge.textContent = count2 >= 2 ? 'GỘP 3★' : 'GỘP 2★';
        avatar.appendChild(badge);
      }

      const nameEl = document.createElement('div');
      nameEl.className = 'shop-card-name';
      nameEl.textContent = unit.name;

      const metaEl = document.createElement('div');
      metaEl.className = 'shop-card-meta';
      metaEl.innerHTML = `<span style="color:${faction.color}">${faction.name}</span> · ${cls.name}`;

      const footerEl = document.createElement('div');
      footerEl.className = 'shop-card-footer';
      footerEl.innerHTML = `<span class="shop-pool-left">×${poolLeft}</span><span class="shop-price coin-chip">🪙 ${unit.cost}</span>`;

      card.appendChild(avatar);
      card.appendChild(nameEl);
      card.appendChild(metaEl);
      card.appendChild(footerEl);

      card.addEventListener('click', () => {
        const res = Game.buyFromShop(p, idx);
        if (res.ok) {
          if (res.mergedStar >= 3) Sfx.play('merge3');
          else if (res.mergedStar === 2) Sfx.play('merge2');
          else Sfx.play('buy');
        }
        showLog(res.message, !res.ok);
        renderAll();
      });

      els.shopGrid.appendChild(card);
    });
  }

  // =========================================================================
  // HIỂN THỊ TRẬN ĐẤU THỜI GIAN THỰC (60FPS)
  // =========================================================================
  function createCombatUnitDom(u) {
    const wrap = document.createElement('div');
    const sizeCls = u.sizeCells >= 3 ? ' is-size-3x3' : u.sizeCells === 2 ? ' is-size-2x2' : '';
    wrap.className = `combat-unit team-${u.team}${sizeCls}`;

    const bars = document.createElement('div');
    bars.className = 'combat-bars';
    bars.innerHTML = `
      <div class="bar-track">
        <div class="bar-hp-fill" style="width:100%"></div>
        <div class="bar-shield-fill" style="width:0%"></div>
      </div>
      ${
        u.isPveMonster || u.isTurret
          ? ''
          : '<div class="bar-track mana-track"><div class="bar-mana-fill" style="width:0%"></div></div>'
      }
    `;

    let token = document.createElement('div');
    if (u.isPveMonster) {
      token = createPveMonsterTokenEl(
        { id: u.unitId, name: u.name, isBoss: u.isBoss, sizeCells: u.sizeCells },
        { isCombat: true, sizeCells: u.sizeCells }
      );
    } else if (u.isTurret) {
      token.className = 'combat-token';
      token.style.background = 'rgba(56, 189, 248, 0.25)';
      token.innerHTML = '<span class="unit-placeholder-name">Tháp Pháo</span>';
    } else {
      const unitDef = DATA.getUnitById(u.unitId);
      token.className = `combat-token star-${u.star}`;
      createSpriteOrPlaceholder(unitDef, token);
      if (u.items && u.items.length > 0) {
        const itemsRow = document.createElement('div');
        itemsRow.className = 'unit-items-row';
        u.items.forEach((id) => itemsRow.appendChild(createItemIconEl(id, 'size-xs')));
        token.appendChild(itemsRow);
      }
    }

    const statusTag = document.createElement('div');
    statusTag.className = 'combat-status-tag';
    token.appendChild(statusTag);

    wrap.appendChild(bars);
    wrap.appendChild(token);
    els.battleUnits.appendChild(wrap);

    const ref = {
      wrap,
      hpFill: bars.querySelector('.bar-hp-fill'),
      shieldFill: bars.querySelector('.bar-shield-fill'),
      manaFill: bars.querySelector('.bar-mana-fill'),
      statusTag,
    };
    battleUnitEls[u.uid] = ref;
    return ref;
  }

  function setupBattleDom(bState) {
    battleUnitEls = {};
    els.battleUnits.innerHTML = '';
    els.battleFloats.innerHTML = '';
    els.battleSvg.innerHTML = '';
    els.battleBanner.classList.add('hidden');
    els.battleBanner.className = 'battle-banner hidden';

    els.boardStage.classList.add('in-battle');
    els.battleLayer.classList.remove('hidden');
    els.battleTimer.classList.remove('hidden');

    bState.units.forEach((u) => createCombatUnitDom(u));
  }

  // Phân loại & vẽ hiệu ứng chiêu cuối riêng cho từng loài trong 68 tướng (Brief 10 Mục 4)
  function getUnitUltVisualStyle(unitId, classId, faction) {
    const id = unitId || '';
    let hash = 0;
    for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) % 997;

    // Xác định loại hiệu ứng theo tính chất chiêu / nghề
    let kind = 'aoe-nova';
    if (classId === 'ho-phap' || classId === 'thuan-ve') kind = 'heal-shield';
    else if (classId === 'anh-sat') kind = 'single-bolt';
    else if (classId === 'than-xa') kind = 'beam-pierce';
    else if (classId === 'phong-an') kind = 'cc-chains';
    else if (classId === 'hoa-linh') kind = 'summon-rune';
    else if (classId === 'thuat-si') kind = hash % 2 === 0 ? 'sky-pillar' : 'aoe-nova';
    else if (classId === 'dau-tuong') kind = hash % 2 === 0 ? 'aoe-nova' : 'single-bolt';

    // Màu phụ riêng theo từng loài để 68 tướng phân biệt rõ rệt
    const accents = ['#f8fafc', '#fde047', '#38bdf8', '#f472b6', '#4ade80', '#fb923c', '#c084fc', '#2dd4bf'];
    const accent = accents[hash % accents.length];
    const rays = 4 + (hash % 5); // 4..8 tia/cánh
    const rotDeg = (hash * 17) % 90;
    return { kind, accent, rays, rotDeg, hash };
  }

  function renderUltEffectSvg(ef, prog, opacity, isMobileLite) {
    const cx = (ef.x + 0.5) * 100;
    const cy = (ef.y + 0.5) * 100;
    const tx = (ef.x2 + 0.5) * 100;
    const ty = (ef.y2 + 0.5) * 100;
    const scale = ef.isFourCost ? 1.48 : 1.0;
    const r = (52 + prog * 82) * scale;
    const col = ef.color || '#fde047';

    // Hiệu ứng riêng cho Chiến Cơ Thiên Dương (Oanh Tạc Tên Lửa — Brief 11 Mục 2.2)
    if (ef.unitId === 'co-cu') {
      let out = '';
      const offsets = [-26, 0, 26];
      const flyProg = Math.min(1, prog * 1.65);
      offsets.forEach((ox) => {
        const mx = cx + ox * 0.5 + (tx + ox - (cx + ox * 0.5)) * flyProg;
        const my = cy + (ty - cy) * flyProg;
        const tailX = cx + ox * 0.5 + (tx + ox - (cx + ox * 0.5)) * Math.max(0, flyProg - 0.35);
        const tailY = cy + (ty - cy) * Math.max(0, flyProg - 0.35);
        out += `<line x1="${tailX}" y1="${tailY}" x2="${mx}" y2="${my}" stroke="#38bdf8" stroke-width="6" stroke-linecap="round" opacity="${opacity}" />`;
        out += `<circle cx="${mx}" cy="${my}" r="7" fill="#fef08a" stroke="#fb923c" stroke-width="3" opacity="${opacity}" />`;
      });
      if (prog > 0.35) {
        const expR = 45 + (prog - 0.35) * 190;
        out += `<circle cx="${tx}" cy="${ty}" r="${expR}" fill="rgba(251,146,60,0.34)" stroke="#fb923c" stroke-width="7" opacity="${opacity}" />`;
        out += `<circle cx="${tx}" cy="${ty}" r="${expR * 0.6}" fill="rgba(56,189,248,0.28)" stroke="#7dd3fc" stroke-width="4" opacity="${opacity}" />`;
      }
      return out;
    }

    const st = getUnitUltVisualStyle(ef.unitId, ef.classId, ef.faction);
    let out = '';

    // Hào quang nền riêng cho tướng 4 vàng
    if (ef.isFourCost) {
      out += `<circle cx="${cx}" cy="${cy}" r="${r * 1.15}" fill="${col}" fill-opacity="${opacity * 0.22}" stroke="#fef08a" stroke-width="7" opacity="${opacity}" />`;
    }

    switch (st.kind) {
      case 'single-bolt': {
        const px = cx + (tx - cx) * Math.min(1, prog * 1.5);
        const py = cy + (ty - cy) * Math.min(1, prog * 1.5);
        out += `<line x1="${cx}" y1="${cy}" x2="${px}" y2="${py}" stroke="${col}" stroke-width="${12 * scale}" stroke-linecap="round" opacity="${opacity}" />`;
        out += `<circle cx="${px}" cy="${py}" r="${18 * scale}" fill="${st.accent}" stroke="${col}" stroke-width="5" opacity="${opacity}" />`;
        out += `<circle cx="${tx}" cy="${ty}" r="${r * 0.55}" fill="none" stroke="${st.accent}" stroke-width="5" stroke-dasharray="10 6" opacity="${opacity}" />`;
        break;
      }
      case 'beam-pierce': {
        out += `<line x1="${cx}" y1="${cy}" x2="${tx}" y2="${ty}" stroke="${col}" stroke-width="${16 * scale}" stroke-linecap="round" opacity="${opacity * 0.65}" />`;
        out += `<line x1="${cx}" y1="${cy}" x2="${tx}" y2="${ty}" stroke="${st.accent}" stroke-width="${6 * scale}" stroke-linecap="round" opacity="${opacity}" />`;
        out += `<circle cx="${tx}" cy="${ty}" r="${r * 0.65}" fill="${col}" fill-opacity="${opacity * 0.28}" stroke="${st.accent}" stroke-width="4" opacity="${opacity}" />`;
        break;
      }
      case 'heal-shield': {
        const healCol = ef.classId === 'ho-phap' ? '#4ade80' : '#facc15';
        out += `<circle cx="${cx}" cy="${cy}" r="${r * 0.9}" fill="${healCol}" fill-opacity="${opacity * 0.22}" stroke="${healCol}" stroke-width="${6 * scale}" opacity="${opacity}" />`;
        out += `<circle cx="${cx}" cy="${cy}" r="${r * 0.55}" fill="none" stroke="${col}" stroke-width="4" stroke-dasharray="14 6" opacity="${opacity}" />`;
        break;
      }
      case 'cc-chains': {
        out += `<line x1="${cx}" y1="${cy}" x2="${tx}" y2="${ty}" stroke="${st.accent}" stroke-width="6" stroke-dasharray="12 8" opacity="${opacity}" />`;
        const d = r * 0.72;
        out += `<polygon points="${tx},${ty - d} ${tx + d},${ty} ${tx},${ty + d} ${tx - d},${ty}" fill="${col}" fill-opacity="${opacity * 0.25}" stroke="${st.accent}" stroke-width="${5 * scale}" opacity="${opacity}" />`;
        break;
      }
      case 'summon-rune': {
        out += `<circle cx="${cx}" cy="${cy}" r="${r * 0.95}" fill="${col}" fill-opacity="${opacity * 0.24}" stroke="${st.accent}" stroke-width="${6 * scale}" stroke-dasharray="18 8" opacity="${opacity}" />`;
        out += `<polygon points="${cx},${cy - r * 0.7} ${cx + r * 0.65},${cy + r * 0.45} ${cx - r * 0.65},${cy + r * 0.45}" fill="none" stroke="${col}" stroke-width="5" opacity="${opacity}" />`;
        break;
      }
      case 'sky-pillar': {
        const pw = 56 * scale;
        out += `<rect x="${tx - pw / 2}" y="${Math.max(0, ty - 200)}" width="${pw}" height="220" rx="22" fill="${col}" fill-opacity="${opacity * 0.35}" stroke="${st.accent}" stroke-width="5" opacity="${opacity}" />`;
        out += `<circle cx="${tx}" cy="${ty}" r="${r * 0.95}" fill="${col}" fill-opacity="${opacity * 0.25}" stroke="${col}" stroke-width="6" opacity="${opacity}" />`;
        break;
      }
      case 'aoe-nova':
      default: {
        out += `<circle cx="${tx}" cy="${ty}" r="${r}" fill="${col}" fill-opacity="${opacity * 0.26}" stroke="${col}" stroke-width="${6 * scale}" opacity="${opacity}" />`;
        if (!isMobileLite) {
          for (let k = 0; k < st.rays; k++) {
            const ang = ((k * (360 / st.rays) + st.rotDeg) * Math.PI) / 180;
            const rx = tx + Math.cos(ang) * r * 0.95;
            const ry = ty + Math.sin(ang) * r * 0.95;
            out += `<line x1="${tx}" y1="${ty}" x2="${rx}" y2="${ry}" stroke="${st.accent}" stroke-width="4" opacity="${opacity * 0.85}" />`;
          }
        }
        break;
      }
    }
    return out;
  }

  function renderBattleFrame(bState) {
    const now = bState.elapsed;
    const remain = Math.max(0, bState.duration - now);
    els.battleTimer.textContent = `${remain.toFixed(1)}s`;

    // 1. Cập nhật vị trí & thanh HP/Shield/Mana của từng tướng (tự tạo DOM nếu sinh thêm như Slime Nhỏ)
    bState.units.forEach((u) => {
      let ref = battleUnitEls[u.uid];
      if (!ref) ref = createCombatUnitDom(u);

      const leftPct = ((u.x + 0.5) / CONFIG.BOARD_COLS) * 100;
      const topPct = ((u.y + 0.5) / (CONFIG.BOARD_ROWS_PER_SIDE * 2)) * 100;
      const scale =
        u.sizeCells >= 2
          ? 1.0
          : u.isPveMonster
          ? u.isBoss
            ? 1.2
            : String(u.unitId || '').endsWith('-nho')
            ? 0.76
            : 1.0
          : CONFIG.STAR_DISPLAY_SCALE[u.star] || 1;

      ref.wrap.style.left = `${leftPct}%`;
      ref.wrap.style.top = `${topPct}%`;
      ref.wrap.style.transform = `translate(-50%, -50%) scale(${scale})`;

      ref.wrap.classList.toggle('is-dead', !u.alive);
      ref.wrap.classList.toggle(
        'is-stealthed',
        u.alive && (Battle.isStealthed(u, now) || u.ghostStealthUntil > now)
      );
      ref.wrap.classList.toggle('is-petrified', u.alive && Battle.isPetrified(u, now));
      ref.wrap.classList.toggle('is-attacking', u.alive && now - u.lastAttackAnimAt < 0.14);
      ref.wrap.classList.toggle('is-casting', u.alive && now - u.lastCastAnimAt < 0.45);

      const hpPct = Math.max(0, Math.min(100, (u.hp / u.maxHp) * 100));
      const shield = Battle.getTotalShield(u, now);
      const shieldPct = Math.max(0, Math.min(100, (shield / u.maxHp) * 100));

      ref.hpFill.style.width = `${hpPct}%`;
      ref.shieldFill.style.width = `${shieldPct}%`;
      if (ref.manaFill) {
        const manaPct = Math.max(0, Math.min(100, (u.mana / u.manaMax) * 100));
        ref.manaFill.style.width = `${manaPct}%`;
      }

      // Nhãn trạng thái ngắn
      let st = '';
      if (!u.alive) st = '';
      else if (u.jumpingUntil > now) st = 'NHẢY';
      else if (u.iceStatueUntil > now) st = 'TƯỢNG BĂNG';
      else if (u.petrifyUntil > now) st = 'HOÁ ĐÁ';
      else if (u.freezeUntil > now) st = 'ĐÓNG BĂNG';
      else if (u.sealUntil > now) st = 'PHONG ẤN';
      else if (u.stunUntil > now) st = 'CHOÁNG';
      else if (u.grappleUntil > now) st = 'TRÓI';
      else if (u.reflectUntil > now) st = 'PHẢN ĐÒN';
      else if (u.frostStacks > 0) st = `BĂNG x${u.frostStacks}`;
      else if (u.poisons.length > 0) st = 'ĐỘC';
      ref.statusTag.textContent = st;
    });

    // 2. Vẽ hiệu ứng đường đạn, chớp trúng đòn, chiêu cuối 68 loài & vùng AoE (tôn trọng Cài đặt VFX)
    const showVfx = !Settings || Settings.getState().showBattleVfx !== false;
    // Chớp sáng & rung nhẹ màn hình khi tướng 4 vàng tung chiêu cuối (chỉ khi VFX đang bật)
    if (showVfx && bState.lastFourCostUltId && bState.lastFourCostUltId !== lastTriggeredFourCostUltId && !bState.skipped) {
      lastTriggeredFourCostUltId = bState.lastFourCostUltId;
      if (els.boardStage) {
        els.boardStage.classList.remove('vfx-4cost-hit');
        void els.boardStage.offsetWidth;
        els.boardStage.classList.add('vfx-4cost-hit');
      }
    }

    let svgHtml = '';
    if (showVfx) {
      const isMobileLite = (window.innerWidth || 900) <= 480;
      bState.zones.forEach((z) => {
        const cx = (z.x + 0.5) * 100;
        const cy = (z.y + 0.5) * 100;
        const r = z.radius * 100;
        svgHtml += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="rgba(244,63,94,0.22)" stroke="rgba(251,146,60,0.75)" stroke-width="4" stroke-dasharray="10 6" />`;
      });

      bState.effects.forEach((ef) => {
        const prog = Math.max(0, Math.min(1, (now - ef.createdAt) / ef.duration));
        const opacity = Math.max(0, 1 - prog);
        if (ef.type === 'projectile') {
          const x1 = (ef.x + 0.5) * 100;
          const y1 = (ef.y + 0.5) * 100;
          const x2 = (ef.x2 + 0.5) * 100;
          const y2 = (ef.y2 + 0.5) * 100;
          const px = x1 + (x2 - x1) * prog;
          const py = y1 + (y2 - y1) * prog;
          const tx = x1 + (x2 - x1) * Math.max(0, prog - 0.35);
          const ty = y1 + (y2 - y1) * Math.max(0, prog - 0.35);
          const sw = ef.isRanged ? 6 : 9;
          svgHtml += `<line x1="${tx}" y1="${ty}" x2="${px}" y2="${py}" stroke="${ef.color}" stroke-width="${sw}" stroke-linecap="round" opacity="${opacity}" />`;
          if (ef.isRanged) {
            svgHtml += `<circle cx="${px}" cy="${py}" r="8" fill="#ffffff" stroke="${ef.color}" stroke-width="3" opacity="${opacity}" />`;
          }
        } else if (ef.type === 'hit') {
          const cx = (ef.x + 0.5) * 100;
          const cy = (ef.y + 0.5) * 100;
          const r = 10 + prog * 22;
          svgHtml += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#ffffff" stroke-width="4" opacity="${opacity * 0.9}" />`;
          if (!isMobileLite) {
            svgHtml += `<line x1="${cx - r}" y1="${cy}" x2="${cx + r}" y2="${cy}" stroke="${ef.color}" stroke-width="3" opacity="${opacity}" />`;
            svgHtml += `<line x1="${cx}" y1="${cy - r}" x2="${cx}" y2="${cy + r}" stroke="${ef.color}" stroke-width="3" opacity="${opacity}" />`;
          }
        } else if (ef.type === 'ult') {
          svgHtml += renderUltEffectSvg(ef, prog, opacity, isMobileLite);
        } else if (ef.type === 'beam') {
          const x1 = (ef.x + 0.5) * 100;
          const y1 = (ef.y + 0.5) * 100;
          const x2 = (ef.x2 + 0.5) * 100;
          const y2 = (ef.y2 + 0.5) * 100;
          svgHtml += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${ef.color}" stroke-width="8" stroke-linecap="round" opacity="${opacity}" />`;
        } else if (ef.type === 'aoe' || ef.type === 'ring') {
          const cx = (ef.x + 0.5) * 100;
          const cy = (ef.y + 0.5) * 100;
          const r = ef.radius * 100 * (0.55 + prog * 0.45);
          const fill = ef.type === 'aoe' ? ef.color : 'none';
          const fillOp = ef.type === 'aoe' ? opacity * 0.28 : 0;
          svgHtml += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" fill-opacity="${fillOp}" stroke="${ef.color}" stroke-width="6" opacity="${opacity}" />`;
        }
      });
    }
    els.battleSvg.innerHTML = svgHtml;

    // 3. Chữ sát thương / hồi máu / tên chiêu bay lên
    // Tắt hiệu ứng hình ảnh -> tên chiêu (kind === 'ult-name') cũng tắt theo (Brief 10 Mục 4)
    els.battleFloats.innerHTML = '';
    const showFloats = !Settings || Settings.getState().showFloatText;
    bState.floatTexts.forEach((ft) => {
      if (ft.kind === 'ult-name') {
        if (!showVfx) return;
      } else if (!showFloats) {
        return;
      }
      const prog = (now - ft.createdAt) / ft.duration;
      const el = document.createElement('div');
      el.className = `float-text kind-${ft.kind || 'info'}`;
      const leftPct = ((ft.x + 0.5) / CONFIG.BOARD_COLS) * 100;
      const topPct = ((ft.y + 0.5) / (CONFIG.BOARD_ROWS_PER_SIDE * 2)) * 100 - prog * 6;
      el.style.left = `${leftPct}%`;
      el.style.top = `${topPct}%`;
      el.style.color = ft.color;
      el.style.opacity = String(Math.max(0, 1 - prog * 0.85));
      el.textContent = ft.text;
      els.battleFloats.appendChild(el);
    });
  }

  function renderLootModal() {
    const choices = Game.state.pendingItemPick;
    if (!choices || !choices.length) {
      els.lootModal.classList.add('hidden');
      return;
    }

    els.lootChoices.innerHTML = '';
    choices.forEach((itemId, idx) => {
      const it = DATA.getItemById(itemId);
      if (!it) return;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'loot-card';
      card.appendChild(createItemIconEl(itemId, 'size-lg'));
      const infoWrap = document.createElement('div');
      infoWrap.innerHTML = `
        <div class="loot-name">${it.name}</div>
        <div class="loot-stats">${it.statsText}</div>
        <div class="loot-passive"><b>${it.passiveName}:</b> ${it.passiveDesc}</div>
      `;
      card.appendChild(infoWrap);
      card.addEventListener('click', () => {
        const res = Game.pickBossItem(idx);
        showLog(res.message, !res.ok);
        renderAll();
      });
      ItemTooltip.bindElement(card, itemId);
      els.lootChoices.appendChild(card);
    });

    els.lootModal.classList.remove('hidden');
  }

  function showGameOverModal(res) {
    const s = Game.state;
    const is8p = res.mode === CONFIG.MODE_8P || Game.isEightPlayerMode();
    const title = is8p
      ? res.playerPlacement === 1
        ? 'TOP 1 — VÔ ĐỊCH!'
        : `HẠNG #${res.playerPlacement || s.playerPlacement || '?'} / 8`
      : res.gameResult === 'win'
      ? 'CHIẾN THẮNG!'
      : res.gameResult === 'lose'
      ? 'THẤT BẠI!'
      : 'HOÀ VÁN!';
    els.gameoverTitle.textContent = title;
    els.gameoverTitle.className = `gameover-title ${res.gameResult}`;
    els.gameoverDesc.textContent = res.message;

    if (els.gameoverRank) {
      if (res.rankUpdate) {
        const ru = res.rankUpdate;
        const deltaTxt =
          ru.deltaPoints > 0
            ? `+${ru.deltaPoints} điểm`
            : ru.deltaPoints < 0
            ? `${ru.deltaPoints} điểm`
            : '0 điểm';
        els.gameoverRank.textContent = `Rank: ${ru.beforeLabel} → ${ru.afterLabel} (${deltaTxt})`;
      } else {
        els.gameoverRank.textContent = '';
      }
    }

    if (is8p) {
      els.gameoverStats.innerHTML = `
        <span class="stat-pill">Chế độ: 8 người</span>
        <span class="stat-pill">Hạng của bạn: #${res.playerPlacement || s.playerPlacement || '?'}</span>
        <span class="stat-pill">Số vòng: ${s.round}</span>
      `;
    } else {
      els.gameoverStats.innerHTML = `
        <span class="stat-pill">Số vòng: ${s.round}</span>
        <span class="stat-pill stat-hp">Bạn: ❤ ${s.player.hp}</span>
        <span class="stat-pill stat-hp">${s.bot.name}: ❤ ${s.bot.hp}</span>
      `;
    }

    // Bảng xếp hạng cuối 1-8 (chỉ hiện ở chế độ 8 người)
    if (els.gameoverStandings) {
      const standings = res.finalStandings || s.finalStandings;
      if (is8p && standings && standings.length) {
        els.gameoverStandings.classList.remove('hidden');
        const rowsHtml = standings
          .map((st) => {
            const cls = st.isPlayer ? ' class="summary-row-player"' : '';
            const factionTxt = st.isPlayer ? '—' : st.factionName || '—';
            const survivalTxt = st.alive ? 'Vô địch' : `Vòng ${st.eliminatedRound || s.round}`;
            return `<tr${cls}>
              <td><b>#${st.rank}</b></td>
              <td>${st.isPlayer ? `<b>${st.name}</b>` : st.name}</td>
              <td>${factionTxt}</td>
              <td>${survivalTxt}</td>
            </tr>`;
          })
          .join('');
        els.gameoverStandings.innerHTML = `
          <div class="gameover-section-title">🏆 Bảng xếp hạng cuối (1–8)</div>
          <table class="summary-table standings-final-table">
            <thead>
              <tr>
                <th>Hạng</th>
                <th>Người chơi</th>
                <th>Phe chính</th>
                <th>Sống sót</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        `;
      } else {
        els.gameoverStandings.classList.add('hidden');
        els.gameoverStandings.innerHTML = '';
      }
    }

    // Bảng thống kê từng tướng của người chơi (ST gây, ST nhận, Hồi máu, Trang bị) + nổi bật MVP
    if (els.gameoverUnitTable) {
      const list = Game.getMatchSummaryList();
      els.gameoverUnitTable.innerHTML = '';
      if (list.length > 0) {
        const table = document.createElement('table');
        table.className = 'summary-table';
        table.innerHTML = `
          <thead>
            <tr>
              <th>Tướng</th>
              <th>ST gây</th>
              <th>ST nhận</th>
              <th>Hồi máu</th>
              <th>Trang bị</th>
            </tr>
          </thead>
          <tbody></tbody>
        `;
        const tbody = table.querySelector('tbody');
        const topDmg = list[0].damageDealt;

        list.forEach((entry, idx) => {
          const tr = document.createElement('tr');
          const isMvp = idx === 0 && topDmg > 0;
          if (isMvp) tr.className = 'summary-row-mvp';

          const tdName = document.createElement('td');
          tdName.innerHTML = `<b>${entry.name}</b> ${'★'.repeat(entry.star)}${
            isMvp ? '<span class="mvp-badge">MVP</span>' : ''
          }`;

          const tdDealt = document.createElement('td');
          tdDealt.style.color = '#facc15';
          tdDealt.textContent = String(entry.damageDealt);

          const tdTaken = document.createElement('td');
          tdTaken.style.color = '#fca5a5';
          tdTaken.textContent = String(entry.damageTaken);

          const tdHeal = document.createElement('td');
          tdHeal.style.color = '#4ade80';
          tdHeal.textContent = String(entry.healingDone);

          const tdItems = document.createElement('td');
          const itemsBox = document.createElement('div');
          itemsBox.className = 'summary-items-cell';
          (entry.items || []).forEach((itId) => itemsBox.appendChild(createItemIconEl(itId, 'size-sm')));
          tdItems.appendChild(itemsBox);

          tr.appendChild(tdName);
          tr.appendChild(tdDealt);
          tr.appendChild(tdTaken);
          tr.appendChild(tdHeal);
          tr.appendChild(tdItems);
          tbody.appendChild(tr);
        });
        els.gameoverUnitTable.appendChild(table);
      }
    }

    // Nếu đang trong Giải đấu nhỏ -> ghi điểm giải & hiện bảng tổng điểm giải (Brief 10 Mục 5)
    if (Tournament && Tournament.isActive() && is8p && res.finalStandings) {
      const board = Tournament.recordMatchStandings(res.finalStandings);
      const ts = Tournament.state;
      if (els.tournamentModal && board) {
        const isFinal = ts.finished;
        const playerRow = board.find((x) => x.isPlayer);
        els.tournamentModalTitle.textContent = isFinal
          ? `🏅 TỔNG KẾT GIẢI ĐẤU — HẠNG #${playerRow ? playerRow.tournamentRank : '?'}`
          : `🏅 Bảng điểm Giải đấu (Sau Ván ${ts.currentMatch}/${ts.totalMatches})`;
        els.tournamentSubtitle.textContent = isFinal
          ? `Hoàn thành 3/3 ván! Tổng điểm giải của bạn: ${playerRow ? playerRow.totalPts : 0} điểm. ${res.rankUpdate ? res.rankUpdate.note : ''}`
          : `Ván ${ts.currentMatch}: Hạng #${res.playerPlacement}. ${res.rankUpdate ? res.rankUpdate.note : ''}`;
        const rowsHtml = board
          .map((row) => {
            const cls = row.isPlayer ? ' class="summary-row-player"' : '';
            const ptsCols = [0, 1, 2].map((i) => `<td>${row.matchPts[i] != null ? row.matchPts[i] : '—'}</td>`).join('');
            return `<tr${cls}>
              <td><b>#${row.tournamentRank}</b></td>
              <td>${row.isPlayer ? `<b>${row.name}</b>` : row.name}</td>
              ${ptsCols}
              <td><b>${row.totalPts}</b></td>
            </tr>`;
          })
          .join('');
        els.tournamentTableWrap.innerHTML = `
          <table class="summary-table">
            <thead><tr><th>Hạng</th><th>Người chơi</th><th>V1</th><th>V2</th><th>V3</th><th>Tổng</th></tr></thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        `;
        if (els.btnTournamentNext) {
          els.btnTournamentNext.classList.toggle('hidden', isFinal);
          els.btnTournamentNext.textContent = `▶ Ván kế tiếp (Ván ${ts.currentMatch + 1}/${ts.totalMatches})`;
        }
        if (els.btnTournamentExit) {
          els.btnTournamentExit.textContent = isFinal ? '← Về sảnh' : 'Thoát giải';
        }
        els.tournamentModal.classList.remove('hidden');
        return;
      }
    }

    els.gameoverModal.classList.remove('hidden');
  }

  function startBattleFlow() {
    const s = Game.state;
    if (s.phase !== 'prep') return;

    if (s.pendingItemPick) {
      showLog('Hãy chọn 1 trong 3 linh kiện trước khi vào trận tiếp theo!', true);
      renderLootModal();
      return;
    }

    if (Game.getBoardUnitCount(s.player) === 0) {
      showLog('Bạn chưa đặt tướng nào lên bàn! Hãy chọn tướng ở hàng chờ rồi bấm vào ô trên bàn cờ.', true);
      return;
    }

    const isPve = Game.isPveRound(s.round);
    const isMiniPve = Game.isMiniPveRound(s.round);
    const pveMonster = isPve ? DATA.getPveMonsterByRound(s.round) : null;
    const pveMiniWave = isMiniPve ? DATA.getPveMiniWaveByRound(s.round) : null;

    s.phase = 'battle';
    s.scoutingId = null;
    dragSource = null;
    clearDropHighlights();
    s.selected = null;
    s.selectedItemIndex = null;
    renderAll();
    showLog(
      isPve && pveMonster
        ? `Vòng ${s.round} (PvE): Đấu với ${pveMonster.name}!`
        : isMiniPve && pveMiniWave
        ? `Vòng ${s.round} (Quái nhỏ): Đấu với ${pveMiniWave.count}× ${pveMiniWave.name}!`
        : `Vòng ${s.round} (PvP): Đấu với ${s.bot.name}! Tối đa ${CONFIG.BATTLE_DURATION_SEC} giây.`
    );

    const bState = Battle.start(s.player.board, isPve || isMiniPve ? null : s.bot.board, {
      pveMonster,
      pveMiniWave,
      round: s.round,
      speed: Settings ? Settings.getState().battleSpeed : 1,
      onUpdate: (st) => renderBattleFrame(st),
      onFinish: (st) => {
        renderBattleFrame(st);
        const label =
          st.outcome === 'win'
            ? 'THẮNG VÒNG!'
            : st.outcome === 'lose'
            ? 'THUA VÒNG!'
            : 'HOÀ (HẾT GIỜ)!';
        els.battleBanner.textContent = label;
        els.battleBanner.className = `battle-banner ${st.outcome}`;

        const delayMs = st.skipped ? 120 : 1200;
        finishTimeoutId = setTimeout(() => {
          finishTimeoutId = null;
          els.boardStage.classList.remove('in-battle');
          els.battleLayer.classList.add('hidden');
          els.battleTimer.classList.add('hidden');

          const res = Game.resolveRoundResult(st);
          if (st.outcome === 'win') Sfx.play('win');
          else if (st.outcome === 'lose') Sfx.play('lose');
          if (res.droppedItems && res.droppedItems.length > 0) Sfx.play('loot');
          showLog(res.message, false);
          renderAll();
          if (res.gameOver) {
            showGameOverModal(res);
          }
        }, delayMs);
      },
    });

    setupBattleDom(bState);
    renderBattleFrame(bState);
  }

  function renderPoolModal() {
    const pool = Game.state.pool;
    const factionIds = Object.keys(DATA.FACTIONS);
    let html = '';

    factionIds.forEach((fId) => {
      const faction = DATA.FACTIONS[fId];
      const units = DATA.UNITS.filter((u) => u.faction === fId);
      html += `
        <div>
          <div class="pool-group-title" style="color:${faction.color}">${faction.name} (${faction.loreName}) — ${units.length} loài</div>
          <table class="pool-table">
            <thead>
              <tr>
                <th>Nhân vật</th>
                <th>Nghề</th>
                <th>Giá</th>
                <th>Còn / Tổng</th>
              </tr>
            </thead>
            <tbody>
              ${units
                .map((u) => {
                  const cls = DATA.getClassById(u.classId);
                  const maxCopies = CONFIG.POOL_COPIES_BY_COST[u.cost];
                  const left = pool[u.id] || 0;
                  return `
                    <tr>
                      <td>${u.name}</td>
                      <td>${cls.name}</td>
                      <td style="color:#fbbf24">${u.cost}v</td>
                      <td><b>${left}</b> / ${maxCopies}</td>
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      `;
    });

    els.poolModalBody.innerHTML = html;
  }

  function renderSynergies() {
    const syn = Game.computeSynergies(Game.state.player.board);
    els.synergyList.innerHTML = '';

    if (syn.factionList.length === 0 && syn.classList.length === 0) {
      els.synergyList.innerHTML = '<span class="synergy-empty">Đặt tướng lên sân để kích hoạt</span>';
      return;
    }

    // Hiển thị dạng chip gọn 2 cột (chấm màu phe + tên + số mốc màu gold) — chạm mở panel chi tiết
    syn.factionList.slice(0, 4).forEach((f) => {
      const chip = document.createElement('div');
      chip.className = 'syn-chip';
      if (f.hiddenActive) chip.classList.add('is-hidden-unlocked');
      else if (f.tier > 0) chip.classList.add('is-active');
      const maxCap = f.maxTier || (f.sizeType === 5 ? 5 : 8);
      chip.innerHTML = `<span class="syn-chip-dot" style="background:${f.color}"></span><span class="syn-chip-name">${f.name}</span><span class="syn-chip-num">${f.count}/${maxCap}</span>`;
      els.synergyList.appendChild(chip);
    });

    syn.classList.slice(0, 4).forEach((c) => {
      const chip = document.createElement('div');
      chip.className = 'syn-chip';
      if (c.hiddenActive) chip.classList.add('is-hidden-unlocked');
      else if (c.tier > 0) chip.classList.add('is-active');
      const maxCap = c.maxTier || 6;
      chip.innerHTML = `<span class="syn-chip-dot" style="background:#B26BFF"></span><span class="syn-chip-name">${c.name}</span><span class="syn-chip-num">${c.count}/${maxCap}</span>`;
      els.synergyList.appendChild(chip);
    });

    if (els.synergyDetailPanel && !els.synergyDetailPanel.classList.contains('hidden')) {
      renderSynergyDetailPanel();
    }
  }

  function renderAll() {
    renderHeader();
    renderSynergies();
    renderStandingsPanel();
    renderBoards();
    renderBench();
    renderInventory();
    renderInspector();
    renderControls();
    renderShop();
    renderLootModal();
    updateBoardCellSize();
  }

  function renderHistoryModal() {
    if (!els.historyStats || !els.historyList || !MatchHistory) return;
    const stats = MatchHistory.getStats();
    const list = MatchHistory.getAll();

    els.historyStats.innerHTML = `
      <div class="hstat-card"><span class="hstat-val">${stats.totalGames}</span><span class="hstat-lbl">Tổng số ván</span></div>
      <div class="hstat-card"><span class="hstat-val">${stats.wins1v1}/${stats.games1v1} (${stats.winRate1v1}%)</span><span class="hstat-lbl">Thắng Đấu đơn</span></div>
      <div class="hstat-card"><span class="hstat-val">${stats.games8p} ván</span><span class="hstat-lbl">Đấu 8 người</span></div>
      <div class="hstat-card"><span class="hstat-val">${stats.top4Rate8p}% / ${stats.top1Rate8p}%</span><span class="hstat-lbl">Top 4 / Top 1 (8p)</span></div>
      <div class="hstat-card"><span class="hstat-val">${stats.bestPlacement8p != null ? '#' + stats.bestPlacement8p : '—'}</span><span class="hstat-lbl">Hạng 8p tốt nhất</span></div>
      <div class="hstat-card"><span class="hstat-val">${stats.currentWinStreak} / ${stats.longestWinStreak}</span><span class="hstat-lbl">Chuỗi hiện tại / dài nhất</span></div>
    `;

    // Khu Thống kê sâu (Brief 10 Mục 6)
    if (els.historyDeepStats) {
      const topUnitTxt = stats.mostUsedUnit ? `${stats.mostUsedUnit.name} (${stats.mostUsedUnit.count} ván)` : 'Chưa có';
      const topMvpTxt = stats.mostMvpUnit ? `${stats.mostMvpUnit.name} (${stats.mostMvpUnit.count} lần)` : 'Chưa có';
      const factionRows = (stats.factionStats || [])
        .map((fm) => {
          const r1v1 = fm.winRate1v1 != null ? `1v1: ${fm.winRate1v1}%` : '';
          const r8p = fm.avgPlacement8p != null ? `8p: TB #${fm.avgPlacement8p} (Top4 ${fm.top4Rate8p}%)` : '';
          const detail = [r1v1, r8p].filter(Boolean).join(' • ') || '—';
          return `<tr>
            <td style="color:${fm.color}"><b>${fm.name}</b></td>
            <td>${fm.count}</td>
            <td>${detail}</td>
          </tr>`;
        })
        .join('');

      els.historyDeepStats.innerHTML = `
        <div class="deep-stats-box">
          <div class="deep-stats-head">📊 Thống kê sâu <span class="deep-stats-note">(tính trên ${stats.detailedGamesCount}/${stats.totalGames} ván có dữ liệu chi tiết)</span></div>
          <div class="deep-stats-highlights">
            <div><b>Tướng dùng nhiều nhất:</b> ${topUnitTxt}</div>
            <div><b>Tướng hay MVP nhất:</b> ${topMvpTxt}</div>
          </div>
          ${
            factionRows
              ? `<table class="summary-table deep-faction-table"><thead><tr><th>Phe đã chọn</th><th>Số ván</th><th>Hiệu quả</th></tr></thead><tbody>${factionRows}</tbody></table>`
              : '<div class="deep-stats-note">Chưa có dữ liệu chọn phe (chọn phe khi vào ván để thống kê).</div>'
          }
        </div>
      `;
    }

    if (list.length === 0) {
      els.historyList.innerHTML = '<div class="history-empty">Chưa có ván đấu nào được ghi nhận.</div>';
      return;
    }

    const fmtDate = (iso) => {
      try {
        const d = new Date(iso);
        const pad = (n) => String(n).padStart(2, '0');
        return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
      } catch (_) {
        return '—';
      }
    };

    const rows = list
      .map((e) => {
        const modeTxt = e.mode === CONFIG.MODE_8P ? '8 người' : 'Đấu đơn';
        const resTxt =
          e.mode === CONFIG.MODE_8P
            ? `Hạng #${e.placement}`
            : e.result === 'win'
            ? 'Thắng'
            : e.result === 'lose'
            ? 'Thua'
            : 'Hoà';
        const resCls =
          (e.mode === CONFIG.MODE_8P && e.placement <= 4) || e.result === 'win'
            ? 'hist-win'
            : e.result === 'draw'
            ? 'hist-draw'
            : 'hist-lose';
        let ptsTxt = '';
        if (e.gatekeeperOutcome === 'passed') ptsTxt = 'Qua cổng';
        else if (e.gatekeeperOutcome === 'stayed') ptsTxt = 'Ở lại cổng';
        else ptsTxt = e.deltaPoints > 0 ? `+${e.deltaPoints}` : String(e.deltaPoints);

        return `<tr>
          <td>${fmtDate(e.timestamp)}</td>
          <td>${modeTxt}</td>
          <td class="${resCls}"><b>${resTxt}</b></td>
          <td>V${e.round}</td>
          <td>${ptsTxt}</td>
        </tr>`;
      })
      .join('');

    els.historyList.innerHTML = `
      <table class="summary-table history-table">
        <thead>
          <tr>
            <th>Ngày giờ</th>
            <th>Chế độ</th>
            <th>Kết quả</th>
            <th>Vòng</th>
            <th>Điểm</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    `;
  }

  function bindEvents() {
    // Ẩn khung tooltip trang bị khi chạm ra ngoài trên mobile
    document.addEventListener(
      'touchstart',
      (e) => {
        if (!e.target.closest('[data-item-tooltip-id]') && !e.target.closest('#item-tooltip')) {
          ItemTooltip.hide();
        }
      },
      { passive: true }
    );
    document.addEventListener('click', (e) => {
      if (!e.target.closest('[data-item-tooltip-id]') && !e.target.closest('#item-tooltip')) {
        ItemTooltip.hide();
      }
    });

    els.btnReroll.addEventListener('click', () => {
      const res = Game.rerollShop(Game.state.player);
      if (res.ok) Sfx.play('click');
      showLog(res.message, !res.ok);
      renderAll();
    });

    if (els.btnLockShop) {
      els.btnLockShop.addEventListener('click', () => {
        const res = Game.toggleShopLock(Game.state.player);
        Sfx.play('click');
        showLog(res.message, !res.ok);
        renderAll();
      });
    }

    els.btnBuyXp.addEventListener('click', () => {
      const res = Game.buyXp(Game.state.player);
      if (res.ok) Sfx.play('click');
      showLog(res.message, !res.ok);
      renderAll();
    });

    els.btnSell.addEventListener('click', () => {
      if (Game.state.phase === 'battle' && Game.state.selected && Game.state.selected.zone === 'board') {
        showLog('Không thể bán tướng đang giao tranh trên bàn cờ.', true);
        return;
      }
      const res = Game.sellUnit(Game.state.player, Game.state.selected);
      if (res.ok) {
        Sfx.play('sell');
        showLog(Game.state.lastLog, false);
      } else {
        showLog(res.message, true);
      }
      renderAll();
    });

    els.btnFight.addEventListener('click', () => {
      Sfx.play('click');
      closeShopOverlay();
      closeSynergyDetail();
      closeFactionItemPanel();
      startBattleFlow();
    });

    if (els.btnChangeItemFaction) {
      els.btnChangeItemFaction.addEventListener('click', () => {
        Sfx.play('click');
        openFactionItemPanel();
      });
    }
    if (els.btnCloseFactionItem) {
      els.btnCloseFactionItem.addEventListener('click', () => {
        Sfx.play('click');
        closeFactionItemPanel();
      });
    }
    if (els.factionItemPanel) {
      els.factionItemPanel.addEventListener('click', (e) => {
        if (e.target === els.factionItemPanel) closeFactionItemPanel();
      });
    }

    // Mở/đóng Panel Cửa hàng & Chi tiết Kích hoạt đè lên khung bàn cờ (Fix 1 Lỗi 3 & 6)
    if (els.btnToggleShop) {
      els.btnToggleShop.addEventListener('click', () => {
        Sfx.play('click');
        toggleShopOverlay();
      });
    }
    if (els.btnCloseShop) {
      els.btnCloseShop.addEventListener('click', () => {
        Sfx.play('click');
        closeShopOverlay();
      });
    }
    if (els.shopSection) {
      els.shopSection.addEventListener('click', (e) => {
        if (e.target === els.shopSection) closeShopOverlay();
      });
    }
    if (els.synergyTrigger) {
      els.synergyTrigger.addEventListener('click', () => {
        Sfx.play('click');
        openSynergyDetail();
      });
      els.synergyTrigger.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openSynergyDetail();
        }
      });
    }
    if (els.btnCloseSynergy) {
      els.btnCloseSynergy.addEventListener('click', () => {
        Sfx.play('click');
        closeSynergyDetail();
      });
    }
    if (els.synergyDetailPanel) {
      els.synergyDetailPanel.addEventListener('click', (e) => {
        if (e.target === els.synergyDetailPanel) closeSynergyDetail();
      });
    }
    global.addEventListener('resize', () => {
      updateBoardCellSize();
    });

    // Tiện ích tốc độ ×1/×2/×4, Tạm dừng, Bỏ qua trận, Bật/tắt số bay
    els.speedBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const spd = Number(btn.dataset.speed) || 1;
        if (Settings) Settings.setBattleSpeed(spd);
        Battle.setSpeed(spd);
        renderControls();
      });
    });

    if (els.btnPause) {
      els.btnPause.addEventListener('click', () => {
        if (Game.state.phase !== 'battle') return;
        Battle.setPaused(!Battle.paused);
        renderControls();
      });
    }

    if (els.btnSkip) {
      els.btnSkip.addEventListener('click', () => {
        if (Game.state.phase !== 'battle') return;
        Battle.skipToEnd();
      });
    }

    if (els.chkFloatText) {
      els.chkFloatText.addEventListener('change', () => {
        if (Settings) Settings.setShowFloatText(els.chkFloatText.checked);
      });
    }

    if (els.btnBgmToggle) {
      els.btnBgmToggle.addEventListener('click', () => {
        Bgm.toggleMute();
      });
    }

    if (els.rngBgmVolume) {
      els.rngBgmVolume.addEventListener('input', () => {
        Bgm.setVolumePercent(els.rngBgmVolume.value);
      });
    }

    if (els.btnSfxToggle) {
      els.btnSfxToggle.addEventListener('click', () => {
        Sfx.toggleMute();
      });
    }

    if (els.rngSfxVolume) {
      els.rngSfxVolume.addEventListener('input', () => {
        Sfx.setVolumePercent(els.rngSfxVolume.value);
      });
    }

    if (els.chkBattleVfx) {
      els.chkBattleVfx.addEventListener('change', () => {
        if (Settings) Settings.setShowBattleVfx(els.chkBattleVfx.checked);
      });
    }

    els.btnPool.addEventListener('click', () => {
      renderPoolModal();
      els.poolModal.classList.remove('hidden');
    });

    els.btnClosePool.addEventListener('click', () => {
      els.poolModal.classList.add('hidden');
    });

    els.poolModal.addEventListener('click', (e) => {
      if (e.target === els.poolModal) {
        els.poolModal.classList.add('hidden');
      }
    });

    els.btnSkipLoot.addEventListener('click', () => {
      const res = Game.pickBossItem(null);
      showLog(res.message, !res.ok);
      renderAll();
    });

    const clearLobbyTimers = () => {
      lobbyRevealTimers.forEach((id) => clearTimeout(id));
      lobbyRevealTimers = [];
    };

    const renderFactionPickerInto = (container) => {
      if (!container) return;
      container.innerHTML = '';
      const options = [{ id: null, name: 'Không chọn', color: '#94a3b8' }].concat(
        Object.values(DATA.FACTIONS).map((f) => ({ id: f.id, name: f.name, color: f.color }))
      );
      options.forEach((opt) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'faction-pick-chip';
        if (selectedPreferredFaction === opt.id) btn.classList.add('is-selected');
        btn.textContent = opt.name;
        btn.style.setProperty('--f-color', opt.color);
        btn.addEventListener('click', () => {
          Sfx.play('click');
          selectedPreferredFaction = opt.id;
          renderFactionPickerInto(els.factionPick1v1);
          renderFactionPickerInto(els.factionPick8p);
        });
        container.appendChild(btn);
      });
    };

    const renderCodexModal = (tab = 'units') => {
      if (!els.codexBody) return;
      if (els.tabCodexUnits) els.tabCodexUnits.classList.toggle('is-active', tab === 'units');
      if (els.tabCodexItems) els.tabCodexItems.classList.toggle('is-active', tab === 'items');

      if (tab === 'units') {
        let html = '';
        Object.values(DATA.FACTIONS).forEach((f) => {
          const list = DATA.UNITS.filter((u) => u.faction === f.id);
          html += `<div class="codex-group">
            <div class="pool-group-title" style="color:${f.color}">${f.name} (${list.length} tướng)</div>
            <div class="codex-unit-grid">
              ${list
                .map((u) => {
                  const cls = DATA.getClassById(u.classId);
                  return `<div class="codex-unit-card cost-${u.cost}" style="--fac-color:${f.color}">
                    <img class="codex-unit-img" src="sprites/${u.id}.png" alt="${u.name}" onerror="this.style.display='none'" />
                    <div class="codex-unit-info">
                      <div class="codex-unit-name">${u.name} <span class="shop-price coin-chip">🪙 ${u.cost}</span></div>
                      <div class="codex-unit-meta"><span style="color:${f.color}">${f.name}</span> · ${cls ? cls.name : u.classId} • ${u.skillName}</div>
                    </div>
                  </div>`;
                })
                .join('')}
            </div>
          </div>`;
        });
        els.codexBody.innerHTML = html;
      } else {
        els.codexBody.innerHTML = '';
        const wrap = document.createElement('div');
        wrap.className = 'codex-item-grid';
        DATA.ITEMS.forEach((it) => {
          const card = document.createElement('div');
          card.className = `codex-item-card type-${it.type}`;
          card.appendChild(createItemIconEl(it.id, 'size-md'));
          const info = document.createElement('div');
          info.className = 'codex-item-info';
          info.innerHTML = `<div class="codex-unit-name">${it.name}</div>
            <div class="codex-unit-meta">${it.statsText}</div>
            <div class="codex-item-desc"><b>${it.passiveName}:</b> ${it.passiveDesc}</div>`;
          card.appendChild(info);
          ItemTooltip.bindElement(card, it.id);
          wrap.appendChild(card);
        });
        els.codexBody.appendChild(wrap);
      }
    };

    const setPracticeModeActive = (active) => {
      inPracticeMode = Boolean(active);
      document.body.classList.toggle('is-practice-mode', inPracticeMode);
      if (inPracticeMode) {
        if (els.shopSection) els.shopSection.classList.add('hidden');
        if (els.synergyDetailPanel) els.synergyDetailPanel.classList.add('hidden');
        if (els.factionItemPanel) els.factionItemPanel.classList.add('hidden');
        if (els.unitInspector) els.unitInspector.classList.add('hidden');
        if (Game.state) renderBoards();
      }
    };

    const startNewGame = (mode, customOpts = {}) => {
      setPracticeModeActive(false);
      inPracticeBattle = false;
      if (finishTimeoutId) {
        clearTimeout(finishTimeoutId);
        finishTimeoutId = null;
      }
      clearLobbyTimers();
      dragSource = null;
      clearDropHighlights();
      Battle.stop();
      els.boardStage.classList.remove('in-battle');
      els.battleLayer.classList.add('hidden');
      els.battleTimer.classList.add('hidden');
      els.gameoverModal.classList.add('hidden');
      els.lootModal.classList.add('hidden');
      if (els.startModal) els.startModal.classList.add('hidden');
      if (els.modeModal) els.modeModal.classList.add('hidden');
      if (els.lobbyModal) els.lobbyModal.classList.add('hidden');
      closeShopOverlay();
      closeSynergyDetail();
      const targetMode = mode || (Game.state && Game.state.mode) || CONFIG.MODE_1V1;
      const opts = Object.assign(
        { preferredFaction: selectedPreferredFaction },
        customOpts
      );
      Game.init(targetMode, opts);
      pendingLobbyRoster = null;
      showLog(Game.state.lastLog, false);
      renderAll();
      requestAnimationFrame(updateBoardCellSize);
    };

    const showQuestToast = ({ title, subtitle }) => {
      if (!els.questToastContainer) return;
      const el = document.createElement('div');
      el.className = 'quest-toast';
      el.innerHTML = `<div class="quest-toast-title">${title}</div>${subtitle ? `<div class="quest-toast-sub">${subtitle}</div>` : ''}`;
      els.questToastContainer.appendChild(el);
      setTimeout(() => {
        el.classList.add('is-leaving');
        setTimeout(() => el.remove(), 350);
      }, 3400);
    };

    const syncRankBadges = () => {
      const lbl = Rank ? Rank.formatLabel() : '';
      if (els.startRankBadge) els.startRankBadge.textContent = lbl;
      if (els.modeRankBadge) els.modeRankBadge.textContent = lbl;
      if (els.homePlayerName) els.homePlayerName.textContent = CONFIG.PLAYER_DISPLAY_NAME || 'Nghĩa';
      const defaultAvatar = (CONFIG.UI_THEME && CONFIG.UI_THEME.playerAvatarDefault) || 'sprites/e-lan.png';
      if (Quests) {
        const frame = Quests.getSelectedFrame();
        const title = Quests.getState().selectedTitle;
        if (els.homePlayerAvatar) {
          els.homePlayerAvatar.src = defaultAvatar;
          els.homePlayerAvatar.className = `player-avatar-img frame-${frame.id}`;
        }
        if (els.hudPlayerAvatar) {
          els.hudPlayerAvatar.src = defaultAvatar;
          els.hudPlayerAvatar.className = `hud-avatar-img frame-${frame.id}`;
        }
        if (els.homePlayerTitle) {
          els.homePlayerTitle.textContent = `Danh hiệu: ${title || '—'}`;
          els.homePlayerTitle.classList.remove('hidden');
        }
      }
    };

    const renderQuestsModal = (tab = 'daily') => {
      if (!els.questsBody || !Quests) return;
      const qs = Quests.getState();
      if (els.questsTotalPoints) els.questsTotalPoints.textContent = `${qs.points} điểm`;
      if (els.tabQuestsDaily) els.tabQuestsDaily.classList.toggle('is-active', tab === 'daily');
      if (els.tabQuestsAch) els.tabQuestsAch.classList.toggle('is-active', tab === 'ach');

      if (tab === 'daily') {
        const doneCnt = qs.daily.quests.filter((q) => q.completed).length;
        const rows = qs.daily.quests
          .map((q) => {
            const pct = Math.min(100, Math.round((q.progress / q.target) * 100));
            return `<div class="quest-card ${q.completed ? 'is-done' : ''}">
              <div class="quest-card-head">
                <span class="quest-title">${q.completed ? '✅ ' : ''}${q.title}</span>
                <span class="quest-pts">+${CONFIG.DAILY_QUEST_POINTS || 10}đ</span>
              </div>
              <div class="quest-prog-bar"><div class="quest-prog-fill" style="width:${pct}%"></div></div>
              <div class="quest-prog-txt">${q.progress} / ${q.target}</div>
            </div>`;
          })
          .join('');
        els.questsBody.innerHTML = `
          <div class="quest-daily-head">Ngày ${qs.daily.dateStr} • Hoàn thành ${doneCnt}/3 (${qs.daily.allClearClaimed ? 'Đã nhận thưởng +15đ!' : 'Xong cả 3 nhận thêm +15 điểm'})</div>
          <div class="quest-list">${rows}</div>
        `;
      } else {
        // Tab Thành tựu + chọn Khung avatar + chọn Danh hiệu
        const unlockedFrames = Quests.getUnlockedFrames();
        const frameBtns = (CONFIG.AVATAR_FRAMES || [])
          .map((f) => {
            const isUnlocked = unlockedFrames.some((u) => u.id === f.id);
            const isSel = qs.selectedFrameId === f.id;
            return `<button type="button" class="btn-qol ${isSel ? 'is-active' : ''}" data-pick-frame="${f.id}" ${isUnlocked ? '' : 'disabled'}>
              ${f.name} (${f.minPoints}đ)${isUnlocked ? '' : ' 🔒'}
            </button>`;
          })
          .join('');

        const titleBtns = [`<button type="button" class="btn-qol ${!qs.selectedTitle ? 'is-active' : ''}" data-pick-title="">Không đeo</button>`]
          .concat(
            (CONFIG.ACHIEVEMENT_GROUPS || []).map((g) => {
              const isUnlocked = qs.unlockedTitles.includes(g.titleReward);
              const isSel = qs.selectedTitle === g.titleReward;
              return `<button type="button" class="btn-qol ${isSel ? 'is-active' : ''}" data-pick-title="${g.titleReward}" ${isUnlocked ? '' : 'disabled'}>
                👑 ${g.titleReward}${isUnlocked ? '' : ' 🔒'}
              </button>`;
            })
          )
          .join('');

        const achRows = (CONFIG.ACHIEVEMENT_GROUPS || [])
          .map((g) => {
            const curVal = qs.counters[g.counterKey] || 0;
            const msHtml = g.milestones
              .map((m) => {
                const done = Boolean(qs.claimedMilestones[`${g.id}_${m.target}`]);
                const mLbl = m.label || String(m.target);
                return `<span class="ach-ms-pill ${done ? 'is-done' : ''}">${done ? '✓ ' : ''}${mLbl} (+${m.points}đ)</span>`;
              })
              .join('');
            return `<div class="quest-card">
              <div class="quest-card-head">
                <span class="quest-title">${g.name} <span class="deep-stats-note">(Danh hiệu: ${g.titleReward})</span></span>
                <span class="quest-pts">Hiện tại: ${curVal}</span>
              </div>
              <div class="ach-ms-row">${msHtml}</div>
            </div>`;
          })
          .join('');

        els.questsBody.innerHTML = `
          <div class="quest-cosmetic-box">
            <div class="quest-cosmetic-title">🖼 Khung Avatar (Tổng: ${qs.points} điểm thành tựu):</div>
            <div class="quest-cosmetic-row">${frameBtns}</div>
            <div class="quest-cosmetic-title" style="margin-top:6px">👑 Danh hiệu hiển thị cạnh tên:</div>
            <div class="quest-cosmetic-row">${titleBtns}</div>
          </div>
          <div class="quest-list">${achRows}</div>
        `;

        els.questsBody.querySelectorAll('[data-pick-frame]').forEach((btn) => {
          btn.addEventListener('click', () => {
            Quests.selectFrame(btn.dataset.pickFrame);
            syncRankBadges();
            renderQuestsModal('ach');
          });
        });
        els.questsBody.querySelectorAll('[data-pick-title]').forEach((btn) => {
          btn.addEventListener('click', () => {
            Quests.selectTitle(btn.dataset.pickTitle || null);
            syncRankBadges();
            renderQuestsModal('ach');
          });
        });
      }
    };

    const openModeModal = () => {
      syncRankBadges();
      renderFactionPickerInto(els.factionPick1v1);
      if (els.startModal) els.startModal.classList.add('hidden');
      if (els.lobbyModal) els.lobbyModal.classList.add('hidden');
      if (els.modeModal) els.modeModal.classList.remove('hidden');
    };

    const openLobbyModal = (isTournament = false) => {
      clearLobbyTimers();
      syncRankBadges();
      pendingLobbyIsTournament = Boolean(isTournament);
      if (els.lobbyModalTitle) {
        els.lobbyModalTitle.textContent = pendingLobbyIsTournament
          ? '🏅 Phòng chờ — Giải đấu nhỏ (3 ván)'
          : '🏆 Phòng chờ — Đấu 8 người';
      }
      pendingLobbyRoster = Game.prepareLobbyRoster((CONFIG.LOBBY_8P_COUNT || 8) - 1);
      renderFactionPickerInto(els.factionPick8p);
      if (els.startModal) els.startModal.classList.add('hidden');
      if (els.modeModal) els.modeModal.classList.add('hidden');
      if (els.lobbyModal) els.lobbyModal.classList.remove('hidden');

      if (els.lobbySlots) {
        els.lobbySlots.innerHTML = '';
        // Tạo 8 ô: ô người chơi Nghĩa ở vị trí trung tâm (index 3), 7 ô bot xung quanh xuất hiện lần lượt ~0.3s/ô
        const playerCard = {
          isPlayer: true,
          name: CONFIG.PLAYER_DISPLAY_NAME || 'Nghĩa',
          rankLabel: Rank ? Rank.formatLabel() : '',
          avatarSrc: (CONFIG.UI_THEME && CONFIG.UI_THEME.playerAvatarDefault) || 'sprites/e-lan.png',
        };
        const ordered = [];
        for (let i = 0; i < 3; i++) ordered.push({ isPlayer: false, botIdx: i, data: pendingLobbyRoster[i] });
        ordered.push(playerCard);
        for (let i = 3; i < pendingLobbyRoster.length; i++) {
          ordered.push({ isPlayer: false, botIdx: i, data: pendingLobbyRoster[i] });
        }

        ordered.forEach((slot) => {
          const card = document.createElement('div');
          card.className = slot.isPlayer ? 'lobby-slot is-player is-revealed' : 'lobby-slot is-waiting';
          if (slot.isPlayer) {
            const pFrame = Quests ? Quests.getSelectedFrame() : { id: 'none' };
            const pTitle = Quests ? Quests.getState().selectedTitle : null;
            card.innerHTML = `
              <img class="lobby-avatar frame-${pFrame.id}" src="${slot.avatarSrc}" alt="${slot.name}" />
              <div class="lobby-slot-name">${slot.name}${pTitle ? ` <span class="player-title-pill">${pTitle}</span>` : ''}</div>
              <div class="lobby-slot-rank">${slot.rankLabel}</div>
            `;
          } else {
            card.innerHTML = `<div class="lobby-waiting-txt">Đang vào phòng...</div>`;
            const delay = (slot.botIdx + 1) * (CONFIG.LOBBY_BOT_REVEAL_MS || 300);
            const tid = setTimeout(() => {
              const b = slot.data;
              card.classList.remove('is-waiting');
              card.classList.add('is-revealed');
              card.innerHTML = `
                <img class="lobby-avatar" src="sprites/${b.avatarUnitId}.png" alt="${b.name}" onerror="this.style.display='none'" />
                <div class="lobby-slot-name">${b.name}</div>
                <div class="lobby-slot-rank">${b.displayRankLabel}</div>
              `;
            }, delay);
            lobbyRevealTimers.push(tid);
          }
          els.lobbySlots.appendChild(card);
        });
      }
    };

    const openStartModal = () => {
      clearLobbyTimers();
      pendingLobbyRoster = null;
      pendingLobbyIsTournament = false;
      if (inPracticeBattle) {
        if (finishTimeoutId) {
          clearTimeout(finishTimeoutId);
          finishTimeoutId = null;
        }
        Battle.stop();
        if (els.boardStage) els.boardStage.classList.remove('in-battle', 'vfx-4cost-hit');
        if (els.battleLayer) els.battleLayer.classList.add('hidden');
        if (els.battleTimer) els.battleTimer.classList.add('hidden');
        if (Game.state) Game.state.phase = 'prep';
      }
      inPracticeBattle = false;
      setPracticeModeActive(false);
      if (Tournament) Tournament.cancel();
      syncRankBadges();
      if (els.modeModal) els.modeModal.classList.add('hidden');
      if (els.lobbyModal) els.lobbyModal.classList.add('hidden');
      if (els.tournamentModal) els.tournamentModal.classList.add('hidden');
      if (els.practiceModal) els.practiceModal.classList.add('hidden');
      if (els.gameoverModal) els.gameoverModal.classList.add('hidden');
      if (els.startModal) els.startModal.classList.remove('hidden');
    };

    // =========================================================================
    // CHẾ ĐỘ LUYỆN TẬP ĐẦY ĐỦ (68 TƯỚNG, 10 ĐỘI MẪU, SOLO 7 BOSS — BRIEF 10 MỤC 3)
    // =========================================================================
    const mkEmptyPracBoard = () =>
      Array.from({ length: CONFIG.BOARD_ROWS_PER_SIDE }, () => Array(CONFIG.BOARD_COLS).fill(null));

    const mkEmptyPracBench = () => Array(CONFIG.BENCH_SLOTS || 10).fill(null);

    const practiceState = {
      editingSide: 'player', // 'player' | 'enemy'
      enemyMode: 'custom',   // 'custom' | 'boss'
      bossRound: 30,
      playerBoard: mkEmptyPracBoard(),
      enemyBoard: mkEmptyPracBoard(),
      playerBench: mkEmptyPracBench(),
      enemyBench: mkEmptyPracBench(),
      selectedLoc: null, // { side: 'player'|'enemy', zone: 'board'|'bench', row?, col?, index? }
      pickedUnitId: null,
      factionFilter: 'all',
      uidSeq: 1,
    };

    let pracDragSource = null;

    const getPracUnitAt = (loc) => {
      if (!loc) return null;
      if (loc.zone === 'bench') {
        const bench = loc.side === 'player' ? practiceState.playerBench : practiceState.enemyBench;
        return bench[loc.index] || null;
      }
      const board = loc.side === 'player' ? practiceState.playerBoard : practiceState.enemyBoard;
      return (board[loc.row] && board[loc.row][loc.col]) || null;
    };

    const setPracUnitAt = (loc, inst) => {
      if (!loc) return;
      if (loc.zone === 'bench') {
        const bench = loc.side === 'player' ? practiceState.playerBench : practiceState.enemyBench;
        bench[loc.index] = inst || null;
      } else {
        const board = loc.side === 'player' ? practiceState.playerBoard : practiceState.enemyBoard;
        board[loc.row][loc.col] = inst || null;
      }
    };

    const moveOrSwapPracticeUnit = (src, dst) => {
      if (!src || !dst) return false;
      if (src.side !== dst.side) return false;
      if (
        src.zone === dst.zone &&
        src.row === dst.row &&
        src.col === dst.col &&
        src.index === dst.index
      ) {
        return false;
      }
      const srcInst = getPracUnitAt(src);
      if (!srcInst) return false;
      const dstInst = getPracUnitAt(dst);
      // Kiểm tra trần 9 tướng khi kéo từ hàng chờ lên ô trống trên bàn
      if (src.zone === 'bench' && dst.zone === 'board' && !dstInst) {
        const board = dst.side === 'player' ? practiceState.playerBoard : practiceState.enemyBoard;
        if (countPracBoard(board) >= (CONFIG.MAX_LEVEL || 9)) {
          showLog(`Mỗi đội tối đa ${CONFIG.MAX_LEVEL || 9} tướng trên bàn!`, true);
          return false;
        }
      }
      setPracUnitAt(dst, srcInst);
      setPracUnitAt(src, dstInst);
      practiceState.selectedLoc = { ...dst };
      Sfx.play('place');
      return true;
    };

    const countPracBoard = (board) => {
      let n = 0;
      for (let r = 0; r < CONFIG.BOARD_ROWS_PER_SIDE; r++) {
        for (let c = 0; c < CONFIG.BOARD_COLS; c++) if (board[r][c]) n++;
      }
      return n;
    };

    const formatPracSynergySummary = (board, label) => {
      const cnt = countPracBoard(board);
      const syn = Game.computeSynergies ? Game.computeSynergies(board) : null;
      if (!syn) return `${label}: ${cnt}/9`;
      const tags = [];
      Object.values(syn.factions || {}).forEach((f) => {
        if (f.tier > 0) tags.push(`${f.name}(${f.count}${f.hiddenActive ? '★' : ''})`);
      });
      Object.values(syn.classes || {}).forEach((c) => {
        if (c.tier > 0) tags.push(`${c.name}(${c.count}${c.hiddenActive ? '★' : ''})`);
      });
      return `${label}: ${cnt}/9${tags.length ? ' • ' + tags.join(', ') : ''}`;
    };

    const renderPracticeUnitEditor = () => {
      if (!els.pracUnitEditor) return;
      const sel = practiceState.selectedLoc;
      if (!sel) {
        els.pracUnitEditor.classList.add('hidden');
        els.pracUnitEditor.innerHTML = '';
        return;
      }
      const inst = getPracUnitAt(sel);
      if (!inst) {
        practiceState.selectedLoc = null;
        els.pracUnitEditor.classList.add('hidden');
        return;
      }
      const u = DATA.getUnitById(inst.unitId);
      const f = u ? DATA.getFactionById(u.faction) : null;
      const items = inst.items || [];
      const zoneToggleLbl = sel.zone === 'bench' ? '⬆ Lên bàn' : '⬇ Dự bị';
      els.pracUnitEditor.classList.remove('hidden');
      els.pracUnitEditor.innerHTML = `
        <div class="prac-ed-head">
          <div class="prac-ed-title">
            <img class="prac-ed-sprite" src="sprites/${inst.unitId}.png" alt="" onerror="this.style.display='none'" />
            <div>
              <b style="color:${f ? f.color : '#fff'}">${u ? u.name : inst.unitId}</b>
              <span class="prac-ed-star-txt">${'★'.repeat(inst.star)}</span>
              <span class="prac-ed-side-tag">${sel.side === 'player' ? 'Đội mình' : 'Đội địch'}</span>
            </div>
          </div>
          <div class="prac-ed-stars">
            <button type="button" class="gbtn gbtn-secondary gbtn-xs ${inst.star === 1 ? 'is-active' : ''}" data-pstar="1">1★</button>
            <button type="button" class="gbtn gbtn-secondary gbtn-xs ${inst.star === 2 ? 'is-active' : ''}" data-pstar="2">2★</button>
            <button type="button" class="gbtn gbtn-secondary gbtn-xs ${inst.star === 3 ? 'is-active' : ''}" data-pstar="3">3★</button>
            <button type="button" class="gbtn gbtn-action gbtn-xs" id="btn-prac-toggle-zone">${zoneToggleLbl}</button>
            <button type="button" class="gbtn gbtn-danger gbtn-xs" id="btn-prac-del-unit">Xoá</button>
            <button type="button" class="gbtn gbtn-secondary gbtn-xs" id="btn-prac-close-ed" title="Đóng">✕</button>
          </div>
        </div>
        <div class="prac-ed-items-row">
          <span class="prac-ed-lbl">Đang đeo (${items.length}/3 — chạm để tháo):</span>
          <div id="prac-equipped-list" class="prac-equipped-list"></div>
        </div>
        <div class="prac-ed-item-picker-wrap">
          <span class="prac-ed-lbl">Chạm món bên dưới để gắn nhanh (25 trang bị):</span>
          <div id="prac-item-icon-grid" class="prac-item-icon-grid"></div>
        </div>
      `;

      els.pracUnitEditor.querySelectorAll('[data-pstar]').forEach((btn) => {
        btn.addEventListener('click', () => {
          inst.star = Number(btn.dataset.pstar) || 1;
          Sfx.play('click');
          renderPracticeModal();
        });
      });
      const toggleZoneBtn = els.pracUnitEditor.querySelector('#btn-prac-toggle-zone');
      if (toggleZoneBtn) {
        toggleZoneBtn.addEventListener('click', () => {
          const bench = sel.side === 'player' ? practiceState.playerBench : practiceState.enemyBench;
          const board = sel.side === 'player' ? practiceState.playerBoard : practiceState.enemyBoard;
          if (sel.zone === 'bench') {
            const spot = findFirstEmptyPracCell(board, u);
            if (spot) {
              moveOrSwapPracticeUnit(sel, { side: sel.side, zone: 'board', row: spot.row, col: spot.col });
              renderPracticeModal();
            }
          } else {
            const freeIdx = bench.indexOf(null);
            if (freeIdx !== -1) {
              moveOrSwapPracticeUnit(sel, { side: sel.side, zone: 'bench', index: freeIdx });
              renderPracticeModal();
            } else {
              showLog('Hàng chờ dự bị đã đầy (10/10)!', true);
            }
          }
        });
      }
      const delBtn = els.pracUnitEditor.querySelector('#btn-prac-del-unit');
      if (delBtn) {
        delBtn.addEventListener('click', () => {
          setPracUnitAt(sel, null);
          practiceState.selectedLoc = null;
          Sfx.play('sell');
          renderPracticeModal();
        });
      }
      const closeEdBtn = els.pracUnitEditor.querySelector('#btn-prac-close-ed');
      if (closeEdBtn) {
        closeEdBtn.addEventListener('click', () => {
          practiceState.selectedLoc = null;
          renderPracticeModal();
        });
      }
      const eqList = els.pracUnitEditor.querySelector('#prac-equipped-list');
      if (items.length === 0) {
        eqList.innerHTML = '<span class="prac-ed-empty">Chưa đeo món nào</span>';
      } else {
        items.forEach((itId, idx) => {
          const chip = document.createElement('button');
          chip.type = 'button';
          chip.className = 'prac-eq-chip';
          const it = DATA.getItemById(itId);
          chip.appendChild(createItemIconEl(itId, 'size-xs'));
          const sp = document.createElement('span');
          sp.textContent = `${it ? it.name : itId} ×`;
          chip.appendChild(sp);
          ItemTooltip.bindElement(chip, itId);
          chip.addEventListener('click', () => {
            inst.items.splice(idx, 1);
            Sfx.play('click');
            renderPracticeModal();
          });
          eqList.appendChild(chip);
        });
      }
      const itemGrid = els.pracUnitEditor.querySelector('#prac-item-icon-grid');
      if (itemGrid) {
        DATA.ITEMS.forEach((it) => {
          const ibtn = document.createElement('button');
          ibtn.type = 'button';
          ibtn.className = `prac-pick-item-btn type-${it.type}`;
          ibtn.disabled = items.length >= 3;
          ibtn.appendChild(createItemIconEl(it.id, 'size-sm'));
          ItemTooltip.bindElement(ibtn, it.id);
          ibtn.addEventListener('click', () => {
            if (inst.items.length < 3) {
              inst.items.push(it.id);
              Sfx.play('loot');
              renderPracticeModal();
            }
          });
          itemGrid.appendChild(ibtn);
        });
      }
    };

    const renderPracticeBoardSide = (container, board, side) => {
      if (!container) return;
      container.innerHTML = '';
      const isBossMode = side === 'enemy' && practiceState.enemyMode === 'boss';
      const bossDef = isBossMode ? DATA.getPveMonsterByRound(practiceState.bossRound) : null;

      for (let r = 0; r < CONFIG.BOARD_ROWS_PER_SIDE; r++) {
        for (let c = 0; c < CONFIG.BOARD_COLS; c++) {
          const cell = document.createElement('div');
          cell.className = 'board-cell';
          if (isBossMode && bossDef) {
            if (bossDef.sizeCells === 3 && r >= 0 && r <= 2 && c >= 3 && c <= 5) {
              cell.classList.add('is-boss-3x3-cell');
              if (r === 0 && c === 3) {
                cell.appendChild(createPveMonsterTokenEl(bossDef, { sizeCells: 3 }));
              }
            } else if (bossDef.sizeCells === 2 && (r === 1 || r === 2) && (c === 3 || c === 4)) {
              cell.classList.add('is-boss-2x2-cell');
              if (r === 1 && c === 3) {
                cell.appendChild(createPveMonsterTokenEl(bossDef, { sizeCells: 2 }));
              }
            } else if ((bossDef.sizeCells || 1) === 1 && r === 2 && c === 4) {
              cell.appendChild(createPveMonsterTokenEl(bossDef));
            }
          } else {
            const inst = board[r][c];
            const cellLoc = { side, zone: 'board', row: r, col: c };
            const isSel =
              practiceState.selectedLoc &&
              practiceState.selectedLoc.side === side &&
              practiceState.selectedLoc.zone === 'board' &&
              practiceState.selectedLoc.row === r &&
              practiceState.selectedLoc.col === c;
            if (isSel) cell.classList.add('is-selected');
            if (inst) {
              cell.appendChild(createUnitTokenEl(inst));
              cell.draggable = true;
              cell.addEventListener('dragstart', (e) => {
                pracDragSource = cellLoc;
                if (e.dataTransfer) {
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', JSON.stringify(cellLoc));
                }
                cell.classList.add('is-dragging');
              });
              cell.addEventListener('dragend', () => {
                pracDragSource = null;
                cell.classList.remove('is-dragging');
                document.querySelectorAll('.prac-board .drop-hover, .prac-bench-slot.drop-hover').forEach((el) => el.classList.remove('drop-hover'));
              });
            }

            cell.addEventListener('dragover', (e) => {
              if (!pracDragSource || pracDragSource.side !== side) return;
              e.preventDefault();
              cell.classList.add('drop-hover');
            });
            cell.addEventListener('dragleave', () => cell.classList.remove('drop-hover'));
            cell.addEventListener('drop', (e) => {
              e.preventDefault();
              cell.classList.remove('drop-hover');
              if (!pracDragSource || pracDragSource.side !== side) return;
              const src = pracDragSource;
              pracDragSource = null;
              if (moveOrSwapPracticeUnit(src, cellLoc)) renderPracticeModal();
            });

            cell.addEventListener('click', () => {
              practiceState.editingSide = side;
              // 1. Nếu đang có tướng được chọn cùng bên (từ bàn hoặc hàng chờ) -> dời hoặc đổi chỗ ngay!
              if (practiceState.selectedLoc && practiceState.selectedLoc.side === side) {
                if (isSel) {
                  practiceState.selectedLoc = null;
                  renderPracticeModal();
                } else {
                  if (moveOrSwapPracticeUnit(practiceState.selectedLoc, cellLoc)) {
                    renderPracticeModal();
                  }
                }
                return;
              }
              // 2. Chọn tướng trên ô để chỉnh sao/đồ hoặc di chuyển
              if (inst) {
                practiceState.pickedUnitId = null;
                practiceState.selectedLoc = cellLoc;
                renderPracticeModal();
                return;
              }
              // 3. Nếu ô trống & đang chọn tướng từ danh mục -> đặt vào ô
              if (practiceState.pickedUnitId && !inst) {
                if (countPracBoard(board) >= (CONFIG.MAX_LEVEL || 9)) {
                  showLog(`Mỗi đội tối đa ${CONFIG.MAX_LEVEL || 9} tướng!`, true);
                  return;
                }
                board[r][c] = {
                  uid: `prac_${practiceState.uidSeq++}`,
                  unitId: practiceState.pickedUnitId,
                  star: 1,
                  items: [],
                };
                practiceState.pickedUnitId = null;
                practiceState.selectedLoc = cellLoc;
                Sfx.play('place');
                renderPracticeModal();
              }
            });
          }
          container.appendChild(cell);
        }
      }
    };

    // Tìm ô trống hợp lý (tuyến trước cho tank/cận chiến, tuyến sau cho tầm xa) khi chạm đặt nhanh ở Luyện tập
    const findFirstEmptyPracCell = (board, unitDef) => {
      const frontClasses = ['thuan-ve', 'dau-tuong', 'hoa-linh', 'sat-thu'];
      const isFront = unitDef && frontClasses.includes(unitDef.classId);
      const rowOrder = isFront ? [0, 1, 2, 3] : [3, 2, 1, 0];
      const colOrder = [4, 3, 5, 2, 6, 1, 7, 0, 8];
      for (const r of rowOrder) {
        for (const c of colOrder) {
          if (!board[r][c]) return { row: r, col: c };
        }
      }
      return null;
    };

    const renderPracticeFactionChips = () => {
      if (!els.pracFactionChips) return;
      els.pracFactionChips.innerHTML = '';
      const allChip = document.createElement('button');
      allChip.type = 'button';
      allChip.className = `prac-fac-chip ${practiceState.factionFilter === 'all' ? 'is-active' : ''}`;
      allChip.textContent = 'Tất cả (68)';
      allChip.addEventListener('click', () => {
        practiceState.factionFilter = 'all';
        renderPracticeFactionChips();
        renderPracticeCatalog();
      });
      els.pracFactionChips.appendChild(allChip);

      Object.values(DATA.FACTIONS).forEach((f) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = `prac-fac-chip ${practiceState.factionFilter === f.id ? 'is-active' : ''}`;
        chip.style.setProperty('--fac-color', f.color);
        chip.innerHTML = `<span class="syn-chip-dot" style="background:${f.color}"></span>${f.name}`;
        chip.addEventListener('click', () => {
          practiceState.factionFilter = f.id;
          renderPracticeFactionChips();
          renderPracticeCatalog();
        });
        els.pracFactionChips.appendChild(chip);
      });
    };

    const renderPracticeCatalog = () => {
      if (!els.pracUnitCatalog) return;
      renderPracticeFactionChips();
      els.pracUnitCatalog.innerHTML = '';
      const list = DATA.UNITS.filter(
        (u) => practiceState.factionFilter === 'all' || u.faction === practiceState.factionFilter
      );
      list.forEach((u) => {
        const f = DATA.FACTIONS[u.faction];
        const cls = DATA.getClassById(u.classId);
        const card = document.createElement('button');
        card.type = 'button';
        card.className = `prac-cat-btn prac-unit-card cost-${u.cost}`;
        if (f) card.style.setProperty('--fac-color', f.color);
        if (practiceState.pickedUnitId === u.id) card.classList.add('is-selected');

        const av = document.createElement('div');
        av.className = 'prac-card-avatar';
        createSpriteOrPlaceholder(u, av);
        card.appendChild(av);

        const info = document.createElement('div');
        info.className = 'prac-card-info';
        info.innerHTML = `
          <div class="prac-card-name">${u.name}</div>
          <div class="prac-card-meta"><span style="color:${f ? f.color : '#fff'}">${f ? f.name : u.faction}</span> · ${cls ? cls.name : u.classId}</div>
        `;
        card.appendChild(info);

        const price = document.createElement('span');
        price.className = 'prac-card-cost coin-chip';
        price.textContent = `${u.cost}`;
        card.appendChild(price);

        card.addEventListener('click', () => {
          // Chạm thẻ tướng: đặt ngay vào ô trống đầu tiên của bên đang dựng (tối đa 9) + chọn luôn để chỉnh sao/đồ!
          const side = practiceState.enemyMode === 'boss' ? 'player' : practiceState.editingSide;
          const board = side === 'player' ? practiceState.playerBoard : practiceState.enemyBoard;
          if (countPracBoard(board) >= (CONFIG.MAX_LEVEL || 9)) {
            practiceState.pickedUnitId = u.id;
            showLog(`Bên ${side === 'player' ? 'Đội mình' : 'Đội địch'} đã đủ ${CONFIG.MAX_LEVEL || 9}/9 tướng! Hãy xoá bớt hoặc đổi bên.`, true);
            renderPracticeModal();
            return;
          }
          const spot = findFirstEmptyPracCell(board, u);
          if (spot) {
            board[spot.row][spot.col] = {
              uid: `prac_${practiceState.uidSeq++}`,
              unitId: u.id,
              star: 1,
              items: [],
            };
            practiceState.pickedUnitId = null;
            practiceState.selectedLoc = { side, zone: 'board', row: spot.row, col: spot.col };
            Sfx.play('place');
            renderPracticeModal();
          }
        });
        els.pracUnitCatalog.appendChild(card);
      });
    };

    const refreshPracticePresetDropdown = () => {
      if (!els.selPracPreset) return;
      const prevVal = els.selPracPreset.value;
      els.selPracPreset.innerHTML = '';

      const myList = PlayerPresets ? PlayerPresets.list() : [];
      const grpMine = document.createElement('optgroup');
      grpMine.label = `Đội hình của tôi (${myList.length}/${CONFIG.PRESETS_MAX_COUNT || 10})`;
      if (myList.length === 0) {
        const emptyOpt = document.createElement('option');
        emptyOpt.value = '';
        emptyOpt.disabled = true;
        emptyOpt.textContent = '— Chưa lưu mẫu nào —';
        grpMine.appendChild(emptyOpt);
      } else {
        myList.forEach((pr) => {
          const o = document.createElement('option');
          o.value = `my:${pr.name}`;
          o.textContent = `★ ${pr.name} (${pr.units.length} tướng)`;
          grpMine.appendChild(o);
        });
      }
      els.selPracPreset.appendChild(grpMine);

      const grpFac = document.createElement('optgroup');
      grpFac.label = 'Đội mẫu theo phe (10 phe)';
      Object.values(DATA.FACTIONS).forEach((f) => {
        const o = document.createElement('option');
        o.value = `fac:${f.id}`;
        o.textContent = `Phe: ${f.name}`;
        grpFac.appendChild(o);
      });
      els.selPracPreset.appendChild(grpFac);

      if (prevVal && Array.from(els.selPracPreset.options).some((o) => o.value === prevVal)) {
        els.selPracPreset.value = prevVal;
      } else {
        els.selPracPreset.value = 'fac:khoa-hoc';
      }
      if (els.btnPracDelPreset) {
        els.btnPracDelPreset.classList.toggle('hidden', !els.selPracPreset.value.startsWith('my:'));
      }
    };

    const renderPracticeModal = () => {
      if (els.practiceModalTitle) {
        const maxUnits = CONFIG.MAX_LEVEL || 9;
        const pCount = countPracBoard(practiceState.playerBoard);
        const eCount = countPracBoard(practiceState.enemyBoard);
        const enemyPart =
          practiceState.enemyMode === 'boss'
            ? `Boss V${practiceState.bossRound}`
            : `Đội địch ${eCount}/${maxUnits}`;
        els.practiceModalTitle.textContent = `DỰNG ĐỘI LUYỆN TẬP (${DATA.UNITS.length} TƯỚNG • Đội mình ${pCount}/${maxUnits} • ${enemyPart})`;
      }
      if (els.btnPracSidePlayer) els.btnPracSidePlayer.classList.toggle('is-active', practiceState.editingSide === 'player');
      if (els.btnPracSideEnemy) els.btnPracSideEnemy.classList.toggle('is-active', practiceState.editingSide === 'enemy');
      if (els.btnPracModeCustom) els.btnPracModeCustom.classList.toggle('is-active', practiceState.enemyMode === 'custom');
      if (els.btnPracModeBoss) els.btnPracModeBoss.classList.toggle('is-active', practiceState.enemyMode === 'boss');
      if (els.selPracBoss) {
        els.selPracBoss.classList.toggle('hidden', practiceState.enemyMode !== 'boss');
        els.selPracBoss.value = String(practiceState.bossRound);
      }

      // Trạng thái 2 nút Bóng ma của chính mình (Brief 11 Mục 6.2)
      const hasSnap = Boolean(BoardSnapshots && BoardSnapshots.getLatest());
      if (els.btnPracGhostBest) els.btnPracGhostBest.disabled = !hasSnap;
      if (els.btnPracGhostLast) els.btnPracGhostLast.disabled = !hasSnap;
      if (els.pracGhostHint) els.pracGhostHint.classList.toggle('hidden', hasSnap);

      if (els.pracSynPlayer) {
        els.pracSynPlayer.textContent = formatPracSynergySummary(practiceState.playerBoard, 'Đội mình');
      }
      if (els.pracSynEnemy) {
        if (practiceState.enemyMode === 'boss') {
          const boss = DATA.getPveMonsterByRound(practiceState.bossRound);
          els.pracSynEnemy.textContent = boss
            ? `Boss V${practiceState.bossRound}: ${boss.name} (HP ${boss.hp} / Công ${boss.atk} / Giáp ${boss.armor})`
            : 'Solo Boss';
        } else {
          els.pracSynEnemy.textContent = formatPracSynergySummary(practiceState.enemyBoard, 'Đội địch');
        }
      }
      renderPracticeBoardSide(els.pracBoardEnemy, practiceState.enemyBoard, 'enemy');
      renderPracticeBoardSide(els.pracBoardPlayer, practiceState.playerBoard, 'player');
      // Render Hàng chờ / khu dự bị cho bên đang dựng (Fix 3 Mục 7)
      if (els.pracBenchGrid) {
        const activeSide = practiceState.enemyMode === 'boss' ? 'player' : practiceState.editingSide;
        const bench = activeSide === 'player' ? practiceState.playerBench : practiceState.enemyBench;
        const cnt = bench.filter(Boolean).length;
        if (els.pracBenchLbl) {
          els.pracBenchLbl.textContent = `Dự bị ${activeSide === 'player' ? 'Đội mình' : 'Đội địch'} (${cnt}/${bench.length})`;
        }
        els.pracBenchGrid.innerHTML = '';
        bench.forEach((inst, idx) => {
          const slot = document.createElement('div');
          slot.className = `prac-bench-slot${inst ? ' has-unit' : ''}`;
          const slotLoc = { side: activeSide, zone: 'bench', index: idx };
          const isSel =
            practiceState.selectedLoc &&
            practiceState.selectedLoc.side === activeSide &&
            practiceState.selectedLoc.zone === 'bench' &&
            practiceState.selectedLoc.index === idx;
          if (isSel) slot.classList.add('is-selected');
          if (inst) {
            slot.appendChild(createUnitTokenEl(inst));
            slot.draggable = true;
            slot.addEventListener('dragstart', (e) => {
              pracDragSource = slotLoc;
              if (e.dataTransfer) {
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', JSON.stringify(slotLoc));
              }
              slot.classList.add('is-dragging');
            });
            slot.addEventListener('dragend', () => {
              pracDragSource = null;
              slot.classList.remove('is-dragging');
            });
          }
          slot.addEventListener('dragover', (e) => {
            if (!pracDragSource || pracDragSource.side !== activeSide) return;
            e.preventDefault();
            slot.classList.add('drop-hover');
          });
          slot.addEventListener('dragleave', () => slot.classList.remove('drop-hover'));
          slot.addEventListener('drop', (e) => {
            e.preventDefault();
            slot.classList.remove('drop-hover');
            if (!pracDragSource || pracDragSource.side !== activeSide) return;
            const src = pracDragSource;
            pracDragSource = null;
            if (moveOrSwapPracticeUnit(src, slotLoc)) renderPracticeModal();
          });
          slot.addEventListener('click', () => {
            if (practiceState.selectedLoc && practiceState.selectedLoc.side === activeSide) {
              if (isSel) {
                practiceState.selectedLoc = null;
                renderPracticeModal();
              } else if (moveOrSwapPracticeUnit(practiceState.selectedLoc, slotLoc)) {
                renderPracticeModal();
              }
              return;
            }
            if (inst) {
              practiceState.selectedLoc = slotLoc;
              renderPracticeModal();
            }
          });
          els.pracBenchGrid.appendChild(slot);
        });
      }
      renderPracticeUnitEditor();
      renderPracticeCatalog();
    };

    const openPracticeModal = () => {
      setPracticeModeActive(true);
      refreshPracticePresetDropdown();
      if (els.selPracFactionFilter && els.selPracFactionFilter.options.length === 0) {
        const allOpt = document.createElement('option');
        allOpt.value = 'all';
        allOpt.textContent = 'Tất cả 10 phe (68 tướng)';
        els.selPracFactionFilter.appendChild(allOpt);
        Object.values(DATA.FACTIONS).forEach((f) => {
          const o = document.createElement('option');
          o.value = f.id;
          o.textContent = f.name;
          els.selPracFactionFilter.appendChild(o);
        });
      }
      if (els.startModal) els.startModal.classList.add('hidden');
      if (els.gameoverModal) els.gameoverModal.classList.add('hidden');
      if (els.practiceModal) els.practiceModal.classList.remove('hidden');
      renderPracticeModal();
    };

    const startPracticeBattle = () => {
      if (countPracBoard(practiceState.playerBoard) === 0) {
        showLog('Đội của bạn chưa có tướng nào! Hãy đặt tướng hoặc nạp đội mẫu trước.', true);
        return;
      }
      if (practiceState.enemyMode === 'custom' && countPracBoard(practiceState.enemyBoard) === 0) {
        showLog('Đội địch chưa có tướng nào! Hãy dựng đội địch, nạp đội mẫu hoặc chọn Solo Boss.', true);
        return;
      }

      setPracticeModeActive(true);
      inPracticeBattle = true;
      if (els.practiceModal) els.practiceModal.classList.add('hidden');
      Game.state.phase = 'battle';
      els.boardStage.classList.remove('vfx-4cost-hit');
      renderControls();

      const isBoss = practiceState.enemyMode === 'boss';
      const pveMonster = isBoss ? DATA.getPveMonsterByRound(practiceState.bossRound) : null;
      const round = isBoss ? practiceState.bossRound : 10;

      const bState = Battle.start(
        practiceState.playerBoard,
        isBoss ? null : practiceState.enemyBoard,
        {
          pveMonster,
          round,
          speed: Settings ? Settings.getState().battleSpeed : 1,
          onUpdate: (st) => renderBattleFrame(st),
          onFinish: (st) => {
            renderBattleFrame(st);
            const label = st.outcome === 'win' ? 'THẮNG LUYỆN TẬP!' : st.outcome === 'lose' ? 'THUA LUYỆN TẬP!' : 'HOÀ (HẾT GIỜ)!';
            els.battleBanner.textContent = label;
            els.battleBanner.className = `battle-banner ${st.outcome}`;
            if (st.outcome === 'win') Sfx.play('win');
            else if (st.outcome === 'lose') Sfx.play('lose');

            const delayMs = st.skipped ? 120 : 1100;
            finishTimeoutId = setTimeout(() => {
              finishTimeoutId = null;
              els.boardStage.classList.remove('in-battle', 'vfx-4cost-hit');
              els.battleLayer.classList.add('hidden');
              els.battleTimer.classList.add('hidden');
              Game.state.phase = 'prep';
              renderControls();

              // Hiện kết quả & bảng thống kê từng tướng của trận luyện tập (KHÔNG chạm Rank/Lịch sử!)
              els.gameoverTitle.textContent = label;
              els.gameoverTitle.className = `gameover-title ${st.outcome}`;
              els.gameoverDesc.textContent = isBoss
                ? `Luyện tập Solo Boss: ${pveMonster.name} (Không tính Rank / Lịch sử)`
                : 'Luyện tập tự do 2 đội (Không tính Rank / Lịch sử)';
              if (els.gameoverRank) els.gameoverRank.textContent = 'Chế độ Luyện tập — 2 đội đã được giữ nguyên.';
              if (els.gameoverStandings) els.gameoverStandings.classList.add('hidden');
              els.gameoverStats.innerHTML = `<span class="stat-pill">Thời gian: ${st.elapsed.toFixed(1)}s</span>`;

              if (els.gameoverUnitTable) {
                const list = (st.units || [])
                  .filter((u) => u.team === 'player' && !u.isTurret && !u.isPveMonster)
                  .map((u) => ({
                    name: u.name,
                    star: u.star,
                    items: u.items || [],
                    damageDealt: Math.round((u.stats && u.stats.damageDealt) || 0),
                    damageTaken: Math.round((u.stats && u.stats.damageTaken) || 0),
                    healingDone: Math.round((u.stats && u.stats.healingDone) || 0),
                  }))
                  .sort((a, b) => b.damageDealt - a.damageDealt);
                els.gameoverUnitTable.innerHTML = '';
                if (list.length > 0) {
                  const table = document.createElement('table');
                  table.className = 'summary-table';
                  table.innerHTML = `<thead><tr><th>Tướng</th><th>ST gây</th><th>ST nhận</th><th>Hồi máu</th><th>Trang bị</th></tr></thead><tbody></tbody>`;
                  const tbody = table.querySelector('tbody');
                  const topDmg = list[0].damageDealt;
                  list.forEach((entry, idx) => {
                    const tr = document.createElement('tr');
                    const isMvp = idx === 0 && topDmg > 0;
                    if (isMvp) tr.className = 'summary-row-mvp';
                    const tdName = document.createElement('td');
                    tdName.innerHTML = `<b>${entry.name}</b> ${'★'.repeat(entry.star)}${isMvp ? '<span class="mvp-badge">MVP</span>' : ''}`;
                    const tdD = document.createElement('td'); tdD.style.color = '#facc15'; tdD.textContent = String(entry.damageDealt);
                    const tdT = document.createElement('td'); tdT.style.color = '#fca5a5'; tdT.textContent = String(entry.damageTaken);
                    const tdH = document.createElement('td'); tdH.style.color = '#4ade80'; tdH.textContent = String(entry.healingDone);
                    const tdI = document.createElement('td');
                    const ib = document.createElement('div'); ib.className = 'summary-items-cell';
                    entry.items.forEach((id) => ib.appendChild(createItemIconEl(id, 'size-sm')));
                    tdI.appendChild(ib);
                    tr.append(tdName, tdD, tdT, tdH, tdI);
                    tbody.appendChild(tr);
                  });
                  els.gameoverUnitTable.appendChild(table);
                }
              }

              if (els.btnPlayAgain) els.btnPlayAgain.textContent = '← Quay lại dựng đội';
              els.gameoverModal.classList.remove('hidden');
            }, delayMs);
          },
        }
      );

      setupBattleDom(bState);
      renderBattleFrame(bState);
    };

    CLVT.Practice = {
      state: practiceState,
      open: openPracticeModal,
      loadPreset: (side, factionId) => {
        const b = Game.buildPresetTeamForFaction(factionId);
        if (side === 'enemy') practiceState.enemyBoard = b;
        else practiceState.playerBoard = b;
        renderPracticeModal();
      },
      startBattle: startPracticeBattle,
    };

    const openSettingsModal = () => {
      if (Game.state && Game.state.phase === 'battle' && !Battle.paused) {
        Battle.setPaused(true);
        wasAutoPausedBySettings = true;
      } else {
        wasAutoPausedBySettings = false;
      }
      Bgm.syncUi();
      Sfx.syncUi();
      if (els.chkFloatText && Settings) {
        els.chkFloatText.checked = Boolean(Settings.getState().showFloatText);
      }
      if (els.chkBattleVfx && Settings) {
        els.chkBattleVfx.checked = Settings.getState().showBattleVfx !== false;
      }
      if (els.settingsModal) els.settingsModal.classList.remove('hidden');
    };

    const closeSettingsModal = () => {
      if (els.settingsModal) els.settingsModal.classList.add('hidden');
      if (wasAutoPausedBySettings && Game.state && Game.state.phase === 'battle') {
        Battle.setPaused(false);
        renderControls();
      }
      wasAutoPausedBySettings = false;
    };

    if (els.btnExitScout) {
      els.btnExitScout.addEventListener('click', () => {
        Game.state.scoutingId = null;
        renderAll();
      });
    }

    if (els.btnLobby1v1) els.btnLobby1v1.addEventListener('click', () => { Sfx.play('click'); openModeModal(); });
    if (els.btnLobby8p) els.btnLobby8p.addEventListener('click', () => { Sfx.play('click'); openLobbyModal(false); });
    if (els.btnLobbyTournament) els.btnLobbyTournament.addEventListener('click', () => { Sfx.play('click'); openLobbyModal(true); });
    if (els.btnOpenPractice) els.btnOpenPractice.addEventListener('click', () => { Sfx.play('click'); openPracticeModal(); });
    if (els.btnBackStart) els.btnBackStart.addEventListener('click', () => { Sfx.play('click'); openStartModal(); });
    if (els.btnLobbyBack) els.btnLobbyBack.addEventListener('click', () => { Sfx.play('click'); openStartModal(); });

    if (els.btnTournamentNext) {
      els.btnTournamentNext.addEventListener('click', () => {
        Sfx.play('click');
        if (Tournament && Tournament.advanceToNextMatch()) {
          if (els.tournamentModal) els.tournamentModal.classList.add('hidden');
          const ts = Tournament.state;
          startNewGame(CONFIG.MODE_8P, {
            preferredFaction: ts.preferredFaction,
            roster: ts.roster,
          });
        }
      });
    }
    if (els.btnTournamentExit) {
      els.btnTournamentExit.addEventListener('click', () => {
        Sfx.play('click');
        openStartModal();
      });
    }

    if (els.btnPracticeExit) els.btnPracticeExit.addEventListener('click', () => { Sfx.play('click'); openStartModal(); });
    if (els.btnPracSidePlayer) els.btnPracSidePlayer.addEventListener('click', () => { practiceState.editingSide = 'player'; renderPracticeModal(); });
    if (els.btnPracSideEnemy) els.btnPracSideEnemy.addEventListener('click', () => { practiceState.editingSide = 'enemy'; renderPracticeModal(); });
    if (els.btnPracModeCustom) els.btnPracModeCustom.addEventListener('click', () => { practiceState.enemyMode = 'custom'; renderPracticeModal(); });
    if (els.btnPracModeBoss) els.btnPracModeBoss.addEventListener('click', () => { practiceState.enemyMode = 'boss'; practiceState.editingSide = 'player'; renderPracticeModal(); });
    if (els.selPracBoss) els.selPracBoss.addEventListener('change', () => { practiceState.bossRound = Number(els.selPracBoss.value) || 30; renderPracticeModal(); });
    if (els.selPracFactionFilter) els.selPracFactionFilter.addEventListener('change', () => { practiceState.factionFilter = els.selPracFactionFilter.value; renderPracticeCatalog(); });
    if (els.btnPracLoadPreset) {
      els.btnPracLoadPreset.addEventListener('click', () => {
        Sfx.play('click');
        const val = els.selPracPreset ? els.selPracPreset.value : 'fac:khoa-hoc';
        let b = null;
        if (val.startsWith('my:') && PlayerPresets) {
          const name = val.slice(3);
          const found = PlayerPresets.list().find((x) => x.name === name);
          if (found) b = PlayerPresets.toBoard(found);
        } else if (val.startsWith('fac:')) {
          b = Game.buildPresetTeamForFaction(val.slice(4));
        }
        if (!b) return;
        if (practiceState.editingSide === 'enemy' && practiceState.enemyMode === 'custom') {
          practiceState.enemyBoard = b;
        } else {
          practiceState.playerBoard = b;
        }
        practiceState.selectedLoc = null;
        renderPracticeModal();
      });
    }
    if (els.selPracPreset) {
      els.selPracPreset.addEventListener('change', () => {
        if (els.btnPracDelPreset) {
          els.btnPracDelPreset.classList.toggle('hidden', !els.selPracPreset.value.startsWith('my:'));
        }
      });
    }
    if (els.btnPracSavePreset) {
      els.btnPracSavePreset.addEventListener('click', () => {
        if (!PlayerPresets) return;
        const targetBoard =
          practiceState.editingSide === 'enemy' && practiceState.enemyMode === 'custom'
            ? practiceState.enemyBoard
            : practiceState.playerBoard;
        if (countPracBoard(targetBoard) === 0) {
          showLog('Bàn cờ đang trống, không thể lưu đội hình.', true);
          return;
        }
        const syn = Game.computeSynergies(targetBoard);
        const topFac = (syn.factionList || []).sort((a, b) => b.count - a.count)[0];
        const defaultName = topFac ? `Đội ${topFac.name}` : 'Đội hình của tôi';
        const name = global.prompt('Nhập tên để lưu đội hình mẫu:', defaultName);
        if (!name || !name.trim()) return;
        let res = PlayerPresets.save(name, targetBoard, false);
        if (!res.ok && res.exists) {
          if (global.confirm(res.message)) {
            res = PlayerPresets.save(name, targetBoard, true);
          } else {
            return;
          }
        }
        showLog(res.message, !res.ok);
        refreshPracticePresetDropdown();
        if (res.ok && els.selPracPreset) {
          els.selPracPreset.value = `my:${res.preset.name}`;
          if (els.btnPracDelPreset) els.btnPracDelPreset.classList.remove('hidden');
        }
      });
    }
    if (els.btnPracDelPreset) {
      els.btnPracDelPreset.addEventListener('click', () => {
        if (!PlayerPresets || !els.selPracPreset) return;
        const val = els.selPracPreset.value;
        if (!val.startsWith('my:')) return;
        const name = val.slice(3);
        if (!global.confirm(`Bạn có chắc muốn xoá đội hình mẫu "${name}"?`)) return;
        PlayerPresets.remove(name);
        refreshPracticePresetDropdown();
      });
    }
    if (els.btnPracGhostBest) {
      els.btnPracGhostBest.addEventListener('click', () => {
        const snap = BoardSnapshots && BoardSnapshots.getStrongest();
        if (!snap) return;
        practiceState.enemyMode = 'custom';
        practiceState.enemyBoard = BoardSnapshots.toBoard(snap);
        practiceState.selectedLoc = null;
        showLog(`Đã nạp Bóng ma mạnh nhất (Vòng ${snap.round}, ❤ ${snap.hp}) làm đội địch!`, false);
        renderPracticeModal();
      });
    }
    if (els.btnPracGhostLast) {
      els.btnPracGhostLast.addEventListener('click', () => {
        const snap = BoardSnapshots && BoardSnapshots.getLatest();
        if (!snap) return;
        practiceState.enemyMode = 'custom';
        practiceState.enemyBoard = BoardSnapshots.toBoard(snap);
        practiceState.selectedLoc = null;
        showLog(`Đã nạp Bóng ma ván gần nhất (Vòng ${snap.round}) làm đội địch!`, false);
        renderPracticeModal();
      });
    }

    if (els.btnOpenQuestsStart) {
      els.btnOpenQuestsStart.addEventListener('click', () => {
        Sfx.play('click');
        renderQuestsModal('daily');
        if (els.questsModal) els.questsModal.classList.remove('hidden');
      });
    }
    if (els.tabQuestsDaily) els.tabQuestsDaily.addEventListener('click', () => { Sfx.play('click'); renderQuestsModal('daily'); });
    if (els.tabQuestsAch) els.tabQuestsAch.addEventListener('click', () => { Sfx.play('click'); renderQuestsModal('ach'); });
    if (els.btnCloseQuests) {
      els.btnCloseQuests.addEventListener('click', () => {
        Sfx.play('click');
        if (els.questsModal) els.questsModal.classList.add('hidden');
      });
    }
    if (els.questsModal) {
      els.questsModal.addEventListener('click', (e) => {
        if (e.target === els.questsModal) els.questsModal.classList.add('hidden');
      });
    }
    if (Quests) {
      Quests.setToastHandler((info) => {
        showQuestToast(info);
        syncRankBadges();
      });
    }
    if (els.btnPracClearSide) {
      els.btnPracClearSide.addEventListener('click', () => {
        if (practiceState.editingSide === 'enemy' && practiceState.enemyMode === 'custom') {
          practiceState.enemyBoard = mkEmptyPracBoard();
        } else {
          practiceState.playerBoard = mkEmptyPracBoard();
        }
        practiceState.selectedLoc = null;
        renderPracticeModal();
      });
    }
    if (els.btnPracFight) els.btnPracFight.addEventListener('click', () => { Sfx.play('click'); startPracticeBattle(); });
    if (els.btnOpenSettingsStart) els.btnOpenSettingsStart.addEventListener('click', () => { Sfx.play('click'); openSettingsModal(); });
    if (els.btnSettings) els.btnSettings.addEventListener('click', () => { Sfx.play('click'); openSettingsModal(); });
    if (els.btnCloseSettings) els.btnCloseSettings.addEventListener('click', () => { Sfx.play('click'); closeSettingsModal(); });
    if (els.settingsModal) {
      els.settingsModal.addEventListener('click', (e) => {
        if (e.target === els.settingsModal) closeSettingsModal();
      });
    }

    if (els.btnOpenCodexStart) {
      els.btnOpenCodexStart.addEventListener('click', () => {
        Sfx.play('click');
        renderCodexModal('units');
        if (els.codexModal) els.codexModal.classList.remove('hidden');
      });
    }
    if (els.tabCodexUnits) els.tabCodexUnits.addEventListener('click', () => { Sfx.play('click'); renderCodexModal('units'); });
    if (els.tabCodexItems) els.tabCodexItems.addEventListener('click', () => { Sfx.play('click'); renderCodexModal('items'); });
    if (els.btnCloseCodex) {
      els.btnCloseCodex.addEventListener('click', () => {
        Sfx.play('click');
        if (els.codexModal) els.codexModal.classList.add('hidden');
      });
    }
    if (els.codexModal) {
      els.codexModal.addEventListener('click', (e) => {
        if (e.target === els.codexModal) els.codexModal.classList.add('hidden');
      });
    }

    if (els.btnOpenHistoryStart) {
      els.btnOpenHistoryStart.addEventListener('click', () => {
        Sfx.play('click');
        renderHistoryModal();
        if (els.historyModal) els.historyModal.classList.remove('hidden');
      });
    }
    if (els.btnCloseHistory) {
      els.btnCloseHistory.addEventListener('click', () => {
        Sfx.play('click');
        if (els.historyModal) els.historyModal.classList.add('hidden');
      });
    }
    if (els.historyModal) {
      els.historyModal.addEventListener('click', (e) => {
        if (e.target === els.historyModal) els.historyModal.classList.add('hidden');
      });
    }
    if (els.btnClearHistory) {
      els.btnClearHistory.addEventListener('click', () => {
        if (!MatchHistory) return;
        const ok = global.confirm('Bạn có chắc muốn xoá toàn bộ lịch sử đấu và đưa thống kê về 0?');
        if (!ok) return;
        MatchHistory.clear();
        renderHistoryModal();
      });
    }

    els.btnReset.addEventListener('click', () => startNewGame());
    els.btnPlayAgain.addEventListener('click', () => {
      if (inPracticeBattle) {
        inPracticeBattle = false;
        els.btnPlayAgain.textContent = 'Chơi lại';
        els.gameoverModal.classList.add('hidden');
        openPracticeModal();
        return;
      }
      startNewGame();
    });
    if (els.btnMode) els.btnMode.addEventListener('click', openStartModal);
    if (els.btnChangeMode) {
      els.btnChangeMode.addEventListener('click', () => {
        inPracticeBattle = false;
        els.btnPlayAgain.textContent = 'Chơi lại';
        els.gameoverModal.classList.add('hidden');
        openStartModal();
      });
    }
    if (els.btnStart1v1) {
      els.btnStart1v1.addEventListener('click', () => {
        Sfx.play('click');
        if (Tournament) Tournament.cancel();
        startNewGame(CONFIG.MODE_1V1, { preferredFaction: selectedPreferredFaction });
      });
    }
    if (els.btnStart8p) {
      els.btnStart8p.addEventListener('click', () => {
        Sfx.play('click');
        if (pendingLobbyIsTournament && Tournament) {
          const ts = Tournament.start(pendingLobbyRoster, selectedPreferredFaction);
          startNewGame(CONFIG.MODE_8P, {
            preferredFaction: ts.preferredFaction,
            roster: ts.roster,
          });
        } else {
          if (Tournament) Tournament.cancel();
          startNewGame(CONFIG.MODE_8P, {
            preferredFaction: selectedPreferredFaction,
            roster: pendingLobbyRoster,
          });
        }
      });
    }
  }

  function bootstrap() {
    cacheDom();
    if (Settings) {
      const cfg = Settings.load();
      Battle.setSpeed(cfg.battleSpeed);
    }
    Bgm.init();
    Sfx.init();
    if (MatchHistory) MatchHistory.load();
    if (PlayerPresets) PlayerPresets.load();
    if (BoardSnapshots) BoardSnapshots.load();
    if (Quests) Quests.load();
    Game.init(CONFIG.MODE_1V1);
    bindEvents();
    if (Rank) {
      const lbl = Rank.formatLabel();
      if (els.startRankBadge) els.startRankBadge.textContent = lbl;
      if (els.modeRankBadge) els.modeRankBadge.textContent = lbl;
    }
    if (Quests) {
      const frame = Quests.getSelectedFrame();
      const title = Quests.getState().selectedTitle;
      const defaultAvatar = (CONFIG.UI_THEME && CONFIG.UI_THEME.playerAvatarDefault) || 'sprites/e-lan.png';
      if (els.homePlayerAvatar) {
        els.homePlayerAvatar.src = defaultAvatar;
        els.homePlayerAvatar.className = `player-avatar-img frame-${frame.id}`;
      }
      if (els.hudPlayerAvatar) {
        els.hudPlayerAvatar.src = defaultAvatar;
        els.hudPlayerAvatar.className = `hud-avatar-img frame-${frame.id}`;
      }
      if (els.homePlayerTitle) {
        els.homePlayerTitle.textContent = `Danh hiệu: ${title || '—'}`;
        els.homePlayerTitle.classList.remove('hidden');
      }
    }
    showLog(Game.state.lastLog, false);
    renderAll();
    requestAnimationFrame(updateBoardCellSize);
  }

  document.addEventListener('DOMContentLoaded', bootstrap);

  CLVT.UI = { renderAll, showLog };
})(window);
