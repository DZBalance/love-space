# LOVE SPACE

A LITTLE UNIVERSE, JUST FOR YOU.

LOVE SPACE 是可公开分享的情侣纪念空间。GitHub Pages 版采用 HTML、CSS、JavaScript 和 IndexedDB，适合公开展示和个人手账。原 Next.js 版继续提供双管理员、服务端鉴权和密码分享。

## GitHub Pages 版

- 公开首页、照片墙、日记、时间轴、纪念日、旅行、视频和语音使用同一个 HTTPS 站点地址。站点由 GitHub 托管，访问者无需启动本机程序。
- 「我的手账」可以创建、编辑、删除、搜索和筛选回忆。附件单个上限为 25 MB。日记、媒体和设置写入当前浏览器的 IndexedDB，访客不会从网址读到你的本地数据。
- 换设备或清理浏览器前，可在「备份与恢复」导出 JSON。新设备可以从该备份导入，遇到相同编号时更新原记录。单份备份上限为 80 MB，备份内含原文和附件，请妥善保存。
- 本地手账数据按浏览器、站点和项目路径隔离。部署后的 HTTPS 页面与本机预览分别使用自己的存储。双管理员云端同步、受限链接和访客留言审核由原服务端版本提供。

### 运行和测试

使用 Node.js 24 和 pnpm 11。启动本地预览后打开 http://127.0.0.1:3211/love-space/。

```powershell
pnpm install --frozen-lockfile
node scripts/build-pages.mjs
node scripts/preview-pages.mjs
```

浏览器回归测试使用 `pnpm test:pages`，覆盖桌面、平板和手机宽度、项目子路径、重载后保存、备份恢复和浏览器间隔离。

### 让两部手机共用一个私密相册

两人打开同一个 `#/photos` 页面，分别用各自的账号登录，点击**上传到双人相册**。页面打开时每 15 秒同步一次，也可以点**刷新照片**。切回前台会立即检查新照片。关闭标签页后可能需要重新登录。**仅存到我的手账**只写入当前浏览器。已有手账不会自动上传，公开照片墙也不会显示私密照片。

登录框接受邮箱，或项目管理员预设的独立登录名。无邮箱登录名在认证系统内使用保留后缀 `@love-space.invalid`，不能接收邮件。请妥善保管每个人的登录资料。如需更换账号，应在 Supabase 中核实新用户并更新对应的成员 UID。

初次配置需要一个专用于 LOVE SPACE 的 Supabase 项目。可选 Free 计划，存储和流量有额度限制，项目也可能因长期不活跃暂停。保留原片备份。

1. 在 Supabase 的 SQL Editor 依次执行 [双人相册迁移](supabase/migrations/202612130001_shared_album.sql) 和 [相册读取权限](supabase/migrations/202612130002_album_storage_list.sql)。仅使用 Pages 时运行这两个文件即可。它们会创建私有桶 `love-space-pair`、成员表和权限规则。网页通过 Supabase Storage 读取列表，无需 Data API。
2. 在 Authentication → Users 中为两位成员分别创建已确认的邮箱账号，或使用两人已有的已验证账号。每人使用自己的密码。核对两个账号的 User UID，在 SQL Editor 将下方两个占位符替换成相应 UID 后执行。请勿将真实账号信息提交到仓库。

```sql
insert into love.album_members (seat, user_id)
values (1, '第一位成员的 UUID'), (2, '第二位成员的 UUID');
```

3. 在 Supabase Connect 面板复制 Project URL，从 Settings → API Keys 复制 Publishable key。到 GitHub 仓库 Settings → Secrets and variables → Actions → Variables，分别添加 `PAGES_SUPABASE_URL` 和 `PAGES_SUPABASE_PUBLISHABLE_KEY`。这两项会被编译进网页。不要填写数据库口令、secret 或 service_role。两项都留空时网页只提供本机保存。要在本机测试真实项目，可以把这两个值写入不提交的 `.env.local`，运行 `node --env-file=.env.local scripts/build-pages.mjs`。
4. 在 Actions → Deploy LOVE SPACE to GitHub Pages → Run workflow 重新发布 main。用两台设备分别登录，上传无敏感内容的测试图，确认对方能看到，未登录访问者只能看到公开内容。

