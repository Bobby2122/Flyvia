const cities = {
  JFK: ["纽约", -73.8, 40.6, -5],
  FOC: ["福州", 119.7, 25.9, 8],
  NRT: ["东京", 140.4, 35.8, 9],
  FCO: ["罗马", 12.25, 41.8, 1],
  DXB: ["迪拜", 55.36, 25.25, 4],
  SIN: ["新加坡", 104, 1.35, 8],
  HEL: ["赫尔辛基", 24.96, 60.32, 2],
  ICN: ["首尔", 126.45, 37.47, 9],
  HKG: ["香港", 113.9, 22.3, 8],
  PVG: ["上海", 121.8, 31.15, 8],
  PEK: ["北京", 116.6, 40, 8],
  CAN: ["广州", 113.3, 23.4, 8],
  TPE: ["台北", 121.2, 25, 8],
  SFO: ["旧金山", -122.4, 37.6, -8],
  LAX: ["洛杉矶", -118.4, 33.9, -8],
  EWR: ["纽瓦克", -74.17, 40.7, -5],
  LHR: ["伦敦", -0.45, 51.47, 0],
  CDG: ["巴黎", 2.55, 49, 1],
  IST: ["伊斯坦布尔", 28.75, 41.26, 3],
  BKK: ["曼谷", 100.75, 13.69, 7],
  SYD: ["悉尼", 151, -34, 10],
  YVR: ["温哥华", -123, 49, -8],
  SEA: ["西雅图", -122, 47, -8],
  HND: ["东京羽田", 139.78, 35.55, 9],
  XMN: ["厦门", 118, 24.5, 8],
  KUL: ["吉隆坡", 101.7, 2.7, 8],
  AMS: ["阿姆斯特丹", 4.76, 52.3, 1],
  BOS: ["波士顿", -71, 42, -5],
  ORD: ["芝加哥", -87.9, 42, -6],
};
function add(date, n) {
  return new Date(Date.parse(date) + n * 86400000).toISOString().slice(0, 10);
}
// A curated travel shortlist, not a live popularity feed.
const popular =
  "NRT CDG BKK LHR FCO SIN DXB ICN HKG IST AMS KUL PVG TPE LAX SYD JFK PEK".split(
    " ",
  );
const modes = {
  price: "低价优先",
  popular: "热门城市",
  elapsed: "总行程最短",
  flying: "飞行时间最短",
  manual: "手动选择",
};
function hubs(a, b, mode = "price") {
  const metro = (c) => ({ HND: "NRT", EWR: "JFK" })[c] || c;
  const pool =
    mode === "popular"
      ? popular
      : [
          "HKG",
          "ICN",
          "PVG",
          "TPE",
          "NRT",
          "SIN",
          "CAN",
          "PEK",
          "BKK",
          "KUL",
          "IST",
          "DXB",
          "LAX",
          "SFO",
          "LHR",
          "CDG",
          "FCO",
          "HEL",
          "YVR",
          "AMS",
          "SEA",
          "ORD",
          "SYD",
          "JFK",
        ];
  const options = pool.filter((c) => ![metro(a), metro(b)].includes(c));
  if (mode === "popular") return options.slice(0, 10);
  // Keep major connecting airports, then include nearby alternatives for each market.
  function distance(x, y) {
    let [, u, v] = cities[x],
      [, U, V] = cities[y],
      k = Math.PI / 180;
    return Math.acos(
      Math.max(
        -1,
        Math.min(
          1,
          Math.sin(v * k) * Math.sin(V * k) +
            Math.cos(v * k) * Math.cos(V * k) * Math.cos((u - U) * k),
        ),
      ),
    );
  }
  function score(c) {
    return distance(a, c) + distance(b, c);
  }
  return options
    .filter((c) => Math.min(distance(a, c), distance(b, c)) > 0.03)
    .sort((x, y) => score(x) - score(y))
    .slice(0, 16);
}
const cost = (r) => r.legs.reduce((s, l) => s + l.price, 0);
