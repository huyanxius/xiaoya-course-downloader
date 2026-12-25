# 小雅课程资料助手

用于在小雅·师说（`*.ai-augmented.com/app/jx-web/*`）课程页一键整理并批量下载复习文档的 Chrome 扩展（Manifest V3）。

## 主要功能

- **课程大纲与概况**：解析课程概况页中的教学大纲、进度计划、考核方式与教师简介，并提取大纲附件（`.docx` / `.pdf` 等）。
- **课堂文档课件**：按课程章节目录归类下载 PPT、PDF、Word 与文本文档，自动跳过视频与音频文件。
- **课程汇总 Markdown**：导出 `00_课程资料汇总.md`，包含课程简介、大纲正文、公告、作业与任务截止时间线及文件清单。
- **两种保存方式**：
  - `下载选中`：通过浏览器下载队列归档到 `下载/小雅_导出/<课程名>/`。
  - `指定目录`：通过系统目录选择器直接写入指定本地文件夹。

## 安装方式

### 方式一：下载 Release 压缩包

1. 在本仓库右侧 **Releases** 页面下载 `xiaoya-course-downloader-v1.0.0.zip` 并解压。
2. 在 Chrome 地址栏打开 `chrome://extensions/`，开启右上角 **开发者模式**。
3. 点击左上角 **加载已解压的扩展程序**，选中解压后的 `xiaoya-course-downloader` 文件夹。
4. 打开或刷新任意小雅课程页面，页面底部会出现悬浮控制栏。

### 方式二：克隆源码加载

```bash
git clone https://github.com/huyanxius/xiaoya-course-downloader.git
```

在 `chrome://extensions/` 中点击 **加载已解压的扩展程序**，直接选中仓库根目录即可。

## 运行测试

```bash
node --test tests/xiaoya_api.test.mjs
```
