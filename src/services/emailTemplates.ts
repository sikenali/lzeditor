/**
 * 邮件模式（#email-mode）的数据源：邮件布局预设 + 常用模板。
 *
 * 本文件刻意不 import emailmd（MJML 编译体较大）——它只放纯数据，
 * 由懒加载的 EmailPreview 面板按需引入，主 chunk 不背 MJML 体积。
 * 布局 id → emailmd RenderOptions 的映射放在 EmailPreview 里（那里才 import emailmd）。
 */

export type EmailLayoutId = 'default' | 'narrow' | 'wide' | 'dark' | 'auto'

export interface EmailLayout {
  id: EmailLayoutId
  label: string
  desc?: string
}

/**
 * 邮件布局预设。id 与 emailmd 的 render 选项对应（映射见 EmailPreview）：
 * - default：浅色默认（600px）
 * - narrow / wide：调整内容列宽（contentWidth）
 * - dark：固定深色
 * - auto：跟随阅读器暗色（自动深色模式）
 */
export const EMAIL_LAYOUTS: EmailLayout[] = [
  { id: 'default', label: '默认（浅色 · 600px）', desc: '标准浅色邮件版式' },
  { id: 'narrow', label: '窄版（480px）', desc: '更紧凑的内容列宽' },
  { id: 'wide', label: '宽版（720px）', desc: '更宽的内容列宽' },
  { id: 'dark', label: '深色版式', desc: '固定深色邮件' },
  { id: 'auto', label: '自动深色', desc: '跟随阅读器暗色模式' },
]

export interface EmailTemplate {
  id: string
  label: string
  /** 下拉里的副标题说明 */
  desc?: string
  /** emailmd markdown 源码（含 frontmatter 与 ::: 指令）。 */
  markdown: string
}

/**
 * 常用模板。内容采用 emailmd 语法（frontmatter + ::: 指令 + {button} 等），
 * 选中后整篇替换当前文档正文，右侧即时渲染为邮件安全 HTML。
 */
