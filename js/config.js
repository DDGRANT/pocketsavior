/* =========================================================
   js/config.js - 8位地产大佬预设、16个个人技能、57格(外环40格+十字中轴支路17格)中国地产棋盘
   ========================================================= */
window.XJY = window.XJY || {};

window.XJY.AVATARS = [
  "👑", "💼", "🏢", "🧗", "🍎", "🛡️", "🌹", "🦅", "💎", "🏦", "🐉", "🦁"
];

// 个人技能库（主动技能带冷却回合，被动技能自动生效）
window.XJY.SKILLS = {
  leverage: {
    id: "leverage",
    name: "高杠杆狂飙",
    type: "active",
    cooldown: 3,
    icon: "🔥",
    desc: "主动：立即向银行申请 ¥1,500 高杠杆过桥资金（冷却 3 回合）。"
  },
  small_target: {
    id: "small_target",
    name: "先定小目标",
    type: "active",
    cooldown: 4,
    icon: "🎯",
    desc: "主动：立即套现文旅副业获得 ¥1,800（冷却 4 回合）。"
  },
  prime_location: {
    id: "prime_location",
    name: "抄底之王",
    type: "passive",
    cooldown: 0,
    icon: "📉",
    desc: "被动：直接拿地拍地享受 9 折优惠。"
  },
  mountain_man: {
    id: "mountain_man",
    name: "合规守望者",
    type: "passive",
    cooldown: 0,
    icon: "⚖️",
    desc: "被动：所有税务格与事件罚款减免 50%。"
  },
  soho_rent: {
    id: "soho_rent",
    name: "核心收租公",
    type: "passive",
    cooldown: 0,
    icon: "🏙️",
    desc: "被动：他人踩中你的地块时租金额外 +20%。"
  },
  white_knight: {
    id: "white_knight",
    name: "白衣骑士",
    type: "active",
    cooldown: 5,
    icon: "🛡️",
    desc: "主动：获得 1 张「白衣骑士担保函」（限高时可免罚脱身，冷却 5 回合）。"
  },
  five_star: {
    id: "five_star",
    name: "五星级交付",
    type: "passive",
    cooldown: 0,
    icon: "🏗️",
    desc: "被动：所有建楼开发成本享受 85 折优惠。"
  },
  wild_growth: {
    id: "wild_growth",
    name: "野蛮生长",
    type: "active",
    cooldown: 4,
    icon: "⚡",
    desc: "主动：针对一名其他玩家，向其收取 ¥600 行业咨询费（冷却 4 回合）。"
  },
  dollar_bond: {
    id: "dollar_bond",
    name: "美元债展期",
    type: "active",
    cooldown: 5,
    icon: "💵",
    desc: "主动：从预售监管资金池提取最多 ¥1,200 应急资金（不足 ¥1,000 由银行补足，冷却 5 回合）。"
  },
  short_seller: {
    id: "short_seller",
    name: "做空狙击",
    type: "active",
    cooldown: 5,
    icon: "📉",
    desc: "主动：指定一名其他玩家，迫使其向监管资金池缴纳 ¥1,000 公关罚款（冷却 5 回合）。"
  },
  whitelist_report: {
    id: "whitelist_report",
    name: "实名举报",
    type: "active",
    cooldown: 6,
    icon: "🚨",
    desc: "主动：指定一名其他玩家触发监管调查，直接送入【限制高消费】（冷却 6 回合）。"
  },
  swap_pos: {
    id: "swap_pos",
    name: "移花接木",
    type: "active",
    cooldown: 5,
    icon: "🔄",
    desc: "主动：指定一名其他玩家，双方立即互换当前所在棋盘位置（冷却 5 回合）。"
  },
  bailout_master: {
    id: "bailout_master",
    name: "大而不倒",
    type: "passive",
    cooldown: 0,
    icon: "🏦",
    desc: "被动：每次经过【银行放贷】额外多领 ¥800 授信（合计 ¥2,800）。"
  },
  rent_shield: {
    id: "rent_shield",
    name: "金蝉脱壳",
    type: "passive",
    cooldown: 0,
    icon: "🧥",
    desc: "被动：踩中其他玩家地块时，支付租金享受 8 折减免。"
  },
  mortgage_pro: {
    id: "mortgage_pro",
    name: "金融魔术",
    type: "passive",
    cooldown: 0,
    icon: "🎩",
    desc: "被动：抵押地块融资时按 65% 地价放款（默认 50%）。"
  },
  auction_shark: {
    id: "auction_shark",
    name: "法拍狙击手",
    type: "passive",
    cooldown: 0,
    icon: "🔨",
    desc: "被动：在司法公开拍卖中竞得地块时，成交价享受 85 折优惠。"
  }
};

