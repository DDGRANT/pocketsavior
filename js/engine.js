/* =========================================================
   js/engine.js - 核心游戏状态机、规则引擎、司法拍卖与 AI 决策
   ========================================================= */
window.XJY = window.XJY || {};

window.XJY.Engine = (function () {
  const { BOARD_TILES, POLICY_CARDS, MARKET_CARDS, Audio, Online } = window.XJY;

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
    // 确保数组字段在 Firebase 空数组被省略时依然存在
    remoteState.players = remoteState.players || [];
    remoteState.tilesState = remoteState.tilesState || {};
    remoteState.logs = remoteState.logs || [];
    if (remoteState.auction) {
      remoteState.auction.passedIds = remoteState.auction.passedIds || [];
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
    if (state.logs.length > 80) state.logs.length = 80;
    state.lastTicker = text;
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
      isAI: !!s.isAI,
      cash: Number(startCash) || 25000,
      pos: 0,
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
      phase: "ready", // ready | rolled | buyPrompt | auction | debt | finished
      pendingPurchaseTileId: null,
      pendingDebt: null, // { playerId, amount, creditorId, reason }
      auction: null, // { tileId, currentBid, highestBidderId, turnOrder, bidderIndex, passedIds }
      winnerId: null,
      lastMove: null,
      lastEvent: null,
      lastTicker: "开盘大吉！请首位地产大佬掷骰子拿地。",
      logs: []
    };

    addLog(`🏛️ 《许家印模拟器》正式开盘！共 ${players.length} 位大佬入场，初始资金 ¥${startCash.toLocaleString()}。`, "good");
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

  function getMaxLiquidationCash(playerId) {
    const p = getPlayer(playerId);
    if (!p) return 0;
    let cash = p.cash;
    getOwnedTiles(playerId).forEach((t) => {
      const ts = state.tilesState[t.id];
      if (ts.houses > 0 && t.houseCost) {
        cash += ts.houses * Math.floor(t.houseCost * 0.5);
      }
      if (!ts.mortgaged) {
        cash += Math.floor(t.price * 0.5);
      }
    });
    return cash;
  }

  function calcRent(tile, diceSum) {
    const ts = state.tilesState[tile.id];
    if (!ts || !ts.ownerId || ts.mortgaged) return 0;
    const ownerId = ts.ownerId;

    if (tile.type === "infra") {
      const count = getGroupTiles("infra").filter(
        (t) => state.tilesState[t.id]?.ownerId === ownerId && !state.tilesState[t.id]?.mortgaged
      ).length;
      return [0, 250, 500, 1000, 2000][count] || 250;
    }

    if (tile.type === "finance") {
      const count = getGroupTiles("finance").filter(
        (t) => state.tilesState[t.id]?.ownerId === ownerId && !state.tilesState[t.id]?.mortgaged
      ).length;
      return diceSum * (count >= 2 ? 100 : 40);
    }

    if (tile.type === "property") {
      if (ts.houses > 0) {
        return tile.rents[ts.houses];
      }
      const base = tile.rents[0];
      return hasMonopoly(ownerId, tile.group) ? base * 2 : base;
    }
    return 0;
  }

  // ==================== 债务与破产 ====================
  function chargePlayer(player, amount, creditorId, reason) {
    if (amount <= 0) return true;
    if (player.cash >= amount) {
      player.cash -= amount;
      if (creditorId) {
        const cred = getPlayer(creditorId);
        if (cred && !cred.bankrupt) cred.cash += amount;
      } else {
        state.freeParkingPool += amount;
      }
      Audio.cash();
      addLog(`💸 ${player.name} 支付了 ¥${amount.toLocaleString()}（${reason}）。`, "warn");
      return true;
    }

    // 现金不足 -> 进入债务危机筹款模式
    Audio.warn();
    state.pendingDebt = {
      playerId: player.id,
      amount,
      creditorId: creditorId || null,
      reason
    };
    state.phase = "debt";
    addLog(`🚨 ${player.name} 资金链告急！需支付 ¥${amount.toLocaleString()}（${reason}），当前现金仅 ¥${player.cash.toLocaleString()}。`, "warn");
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

    // 资产清算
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
      addLog(`💥 ${p.name} 资不抵债宣告破产清盘！全部剩余资产被 ${creditor.name} 接管！`, "warn");
    } else {
      addLog(`💥 ${p.name} 资不抵债宣告破产清盘！名下地块全部由银行收回。`, "warn");
    }

    p.cash = 0;
    p.jailCards = 0;
    p.bankrupt = true;
    Audio.warn();

    if (state.pendingDebt && state.pendingDebt.playerId === playerId) {
      state.pendingDebt = null;
    }

    // 检查是否只剩最后一位赢家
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

  // ==================== 掷骰子与移动 ====================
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

    // 限制高消费（监狱）处理
    if (p.inJail) {
      if (isDouble) {
        p.inJail = false;
        p.jailTurns = 0;
        addLog(`🎲 ${p.name} 掷出对子 [${d1}+${d2}]，成功解除【限制高消费】！`, "good");
        movePlayer(p, sum, false);
      } else {
        p.jailTurns += 1;
        if (p.jailTurns >= 3) {
          p.inJail = false;
          p.jailTurns = 0;
          addLog(`⛓️ ${p.name} 已限高满 3 回合，强制缴纳 ¥500 执行款解除限高。`, "warn");
          const ok = chargePlayer(p, 500, null, "限高执行款");
          if (ok) movePlayer(p, sum, false);
        } else {
          state.hasRolled = true;
          state.phase = "rolled";
          addLog(`⛓️ ${p.name} 掷出 [${d1}+${d2}] 未出对子，继续留在限制高消费（${p.jailTurns}/3）。`);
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

    movePlayer(p, sum, isDouble);
    notify();
  }

  function sendToJail(p, reason) {
    p.pos = 10;
    p.inJail = true;
    p.jailTurns = 0;
    state.doublesCount = 0;
    Audio.warn();
    addLog(`🚨 ${p.name} 因「${reason}」被列入【限制高消费】！`, "warn");
  }

  function movePlayer(p, steps, allowExtraRoll) {
    const oldPos = p.pos;
    let newPos = (oldPos + steps) % 40;
    if (newPos < 0) newPos += 40;

    if (steps > 0 && oldPos + steps >= 40) {
      p.cash += 2000;
      Audio.cash();
      addLog(`🏦 ${p.name} 经过【银行放贷】，获得银行授信 ¥2,000！`, "good");
    }

    p.pos = newPos;
    state.lastMove = {
      id: Date.now() + "_" + Math.random().toString(36).slice(2, 6),
      playerId: p.id,
      fromPos: oldPos,
      toPos: newPos,
      steps: steps,
      ts: Date.now()
    };
    state.hasRolled = !allowExtraRoll;
    state.phase = allowExtraRoll ? "ready" : "rolled";

    resolveLanding(p, BOARD_TILES[newPos], state.dice[0] + state.dice[1]);
  }

  function resolveLanding(p, tile, diceSum) {
    if (tile.type === "go") {
      addLog(`🏦 ${p.name} 停留在【银行放贷】。`);
      return;
    }

    if (tile.type === "jail") {
      addLog(`👀 ${p.name} 路过【限制高消费】法院门口探视同行。`);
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
        addLog(`💰 ${p.name} 来到【预售监管资金池】，目前池内暂无资金。`);
      }
      return;
    }

    if (tile.type === "tax") {
      chargePlayer(p, tile.amount, null, tile.name);
      return;
    }

    if (tile.type === "policy" || tile.type === "market") {
      drawEventCard(p, tile.type);
      return;
    }

    // 可购买地块（property / infra / finance）
    const ts = state.tilesState[tile.id];
    if (!ts.ownerId) {
      state.pendingPurchaseTileId = tile.id;
      state.phase = "buyPrompt";
      addLog(`🏗️ ${p.name} 到达无主地块【${tile.name}】（挂牌价 ¥${tile.price.toLocaleString()}）。`);
      return;
    }

    if (ts.ownerId === p.id) {
      addLog(`🏠 ${p.name} 视察了自家项目【${tile.name}】。`);
      return;
    }

    if (ts.mortgaged) {
      addLog(`🔒 【${tile.name}】目前处于抵押融资状态，免收租金。`);
      return;
    }

    const owner = getPlayer(ts.ownerId);
    const rent = calcRent(tile, diceSum);
    chargePlayer(p, rent, owner.id, `向 ${owner.name} 支付【${tile.name}】租金`);
  }

  function drawEventCard(p, type) {
    const deck = type === "policy" ? POLICY_CARDS : MARKET_CARDS;
    const card = deck[Math.floor(Math.random() * deck.length)];
    const label = type === "policy" ? "📜 政策风向" : "📈 市场风云";
    Audio.card();
    addLog(`${label}：${p.name} 抽到 —— 「${card.text}」`);
    state.lastEvent = {
      id: Date.now() + "_" + Math.random().toString(36).slice(2, 6),
      title: `${label} · ${p.name}`,
      text: card.text,
      playerId: p.id,
      type: type,
      ts: Date.now()
    };

    switch (card.action) {
      case "cash":
        p.cash += card.amount;
        Audio.cash();
        break;
      case "tax":
        chargePlayer(p, card.amount, null, label);
        break;
      case "jailcard":
        p.jailCards += 1;
        break;
      case "gotojail":
        sendToJail(p, label);
        state.hasRolled = true;
        state.phase = "rolled";
        break;
      case "move": {
        const steps = (card.target - p.pos + 40) % 40;
        movePlayer(p, steps, !state.hasRolled);
        break;
      }
      case "back": {
        const fromPos = p.pos;
        const newPos = (p.pos - card.steps + 40) % 40;
        p.pos = newPos;
        state.lastMove = {
          id: Date.now() + "_" + Math.random().toString(36).slice(2, 6),
          playerId: p.id,
          fromPos,
          toPos: newPos,
          steps: -card.steps,
          ts: Date.now()
        };
        resolveLanding(p, BOARD_TILES[newPos], state.dice[0] + state.dice[1]);
        break;
      }
      case "repair": {
        let total = 0;
        getOwnedTiles(p.id).forEach((t) => {
          const h = state.tilesState[t.id].houses;
          if (h === 5) total += card.hotel;
          else if (h > 0) total += h * card.house;
        });
        if (total > 0) chargePlayer(p, total, null, "楼盘整改/保交楼费用");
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
          chargePlayer(p, total, null, "同行公关红包");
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
    const tile = BOARD_TILES[state.pendingPurchaseTileId];
    if (!tile || p.cash < tile.price) return;

    p.cash -= tile.price;
    state.tilesState[tile.id].ownerId = p.id;
    state.pendingPurchaseTileId = null;
    state.phase = state.hasRolled ? "rolled" : "ready";
    Audio.buy();
    addLog(`🎉 ${p.name} 豪掷 ¥${tile.price.toLocaleString()} 成功拿下【${tile.name}】！`, "good");
    notify();
  }

  function declinePendingProperty() {
    if (!state || state.phase !== "buyPrompt") return;
    const tileId = state.pendingPurchaseTileId;
    const tile = BOARD_TILES[tileId];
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

    // 只剩一人且已出价，或全部弃拍
    if (active.length === 0) {
      const tile = BOARD_TILES[auc.tileId];
      addLog(`🔨 【${tile.name}】无人出价，司法拍卖流标。`);
      state.auction = null;
      state.phase = state.hasRolled ? "rolled" : "ready";
      return;
    }

    if (active.length === 1 && auc.highestBidderId === active[0]) {
      finalizeAuction();
      return;
    }

    // 寻找下一个未弃拍的人
    for (let step = 1; step <= auc.turnOrder.length; step++) {
      const nextIdx = (auc.bidderIndex + step) % auc.turnOrder.length;
      const nextId = auc.turnOrder[nextIdx];
      if (!auc.passedIds.includes(nextId)) {
        auc.bidderIndex = nextIdx;
        // 如果转了一圈又回到最高出价者
        if (nextId === auc.highestBidderId) {
          finalizeAuction();
        }
        return;
      }
    }
  }

  function finalizeAuction() {
    const auc = state.auction;
    const tile = BOARD_TILES[auc.tileId];
    const winner = getPlayer(auc.highestBidderId);
    if (winner && winner.cash >= auc.currentBid) {
      winner.cash -= auc.currentBid;
      state.tilesState[tile.id].ownerId = winner.id;
      Audio.buy();
      addLog(`🔨 成交！${winner.name} 以 ¥${auc.currentBid.toLocaleString()} 司法竞拍拿下【${tile.name}】！`, "good");
    }
    state.auction = null;
    state.phase = state.hasRolled ? "rolled" : "ready";
  }

  function placeAuctionBid(increment) {
    if (!state || state.phase !== "auction" || !state.auction) return;
    const auc = state.auction;
    const bidderId = auc.turnOrder[auc.bidderIndex];
    const bidder = getPlayer(bidderId);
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
    if (!auc.passedIds.includes(bidderId)) {
      auc.passedIds.push(bidderId);
    }
    addLog(`🔨 ${bidder.name} 放弃竞拍。`);
    advanceAuctionBidder();
    notify();
  }

  // ==================== 建楼 / 拆楼 / 抵押 / 赎回 ====================
  function canBuildHouse(playerId, tileId) {
    const tile = BOARD_TILES[tileId];
    const ts = state.tilesState[tileId];
    const p = getPlayer(playerId);
    if (!tile || tile.type !== "property" || !ts || ts.ownerId !== playerId) return false;
    if (ts.mortgaged || ts.houses >= 5) return false;
    if (!hasMonopoly(playerId, tile.group)) return false;
    if (p.cash < tile.houseCost) return false;
    // 均衡建楼检查：不能比同色系最低楼层高超过 0（即只能在最低楼层的地块加盖）
    const groupTiles = getGroupTiles(tile.group);
    const minH = Math.min(...groupTiles.map((t) => state.tilesState[t.id].houses));
    return ts.houses <= minH;
  }

  function buildHouse(playerId, tileId) {
    if (!canBuildHouse(playerId, tileId)) return false;
    const tile = BOARD_TILES[tileId];
    const p = getPlayer(playerId);
    p.cash -= tile.houseCost;
    state.tilesState[tileId].houses += 1;
    const lv = state.tilesState[tileId].houses === 5 ? "地标总部 🏨" : `${state.tilesState[tileId].houses} 栋住宅 🏠`;
    Audio.buy();
    addLog(`🏗️ ${p.name} 在【${tile.name}】加盖至 ${lv}（耗资 ¥${tile.houseCost}）。`, "good");
    notify();
    return true;
  }

  function canSellHouse(playerId, tileId) {
    const tile = BOARD_TILES[tileId];
    const ts = state.tilesState[tileId];
    if (!tile || tile.type !== "property" || !ts || ts.ownerId !== playerId) return false;
    if (ts.houses <= 0) return false;
    const groupTiles = getGroupTiles(tile.group);
    const maxH = Math.max(...groupTiles.map((t) => state.tilesState[t.id].houses));
    return ts.houses >= maxH;
  }

  function sellHouse(playerId, tileId) {
    if (!canSellHouse(playerId, tileId)) return false;
    const tile = BOARD_TILES[tileId];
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
    const tile = BOARD_TILES[tileId];
    const ts = state.tilesState[tileId];
    if (!ts || ts.ownerId !== playerId || ts.mortgaged) return false;
    if (tile.type === "property") {
      const hasAnyHouse = getGroupTiles(tile.group).some((t) => state.tilesState[t.id].houses > 0);
      if (hasAnyHouse) return false;
    }
    return true;
  }

  function mortgageTile(playerId, tileId) {
    if (!canMortgage(playerId, tileId)) return false;
    const tile = BOARD_TILES[tileId];
    const p = getPlayer(playerId);
    const loan = Math.floor(tile.price * 0.5);
    state.tilesState[tileId].mortgaged = true;
    p.cash += loan;
    Audio.cash();
    addLog(`🏦 ${p.name} 抵押【${tile.name}】，融资获得 ¥${loan}。`);
    notify();
    return true;
  }

  function canUnmortgage(playerId, tileId) {
    const tile = BOARD_TILES[tileId];
    const ts = state.tilesState[tileId];
    const p = getPlayer(playerId);
    if (!ts || ts.ownerId !== playerId || !ts.mortgaged) return false;
    return p.cash >= Math.floor(tile.price * 0.55);
  }

  function unmortgageTile(playerId, tileId) {
    if (!canUnmortgage(playerId, tileId)) return false;
    const tile = BOARD_TILES[tileId];
    const p = getPlayer(playerId);
    const cost = Math.floor(tile.price * 0.55);
    p.cash -= cost;
    state.tilesState[tileId].mortgaged = false;
    Audio.buy();
    addLog(`🔓 ${p.name} 支付 ¥${cost} 赎回了【${tile.name}】。`, "good");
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
    addLog(`💳 ${p.name} 缴纳 ¥500 执行款，成功解除【限制高消费】！`, "good");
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
    addLog(`🛡️ ${p.name} 出示「白衣骑士担保函」，当场解除【限制高消费】！`, "good");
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

    // 如果对方是 AI，自动评估交易价值
    if (to.isAI) {
      const giveVal = offerCash + offerCards * 500 + offerTiles.reduce((s, id) => s + BOARD_TILES[id].price, 0);
      const takeVal = reqCash + reqCards * 500 + reqTiles.reduce((s, id) => s + BOARD_TILES[id].price, 0);
      if (giveVal < takeVal * 0.95) {
        addLog(`🤝 ${to.name} 拒绝了 ${from.name} 的并购报价：“报价太低，没诚意！”`);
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

    // 司法拍卖中的 AI 轮次
    if (state.phase === "auction" && state.auction) {
      const bidder = getPlayer(state.auction.turnOrder[state.auction.bidderIndex]);
      if (bidder && bidder.isAI) {
        aiTimer = setTimeout(() => runAIAuctionStep(bidder), 750);
      }
      return;
    }

    // 债务危机中的 AI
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
      // 尝试顺手建楼
      const owned = getOwnedTiles(p.id);
      for (const t of owned) {
        if (canBuildHouse(p.id, t.id) && p.cash - t.houseCost >= 2500) {
          buildHouse(p.id, t.id);
          return;
        }
      }
      rollDice();
      return;
    }

    if (state.phase === "buyPrompt") {
      const tile = BOARD_TILES[state.pendingPurchaseTileId];
      if (tile && p.cash >= tile.price + 1200) {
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
    const tile = BOARD_TILES[auc.tileId];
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
    // 先尝试拆楼，再尝试抵押
    while (p.cash < debt.amount) {
      const owned = getOwnedTiles(p.id);
      const sellable = owned.find((t) => canSellHouse(p.id, t.id));
      if (sellable) {
        const refund = Math.floor(sellable.houseCost * 0.5);
        state.tilesState[sellable.id].houses -= 1;
        p.cash += refund;
        addLog(`🏚️ AI ${p.name} 紧急拆售【${sellable.name}】筹款 ¥${refund}。`);
        continue;
      }
      const mortgagable = owned.find((t) => canMortgage(p.id, t.id));
      if (mortgagable) {
        const loan = Math.floor(mortgagable.price * 0.5);
        state.tilesState[mortgagable.id].mortgaged = true;
        p.cash += loan;
        addLog(`🏦 AI ${p.name} 紧急抵押【${mortgagable.name}】筹款 ¥${loan}。`);
        continue;
      }
      break;
    }

    if (p.cash >= debt.amount) {
      payPendingDebt();
    } else {
      declareBankruptcy(p.id);
    }
  }

  return {
    setOnChange,
    getState,
    applyRemoteState,
    initGame,
    getPlayer,
    getCurrentPlayer,
    canControlPlayer,
    getOwnedTiles,
    getGroupTiles,
    hasMonopoly,
    getNetWorth,
    getMaxLiquidationCash,
    calcRent,
    rollDice,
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
