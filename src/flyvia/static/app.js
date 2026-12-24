const $ = (x) => document.getElementById(x),
  I = (n, s = 19) =>
    '<svg width="' +
    s +
    '" height="' +
    s +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' +
    icons[n]
      .map(
        ([tag, attrs]) =>
          "<" +
          tag +
          " " +
          Object.entries(attrs)
            .map(([k, v]) => k + '="' + v + '"')
            .join(" ") +
          "/>",
      )
      .join("") +
    "</svg>";
document
  .querySelectorAll("[data-i]")
  .forEach((e) => (e.outerHTML = I(e.dataset.i, 21)));
const esc = (x) =>
  String(x)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const city = (x) => cities[x]?.[0] || x,
  money = (n) => "¥" + n.toLocaleString("en-US"),
  today = add(new Date().toLocaleDateString("sv-SE"), 0);
let issueText = "",
  googleUrl = "",
  requestId = "";
let q = {
    a: "JFK",
    b: "FOC",
    date: add(today, 30),
    days: 3,
    mode: "price",
    via: [],
  },
  current,
  live = true,
  routes = [],
  tab = 0,
  selected = 0,
  desc = false,
  errors = [],
  loading = false;
let saved = [];
try {
  saved = JSON.parse(localStorage.flyvia || "[]");
} catch {}
const dlg = $("dialog"),
  show = (title, body) => {
    dlg.innerHTML =
      '<div class="row"><h2>' +
      title +
      '</h2><button aria-label="关闭" onclick="dlg.close()">' +
      I("X") +
      "</button></div>" +
      body;
    if (!dlg.open) dlg.showModal();
  };
