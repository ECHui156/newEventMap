# 中国事件地图（newEventMap）

一个基于 ECharts 的中国地图可视化项目：
- 主地图按“各省文章数量”显示热力层级；
- 点击省份后，展示省级放大地图与右侧图文事件列表；
- 支持本地 JSON 数据编辑（浏览器 File System Access API）。

---

## 重要说明（请先看）

本仓库用于提交到 GitHub 时，**可不包含 data.json**。  
这意味着：任何克隆此仓库的人，首次运行前都需要自行准备数据文件，或通过“数据管理”面板打开自己的 JSON 文件。

仓库已提供 `data.sample.json` 作为格式示例，请按下文方式复制为 `data.json` 使用。

项目已对缺失 data.json 做了兜底处理：
- 页面可正常打开；
- 地图会进入空数据展示状态；
- 你可以后续再加载/创建自己的数据。

---

## 功能概览

- 中国主地图（省份热力）
- 省份详情联动（左侧放大地图 + 右侧事件卡片）
- 事件标点（基于 `coordinate` 经纬度）
- 标点按时间渐变着色（基于 `date`）
- 本地 JSON 文件编辑、保存、切换（目录模式/单文件模式）

---

## 技术栈

- HTML5 + CSS3 + JavaScript（原生）
- [Apache ECharts 5](https://echarts.apache.org/)
- 阿里云 DataV 行政区 GeoJSON 服务

---

## 项目结构

- index.html：页面结构
- style.css：页面样式
- script.js：地图逻辑、交互、CMS 编辑逻辑
- 数据维护操作指南.md：面向维护人员的数据编辑说明
- data.sample.json：示例数据模板（建议提交到 GitHub）
- data.json：运行数据（本地使用，建议不提交）
- .gitignore：忽略本地 data.json，避免误提交真实数据

---

## 本地使用方法

### 1）准备运行环境

建议使用 VS Code 的本地 Web 服务（如 Live Server）启动，确保通过 `http://localhost` 访问。  
不要直接双击用 `file://` 打开页面，否则部分浏览器能力会受限。

### 2）直接预览（无 data.json）

如果仓库里没有 data.json，页面仍可启动，但会显示空数据状态。

### 3）加载你自己的数据

有两种方式：

- **方式 A（推荐）**：在项目根目录创建 `data.json`，刷新页面自动加载；
- **方式 B**：点击右下角“数据管理”按钮，使用“打开本地 JSON 文件”或“授权工作目录”加载你的数据文件。

推荐首次操作：
- 复制 `data.sample.json` 一份并重命名为 `data.json`；
- 在 `data.json` 中替换为你的真实内容。

---

## data.json 必要格式（核心）

### 顶层结构必须是：

```json
{
  "events": {
    "110000": {
      "province": "北京市",
      "adcode": "110000",
      "articles": [
        {
          "title": "示例事件标题",
          "date": "1964-00-00",
          "summary": "这里填写事件摘要正文。",
          "image": "",
          "imageCaption": "",
          "coordinate": [116.40, 39.90]
        }
      ]
    },
    "310000": {
      "province": "上海市",
      "adcode": "310000",
      "articles": []
    }
  }
}
```

---

## 字段说明

### 省份层（`events[adcode]`）

- `province`：省份名称（建议全称）
- `adcode`：6 位行政区代码（字符串）
- `articles`：事件数组

### 事件层（`articles[]`）

- `title`：标题（建议填写）
- `date`：日期字符串（建议 `YYYY-MM-DD`；也兼容 `YYYY-00-00`、`YYYY-MM-00`）
- `summary`：正文摘要
- `image`：图片 URL（可留空）
- `imageCaption`：图片说明（可留空）
- `coordinate`：经纬度数组 `[lng, lat]`（可为 `null`）

> 说明：只有提供合法 `coordinate` 的事件，才会在地图上显示标点。

---

## 自填加数据操作（给首次使用者）

### 步骤 1：新建 data.json

在项目根目录创建 `data.json` 文件，复制上面的模板。

### 步骤 2：新增一个省份

在 `events` 下新增一个 adcode 节点，例如：`"420000"`（湖北省）。

### 步骤 3：新增文章

在该省份的 `articles` 数组里追加对象，至少建议填写：
- `title`
- `date`
- `summary`

如要地图标点，再补：
- `coordinate: [经度, 纬度]`

### 步骤 4：保存并刷新页面

刷新后点击对应省份，即可查看新数据。

---

## 可视化与数据的关系

- 省份热力值 = 该省 `articles.length`
- 主图/省图事件标点 = `articles` 中 `coordinate` 合法的条目
- 标点时间渐变 = `date` 可被解析时生效；无效日期会显示为默认色

---

## 常见问题（尤其是无 data.json 场景）

### Q1：克隆后页面没有内容，是不是坏了？
不是。通常是因为仓库未提供 `data.json`。请按本文格式自行创建，或用“数据管理”打开你自己的 JSON。

### Q2：为什么某条文章没显示标点？
多半是 `coordinate` 缺失或格式错误。必须是 `[lng, lat]`，且范围合法。

### Q3：为什么只显示“暂无事件记录”？
可能是：
- 该省没有对应 adcode 节点；
- `articles` 是空数组；
- JSON 结构写错导致读取失败。

### Q4：日期写 `1966-00-00` 可以吗？
可以。项目会按模糊日期显示，并参与时间分段映射（内部会做兼容处理）。

---

## 给 GitHub 使用者的建议

- 本仓库已在 `.gitignore` 中忽略 `data.json`；
- 建议提交 `data.sample.json`，用于说明数据格式；
- 提交时保留本 README，确保他人知道“项目可在无 data.json 下运行，但需要自行补充数据”。

---

## 许可证与用途

本项目用于学习与演示。请确保你填入的文本与图片素材符合对应版权与使用规范。