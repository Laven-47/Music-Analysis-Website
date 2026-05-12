const platforms = {
  netease: {
    label: "网易云音乐",
    hosts: ["music.163.com", "163cn.tv"],
    color: "netease",
    pattern: /(?:song\?id=|id=|song\/)(\d+)/i,
  },
  qq: {
    label: "QQ音乐",
    hosts: ["y.qq.com", "c.y.qq.com", "i.y.qq.com"],
    color: "qq",
    pattern: /(?:songmid=|songid=|\/song\/)([A-Za-z0-9]+)/i,
  },
  kugou: {
    label: "酷狗音乐",
    hosts: ["kugou.com", "kg.qq.com"],
    color: "kugou",
    pattern: /(?:hash=|song\/|mixsong\/)([A-Za-z0-9]+)/i,
  },
  kuwo: {
    label: "酷我音乐",
    hosts: ["kuwo.cn", "kuwo.com"],
    color: "kuwo",
    pattern: /(?:play_detail\/|rid=|music\/)(\d+)/i,
  },
};

const demoNames = [
  ["城市夜航", "林向晚", "午夜电台"],
  ["蓝色回声", "沈序", "潮汐采样"],
  ["未寄出的歌", "南川乐队", "慢速胶片"],
  ["雨后第七街", "Echo Room", "街角录音"],
];

const state = {
  selectedPlatform: "netease",
  lastResult: null,
  history: JSON.parse(localStorage.getItem("resolverHistory") || "[]"),
};

const $ = (selector) => document.querySelector(selector);

const elements = {
  input: $("#musicUrl"),
  parseBtn: $("#parseBtn"),
  platforms: document.querySelectorAll(".platform"),
  platformLabel: $("#platformLabel"),
  songTitle: $("#songTitle"),
  artistName: $("#artistName"),
  songId: $("#songId"),
  albumName: $("#albumName"),
  duration: $("#duration"),
  qualityList: $("#qualityList"),
  resourceStatus: $("#resourceStatus"),
  copyBtn: $("#copyBtn"),
  exportBtn: $("#exportBtn"),
  historyList: $("#historyList"),
  toast: $("#toast"),
};

function detectPlatform(rawUrl) {
  try {
    const url = new URL(rawUrl);
    const host = url.hostname.replace(/^www\./, "");
    const matched = Object.entries(platforms).find(([, config]) =>
      config.hosts.some((item) => host.includes(item))
    );
    return matched ? matched[0] : state.selectedPlatform;
  } catch {
    return state.selectedPlatform;
  }
}

function extractSongId(rawUrl, platformKey) {
  const pattern = platforms[platformKey].pattern;
  const match = rawUrl.match(pattern);
  if (match) return match[1];

  try {
    const url = new URL(rawUrl);
    return url.searchParams.get("id") || url.searchParams.get("songmid") || "pending";
  } catch {
    return "pending";
  }
}

function getDemoMeta(songId) {
  const seed = [...songId].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const item = demoNames[seed % demoNames.length];
  const minutes = 3 + (seed % 2);
  const seconds = String(12 + (seed % 47)).padStart(2, "0");
  return {
    title: item[0],
    artist: item[1],
    album: item[2],
    duration: `${minutes}:${seconds}`,
  };
}

function buildResult(rawUrl) {
  const platformKey = detectPlatform(rawUrl);
  const songId = extractSongId(rawUrl, platformKey);
  const meta = getDemoMeta(songId);
  const now = new Date();

  return {
    platformKey,
    platform: platforms[platformKey].label,
    sourceUrl: rawUrl,
    songId,
    ...meta,
    parsedAt: now.toLocaleString("zh-CN", { hour12: false }),
    resources: [
      { type: "元数据", quality: "可用", format: "JSON", status: "已解析" },
      { type: "歌词", quality: $("#lyricSync").checked ? "可用" : "跳过", format: "LRC", status: $("#lyricSync").checked ? "待授权接口" : "未请求" },
      { type: "封面", quality: $("#coverSync").checked ? "可用" : "跳过", format: "JPG", status: $("#coverSync").checked ? "待授权接口" : "未请求" },
      { type: "音频", quality: $("#metaOnly").checked ? "未请求" : "标准音质", format: "MP3/FLAC", status: "需要版权授权" },
    ],
  };
}