dlg.onclick = (e) => {
  if (e.target === dlg && e.clientX !== 0) {
    let r = dlg.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      dlg.close();
  }
};
$("date").min = today;
$("date").onchange = (e) => {
  q.date = e.target.value || today;
  fields();
};
function fields() {
  $("from").innerHTML = city(q.a) + "<small>" + q.a + "</small>";
  $("to").innerHTML = city(q.b) + "<small>" + q.b + "</small>";
  $("date").value = q.date;
  $("dateLabel").textContent = q.date.replaceAll("-", " / ");
  $("days").textContent = q.days + " 天";
  $("via").textContent = !q.via.length
    ? modes[q.mode]
    : q.via.length === 1
      ? city(q.via[0])
      : "已选 " + q.via.length + " 城";
}
function swapCities() {
  [q.a, q.b] = [q.b, q.a];
  fields();
}
function pick(k) {
  show(
    k === "a" ? "选择出发地" : "选择目的地",
    '<input id="find" placeholder="搜索城市或机场三字码"><div class="grid" id="choices"></div>',
  );
  function fill() {
    $("choices").innerHTML =
      Object.keys(cities)
        .filter(
          (c) =>
            c !== q[k === "a" ? "b" : "a"] &&
            (city(c) + c).includes($("find").value.trim().toUpperCase()),
        )
        .map(
          (c) =>
            '<button class="' +
            (q[k] === c ? "on" : "") +
            '" data-code="' +
            c +
            '">' +
            city(c) +
            " " +
            c +
            "</button>",
        )
        .join("") || "无匹配机场";
  }
  $("find").oninput = fill;
  fill();
  $("choices").onclick = (e) => {
    if (e.target.dataset.code) {
      q[k] = e.target.dataset.code;
      q.via = q.via.filter((x) => x !== q[k]);
      if (!q.via.length && q.mode === "manual") q.mode = "price";
      fields();
      dlg.close();
    }
  };
}
function choose() {
  let mode = q.mode,
    list = [...q.via];
  show(
    "选择中途城市",
    '<div class="tabs" id="modes"></div><p id="hint"></p><div class="grid" id="choices"></div><button class="primary" id="apply">确定</button>',
  );
  function fill() {
    $("modes").innerHTML = Object.entries(modes)
      .map(
        ([id, name]) =>
          '<button data-mode="' +
          id +
          '" class="' +
          (mode === id ? "on" : "") +
          '">' +
          name +
          "</button>",
      )
      .join("");
    let manual = mode === "manual",
      pool = manual
        ? Object.keys(cities).filter((c) => ![q.a, q.b].includes(c))
        : hubs(q.a, q.b, mode);
    $("hint").textContent = manual
      ? "手动选择 1 至 10 个中途机场。"
      : mode === "elapsed"
        ? "按首次起飞到最终抵达的总时长选前 10 城，含转机与停留。"
        : mode === "flying"
          ? "按各段航班时长之和选前 10 城，不含转机等待和停留。"
          : mode === "popular"
            ? "按精选旅行城市顺序推荐 10 城，非实时热度榜。"
            : "比较以下 " +
              pool.length +
              " 城的两张机票合计，展示有报价的前 10 城。";
    $("choices").innerHTML = pool
      .map((c) =>
        manual
          ? '<button data-code="' +
            c +
            '" ' +
            (list.length >= 10 && !list.includes(c) ? "disabled" : "") +
            ' class="' +
            (list.includes(c) ? "on" : "") +
            '">' +
            city(c) +
            "</button>"
          : '<span class="chip">' + city(c) + "</span>",
      )
      .join("");
    $("apply").disabled = manual && !list.length;
  }
  $("modes").onclick = (e) => {
    if (e.target.dataset.mode) {
      mode = e.target.dataset.mode;
      fill();
    }
  };
  $("choices").onclick = (e) => {
    const c = e.target.dataset.code;
    if (c) {
      list = list.includes(c) ? list.filter((x) => x !== c) : list.concat(c);
      fill();
    }
  };
  $("apply").onclick = () => {
    q.mode = mode;
    q.via = mode === "manual" ? list : [];
    fields();
    dlg.close();
  };
  fill();
}
function stay() {
  show(
    "中途停留天数",
    '<p>从抵达当天算起，按当地日历加 1 至 30 天。</p><input type="number" min="1" max="30" required id="num" value="' +
      q.days +
      '"><div class="grid">' +
      [1, 2, 3, 5, 7, 14]
        .map(
          (n) =>
            "<button onclick=\"$('num').value=" + n + '">' + n + " 天</button>",
        )
        .join("") +
      '</div><button class="primary" id="apply">确定</button>',
  );
  $("apply").onclick = () => {
    if ($("num").reportValidity()) {
      q.days = +$("num").value;
      fields();
      dlg.close();
    }
  };
}
function info() {
  show(
    "票价与数据来源",
    "<p>通过 Fast Flights 查询 Google Flights，不需要 API 密钥。报价在本机内存缓存 15 分钟，收藏保存在当前浏览器。查询会将机场、日期等行程条件发送到 Google。</p><p>单程 · 1 位成人 · 经济舱 · 人民币。常规行程分别展示直飞和转机的低价结果。低价模式先选低价首票。时间模式按当地抵达日分别查下一程，比较可用组合。</p><p>地图连线仅示意城市关系。分开购票需自行核实签证、行李和改签规则。</p>",
  );
}
const title = (r) =>
  r.via ? city(r.via) : r.legs[0].flights.length === 1 ? "直飞" : "常规转机";
const duration = (n) =>
  Math.floor(n / 60) + "小时" + (n % 60 ? (n % 60) + "分" : "");
