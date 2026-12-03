# 嵌套时长同步

这是一个适用于 Premiere Pro 2026 的 UXP 面板。选中一段嵌套，点「同步时长」即可按当前内层时长对齐一次。项目使用 JavaScript、HTML 和 JSON，打包无需编译。

## 插件说明

- 内层开头、中间或末尾增删内容后，点一次按钮即可按帧修剪嵌套的右边缘。
- 多层嵌套从里往外对齐。选中范围内的嵌套出点都会对齐到各自源序列的末尾。
- 延长只使用同轨的空余空间。空间不够时，面板显示「空间不足」。
- 选到普通剪辑会提示重新选择。时长已经对齐时，重复同步无需写入编辑。

目前适用于正向、原速播放的嵌套。遇到变速、倒放或修剪范围内的转场时，面板会提示。项目已通过模拟测试，尚未在 Premiere 中安装实测。

## 手动加载

在自己的 Premiere 上使用时，可以直接加载源码。

1. 完全退出 Premiere。
2. 新建 `%APPDATA%\Adobe\UXP\Plugins\External\com.walter.nest-length-sync_1.0.0`。缺少的上级目录可以一并新建。
3. 将项目中的文件全部放入最后一级文件夹。最后一级目录名由 `manifest.json` 中的 `id` 和 `version` 通过下划线连接。
4. 重开 Premiere，在「窗口 → UXP 增效工具」里打开「嵌套时长同步」。

[Adobe 社区的手动加载说明](https://community.adobe.com/bug-reports-733/in-premiere-pro-25-6-beta-my-uxp-plug-in-does-not-load-906630)

## 使用方式

1. 编辑完内层后，回到外层时间轴选中要对齐的嵌套和它的关联音频。
2. 点「同步时长」，完成后面板显示结果。如提示「空间不足」，腾出空位后再点一次。

## 打包成 CCX

### Adobe 推荐方式
1. 从 Creative Cloud 桌面应用安装并打开 **UXP Developer Tool**。
2. 点 **Add Plugin**，选择本项目根目录的 `manifest.json`。
3. 点插件旁的 **⋯ → Package**，选择保存位置。工具会生成 `.ccx` 安装包。

### 手动打包
1. 在资源管理器里选中上面五个源码文件，压缩为 `NestLengthSync.zip`。打开 ZIP 后应直接看到 `manifest.json`。
2. 把文件后缀 `.zip` 改为 `.ccx`，得到 `NestLengthSync.ccx`。

`.ccx` 使用 ZIP 格式，这两步用 Windows 自带的压缩功能即可。Adobe 的 **UXP Developer Tool** 也可以生成同样格式的安装包。[Adobe 打包说明](https://developer.adobe.com/premiere-pro/uxp/plugins/distribution/package/)

## 安装 CCX（必须安装 Creative Cloud 桌面应用）

双击 `.ccx` 并确认安装，完成后，在 Premiere 的「窗口 → UXP 增效工具」打开「嵌套时长同步」。

如果没有安装 Creative Cloud 桌面应用，使用“手动加载”方式

[Adobe 安装说明](https://developer.adobe.com/premiere-pro/uxp/plugins/distribution/install/)

## 项目文件

| 文件 | 用途 |
| --- | --- |
| `manifest.json` | 插件名称、入口和适用版本 |
| `index.html` | 按钮和状态提示 |
| `panel.js` | 点击按钮，执行一次同步 |
| `premiere.js` | 读取 Premiere 时间轴并应用修剪 |
| `sync.js` | 计算同步位置和检查可用空间 |