window.XJY.TYCOON_PRESETS = [
  {
    name: "许家印",
    title: "恒大皮带哥",
    avatar: "👑",
    color: "#e63946",
    quote: "要么不做，要做就做最大！",
    skillId: "leverage",
    isAI: false
  },
  {
    name: "王健林",
    title: "万达小目标",
    avatar: "💼",
    color: "#d4af37",
    quote: "先定一个能达到的小目标，比如挣它一个亿。",
    skillId: "small_target",
    isAI: true
  },
  {
    name: "李嘉诚",
    title: "长和李超人",
    avatar: "🏢",
    color: "#2a9d8f",
    quote: "地段，地段，还是地段。",
    skillId: "prime_location",
    isAI: true
  },
  {
    name: "王石",
    title: "万科登山家",
    avatar: "🧗",
    color: "#3b82f6",
    quote: "不行贿，做现代企业制度的守望者。",
    skillId: "mountain_man",
    isAI: true
  },
  {
    name: "潘石屹",
    title: "SOHO大叔",
    avatar: "🍎",
    color: "#f97316",
    quote: "用互联网思维盖核心区写字楼。",
    skillId: "soho_rent",
    isAI: true
  },
  {
    name: "孙宏斌",
    title: "融创并购王",
    avatar: "🛡️",
    color: "#a855f7",
    quote: "我就是来当白衣骑士的。",
    skillId: "white_knight",
    isAI: true
  },
  {
    name: "杨惠妍",
    title: "碧桂园掌门",
    avatar: "🌹",
    color: "#ec4899",
    quote: "给你一个五星级的家。",
    skillId: "five_star",
    isAI: true
  },
  {
    name: "冯仑",
    title: "万通思想家",
    avatar: "🦅",
    color: "#06b6d4",
    quote: "理想丰满，现实骨感，野蛮生长。",
    skillId: "wild_growth",
    isAI: true
  }
];

window.XJY.GROUP_COLORS = {
  brown: "#8b5a2b",
  lightblue: "#38bdf8",
  pink: "#ec4899",
  orange: "#f97316",
  red: "#ef4444",
  yellow: "#eab308",
  green: "#22c55e",
  darkblue: "#2563eb",
  cyan: "#14b8a6",
  indigo: "#6366f1",
  teal: "#0d9488",
  violet: "#8b5cf6",
  infra: "#64748b",
  finance: "#a855f7"
};

