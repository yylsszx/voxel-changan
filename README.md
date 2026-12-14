<div align="center">

# 方块长安 · Voxel Chang'an

**在方块世界里，重建大唐长安。**

一座以史料为纲、纯程序化生成的体素长安城——九衢如棋盘，百坊似菜畦，宫阙连云，曲江映月。

[![Deploy](https://img.shields.io/badge/Cloudflare_Pages-在线试玩-4a9d5f?style=flat-square)](#在线试玩)
[![License](https://img.shields.io/badge/License-MIT-d4af37?style=flat-square)](LICENSE)
[![Engine](https://img.shields.io/badge/Three.js-WebGL零依赖-241e16?style=flat-square)](#技术架构)

<img src="screenshots/cover.png" alt="明德晨曦" width="860"/>

*辰时·明德门外官道北望，五门道大城楼沐于朝晖*

</div>

---

## 这是什么

《方块长安》以经典沙盒玩法致敬 Minecraft，并将盛唐长安——人类中世纪规模最大的都城——在体素世界中程序化重建。整座城市由确定性随机算法逐区块生成：同一份代码，永远生成同一座长安；而你的每一次改造，都会写入存档。

- **世界**：外郭城墙与十一座城门、朱雀天街、宫城皇城、大明宫（含元殿·龙尾道·太液池蓬莱山）、东市西市、大雁塔与小雁塔、青龙寺、玄都观、平康坊、曲江池、杏园、芙蓉园……**六十余坊、二十六处胜迹**皆有所本
- **光影**：顶点级环境光遮蔽（AO）+ PCF 软阴影 + UnrealBloom 泛光 + ACES 电影级色调映射 + 全动态日夜循环（晨昏光色、日轮月轮、星汉、流云、灯笼辉光）
- **玩法**：创造模式——挖掘 / 放置 / 采集 46 种大唐物材（夯土、青砖、琉璃瓦、朱漆、幡旗、鼍鼓、牡丹……），自由飞行，昼夜流速可调
- **收集**：内置《长安图志》，亲临 26 处名胜即可录入，附史事本事与唐诗原句
- **零素材**：全部贴图在运行时以 Canvas 程序化绘制，全部音效由 WebAudio 合成，无任何外部资源文件

## 在线试玩

**https://voxel-changan.pages.dev**（Cloudflare Pages 托管，纯静态零后端）

本地运行：

```bash
git clone https://github.com/<你的用户名>/voxel-changan.git
cd voxel-changan
python3 -m http.server 3000
# 浏览器打开 http://127.0.0.1:3000
```

> 提示：需要经 HTTP 服务打开（ES 模块），直接双击 index.html 无法运行。

## 操作指南

| 按键 | 功能 | 按键 | 功能 |
|---|---|---|---|
| `W A S D` | 移动 | `左键` | 挖掘方块 |
| `空格` | 跳跃 / 双击切换飞行 | `右键` | 放置物材 |
| `Shift` | 飞行下降 | `中键` | 采集所指方块 |
| `Ctrl` | 疾行 | `1-9` / 滚轮 | 切换手持物材 |
| `E` | 物材图鉴 | `J` | 长安图志 |
| `M` | 舆图（小地图） | `F1` | 隐藏界面取景 |
| `F3` | 调试信息 | `Esc` | 菜单（画质/时间/存档） |

## 长安胜迹名录

| 地标 | 所据 |
|---|---|
| **明德门** | 外郭正南门，五门道并列，中为御道，外郭城门之冠 |
| **朱雀大街** | 天街宽百五十步，槐树成行号"槐衙"，白居易"十二街如种菜畦" |
| **宫城·太极殿** | 唐初听政正殿，"贞观之治"由此而出 |
| **皇城·朱雀门** | 百司衙署拱卫，门内尚书省、九寺五监 |
| **大明宫·丹凤门** | 号"盛唐第一门"，五门道 |
| **含元殿** | 龙首原上，龙尾道盘旋，元日大朝会"万国衣冠拜冕旒" |
| **太液池** | 一池三山之蓬莱，池心筑屿 |
| **东市 · 西市** | "东市贵、西市富"，西市为丝绸之路东方起点，胡姬酒肆、波斯邸、毡帐 |
| **平康坊** | 入夜灯火如昼的北里 |
| **大慈恩寺·大雁塔** | 玄奘译经，新科进士"雁塔题名" |
| **荐福寺·小雁塔** | 密檐砖塔，"雁塔晨钟"列关中八景 |
| **玄都观** | "玄都观里桃千树"，刘禹锡以桃花讥朝政 |
| **青龙寺** | 乐游原高处，空海入唐求法处 |
| **曲江池 · 杏园 · 芙蓉园** | 新科进士曲江流饮、杏园探花、紫云楼下彩幄连云 |
| **龙首渠 · 清明渠** | 引浐、洨水入城的命脉水系 |
| **灞桥 · 渭河 · 终南山 · 禁苑** | 灞桥折柳，八水绕长安，城南终南如屏 |

## 技术架构

```
voxel-changan/
├── index.html            # 单页外壳 + importmap（three 走本地 vendor）
├── style.css             # 墨色宣纸 · 朱砂鎏金界面
├── src/
│   ├── config.js         # 城市总体规划（城墙/街轴/宫市坐标）
│   ├── rng.js            # 确定性散列 · 值噪声 · fbm
│   ├── blocks.js         # 46 种方块注册表（旗标：透光/镂空/发光/十字花木）
│   ├── textures.js       # 程序化纹理工厂（60 张 16px 贴图 → 256px 图集）
│   ├── builder.js        # 营造法式：庑殿/攒尖/悬山、殿堂、门楼、佛塔、亭桥
│   ├── worldgen.js       # 地形：终南山脊、灞渭河曲、护城河、道路水渠、田庄
│   ├── city.js           # 坊格划分、市井、城门、寺观园林画师
│   ├── palaces.js        # 太极宫、皇城、大明宫营造
│   ├── pois.js           # 26 处胜迹图志（史事+诗句）
│   ├── mesher.js         # 面剔除 + 顶点AO + 法线 + 发光面路由 + 水面几何
│   ├── world.js          # 区块流式加载（预算制）、DDA 射线、编辑覆写
│   ├── player.js         # AABB 物理、指针锁定、创造飞行、挖掘放置
│   ├── sky.js            # 天空穹顶着色器、日轨（东升→正南→西落）、云、星
│   ├── postfx.js → main.js  # EffectComposer: Bloom + Output + FXAA
│   ├── ui.js             # 标题/加载/快捷栏/图鉴/图志/小地图/设置
│   ├── sound.js          # WebAudio 程序化音效与风虫鸟环境音
│   ├── particles.js      # 破方块碎屑
│   └── save.js           # localStorage 存档（编辑差分 + 玩家 + 图志）
├── vendor/three/         # 本地化 three.js r160（无 CDN 依赖）
└── tools/test.mjs        # Playwright 自动化验收（22 项，含昼夜像素断言）
```

**渲染管线**：`MeshLambert(图集+顶点色+alphaTest)` + 发光面走 `MeshBasic`（夜辉）+ 水面 `MeshPhong`（世界映射 UV 滚动）→ EffectComposer（HalfFloat）：`RenderPass → UnrealBloomPass → OutputPass(ACES+sRGB) → FXAA`。

**性能**：16×128×16 区块按视距环形队列每帧 6ms 预算构建；远区块自动卸载网格、LRU 回收体数据；阴影相机随玩家纹素对齐防抖动。

## 自动化验收

```bash
npm i -g playwright && playwright install chromium
python3 -m http.server 3000 &
node tools/test.mjs        # 22 项断言：载入/昼夜像素/挖掘放置/存档/物理/图志/六地标
node tools/test.mjs shots  # 附加 9 张高画质宣传截图
```

## 声明

本项目代码与全部美术资产均为原创，仅致敬 Mojang 开创的沙盒玩法，与其无任何关联。城池布局与本事注释参考《长安志》《唐两京城坊考》等史料及公开研究成果，诗作引用均已注明作者。仅作技术与文化演示之用。

## License

[MIT](LICENSE)
