/* =========================================================
   js/firebase-sync.js - Firebase Realtime Database 多人联机同步模块
   部署到 GitHub Pages 后，可在此处填入 Firebase 配置，
   也可直接在游戏大厅点击「联机节点」粘贴配置（保存在浏览器 localStorage）。
   ========================================================= */
window.XJY = window.XJY || {};

// 如需永久内置联机服务器，将 Firebase 控制台获取的配置填在这里：
const DEFAULT_FIREBASE_CONFIG = {
  apiKey: "AIzaSyCetRQ-jkxNFlFQGvopdtu6h_wxSSaFP8w",
  authDomain: "pocketsavior-5bb85.firebaseapp.com",
  databaseURL: "https://pocketsavior-5bb85-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "pocketsavior-5bb85",
  storageBucket: "pocketsavior-5bb85.firebasestorage.app",
  messagingSenderId: "890408692640",
  appId: "1:890408692640:web:bffd64cc49ef01a3ae12c5"
};

window.XJY.Online = (function () {
  const STORAGE_KEY = "xjy_firebase_config_v1";
  let db = null;
  let ready = false;
  let roomCode = null;
  let isHost = false;
  let roomRef = null;
  let listeners = [];
  let onRoomUpdateCb = null;
  let onStateUpdateCb = null;
  let onChatUpdateCb = null;

  // 为当前浏览器会话生成唯一客户端 ID
  let clientId = sessionStorage.getItem("xjy_client_id");
  if (!clientId) {
    clientId = "c_" + Math.random().toString(36).slice(2, 10);
    sessionStorage.setItem("xjy_client_id", clientId);
  }

  function loadSavedConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.databaseURL) return parsed;
      }
    } catch (_) {}
    if (DEFAULT_FIREBASE_CONFIG.databaseURL) return DEFAULT_FIREBASE_CONFIG;
    return null;
  }

  function init() {
    const cfg = loadSavedConfig();
    if (!cfg || !cfg.databaseURL || typeof firebase === "undefined") {
      ready = false;
      return false;
    }
    try {
      if (!firebase.apps.length) {
        firebase.initializeApp(cfg);
      }
      db = firebase.database();
      ready = true;
      return true;
    } catch (e) {
      console.error("Firebase 初始化失败:", e);
      ready = false;
      return false;
    }
  }

  function saveConfig(cfg) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
    // 重新加载页面让 Firebase SDK 以新配置初始化
    window.location.reload();
  }

  function clearConfig() {
    localStorage.removeItem(STORAGE_KEY);
    window.location.reload();
  }

  function genRoomCode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code = "";
    for (let i = 0; i < 5; i++) code += chars[Math.floor(Math.random() * chars.length)];
    return code;
  }

  function detachListeners() {
    listeners.forEach(({ ref, event, fn }) => ref.off(event, fn));
    listeners = [];
  }

  function attachRoomListeners(code) {
    detachListeners();
    roomRef = db.ref("xjy_rooms/" + code);

    const onRoom = (snap) => {
      const val = snap.val();
      if (onRoomUpdateCb) onRoomUpdateCb(val);
    };
    roomRef.on("value", onRoom);
    listeners.push({ ref: roomRef, event: "value", fn: onRoom });

    const stateRef = roomRef.child("gameState");
    const onState = (snap) => {
      const val = snap.val();
      if (val && onStateUpdateCb) onStateUpdateCb(val);
    };
    stateRef.on("value", onState);
    listeners.push({ ref: stateRef, event: "value", fn: onState });

    const chatRef = roomRef.child("chat").limitToLast(40);
    const onChat = (snap) => {
      const val = snap.val() || {};
      const list = Object.values(val).sort((a, b) => (a.ts || 0) - (b.ts || 0));
      if (onChatUpdateCb) onChatUpdateCb(list);
    };
    chatRef.on("value", onChat);
    listeners.push({ ref: chatRef, event: "value", fn: onChat });
  }

  async function createRoom({ nickname, avatar, color, skillId, maxPlayers, startCash }) {
    if (!ready) throw new Error("请先配置 Firebase 联机节点");
    const code = genRoomCode();
    const roomData = {
      code,
      hostId: clientId,
      maxPlayers: Number(maxPlayers) || 8,
      startCash: Number(startCash) || 25000,
      status: "waiting",
      createdAt: Date.now(),
      seats: {
        [clientId]: {
          id: clientId,
          clientId,
          name: nickname || "许家印",
          avatar: avatar || "👑",
          color: color || "#e63946",
          skillId: skillId || "leverage",
          quote: "房主坐镇，欢迎各位大佬！",
          isAI: false,
          joinedAt: Date.now()
        }
      }
    };
    await db.ref("xjy_rooms/" + code).set(roomData);
    roomCode = code;
    isHost = true;
    attachRoomListeners(code);
    return code;
  }

  async function joinRoom(code, { nickname, avatar, color, skillId }) {
    if (!ready) throw new Error("请先配置 Firebase 联机节点");
    const cleanCode = (code || "").trim().toUpperCase();
    if (!cleanCode) throw new Error("请输入房间号");
    const ref = db.ref("xjy_rooms/" + cleanCode);
    const snap = await ref.once("value");
    const data = snap.val();
    if (!data) throw new Error("房间不存在或已解散");
    if (data.status !== "waiting") throw new Error("该房间已经开局");
    const seatCount = Object.keys(data.seats || {}).length;
    if (seatCount >= (data.maxPlayers || 8)) throw new Error("房间人数已满");

    await ref.child("seats/" + clientId).set({
      id: clientId,
      clientId,
      name: nickname || "地产大佬",
      avatar: avatar || "💼",
      color: color || "#d4af37",
      skillId: skillId || "leverage",
      quote: "携巨资入场拿地！",
      isAI: false,
      joinedAt: Date.now()
    });
    roomCode = cleanCode;
    isHost = data.hostId === clientId;
    attachRoomListeners(cleanCode);
    return cleanCode;
  }

  async function addAISeat(preset) {
    if (!ready || !roomCode || !isHost) return;
    const aiId = "ai_" + Math.random().toString(36).slice(2, 8);
    await db.ref(`xjy_rooms/${roomCode}/seats/${aiId}`).set({
      id: aiId,
      clientId: null,
      name: preset.name,
      avatar: preset.avatar,
      color: preset.color,
      skillId: preset.skillId || "leverage",
      quote: preset.quote || "高杠杆扩张中...",
      isAI: true,
      joinedAt: Date.now()
    });
  }

  async function updateSeat(seatId, updates) {
    if (!ready || !roomCode || !seatId) return;
    await db.ref(`xjy_rooms/${roomCode}/seats/${seatId}`).update(updates);
  }

  async function removeSeat(seatId) {
    if (!ready || !roomCode || !isHost) return;
    await db.ref(`xjy_rooms/${roomCode}/seats/${seatId}`).remove();
  }

  async function startOnlineGame(initialState) {
    if (!ready || !roomCode || !isHost) return;
    await db.ref("xjy_rooms/" + roomCode).update({
      status: "playing",
      gameState: initialState
    });
  }

  async function pushGameState(state) {
    if (!ready || !roomCode) return;
    // 深拷贝并清除 undefined，避免 Firebase 报错
    const clean = JSON.parse(JSON.stringify(state));
    await db.ref(`xjy_rooms/${roomCode}/gameState`).set(clean);
  }

  async function sendChat(senderName, senderColor, text) {
    if (!ready || !roomCode || !text.trim()) return;
    await db.ref(`xjy_rooms/${roomCode}/chat`).push({
      name: senderName,
      color: senderColor,
      text: text.trim(),
      ts: Date.now()
    });
  }

  async function leaveRoom() {
    if (ready && roomCode) {
      if (isHost) {
        await db.ref("xjy_rooms/" + roomCode).remove().catch(() => {});
      } else {
        await db.ref(`xjy_rooms/${roomCode}/seats/${clientId}`).remove().catch(() => {});
      }
    }
    detachListeners();
    roomCode = null;
    isHost = false;
  }

  init();

  return {
    isReady: () => ready,
    getClientId: () => clientId,
    getRoomCode: () => roomCode,
    isHost: () => isHost,
    getSavedConfig: loadSavedConfig,
    saveConfig,
    clearConfig,
    setCallbacks({ onRoomUpdate, onStateUpdate, onChatUpdate }) {
      onRoomUpdateCb = onRoomUpdate;
      onStateUpdateCb = onStateUpdate;
      onChatUpdateCb = onChatUpdate;
    },
    createRoom,
    joinRoom,
    addAISeat,
    updateSeat,
    removeSeat,
    startOnlineGame,
    pushGameState,
    sendChat,
    leaveRoom
  };
})();