// 11x11 外环 40 格 (0..39) + 中间一横一竖十字支路 17 格 (40..56) = 57 格
window.XJY.BOARD_TILES = [
  { id: 0,  name: "银行放贷",     type: "go",       icon: "🏦", desc: "经过或停留获得银行授信 ¥2,000" },
  { id: 1,  name: "哈尔滨·冰城",  type: "property", group: "brown",     price: 600,  houseCost: 500,  rents: [20, 100, 300, 850, 1450, 2200] },
  { id: 2,  name: "市场风云",     type: "market",   icon: "📈" },
  { id: 3,  name: "长春·汽城",    type: "property", group: "brown",     price: 600,  houseCost: 500,  rents: [40, 180, 550, 1600, 2800, 3900] },
  { id: 4,  name: "土地增值税",   type: "tax",      icon: "🧾", amount: 1800 },
  { id: 5,  name: "恒大足球基地", type: "infra",    group: "infra",     icon: "⚽", price: 2000, fork: true, forkLabel: "中轴竖线北上" },
  { id: 6,  name: "沈阳·盛京府",  type: "property", group: "lightblue", price: 1000, houseCost: 500,  rents: [60, 280, 850, 2400, 3600, 4800] },
  { id: 7,  name: "政策风向",     type: "policy",   icon: "📜" },
  { id: 8,  name: "大连·星海湾",  type: "property", group: "lightblue", price: 1000, houseCost: 500,  rents: [60, 280, 850, 2400, 3600, 4800] },
  { id: 9,  name: "青岛·奥帆",    type: "property", group: "lightblue", price: 1200, houseCost: 500,  rents: [80, 360, 950, 2700, 4000, 5200] },

  { id: 10, name: "限制高消费",   type: "jail",     icon: "⛓️", desc: "探视或被列入限高名单" },
  { id: 11, name: "西安·曲江",    type: "property", group: "pink",      price: 1400, houseCost: 1000, rents: [100, 450, 1300, 3800, 5200, 6400] },
  { id: 12, name: "恒大财富信托", type: "finance",  group: "finance",   icon: "💳", price: 1500 },
  { id: 13, name: "武汉·光谷",    type: "property", group: "pink",      price: 1400, houseCost: 1000, rents: [100, 450, 1300, 3800, 5200, 6400] },
  { id: 14, name: "长沙·湘江",    type: "property", group: "pink",      price: 1600, houseCost: 1000, rents: [120, 520, 1550, 4200, 5800, 7200] },
  { id: 15, name: "万达文旅城",   type: "infra",    group: "infra",     icon: "🎡", price: 2000, fork: true, forkLabel: "中轴横线东进" },
  { id: 16, name: "成都·太古里",  type: "property", group: "orange",    price: 1800, houseCost: 1000, rents: [130, 600, 1700, 4600, 6200, 7800] },
  { id: 17, name: "市场风云",     type: "market",   icon: "📈" },
  { id: 18, name: "重庆·来福士",  type: "property", group: "orange",    price: 1800, houseCost: 1000, rents: [130, 600, 1700, 4600, 6200, 7800] },
  { id: 19, name: "昆明·滇池",    type: "property", group: "orange",    price: 2000, houseCost: 1000, rents: [150, 680, 1850, 5000, 6600, 8200] },

  { id: 20, name: "预售监管池",   type: "parking",  icon: "💰", desc: "停留领取监管账户内全部累计资金" },
  { id: 21, name: "厦门·鼓浪屿",  type: "property", group: "red",       price: 2200, houseCost: 1500, rents: [150, 700, 1900, 5200, 6600, 8000] },
  { id: 22, name: "政策风向",     type: "policy",   icon: "📜" },
  { id: 23, name: "南京·河西",    type: "property", group: "red",       price: 2200, houseCost: 1500, rents: [150, 700, 1900, 5200, 6600, 8000] },
  { id: 24, name: "苏州·金鸡湖",  type: "property", group: "red",       price: 2400, houseCost: 1500, rents: [170, 780, 2200, 5600, 7000, 8400] },
  { id: 25, name: "高铁新城枢纽", type: "infra",    group: "infra",     icon: "🚄", price: 2000, fork: true, forkLabel: "中轴竖线南下" },
  { id: 26, name: "杭州·钱江",    type: "property", group: "yellow",    price: 2600, houseCost: 1500, rents: [180, 850, 2400, 6000, 7400, 8800] },
  { id: 27, name: "天津·海河",    type: "property", group: "yellow",    price: 2600, houseCost: 1500, rents: [180, 850, 2400, 6000, 7400, 8800] },
  { id: 28, name: "商票供应链",   type: "finance",  group: "finance",   icon: "📑", price: 1500 },
  { id: 29, name: "台北·信义",    type: "property", group: "yellow",    price: 2800, houseCost: 1500, rents: [200, 920, 2600, 6400, 7800, 9200] },

  { id: 30, name: "资金链断裂",   type: "gotojail", icon: "🚨", desc: "美元债违约，直接进入限制高消费" },
  { id: 31, name: "广州·珠江",    type: "property", group: "green",     price: 3000, houseCost: 2000, rents: [210, 980, 2800, 6800, 8200, 9600] },
  { id: 32, name: "深圳·深圳湾",  type: "property", group: "green",     price: 3000, houseCost: 2000, rents: [210, 980, 2800, 6800, 8200, 9600] },
  { id: 33, name: "市场风云",     type: "market",   icon: "📈" },
  { id: 34, name: "香港·太平山",  type: "property", group: "green",     price: 3200, houseCost: 2000, rents: [230, 1100, 3100, 7200, 8800, 10500] },
  { id: 35, name: "海南·海花岛",  type: "infra",    group: "infra",     icon: "🏝️", price: 2000, fork: true, forkLabel: "中轴横线西行" },
  { id: 36, name: "政策风向",     type: "policy",   icon: "📜" },
  { id: 37, name: "上海·陆家嘴",  type: "property", group: "darkblue",  price: 3500, houseCost: 2000, rents: [260, 1250, 3500, 7800, 9500, 11500] },
  { id: 38, name: "房产税试点",   type: "tax",      icon: "🏛️", amount: 1000 },
  { id: 39, name: "北京·国贸CBD", type: "property", group: "darkblue",  price: 4000, houseCost: 2000, rents: [320, 1450, 4000, 8800, 10800, 13000] },

  // ===== 横向中轴支路（row 6，连接 15 万达文旅城 ↔ 35 海南·海花岛）=====
  { id: 40, name: "东莞·松山湖",  type: "property", group: "cyan",      price: 1100, houseCost: 600,  rents: [70, 320, 900, 2600, 3800, 5000], branch: 1 },
  { id: 41, name: "珠海·横琴",    type: "property", group: "cyan",      price: 1200, houseCost: 600,  rents: [80, 360, 1000, 2800, 4100, 5400], branch: 1 },
  { id: 42, name: "市场风云",     type: "market",   icon: "📈", branch: 1 },
  { id: 43, name: "佛山·顺德",    type: "property", group: "cyan",      price: 1300, houseCost: 600,  rents: [90, 400, 1100, 3000, 4400, 5800], branch: 1 },

  // ===== 十字交汇中心（row 6, col 6）=====
  { id: 44, name: "中央金融枢纽", type: "hub",      icon: "🏛️", desc: "横竖支路交汇处，停留领取过境分红 ¥500", branch: 3 },

  { id: 45, name: "合肥·滨湖",    type: "property", group: "indigo",    price: 1700, houseCost: 1000, rents: [120, 520, 1500, 4200, 5600, 7000], branch: 1 },
  { id: 46, name: "郑州·郑东",    type: "property", group: "indigo",    price: 1800, houseCost: 1000, rents: [130, 560, 1600, 4400, 5900, 7400], branch: 1 },
  { id: 47, name: "政策风向",     type: "policy",   icon: "📜", branch: 1 },
  { id: 48, name: "宁波·东部新城",type: "property", group: "indigo",    price: 1900, houseCost: 1000, rents: [140, 620, 1750, 4700, 6200, 7800], branch: 1 },

  // ===== 纵向中轴支路（col 6，连接 5 恒大足球基地 ↔ 25 高铁新城枢纽）=====
  { id: 49, name: "无锡·太湖",    type: "property", group: "teal",      price: 1300, houseCost: 800,  rents: [90, 400, 1100, 3000, 4300, 5600], branch: 2 },
  { id: 50, name: "常州·龙城",    type: "property", group: "teal",      price: 1400, houseCost: 800,  rents: [100, 440, 1250, 3400, 4700, 6000], branch: 2 },
  { id: 51, name: "政策风向",     type: "policy",   icon: "📜", branch: 2 },
  { id: 52, name: "南昌·红谷滩",  type: "property", group: "teal",      price: 1500, houseCost: 800,  rents: [110, 480, 1350, 3700, 5100, 6500], branch: 2 },

  { id: 53, name: "济南·泉城",    type: "property", group: "violet",    price: 1600, houseCost: 1000, rents: [115, 500, 1450, 4000, 5400, 6800], branch: 2 },
  { id: 54, name: "市场风云",     type: "market",   icon: "📈", branch: 2 },
  { id: 55, name: "石家庄·正定",  type: "property", group: "violet",    price: 1700, houseCost: 1000, rents: [120, 520, 1500, 4200, 5600, 7000], branch: 2 },
  { id: 56, name: "太原·龙城",    type: "property", group: "violet",    price: 1800, houseCost: 1000, rents: [130, 560, 1600, 4400, 5900, 7400], branch: 2 }
];

