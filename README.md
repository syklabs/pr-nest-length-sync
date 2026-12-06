# PR 剪辑工具箱

这是一个适用于 Premiere Pro 2026 的 UXP 面板，提供嵌套时长同步和收拢选中片段两个工具。项目使用 JavaScript、HTML 和 JSON，打包无需编译。

## 同步嵌套时长

编辑完内层后，回到外层时间轴选中要对齐的嵌套及其关联音频，点「同步时长」。

- 内层开头、中间或末尾增删内容后，点一次按钮即可按帧修剪嵌套的右边缘。
- 多层嵌套从里往外对齐。选中范围内的嵌套出点都会对齐到各自源序列的末尾。
- 延长只使用同轨的空余空间。空间不够时，面板显示「空间不足」。
- 选到普通剪辑会提示重新选择。时长已经对齐时，重复同步无需写入编辑。

目前适用于正向、原速播放的嵌套。遇到变速、倒放或修剪范围内的转场时，面板会提示。

## 收拢选中片段

在时间轴上选中要处理的音视频片段，点「收拢选中片段」。需要把链接的音视频一起移动时，请在 Premiere 中开启「链接选择」，并确认两者都选中了。

- 最左边的已选片段保留原位。重叠或首尾相接的已选片段一起移动，保持它们之间的相对位置。
- 后面的已选片段沿原轨向左收拢。遇到同轨片段或占用空隙的异轨片段时，会停在能到达的位置。标题、背景音乐等异轨素材已经完整覆盖当前连续范围时，片段可以在其覆盖范围内向左收拢。和转场相接的片段所在的连续范围留在原位。
- 没有选中音视频时，面板只显示提示。整次收拢可以用一次 `Ctrl+Z` 撤销。

收拢以连续时间范围为单位。时间上完全分开的手动链接片段可能会按各自所在的范围移动，改变彼此的间距。

在 Windows 版 Premiere Pro 26.3.0 中实测了链接音视频、跨轨障碍、空选区和一次撤销。

## 手动加载

在自己的 Premiere 上使用时，可以直接加载源码。

1. 完全退出 Premiere。
2. 新建 `%APPDATA%\Adobe\UXP\Plugins\External\com.walter.pr-editing-toolbox_1.1.0`。缺少的上级目录可以一并新建。
3. 将下表的六个源码文件放入此文件夹。目录名由 `manifest.json` 中的 `id` 和 `version` 通过下划线连接。
4. 如果以前手动加载过旧版，将 `External` 中以 `com.walter.nest-length-sync_` 开头的旧文件夹移出。
5. 重开 Premiere，在「窗口 → UXP 增效工具」里打开「PR 剪辑工具箱」。

[Adobe 社区的手动加载说明](https://community.adobe.com/bug-reports-733/in-premiere-pro-25-6-beta-my-uxp-plug-in-does-not-load-906630)

## 打包成 CCX

### Adobe 推荐方式
1. 从 Creative Cloud 桌面应用安装并打开 **UXP Developer Tool**。
2. 点 **Add Plugin**，选择本项目根目录的 `manifest.json`。
3. 点插件旁的 **⋯ → Package**，选择保存位置。工具会生成 `.ccx` 安装包。

### 手动打包
1. 在资源管理器里选中下表的六个源码文件，压缩为 `PR-Editing-Toolbox.zip`。打开 ZIP 后应直接看到 `manifest.json`。
2. 把文件后缀 `.zip` 改为 `.ccx`，得到 `PR-Editing-Toolbox.ccx`。

`.ccx` 使用 ZIP 格式，这两步用 Windows 自带的压缩功能即可。Adobe 的 **UXP Developer Tool** 也可以生成同样格式的安装包。[Adobe 打包说明](https://developer.adobe.com/premiere-pro/uxp/plugins/distribution/package/)

## 安装 CCX（必须安装 Creative Cloud 桌面应用）

双击 `.ccx` 并确认安装，完成后，在 Premiere 的「窗口 → UXP 增效工具」打开「PR 剪辑工具箱」。

如果没有安装 Creative Cloud 桌面应用，使用“手动加载”方式

[Adobe 安装说明](https://developer.adobe.com/premiere-pro/uxp/plugins/distribution/install/)

## 项目文件

| 文件 | 用途 |
| --- | --- |
| `manifest.json` | 插件名称、入口和适用版本 |
| `index.html` | 按钮和状态提示 |
| `panel.js` | 按钮事件和操作结果 |
| `premiere.js` | 读取 Premiere 时间轴，应用修剪或移动 |
| `sync.js` | 计算同步位置和检查可用空间 |
| `compact.js` | 计算收拢范围和安全移动距离 |