function visible() {
  return routes
    .map((r, i) => i)
    .filter((i) => !tab || (tab === 1) === !!routes[i].via)
    .sort((a, b) =>
      desc === null ? 0 : (desc ? -1 : 1) * (cost(routes[a]) - cost(routes[b])),
    );
}
function setTab(t) {
  tab = t;
  selected = visible()[0];
  $("results").scrollTop = 0;
  render();
}
function home() {
  setTab(0);
  reset();
}
function select(i, scroll = false) {
  selected = i;
  render();
  if (scroll)
    $("card" + i)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
}
function render() {
  let ids = visible();
  $("summary").innerHTML =
    '<div class="row"><h2>' +
    city(current.a) +
    I("ArrowRight") +
    city(current.b) +
    '</h2><button aria-label="筛选城市" onclick="choose()">' +
    I("SlidersHorizontal") +
    "</button></div><p>单程 · 1 位成人 · 经济舱 · " +
    current.date.slice(5).replace("-", "月") +
    '日出发</p><div class="tabs">' +
    ["全部", "中途停留", "常规航班"]
      .map(
        (x, i) =>
          '<button onclick="setTab(' +
          i +
          ')" class="' +
          (tab === i ? "on" : "") +
          '">' +
          x +
          "</button>",
      )
      .join("") +
    '</div><div class="tools">' +
    (errors.length && !ids.length
      ? "查询未完成"
      : "共 " + ids.length + " 个方案") +
    '<button onclick="desc=desc===null?false:desc===false?true:current.mode!==&quot;price&quot;&&current.mode!==&quot;manual&quot;?null:false;render()">' +
    I("ArrowUpDown") +
    (desc === null
      ? modes[current.mode]
      : desc
        ? "价格从高到低"
        : "价格从低到高") +
    "</button></div>";
  $("results").innerHTML =
    (errors.length
      ? '<p class="notice">查询失败 · ' +
        errors.map(city).join("、") +
        "。" +
        esc(issueText || "航班数据暂时不可用") +
        "。" +
        (requestId ? "<br>查询编号 " + esc(requestId) : "") +
        (googleUrl
          ? '<br><a href="' +
            esc(googleUrl) +
            '" target="_blank" rel="noopener noreferrer">在 Google 航班查看原行程 ↗</a>'
          : "") +
        "</p>"
      : "") +
    (ids
      .map((i) => {
        let r = routes[i],
          via = r.via,
          ff = r.legs.flatMap((l) => l.flights),
          air = ff
            .map((f) => f.from)
            .concat(current.b)
            .join(" → ");
        return (
          '<article tabindex="0" id="card' +
          i +
          '" class="card ' +
          (i === selected ? "selected" : "") +
          '" onclick="select(' +
          i +
          ")\" onkeydown=\"if(event.key==='Enter')detail(" +
          i +
          ')"><div class="row">' +
          art(via || "plane") +
          "<div><h3>" +
          title(r) +
          (cost(r) === Math.min(...routes.map(cost)) && routes.length > 1
            ? ' <span class="tag">最低价</span>'
            : "") +
          "</h3><p>" +
          (via ? "停留 " + current.days + " 天 · " : "") +
          (current.mode === "elapsed"
            ? "总计 " + duration(r.elapsed)
            : current.mode === "flying"
              ? "飞行 " + duration(r.flying)
              : ff.length + " 段航班") +
          '</p></div><b class="price"><span>¥ </span>' +
          money(cost(r)).slice(1) +
          '</b></div><div class="row bottom"><span><i class="color" style="--c:' +
          color(i) +
          '"></i> ' +
          (via ? current.a + " → " + via + " → " + current.b : air) +
          '</span><button onclick="event.stopPropagation();select(' +
          i +
          ");detail(" +
          i +
          ')">详情' +
          I("ChevronRight") +
          "</button></div></article>"
        );
      })
      .join("") ||
      '<p class="empty">' +
        (loading
          ? "正在查询航班…"
          : errors.length
            ? "未取得完整报价，请稍后重试。"
            : "没有符合条件的方案") +
        "</p>");
  draw();
}
let viewed;
function detail(i, item) {
  viewed = item || { r: routes[i], query: current, live };
  let { r, query } = viewed;
  let idx = saved.findIndex(
    (s) => JSON.stringify(s) === JSON.stringify(viewed),
  );
  show(
    city(query.a) + " → " + city(query.b),
    "<p>" +
      (viewed.live ? "查询报价" : "演示数据") +
      " · " +
      query.date +
      " · 当地时间</p>" +
      (r.elapsed != null
        ? '<div class="notice">总行程 ' +
          duration(r.elapsed) +
          " · 飞行 " +
          duration(r.flying) +
          "</div>"
        : "") +
      r.legs
        .map(
          (l, j) =>
            (j
              ? '<div class="notice">' +
                city(r.via) +
                " 停留 " +
                query.days +
                " 天 · 分开购票</div>"
              : "") +
            '<div class="flight"><div class="row"><h3>' +
            (r.via ? "第 " + (j + 1) + " 张机票" : title(r)) +
            "</h3><b>" +
            money(l.price) +
            "</b></div>" +
            (l.source ? "<p>来源 · " + esc(l.source) + "</p>" : "") +
            l.flights
              .map(
                (f) =>
                  "<p>" +
                  esc(f.airline) +
                  " · " +
                  duration(f.duration) +
                  '</p><div class="row"><div><b>' +
                  esc(f.depart.slice(11)) +
                  "</b><span>" +
                  esc(f.depart.slice(5, 10) + " " + f.from) +
                  "</span></div>" +
                  I("Plane") +
                  "<div><b>" +
                  esc(f.arrive.slice(11)) +
                  "</b><span>" +
                  esc(f.arrive.slice(5, 10) + " " + f.to) +
                  "</span></div></div>",
              )
              .join("") +
            "</div>",
        )
        .join("") +
      '<div class="row"><h3>单人机票合计</h3><h2>' +
      money(cost(r)) +
      "</h2></div><p>" +
      (r.via ? "不含住宿。请确认入境资格、行李提取与分票风险。" : "") +
      '价格与时刻以出票时为准。</p><button class="primary" onclick="save(' +
      idx +
      ')">' +
      I("Heart") +
      (idx < 0 ? "收藏行程" : "取消收藏") +
      "</button>",
  );
}
function save(i) {
  if (i < 0) saved.push(viewed);
  else saved.splice(i, 1);
  try {
    localStorage.flyvia = JSON.stringify(saved);
  } catch {}
  favorites();
}
function favorites() {
  show(
    "我的收藏",
    saved
      .map(
        ({ query, r, live }, i) =>
          '<button class="card row" style="width:100%" onclick="detail(0,saved[' +
          i +
          '])"><div>' +
          city(query.a) +
          " → " +
          city(query.b) +
          " · " +
          title(r) +
          "<p>" +
          query.date +
          " · " +
          (live ? "历史报价" : "演示数据") +
          "</p></div><b>" +
          money(cost(r)) +
          "</b></button>",
      )
      .join("") ||
      '<p class="empty">在行程详情里点击收藏，即可保存在本机。</p>',
  );
}
async function run() {
  if (loading) return;
  current = { ...q, via: q.via.length ? [...q.via] : hubs(q.a, q.b, q.mode) };
  issueText = googleUrl = requestId = "";
  loading = true;
  routes = [];
  errors = [];
  tab = 0;
  desc = ["popular", "elapsed", "flying"].includes(q.mode) ? null : false;
  selected = 0;
  reset();
  render();
  $("submit").disabled = true;
  $("submit").textContent = "查询中…";
  try {
    const res = await fetch("/api/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(current),
    });
    if (!res.ok) throw Error();
    let result = await res.json();
    routes = result.routes;
    if (current.mode === "popular")
      routes.sort(
        (x, y) =>
          (x.via ? current.via.indexOf(x.via) : 100) -
          (y.via ? current.via.indexOf(y.via) : 100),
      );
    current.via = routes.filter((r) => r.via).map((r) => r.via);
    errors = result.errors;
    const reasons = Object.values(result.issues || {})
      .join("+")
      .split("+");
    const messages = {
      landing_page: "Google 返回了首页",
      verification: "Google 要求验证",
      missing_dataset: "页面没有航班数据",
      unexpected_dataset: "响应结构异常",
      missing_fares: "页面缺少报价",
      timeout: "查询超时",
      provider_error: "数据服务异常",
      upstream_error: "航班查询异常",
    };
    issueText = [
      ...new Set(reasons.map((k) => messages[k]).filter(Boolean)),
    ].join("，");
    requestId = result.requestId || "";
    if (
      result.googleUrl?.startsWith(
        "https://www.google.com/travel/flights/search?",
      )
    )
      googleUrl = result.googleUrl;
  } catch {
    errors = ["航班服务"];
  }
  loading = false;
  $("submit").disabled = false;
  $("submit").innerHTML = I("Search") + "搜索航班";
  $("results").scrollTop = 0;
  render();
}
$("search").onsubmit = (e) => {
  e.preventDefault();
  run();
};
let scale = 1,
  dx = 0,
  dy = 0;