// 4 个交通枢纽分叉口配置（奇数继续外环主路，偶数拐入中轴十字支路）
window.XJY.FORKS = {
  5:  { mainNext: 6,  branchNext: 49, branchDir: "north", branchName: "纵向中轴（无锡→南昌→济南→高铁新城）" },
  15: { mainNext: 16, branchNext: 40, branchDir: "east",  branchName: "横向中轴（东莞→佛山→合肥→海花岛）" },
  25: { mainNext: 26, branchNext: 56, branchDir: "south", branchName: "纵向中轴（太原→济南→南昌→恒大足球）" },
  35: { mainNext: 36, branchNext: 48, branchDir: "west",  branchName: "横向中轴（宁波→合肥→佛山→万达文旅）" }
};

// 图结构：获取下一格 ID（支持十字支路双向直行穿过中心 44）
window.XJY.getNextTileId = function (tileId, branchChoice, branchDir) {
  if (window.XJY.FORKS[tileId] && branchChoice === "branch") {
    return window.XJY.FORKS[tileId].branchNext;
  }
  if (window.XJY.FORKS[tileId] && branchChoice === "main") {
    return window.XJY.FORKS[tileId].mainNext;
  }

  // 横向支路：东行 (15 -> 40..43 -> 44 -> 45..48 -> 35)
  if (branchDir === "east") {
    if (tileId >= 40 && tileId <= 47) return tileId + 1;
    if (tileId === 48) return 35;
  }
  // 横向支路：西行 (35 -> 48..45 -> 44 -> 43..40 -> 15)
  if (branchDir === "west") {
    if (tileId >= 41 && tileId <= 48) return tileId - 1;
    if (tileId === 40) return 15;
  }
  // 纵向支路：北行 (5 -> 49..52 -> 44 -> 53..56 -> 25)
  if (branchDir === "north") {
    if (tileId >= 49 && tileId <= 51) return tileId + 1;
    if (tileId === 52) return 44;
    if (tileId === 44) return 53;
    if (tileId >= 53 && tileId <= 55) return tileId + 1;
    if (tileId === 56) return 25;
  }
  // 纵向支路：南行 (25 -> 56..53 -> 44 -> 52..49 -> 5)
  if (branchDir === "south") {
    if (tileId >= 54 && tileId <= 56) return tileId - 1;
    if (tileId === 53) return 44;
    if (tileId === 44) return 52;
    if (tileId >= 50 && tileId <= 52) return tileId - 1;
    if (tileId === 49) return 5;
  }

  // 外环常规顺时针
  if (tileId === 39) return 0;
  if (tileId < 39) return tileId + 1;
  // 兜底
  return 0;
};