export const EMAIL_TEMPLATES: EmailTemplate[] = [
  {
    id: 'welcome',
    label: '欢迎邮件',
    desc: '新用户引导',
    markdown: `---
preheader: "欢迎加入 —— 你的下一段旅程从这里开始"
brand_color: "#059669"
button_color: "#059669"
---

::: header
**懒猫工作台**
:::

# 你好，{{ name }}！

感谢注册。只需三步，几分钟就能把团队搬进来。

[开始使用](https://example.com/start){button width="full"}

::: callout
:bulb: 小提示：先去仪表盘逛逛，能解锁全部功能。
:::

## 接下来

::: steps
1. 验证邮箱

   确认你的地址，激活账户。
2. 创建第一个项目

   一块空白画布已经就位。
3. 邀请团队成员

   协作起来更好用。
:::

::: divider

::: footer
**懒猫工作台** · 为现代团队打造

你收到这封邮件是因为你在 lazycat.app 创建了账户 · [退订](https://example.com/unsub)
:::
`,
  },
  {
    id: 'password-reset',
    label: '密码重置',
    desc: '安全提醒',
    markdown: `---
preheader: "链接 60 分钟内有效，仅限使用一次"
brand_color: "#6366F1"
button_color: "#6366F1"
border_radius: "8px"
---

::: header
**Vault**
:::

# 被锁在外面了？别慌。

有人（希望是你）请求重置该账户的密码。点击下方按钮即可恢复正常。

[重置我的密码](https://example.com/reset?token=abc123){button width="full"}

::: callout center compact
:lock: 该链接 **60 分钟内** 有效，且只能使用一次。
:::

**不是你本人？** 你的密码没有变动，账户安全。仍被卡住？ [support@vaultapp.com](mailto:support@vaultapp.com) 随时帮你。

::: divider

::: footer
本次请求来自 **旧金山, CA** (203.0.113.7)。若不是你操作，可安全忽略。

**Vault** · [帮助中心](https://example.com/help) · [状态页](https://example.com/status)
:::
`,
  },
  {
    id: 'order-confirmation',
    label: '订单确认',
    desc: '电商发货通知',
    markdown: `---
preheader: "你的龟背竹正在路上 —— 2 月 15 日送达"
brand_color: "#C2410C"
button_color: "#C2410C"
card_color: "#FAF6EF"
border_radius: "12px"
font_family: "Georgia, 'Times New Roman', serif"
breaks: true
---

::: header
**Rooted**
:::

# 它已经出发了。

记得告诉其他植物，有新的小伙伴要来了。

[查看物流](https://example.com/track/RTD-7742){button}

::: steps
- [x] 已下单：2 月 12 日 —— 当天配土装盆
- [x] 已发货：2 月 13 日 —— USPS 地面，无需签收
- [ ] 预计送达：2 月 15 日（周三）
:::

::: centered
订单编号 **#RTD-7742** · [查看订单详情](https://example.com/orders/7742)
:::

::: callout
**龟背竹 Monstera Deliciosa**

6 寸陶瓷盆 · 易养护

明亮散射光 · 每周浇水
:::

|  |  |
| :--- | ---: |
| 龟背竹 6 寸盆栽 | ¥294.00 |
| 运费 | 免邮 |
| **合计** | **¥294.00** |

::: divider

::: footer
每个回复都有真正的植物爱好者在读。

**ROOTED CO.** · 波特兰, OR 97201
[养护指南](https://example.com/care) · [退订](https://example.com/unsub)
:::
`,
  },
  {
    id: 'invoice',
    label: '发票',
    desc: '账单/付款',
    markdown: `---
preheader: "发票 #NEB-2026-0217 —— 3 月 17 日前需支付 ¥65.00"
brand_color: "#7C3AED"
button_color: "#7C3AED"
border_radius: "8px"
breaks: true
---

::: header
### Nebula
:::

# 发票

#NEB-2026-0217 · 2026 年 2 月

::: stats columns=3
- 应付金额: ¥65.00
- 到期日: 2026-03-17
- 状态: 未支付
:::

[支付此发票](https://example.com/invoices/217/pay){button width="full"}

::: centered
[下载 PDF](https://example.com/invoices/217/pdf)
:::

|  |  |
| :--- | ---: |
| Pro 计划 · 月付 | ¥29.00 |
| 团队席位 × 3 | ¥27.00 |
| API 调用 × 12,430 | ¥9.00 |

:::: columns gap=0
::: column 93 right
3 月 17 日前应付

### ¥65.00
:::
::: column 7
:::
::::

::: divider

::: footer
**Nebula Inc.** · 800 Cloud Ave, San Francisco, CA 94107

[账单中心](https://example.com/billing) · [退订](https://example.com/unsub)
:::
`,
  },
  {
    id: 'newsletter',
    label: '月度 Newsletter',
    desc: '产品月刊',
    markdown: `---
preheader: "我们做了新东西，来看看。"
font_family: "ui-monospace, SF Mono, Menlo, Consolas, monospace"
background_color: "#FFE500"
content_color: "#FFE500"
button_color: "#0A0A0A"
button_text_color: "#FFE500"
border_radius: "0px"
---

::: highlight compact center bg=#0A0A0A color=#FFE500
**懒猫月刊 · 第 012 期 · 只出新品**
:::

# 新东西，零废话。

::: divider

::: callout
## 到这个份上，你知道懒猫月刊的存在了。

手冲、产地直采。以下是本月新闻：三款新单品，以及一款可能打乱你整个早晨的冷萃浓缩。
:::

::: highlight compact center bg=#0A0A0A color=#FFE500
**本月入袋**
:::

:::: columns gap=8
::: column 15
# 1
:::
::: column 85
**埃塞俄比亚耶加雪菲。** 明亮、果香。是那种让你闭眼的一杯。
:::
::::

:::: columns gap=8
::: column 15
# 2
:::
::: column 85
**哥伦比亚慧拉。** 顺滑、可可感。你下午三点的会刚结束。
:::
::::

::: highlight compact center bg=#0A0A0A color=#FFE500
**免费贴纸，每单都送。我们喜欢你。**
:::

[进店看看 →](https://example.com/shop){button width="full"}

::: divider

::: footer
**懒猫咖啡** · 小批量 · 大能量

© 2026 懒猫咖啡 · 42 Roaster Lane

[退订](https://example.com/unsub)
:::
`,
  },
  {
    id: 'release-notes',
    label: '版本更新',
    desc: '发布说明 / Changelog',
    markdown: `---
preheader: "CLI 2.4 —— 部署预览、一键回滚，冷启动再快 40%"
theme: dark
brand_color: "#A78BFA"
button_color: "#A78BFA"
button_text_color: "#0B0713"
border_radius: "10px"
---

::: header
### Nebula
:::

::: hero bg=#7C3AED color=#FFFFFF
**更新日志 · 2026 年 7 月**

# Nebula CLI 2.4

部署预览、一键回滚，以及冷启动少 40% 的冷。
:::

你反复提工单要的那三个功能，这次一起发了。

[查看完整变更](https://example.com/changelog/2.4){button}

## 部署预览，无需控制台

每个分支都有一条可分享的预览 URL：

\`\`\`js
import { nebula } from "@nebula/sdk";

const preview = await nebula.deploy({
  branch: "feat/checkout",
  env: "preview",
});

console.log(preview.url);
\`\`\`

::: divider

## 一条命令回滚

周五 16:59 上了个 bug？我们懂：

\`\`\`bash
nebula rollback --to v2.3.1
\`\`\`

流量几秒切回，坏掉的部署留档给复盘。

::: divider

::: footer
**Nebula Inc.** · 800 Cloud Ave, San Francisco, CA 94107

你订阅了版本更新 · [退订](https://example.com/unsub) · [全部版本](https://example.com/changelog)
:::
`,
  },
  {
    id: 'event-invite',
    label: '活动邀请',
    desc: '会议 / 大会',
    markdown: `---
preheader: "两天、一个舞台、零废话 —— 6 月 11–12 见"
brand_color: "#4F46E5"
button_color: "#4F46E5"
card_color: "#EEF2FF"
border_radius: "10px"
---

::: hero bg=#4F46E5 color=#FFFFFF
**6 月 11–12 · 波特兰, OR + 全程直播**

# Assemble 2026

没有供应商主题演讲，没有"协同效应"。两天，工程师只讲他们真正做过的事。

[预留席位](https://example.com/register){button.secondary}
:::

::: stats center columns=3
- 天数: 2
- 分享: 28
- 现场人数: 800
:::

你为谋生而造东西，在场的人也是 —— 每场分享都来自真正交付过、也真正翻过车的一线工程师。

## 选你的赛道

:::: columns
::: column 48 bg=#EEF2FF
**构建赛道**

大规模 schema 迁移、monorepo 成本，以及一份非常诚实的复盘。
:::
::: column 4
:::
::: column 48 bg=#EEF2FF
**成长赛道**

Staff 工程师功力、体面地说"不"，以及不烧人的团队。
:::
::::

::: highlight center
**早鸟价 4 月 30 日截止** —— 之后票价上涨 ¥150。
:::

[预留席位](https://example.com/register){button width="full"}

::: footer
**Assemble Conf** · 121 SE Main St, Portland, OR

你在 assembleconf.com 订阅了活动动态 · [退订](https://example.com/unsub)
:::
`,
  },
  {
    id: 'product-announcement',
    label: '新品发布',
    desc: '功能 / 产品上新',
    markdown: `---
preheader: "离线全开 —— 地图、路线、零信号也能用的 GPS"
brand_color: "#B45309"
button_color: "#B45309"
card_color: "#FDF1DF"
border_radius: "10px"
---

::: header
### ATLAS
:::

::: hero bg=#78350F color=#FFFFFF
**新品 · 离线全开**

# 山径没有信号。

现在 Atlas 也不需要了。
:::

出门前下载任意区域 —— 全量地形图、轨迹路线、实时 GPS，信号没了也照跑。

[获取离线全开](https://example.com/offline){button}

:::: columns
::: column 48 bg=#FDF1DF
**整个区域，一键下载**

一分钟拿整条喀斯喀特山脉 —— 每个步道、水源、营地都在里面。
:::
::: column 4
:::
::: column 48 bg=#FDF1DF
**零信号 GPS**

飞行模式下你的蓝点照样在线。续航够整个周末，不只是一个上午。
:::
::::

|  |  |
| :-- | --: |
| 区域下载 | Wi-Fi 下约 1 分钟 |
| 离线存储 | 最小 120 MB |
| 支持 | iOS · Android · Watch |

::: callout compact
:zap: **已经是 Atlas Pro？** 离线全开已包含在内 —— 更新应用，今晚就下第一个区域。
:::

::: highlight center bg=#1C1917 color=#FDBA74
**今天开始推送。** 更新 Atlas，走远一点回家。
:::

::: footer
**ATLAS** · 给会离开地图的人做的地图

400 Basecamp Rd · Boulder, CO 80302

[退订](https://example.com/unsub) · [偏好设置](https://example.com/prefs)
:::
`,
  },
  {
    id: 'confirm-email',
    label: '邮箱验证',
    desc: '验证码 / 注册确认',
    markdown: `---
preheader: "你的验证码：DFY-X7U —— 10 分钟内有效"
theme: dark
brand_color: "#8B95F6"
border_radius: "10px"
---

::: header
**懒猫**
:::

# 确认你的邮箱

把下面的验证码填入已打开的浏览器窗口，即可完成登录。

::: callout center
# DFY-X7U
:::

该验证码 10 分钟后失效。若不是你本人请求，可安全忽略此邮件。

::: divider

::: footer
懒猫 · 123 Main St

[退订](https://example.com/unsub)
:::
`,
  },
]

export function getEmailTemplate(id: string): EmailTemplate | undefined {
  return EMAIL_TEMPLATES.find(t => t.id === id)
}
