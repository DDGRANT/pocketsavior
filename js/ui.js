/* =========================================================
   js/ui.js - 界面渲染、大厅管理、弹窗交互与联机事件绑定
   ========================================================= */
(function () {
  const {
    AVATARS,
    TYCOON_PRESETS,
    GROUP_COLORS,
    BOARD_TILES,
    SKILLS,
    FORKS,
    getTileGridPos,
    Audio,
    Online,
    Engine
  } = window.XJY;

  const DICE_FACES = ["", "⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];
  const $ = (id) => document.getElementById(id);

  // 本地大厅席位数据（默认 4 人，支持 2-8 人）
  let localSeats = TYCOON_PRESETS.slice(0, 4).map((p, i) => ({
    ...p,
    id: "local_" + i
  }));
  let currentOnlineRoom = null;
  let activeModalKind = null; // null | winner | manual
  let activeFloatKind = null; // null | buy | auction | event | deed
  let lastAnimatedMoveId = null;
  let lastShownEventId = null;
  let isAnimatingMove = false;
  let hopTimer = null;
  let hopVisualPos = {}; // playerId -> temporary visual tile index during hop
  let hoppingPlayerId = null;
  let latestState = null;

  // ==================== 技能悬停气泡提示 ====================
  function formatSkillTooltipText(sk) {
    if (!sk) return "";
    const meta = sk.type === "active" ? `主动 · 冷却 ${sk.cooldown} 回合` : "被动 · 常驻生效";
    return `${sk.icon} ${sk.name}（${meta}）\n${sk.desc}`;
  }

  function showSkillTooltip(skId, clientX, clientY) {
    const tip = $("skill-tooltip");
    const sk = SKILLS[skId];
    if (!tip || !sk) return;
    const meta = sk.type === "active" ? `主动 · CD ${sk.cooldown}` : "被动常驻";
    tip.innerHTML = `
      <div class="skill-tooltip-title">
        <span>${sk.icon} ${escapeHtml(sk.name)}</span>
        <span class="skill-tooltip-type">${meta}</span>
      </div>
      <div class="skill-tooltip-desc">${escapeHtml(sk.desc)}</div>
    `;
    tip.classList.remove("hidden");
    positionSkillTooltip(clientX, clientY);
  }

  function positionSkillTooltip(clientX, clientY) {
    const tip = $("skill-tooltip");
    if (!tip || tip.classList.contains("hidden")) return;
    const pad = 14;
    let left = clientX + pad;
    let top = clientY + pad;
    const rect = tip.getBoundingClientRect();
    if (left + rect.width > window.innerWidth - 8) {
      left = Math.max(8, clientX - rect.width - pad);
    }
    if (top + rect.height > window.innerHeight - 8) {
      top = Math.max(8, clientY - rect.height - pad);
    }
    tip.style.left = left + "px";
    tip.style.top = top + "px";
  }

  function hideSkillTooltip() {
    const tip = $("skill-tooltip");
    if (tip) tip.classList.add("hidden");
  }

  document.addEventListener("mouseover", (e) => {
    const target = e.target.closest("[data-skill-tip]");
    if (!target) return;
    const skId = target.dataset.skillTip;
    if (skId && SKILLS[skId]) showSkillTooltip(skId, e.clientX, e.clientY);
  });

  document.addEventListener("mousemove", (e) => {
    const tip = $("skill-tooltip");
    if (!tip || tip.classList.contains("hidden")) return;
    const target = e.target.closest("[data-skill-tip]");
    if (!target) {
      hideSkillTooltip();
      return;
    }
    positionSkillTooltip(e.clientX, e.clientY);
  });

  document.addEventListener("mouseout", (e) => {
    if (!e.relatedTarget || !e.relatedTarget.closest?.("[data-skill-tip]")) {
      hideSkillTooltip();
    }
  });

  // ==================== 通用模态框工具 ====================
  function openModal({ title, bodyHtml, footerButtons = [], closable = true, kind = "manual" }) {
    activeModalKind = kind;
    $("modal-title").textContent = title;
    $("modal-body").innerHTML = bodyHtml;
    const footer = $("modal-footer");
    footer.innerHTML = "";
    footerButtons.forEach((btnCfg) => {
      const b = document.createElement("button");
      b.className = "btn " + (btnCfg.cls || "btn-ghost");
      b.textContent = btnCfg.text;
      if (btnCfg.disabled) b.disabled = true;
      b.onclick = btnCfg.onClick;
      footer.appendChild(b);
    });
    $("modal-close").classList.toggle("hidden", !closable);
    $("modal-backdrop").classList.remove("hidden");
  }

  function closeModal() {
    activeModalKind = null;
    $("modal-backdrop").classList.add("hidden");
  }

  $("modal-close").onclick = closeModal;

  // ==================== 可拖动浮窗（不遮挡观察棋盘） ====================
  function openFloatingModal({ title, bodyHtml, footerButtons = [], closable = true, kind = "deed" }) {
    const win = $("floating-modal");
    activeFloatKind = kind;
    $("floating-modal-title").textContent = title;
    $("floating-modal-body").innerHTML = bodyHtml;
    const footer = $("floating-modal-footer");
    footer.innerHTML = "";
    footerButtons.forEach((btnCfg) => {
      const b = document.createElement("button");
      b.className = "btn btn-sm " + (btnCfg.cls || "btn-ghost");
      b.textContent = btnCfg.text;
      if (btnCfg.disabled) b.disabled = true;
      b.onclick = btnCfg.onClick;
      footer.appendChild(b);
    });
    $("floating-modal-close").classList.toggle("hidden", !closable);
    win.classList.remove("hidden", "minimized");
    $("floating-modal-minimize").textContent = "—";
    clampFloatingModal();
  }

  function closeFloatingModal() {
    activeFloatKind = null;
    $("floating-modal").classList.add("hidden");
  }

  $("floating-modal-close").onclick = closeFloatingModal;
  $("floating-modal-minimize").onclick = () => {
    const win = $("floating-modal");
    const minimized = win.classList.toggle("minimized");
    $("floating-modal-minimize").textContent = minimized ? "▢" : "—";
  };

  function clampFloatingModal() {
    const win = $("floating-modal");
    if (win.classList.contains("hidden")) return;
    const rect = win.getBoundingClientRect();
    if (win.style.left || win.style.top) {
      const maxLeft = Math.max(8, window.innerWidth - rect.width - 8);
      const maxTop = Math.max(8, window.innerHeight - 60);
      const curLeft = parseFloat(win.style.left) || rect.left;
      const curTop = parseFloat(win.style.top) || rect.top;
      win.style.left = Math.min(Math.max(8, curLeft), maxLeft) + "px";
      win.style.top = Math.min(Math.max(8, curTop), maxTop) + "px";
      win.style.right = "auto";
    }
  }

  // 鼠标 / 触控拖拽逻辑
  (function initFloatingDrag() {
    const win = $("floating-modal");
    const handle = $("floating-modal-header");
    let dragging = false;
    let startX = 0, startY = 0, origLeft = 0, origTop = 0;

    function onStart(clientX, clientY, target) {
      if (target.closest("button")) return;
      dragging = true;
      const rect = win.getBoundingClientRect();
      startX = clientX;
      startY = clientY;
      origLeft = rect.left;
      origTop = rect.top;
      win.style.right = "auto";
      win.style.left = origLeft + "px";
      win.style.top = origTop + "px";
    }

    function onMove(clientX, clientY) {
      if (!dragging) return;
      const dx = clientX - startX;
      const dy = clientY - startY;
      const maxLeft = Math.max(8, window.innerWidth - win.offsetWidth - 8);
      const maxTop = Math.max(8, window.innerHeight - 52);
      const nextLeft = Math.min(Math.max(8, origLeft + dx), maxLeft);
      const nextTop = Math.min(Math.max(8, origTop + dy), maxTop);
      win.style.left = nextLeft + "px";
      win.style.top = nextTop + "px";
    }

    function onEnd() {
      dragging = false;
    }

    handle.addEventListener("mousedown", (e) => onStart(e.clientX, e.clientY, e.target));
    window.addEventListener("mousemove", (e) => onMove(e.clientX, e.clientY));
    window.addEventListener("mouseup", onEnd);

    handle.addEventListener("touchstart", (e) => {
      if (e.touches.length === 1) {
        onStart(e.touches[0].clientX, e.touches[0].clientY, e.target);
      }
    }, { passive: true });
    window.addEventListener("touchmove", (e) => {
      if (dragging && e.touches.length === 1) {
        onMove(e.touches[0].clientX, e.touches[0].clientY);
      }
    }, { passive: true });
    window.addEventListener("touchend", onEnd);
    window.addEventListener("resize", clampFloatingModal);
  })();

  // ==================== 顶部栏按钮 ====================
  $("btn-sound").onclick = () => {
    const on = Audio.toggle();
    $("btn-sound").textContent = on ? "🔊 音效开" : "🔇 静音";
  };

  $("btn-rules").onclick = () => {
    openModal({
      title: "📜 《许家印模拟器》核心规则说明",
      bodyHtml: `
        <p><strong>1. 基础目标：</strong>通过拿地、垄断同色系建楼、收取高额租金与并购谈判，让所有竞争对手资金链断裂破产，成为中国地产之王。</p>
        <p><strong>2. 司法拍卖：</strong>踩到无主地块若选择放弃拿地，将立即触发全场公开司法拍卖，价高者得。</p>
        <p><strong>3. 建楼规则：</strong>走到自家未抵押地块上即可直接加盖 <strong>1 级</strong>（无需集齐同色系）；集齐同色系后也可在「建楼/抵押」中随时均衡开发至「地标总部 🏨」。</p>
        <p><strong>4. 抵押融资与法拍：</strong>无建筑地块可抵押获得 50%（金融魔术 65%）现金救急；赎回需支付 55% 资金。<strong>抵押超过 10 个回合未赎回将被法院强制法拍！</strong></p>
        <p><strong>5. 限制高消费：</strong>掷出对子可立即解除，或缴纳 ¥500 执行款 / 使用「白衣骑士担保函」解除；连续三次对子也会因杠杆过高进入限高。</p>
        <p><strong>6. 预售监管资金池：</strong>所有税费、罚款与限高执行款均进入监管池，踩到左上角【预售监管池】格的玩家一次性全额领走！</p>
      `,
      footerButtons: [{ text: "我明白了", cls: "btn-gold", onClick: closeModal }]
    });
  };

  function openFirebaseConfigModal() {
    const saved = Online.getSavedConfig() || {};
    openModal({
      title: "🌐 配置 Firebase 实时联机节点",
      bodyHtml: `
        <p class="muted">单机/人机模式无需配置即可游玩。如需在 GitHub Pages 上与好友跨设备联机，请填入你在 Firebase Realtime Database 创建的配置：</p>
        <label class="field">
          快速粘贴 firebaseConfig JSON（可选，自动解析下方字段）
          <textarea id="fb-json-paste" rows="3" placeholder='{"apiKey":"...","databaseURL":"https://xxx-default-rtdb.firebaseio.com"}'></textarea>
        </label>
        <label class="field">
          Database URL（必填）
          <input id="fb-db-url" type="text" value="${saved.databaseURL || ""}" placeholder="https://your-project-default-rtdb.firebaseio.com" />
        </label>
        <label class="field">
          API Key（必填）
          <input id="fb-api-key" type="text" value="${saved.apiKey || ""}" placeholder="AIzaSy..." />
        </label>
        <label class="field">
          Project ID（选填）
          <input id="fb-project-id" type="text" value="${saved.projectId || ""}" placeholder="your-project-id" />
        </label>
      `,
      footerButtons: [
        {
          text: "清除配置",
          cls: "btn-danger",
          onClick: () => Online.clearConfig()
        },
        {
          text: "保存并重载",
          cls: "btn-gold",
          onClick: () => {
            let dbUrl = $("fb-db-url").value.trim();
            let apiKey = $("fb-api-key").value.trim();
            let projectId = $("fb-project-id").value.trim();
            const rawJson = $("fb-json-paste").value.trim();
            if (rawJson) {
              try {
                const parsed = JSON.parse(rawJson);
                dbUrl = parsed.databaseURL || dbUrl;
                apiKey = parsed.apiKey || apiKey;
                projectId = parsed.projectId || projectId;
              } catch (_) {
                alert("JSON 格式有误，请检查是否为标准双引号 JSON，或直接填写下方表单。");
                return;
              }
            }
            if (!dbUrl || !apiKey) {
              alert("请至少填写 Database URL 和 API Key！");
              return;
            }
            Online.saveConfig({ databaseURL: dbUrl, apiKey, projectId });
          }
        }
      ]
    });
  }

  $("btn-fb-config").onclick = openFirebaseConfigModal;
  $("btn-open-fb-modal-2").onclick = openFirebaseConfigModal;

  $("btn-back-lobby").onclick = async () => {
    if (!confirm("确定要退出当前对局并返回大厅吗？")) return;
    if (Online.getRoomCode()) await Online.leaveRoom();
    $("game-view").classList.add("hidden");
    $("btn-back-lobby").classList.add("hidden");
    $("lobby-view").classList.remove("hidden");
    closeModal();
    updateOnlineLobbyUI();
  };

  // ==================== 大厅切换 ====================
  $("tab-local").onclick = () => {
    $("tab-local").classList.add("active");
    $("tab-online").classList.remove("active");
    $("panel-local").classList.remove("hidden");
    $("panel-online").classList.add("hidden");
  };

  $("tab-online").onclick = () => {
    $("tab-online").classList.add("active");
    $("tab-local").classList.remove("active");
    $("panel-online").classList.remove("hidden");
    $("panel-local").classList.add("hidden");
    updateOnlineLobbyUI();
  };

  // ==================== 单机大厅渲染 ====================
  function renderLocalSeats() {
    const container = $("seat-list");
    container.innerHTML = "";
    localSeats.forEach((seat, idx) => {
      const card = document.createElement("div");
      card.className = "seat-card";
      card.style.borderTop = `3px solid ${seat.color}`;
      card.innerHTML = `
        <div class="seat-card-top">
          <span class="seat-title-tag">席位 #${idx + 1} · ${seat.title || "地产大亨"}</span>
          <div>
            <button class="btn btn-sm ${seat.isAI ? "btn-ghost" : "btn-gold"}" data-toggle-ai="${idx}">
              ${seat.isAI ? "🤖 AI 托管" : "👤 人类玩家"}
            </button>
            ${localSeats.length > 2 ? `<button class="btn btn-sm btn-danger" data-del-seat="${idx}">✕</button>` : ""}
          </div>
        </div>
        <div class="seat-row">
          <select data-avatar="${idx}">
            ${AVATARS.map((a) => `<option value="${a}" ${a === seat.avatar ? "selected" : ""}>${a}</option>`).join("")}
          </select>
          <input type="text" maxlength="12" value="${seat.name}" data-name="${idx}" placeholder="自定义大佬名字" />
          <input type="color" value="${seat.color}" data-color="${idx}" title="代表色" />
        </div>
        <select class="seat-skill-select" data-skill="${idx}" data-skill-tip="${seat.skillId || "leverage"}" title="${escapeHtml(formatSkillTooltipText(SKILLS[seat.skillId || "leverage"]))}">
          ${Object.values(SKILLS).map((sk) => `<option value="${sk.id}" title="${escapeHtml(sk.desc)}" ${sk.id === (seat.skillId || "leverage") ? "selected" : ""}>${sk.icon} ${sk.name}（${sk.type === "active" ? "主动" : "被动"}）</option>`).join("")}
        </select>
        <!-- 语录悬停查看 -->
      `;
      container.appendChild(card);
    });

    // 绑定输入事件
    container.querySelectorAll("[data-name]").forEach((el) => {
      el.oninput = (e) => { localSeats[e.target.dataset.name].name = e.target.value; };
    });
    container.querySelectorAll("[data-skill]").forEach((el) => {
      el.onchange = (e) => {
        const skId = e.target.value;
        localSeats[e.target.dataset.skill].skillId = skId;
        e.target.dataset.skillTip = skId;
        e.target.title = formatSkillTooltipText(SKILLS[skId]);
      };
    });
    container.querySelectorAll("[data-avatar]").forEach((el) => {
      el.onchange = (e) => { localSeats[e.target.dataset.avatar].avatar = e.target.value; };
    });
    container.querySelectorAll("[data-color]").forEach((el) => {
      el.oninput = (e) => {
        const i = e.target.dataset.color;
        localSeats[i].color = e.target.value;
        e.target.closest(".seat-card").style.borderTopColor = e.target.value;
      };
    });
    container.querySelectorAll("[data-toggle-ai]").forEach((el) => {
      el.onclick = (e) => {
        const i = Number(e.target.dataset.toggleAi);
        localSeats[i].isAI = !localSeats[i].isAI;
        renderLocalSeats();
      };
    });
    container.querySelectorAll("[data-del-seat]").forEach((el) => {
      el.onclick = (e) => {
        const i = Number(e.target.dataset.delSeat);
        localSeats.splice(i, 1);
        renderLocalSeats();
      };
    });

    $("btn-add-seat").disabled = localSeats.length >= 8;
  }

  $("btn-add-seat").onclick = () => {
    if (localSeats.length >= 8) return;
    const preset = TYCOON_PRESETS[localSeats.length % TYCOON_PRESETS.length];
    localSeats.push({ ...preset, id: "local_" + Date.now() });
    renderLocalSeats();
  };

  $("btn-reset-presets").onclick = () => {
    localSeats = TYCOON_PRESETS.slice(0, 4).map((p, i) => ({ ...p, id: "local_" + i }));
    renderLocalSeats();
  };

  $("btn-start-local").onclick = () => {
    if (localSeats.length < 2) {
      alert("至少需要 2 名玩家才能开局！");
      return;
    }
    const startCash = Number($("select-start-cash").value) || 25000;
    enterGameView(false);
    Engine.initGame(localSeats, startCash, "local");
  };

  // ==================== 联机大厅逻辑 ====================
  function initOnlineControls() {
    $("online-avatar").innerHTML = AVATARS.map((a) => `<option value="${a}">${a}</option>`).join("");
    const skEl = $("online-skill");
    if (skEl) {
      skEl.innerHTML = Object.values(SKILLS).map((sk) => `<option value="${sk.id}" title="${escapeHtml(sk.desc)}">${sk.icon} ${sk.name}（${sk.type === "active" ? "主动" : "被动"}）</option>`).join("");
      skEl.dataset.skillTip = skEl.value;
      skEl.title = formatSkillTooltipText(SKILLS[skEl.value]);
      skEl.onchange = () => {
        skEl.dataset.skillTip = skEl.value;
        skEl.title = formatSkillTooltipText(SKILLS[skEl.value]);
      };
    }
  }

  function updateOnlineLobbyUI() {
    const ready = Online.isReady();
    $("online-status-text").textContent = ready
      ? "✅ Firebase 实时联机节点已连接，可创建或加入 2-8 人房间。"
      : "⚠️ 尚未配置 Firebase 联机节点。点击右上角「配置联机节点」填入配置后即可跨设备联机。";
    $("btn-create-room").disabled = !ready;
    $("btn-join-room").disabled = !ready;

    const inRoom = !!Online.getRoomCode();
    $("online-setup-box").classList.toggle("hidden", inRoom);
    $("online-room-box").classList.toggle("hidden", !inRoom);
  }

  $("btn-create-room").onclick = async () => {
    try {
      const code = await Online.createRoom({
        nickname: $("online-nickname").value.trim() || "许家印",
        avatar: $("online-avatar").value,
        color: $("online-color").value,
        skillId: $("online-skill") ? $("online-skill").value : "leverage",
        maxPlayers: $("online-max-players").value,
        startCash: $("online-start-cash").value
      });
      $("room-code-display").textContent = code;
      updateOnlineLobbyUI();
    } catch (e) {
      alert(e.message || "创建房间失败");
    }
  };

  $("btn-join-room").onclick = async () => {
    try {
      const code = await Online.joinRoom($("join-room-code").value, {
        nickname: $("online-nickname").value.trim() || "地产大佬",
        avatar: $("online-avatar").value,
        color: $("online-color").value,
        skillId: $("online-skill") ? $("online-skill").value : "leverage"
      });
      $("room-code-display").textContent = code;
      updateOnlineLobbyUI();
    } catch (e) {
      alert(e.message || "加入房间失败");
    }
  };

  $("btn-copy-room").onclick = () => {
    const code = Online.getRoomCode();
    if (!code) return;
    navigator.clipboard?.writeText(code);
    alert(`已复制房间号：${code}`);
  };

  $("btn-room-add-ai").onclick = async () => {
    if (!currentOnlineRoom) return;
    const count = Object.keys(currentOnlineRoom.seats || {}).length;
    if (count >= (currentOnlineRoom.maxPlayers || 8)) return alert("房间已满");
    const preset = TYCOON_PRESETS[count % TYCOON_PRESETS.length];
    const customName = prompt("为 AI 补位大佬命名：", preset.name);
    if (customName === null) return;
    await Online.addAISeat({ ...preset, name: customName.trim() || preset.name });
  };

  $("btn-room-start").onclick = async () => {
    if (!currentOnlineRoom || !Online.isHost()) return;
    const seats = Object.values(currentOnlineRoom.seats || {}).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
    if (seats.length < 2) return alert("至少需要 2 名玩家才能开局（可添加 AI 补位）！");
    enterGameView(true);
    const initialState = Engine.initGame(seats, currentOnlineRoom.startCash || 25000, "online");
    await Online.startOnlineGame(initialState);
  };

  $("btn-leave-room").onclick = async () => {
    await Online.leaveRoom();
    currentOnlineRoom = null;
    updateOnlineLobbyUI();
  };

  Online.setCallbacks({
    onRoomUpdate(room) {
      if (!room) {
        currentOnlineRoom = null;
        if (!$("game-view").classList.contains("hidden")) {
          alert("房主已解散房间，返回大厅。");
          $("game-view").classList.add("hidden");
          $("btn-back-lobby").classList.add("hidden");
          $("lobby-view").classList.remove("hidden");
        }
        updateOnlineLobbyUI();
        return;
      }
      currentOnlineRoom = room;
      $("room-code-display").textContent = room.code;
      const isHost = Online.isHost();
      $("btn-room-add-ai").classList.toggle("hidden", !isHost);
      $("btn-room-start").classList.toggle("hidden", !isHost);

      const seats = Object.values(room.seats || {}).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
      const list = $("room-player-list");
      list.innerHTML = "";
      const myClientId = Online.getClientId();
      seats.forEach((s) => {
        const div = document.createElement("div");
        div.className = "seat-card";
        div.style.borderTop = `3px solid ${s.color}`;
        const canEdit = (s.clientId && s.clientId === myClientId) || (isHost && s.isAI);
        const sk = SKILLS[s.skillId || "leverage"] || SKILLS.leverage;

        if (canEdit) {
          div.innerHTML = `
            <div class="seat-card-top">
              <span class="seat-title-tag">${s.id === room.hostId ? "👑 房主" : (s.isAI ? "🤖 AI 席位" : "👤 我的席位")}</span>
              <span class="badge">${s.isAI ? "AI" : "在线"}</span>
            </div>
            <div class="seat-row">
              <select data-rm-avatar="${s.id}">
                ${AVATARS.map((a) => `<option value="${a}" ${a === s.avatar ? "selected" : ""}>${a}</option>`).join("")}
              </select>
              <input type="text" maxlength="12" value="${escapeHtml(s.name)}" data-rm-name="${s.id}" placeholder="自定义名字" />
              <input type="color" value="${s.color}" data-rm-color="${s.id}" title="代表色" />
            </div>
            <select class="seat-skill-select" data-rm-skill="${s.id}" data-skill-tip="${s.skillId || "leverage"}" title="${escapeHtml(formatSkillTooltipText(sk))}">
              ${Object.values(SKILLS).map((item) => `<option value="${item.id}" title="${escapeHtml(item.desc)}" ${item.id === (s.skillId || "leverage") ? "selected" : ""}>${item.icon} ${item.name}（${item.type === "active" ? "主动" : "被动"}）</option>`).join("")}
            </select>
            <div class="room-seat-actions">
              <button class="btn btn-sm btn-gold" data-rm-save="${s.id}">💾 保存修改</button>
              ${isHost && s.id !== room.hostId ? `<button class="btn btn-sm btn-danger" data-kick="${s.id}">移出</button>` : ""}
            </div>
          `;
        } else {
          div.innerHTML = `
            <div class="seat-card-top">
              <strong>${s.avatar} ${escapeHtml(s.name)} ${s.id === room.hostId ? "👑(房主)" : ""}</strong>
              <span class="badge">${s.isAI ? "AI" : "在线"}</span>
            </div>
            <div class="room-skill-line" data-skill-tip="${sk.id}" title="${escapeHtml(formatSkillTooltipText(sk))}">
              ${sk.icon} ${sk.name}（${sk.type === "active" ? "主动" : "被动"}）
            </div>
            ${isHost && s.id !== room.hostId ? `<button class="btn btn-sm btn-danger" data-kick="${s.id}">移出房间</button>` : ""}
          `;
        }
        list.appendChild(div);
      });

      list.querySelectorAll("[data-rm-skill]").forEach((el) => {
        el.onchange = (e) => {
          const skId = e.target.value;
          e.target.dataset.skillTip = skId;
          e.target.title = formatSkillTooltipText(SKILLS[skId]);
        };
      });

      list.querySelectorAll("[data-rm-save]").forEach((btn) => {
        btn.onclick = async () => {
          const id = btn.dataset.rmSave;
          const card = btn.closest(".seat-card");
          const newName = card.querySelector(`[data-rm-name="${id}"]`).value.trim();
          const newAvatar = card.querySelector(`[data-rm-avatar="${id}"]`).value;
          const newColor = card.querySelector(`[data-rm-color="${id}"]`).value;
          const newSkill = card.querySelector(`[data-rm-skill="${id}"]`).value;
          if (!newName) {
            alert("名字不能为空！");
            return;
          }
          btn.disabled = true;
          btn.textContent = "保存中...";
          try {
            await Online.updateSeat(id, {
              name: newName,
              avatar: newAvatar,
              color: newColor,
              skillId: newSkill
            });
          } catch (e) {
            alert(e.message || "保存失败");
            btn.disabled = false;
            btn.textContent = "💾 保存修改";
          }
        };
      });

      list.querySelectorAll("[data-kick]").forEach((btn) => {
        btn.onclick = () => Online.removeSeat(btn.dataset.kick);
      });

      if (room.status === "playing" && $("game-view").classList.contains("hidden")) {
        enterGameView(true);
      }
    },
    onStateUpdate(remoteState) {
      if ($("game-view").classList.contains("hidden")) {
        enterGameView(true);
      }
      Engine.applyRemoteState(remoteState);
    },
    onChatUpdate(messages) {
      const box = $("chat-messages");
      box.innerHTML = messages.map((m) => `
        <div class="chat-msg">
          <strong style="color:${m.color || "#d4af37"}">${m.name}：</strong>
          <span>${escapeHtml(m.text)}</span>
        </div>
      `).join("");
      box.scrollTop = box.scrollHeight;
    }
  });

  // ==================== 聊天表单 ====================
  $("chat-form").onsubmit = (e) => {
    e.preventDefault();
    const input = $("chat-input");
    const text = input.value.trim();
    if (!text) return;
    const st = Engine.getState();
    const me = st?.players.find((p) => p.clientId === Online.getClientId());
    Online.sendChat(me ? me.name : $("online-nickname").value || "大佬", me ? me.color : "#d4af37", text);
    input.value = "";
  };

  document.querySelectorAll(".emoji-btn").forEach((btn) => {
    btn.onclick = () => {
      const st = Engine.getState();
      const me = st?.players.find((p) => p.clientId === Online.getClientId());
      Online.sendChat(me ? me.name : "大佬", me ? me.color : "#d4af37", btn.dataset.msg);
    };
  });

  function shortTileName(name) {
    const s = String(name || "");
    if (s.includes("·")) return s.split("·")[0];
    return s.length > 5 ? s.slice(0, 5) : s;
  }

  // ==================== 棋盘构建 ====================
  function buildBoardDOM() {
    const grid = $("board-grid");
    grid.querySelectorAll(".tile").forEach((el) => el.remove());

    BOARD_TILES.forEach((tile) => {
      const pos = getTileGridPos(tile.id);
      const el = document.createElement("div");
      const isCorner = tile.id < 40 && tile.id % 10 === 0;
      const isBranch = tile.branch === 1 || tile.branch === 2;
      const isHub = tile.type === "hub";
      const isFork = !!tile.fork;
      el.className = "tile" + (isCorner ? " corner" : "") + (isBranch ? " branch-tile" : "") + (isHub ? " hub-tile" : "") + (isFork ? " fork-tile" : "");
      el.dataset.tileId = tile.id;
      el.style.gridRow = pos.row;
      el.style.gridColumn = pos.col;

      if (tile.type === "property") {
        el.innerHTML = `
          <div class="tile-color-bar" style="background:${GROUP_COLORS[tile.group]}" data-houses="${tile.id}"></div>
          <div class="tile-name" title="${escapeHtml(tile.name)}">${escapeHtml(shortTileName(tile.name))}</div>
          <div class="tile-status-row" data-status="${tile.id}">${isFork ? '<span class="tile-badge fork">⇄分叉</span>' : ''}</div>
          <div class="tile-price">¥${tile.price}</div>
          <div class="owner-strip" data-owner="${tile.id}"></div>
          <div class="token-layer" data-tokens="${tile.id}"></div>
        `;
      } else if (tile.type === "infra" || tile.type === "finance") {
        el.innerHTML = `
          <div class="tile-icon">${tile.icon}</div>
          <div class="tile-name" title="${escapeHtml(tile.name)}">${escapeHtml(shortTileName(tile.name))}</div>
          <div class="tile-status-row" data-status="${tile.id}">${isFork ? '<span class="tile-badge fork">⇄分叉</span>' : ''}</div>
          <div class="tile-price">¥${tile.price}</div>
          <div class="owner-strip" data-owner="${tile.id}"></div>
          <div class="token-layer" data-tokens="${tile.id}"></div>
        `;
      } else {
        el.innerHTML = `
          <div class="tile-icon">${tile.icon || ""}</div>
          <div class="tile-name" title="${escapeHtml(tile.name)}">${escapeHtml(shortTileName(tile.name))}</div>
          ${tile.amount ? `<div class="tile-price">-¥${tile.amount}</div>` : ""}
          <div class="token-layer" data-tokens="${tile.id}"></div>
        `;
      }

      el.onclick = () => showTileDeedModal(tile.id);
      grid.appendChild(el);
    });
  }

  function enterGameView(isOnline) {
    $("lobby-view").classList.add("hidden");
    $("game-view").classList.remove("hidden");
    $("btn-back-lobby").classList.remove("hidden");
    $("chat-card").classList.toggle("hidden", !isOnline);
    $("online-turn-badge").classList.toggle("hidden", !isOnline);
    clearInterval(hopTimer);
    hopTimer = null;
    isAnimatingMove = false;
    hopVisualPos = {};
    hoppingPlayerId = null;
    lastAnimatedMoveId = null;
    lastShownEventId = null;
    closeFloatingModal();
    buildBoardDOM();
  }

  // ==================== 渲染游戏主状态 ====================
  function startHopAnimation(move, state) {
    if (!move || move.id === lastAnimatedMoveId) return;
    lastAnimatedMoveId = move.id;

    const path = Array.isArray(move.path) && move.path.length > 1 ? move.path : null;
    if (!path) return;

    let stepIdx = 0;
    clearInterval(hopTimer);
    isAnimatingMove = true;
    hoppingPlayerId = move.playerId;
    hopVisualPos[move.playerId] = path[0];
    renderTokensOnly(state, path[0]);

    const stepDelay = path.length > 14 ? 110 : 175;
    hopTimer = setInterval(() => {
      stepIdx += 1;
      const curTile = path[stepIdx];
      hopVisualPos[move.playerId] = curTile;
      Audio.step();
      renderTokensOnly(state, curTile);

      if (stepIdx >= path.length - 1) {
        clearInterval(hopTimer);
        hopTimer = null;
        setTimeout(() => {
          delete hopVisualPos[move.playerId];
          hoppingPlayerId = null;
          isAnimatingMove = false;
          document.querySelectorAll(".tile.hop-highlight").forEach((el) => el.classList.remove("hop-highlight"));
          if (latestState) {
            renderTokensOnly(latestState);
            syncContextualModal(latestState);
          }
        }, 160);
      }
    }, stepDelay);
  }

  function renderTokensOnly(state, highlightTileId = null) {
    const cur = Engine.getCurrentPlayer();
    BOARD_TILES.forEach((tile) => {
      const tileEl = document.querySelector(`.tile[data-tile-id="${tile.id}"]`);
      if (!tileEl) return;
      if (highlightTileId !== null) {
        tileEl.classList.toggle("hop-highlight", tile.id === highlightTileId);
      } else {
        tileEl.classList.remove("hop-highlight");
      }
      const tokenLayer = tileEl.querySelector(`[data-tokens="${tile.id}"]`);
      if (tokenLayer) {
        const here = state.players.filter((p) => {
          if (p.bankrupt) return false;
          const pos = hopVisualPos[p.id] !== undefined ? hopVisualPos[p.id] : p.pos;
          return pos === tile.id;
        });
        tokenLayer.innerHTML = here.map((p) => `
          <div class="token ${cur && p.id === cur.id ? "current-turn" : ""} ${hoppingPlayerId === p.id ? "hopping" : ""}" style="background:${p.color}" title="${p.name}">
            ${p.avatar}
          </div>
        `).join("");
      }
    });
  }

  function renderGame(state) {
    if (!state) return;
    latestState = state;
    const cur = Engine.getCurrentPlayer();
    const canAct = Engine.canControlPlayer(cur);

    // 如果有新的移动记录，启动一格一格跳跃动画
    if (state.lastMove && state.lastMove.id !== lastAnimatedMoveId) {
      startHopAnimation(state.lastMove, state);
    }

    $("turn-counter").textContent = `第 ${state.turnCount} 回合`;
    $("free-parking-pool").textContent = `¥${(state.freeParkingPool || 0).toLocaleString()}`;
    if (!$("die-1").classList.contains("rolling")) {
      $("die-1").textContent = DICE_FACES[state.dice[0]] || "⚀";
      $("die-2").textContent = DICE_FACES[state.dice[1]] || "⚅";
    }
    $("last-event-ticker").textContent = state.lastTicker || "";

    if (cur) {
      $("active-player-banner").innerHTML = `当前回合：<span style="color:${cur.color}">${cur.avatar} ${cur.name}</span>${cur.isAI ? " (AI思考中...)" : ""}`;
      if ($("active-quote")) $("active-quote").textContent = "";
    }

    // 渲染左侧财阀资产榜
    const roster = $("player-roster");
    roster.innerHTML = state.players.map((p, idx) => {
      const ownedCount = Engine.getOwnedTiles(p.id).length;
      const netWorth = Engine.getNetWorth(p.id);
      return `
        <div class="roster-item ${idx === state.turnIndex ? "active" : ""} ${p.bankrupt ? "bankrupt" : ""}" style="border-left-color:${p.color}">
          <div class="roster-head">
            <span class="roster-name">${p.avatar} ${escapeHtml(p.name)} ${p.isAI ? "🤖" : ""}${SKILLS[p.skillId] ? `<span class="roster-skill-tag" data-skill-tip="${p.skillId}" title="${escapeHtml(formatSkillTooltipText(SKILLS[p.skillId]))}">${SKILLS[p.skillId].icon}</span>` : ""}</span>
            <span class="roster-cash">${p.bankrupt ? "已破产" : "¥" + p.cash.toLocaleString()}</span>
          </div>
          <div class="roster-meta">
            <span>净资产 ¥${netWorth.toLocaleString()}</span>
            <span>地块 ${ownedCount}${p.inJail ? " · ⛓️限高" : ""}${p.jailCards ? ` · 🛡️×${p.jailCards}` : ""}</span>
          </div>
        </div>
      `;
    }).join("");

    // 更新棋盘 40 格状态
    BOARD_TILES.forEach((tile) => {
      const tileEl = document.querySelector(`.tile[data-tile-id="${tile.id}"]`);
      if (!tileEl) return;
      const ts = state.tilesState[tile.id];
      if (ts) {
        tileEl.classList.toggle("mortgaged", !!ts.mortgaged);
        const ownerStrip = tileEl.querySelector(`[data-owner="${tile.id}"]`);
        if (ownerStrip) {
          const owner = ts.ownerId ? Engine.getPlayer(ts.ownerId) : null;
          ownerStrip.style.background = owner ? owner.color : "transparent";
        }
        const houseBar = tileEl.querySelector(`[data-houses="${tile.id}"]`);
        if (houseBar) {
          houseBar.textContent = ts.houses === 5 ? "🏨" : "🏠".repeat(ts.houses || 0);
        }
        const statusEl = tileEl.querySelector(`[data-status="${tile.id}"]`);
        if (statusEl) {
          const badges = [];
          if (tile.fork) badges.push('<span class="tile-badge fork">⇄分叉</span>');
          if (ts.mortgaged) {
            const left = Math.max(0, 10 - (ts.mortgagedTurns || 0));
            badges.push(`<span class="tile-badge mort" title="剩余 ${left} 回合未赎回将被法拍">押·${left}</span>`);
          } else if (ts.ownerId) {
            const owner = Engine.getPlayer(ts.ownerId);
            if (tile.type === "property" && Engine.hasMonopoly(ts.ownerId, tile.group)) {
              badges.push('<span class="tile-badge mono">垄断</span>');
            } else if (owner) {
              badges.push(`<span class="tile-badge owner" style="background:${owner.color}">${owner.avatar}</span>`);
            }
          }
          statusEl.innerHTML = badges.join("");
        }
      }

      // tokens由 renderTokensOnly 统一渲染
    });

    renderTokensOnly(state);

    // 控制按钮状态
    const showRoll = state.phase === "ready" && canAct;
    const showEnd = state.phase === "rolled" && canAct;
    $("btn-roll-dice").classList.toggle("hidden", !showRoll);
    $("btn-end-turn").classList.toggle("hidden", !showEnd);

    // 限高（监狱）控制栏
    const showJail = state.phase === "ready" && canAct && cur && cur.inJail;
    $("jail-controls").classList.toggle("hidden", !showJail);
    if (showJail) {
      $("btn-jail-pay").disabled = cur.cash < 500;
      $("btn-jail-card").classList.toggle("hidden", cur.jailCards <= 0);
    }

    // 债务危机条
    const debt = state.pendingDebt;
    const isMyDebt = debt && Engine.canControlPlayer(Engine.getPlayer(debt.playerId));
    $("debt-banner").classList.toggle("hidden", !isMyDebt);
    if (isMyDebt) {
      const debtor = Engine.getPlayer(debt.playerId);
      $("debt-banner-text").textContent = `欠款 ¥${debt.amount.toLocaleString()}（${debt.reason}），当前现金 ¥${debtor.cash.toLocaleString()}。请先「建楼/抵押」筹款或申请破产。`;
      $("btn-pay-debt").disabled = debtor.cash < debt.amount;
    }

    // 个人技能栏渲染
    const skillBox = $("active-skill-box");
    if (skillBox && cur && SKILLS[cur.skillId]) {
      const sk = SKILLS[cur.skillId];
      skillBox.classList.remove("hidden");
      skillBox.dataset.skillTip = sk.id;
      skillBox.title = formatSkillTooltipText(sk);
      $("active-skill-name").textContent = `${sk.icon} ${sk.name}`;
      if ($("active-skill-desc")) $("active-skill-desc").textContent = sk.desc;
      const cdEl = $("active-skill-cd");
      const btnSkill = $("btn-use-skill");
      if (sk.type === "passive") {
        cdEl.textContent = "被动常驻";
        btnSkill.classList.add("hidden");
      } else {
        const cd = cur.skillCooldown || 0;
        cdEl.textContent = cd > 0 ? `冷却 ${cd} 回合` : "已就绪";
        btnSkill.classList.remove("hidden");
        btnSkill.disabled = !(canAct && cd <= 0 && (state.phase === "ready" || state.phase === "rolled"));
      }
    }

    // 资本运作按钮可用性
    const allowOps = canAct && state.phase !== "auction" && state.phase !== "finished";
    $("btn-manage-assets").disabled = !(allowOps || isMyDebt);
    $("btn-open-trade").disabled = !allowOps;
    $("btn-declare-bankrupt").disabled = !(allowOps || isMyDebt);

    // 财经快讯日志
    $("game-log").innerHTML = (state.logs || []).map((l) => `
      <div class="log-entry ${l.kind || ""}">[R${l.turn}] ${escapeHtml(l.text)}</div>
    `).join("");

    // 处理自动弹窗（拍地 / 司法拍卖 / 胜利结算）
    syncContextualModal(state);
  }

  function syncContextualModal(state) {
    // 跳跃动画进行中时，先等待棋子跳到目标格再弹出决策浮窗
    if (isAnimatingMove) return;

    if (state.phase === "finished" && state.winnerId) {
      closeFloatingModal();
      const winner = Engine.getPlayer(state.winnerId);
      const ranking = [...state.players].sort((a, b) => Engine.getNetWorth(b.id) - Engine.getNetWorth(a.id));
      openModal({
        title: "👑 地产帝国终局结算",
        kind: "winner",
        closable: true,
        bodyHtml: `
          <div style="text-align:center; padding:8px 0;">
            <div style="font-size:3rem;">${winner.avatar}</div>
            <h2 class="gold-text">${escapeHtml(winner.name)} 问鼎中国地产之王！</h2>
            <p class="muted">“${winner.quote}”</p>
          </div>
          <table class="deed-table">
            ${ranking.map((p, i) => `
              <tr>
                <td>#${i + 1} ${p.avatar} ${escapeHtml(p.name)}</td>
                <td>${p.bankrupt ? "已破产清盘" : "净资产 ¥" + Engine.getNetWorth(p.id).toLocaleString()}</td>
              </tr>
            `).join("")}
          </table>
        `,
        footerButtons: [{ text: "返回大厅", cls: "btn-gold", onClick: () => $("btn-back-lobby").click() }]
      });
      return;
    }

    if (state.phase === "fork" && state.pendingFork) {
      const fork = state.pendingFork;
      const p = Engine.getPlayer(fork.playerId);
      const forkInfo = FORKS[fork.forkTileId];
      const canActFork = Engine.canControlPlayer(p);
      openFloatingModal({
        title: "⇄ 分叉路口 · 摇骰子决定方向",
        kind: "fork",
        closable: false,
        bodyHtml: `
          <div class="subcard">
            <div>当前到达：<strong>${Engine.getTileById(fork.forkTileId).name}</strong>（剩余 <strong>${fork.remainingSteps}</strong> 步）</div>
            <div class="muted">• 摇出 <strong>奇数 (1/3/5)</strong>：继续走主干道</div>
            <div class="muted">• 摇出 <strong>偶数 (2/4/6)</strong>：拐入支路【${forkInfo.branchName}】</div>
          </div>
          ${!canActFork ? `<p class="muted">等待 ${p.name} 摇骰子决定方向...</p>` : ""}
        `,
        footerButtons: canActFork ? [
          {
            text: "🎲 摇骰子决定支路",
            cls: "btn-gold",
            onClick: () => {
              const res = Engine.resolveForkRoll();
              if (res) {
                // 结果已写入日志并触发下一步跳跃动画
                closeFloatingModal();
              }
            }
          }
        ] : []
      });
      return;
    }

    if (state.phase === "eventPick" && state.pendingEventChoice) {
      const ev = state.pendingEventChoice;
      const p = Engine.getPlayer(ev.playerId);
      const canPick = Engine.canControlPlayer(p);
      openFloatingModal({
        title: `${ev.label} · 3选1神秘抽卡`,
        kind: "eventPick",
        closable: false,
        bodyHtml: `
          <p class="muted">${canPick ? "点击任意一张背面卡牌翻开你的命运事件（可拖动本窗口观察局势）：" : `等待 ${p.name} 从 3 张卡牌中抽取...`}</p>
          <div class="event-cards-grid">
            ${[0, 1, 2].map((i) => `
              <button class="flip-card" data-pick-card="${i}" ${canPick ? "" : "disabled"}>
                <div class="flip-card-inner">
                  <div class="flip-card-face flip-card-front">
                    <div class="q-icon">🎴</div>
                    <span>未知选项 ${i + 1}</span>
                  </div>
                  <div class="flip-card-face flip-card-back" id="flip-back-${i}">
                    ${escapeHtml(ev.options[i].text)}
                  </div>
                </div>
              </button>
            `).join("")}
          </div>
        `,
        footerButtons: []
      });
      if (canPick) {
        $("floating-modal-body").querySelectorAll("[data-pick-card]").forEach((btn) => {
          btn.onclick = () => {
            const idx = Number(btn.dataset.pickCard);
            $("floating-modal-body").querySelectorAll("[data-pick-card]").forEach((b) => (b.disabled = true));
            btn.classList.add("flipped");
            Audio.card();
            setTimeout(() => {
              Engine.pickEventCard(idx);
            }, 680);
          };
        });
      }
      return;
    }

    if (state.phase === "eventTarget" && state.pendingEventChoice) {
      const ev = state.pendingEventChoice;
      const p = Engine.getPlayer(ev.playerId);
      const canTarget = Engine.canControlPlayer(p);
      const others = state.players.filter((x) => !x.bankrupt && x.id !== p.id);
      openFloatingModal({
        title: `🎯 选择针对目标 · ${ev.label}`,
        kind: "eventTarget",
        closable: false,
        bodyHtml: `
          <div class="event-card-box">${escapeHtml(ev.chosenCard.text)}</div>
          <p class="muted">${canTarget ? "请选择一名其他大佬作为目标：" : `等待 ${p.name} 选择针对目标...`}</p>
          <div class="target-btn-list">
            ${others.map((o) => `
              <button class="btn btn-sm btn-danger" data-target-id="${o.id}" ${canTarget ? "" : "disabled"}>
                ${o.avatar} ${escapeHtml(o.name)} (¥${o.cash.toLocaleString()})
              </button>
            `).join("")}
          </div>
        `,
        footerButtons: []
      });
      if (canTarget) {
        $("floating-modal-body").querySelectorAll("[data-target-id]").forEach((btn) => {
          btn.onclick = () => {
            closeFloatingModal();
            Engine.resolveEventTarget(btn.dataset.targetId);
          };
        });
      }
      return;
    }

    if (state.phase === "buildPrompt" && state.pendingBuildTileId !== null) {
      const cur = Engine.getCurrentPlayer();
      if (Engine.canControlPlayer(cur)) {
        const tile = Engine.getTileById(state.pendingBuildTileId);
        const ts = state.tilesState[tile.id];
        const buildCost = Engine.getBuildCost(cur, tile);
        const canAfford = cur.cash >= buildCost;
        const nextLvText = ts.houses === 4 ? "地标总部 🏨" : `${ts.houses + 1} 栋住宅 🏠`;
        openFloatingModal({
          title: `🏗️ 自家扩建：${tile.name}`,
          kind: "build",
          closable: false,
          bodyHtml: buildDeedHtml(tile) + `
            <p class="muted">
              当前现金：<strong class="gold-text">¥${cur.cash.toLocaleString()}</strong> · 每次走到自家地块可升级 <strong>1 级</strong>（至 ${nextLvText}）。
            </p>
          `,
          footerButtons: [
            {
              text: "暂不扩建",
              cls: "btn-ghost",
              onClick: () => { closeFloatingModal(); Engine.declineBuildOnLandedProperty(); }
            },
            {
              text: `⬆️ 扩建 1 级（¥${buildCost.toLocaleString()}${buildCost < tile.houseCost ? "·85折" : ""}）`,
              cls: "btn-gold",
              disabled: !canAfford,
              onClick: () => { closeFloatingModal(); Engine.buildOnLandedProperty(); }
            }
          ]
        });
        return;
      }
    }

    if (state.phase === "buyPrompt" && state.pendingPurchaseTileId !== null) {
      const cur = Engine.getCurrentPlayer();
      if (Engine.canControlPlayer(cur)) {
        const tile = Engine.getTileById(state.pendingPurchaseTileId);
        const buyPrice = Engine.getBuyPrice(cur, tile);
        const canAfford = cur.cash >= buyPrice;
        openFloatingModal({
          title: `🏗️ 土拍决策：${tile.name}`,
          kind: "buy",
          closable: false,
          bodyHtml: buildDeedHtml(tile) + `
            <p class="muted">
              当前现金：<strong class="gold-text">¥${cur.cash.toLocaleString()}</strong> · 可拖动本窗口观察局势。<br/>
              放弃拿地将立即触发<strong>全场司法公开拍卖</strong>。
            </p>
          `,
          footerButtons: [
            {
              text: "🔨 放弃（司法拍卖）",
              cls: "btn-danger",
              onClick: () => { closeFloatingModal(); Engine.declinePendingProperty(); }
            },
            {
              text: `💰 拿地（¥${buyPrice.toLocaleString()}${buyPrice < tile.price ? "·9折" : ""}）`,
              cls: "btn-gold",
              disabled: !canAfford,
              onClick: () => { closeFloatingModal(); Engine.buyPendingProperty(); }
            }
          ]
        });
        return;
      }
    }

    if (state.phase === "auction" && state.auction) {
      const auc = state.auction;
      const tile = Engine.getTileById(auc.tileId);
      const bidder = Engine.getPlayer(auc.turnOrder[auc.bidderIndex]);
      const highest = auc.highestBidderId ? Engine.getPlayer(auc.highestBidderId) : null;
      const canBid = Engine.canControlPlayer(bidder);
      const minBid = auc.highestBidderId ? auc.currentBid + 100 : auc.currentBid;

      openFloatingModal({
        title: `${auc.isForeclosure ? "⚖️ 逾期法拍" : "🔨 司法拍卖"}：${tile.name}`,
        kind: "auction",
        closable: false,
        bodyHtml: `
          <div class="subcard">
            <div>挂牌评估价：<strong>¥${tile.price.toLocaleString()}</strong></div>
            <div>当前最高价：<strong class="gold-text" style="font-size:1.15rem;">¥${auc.currentBid.toLocaleString()}</strong>（${highest ? highest.avatar + " " + highest.name : "暂无出价"}）</div>
            <div>轮到报价：<strong style="color:${bidder.color}">${bidder.avatar} ${bidder.name}</strong>（现金 ¥${bidder.cash.toLocaleString()}）</div>
          </div>
          ${!canBid ? `<p class="muted">等待 ${bidder.name} 做出竞拍决策...</p>` : `<p class="muted">可拖动本窗口查看其他大佬地块与现金。</p>`}
        `,
        footerButtons: canBid ? [
          { text: "放弃", cls: "btn-danger", onClick: () => Engine.passAuction() },
          { text: "+¥100", cls: "btn-ghost", disabled: bidder.cash < minBid, onClick: () => Engine.placeAuctionBid(100) },
          { text: "+¥500", cls: "btn-gold", disabled: bidder.cash < (auc.highestBidderId ? auc.currentBid + 500 : auc.currentBid + 400), onClick: () => Engine.placeAuctionBid(500) },
          { text: "+¥1000", cls: "btn-primary", disabled: bidder.cash < (auc.highestBidderId ? auc.currentBid + 1000 : auc.currentBid + 900), onClick: () => Engine.placeAuctionBid(1000) }
        ] : []
      });
      return;
    }

    // 政策风向 / 市场风云 事件卡片（可拖动浮窗）
    if (state.lastEvent && state.lastEvent.id !== lastShownEventId) {
      lastShownEventId = state.lastEvent.id;
      openFloatingModal({
        title: state.lastEvent.title,
        kind: "event",
        closable: true,
        bodyHtml: `
          <div class="event-card-box">${escapeHtml(state.lastEvent.text)}</div>
          <p class="muted">可拖动本窗口查看棋盘变化。</p>
        `,
        footerButtons: [{ text: "知道了", cls: "btn-gold", onClick: closeFloatingModal }]
      });
      return;
    }

    // 如果之前是购买或拍卖浮窗，但阶段已切走，则关闭
    if (["buy", "build", "auction", "fork", "eventPick", "eventTarget"].includes(activeFloatKind)) {
      closeFloatingModal();
    }
  }

  // ==================== 地契详情弹窗 ====================
  function buildDeedHtml(tile) {
    const state = Engine.getState();
    const ts = state?.tilesState[tile.id];
    const owner = ts && ts.ownerId ? Engine.getPlayer(ts.ownerId) : null;
    const color = tile.group ? GROUP_COLORS[tile.group] : "#334155";

    if (tile.type === "property") {
      return `
        <div class="deed-card">
          <div class="deed-banner" style="background:${color}">${tile.name}</div>
          <table class="deed-table">
            <tr><td>归属权</td><td>${owner ? owner.avatar + " " + owner.name : "国资委待拍"}</td></tr>
            <tr><td>挂牌地价</td><td>¥${tile.price.toLocaleString()}</td></tr>
            <tr><td>单栋开发成本</td><td>¥${tile.houseCost.toLocaleString()}</td></tr>
            <tr><td>空地基础租金（垄断翻倍）</td><td>¥${tile.rents[0]} / ¥${tile.rents[0] * 2}</td></tr>
            <tr><td>1 栋住宅 🏠</td><td>¥${tile.rents[1].toLocaleString()}</td></tr>
            <tr><td>2 栋住宅 🏠🏠</td><td>¥${tile.rents[2].toLocaleString()}</td></tr>
            <tr><td>3 栋住宅 🏠🏠🏠</td><td>¥${tile.rents[3].toLocaleString()}</td></tr>
            <tr><td>4 栋住宅 🏠🏠🏠🏠</td><td>¥${tile.rents[4].toLocaleString()}</td></tr>
            <tr><td>地标总部 🏨</td><td>¥${tile.rents[5].toLocaleString()}</td></tr>
            <tr><td>抵押融资 / 赎回</td><td>¥${Math.floor(tile.price * 0.5)} / ¥${Math.floor(tile.price * 0.55)}</td></tr>${ts && ts.mortgaged ? `<tr><td>法拍倒计时</td><td style="color:#dc2626">剩余 ${Math.max(0, 10 - (ts.mortgagedTurns || 0))} 回合</td></tr>` : ""}
          </table>
        </div>
      `;
    }
    if (tile.type === "infra") {
      return `
        <div class="deed-card">
          <div class="deed-banner" style="background:${color}">${tile.icon} ${tile.name}</div>
          <table class="deed-table">
            <tr><td>归属权</td><td>${owner ? owner.avatar + " " + owner.name : "待拍"}</td></tr>
            <tr><td>挂牌价格</td><td>¥${tile.price.toLocaleString()}</td></tr>
            <tr><td>持有 1 / 2 / 3 / 4 个文旅基建租金</td><td>¥250 / ¥500 / ¥1,000 / ¥2,000</td></tr>
          </table>
        </div>
      `;
    }
    if (tile.type === "finance") {
      return `
        <div class="deed-card">
          <div class="deed-banner" style="background:${color}">${tile.icon} ${tile.name}</div>
          <table class="deed-table">
            <tr><td>归属权</td><td>${owner ? owner.avatar + " " + owner.name : "待拍"}</td></tr>
            <tr><td>挂牌价格</td><td>¥${tile.price.toLocaleString()}</td></tr>
            <tr><td>持有 1 个 / 2 个金融牌照</td><td>骰子点数 × 40 / × 100</td></tr>
          </table>
        </div>
      `;
    }
    return `<p>${tile.icon || ""} <strong>${tile.name}</strong>：${tile.desc || "特殊事件格"}</p>`;
  }

  function showTileDeedModal(tileId) {
    const tile = Engine.getTileById(tileId);
    if (!tile) return;
    // 正在进行拍地或拍卖决策时，不覆盖关键决策弹窗
    if (activeFloatKind === "buy" || activeFloatKind === "build" || activeFloatKind === "auction") return;
    openFloatingModal({
      title: `📄 地块档案 · ${tile.name}`,
      kind: "deed",
      closable: true,
      bodyHtml: buildDeedHtml(tile),
      footerButtons: [{ text: "关闭", cls: "btn-gold", onClick: closeFloatingModal }]
    });
  }

  // ==================== 资产管理（建楼 / 拆楼 / 抵押 / 赎回） ====================
  function openAssetModal() {
    const state = Engine.getState();
    const targetPlayer = state.pendingDebt
      ? Engine.getPlayer(state.pendingDebt.playerId)
      : Engine.getCurrentPlayer();
    if (!targetPlayer) return;

    const owned = Engine.getOwnedTiles(targetPlayer.id);
    const rowsHtml = owned.length === 0
      ? `<p class="muted">名下暂无任何地块资产。</p>`
      : owned.map((t) => {
          const ts = state.tilesState[t.id];
          const color = GROUP_COLORS[t.group] || "#555";
          const canBuild = Engine.canBuildHouse(targetPlayer.id, t.id);
          const canSell = Engine.canSellHouse(targetPlayer.id, t.id);
          const canMort = Engine.canMortgage(targetPlayer.id, t.id);
          const canUnmort = Engine.canUnmortgage(targetPlayer.id, t.id);
          const status = ts.mortgaged
            ? `🔒 已抵押（剩${Math.max(0, 10 - (ts.mortgagedTurns || 0))}回合法拍）`
            : ts.houses === 5 ? "🏨 地标总部" : ts.houses > 0 ? "🏠".repeat(ts.houses) : "空地";

          return `
            <div class="asset-row" style="border-left:4px solid ${color}">
              <div>
                <strong>${t.name}</strong> <span class="muted">(${status})</span>
              </div>
              <div class="asset-btns">
                ${t.type === "property" ? `<button class="btn btn-sm btn-gold" data-act="build" data-id="${t.id}" ${canBuild ? "" : "disabled"}>+建楼 ¥${Engine.getBuildCost(targetPlayer, t)}</button>` : ""}
                ${t.type === "property" ? `<button class="btn btn-sm btn-ghost" data-act="sell" data-id="${t.id}" ${canSell ? "" : "disabled"}>-拆楼 +¥${Math.floor(t.houseCost * 0.5)}</button>` : ""}
                ${!ts.mortgaged
                  ? `<button class="btn btn-sm btn-danger" data-act="mort" data-id="${t.id}" ${canMort ? "" : "disabled"}>抵押 +¥${Math.floor(t.price * (targetPlayer.skillId === "mortgage_pro" ? 0.65 : 0.5))}</button>`
                  : `<button class="btn btn-sm btn-primary" data-act="unmort" data-id="${t.id}" ${canUnmort ? "" : "disabled"}>赎回 -¥${Math.floor(t.price * 0.55)}</button>`
                }
              </div>
            </div>
          `;
        }).join("");

    openModal({
      title: `🏗️ 资产开发与抵押融资（${targetPlayer.name} · 现金 ¥${targetPlayer.cash.toLocaleString()}）`,
      bodyHtml: `<p class="muted">集齐同色系全部未抵押地块后，可按均衡原则逐级建楼；抵押前需先拆除同色系所有建筑。</p>${rowsHtml}`,
      footerButtons: [{ text: "完成", cls: "btn-gold", onClick: closeModal }]
    });

    $("modal-body").querySelectorAll("[data-act]").forEach((btn) => {
      btn.onclick = () => {
        const id = Number(btn.dataset.id);
        const act = btn.dataset.act;
        if (act === "build") Engine.buildHouse(targetPlayer.id, id);
        if (act === "sell") Engine.sellHouse(targetPlayer.id, id);
        if (act === "mort") Engine.mortgageTile(targetPlayer.id, id);
        if (act === "unmort") Engine.unmortgageTile(targetPlayer.id, id);
        openAssetModal(); // 刷新弹窗
      };
    });
  }

  // ==================== 资产并购谈判 ====================
  function openTradeModal() {
    const state = Engine.getState();
    const me = Engine.getCurrentPlayer();
    const targets = state.players.filter((p) => !p.bankrupt && p.id !== me.id);
    if (!targets.length) return;

    let selectedTargetId = targets[0].id;

    function renderTradeBody() {
      const target = Engine.getPlayer(selectedTargetId);
      const myTradable = Engine.getOwnedTiles(me.id).filter((t) => state.tilesState[t.id].houses === 0);
      const theirTradable = Engine.getOwnedTiles(target.id).filter((t) => state.tilesState[t.id].houses === 0);

      openModal({
        title: "🤝 资产并购谈判",
        bodyHtml: `
          <label class="field">
            选择并购谈判对象
            <select id="trade-target">
              ${targets.map((p) => `<option value="${p.id}" ${p.id === selectedTargetId ? "selected" : ""}>${p.avatar} ${p.name}（现金 ¥${p.cash.toLocaleString()}）${p.isAI ? " [AI]" : ""}</option>`).join("")}
            </select>
          </label>
          <div class="trade-cols">
            <div class="subcard">
              <h4>我方出价（${me.name}）</h4>
              <label class="field">现金 (最多 ¥${me.cash})
                <input id="offer-cash" type="number" min="0" max="${me.cash}" step="100" value="0" />
              </label>
              <label class="field">白衣骑士函 (持有 ${me.jailCards})
                <input id="offer-cards" type="number" min="0" max="${me.jailCards}" value="0" />
              </label>
              <div class="trade-prop-list">
                ${myTradable.length ? myTradable.map((t) => `
                  <label class="trade-prop-item">
                    <input type="checkbox" class="offer-tile" value="${t.id}" /> ${t.name} (¥${t.price})
                  </label>
                `).join("") : `<span class="muted">无可用地块（有建筑不可交易）</span>`}
              </div>
            </div>
            <div class="subcard">
              <h4>索取对方资产（${target.name}）</h4>
              <label class="field">现金 (最多 ¥${target.cash})
                <input id="req-cash" type="number" min="0" max="${target.cash}" step="100" value="0" />
              </label>
              <label class="field">白衣骑士函 (持有 ${target.jailCards})
                <input id="req-cards" type="number" min="0" max="${target.jailCards}" value="0" />
              </label>
              <div class="trade-prop-list">
                ${theirTradable.length ? theirTradable.map((t) => `
                  <label class="trade-prop-item">
                    <input type="checkbox" class="req-tile" value="${t.id}" /> ${t.name} (¥${t.price})
                  </label>
                `).join("") : `<span class="muted">对方无可用地块</span>`}
              </div>
            </div>
          </div>
        `,
        footerButtons: [
          { text: "取消", cls: "btn-ghost", onClick: closeModal },
          {
            text: "✍️ 签署并购协议",
            cls: "btn-gold",
            onClick: () => {
              const offerTiles = [...document.querySelectorAll(".offer-tile:checked")].map((i) => Number(i.value));
              const reqTiles = [...document.querySelectorAll(".req-tile:checked")].map((i) => Number(i.value));
              const res = Engine.executeTrade(me.id, target.id, {
                offerCash: Math.max(0, Number($("offer-cash").value) || 0),
                offerCards: Math.max(0, Number($("offer-cards").value) || 0),
                offerTiles,
                reqCash: Math.max(0, Number($("req-cash").value) || 0),
                reqCards: Math.max(0, Number($("req-cards").value) || 0),
                reqTiles
              });
              alert(res.msg);
              if (res.ok) closeModal();
            }
          }
        ]
      });

      $("trade-target").onchange = (e) => {
        selectedTargetId = e.target.value;
        renderTradeBody();
      };
    }

    renderTradeBody();
  }

  // ==================== 游戏控制按钮绑定 ====================
  $("btn-roll-dice").onclick = () => {
    const d1El = $("die-1");
    const d2El = $("die-2");
    if (d1El.classList.contains("rolling") || isAnimatingMove) return;

    $("btn-roll-dice").disabled = true;
    d1El.classList.remove("landed");
    d2El.classList.remove("landed");
    d1El.classList.add("rolling");
    d2El.classList.add("rolling");
    Audio.dice();

    let ticks = 0;
    const maxTicks = 10;
    const spinTimer = setInterval(() => {
      d1El.textContent = DICE_FACES[Math.floor(Math.random() * 6) + 1];
      d2El.textContent = DICE_FACES[Math.floor(Math.random() * 6) + 1];
      ticks += 1;
      if (ticks >= maxTicks) {
        clearInterval(spinTimer);
        d1El.classList.remove("rolling");
        d2El.classList.remove("rolling");
        $("btn-roll-dice").disabled = false;
        Engine.rollDice();
        d1El.classList.add("landed");
        d2El.classList.add("landed");
      }
    }, 65);
  };

  $("btn-end-turn").onclick = () => Engine.endTurn();

  if ($("btn-use-skill")) {
    $("btn-use-skill").onclick = () => {
      const state = Engine.getState();
      const cur = Engine.getCurrentPlayer();
      if (!cur || !Engine.canUseActiveSkill(cur)) return;
      const targetSkills = ["wild_growth", "short_seller", "whitelist_report", "swap_pos"];
      if (targetSkills.includes(cur.skillId)) {
        const sk = SKILLS[cur.skillId];
        const others = state.players.filter((x) => !x.bankrupt && x.id !== cur.id);
        if (!others.length) return;
        openFloatingModal({
          title: `${sk.icon} ${sk.name} · 选择目标`,
          kind: "deed",
          closable: true,
          bodyHtml: `
            <p class="muted">${sk.desc}</p>
            <div class="target-btn-list">
              ${others.map((o) => `<button class="btn btn-sm btn-gold" data-sk-target="${o.id}">${o.avatar} ${escapeHtml(o.name)} (¥${o.cash})</button>`).join("")}
            </div>
          `,
          footerButtons: [{ text: "取消", cls: "btn-ghost", onClick: closeFloatingModal }]
        });
        $("floating-modal-body").querySelectorAll("[data-sk-target]").forEach((btn) => {
          btn.onclick = () => {
            const res = Engine.useActiveSkill(cur.id, btn.dataset.skTarget);
            closeFloatingModal();
            if (!res.ok) alert(res.msg);
          };
        });
      } else {
        const res = Engine.useActiveSkill(cur.id);
        if (!res.ok) alert(res.msg);
      }
    };
  }
  $("btn-jail-pay").onclick = () => Engine.payJailFine();
  $("btn-jail-card").onclick = () => Engine.useJailCard();
  $("btn-manage-assets").onclick = openAssetModal;
  $("btn-open-trade").onclick = openTradeModal;
  $("btn-pay-debt").onclick = () => Engine.payPendingDebt();

  $("btn-declare-bankrupt").onclick = () => {
    const state = Engine.getState();
    const target = state.pendingDebt ? Engine.getPlayer(state.pendingDebt.playerId) : Engine.getCurrentPlayer();
    if (!target) return;
    if (confirm(`确定让【${target.name}】申请破产清盘吗？名下全部资产将被清算！`)) {
      Engine.declareBankruptcy(target.id);
    }
  };

  $("btn-clear-log").onclick = () => {
    const st = Engine.getState();
    if (st) {
      st.logs = [];
      renderGame(st);
    }
  };

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // ==================== 启动初始化 ====================
  Engine.setOnChange(renderGame);
  renderLocalSeats();
  initOnlineControls();
  updateOnlineLobbyUI();
})();
