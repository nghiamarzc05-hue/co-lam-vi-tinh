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

  const els = {};
  let battleUnitEls = {}; // uid -> DOM node cache trong trận để mượt 60fps
  let finishTimeoutId = null;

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

    els.shopOdds = document.getElementById('shop-odds');
    els.shopGrid = document.getElementById('shop-grid');

    els.btnReroll = document.getElementById('btn-reroll');
    els.btnBuyXp = document.getElementById('btn-buy-xp');
    els.btnSell = document.getElementById('btn-sell');
    els.btnFight = document.getElementById('btn-fight');
    els.btnMode = document.getElementById('btn-mode');
    els.btnPool = document.getElementById('btn-pool');
    els.btnReset = document.getElementById('btn-reset');

    els.speedBtns = Array.from(document.querySelectorAll('.speed-btn'));
    els.btnPause = document.getElementById('btn-pause');
    els.btnSkip = document.getElementById('btn-skip');
    els.chkFloatText = document.getElementById('chk-float-text');
    els.btnBgmToggle = document.getElementById('btn-bgm-toggle');
    els.rngBgmVolume = document.getElementById('rng-bgm-volume');
    els.bgmVolumeLabel = document.getElementById('bgm-volume-label');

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

    els.modeModal = document.getElementById('mode-modal');
    els.modeRankBadge = document.getElementById('mode-rank-badge');
    els.btnStart1v1 = document.getElementById('btn-start-1v1');
    els.btnStart8p = document.getElementById('btn-start-8p');
  }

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
    return frame;
  }

  // Tải ảnh theo thứ tự: sprites/<id>.png -> sprites/<id_gach_duoi>.png -> assets/sprites/<id>.png -> placeholder
  function createSpriteOrPlaceholder(unit, container) {
    const faction = DATA.getFactionById(unit.faction);
    container.style.background = faction ? faction.bgColor : 'rgba(148,163,184,0.16)';

    const label = document.createElement('span');
    label.className = 'unit-placeholder-name';
    label.textContent = unit.name;

    const img = document.createElement('img');
    img.className = 'unit-sprite';
    img.alt = unit.name;
    img.style.display = 'none';

    const underscoreId = unit.id.replace(/-/g, '_');
    const candidates = [`${CONFIG.SPRITE_DIR}${unit.id}.png`];
    if (underscoreId !== unit.id) {
      candidates.push(`${CONFIG.SPRITE_DIR}${underscoreId}.png`);
    }
    if (CONFIG.SPRITE_FALLBACK_DIR) {
      candidates.push(`${CONFIG.SPRITE_FALLBACK_DIR}${unit.id}.png`);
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

  function createUnitTokenEl(inst) {
    const unit = DATA.getUnitById(inst.unitId);
    const token = document.createElement('div');
    token.className = `unit-token star-${inst.star}`;
    createSpriteOrPlaceholder(unit, token);

    const starBadge = document.createElement('span');
    starBadge.className = 'unit-star-badge';
    starBadge.textContent = '★'.repeat(inst.star);
    token.appendChild(starBadge);

    const costDot = document.createElement('span');
    costDot.className = 'unit-cost-dot';
    costDot.textContent = `${unit.cost}v`;
    token.appendChild(costDot);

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
        els.rngBgmVolume.value = String(isMuted ? 0 : pct);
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

  function renderHeader() {
    const s = Game.state;
    const p = s.player;
    const b = s.bot;

    if (els.modeBadge) {
      const is8p = Game.isEightPlayerMode();
      els.modeBadge.textContent = is8p ? '8 người' : 'Đấu đơn';
      els.modeBadge.classList.toggle('is-8p', is8p);
    }

    if (els.rankBadge && Rank) {
      els.rankBadge.textContent = Rank.formatLabel();
    }

    const isPve = Game.isPveRound(s.round);
    const isMiniPve = Game.isMiniPveRound(s.round);
    const monster = isPve ? DATA.getPveMonsterByRound(s.round) : null;
    const miniWave = isMiniPve ? DATA.getPveMiniWaveByRound(s.round) : null;

    if (isPve && monster) {
      els.roundBadge.textContent = `Vòng ${s.round} • ${monster.isBoss ? 'BOSS' : 'PvE'}: ${monster.name}`;
      els.roundBadge.classList.add('is-pve');
      els.enemyName.textContent = monster.name;
      els.enemyBoardLabel.textContent = `Quái Vòng ${s.round}: ${monster.name} (HP ${monster.hp} / Công ${monster.atk})`;
    } else if (isMiniPve && miniWave) {
      els.roundBadge.textContent = `Vòng ${s.round} • Quái nhỏ: ${miniWave.name}`;
      els.roundBadge.classList.add('is-pve');
      els.enemyName.textContent = miniWave.name;
      els.enemyBoardLabel.textContent = `Quái nhỏ Vòng ${s.round}: ${miniWave.count}× ${miniWave.name} (HP ${miniWave.hp})`;
    } else {
      els.roundBadge.textContent = `Vòng ${s.round} • PvP`;
      els.roundBadge.classList.remove('is-pve');
      els.enemyName.textContent = b.name;
      els.enemyBoardLabel.textContent =
        s.phase === 'battle'
          ? `Đội hình ${b.name} (${Game.getBoardUnitCount(b)} tướng)`
          : `Đội hình ${b.name} (chỉ hiện khi vào trận)`;
    }

    els.playerHp.textContent = `❤ ${p.hp}`;
    els.playerGold.textContent = `🪙 ${p.gold}`;
    els.playerInterest.textContent = `+${Game.calculateInterest(p.gold)} lãi`;
    els.playerLevel.textContent = `Lv.${p.level}`;

    if (p.level >= CONFIG.MAX_LEVEL) {
      els.playerXp.textContent = 'XP MAX';
    } else {
      els.playerXp.textContent = `XP ${p.xp}/${Game.getXpNeeded(p.level)}`;
    }

    if (p.winStreak > 0) {
      els.playerStreak.textContent = `Chuỗi thắng: ${p.winStreak}`;
    } else if (p.lossStreak > 0) {
      els.playerStreak.textContent = `Chuỗi thua: ${p.lossStreak}`;
    } else {
      els.playerStreak.textContent = 'Chuỗi: 0';
    }

    els.botHp.textContent = `❤ ${b.hp}`;
    els.botGold.textContent = `🪙 ${b.gold}`;
    els.botLevel.textContent = `Lv.${b.level}`;

    els.boardCapLabel.textContent = `Sân: ${Game.getBoardUnitCount(p)} / ${p.level}`;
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
    if (!Game.isEightPlayerMode()) {
      els.standingsPanel.classList.add('hidden');
      if (els.scoutBanner) els.scoutBanner.classList.add('hidden');
      return;
    }

    els.standingsPanel.classList.remove('hidden');
    const scoutTarget = getScoutTarget();
    if (els.scoutBanner) {
      if (scoutTarget) {
        const fInfo = scoutTarget.mainFaction && DATA.FACTIONS[scoutTarget.mainFaction];
        const fTxt = fInfo ? ` • Phe: ${fInfo.name}` : '';
        els.scoutBanner.classList.remove('hidden');
        els.scoutBannerText.textContent = `👁️ Đang xem: ${scoutTarget.name} (❤ ${scoutTarget.hp} • Lv.${scoutTarget.level} • 🪙 ${scoutTarget.gold}${fTxt}) — Chỉ xem`;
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
      if (!entry.isPlayer && isPvp && entry.alive && playerOppId === entry.id) {
        row.classList.add('is-next-opp');
      }

      const oppMark =
        !entry.isPlayer && isPvp && entry.alive && playerOppId === entry.id
          ? s.player.isGhostOpponent
            ? ' 👻'
            : ' ⚔'
          : '';
      const statusTxt = entry.alive ? `❤ ${entry.hp}` : `☠ V${entry.eliminatedRound || '?'}`;

      row.innerHTML = `
        <span class="standing-rank">#${entry.rank}</span>
        <span class="standing-name">${entry.isPlayer ? 'Bạn' : entry.name}${oppMark}</span>
        <span class="standing-hp ${entry.alive ? '' : 'is-dead'}">${statusTxt}</span>
      `;
      row.title = entry.isPlayer
        ? 'Bấm để về bàn của bạn'
        : entry.alive
        ? `Bấm để xem đội hình ${entry.name} (chỉ xem)`
        : `${entry.name} đã bị loại ở Vòng ${entry.eliminatedRound || '?'}`;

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
        // Ô địch (trên): khi scouting thì để trống; bình thường hiện quái PvE
        const enemyCell = document.createElement('div');
        enemyCell.className = 'board-cell';
        if (!isScouting && isPve && monster) {
          if (monster.sizeCells === 2 && (r === 1 || r === 2) && (c === 3 || c === 4)) {
            enemyCell.classList.add('is-boss-2x2-cell');
            if (r === 1 && c === 3) {
              const pveEl = document.createElement('div');
              pveEl.className = 'pve-token is-boss';
              pveEl.title = `${monster.name} (2×2) — ${monster.desc}`;
              pveEl.innerHTML = `<span class="unit-placeholder-name">${monster.name} (2×2)</span>`;
              enemyCell.appendChild(pveEl);
            }
          } else if ((monster.sizeCells || 1) === 1 && r === 2 && c === 4) {
            const pveEl = document.createElement('div');
            pveEl.className = `pve-token${monster.isBoss ? ' is-boss' : ''}`;
            pveEl.title = `${monster.name} — ${monster.desc}`;
            pveEl.innerHTML = `<span class="unit-placeholder-name">${monster.name}</span>`;
            enemyCell.appendChild(pveEl);
          }
        } else if (!isScouting && isMiniPve && miniWave && r === 2 && (c === 2 || c === 4 || c === 6)) {
          const miniEl = document.createElement('div');
          miniEl.className = 'pve-token';
          miniEl.title = `${miniWave.name} — HP ${miniWave.hp}, Công ${miniWave.atk}, Giáp ${miniWave.armor}`;
          miniEl.innerHTML = `<span class="unit-placeholder-name">${miniWave.name}</span>`;
          enemyCell.appendChild(miniEl);
        }
        els.boardEnemy.appendChild(enemyCell);

        // Ô bàn cờ dưới (của mình, hoặc của bên đang xem đội hình)
        const playerCell = document.createElement('div');
        playerCell.className = 'board-cell';
        if (isScouting) playerCell.classList.add('is-scout-readonly');
        const playerInst = viewActor.board[r][c];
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

        playerCell.addEventListener('click', () => {
          if (!isPrep || isScouting) return;
          const targetLoc = { zone: 'board', row: r, col: c };
          if (s.selectedItemIndex != null) {
            if (playerInst) {
              const res = Game.equipItem(p, s.selectedItemIndex, targetLoc);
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
      if (isScouting) slotEl.classList.add('is-scout-readonly');

      const isSelected = !isScouting && s.selected && s.selected.zone === 'bench' && s.selected.index === i;
      if (isSelected) slotEl.classList.add('is-selected');

      if (inst) {
        slotEl.classList.add('has-unit');
        slotEl.appendChild(createUnitTokenEl(inst));
      }

      slotEl.addEventListener('click', () => {
        if (isScouting) return;
        const targetLoc = { zone: 'bench', index: i };
        if (isPrep && s.selectedItemIndex != null) {
          if (inst) {
            const res = Game.equipItem(p, s.selectedItemIndex, targetLoc);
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

    els.inventoryCount.textContent = `${inv.length} món`;
    els.inventoryGrid.innerHTML = '';

    if (inv.length === 0) {
      els.inventoryGrid.innerHTML =
        '<span class="inventory-empty">Chưa có trang bị — thắng vòng Quái/Boss để nhận!</span>';
      return;
    }

    inv.forEach((itemId, idx) => {
      const it = DATA.getItemById(itemId);
      if (!it) return;
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `item-chip type-${it.type}`;
      if (s.selectedItemIndex === idx) chip.classList.add('is-selected');
      chip.appendChild(createItemIconEl(itemId, 'size-sm'));
      const nameSpan = document.createElement('span');
      nameSpan.textContent = it.name;
      chip.appendChild(nameSpan);
      chip.title = `${it.statsText} | ${it.passiveName}: ${it.passiveDesc}`;

      chip.addEventListener('click', () => {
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

      els.inventoryGrid.appendChild(chip);
    });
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
        <span class="inspector-name">${unit.name} (${inst.star}★)</span>
        <div class="inspector-tags">
          <span class="tag" style="color:${faction.color}">${faction.name}</span>
          <span class="tag">${cls.name}</span>
          <span class="tag" style="color:#fbbf24">${unit.cost} vàng</span>
          <span class="tag">Bể còn: ${poolLeft}</span>
          <span class="tag">Đồ: ${items.length}/${CONFIG.MAX_ITEMS_PER_UNIT}</span>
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
    els.btnFight.textContent = isBattle ? 'Đang đấu...' : s.pendingItemPick ? 'Chọn đồ...' : 'Đấu';

    if (els.btnPause) {
      els.btnPause.disabled = !isBattle;
      els.btnPause.textContent = Battle.paused ? 'Tiếp tục' : 'Tạm dừng';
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
    els.shopOdds.textContent = `Lv.${p.level}: 1v ${odds[0]}% · 2v ${odds[1]}% · 3v ${odds[2]}% · 4v ${odds[3]}%`;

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
      footerEl.innerHTML = `<span class="shop-price">🪙 ${unit.cost}</span><span class="shop-pool-left">x${poolLeft}</span>`;

      card.appendChild(avatar);
      card.appendChild(nameEl);
      card.appendChild(metaEl);
      card.appendChild(footerEl);

      card.addEventListener('click', () => {
        const res = Game.buyFromShop(p, idx);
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
    wrap.className = `combat-unit team-${u.team}${u.sizeCells === 2 ? ' is-size-2x2' : ''}`;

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

    const token = document.createElement('div');
    if (u.isPveMonster) {
      token.className = `combat-token pve-token${u.isBoss ? ' is-boss' : ''}`;
      token.innerHTML = `<span class="unit-placeholder-name">${u.name}</span>`;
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
        u.sizeCells === 2
          ? 1.0
          : u.isPveMonster
          ? u.isBoss
            ? 1.2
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

    // 2. Vẽ hiệu ứng SVG (vùng cháy, AoE, tia bắn)
    let svgHtml = '';
    bState.zones.forEach((z) => {
      const cx = (z.x + 0.5) * 100;
      const cy = (z.y + 0.5) * 100;
      const r = z.radius * 100;
      svgHtml += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="rgba(244,63,94,0.22)" stroke="rgba(251,146,60,0.75)" stroke-width="4" stroke-dasharray="10 6" />`;
    });

    bState.effects.forEach((ef) => {
      const prog = (now - ef.createdAt) / ef.duration;
      const opacity = Math.max(0, 1 - prog);
      if (ef.type === 'beam') {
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
    els.battleSvg.innerHTML = svgHtml;

    // 3. Chữ sát thương / hồi máu / khiên chặn bay lên (tôn trọng cài đặt bật/tắt số bay)
    els.battleFloats.innerHTML = '';
    const showFloats = !Settings || Settings.getState().showFloatText;
    if (showFloats) {
      bState.floatTexts.forEach((ft) => {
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
              <td>${st.isPlayer ? '<b>Bạn</b>' : st.name}</td>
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
                <th>Người chơi / Bot</th>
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
      els.synergyList.innerHTML = '<span class="synergy-empty">Đặt tướng lên sân để kích Synergy Phe (3-4-5) & Nghề (2-3-4)</span>';
      return;
    }

    // Phe (3-4-5, mốc 5 mới hiện kích ẩn)
    syn.factionList.forEach((f) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'syn-chip';
      if (f.hiddenActive) chip.classList.add('is-hidden-unlocked');
      else if (f.tier > 0) chip.classList.add('is-active');

      const nextCap = f.count < 3 ? 3 : f.count < 4 ? 4 : 5;
      const bonusTxt = f.statBonus > 0 ? ` +${Math.round(f.statBonus * 100)}%` : '';
      const hiddenTxt = f.hiddenActive ? ` ★ ${f.hiddenName}` : '';
      const counterNote =
        f.id === 'thien-su'
          ? ' • Khắc phe: ×2 ST qua lại với Hỗn Mang.'
          : f.id === 'hon-mang'
          ? ' • Khắc phe: ×2 ST qua lại với Thiên Sứ.'
          : '';
      chip.innerHTML = `<span style="color:${f.color}">●</span> ${f.name} ${f.count}/${nextCap}${bonusTxt}${hiddenTxt}`;
      if (f.tier > 0 && !f.hiddenActive) {
        chip.style.borderColor = f.color;
      }

      chip.addEventListener('click', () => {
        if (f.hiddenActive) {
          showLog(
            `Phe ${f.name} (${f.count}/5): +${Math.round(f.statBonus * 100)}% HP/Công • KÍCH ẨN [${f.hiddenName}]: ${f.hiddenDesc}${counterNote}`
          );
        } else {
          const fDef = DATA.getFactionById(f.id);
          const tiersTxt =
            fDef && fDef.sizeType === 5
              ? 'Phe 5 loài — Mốc 3 (+15%) · Mốc 4 (+25%) · Mốc 5 (+35% + Kích ẩn bí mật).'
              : 'Phe 8 loài — Mốc 3 (+10%) · Mốc 4 (+20%) · Mốc 5 (+35% + Kích ẩn bí mật).';
          showLog(`Phe ${f.name} (${f.count}/5): ${tiersTxt}${counterNote}`);
        }
      });

      els.synergyList.appendChild(chip);
    });

    // Nghề (2-3-4, mốc 4 mới hiện kích ẩn)
    syn.classList.forEach((c) => {
      const cDef = DATA.getClassById(c.id);
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'syn-chip';
      if (c.hiddenActive) chip.classList.add('is-hidden-unlocked');
      else if (c.tier > 0) chip.classList.add('is-active');

      const nextCap = c.count < 2 ? 2 : c.count < 3 ? 3 : 4;
      const hiddenTxt = c.hiddenActive ? ` ★ ${c.hiddenName}` : '';
      chip.textContent = `${c.name} ${c.count}/${nextCap}${hiddenTxt}`;

      chip.addEventListener('click', () => {
        if (c.hiddenActive) {
          showLog(
            `Nghề ${c.name} (${c.count}/4): ${cDef.synergy[3].label} • KÍCH ẨN [${c.hiddenName}]: ${c.hiddenDesc}`
          );
        } else {
          showLog(
            `Nghề ${c.name} (${c.count}/4): Mốc 2 (${cDef.synergy[2].label}) · Mốc 3 (${cDef.synergy[3].label}) · Mốc 4 (Kích ẩn bí mật).`
          );
        }
      });

      els.synergyList.appendChild(chip);
    });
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
  }

  function bindEvents() {
    els.btnReroll.addEventListener('click', () => {
      const res = Game.rerollShop(Game.state.player);
      showLog(res.message, !res.ok);
      renderAll();
    });

    els.btnBuyXp.addEventListener('click', () => {
      const res = Game.buyXp(Game.state.player);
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
        showLog(Game.state.lastLog, false);
      } else {
        showLog(res.message, true);
      }
      renderAll();
    });

    els.btnFight.addEventListener('click', startBattleFlow);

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

    const startNewGame = (mode) => {
      if (finishTimeoutId) {
        clearTimeout(finishTimeoutId);
        finishTimeoutId = null;
      }
      Battle.stop();
      els.boardStage.classList.remove('in-battle');
      els.battleLayer.classList.add('hidden');
      els.battleTimer.classList.add('hidden');
      els.gameoverModal.classList.add('hidden');
      els.lootModal.classList.add('hidden');
      if (els.modeModal) els.modeModal.classList.add('hidden');
      const targetMode = mode || (Game.state && Game.state.mode) || CONFIG.MODE_1V1;
      Game.init(targetMode);
      showLog(Game.state.lastLog, false);
      renderAll();
    };

    const openModeModal = () => {
      if (els.modeRankBadge && Rank) {
        els.modeRankBadge.textContent = Rank.formatLabel();
      }
      if (els.modeModal) els.modeModal.classList.remove('hidden');
    };

    if (els.btnExitScout) {
      els.btnExitScout.addEventListener('click', () => {
        Game.state.scoutingId = null;
        renderAll();
      });
    }

    els.btnReset.addEventListener('click', () => startNewGame());
    els.btnPlayAgain.addEventListener('click', () => startNewGame());
    if (els.btnMode) els.btnMode.addEventListener('click', openModeModal);
    if (els.btnChangeMode) {
      els.btnChangeMode.addEventListener('click', () => {
        els.gameoverModal.classList.add('hidden');
        openModeModal();
      });
    }
    if (els.btnStart1v1) {
      els.btnStart1v1.addEventListener('click', () => startNewGame(CONFIG.MODE_1V1));
    }
    if (els.btnStart8p) {
      els.btnStart8p.addEventListener('click', () => startNewGame(CONFIG.MODE_8P));
    }
  }

  function bootstrap() {
    cacheDom();
    if (Settings) {
      const cfg = Settings.load();
      Battle.setSpeed(cfg.battleSpeed);
    }
    Bgm.init();
    Game.init(CONFIG.MODE_1V1);
    bindEvents();
    if (els.modeRankBadge && Rank) {
      els.modeRankBadge.textContent = Rank.formatLabel();
    }
    showLog(Game.state.lastLog, false);
    renderAll();
  }

  document.addEventListener('DOMContentLoaded', bootstrap);

  CLVT.UI = { renderAll, showLog };
})(window);
