/* =========================================================
   js/engine.js - 核心游戏状态机、48格支路图移动、3选1事件抽卡、相互针对与个人技能
   ========================================================= */
window.XJY = window.XJY || {};

window.XJY.Engine = (function () {
  const {
    BOARD_TILES,
    POLICY_CARDS,
    MARKET_CARDS,
    SKILLS,
    FORKS,
    getNextTileId,
    getPrevTileId,
    Audio,
    Online
  } = window.XJY;

  let state = null;
  let onChangeCb = null;
  let aiTimer = null;

  function setOnChange(cb) {
    onChangeCb = cb;
  }

  function getState() {
    return state;
  }

  function notify(syncToCloud = true) {
    if (onChangeCb && state) onChangeCb(state);
    if (syncToCloud && state && state.mode === "online" && Online.getRoomCode()) {
      Online.pushGameState(state).catch((e) => console.error("同步状态失败:", e));
    }
    scheduleAIIfNeeded();
  }

  function applyRemoteState(remoteState) {
    if (!remoteState) return;
    remoteState.players = remoteState.players || [];
    remoteState.tilesState = remoteState.tilesState || {};
    remoteState.logs = remoteState.logs || [];
    if (remoteState.auction) {
      remoteState.auction.passedIds = remoteState.auction.passedIds || [];
    }
    if (remoteState.pendingEventChoice && remoteState.pendingEventChoice.options) {
      remoteState.pendingEventChoice.options = remoteState.pendingEventChoice.options;
    }
    state = remoteState;
    if (onChangeCb) onChangeCb(state);
    scheduleAIIfNeeded();
  }

  function addLog(text, kind = "normal") {
    if (!state) return;
    state.logs = state.logs || [];
    state.logs.unshift({
      id: Date.now() + Math.random(),
      text,
      kind,
      turn: state.turnCount
    });
    if (state.logs.length > 90) state.logs.length = 90;
    state.lastTicker = text;
  }

  function getTileById(id) {
    return BOARD_TILES.find((t) => t.id === id) || BOARD_TILES[0];
  }

  function initGame(seats, startCash = 25000, mode = "local") {
    clearTimeout(aiTimer);
    const players = seats.map((s, idx) => ({
      id: s.id || "p_" + idx,
      clientId: s.clientId || null,
      name: (s.name || ("大佬" + (idx + 1))).trim(),
      avatar: s.avatar || "👑",
      color: s.color || "#d4af37",
      quote: s.quote || "地产帝国，由此启航！",
      skillId: s.skillId || "leverage",
      skillCooldown: 0,
      isAI: !!s.isAI,
      cash: Number(startCash) || 25000,
      pos: 0,
      branchDir: null,
      inJail: false,
      jailTurns: 0,
      jailCards: 0,
      bankrupt: false
    }));

    const tilesState = {};
    BOARD_TILES.forEach((t) => {
      if (t.type === "property" || t.type === "infra" || t.type === "finance") {
        tilesState[t.id] = { ownerId: null, houses: 0, mortgaged: false };
      }
    });

    state = {
      mode,
      players,
      tilesState,
      turnIndex: 0,
      turnCount: 1,
      freeParkingPool: 2000,
      dice: [1, 6],
      doublesCount: 0,
      hasRolled: false,
      phase: "ready", // ready | rolled | fork | eventPick | eventTarget | buyPrompt | auction | debt | finished
      pendingFork: null, // { playerId, forkTileId, remainingSteps, allowExtraRoll, lastDie }
      pendingEventChoice: null, // { playerId, type, label, options: [card,card,card], revealedIndex, chosenCard }
      pendingPurchaseTileId: null,
      pendingDebt: null,
      auction: null,
      winnerId: null,
      lastMove: null,
      lastEvent: null,
      lastTicker: "开盘大吉！新增十字中轴支路（共 57 格）与个人技能，请首位大佬掷骰子！",
      logs: []
    };

    addLog(`🏛️ 开盘大吉！${players.length} 位大佬入场，初始资金 ¥${startCash.toLocaleString()}（十字 57 格）。`, "good");
    notify(mode === "online");
    return state;
  }

  function getPlayer(id) {
    return state ? state.players.find((p) => p.id === id) : null;
  }

  function getCurrentPlayer() {
    if (!state || !state.players.length) return null;
    return state.players[state.turnIndex];
  }

  function canControlPlayer(player) {
    if (!state || !player || player.bankrupt) return false;
    if (player.isAI) return false;
    if (state.mode === "local") return true;
    return player.clientId === Online.getClientId();
  }

  function canDriveAI() {
    if (!state) return false;
    if (state.mode === "local") return true;
    return Online.isHost();
  }

  function getOwnedTiles(playerId) {
    const res = [];
    BOARD_TILES.forEach((t) => {
      const ts = state.tilesState[t.id];
      if (ts && ts.ownerId === playerId) res.push(t);
    });
    return res;
  }

  function getGroupTiles(group) {
    return BOARD_TILES.filter((t) => t.group === group);
  }

  function hasMonopoly(playerId, group) {
    const groupTiles = getGroupTiles(group);
    if (!groupTiles.length) return false;
    return groupTiles.every((t) => {
      const ts = state.tilesState[t.id];
      return ts && ts.ownerId === playerId && !ts.mortgaged;
    });
  }

  function getBuyPrice(player, tile) {
    if (!tile || !tile.price) return 0;
    if (player && player.skillId === "prime_location") {
      return Math.floor(tile.price * 0.9);
    }
    return tile.price;
  }

  function getBuildCost(player, tile) {
    if (!tile || !tile.houseCost) return 0;
    if (player && player.skillId === "five_star") {
      return Math.floor(tile.houseCost * 0.85);
    }
    return tile.houseCost;
  }

  function getNetWorth(playerId) {
    const p = getPlayer(playerId);
    if (!p || p.bankrupt) return 0;
    let total = p.cash;
    getOwnedTiles(playerId).forEach((t) => {
      const ts = state.tilesState[t.id];
      total += ts.mortgaged ? Math.floor(t.price * 0.5) : t.price;
      if (ts.houses > 0 && t.houseCost) {
        total += ts.houses * t.houseCost;
      }
    });
    return total;
  }

  function calcRent(tile, diceSum) {
    const ts = state.tilesState[tile.id];
    if (!ts || !ts.ownerId || ts.mortgaged) return 0;
    const ownerId = ts.ownerId;
    const owner = getPlayer(ownerId);
    let rent = 0;

    if (tile.type === "infra") {
      const count = getGroupTiles("infra").filter(
        (t) => state.tilesState[t.id]?.ownerId === ownerId && !state.tilesState[t.id]?.mortgaged
      ).length;
      rent = [0, 250, 500, 1000, 2000][count] || 250;
    } else if (tile.type === "finance") {
      const count = getGroupTiles("finance").filter(
        (t) => state.tilesState[t.id]?.ownerId === ownerId && !state.tilesState[t.id]?.mortgaged
      ).length;
      rent = diceSum * (count >= 2 ? 100 : 40);
    } else if (tile.type === "property") {
      if (ts.houses > 0) {
        rent = tile.rents[ts.houses];
      } else {
        const base = tile.rents[0];
        rent = hasMonopoly(ownerId, tile.group) ? base * 2 : base;
      }
    }

    // 潘石屹被动技能：核心收租公 +20%
    if (owner && owner.skillId === "soho_rent" && rent > 0) {
      rent = Math.round(rent * 1.2);
    }
    return rent;
  }

  // ==================== 个人主动技能 ====================
  function canUseActiveSkill(player) {
    if (!player || player.bankrupt) return false;
    const sk = SKILLS[player.skillId];
    if (!sk || sk.type !== "active") return false;
    return (player.skillCooldown || 0) <= 0;
  }

  function useActiveSkill(playerId, targetId = null) {
    const p = getPlayer(playerId);
    if (!p || !canUseActiveSkill(p)) return { ok: false, msg: "技能冷却中或为被动技能" };
    const sk = SKILLS[p.skillId];

    if (p.skillId === "leverage") {
      p.cash += 1500;
      p.skillCooldown = sk.cooldown;
      Audio.cash();
      addLog(`🔥 ${p.name} 发动技能【${sk.name}】，申请高杠杆过桥资金 +¥1,500！`, "good");
      notify();
      return { ok: true, msg: "已获得 ¥1,500 过桥资金！" };
    }
    if (p.skillId === "small_target") {
      p.cash += 1800;
      p.skillCooldown = sk.cooldown;
      Audio.cash();
      addLog(`🎯 ${p.name} 发动技能【${sk.name}】，副业套现 +¥1,800！`, "good");
      notify();
      return { ok: true, msg: "已获得 ¥1,800 现金！" };
    }
    if (p.skillId === "white_knight") {
      p.jailCards += 1;
      p.skillCooldown = sk.cooldown;
      Audio.buy();
      addLog(`🛡️ ${p.name} 发动技能【${sk.name}】，获得 1 张「白衣骑士担保函」！`, "good");
      notify();
      return { ok: true, msg: "已获得 1 张白衣骑士担保函！" };
    }
    if (p.skillId === "wild_growth") {
      const target = getPlayer(targetId);
      if (!target || target.bankrupt || target.id === p.id) {
        return { ok: false, msg: "请选择一名有效的目标玩家" };
      }
      const pay = Math.min(target.cash, 600);
      target.cash -= pay;
      p.cash += pay;
      p.skillCooldown = sk.cooldown;
      Audio.cash();
      addLog(`⚡ ${p.name} 发动技能【${sk.name}】，向 ${target.name} 收取咨询费 ¥${pay}！`, "warn");
      notify();
      return { ok: true, msg: `已向 ${target.name} 收取 ¥${pay} 咨询费！` };
    }
    if (p.skillId === "dollar_bond") {
      const fromPool = Math.min(state.freeParkingPool || 0, 1200);
      state.freeParkingPool = Math.max(0, (state.freeParkingPool || 0) - fromPool);
      const gain = Math.max(1000, fromPool);
      p.cash += gain;
      p.skillCooldown = sk.cooldown;
      Audio.cash();
      addLog(`💵 ${p.name} 发动技能【${sk.name}】，获得应急展期资金 ¥${gain.toLocaleString()}！`, "good");
      notify();
      return { ok: true, msg: `已获得 ¥${gain.toLocaleString()} 应急资金！` };
    }
    if (p.skillId === "short_seller") {
      const target = getPlayer(targetId);
      if (!target || target.bankrupt || target.id === p.id) {
        return { ok: false, msg: "请选择一名有效的目标玩家" };
      }
      p.skillCooldown = sk.cooldown;
      addLog(`📉 ${p.name} 发动技能【${sk.name}】，做空报告重创 ${target.name}，迫使其补缴 ¥1,000！`, "warn");
      chargePlayer(target, 1000, null, `${p.name} 的做空狙击罚款`, true);
      notify();
      return { ok: true, msg: `已向 ${target.name} 发起做空狙击！` };
    }
    if (p.skillId === "whitelist_report") {
      const target = getPlayer(targetId);
      if (!target || target.bankrupt || target.id === p.id) {
        return { ok: false, msg: "请选择一名有效的目标玩家" };
      }
      p.skillCooldown = sk.cooldown;
      sendToJail(target, `${p.name} 发动【实名举报】`);
      notify();
      return { ok: true, msg: `已将 ${target.name} 送入限制高消费！` };
    }
    if (p.skillId === "swap_pos") {
      const target = getPlayer(targetId);
      if (!target || target.bankrupt || target.id === p.id) {
        return { ok: false, msg: "请选择一名有效的目标玩家" };
      }
      const tmp = p.pos;
      p.pos = target.pos;
      target.pos = tmp;
      const tmpDir = p.branchDir || null;
      p.branchDir = target.branchDir || null;
      target.branchDir = tmpDir;
      p.skillCooldown = sk.cooldown;
      Audio.card();
      addLog(`🔄 ${p.name} 发动技能【${sk.name}】，与 ${target.name} 互换了棋盘位置！`, "warn");
      notify();
      return { ok: true, msg: `已与 ${target.name} 互换位置！` };
    }
    return { ok: false, msg: "未知技能" };
  }

  // ==================== 债务与破产 ====================
  function chargePlayer(player, amount, creditorId, reason, isFine = false) {
    let finalAmount = amount;
    // 王石被动技能：合规守望者（税费/罚款减半）
    if (isFine && !creditorId && player.skillId === "mountain_man") {
      finalAmount = Math.floor(amount * 0.5);
      addLog(`⚖️ ${player.name} 的【合规守望者】生效，${reason}减免 50% 至 ¥${finalAmount.toLocaleString()}！`, "good");
    }
    if (finalAmount <= 0) return true;
    if (player.cash >= finalAmount) {
      player.cash -= finalAmount;
      if (creditorId) {
        const cred = getPlayer(creditorId);
        if (cred && !cred.bankrupt) cred.cash += finalAmount;
      } else {
        state.freeParkingPool += finalAmount;
      }
      Audio.cash();
      addLog(`💸 ${player.name} 支付了 ¥${finalAmount.toLocaleString()}（${reason}）。`, "warn");
      return true;
    }

    Audio.warn();
    state.pendingDebt = {
      playerId: player.id,
      amount: finalAmount,
      creditorId: creditorId || null,
      reason
    };
    state.phase = "debt";
    addLog(`🚨 ${player.name} 资金链告急！需支付 ¥${finalAmount.toLocaleString()}（${reason}），当前现金仅 ¥${player.cash.toLocaleString()}。`, "warn");
    return false;
  }

  function payPendingDebt() {
    if (!state || !state.pendingDebt) return false;
    const { playerId, amount, creditorId, reason } = state.pendingDebt;
    const p = getPlayer(playerId);
    if (!p || p.cash < amount) return false;

    p.cash -= amount;
    if (creditorId) {
      const cred = getPlayer(creditorId);
      if (cred && !cred.bankrupt) cred.cash += amount;
    } else {
      state.freeParkingPool += amount;
    }
    state.pendingDebt = null;
    state.phase = state.hasRolled ? "rolled" : "ready";
    Audio.cash();
    addLog(`✅ ${p.name} 筹款成功，偿还了 ¥${amount.toLocaleString()}（${reason}）！`, "good");
    notify();
    return true;
  }

  function declareBankruptcy(playerId) {
    const p = getPlayer(playerId);
    if (!p || p.bankrupt) return;

    const creditorId = state.pendingDebt && state.pendingDebt.playerId === playerId
      ? state.pendingDebt.creditorId
      : null;
    const creditor = creditorId ? getPlayer(creditorId) : null;

    getOwnedTiles(playerId).forEach((t) => {
      const ts = state.tilesState[t.id];
      if (creditor && !creditor.bankrupt) {
        ts.ownerId = creditor.id;
      } else {
        ts.ownerId = null;
        ts.houses = 0;
        ts.mortgaged = false;
      }
    });

    if (creditor && !creditor.bankrupt) {
      creditor.cash += Math.max(0, p.cash);
      creditor.jailCards += p.jailCards;
      addLog(`💥 ${p.name} 宣告破产清盘！全部剩余资产被 ${creditor.name} 接管！`, "warn");
    } else {
      addLog(`💥 ${p.name} 宣告破产清盘！名下地块全部由银行收回。`, "warn");
    }

    p.cash = 0;
    p.jailCards = 0;
    p.bankrupt = true;
    Audio.warn();

    if (state.pendingDebt && state.pendingDebt.playerId === playerId) {
      state.pendingDebt = null;
    }

    const alive = state.players.filter((x) => !x.bankrupt);
    if (alive.length === 1) {
      state.winnerId = alive[0].id;
      state.phase = "finished";
      Audio.win();
      addLog(`👑 商业帝国尘埃落定！${alive[0].name} 成为最终的中国地产之王！`, "good");
      notify();
      return;
    }

    if (getCurrentPlayer().id === playerId) {
      advanceTurnInternal();
    } else {
      state.phase = state.hasRolled ? "rolled" : "ready";
    }
    notify();
  }

  // ==================== 掷骰子与图路径（含分叉路口摇骰子） ====================
  function rollDice() {
    if (!state || state.phase !== "ready") return;
    const p = getCurrentPlayer();
    if (!p || p.bankrupt) return;

    const d1 = Math.floor(Math.random() * 6) + 1;
    const d2 = Math.floor(Math.random() * 6) + 1;
    const sum = d1 + d2;
    const isDouble = d1 === d2;
    state.dice = [d1, d2];
    Audio.dice();

    if (p.inJail) {
      if (isDouble) {
        p.inJail = false;
        p.jailTurns = 0;
        addLog(`🎲 ${p.name} 掷出对子 [${d1}+${d2}]，解除【限制高消费】！`, "good");
        stepPlayerAlongPath(p, sum, false, null);
      } else {
        p.jailTurns += 1;
        if (p.jailTurns >= 3) {
          p.inJail = false;
          p.jailTurns = 0;
          addLog(`⛓️ ${p.name} 限高满 3 回合，强制缴纳 ¥500 执行款解除。`, "warn");
          const ok = chargePlayer(p, 500, null, "限高执行款", true);
          if (ok) stepPlayerAlongPath(p, sum, false, null);
        } else {
          state.hasRolled = true;
          state.phase = "rolled";
          addLog(`⛓️ ${p.name} 未出对子，继续留在限制高消费（${p.jailTurns}/3）。`);
        }
      }
      notify();
      return;
    }

    if (isDouble) {
      state.doublesCount += 1;
      if (state.doublesCount >= 3) {
        sendToJail(p, "连续三次对子，杠杆过高触发监管调查");
        state.hasRolled = true;
        state.phase = "rolled";
        notify();
        return;
      }
      addLog(`🎲 ${p.name} 掷出对子 [${d1}+${d2}=${sum}]！本次行动后可再掷一次！`, "good");
    } else {
      state.doublesCount = 0;
      addLog(`🎲 ${p.name} 掷出 [${d1}+${d2}=${sum}]。`);
    }

    stepPlayerAlongPath(p, sum, isDouble, null);
    notify();
  }

  function stepPlayerAlongPath(p, steps, allowExtraRoll, firstForkChoice) {
    const path = [p.pos];
    let cur = p.pos;
    let remaining = steps;
    let passedGo = false;
    let choiceForCur = firstForkChoice;

    while (remaining > 0) {
      // 如果当前处于分叉路口，且尚未决定方向，则停在这里等玩家摇骰子决定支路！
      if (FORKS[cur] && !choiceForCur) {
        p.pos = cur;
        if (passedGo) {
          p.cash += 2000;
          Audio.cash();
          addLog(`🏦 ${p.name} 经过【银行放贷】，获得银行授信 ¥2,000！`, "good");
        }
        state.lastMove = path.length > 1 ? {
          id: Date.now() + "_" + Math.random().toString(36).slice(2, 6),
          playerId: p.id,
          path,
          ts: Date.now()
        } : null;
        state.pendingFork = {
          playerId: p.id,
          forkTileId: cur,
          remainingSteps: remaining,
          allowExtraRoll,
          lastDie: null
        };
        state.phase = "fork";
        addLog(`⇄ ${p.name} 到达分叉路口【${getTileById(cur).name}】，剩余 ${remaining} 步！请摇骰子决定走主路还是【${FORKS[cur].branchName}】。`);
        return;
      }

      if (FORKS[cur] && choiceForCur === "branch") {
        p.branchDir = FORKS[cur].branchDir;
      }
      if (cur >= 40 && !p.branchDir) {
        p.branchDir = (cur >= 49 && cur <= 56) ? "north" : "east";
      }
      const next = getNextTileId(cur, choiceForCur || "main", p.branchDir);
      choiceForCur = null;
      if (next < 40) p.branchDir = null;
      if (cur === 39 && next === 0) passedGo = true;
      cur = next;
      path.push(cur);
      remaining -= 1;
    }

    p.pos = cur;
    if (passedGo) {
      const goBonus = p.skillId === "bailout_master" ? 2800 : 2000;
      p.cash += goBonus;
      Audio.cash();
      addLog(`🏦 ${p.name} 经过【银行放贷】，获得银行授信 ¥${goBonus.toLocaleString()}${p.skillId === "bailout_master" ? "（大而不倒+¥800）" : ""}！`, "good");
    }

    state.lastMove = {
      id: Date.now() + "_" + Math.random().toString(36).slice(2, 6),
      playerId: p.id,
      path,
      ts: Date.now()
    };
    state.hasRolled = !allowExtraRoll;
    state.phase = allowExtraRoll ? "ready" : "rolled";

    resolveLanding(p, getTileById(cur), state.dice[0] + state.dice[1]);
  }

  function resolveForkRoll() {
    if (!state || state.phase !== "fork" || !state.pendingFork) return null;
    const fork = state.pendingFork;
    const p = getPlayer(fork.playerId);
    const die = Math.floor(Math.random() * 6) + 1;
    const isBranch = die % 2 === 0;
    const choice = isBranch ? "branch" : "main";
    const forkInfo = FORKS[fork.forkTileId];

    Audio.dice();
    addLog(`🎲 分叉判定：${p.name} 摇出 ${die} 点（${isBranch ? "偶数 → 进入支路【" + forkInfo.branchName + "】" : "奇数 → 继续走主路"}），继续前进 ${fork.remainingSteps} 步！`, "good");

    state.pendingFork = null;
    stepPlayerAlongPath(p, fork.remainingSteps, fork.allowExtraRoll, choice);
    notify();
    return { die, isBranch };
  }

  function moveDirectToTarget(p, targetTileId, allowExtraRoll) {
    const path = [p.pos];
    let cur = p.pos;
    let passedGo = false;
    let guard = 0;
    while (cur !== targetTileId && guard < 45) {
      const next = getNextTileId(cur, "main");
      if (cur === 39 && next === 0) passedGo = true;
      cur = next;
      path.push(cur);
      guard += 1;
    }
    p.pos = targetTileId;
    if (targetTileId < 40) p.branchDir = null;
    if (passedGo) {
      const goBonus = p.skillId === "bailout_master" ? 2800 : 2000;
      p.cash += goBonus;
      Audio.cash();
      addLog(`🏦 ${p.name} 经过【银行放贷】，获得银行授信 ¥${goBonus.toLocaleString()}${p.skillId === "bailout_master" ? "（大而不倒+¥800）" : ""}！`, "good");
    }
    state.lastMove = {
      id: Date.now() + "_" + Math.random().toString(36).slice(2, 6),
      playerId: p.id,
      path,
      ts: Date.now()
    };
    state.hasRolled = !allowExtraRoll;
    state.phase = allowExtraRoll ? "ready" : "rolled";
    resolveLanding(p, getTileById(targetTileId), state.dice[0] + state.dice[1]);
  }

  function sendToJail(p, reason) {
    p.pos = 10;
    p.branchDir = null;
    p.inJail = true;
    p.jailTurns = 0;
    state.doublesCount = 0;
    Audio.warn();
    addLog(`🚨 ${p.name} 因「${reason}」被列入【限制高消费】！`, "warn");
  }

  function resolveLanding(p, tile, diceSum) {
    if (tile.type === "go") {
      addLog(`🏦 ${p.name} 停留在【银行放贷】。`);
      return;
    }
    if (tile.type === "hub") {
      p.cash += 500;
      Audio.cash();
      addLog(`🏛️ ${p.name} 停留在【中央金融枢纽】，领取十字过境分红 ¥500！`, "good");
      return;
    }
    if (tile.type === "jail") {
      addLog(`👀 ${p.name} 路过【限制高消费】探视同行。`);
      return;
    }
    if (tile.type === "gotojail") {
      sendToJail(p, "资金链断裂");
      state.hasRolled = true;
      state.phase = "rolled";
      return;
    }
    if (tile.type === "parking") {
      const pool = state.freeParkingPool;
      if (pool > 0) {
        p.cash += pool;
        state.freeParkingPool = 0;
        Audio.buy();
        addLog(`💰 ${p.name} 抽调【预售监管资金池】，一次性领走 ¥${pool.toLocaleString()}！`, "good");
      } else {
        addLog(`💰 ${p.name} 来到【预售监管资金池】，池内暂无资金。`);
      }
      return;
    }
    if (tile.type === "tax") {
      chargePlayer(p, tile.amount, null, tile.name, true);
      return;
    }
    if (tile.type === "policy" || tile.type === "market") {
      startEventCardPick(p, tile.type);
      return;
    }

    const ts = state.tilesState[tile.id];
    if (!ts.ownerId) {
      state.pendingPurchaseTileId = tile.id;
      state.phase = "buyPrompt";
      const price = getBuyPrice(p, tile);
      addLog(`🏗️ ${p.name} 到达无主地块【${tile.name}】（成交价 ¥${price.toLocaleString()}）。`);
      return;
    }
    if (ts.ownerId === p.id) {
      addLog(`🏠 ${p.name} 视察了自家项目【${tile.name}】。`);
      return;
    }
    if (ts.mortgaged) {
      addLog(`🔒 【${tile.name}】当前已抵押变暗，免收租金。`);
      return;
    }

    const owner = getPlayer(ts.ownerId);
    let rent = calcRent(tile, diceSum);
    if (p.skillId === "rent_shield" && rent > 0) {
      rent = Math.round(rent * 0.8);
      addLog(`🧥 ${p.name} 的【金蝉脱壳】生效，租金减免至 8 折（¥${rent.toLocaleString()}）！`, "good");
    }
    chargePlayer(p, rent, owner.id, `向 ${owner.name} 支付【${tile.name}】租金`, false);
  }

  // ==================== 3选1 神秘事件抽卡 & 相互针对 ====================
  function startEventCardPick(p, type) {
    const deck = type === "policy" ? [...POLICY_CARDS] : [...MARKET_CARDS];
    // 洗牌取 3 张
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    const options = deck.slice(0, 3);
    const label = type === "policy" ? "📜 政策风向" : "📈 市场风云";
    Audio.card();
    state.pendingEventChoice = {
      id: Date.now() + "_" + Math.random().toString(36).slice(2, 6),
      playerId: p.id,
      type,
      label,
      options,
      revealedIndex: null,
      chosenCard: null
    };
    state.phase = "eventPick";
    addLog(`${label}：${p.name} 触发 3 选 1 神秘抽卡！`);
  }

  function pickEventCard(index) {
    if (!state || state.phase !== "eventPick" || !state.pendingEventChoice) return;
    const ev = state.pendingEventChoice;
    const card = ev.options[index];
    const p = getPlayer(ev.playerId);
    if (!card || !p) return;

    ev.revealedIndex = index;
    ev.chosenCard = card;
    Audio.card();
    addLog(`${ev.label}：${p.name} 翻开了 —— 「${card.text}」`);

    // 是否属于相互针对的卡牌，且有其他存活玩家？
    const others = state.players.filter((x) => !x.bankrupt && x.id !== p.id);
    const isTargetAction = ["target_tax", "target_jail", "target_steal", "target_swap"].includes(card.action);
    if (isTargetAction && others.length > 0) {
      state.phase = "eventTarget";
      notify();
      return;
    }

    // 立即结算非针对事件
    applyEventEffect(p, card, ev.label);
    state.lastEvent = {
      id: Date.now() + "_" + Math.random().toString(36).slice(2, 6),
      title: `${ev.label} · ${p.name}`,
      text: card.text,
      ts: Date.now()
    };
    state.pendingEventChoice = null;
    if (state.phase === "eventPick") {
      state.phase = state.hasRolled ? "rolled" : "ready";
    }
    notify();
  }

  function resolveEventTarget(targetId) {
    if (!state || state.phase !== "eventTarget" || !state.pendingEventChoice) return;
    const ev = state.pendingEventChoice;
    const p = getPlayer(ev.playerId);
    const target = getPlayer(targetId);
    const card = ev.chosenCard;
    if (!p || !target || !card) return;

    if (card.action === "target_tax") {
      chargePlayer(target, card.amount, null, `${p.name} 触发的${ev.label}`);
      addLog(`🎯 ${p.name} 针对了 ${target.name}，使其补缴 ¥${card.amount}！`, "warn");
    } else if (card.action === "target_jail") {
      sendToJail(target, `${p.name} 实名举报`);
    } else if (card.action === "target_steal") {
      const pay = Math.min(target.cash, card.amount);
      target.cash -= pay;
      p.cash += pay;
      Audio.cash();
      addLog(`🎯 ${p.name} 成功从 ${target.name} 抽取 ¥${pay}！`, "good");
    } else if (card.action === "target_swap") {
      const tmp = p.pos;
      p.pos = target.pos;
      target.pos = tmp;
      const tmpDir = p.branchDir || null;
      p.branchDir = target.branchDir || null;
      target.branchDir = tmpDir;
      Audio.card();
      addLog(`🔄 ${p.name} 与 ${target.name} 互换了棋盘位置！`, "warn");
    }

    state.pendingEventChoice = null;
    if (state.phase === "eventTarget") {
      state.phase = state.hasRolled ? "rolled" : "ready";
    }
    notify();
  }

  function applyEventEffect(p, card, label) {
    switch (card.action) {
      case "cash":
        p.cash += card.amount;
        Audio.cash();
        break;
      case "tax":
        chargePlayer(p, card.amount, null, label, true);
        break;
      case "jailcard":
        p.jailCards += 1;
        break;
      case "gotojail":
        sendToJail(p, label);
        state.hasRolled = true;
        state.phase = "rolled";
        break;
      case "move":
        moveDirectToTarget(p, card.target, !state.hasRolled);
        break;
      case "back": {
        const path = [p.pos];
        let cur = p.pos;
        for (let i = 0; i < card.steps; i++) {
          cur = getPrevTileId(cur, p.branchDir);
          if (cur < 40) p.branchDir = null;
          path.push(cur);
        }
        p.pos = cur;
        state.lastMove = {
          id: Date.now() + "_" + Math.random().toString(36).slice(2, 6),
          playerId: p.id,
          path,
          ts: Date.now()
        };
        state.phase = state.hasRolled ? "rolled" : "ready";
        resolveLanding(p, getTileById(cur), state.dice[0] + state.dice[1]);
        break;
      }
      case "repair": {
        let total = 0;
        getOwnedTiles(p.id).forEach((t) => {
          const h = state.tilesState[t.id].houses;
          if (h === 5) total += card.hotel;
          else if (h > 0) total += h * card.house;
        });
        if (total > 0) chargePlayer(p, total, null, "楼盘整改/保交楼费用", true);
        break;
      }
      case "payall": {
        const others = state.players.filter((x) => !x.bankrupt && x.id !== p.id);
        const total = others.length * card.amount;
        if (p.cash >= total) {
          p.cash -= total;
          others.forEach((o) => (o.cash += card.amount));
          addLog(`🧧 ${p.name} 向每位同行发放了 ¥${card.amount}。`);
        } else {
          chargePlayer(p, total, null, "同行公关红包", false);
        }
        break;
      }
      case "collectall": {
        const others = state.players.filter((x) => !x.bankrupt && x.id !== p.id);
        others.forEach((o) => {
          const pay = Math.min(o.cash, card.amount);
          o.cash -= pay;
          p.cash += pay;
        });
        Audio.cash();
        break;
      }
    }
  }

  // ==================== 拍地 & 司法拍卖 ====================
  function buyPendingProperty() {
    if (!state || state.phase !== "buyPrompt") return;
    const p = getCurrentPlayer();
    const tile = getTileById(state.pendingPurchaseTileId);
    const price = getBuyPrice(p, tile);
    if (!tile || p.cash < price) return;

    p.cash -= price;
    state.tilesState[tile.id].ownerId = p.id;
    state.pendingPurchaseTileId = null;
    state.phase = state.hasRolled ? "rolled" : "ready";
    Audio.buy();
    const tag = p.skillId === "prime_location" ? "（9折抄底）" : "";
    addLog(`🎉 ${p.name} 豪掷 ¥${price.toLocaleString()}${tag} 成功拿下【${tile.name}】！`, "good");
    notify();
  }

  function declinePendingProperty() {
    if (!state || state.phase !== "buyPrompt") return;
    const tileId = state.pendingPurchaseTileId;
    const tile = getTileById(tileId);
    state.pendingPurchaseTileId = null;

    const aliveIds = state.players.filter((x) => !x.bankrupt).map((x) => x.id);
    if (aliveIds.length < 2) {
      state.phase = state.hasRolled ? "rolled" : "ready";
      notify();
      return;
    }

    state.auction = {
      tileId,
      currentBid: Math.max(100, Math.floor(tile.price * 0.25)),
      highestBidderId: null,
      turnOrder: aliveIds,
      bidderIndex: 0,
      passedIds: []
    };
    state.phase = "auction";
    addLog(`🔨 【${tile.name}】流拍！立即开启全场司法公开拍卖，起拍价 ¥${state.auction.currentBid}！`, "warn");
    notify();
  }

  function advanceAuctionBidder() {
    const auc = state.auction;
    const active = auc.turnOrder.filter((id) => !auc.passedIds.includes(id));

    if (active.length === 0) {
      const tile = getTileById(auc.tileId);
      addLog(`🔨 【${tile.name}】无人出价，司法拍卖流标。`);
      state.auction = null;
      state.phase = state.hasRolled ? "rolled" : "ready";
      return;
    }
    if (active.length === 1 && auc.highestBidderId === active[0]) {
      finalizeAuction();
      return;
    }
    for (let step = 1; step <= auc.turnOrder.length; step++) {
      const nextIdx = (auc.bidderIndex + step) % auc.turnOrder.length;
      const nextId = auc.turnOrder[nextIdx];
      if (!auc.passedIds.includes(nextId)) {
        auc.bidderIndex = nextIdx;
        if (nextId === auc.highestBidderId) finalizeAuction();
        return;
      }
    }
  }

  function finalizeAuction() {
    const auc = state.auction;
    const tile = getTileById(auc.tileId);
    const winner = getPlayer(auc.highestBidderId);
    if (winner) {
      const finalBid = winner.skillId === "auction_shark" ? Math.floor(auc.currentBid * 0.85) : auc.currentBid;
      if (winner.cash >= finalBid) {
        winner.cash -= finalBid;
        state.tilesState[tile.id].ownerId = winner.id;
        Audio.buy();
        addLog(`🔨 成交！${winner.name} 以 ¥${finalBid.toLocaleString()}${winner.skillId === "auction_shark" ? "（法拍狙击85折）" : ""} 司法竞拍拿下【${tile.name}】！`, "good");
      }
    }
    state.auction = null;
    state.phase = state.hasRolled ? "rolled" : "ready";
  }

  function placeAuctionBid(increment) {
    if (!state || state.phase !== "auction" || !state.auction) return;
    const auc = state.auction;
    const bidder = getPlayer(auc.turnOrder[auc.bidderIndex]);
    const nextBid = auc.highestBidderId ? auc.currentBid + increment : Math.max(auc.currentBid, increment);
    if (!bidder || bidder.cash < nextBid) return;
    auc.currentBid = nextBid;
    auc.highestBidderId = bidder.id;
    Audio.cash();
    addLog(`🔨 ${bidder.name} 举牌报价 ¥${nextBid.toLocaleString()}！`);
    advanceAuctionBidder();
    notify();
  }

  function passAuction() {
    if (!state || state.phase !== "auction" || !state.auction) return;
    const auc = state.auction;
    const bidderId = auc.turnOrder[auc.bidderIndex];
    const bidder = getPlayer(bidderId);
    if (!auc.passedIds.includes(bidderId)) auc.passedIds.push(bidderId);
    addLog(`🔨 ${bidder.name} 放弃竞拍。`);
    advanceAuctionBidder();
    notify();
  }

  // ==================== 建楼 / 拆楼 / 抵押 / 赎回 ====================
  function canBuildHouse(playerId, tileId) {
    const tile = getTileById(tileId);
    const ts = state.tilesState[tileId];
    const p = getPlayer(playerId);
    if (!tile || tile.type !== "property" || !ts || ts.ownerId !== playerId) return false;
    if (ts.mortgaged || ts.houses >= 5) return false;
    if (!hasMonopoly(playerId, tile.group)) return false;
    if (p.cash < getBuildCost(p, tile)) return false;
    const groupTiles = getGroupTiles(tile.group);
    const minH = Math.min(...groupTiles.map((t) => state.tilesState[t.id].houses));
    return ts.houses <= minH;
  }

  function buildHouse(playerId, tileId) {
    if (!canBuildHouse(playerId, tileId)) return false;
    const tile = getTileById(tileId);
    const p = getPlayer(playerId);
    const cost = getBuildCost(p, tile);
    p.cash -= cost;
    state.tilesState[tileId].houses += 1;
    const lv = state.tilesState[tileId].houses === 5 ? "地标总部 🏨" : `${state.tilesState[tileId].houses} 栋住宅 🏠`;
    Audio.buy();
    addLog(`🏗️ ${p.name} 在【${tile.name}】加盖至 ${lv}（耗资 ¥${cost}）。`, "good");
    notify();
    return true;
  }

  function canSellHouse(playerId, tileId) {
    const tile = getTileById(tileId);
    const ts = state.tilesState[tileId];
    if (!tile || tile.type !== "property" || !ts || ts.ownerId !== playerId) return false;
    if (ts.houses <= 0) return false;
    const maxH = Math.max(...getGroupTiles(tile.group).map((t) => state.tilesState[t.id].houses));
    return ts.houses >= maxH;
  }

  function sellHouse(playerId, tileId) {
    if (!canSellHouse(playerId, tileId)) return false;
    const tile = getTileById(tileId);
    const p = getPlayer(playerId);
    const refund = Math.floor(tile.houseCost * 0.5);
    state.tilesState[tileId].houses -= 1;
    p.cash += refund;
    Audio.cash();
    addLog(`🏚️ ${p.name} 拆售【${tile.name}】1 栋建筑，回笼资金 ¥${refund}。`);
    notify();
    return true;
  }

  function canMortgage(playerId, tileId) {
    const tile = getTileById(tileId);
    const ts = state.tilesState[tileId];
    if (!ts || ts.ownerId !== playerId || ts.mortgaged) return false;
    if (tile.type === "property") {
      if (getGroupTiles(tile.group).some((t) => state.tilesState[t.id].houses > 0)) return false;
    }
    return true;
  }

  function mortgageTile(playerId, tileId) {
    if (!canMortgage(playerId, tileId)) return false;
    const tile = getTileById(tileId);
    const p = getPlayer(playerId);
    const loan = Math.floor(tile.price * (p.skillId === "mortgage_pro" ? 0.65 : 0.5));
    state.tilesState[tileId].mortgaged = true;
    p.cash += loan;
    Audio.cash();
    addLog(`🏦 ${p.name} 抵押【${tile.name}】（地块变暗且免收租金），融资获得 ¥${loan}。`);
    notify();
    return true;
  }

  function canUnmortgage(playerId, tileId) {
    const tile = getTileById(tileId);
    const ts = state.tilesState[tileId];
    const p = getPlayer(playerId);
    if (!ts || ts.ownerId !== playerId || !ts.mortgaged) return false;
    return p.cash >= Math.floor(tile.price * 0.55);
  }

  function unmortgageTile(playerId, tileId) {
    if (!canUnmortgage(playerId, tileId)) return false;
    const tile = getTileById(tileId);
    const p = getPlayer(playerId);
    const cost = Math.floor(tile.price * 0.55);
    p.cash -= cost;
    state.tilesState[tileId].mortgaged = false;
    Audio.buy();
    addLog(`🔓 ${p.name} 支付 ¥${cost} 赎回了【${tile.name}】，恢复正常收租！`, "good");
    notify();
    return true;
  }

  // ==================== 限制高消费（出狱） ====================
  function payJailFine() {
    const p = getCurrentPlayer();
    if (!p || !p.inJail || p.cash < 500) return false;
    p.cash -= 500;
    state.freeParkingPool += 500;
    p.inJail = false;
    p.jailTurns = 0;
    Audio.cash();
    addLog(`💳 ${p.name} 缴纳 ¥500 执行款，解除【限制高消费】！`, "good");
    notify();
    return true;
  }

  function useJailCard() {
    const p = getCurrentPlayer();
    if (!p || !p.inJail || p.jailCards <= 0) return false;
    p.jailCards -= 1;
    p.inJail = false;
    p.jailTurns = 0;
    Audio.buy();
    addLog(`🛡️ ${p.name} 使用「白衣骑士担保函」，解除【限制高消费】！`, "good");
    notify();
    return true;
  }

  // ==================== 资产并购谈判 ====================
  function executeTrade(fromId, toId, { offerCash, offerTiles, offerCards, reqCash, reqTiles, reqCards }) {
    const from = getPlayer(fromId);
    const to = getPlayer(toId);
    if (!from || !to || from.bankrupt || to.bankrupt) return { ok: false, msg: "交易对象无效" };
    if (from.cash < offerCash || to.cash < reqCash) return { ok: false, msg: "现金不足" };
    if (from.jailCards < offerCards || to.jailCards < reqCards) return { ok: false, msg: "担保函数量不足" };

    if (to.isAI) {
      const giveVal = offerCash + offerCards * 500 + offerTiles.reduce((s, id) => s + getTileById(id).price, 0);
      const takeVal = reqCash + reqCards * 500 + reqTiles.reduce((s, id) => s + getTileById(id).price, 0);
      if (giveVal < takeVal * 0.95) {
        addLog(`🤝 ${to.name} 拒绝了 ${from.name} 的并购报价。`);
        notify();
        return { ok: false, msg: `${to.name} 认为你的报价偏低，拒绝了本次并购！` };
      }
    }

    from.cash = from.cash - offerCash + reqCash;
    to.cash = to.cash - reqCash + offerCash;
    from.jailCards = from.jailCards - offerCards + reqCards;
    to.jailCards = to.jailCards - reqCards + offerCards;

    offerTiles.forEach((id) => { state.tilesState[id].ownerId = to.id; });
    reqTiles.forEach((id) => { state.tilesState[id].ownerId = from.id; });

    Audio.buy();
    addLog(`🤝 并购达成！${from.name} 与 ${to.name} 完成了资产重组交易！`, "good");
    notify();
    return { ok: true, msg: "并购交易已成功交割！" };
  }

  // ==================== 结束回合 ====================
  function advanceTurnInternal() {
    const n = state.players.length;
    for (let i = 1; i <= n; i++) {
      const next = (state.turnIndex + i) % n;
      if (!state.players[next].bankrupt) {
        if (next <= state.turnIndex) state.turnCount += 1;
        state.turnIndex = next;
        const np = state.players[next];
        if (np.skillCooldown > 0) np.skillCooldown -= 1;
        break;
      }
    }
    state.hasRolled = false;
    state.doublesCount = 0;
    state.phase = "ready";
  }

  function endTurn() {
    if (!state || state.phase !== "rolled") return;
    advanceTurnInternal();
    notify();
  }

  // ==================== AI 智能托管 ====================
  function scheduleAIIfNeeded() {
    clearTimeout(aiTimer);
    if (!state || state.phase === "finished" || !canDriveAI()) return;

    if (state.phase === "fork" && state.pendingFork) {
      const fp = getPlayer(state.pendingFork.playerId);
      if (fp && fp.isAI) {
        aiTimer = setTimeout(() => resolveForkRoll(), 800);
      }
      return;
    }

    if (state.phase === "eventPick" && state.pendingEventChoice) {
      const ep = getPlayer(state.pendingEventChoice.playerId);
      if (ep && ep.isAI) {
        aiTimer = setTimeout(() => pickEventCard(Math.floor(Math.random() * 3)), 850);
      }
      return;
    }

    if (state.phase === "eventTarget" && state.pendingEventChoice) {
      const ep = getPlayer(state.pendingEventChoice.playerId);
      if (ep && ep.isAI) {
        const others = state.players.filter((x) => !x.bankrupt && x.id !== ep.id);
        others.sort((a, b) => getNetWorth(b.id) - getNetWorth(a.id));
        if (others.length) {
          aiTimer = setTimeout(() => resolveEventTarget(others[0].id), 850);
        }
      }
      return;
    }

    if (state.phase === "auction" && state.auction) {
      const bidder = getPlayer(state.auction.turnOrder[state.auction.bidderIndex]);
      if (bidder && bidder.isAI) {
        aiTimer = setTimeout(() => runAIAuctionStep(bidder), 750);
      }
      return;
    }

    if (state.phase === "debt" && state.pendingDebt) {
      const debtor = getPlayer(state.pendingDebt.playerId);
      if (debtor && debtor.isAI) {
        aiTimer = setTimeout(() => runAIDebtResolution(debtor), 900);
      }
      return;
    }

    const cur = getCurrentPlayer();
    if (!cur || !cur.isAI || cur.bankrupt) return;
    aiTimer = setTimeout(() => runAITurnStep(cur), 850);
  }

  function runAITurnStep(p) {
    if (!state || state.phase === "finished") return;

    if (state.phase === "ready") {
      if (p.inJail) {
        if (p.jailCards > 0) { useJailCard(); return; }
        if (p.cash >= 2500) { payJailFine(); return; }
      }
      // AI 主动使用技能
      if (canUseActiveSkill(p)) {
        if (["wild_growth", "short_seller", "whitelist_report", "swap_pos"].includes(p.skillId)) {
          const others = state.players.filter((x) => !x.bankrupt && x.id !== p.id);
          if (others.length) {
            others.sort((a, b) => b.cash - a.cash);
            useActiveSkill(p.id, others[0].id);
            return;
          }
        } else {
          useActiveSkill(p.id);
          return;
        }
      }
      const owned = getOwnedTiles(p.id);
      for (const t of owned) {
        const cost = getBuildCost(p, t);
        if (canBuildHouse(p.id, t.id) && p.cash - cost >= 2500) {
          buildHouse(p.id, t.id);
          return;
        }
      }
      rollDice();
      return;
    }

    if (state.phase === "buyPrompt") {
      const tile = getTileById(state.pendingPurchaseTileId);
      const price = getBuyPrice(p, tile);
      if (tile && p.cash >= price + 1200) {
        buyPendingProperty();
      } else {
        declinePendingProperty();
      }
      return;
    }

    if (state.phase === "rolled") {
      endTurn();
    }
  }

  function runAIAuctionStep(bidder) {
    const auc = state.auction;
    if (!auc) return;
    const tile = getTileById(auc.tileId);
    const maxWilling = Math.min(bidder.cash - 1000, Math.floor(tile.price * 1.1));
    const nextMin = auc.highestBidderId ? auc.currentBid + 100 : auc.currentBid;
    if (nextMin <= maxWilling && bidder.cash >= nextMin) {
      placeAuctionBid(100);
    } else {
      passAuction();
    }
  }

  function runAIDebtResolution(p) {
    const debt = state.pendingDebt;
    if (!debt) return;
    while (p.cash < debt.amount) {
      const owned = getOwnedTiles(p.id);
      const sellable = owned.find((t) => canSellHouse(p.id, t.id));
      if (sellable) {
        const refund = Math.floor(sellable.houseCost * 0.5);
        state.tilesState[sellable.id].houses -= 1;
        p.cash += refund;
        addLog(`🏚️ AI ${p.name} 拆售【${sellable.name}】筹款 ¥${refund}。`);
        continue;
      }
      const mortgagable = owned.find((t) => canMortgage(p.id, t.id));
      if (mortgagable) {
        const loan = Math.floor(mortgagable.price * 0.5);
        state.tilesState[mortgagable.id].mortgaged = true;
        p.cash += loan;
        addLog(`🏦 AI ${p.name} 抵押【${mortgagable.name}】筹款 ¥${loan}。`);
        continue;
      }
      break;
    }
    if (p.cash >= debt.amount) payPendingDebt();
    else declareBankruptcy(p.id);
  }

  return {
    setOnChange,
    getState,
    applyRemoteState,
    initGame,
    getTileById,
    getPlayer,
    getCurrentPlayer,
    canControlPlayer,
    getOwnedTiles,
    getGroupTiles,
    hasMonopoly,
    getBuyPrice,
    getBuildCost,
    getNetWorth,
    calcRent,
    canUseActiveSkill,
    useActiveSkill,
    rollDice,
    resolveForkRoll,
    pickEventCard,
    resolveEventTarget,
    buyPendingProperty,
    declinePendingProperty,
    placeAuctionBid,
    passAuction,
    canBuildHouse,
    buildHouse,
    canSellHouse,
    sellHouse,
    canMortgage,
    mortgageTile,
    canUnmortgage,
    unmortgageTile,
    payJailFine,
    useJailCard,
    executeTrade,
    payPendingDebt,
    declareBankruptcy,
    endTurn
  };
})();