每次最多 12 张，每张源文件不超过 25 MB。浏览器先将照片转为长边不超过 2048 像素的 JPG，再发送到私有桶，保留第一帧并移除 EXIF。图片读取使用 60 秒有效的签名链接。已发出的链接在有效期内仍可使用。账号权限由数据库中的两个成员 UID 及有效的 Supabase 会话共同决定。相册以外的媒体与笔记仍存在本机。

`node scripts/check-album.mjs` 在内存 PostgreSQL 中检查真实迁移和权限规则。`pnpm test:pages` 中的双人测试使用独立的 `dist-test` 和模拟 Supabase 接口。测试构建不上传 GitHub Pages。浏览器端使用 [supabase-js](https://github.com/supabase/supabase-js) 和按需加载的 [heic-to](https://github.com/hoppergee/heic-to)（LGPL-3.0，版本见锁文件），构建时一并复制依赖的许可文件。

### 发布

1. 将源码推送到由你控制的 GitHub 仓库。GitHub Free 的 Pages 适用于公开仓库。提交前确认 `.env.local`、`.love-space/`、备份和个人媒体未被 Git 跟踪。
2. 打开仓库 **Settings → Pages → Build and deployment**，将 **Source** 设为 **GitHub Actions**。
3. 推送 `main` 或 `master`，或在 **Actions → Deploy LOVE SPACE to GitHub Pages** 运行部署。工作流只上传 `dist/` 内构建出的静态站点。部署成功后以该次运行的 `github-pages` 环境显示的 HTTPS 网址为准。

### 更新公开内容

编辑 `static/public-content.json` 的 `settings` 和 `entries`，再提交 GitHub。每条公开回忆填写唯一 `id`、`kind`、`title` 和 `date`（`YYYY-MM-DD`）。可选字段有 `body`、`location`、`annual`（纪念日每年重复）。`kind` 支持 `photo`、`diary`、`event`、`anniversary`、`trip`、`video`、`audio`。如要发布附件，把文件放在 `static/public-media/`，添加例如 `"media": {"path": "public-media/flower.webp", "type": "image/webp"}`。只把你愿意公开的文件放进公开仓库，浏览器手账备份应单独保存。

## 原全栈版本本地运行

需要 Node.js 24 和 pnpm 11。在项目根目录执行以下命令。没有云端凭证时，开发模式使用本地 PostgreSQL（PGlite）和文件存储。

```powershell
pnpm install --frozen-lockfile
Copy-Item .env.example .env.local
pnpm db:migrate
pnpm dev
```

浏览器打开 http://localhost:3000。要使用管理中心，请在本机的 `.env.local` 填入两个独立邮箱、两套至少 12 字符的不同密码和可选昵称，再执行 `pnpm admin:init`。初始化完成后，可以从环境文件删除四个初始邮箱和密码变量。生产模式的本机预览需要在 `.env.local` 设置 `LOVE_SPACE_LOCAL=1`，然后执行 `pnpm build` 和 `pnpm start`。

使用两个浏览器配置文件或无痕窗口，可同时登录两个管理员。进入「管理中心 → 设置」填写恋爱开始日期、首页文案和站点时区，默认时区是 Europe/Berlin。头像、首页背景和音乐可从已上传的独立公开媒体选择。

## Supabase 配置

本地开发和验收可以先完成。正式部署需要一个可用的 Supabase 项目和可部署的 Vercel 项目。免费额度和是否收费由各平台套餐决定。

1. 在 Supabase 创建项目。在 **Connect** 面板获取数据库连接字符串。IPv4 客户端可以使用 **Session pooler**，填入实际数据库密码并保留 `sslmode=require`。本项目迁移连接需要能够创建表、Storage 策略和 Auth 触发器。
2. 在 **Connect** 或 **Project Settings → Data API** 获取项目 URL。在 **Project Settings → API Keys** 获取 Publishable key 和 Secret key。旧项目可以使用 `service_role` 作为服务端密钥替代。
3. 在 **Authentication → Sign In / Providers** 保持 Email 登录开启，关闭用户自行注册。网站会将登录校验发给 Supabase Auth，通过白名单识别两个管理员，再签发独立的应用设备会话。
4. 在本机 `.env.local` 填入下面的云端变量。移除 `LOVE_SPACE_LOCAL=1`，以免在临时目录建立本地库。用 Node 生成密钥，将输出写入 `LOVE_LETTER_KEY` 并妥善备份。

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
pnpm db:migrate
pnpm admin:init
```

两条命令需要在同一项目上执行。迁移会建立 `love` 私有数据库 schema、RLS、私有存储桶和 Auth 触发器。保持 `love` 不在 Data API 暴露 schema 列表中。存储桶为 `love-space-private`，浏览器只能用限定对象的签名上传授权，读取由应用服务端校验后使用 45 秒签名 URL 代理。请将 Supabase 全局上传上限设置在所选套餐允许的范围内，应用上限为照片 20 MB、音频 50 MB、视频 200 MB。超过平台上限的文件应缩小后上传。

| 变量 | 来源 | 设置位置 |
| --- | --- | --- |
| `DATABASE_URL` | Supabase Connect，使用支持 SSL 的连接字符串 | 本机 `.env.local` 和 Vercel |
| `SUPABASE_URL` | Supabase 项目 API URL | 本机 `.env.local` 和 Vercel |
| `SUPABASE_PUBLISHABLE_KEY` | Supabase API Keys 的 Publishable key | 本机 `.env.local` 和 Vercel |
| `SUPABASE_SECRET_KEY` | Supabase API Keys 的 Secret key。使用旧版时改设 `SUPABASE_SERVICE_ROLE_KEY` | 本机 `.env.local` 和 Vercel |
| `LOVE_LETTER_KEY` | 上述 Node 命令生成的 64 位十六进制值 | 本机 `.env.local` 和 Vercel。单独备份 |
| `SITE_ORIGIN` | 正式站点来源，形如 `https://example.vercel.app`，末尾无斜杠 | Vercel。如在本机连云端调试，设为 `http://localhost:3000` |
| `SUPABASE_STORAGE_ENDPOINT` | 可选。自定义 Supabase Storage 服务根地址，末尾无斜杠 | 需要自定义域时填入本机和 Vercel |
| `LOVE_ADMIN_A_EMAIL`、`LOVE_ADMIN_A_PASSWORD`、`LOVE_ADMIN_B_EMAIL`、`LOVE_ADMIN_B_PASSWORD` | 两位管理员各自设置。可选昵称变量见模板 | 仅本机初始化命令 |

管理员账号已经存在时，使用「管理中心 → 设置」维护各自的邮箱和密码。修改 Supabase Auth 密码、邮箱或封禁状态会撤销应用设备会话。

## Vercel 部署

1. 登录 Vercel，导入承载此工作区的私有 Git 仓库，框架预设选 **Next.js**，Node.js 版本选 **24.x**。也可以在已登录的 Vercel CLI 中从该项目目录部署。
2. 在 **Project Settings → Environment Variables** 填入上表的 Vercel 变量。把生产变量应用到 **Production**。若启用 Preview，建议连接独立的测试库，避免预览从正式站点读取私人数据。可在 Supabase 与 Vercel 地区选择中选相近的区域。
3. 在托管数据库上完成上述迁移和账号初始化，再部署项目。使用 Vercel 分配的 `.vercel.app` 地址即可。使用自定义域名时，按 Vercel 的 Domains 页面配置 DNS，并更新 `SITE_ORIGIN` 后重新部署。
4. 在真实网址上用两个账号执行下方验收清单，尤其核对 Supabase Auth、视频分片上传、大文件播放和分享撤销。设置前保持正式站点访问地址为待定。

只把变量名、示例值和 README 提交到 Git。真实的 `.env.local`、备份目录及情书密钥请放在受控位置。

## 权限与隐私

- 两个管理员各自登录、各自修改账号，拥有相同的内容管理权限。会话绑定数据库存储的随机令牌哈希，提供独立设备列表、退出、撤销与到期控制。
- 相册访问同时校验相册与照片。密码相册的分享可以读取相册内允许分享的照片，私密照片仍只对管理员开放。切换可见范围或删除会撤销相关的分享授权。
- 原图下载开关作用于原始照片文件。预览是另外生成的 WebP 文件，移除了原图元数据。视频和音频使用浏览器播放器，已获播放权限的用户可以保存收到的播放数据。
- 旅行地点默认只记录文本。要公开展示地图标记，需管理员明确勾选同意，并只允许一位小数的概略坐标。访客点击链接才会打开 OpenStreetMap。
- 未来情书以站点时区的开启日零点为准。受控读取函数在到期前不返回正文。数据库和完整备份保存加密正文，恢复时使用独立保管的密钥。
- 管理员和好友访问受限媒体时会写入审计记录。访客留言经审核公开，提交和点赞有服务端限流。

## 备份与恢复

后台「数据备份」提供记录的 JSON 导出。需要可用于恢复的完整快照时，在可信设备上执行以下命令，路径应在仓库外，并且目标目录尚未存在。

```powershell
pnpm data:backup "D:/LoveSpace-backups/2026-11-26"
```

快照包含 `data.json`、完整性清单 `manifest.json` 和 `media/objects/`。应用会话、临时上传、近期分享授权、初始管理员密码不会进入快照。分享密码哈希和已产生的回忆都需要保护，备份目录按私人数据处理。云端使用原来的 `LOVE_LETTER_KEY`。本地自动密钥保存在 `.love-space/letter-key`，复制到新本地数据目录，或把其 32 字节内容转为十六进制填入 `LOVE_LETTER_KEY`。

恢复至已迁移且刚初始化两位管理员的空目标。维护期间暂停该目标的站点流量。恢复工具按管理员 A、B 的槽位关联内容，保留新目标的登录凭据。

```powershell
pnpm data:restore "D:/LoveSpace-backups/2026-11-26"
pnpm data:check
```

`pnpm data:check` 使用隔离的临时本机数据库演练完整导出与恢复。恢复时校验数据库和每个媒体文件的 SHA-256、保留回忆权限、重建媒体引用，以及验证未来信件到期前后访问规则。

## 检查与验收

```powershell
pnpm typecheck
pnpm lint
pnpm db:check
pnpm build
pnpm exec playwright install chromium
$env:LOVE_TEST_PRODUCTION = "1"
pnpm test
pnpm data:check
```

测试数据和两个测试账号仅存在于隔离的本地测试库。生产构建的浏览器测试不接触网站正式数据。

| 交付验收项 | 验证方式 |
| --- | --- |
| 两独立管理员登录、并发上传、各账号设备会话 | 浏览器自动化。上线后使用两个真实账号复测 |
| 访客读公开照片、私密照片及原地址保护、私密日记 API | 浏览器页面和 API 自动化 |
| 指定分享空间隔离、密码撤销、相册权限叠加 | 用独立浏览器会话验证链接、API 和媒体访问 |
| 未来信件到期前拒绝读取，到期后开放 | 浏览器/API 测试与数据库到期演练 |
| 访客留言审核、照片去重点赞 | 浏览器自动化 |
| 照片、音频、视频上传和播放 | 浏览器自动化覆盖真实浏览器录音、本地文件和播放状态。上线后复测云端签名和分片上传 |
| 手机端导航、页面排版和录音 | Chrome 小屏自动化。上线后可在真实 iOS 与 Android 设备复测 |
| 退出、设备撤销、访问记录、回收与恢复 | 浏览器自动化 |
| 数据和文件备份、恢复验证 | 独立 PostgreSQL 数据库演练。上线后使用空的托管测试项目复测 |
| 纪念日倒计时、年度筛选、头像背景与音乐 | 登录后设置真实日期和素材，通过公开页检查展示 |
| 正式网址 | 需要用户的 Supabase 与 Vercel 项目后完成 |