function reset() {
  scale = 1;
  dx = dy = 0;
  draw();
}
function zoom(n) {
  let prev = scale;
  scale = Math.min(6, Math.max(0.74, scale * n));
  dx *= scale / prev;
  dy *= scale / prev;
  draw();
}
function color(i) {
  return !routes[i]?.via
    ? "#687e98"
    : i === selected
      ? "#1768fa"
      : [
          "#2489cb",
          "#e87932",
          "#8657da",
          "#00a38c",
          "#ce537e",
          "#267fb3",
          "#d08735",
        ][i % 7];
}
function draw() {
  if (!current) return;
  const map = $("map"),
    w = map.clientWidth,
    h = map.clientHeight,
    m = innerWidth <= 900,
    L = m ? 0 : $("results").parentNode.getBoundingClientRect().right + 12,
    W = w - L,
    T = m ? 0 : 114,
    H = h - T;
  let { a, b } = current,
    ids = visible(),
    all = [a, b, ...current.via],
    xs = all.map((c) => cities[c][1]),
    ys = all.map((c) => cities[c][2]);
  let lo = Math.min(...xs),
    hi = Math.max(...xs),
    mid = (lo + hi) / 2,
    center = (Math.min(...ys) + Math.max(...ys)) / 2;
  let sx = (W / Math.max(85, (hi - lo) / (m ? 0.74 : 0.79))) * scale,
    sy =
      Math.min(
        H / Math.max(112, (Math.max(...ys) - Math.min(...ys)) * 1.95),
        sx * 2.4,
      ) * scale;
  let X = (x) => L + W * 0.5 + dx + (x - mid) * sx,
    Y = (y) => T + H * 0.55 + dy + (center - y) * sy;
  let p = (c) => [X(cities[c][1]), Y(cities[c][2])];
  $("world").style.cssText =
    "background-size:" +
    sx * 360 +
    "px " +
    sy * 180 +
    "px;background-position:" +
    X(-180) +
    "px " +
    Y(90) +
    "px";
  let paths = "",
    html = "",
    used = [],
    planes = "";
  function pos(x, y) {
    return "left:" + x + "px;top:" + y + "px;";
  }
  for (let [name, x, y] of [
    ["北 美 洲", -102, 57],
    ["大 西 洋", -37, 11],
    ["非 洲", 18, 5],
    ["欧 洲", 25, 52],
    ["亚 洲", 85, 52],
    ["印 度 洋", 77, -11],
    ["太 平 洋", 163, 5],
    ["南 美 洲", -59, -11],
  ]) {
    if (X(x) > L + 20 && Y(y) > T)
      html +=
        '<span class="place" style="' +
        pos(X(x), Y(y)) +
        '">' +
        name +
        "</span>";
  }
  function arc(A, B, i, rise, plane) {
    let [x, y] = A,
      [u, v] = B,
      cx = (x + u) / 2,
      cy = (y + v) / 2 - 2 * rise,
      d = "M" + x + "," + y + " Q" + cx + "," + cy + " " + u + "," + v;
    let hot = selected === i,
      normal = !routes[i].via;
    paths +=
      '<path d="' +
      d +
      '" fill="none" stroke="' +
      color(i) +
      '" stroke-width="' +
      (hot ? 3.6 : 2) +
      '" opacity="' +
      (hot ? 1 : 0.87) +
      '" ' +
      (normal ? 'stroke-dasharray="6 6"' : "") +
      '/><path class="hit" onclick="select(' +
      i +
      ',true)" d="' +
      d +
      '" fill="none" stroke="transparent" stroke-width="13" style="pointer-events:stroke"><title>' +
      title(routes[i]) +
      " " +
      money(cost(routes[i])) +
      "</title></path>";
    if (hot && plane) {
      let t = 0.35,
        s = 1 - t,
        xx = s * s * x + 2 * s * t * cx + t * t * u,
        yy = s * s * y + 2 * s * t * cy + t * t * v;
      planes =
        '<span class="plane" style="' +
        pos(xx, yy) +
        "transform:translate(-50%,-50%) rotate(" +
        (45 +
          (Math.atan2(v - y - 4 * rise * (1 - 2 * t), u - x) * 180) / Math.PI) +
        'deg)">' +
        I("Plane", m ? 25 : 39) +
        "</span>";
    }
    return [cx, (y + v) / 2 - rise];
  }
  let normals = ids.filter((i) => !routes[i].via),
    points = [];
  let A = p(a),
    B = p(b);
  for (let i of [...ids].sort((i, j) => (i === selected) - (j === selected))) {
    let r = routes[i],
      c = r.via;
    if (!c) {
      let pt = arc(A, B, i, -H * (0.18 + normals.indexOf(i) * 0.115), true);
      points.push([pt, i, true]);
      continue;
    }
    let C = p(c),
      rise =
        c === "NRT"
          ? 0.315
          : c === "HEL"
            ? 0.17
            : c === "FCO"
              ? 0.142
              : c === "DXB"
                ? 0.085
                : c === "SIN"
                  ? -0.06
                  : 0.18;
    arc(
      A,
      C,
      i,
      Math.min(Math.hypot(A[0] - C[0], A[1] - C[1]) * 0.42, H * rise),
      true,
    );
    arc(
      C,
      B,
      i,
      Math.min(
        Math.hypot(B[0] - C[0], B[1] - C[1]) * 0.4,
        H * (c === "SIN" ? -0.04 : c === "NRT" ? 0.035 : 0.11),
      ),
    );
    points.push([C, i, false]);
  }
  function label([x, y], i, end, line) {
    let c = end || routes[i].via,
      col = end ? "#16335b" : color(i),
      width = m ? 84 : innerWidth <= 1120 ? 110 : 127,
      height = m ? 25 : 37;
    if (!line)
      html +=
        '<i class="pin ' +
        (end ? "end" : "") +
        '" style="' +
        pos(x, y) +
        "--c:" +
        col +
        '"></i>';
    let off = m ? 22 : 35,
      opts = line
        ? [[0, 0]]
        : c === "FCO" || c === "SIN" || c === a || c === b
          ? [[0, off]]
          : [[0, -off]];
    opts.push(
      [0, -off],
      [0, off],
      [-width * 0.62, 0],
      [width * 0.62, 0],
      [0, -off * 2],
      [0, off * 2],
      [-width * 0.65, -off],
      [width * 0.65, off],
      ...[3, -3, 4, -4, 5, -5].flatMap((n) =>
        [0, -width, width].map((u) => [u, n * (height + 5)]),
      ),
    );
    let xx, yy;
    for (let [u, v] of opts) {
      xx = x + u;
      yy = y + v;
      if (scale === 1 && !dx && !dy)
        xx = Math.min(w - width / 2 - 5, Math.max(L + width / 2 + 4, xx));
      if (
        yy > T + height / 2 &&
        yy < h - 35 &&
        !used.some(
          ([j, k]) => Math.abs(xx - j) < width && Math.abs(yy - k) < height + 4,
        )
      )
        break;
    }
    used.push([xx, yy]);
    html +=
      '<button class="caption ' +
      (end ? "endpoint" : selected === i ? "hot" : "") +
      '" style="' +
      pos(xx, yy) +
      "--c:" +
      col +
      '" onclick="' +
      (end
        ? "pick('" + (end === a ? "a" : "b") + "')"
        : "select(" + i + ",true)") +
      '">' +
      (end
        ? city(c) + " <span>" + c + "</span>"
        : '<i class="color"></i>' +
          title(routes[i]) +
          " <b>" +
          money(cost(routes[i])) +
          "</b>") +
      "</button>";
  }
  label(A, null, a);
  label(B, null, b);
  for (let [pt, i, line] of points.reverse()) label(pt, i, null, line);
  $("lines").innerHTML = paths;
  $("labels").innerHTML = html + planes;
}
let drag;
$("map").onpointerdown = (e) => {
  if (e.target.closest("button,path")) return;
  drag = [e.clientX - dx, e.clientY - dy];
  $("map").setPointerCapture(e.pointerId);
};
$("map").onpointermove = (e) => {
  if (drag) {
    dx = e.clientX - drag[0];
    dy = e.clientY - drag[1];
    draw();
  }
};
$("map").onpointerup = $("map").onpointercancel = () => (drag = null);
window.onresize = draw;
function init() {
  fields();
  $("status").className = "live";
  $("status").textContent = "实时查询";
  current = { ...q, via: hubs(q.a, q.b, q.mode) };
  render();
  $("results").innerHTML =
    '<p class="empty">点击搜索航班，通过 Fast Flights 查询人民币票价。无需 API 密钥。</p>';
}
init();
