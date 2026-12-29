/* =========================================================
   js/config.js - 8位地产大佬预设、40格中国地产棋盘、政策/市场卡库
   ========================================================= */
window.XJY = window.XJY || {};

window.XJY.AVATARS = [
  "👑", "💼", "🏢", "🧗", "🍎", "🛡️", "🌹", "🦅", "💎", "🏦", "🐉", "🦁"
];

window.XJY.TYCOON_PRESETS = [
  {
    name: "许家印",
    title: "恒大皮带哥",
    avatar: "👑",
    color: "#e63946",
    quote: "要么不做，要做就做最大！",
    isAI: false
  },
  {
    name: "王健林",
    title: "万达小目标",
    avatar: "💼",
    color: "#d4af37",
    quote: "先定一个能达到的小目标，比如挣它一个亿。",
    isAI: true
  },
  {
    name: "李嘉诚",
    title: "长和李超人",
    avatar: "🏢",
    color: "#2a9d8f",
    quote: "地段，地段，还是地段。",
    isAI: true
  },
  {
    name: "王石",
    title: "万科登山家",
    avatar: "🧗",
    color: "#3b82f6",
    quote: "不行贿，做现代企业制度的守望者。",
    isAI: true
  },
  {
    name: "潘石屹",
    title: "SOHO大叔",
    avatar: "🍎",
    color: "#f97316",
    quote: "用互联网思维盖核心区写字楼。",
    isAI: true
  },
  {
    name: "孙宏斌",
    title: "融创并购王",
    avatar: "🛡️",
    color: "#a855f7",
    quote: "我就是来当白衣骑士的。",
    isAI: true
  },
  {
    name: "杨惠妍",
    title: "碧桂园掌门",
    avatar: "🌹",
    color: "#ec4899",
    quote: "给你一个五星级的家。",
    isAI: true
  },
  {
    name: "冯仑",
    title: "万通思想家",
    avatar: "🦅",
    color: "#06b6d4",
    quote: "理想丰满，现实骨感，野蛮生长。",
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
  infra: "#64748b",
  finance: "#a855f7"
};

// 11x11 经典 40 格中国地产大棋盘（顺时针 0 -> 39）
// 0 在右下角，10 在左下角，20 在左上角，30 在右上角
window.XJY.BOARD_TILES = [
  { id: 0,  name: "银行放贷",     type: "go",       icon: "🏦", desc: "经过或停留获得银行授信 ¥2,000" },
  { id: 1,  name: "哈尔滨·冰城",  type: "property", group: "brown",     price: 600,  houseCost: 500,  rents: [20, 100, 300, 900, 1600, 2500] },
  { id: 2,  name: "市场风云",     type: "market",   icon: "📈" },
  { id: 3,  name: "长春·汽城",    type: "property", group: "brown",     price: 600,  houseCost: 500,  rents: [40, 200, 600, 1800, 3200, 4500] },
  { id: 4,  name: "土地增值税",   type: "tax",      icon: "🧾", amount: 2000 },
  { id: 5,  name: "恒大足球基地", type: "infra",    group: "infra",     icon: "⚽", price: 2000 },
  { id: 6,  name: "沈阳·盛京府",  type: "property", group: "lightblue", price: 1000, houseCost: 500,  rents: [60, 300, 900, 2700, 4000, 5500] },
  { id: 7,  name: "政策风向",     type: "policy",   icon: "📜" },
  { id: 8,  name: "大连·星海湾",  type: "property", group: "lightblue", price: 1000, houseCost: 500,  rents: [60, 300, 900, 2700, 4000, 5500] },
  { id: 9,  name: "青岛·奥帆",    type: "property", group: "lightblue", price: 1200, houseCost: 500,  rents: [80, 400, 1000, 3000, 4500, 6000] },

  { id: 10, name: "限制高消费",   type: "jail",     icon: "⛓️", desc: "探视或被列入限高名单" },
  { id: 11, name: "西安·曲江",    type: "property", group: "pink",      price: 1400, houseCost: 1000, rents: [100, 500, 1500, 4500, 6250, 7500] },
  { id: 12, name: "恒大财富信托", type: "finance",  group: "finance",   icon: "💳", price: 1500 },
  { id: 13, name: "武汉·光谷",    type: "property", group: "pink",      price: 1400, houseCost: 1000, rents: [100, 500, 1500, 4500, 6250, 7500] },
  { id: 14, name: "长沙·湘江",    type: "property", group: "pink",      price: 1600, houseCost: 1000, rents: [120, 600, 1800, 5000, 7000, 9000] },
  { id: 15, name: "万达文旅城",   type: "infra",    group: "infra",     icon: "🎡", price: 2000 },
  { id: 16, name: "成都·太古里",  type: "property", group: "orange",    price: 1800, houseCost: 1000, rents: [140, 700, 2000, 5500, 7500, 9500] },
  { id: 17, name: "市场风云",     type: "market",   icon: "📈" },
  { id: 18, name: "重庆·来福士",  type: "property", group: "orange",    price: 1800, houseCost: 1000, rents: [140, 700, 2000, 5500, 7500, 9500] },
  { id: 19, name: "昆明·滇池",    type: "property", group: "orange",    price: 2000, houseCost: 1000, rents: [160, 800, 2200, 6000, 8000, 10000] },

  { id: 20, name: "预售监管池",   type: "parking",  icon: "💰", desc: "停留领取监管账户内全部累计资金" },
  { id: 21, name: "厦门·鼓浪屿",  type: "property", group: "red",       price: 2200, houseCost: 1500, rents: [180, 900, 2500, 7000, 8750, 10500] },
  { id: 22, name: "政策风向",     type: "policy",   icon: "📜" },
  { id: 23, name: "南京·河西",    type: "property", group: "red",       price: 2200, houseCost: 1500, rents: [180, 900, 2500, 7000, 8750, 10500] },
  { id: 24, name: "苏州·金鸡湖",  type: "property", group: "red",       price: 2400, houseCost: 1500, rents: [200, 1000, 3000, 7500, 9250, 11000] },
  { id: 25, name: "高铁新城枢纽", type: "infra",    group: "infra",     icon: "🚄", price: 2000 },
  { id: 26, name: "杭州·钱江",    type: "property", group: "yellow",    price: 2600, houseCost: 1500, rents: [220, 1100, 3300, 8000, 9750, 11500] },
  { id: 27, name: "天津·海河",    type: "property", group: "yellow",    price: 2600, houseCost: 1500, rents: [220, 1100, 3300, 8000, 9750, 11500] },
  { id: 28, name: "商票供应链",   type: "finance",  group: "finance",   icon: "📑", price: 1500 },
  { id: 29, name: "台北·信义",    type: "property", group: "yellow",    price: 2800, houseCost: 1500, rents: [240, 1200, 3600, 8500, 10250, 12000] },

  { id: 30, name: "资金链断裂",   type: "gotojail", icon: "🚨", desc: "美元债违约，直接进入限制高消费" },
  { id: 31, name: "广州·珠江",    type: "property", group: "green",     price: 3000, houseCost: 2000, rents: [260, 1300, 3900, 9000, 11000, 12750] },
  { id: 32, name: "深圳·深圳湾",  type: "property", group: "green",     price: 3000, houseCost: 2000, rents: [260, 1300, 3900, 9000, 11000, 12750] },
  { id: 33, name: "市场风云",     type: "market",   icon: "📈" },
  { id: 34, name: "香港·太平山",  type: "property", group: "green",     price: 3200, houseCost: 2000, rents: [280, 1500, 4500, 10000, 12000, 14000] },
  { id: 35, name: "海南·海花岛",  type: "infra",    group: "infra",     icon: "🏝️", price: 2000 },
  { id: 36, name: "政策风向",     type: "policy",   icon: "📜" },
  { id: 37, name: "上海·陆家嘴",  type: "property", group: "darkblue",  price: 3500, houseCost: 2000, rents: [350, 1750, 5000, 11000, 13000, 15000] },
  { id: 38, name: "房产税试点",   type: "tax",      icon: "🏛️", amount: 1000 },
  { id: 39, name: "北京·国贸CBD", type: "property", group: "darkblue",  price: 4000, houseCost: 2000, rents: [500, 2000, 6000, 14000, 17000, 20000] }
];

// 16 张「政策风向」事件卡
window.XJY.POLICY_CARDS = [
  { text: "央行降准放水！立即前往【银行放贷】领取 ¥2,000 授信。", action: "move", target: 0 },
  { text: "「三条红线」大检查！每栋普通楼盘补缴合规费 ¥250，每座地标总部补缴 ¥1,000。", action: "repair", house: 250, hotel: 1000 },
  { text: "棚改货币化安置重启！获得拆迁补偿红利 ¥1,500。", action: "cash", amount: 1500 },
  { text: "获得神秘「白衣骑士担保函」1 张，可在限制高消费时立即脱身（可交易）。", action: "jailcard" },
  { text: "美元债展期失败，遭遇司法冻结！直接进入【限制高消费】。", action: "gotojail" },
  { text: "获批绿色建筑示范项目，前往【北京·国贸CBD】视察。", action: "move", target: 39 },
  { text: "受邀出席博鳌地产论坛，前往【海南·海花岛】。", action: "move", target: 35 },
  { text: "预售资金强监管生效，向监管资金池补缴保证金 ¥1,000。", action: "tax", amount: 1000 },
  { text: "首付比例下调，楼盘去化加速！获得回款 ¥1,000。", action: "cash", amount: 1000 },
  { text: "当选地产商会轮值主席，向每位同行发放公关红包 ¥250。", action: "payall", amount: 250 },
  { text: "学区划片临时调整，项目遇冷，后退 3 步。", action: "back", steps: 3 },
  { text: "「金融16条」落地，银行新增开发贷授信 ¥2,000。", action: "cash", amount: 2000 },
  { text: "环保督察叫停违规填海，缴纳罚款 ¥800 进入监管池。", action: "tax", amount: 800 },
  { text: "核心城市取消限购！立即前往【上海·陆家嘴】。", action: "move", target: 37 },
  { text: "城中村改造专项借款到账，获得资金 ¥1,200。", action: "cash", amount: 1200 },
  { text: "地方政府协调白名单融资，前往【杭州·钱江】考察。", action: "move", target: 26 }
];

// 16 张「市场风云」事件卡
window.XJY.MARKET_CARDS = [
  { text: "港股大涨，高位减持套现成功！获得现金 ¥2,000。", action: "cash", amount: 2000 },
  { text: "恒驰汽车首款量产车发布（PPT版），吸引战投 ¥1,500。", action: "cash", amount: 1500 },
  { text: "理财产品到期挤兑，紧急垫付兑付资金 ¥1,500。", action: "tax", amount: 1500 },
  { text: "荣获年度商业领袖大奖，每位同行送来贺礼 ¥300。", action: "collectall", amount: 300 },
  { text: "获得「白衣骑士担保函」1 张，关键时刻保你平安（可交易）。", action: "jailcard" },
  { text: "审计机构出具保留意见，股价闪崩！缴纳保证金 ¥1,000。", action: "tax", amount: 1000 },
  { text: "商票贴现成本飙升，向监管池支付财务费用 ¥750。", action: "tax", amount: 750 },
  { text: "文旅城国庆黄金周人山人海，门票分红 ¥1,000。", action: "cash", amount: 1000 },
  { text: "保交楼专项考核，每栋楼盘投入施工款 ¥400，每座地标投入 ¥1,150。", action: "repair", house: 400, hotel: 1150 },
  { text: "提前抛售非核心写字楼回笼资金，获得 ¥1,800。", action: "cash", amount: 1800 },
  { text: "供应商集体起诉追债，被法院列入【限制高消费】！", action: "gotojail" },
  { text: "物业板块分拆上市成功！募集资金 ¥2,500。", action: "cash", amount: 2500 },
  { text: "海外私人飞机与游艇维护费到期，支出 ¥600。", action: "tax", amount: 600 },
  { text: "新盘开盘「日光」，茶水费与定金回款 ¥1,200。", action: "cash", amount: 1200 },
  { text: "成功引入国资战略股东，前往【银行放贷】领取 ¥2,000。", action: "move", target: 0 },
  { text: "年度分红大会召开，派发特别股息收到返利 ¥900。", action: "cash", amount: 900 }
];

// 计算每个格子的 11x11 CSS Grid 坐标 (row: 1..11, col: 1..11)
window.XJY.getTileGridPos = function (index) {
  if (index >= 0 && index <= 10) return { row: 11, col: 11 - index };
  if (index >= 11 && index <= 20) return { row: 11 - (index - 10), col: 1 };
  if (index >= 21 && index <= 30) return { row: 1, col: 1 + (index - 20) };
  return { row: 1 + (index - 30), col: 11 };
};