function setActivePlatform(platformKey) {
  state.selectedPlatform = platformKey;
  elements.platforms.forEach((button) => {
    button.classList.toggle("active", button.dataset.platform === platformKey);
  });
}

function renderResult(result) {
  state.lastResult = result;
  setActivePlatform(result.platformKey);

  elements.platformLabel.textContent = result.platform;
  elements.songTitle.textContent = result.title;
  elements.artistName.textContent = `${result.artist} · ${result.parsedAt}`;
  elements.songId.textContent = `ID: ${result.songId}`;
  elements.albumName.textContent = `专辑: ${result.album}`;
  elements.duration.textContent = `时长: ${result.duration}`;
  elements.resourceStatus.textContent = "已生成";

  elements.qualityList.innerHTML = result.resources
    .map(
      (item) => `
        <div class="quality-item">
          <div>
            <strong>${item.type} · ${item.format}</strong>
            <small>${item.status}</small>
          </div>
          <span class="quality-badge">${item.quality}</span>
        </div>
      `
    )
    .join("");

  elements.copyBtn.disabled = false;
  elements.exportBtn.disabled = false;
}

function saveHistory(result) {
  state.history = [
    result,
    ...state.history.filter((item) => item.sourceUrl !== result.sourceUrl),
  ].slice(0, 6);
  localStorage.setItem("resolverHistory", JSON.stringify(state.history));
  renderHistory();
}

function renderHistory() {
  if (!state.history.length) {
    elements.historyList.innerHTML = '<div class="empty-state compact">暂无记录</div>';
    return;
  }

  elements.historyList.innerHTML = state.history
    .map(
      (item) => `
        <button class="history-item" type="button" data-url="${encodeURIComponent(item.sourceUrl)}">
          <span class="platform-mark ${platforms[item.platformKey].color}">${item.platform[0]}</span>
          <span>
            <strong>${item.title}</strong>
            <small>${item.platform} · ${item.songId}</small>
          </span>
          <small>${item.duration}</small>
        </button>
      `
    )
    .join("");

  document.querySelectorAll(".history-item").forEach((button) => {
    button.addEventListener("click", () => {
      elements.input.value = decodeURIComponent(button.dataset.url);
      parseCurrentUrl();
    });
  });
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add("show");
  window.setTimeout(() => elements.toast.classList.remove("show"), 2200);
}

function parseCurrentUrl() {
  const rawUrl = elements.input.value.trim();
  if (!rawUrl) {
    showToast("请先粘贴一个音乐分享链接");
    elements.input.focus();
    return;
  }

  const result = buildResult(rawUrl);
  renderResult(result);
  saveHistory(result);
  showToast("解析结果已生成");
}

async function copyResult() {
  if (!state.lastResult) return;
  const payload = JSON.stringify(state.lastResult, null, 2);
  await navigator.clipboard.writeText(payload);
  showToast("结果已复制到剪贴板");
}

function exportResult() {
  if (!state.lastResult) return;
  const payload = JSON.stringify(state.lastResult, null, 2);
  const blob = new Blob([payload], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `music-resolve-${state.lastResult.songId}.json`;
  link.click();
  URL.revokeObjectURL(url);
  showToast("JSON 文件已生成");
}

elements.platforms.forEach((button) => {
  button.addEventListener("click", () => setActivePlatform(button.dataset.platform));
});

elements.parseBtn.addEventListener("click", parseCurrentUrl);
elements.copyBtn.addEventListener("click", copyResult);
elements.exportBtn.addEventListener("click", exportResult);
elements.input.addEventListener("keydown", (event) => {
  if (event.key === "Enter") parseCurrentUrl();
});

renderHistory();
