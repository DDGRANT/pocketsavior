# 许家印模拟器 · 中国地产大亨风云录（GitHub Pages 部署版）

一款黑金奢华财阀风的网页版《大富翁》深度策略游戏，支持 **2-8 人单机热座 / 人机对战** 与 **Firebase 实时多人联机**，纯静态前端架构，零构建步骤，开箱即部署到 GitHub Pages。

## 项目目录结构

```text
xujiayin-simulator/
├── index.html              # 主页面入口
├── .nojekyll               # 禁用 GitHub Pages 默认 Jekyll 处理
├── README.md               # 部署与联机配置说明
├── css/
│   └── style.css           # 黑金奢华主题样式、11x11 棋盘网格与弹窗样式
└── js/
    ├── config.js           # 8位地产大佬预设、40格中国地产棋盘、政策/市场事件卡库
    ├── audio.js            # Web Audio API 合成音效引擎
    ├── firebase-sync.js    # Firebase Realtime Database 实时联机与房间聊天同步
    ├── engine.js           # 核心规则引擎（拍地、司法拍卖、均衡建楼、抵押、并购、破产、AI）
    └── ui.js               # 大厅、棋盘、地契详情、资产管理、交易谈判与日志渲染
```

## 快速部署到 GitHub Pages

1. 在 GitHub 上新建一个公开仓库（例如 `xujiayin-simulator`）。
2. 解压本压缩包，将 `xujiayin-simulator/` 目录内的**所有文件和文件夹**上传到仓库根目录（确保 `index.html` 位于仓库根目录）。
3. 进入仓库的 **Settings → Pages**。
4. 在 **Build and deployment → Source** 选择 **Deploy from a branch**。
5. 分支选择 `main`（或 `master`），目录选择 `/ (root)`，点击 **Save**。
6. 等待 1~2 分钟，访问 `https://<你的用户名>.github.io/<仓库名>/` 即可游玩！

> **本地直接游玩**：本项目采用标准静态脚本加载，无需任何打包工具，解压后直接双击 `index.html` 即可在浏览器离线游玩单机/人机模式。

## 开启多人联机（Firebase 免费配置）

单机与人机模式无需任何配置即可直接游玩。如需开启跨设备多人联机：

1. 前往 [Firebase 控制台](https://console.firebase.google.com/) 免费创建一个项目。
2. 在左侧菜单选择 **构建 → Realtime Database**，点击「创建数据库」（测试模式即可）。
3. 在项目设置中注册一个 Web 应用，复制得到的 `firebaseConfig` 配置（至少需要 `apiKey` 和 `databaseURL`）。
4. **方式 A（推荐，写入代码永久生效）**：打开 `js/firebase-sync.js`，将你的配置填入文件顶部的 `DEFAULT_FIREBASE_CONFIG`。
5. **方式 B（网页端临时填入）**：部署后，点击游戏大厅右上角的 **「联机节点配置」** 按钮，粘贴配置 JSON 或逐项填写，刷新即可创建/加入联机房间。

## 核心玩法一览

- **8 位地产大佬 & 自定义名字**：预置许家印、王健林、李嘉诚、王石、潘石屹、孙宏斌、杨惠妍、冯仑，支持 2-8 人自由增减席位、修改昵称、切换人类/AI、更换头像与代表色。
- **11×11 经典 40 格中国地产棋盘**：涵盖 22 座核心城市楼盘、4 大文旅基建（恒大足球、万达文旅城、高铁新城、海花岛）、2 大金融供应链机构、银行放贷、限制高消费、预售监管资金池与资金链断裂。
- **高阶商业策略**：流拍触发全场司法拍卖、同色系垄断均衡建楼/拆楼、地块抵押融资与 55% 赎回、玩家间资产并购谈判（现金+地块+白衣骑士担保函）、债务危机筹款与资不抵债清盘。
