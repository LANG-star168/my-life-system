# AI 人生管理系统 PWA

手机优先的静态 PWA 网页 App，用于长期追踪英语口语、抖音/TikTok 短视频、减肥和每日复盘。数据暂时保存在当前浏览器的 `localStorage`。

## 本地测试

推荐通过本地服务器打开，录音权限更稳定：

```powershell
cd C:\Users\Admin\Desktop\My_Life_System\app
python serve.py
```

浏览器访问：

```text
http://127.0.0.1:5173/index.html
```

也可以双击 `start-server.bat`，保持黑色窗口打开后访问上面的地址。

## Vercel 部署

1. 把项目推送到 GitHub，或在 Vercel 中导入本地项目所在仓库。
2. 在 Vercel 新建 Project。
3. 设置：
   - Framework Preset：Other
   - Root Directory：`app`
   - Build Command：留空
   - Output Directory：`.`
4. 点击 Deploy。
5. 部署完成后，用 Vercel 提供的 `https://...vercel.app` 地址访问。

## 手机添加到桌面

Android Chrome：

1. 用 Chrome 打开 Vercel 地址。
2. 点击右上角菜单。
3. 选择“添加到主屏幕”或“安装应用”。

iPhone Safari：

1. 用 Safari 打开 Vercel 地址。
2. 点击底部分享按钮。
3. 选择“添加到主屏幕”。

## 数据说明

当前版本不需要后端，所有记录保存在当前设备当前浏览器的 `localStorage`。换手机、换浏览器或清理网站数据后，记录不会自动同步。

## 已包含功能

- 今日任务
- 今日三大任务：英语口语、抖音/TikTok 短视频、减肥
- 内置 30 天每日任务计划
- 自动显示 Day 1 到 Day 30
- 支持手动切换查看其他天
- 三大任务独立完成打卡
- 英语口语模块：每日视频素材、5 步练习流程、录音、ChatGPT 对练提示词、5 句朗读打卡
- 每日打卡
- 连续天数统计
- 英语学习记录
- 抖音/TikTok 发布记录
- 体重、运动、饮食记录
- 每日复盘
- 最近记录
- 本地 `localStorage` 数据保存

## 文件结构

```text
app/
  index.html
  styles.css
  app.js
  daily-plans.js
  manifest.json
  service-worker.js
  vercel.json
  icons/
    icon-192.png
    icon-512.png
  serve.py
  start-server.ps1
  start-server.bat
  README.md
```

## 打卡规则

首页会自动加载今天对应的 Day 任务。英语、视频、减肥三个任务都点击“完成”后，底部“完成今日打卡”按钮才可以使用。

手动切换到其他 Day 时只能查看计划，不能给非当天任务打卡。

英语任务需要在“英语口语模块”里完成：视频学习、Shadowing、录音、ChatGPT 对练、5 句朗读都完成后，首页英语任务会自动变成已完成。

## 录音说明

录音需要浏览器麦克风权限。建议通过 `http://127.0.0.1:5173/` 打开系统，直接双击 `index.html` 的 `file://` 模式可能无法录音。

录音会以浏览器本地数据保存。第一版适合保存每天 30 秒左右的练习录音，浏览器空间不足时请缩短录音时长。