// 图结构：获取上一格 ID（后退步进）
window.XJY.getPrevTileId = function (tileId, branchDir) {
  if (tileId === 0) return 39;
  if (tileId < 40) return tileId - 1;
  if (branchDir === "east") {
    if (tileId === 40) return 15;
    if (tileId >= 41 && tileId <= 48) return tileId - 1;
  }
  if (branchDir === "west") {
    if (tileId === 48) return 35;
    if (tileId >= 40 && tileId <= 47) return tileId + 1;
  }
  if (branchDir === "north") {
    if (tileId === 49) return 5;
    if (tileId >= 50 && tileId <= 52) return tileId - 1;
    if (tileId === 44) return 52;
    if (tileId === 53) return 44;
    if (tileId >= 54 && tileId <= 56) return tileId - 1;
  }
  if (branchDir === "south") {
    if (tileId === 56) return 25;
    if (tileId >= 53 && tileId <= 55) return tileId + 1;
    if (tileId === 44) return 53;
    if (tileId === 52) return 44;
    if (tileId >= 49 && tileId <= 51) return tileId + 1;
  }
  return 0;
};

// 计算每个格子的 11x11 CSS Grid 坐标
window.XJY.getTileGridPos = function (index) {
  // 外环 0..39
  if (index >= 0 && index <= 10) return { row: 11, col: 11 - index };
  if (index >= 11 && index <= 20) return { row: 11 - (index - 10), col: 1 };
  if (index >= 21 && index <= 30) return { row: 1, col: 1 + (index - 20) };
  if (index >= 31 && index <= 39) return { row: 1 + (index - 30), col: 11 };

  // 横向中轴（row 6, cols 2..10）
  if (index >= 40 && index <= 48) return { row: 6, col: 2 + (index - 40) };

  // 纵向中轴（col 6, rows 10..7 & 5..2）
  if (index === 49) return { row: 10, col: 6 };
  if (index === 50) return { row: 9,  col: 6 };
  if (index === 51) return { row: 8,  col: 6 };
  if (index === 52) return { row: 7,  col: 6 };
  if (index === 53) return { row: 5,  col: 6 };
  if (index === 54) return { row: 4,  col: 6 };
  if (index === 55) return { row: 3,  col: 6 };
  if (index === 56) return { row: 2,  col: 6 };
  return { row: 6, col: 6 };
};

