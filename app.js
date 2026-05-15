// 설정
const WS_URL = "ws://localhost:8000/ws";

let currentUser = null;
let socket = null;
let requestSeq = 0;
const pendingRequests = new Map();

// Socket 헬퍼
function connectSocket() {
  if (socket && socket.readyState === WebSocket.OPEN) {
    return Promise.resolve(socket);
  }

  return new Promise((resolve, reject) => {
    socket = new WebSocket(WS_URL);

    socket.addEventListener("open", () => resolve(socket), { once: true });
    socket.addEventListener("error", () => reject(new Error("서버에 연결할 수 없습니다.")), { once: true });

    socket.addEventListener("message", event => {
      let message;
      try {
        message = JSON.parse(event.data);
      } catch {
        return;
      }

      const pending = pendingRequests.get(message.id);
      if (!pending) return;

      pendingRequests.delete(message.id);
      if (message.ok) {
        pending.resolve(message.data);
      } else {
        pending.reject(new Error(message.error || "요청 처리 실패"));
      }
    });

    socket.addEventListener("close", () => {
      socket = null;
      pendingRequests.forEach(({ reject }) => reject(new Error("서버 연결이 종료되었습니다.")));
      pendingRequests.clear();
      if (currentUser) disconnect(false);
    });
  });
}

async function socketRequest(type, payload = {}) {
  const ws = await connectSocket();
  const id = String(++requestSeq);

  return new Promise((resolve, reject) => {
    pendingRequests.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, type, ...payload }));
  });
}

// UI 헬퍼
function setStatus(state) {
  const dot  = document.getElementById("statusDot");
  const text = document.getElementById("statusText");
  dot.className = "status-dot " + state;
  text.textContent = state === "online" ? "온라인" : state === "loading" ? "연결 중..." : "오프라인";
}

function showMsg(id, text, type) {
  const el = document.getElementById(id);
  el.textContent = text;
  el.className = "msg " + (text ? type : "");
}

function showToast(text) {
  const t = document.getElementById("toast");
  t.textContent = text;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2600);
}

function switchTab(tab) {
  document.querySelectorAll(".tab-btn").forEach((b, i) =>
    b.classList.toggle("active", (tab === "profile") === (i === 0))
  );
  document.getElementById("tab-profile").classList.toggle("active", tab === "profile");
  document.getElementById("tab-cheat").classList.toggle("active",   tab === "cheat");
}

function updateProfileUI() {
  if (!currentUser) return;
  document.getElementById("profileLevel").textContent = `Lv.${currentUser.level}`;
  document.getElementById("profileName").textContent  = currentUser.nickname;
  document.getElementById("profileUid").textContent   = `uid: ${currentUser.uid}`;
  document.getElementById("statEnergy").textContent   = currentUser.energy.toLocaleString();
  document.getElementById("statGem").textContent      = currentUser.gem.toLocaleString();
  document.getElementById("statGold").textContent     = currentUser.gold.toLocaleString();
  updateCheatUI();
}

function setCheatButtonsDisabled(disabled) {
  document.querySelectorAll(".cheat-btn").forEach(b => b.disabled = disabled);
  if (!disabled) updateCheatUI();
}

function updateCheatUI() {
  if (!currentUser) return;

  const speedBtn = document.getElementById("speedPackageBtn");
  const speedText = document.getElementById("speedPackageText");
  const speedState = document.getElementById("speedPackageState");
  const enabled = Boolean(currentUser.speed_package);

  speedBtn.disabled = enabled;
  speedText.textContent = enabled ? "배속 활성화됨" : "배속 활성화";
  speedState.textContent = enabled ? "ON" : "OFF";
}

// 접속
async function handleConnect() {
  const uid = document.getElementById("uidInput").value.trim();
  if (!uid) return;

  const btn = document.getElementById("connectBtn");
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span>';
  setStatus("loading");
  showMsg("loginMsg", "", "");

  try {
    const user = await socketRequest("login", { uid });
    currentUser = user;
    setStatus("online");
    updateProfileUI();

    document.getElementById("loginPanel").style.display = "none";
    const main = document.getElementById("mainArea");
    main.style.display = "flex";
    main.style.flexDirection = "column";
    main.style.gap = "1.4rem";
  } catch (e) {
    setStatus("");
    showMsg("loginMsg", e.message, "error");
  } finally {
    btn.disabled = false;
    btn.textContent = "접속";
  }
}

// 구매
async function purchase(amount) {
  if (!currentUser) return;
  setCheatButtonsDisabled(true);
  showMsg("cheatMsg", "", "");

  try {
    const res = await socketRequest("purchase", { amount });
    currentUser.gem = res.gem;
    updateProfileUI();
    showToast(`💎 보석 ${amount.toLocaleString()}개 지급 완료!`);
  } catch (e) {
    showMsg("cheatMsg", e.message, "error");
  } finally {
    setCheatButtonsDisabled(false);
  }
}

async function activateSpeedPackage() {
  if (!currentUser || currentUser.speed_package) return;
  setCheatButtonsDisabled(true);
  showMsg("cheatMsg", "", "");

  try {
    const res = await socketRequest("activate_speed_package", { speed_package: true });
    currentUser.speed_package = res?.speed_package ?? true;
    updateProfileUI();
    showToast("배속 활성화 완료!");
  } catch (e) {
    showMsg("cheatMsg", e.message, "error");
  } finally {
    setCheatButtonsDisabled(false);
  }
}

// 접속 해제
function disconnect(closeSocket = true) {
  if (closeSocket && socket) {
    socket.close();
    socket = null;
  }

  currentUser = null;
  setStatus("");
  document.getElementById("uidInput").value = "";
  document.getElementById("loginPanel").style.display = "block";
  document.getElementById("mainArea").style.display = "none";
  showMsg("loginMsg", "", "");
  showMsg("cheatMsg", "", "");
}

document.getElementById("uidInput").addEventListener("keydown", e => {
  if (e.key === "Enter") handleConnect();
});
