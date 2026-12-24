# Flyvia 飞途

**一张地图比较直飞、常规转机和中途停留。** 选择出发机场、目的地和日期，再指定想在中间城市停几天。Flyvia 在本机启动 Python 服务，用 [Fast Flights](https://github.com/AWeirdDev/flights) 查询 Google Flights 的单程经济舱人民币报价。无需 API 密钥、云端部署或 Node.js。

## 第一次使用

克隆仓库或将源码完整解压到可写目录。先安装 [Python](https://www.python.org/downloads/)，建议使用 64 位 Python 3.12。Windows 安装时勾选 **Add Python to PATH** 或使用 Python Launcher。

| 平台 | 在项目文件夹双击 |
| --- | --- |
| macOS | `Flyvia.command` |
| Windows | `Flyvia.bat` |

第一次启动会联网，在项目目录创建独立的 `.venv`，安装应用并打开浏览器。若只有 Python 3.9，脚本会通过 pip 安装 uv 到 `.bootstrap`，再自动下载独立的 Python 3.12。应用运行需要 Python 3.10 以上。脚本不修改系统 Python 或全局 PATH。后续双击同一脚本即可启动。使用时保留终端窗口，按 **Ctrl+C** 停止。

macOS 启动器会先验证虚拟环境、标准库和 Flyvia 依赖。发现损坏后，安装器会把旧环境移到项目下的 `.flyvia-backups/`，再联网重建。首次安装中断后可重新启动。若遇到旧版的 `/install` 或 `No module named 'encodings'` 错误，请使用新版启动脚本。可在终端运行 `./Flyvia.command --version` 检查安装。

若 macOS 解压后缺少可执行权限，在项目目录运行 `sh Flyvia.command`。Windows 请先解压，避免从压缩包预览窗口运行。移动已安装的应用时，建议在新目录重新解压原始源码并启动，虚拟环境含有绝对路径。

## 使用 flyvia 命令

有 [pipx](https://pipx.pypa.io/) 的用户，在包含 `pyproject.toml` 的目录运行以下两行。确保 pipx 的应用目录已经加入 PATH。

```sh
pipx install .
flyvia
```

也可以使用上面双击安装好的虚拟环境。macOS 终端执行 `source .venv/bin/activate`，Windows 命令提示符执行 `.venv\Scripts\activate.bat`，随后输入 `flyvia`。如果已在其他 Python 3.10+ 虚拟环境内，直接执行 `python -m pip install .`。安装应用后，`python -m flyvia` 与 `flyvia` 等效。单独安装 requirements.txt 仅安装运行依赖。

| 命令 | 行为 |
| --- | --- |
| `flyvia` | 打开默认浏览器，优先使用 http://127.0.0.1:4178/，端口占用时自动另选 |
| `flyvia --no-browser` | 只输出地址，手动打开 |
| `flyvia --port 8181` | 使用指定端口，端口冲突时提示错误 |
| `flyvia --debug` | 在终端显示上游响应摘要、解析信息和异常堆栈 |
| `flyvia --version` | 显示已安装版本 |

## 查询和隐私

- 默认纽约 JFK 至福州 FOC，支持内置的 29 个机场。低价优先模式从最多 16 个候选中按两张票合计展示最多 10 城。热门城市模式按精选名单推荐 10 城，不代表实时热度。也可手选最多 10 个中途机场，停留 1 至 30 天。地图支持拖动、缩放和点选价格，详情展示实际航段及起降地的当地时间。
- 在返回的有效报价中，常规行程分别保留最低价直飞和转机方案。总行程最短按起飞到最终抵达的实际时差计算，含转机和停留。飞行时间最短只累加分段飞行时间。两种时间模式按首票抵达日分别查询下一程，选出有报价的前 10 城。低价和热门模式的分票行程先取最低价第一张票，按抵达当地的日历日期加停留天数，再取当天最低价的第二张票。每张票可包含转机。此方法不穷举所有组合。价格为一位成人两张票之和，未包括住宿、签证和机场间交通。
- 例如第一张票于 1 月 31 日抵达东京，停留 3 天会查询 2 月 3 日从东京出发的机票。地图连线只表示城市组合。请自行核实分票衔接、入境、行李和出票规则。
- 服务仅监听本机回环地址。前端、地图和图标随包提供。点击查询后，航线、出发日期等搜索参数发往 Google。报价在本机进程内缓存 15 分钟，关闭进程即清空。收藏存于浏览器当前站点，端口变化会切换存储空间。调试日志包含行程，请在分享前检查。
- Fast Flights 依赖第三方页面结构和网络可用性。中文请求出错或未取得报价时尝试英文，币种始终为 CNY。遇到验证页、首页或解析失败会保留成功的其他路线，并提供 Google 航班链接。程序不提供订票或支付功能。使用前请了解数据源的使用条款。

## 许可证

Flyvia 源码采用 [MIT 许可证](LICENSE)。地图、图标及其他第三方组件见 [NOTICE.md](NOTICE.md)。