// 政策风向事件卡（含可针对其他玩家的互动事件）
window.XJY.POLICY_CARDS = [
  { text: "央行降准放水！立即前往【银行放贷】领取 ¥2,000 授信。", action: "move", target: 0 },
  { text: "「三条红线」大检查！每栋普通楼盘补缴合规费 ¥200，每座地标补缴 ¥800。", action: "repair", house: 200, hotel: 800 },
  { text: "棚改货币化安置重启！获得拆迁补偿红利 ¥1,500。", action: "cash", amount: 1500 },
  { text: "获得神秘「白衣骑士担保函」1 张，可在限制高消费时立即脱身（可交易）。", action: "jailcard" },
  { text: "美元债展期失败，遭遇司法冻结！直接进入【限制高消费】。", action: "gotojail" },
  { text: "获批绿色建筑示范项目，前往【北京·国贸CBD】视察。", action: "move", target: 39 },
  { text: "受邀出席博鳌地产论坛，前往【海南·海花岛】。", action: "move", target: 35 },
  { text: "预售资金强监管生效，向监管资金池补缴保证金 ¥900。", action: "tax", amount: 900 },
  { text: "首付比例下调，楼盘去化加速！获得回款 ¥1,100。", action: "cash", amount: 1100 },
  { text: "当选地产商会轮值主席，向每位同行发放公关红包 ¥200。", action: "payall", amount: 200 },
  { text: "学区划片临时调整，项目遇冷，后退 3 步。", action: "back", steps: 3 },
  { text: "「金融16条」落地，银行新增开发贷授信 ¥2,000。", action: "cash", amount: 2000 },
  { text: "核心城市取消限购！立即前往【上海·陆家嘴】。", action: "move", target: 37 },
  { text: "【恶意做空报告】指定一名同行缴纳 ¥800 舆情公关费进入监管池！", action: "target_tax", amount: 800 },
  { text: "【实名举报】指定一名同行触发监管核查，直接进入【限制高消费】！", action: "target_jail" },
  { text: "【项目截胡】指定一名同行，强制向其抽取 ¥700 渠道合作费！", action: "target_steal", amount: 700 }
];

// 市场风云事件卡（含可针对其他玩家的互动事件）
window.XJY.MARKET_CARDS = [
  { text: "港股大涨，高位减持套现成功！获得现金 ¥2,000。", action: "cash", amount: 2000 },
  { text: "恒驰汽车首款量产车发布（PPT版），吸引战投 ¥1,500。", action: "cash", amount: 1500 },
  { text: "理财产品到期挤兑，紧急垫付兑付资金 ¥1,200。", action: "tax", amount: 1200 },
  { text: "荣获年度商业领袖大奖，每位同行送来贺礼 ¥300。", action: "collectall", amount: 300 },
  { text: "获得「白衣骑士担保函」1 张，关键时刻保你平安（可交易）。", action: "jailcard" },
  { text: "审计机构出具保留意见，股价闪崩！缴纳保证金 ¥900。", action: "tax", amount: 900 },
  { text: "商票贴现成本飙升，向监管池支付财务费用 ¥700。", action: "tax", amount: 700 },
  { text: "文旅城国庆黄金周人山人海，门票分红 ¥1,100。", action: "cash", amount: 1100 },
  { text: "保交楼专项考核，每栋楼盘投入施工款 ¥300，每座地标投入 ¥900。", action: "repair", house: 300, hotel: 900 },
  { text: "提前抛售非核心写字楼回笼资金，获得 ¥1,800。", action: "cash", amount: 1800 },
  { text: "供应商集体起诉追债，被法院列入【限制高消费】！", action: "gotojail" },
  { text: "物业板块分拆上市成功！募集资金 ¥2,400。", action: "cash", amount: 2400 },
  { text: "【挖角高管】指定一名同行支付你 ¥900 违约补偿金！", action: "target_steal", amount: 900 },
  { text: "【恶意竞标】指定一名同行被迫向监管池补缴 ¥1,000 保证金！", action: "target_tax", amount: 1000 },
  { text: "【互换地块考察】指定一名同行，双方立即互换当前所在棋盘位置！", action: "target_swap" },
  { text: "年度分红大会召开，派发特别股息收到返利 ¥1,000。", action: "cash", amount: 1000 }
];
