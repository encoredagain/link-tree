const KEYS = {
  LOGS: "encore_v4_visit_logs",
  DEVICE_ID: "encore_v4_device_id",
  DEVICE_VISITS: "encore_v4_device_visits",
  NOTES: "encore_v4_admin_notes",
  UNIQUE_COUNTED: "encore_v5_unique_counted",
  UNIQUE_CACHE: "encore_v5_unique_count_cache"
};

const GH_USER = "Encorethegoat";
const EXPECTED_CODE = "encore123";
const COUNTER_NAMESPACE = "encorethegoat-portfolio";
const COUNTER_KEY = "unique-viewers";

function formatIST(date = new Date()) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true
  }).format(date);
}

function escapeText(v) {
  return String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function getDeviceId() {
  let id = localStorage.getItem(KEYS.DEVICE_ID);
  if (!id) {
    id = `DEV-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
    localStorage.setItem(KEYS.DEVICE_ID, id);
  }
  return id;
}

function detectDevice() {
  const ua = navigator.userAgent || "";
  const isTablet = /iPad|Tablet/i.test(ua);
  const isMobile = /Android|iPhone|iPod|Mobile/i.test(ua);
  const form = isTablet ? "Tablet" : isMobile ? "Mobile" : "Desktop";

  let os = "Unknown OS";
  if (/Windows/i.test(ua)) os = "Windows";
  else if (/Android/i.test(ua)) os = "Android";
  else if (/iPhone|iPad|iPod/i.test(ua)) os = "iOS";
  else if (/Linux/i.test(ua)) os = "Linux";
  else if (/Mac OS X/i.test(ua)) os = "macOS";

  let browser = "Browser";
  if (/Edg\//i.test(ua)) browser = "Edge";
  else if (/OPR\//i.test(ua)) browser = "Opera";
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = "Chrome";
  else if (/Firefox\//i.test(ua)) browser = "Firefox";
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = "Safari";

  const dims = `${window.screen?.width || 0}x${window.screen?.height || 0}`;
  return {
    deviceOs: `${form} • ${os}`,
    browserScreen: `${browser} (${dims})`
  };
}

async function fetchLocation() {
  try {
    const res = await fetch("https://ipapi.co/json/");
    if (!res.ok) return { ip: "N/A", city: "Local" };
    const data = await res.json();
    const city = [data.city, data.region].filter(Boolean).join(", ") || "Local";
    return { ip: data.ip || "N/A", city };
  } catch (_) {
    return { ip: "N/A", city: "Local" };
  }
}

function readLogs() {
  try {
    return JSON.parse(localStorage.getItem(KEYS.LOGS) || "[]");
  } catch (_) {
    return [];
  }
}

function writeLogs(items) {
  localStorage.setItem(KEYS.LOGS, JSON.stringify(items));
}

function readNotes() {
  try {
    return JSON.parse(localStorage.getItem(KEYS.NOTES) || "[]");
  } catch (_) {
    return [];
  }
}

function writeNotes(items) {
  localStorage.setItem(KEYS.NOTES, JSON.stringify(items));
}

function getLocalUniqueDeviceCount() {
  const logs = readLogs();
  const uniqueDevices = new Set(logs.map((x) => x.deviceId).filter(Boolean));
  uniqueDevices.add(getDeviceId());
  return uniqueDevices.size;
}

async function syncUniqueViewerCount() {
  const countEl = document.getElementById("visit-count");
  if (!countEl) return;

  const alreadyCounted = localStorage.getItem(KEYS.UNIQUE_COUNTED) === "1";
  const cached = localStorage.getItem(KEYS.UNIQUE_CACHE);
  if (cached) {
    countEl.textContent = cached;
  }

  const baseUrl = `https://api.counterapi.dev/v1/${encodeURIComponent(COUNTER_NAMESPACE)}/${encodeURIComponent(COUNTER_KEY)}`;
  const endpoint = alreadyCounted ? `${baseUrl}/` : `${baseUrl}/up`;

  try {
    const res = await fetch(endpoint, { cache: "no-store" });
    if (!res.ok) throw new Error("Counter API unavailable");
    const data = await res.json();
    if (typeof data.count === "number") {
      if (!alreadyCounted) {
        localStorage.setItem(KEYS.UNIQUE_COUNTED, "1");
      }
      localStorage.setItem(KEYS.UNIQUE_CACHE, String(data.count));
      countEl.textContent = String(data.count);
      return;
    }
  } catch (_) {
    // Offline or blocked fallback: unique devices only (never increments on same-device reload)
  }

  const fallback = cached ? Number(cached) : getLocalUniqueDeviceCount();
  countEl.textContent = String(Math.max(1, fallback));
}

async function recordVisit(label = "") {
  const deviceId = getDeviceId();
  const prev = Number(localStorage.getItem(KEYS.DEVICE_VISITS) || "0");
  const next = prev + 1;
  localStorage.setItem(KEYS.DEVICE_VISITS, String(next));

  const dev = detectDevice();
  const loc = await fetchLocation();

  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    visitedAtIST: formatIST(new Date()),
    deviceOs: label ? `${dev.deviceOs} [${label}]` : dev.deviceOs,
    browserScreen: dev.browserScreen,
    ip: loc.ip,
    city: loc.city,
    deviceId,
    visitNumber: next
  };

  const logs = readLogs();
  logs.unshift(entry);
  writeLogs(logs);
}

async function loadGitHubStats() {
  const reposEl = document.getElementById("gh-repos");
  const followersEl = document.getElementById("gh-followers");
  if (!reposEl && !followersEl) return;

  try {
    const res = await fetch(`https://api.github.com/users/${encodeURIComponent(GH_USER)}`);
    if (!res.ok) return;
    const data = await res.json();
    if (reposEl && typeof data.public_repos === "number") {
      reposEl.textContent = String(data.public_repos);
    }
    if (followersEl && typeof data.followers === "number") {
      followersEl.textContent = String(data.followers);
    }
  } catch (_) {
    // Keep placeholders when offline
  }
}

function renderAdminBoard() {
  const logs = readLogs();
  const notes = readNotes();
  const uniqueDevices = new Set(logs.map((x) => x.deviceId));

  const mVisits = document.getElementById("m-visits");
  const mDevices = document.getElementById("m-devices");
  const mNotes = document.getElementById("m-notes");
  if (mVisits) mVisits.textContent = String(logs.length);
  if (mDevices) mDevices.textContent = String(uniqueDevices.size);
  if (mNotes) mNotes.textContent = String(notes.length);

  const filter = (document.getElementById("filter-box")?.value || "").trim().toLowerCase();
  const rows = filter
    ? logs.filter((r) =>
        [r.visitedAtIST, r.deviceOs, r.browserScreen, r.ip, r.city, r.deviceId]
          .join(" ")
          .toLowerCase()
          .includes(filter)
      )
    : logs;

  const tbody = document.getElementById("logs-tbody");
  if (tbody) {
    if (rows.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="empty-td">No visits logged yet.</td></tr>';
    } else {
      tbody.innerHTML = rows
        .map(
          (r, idx) => `
          <tr>
            <td>${rows.length - idx}</td>
            <td>${escapeText(r.visitedAtIST)}</td>
            <td>${escapeText(r.deviceOs)}</td>
            <td>${escapeText(r.browserScreen)}</td>
            <td>${escapeText(r.ip)}<br /><small>${escapeText(r.city)}</small></td>
            <td>${escapeText(r.deviceId)}<br /><small>Visit #${escapeText(r.visitNumber)}</small></td>
          </tr>
        `
        )
        .join("");
    }
  }

  const notesList = document.getElementById("notes-list");
  if (notesList) {
    if (notes.length === 0) {
      notesList.innerHTML = '<li class="empty-td">No saved notes.</li>';
    } else {
      notesList.innerHTML = notes
        .map(
          (n) => `
          <li class="note-row">
            <span>${escapeText(n.text)}</span>
            <button type="button" class="note-del" data-del="${escapeText(n.id)}">Remove</button>
          </li>
        `
        )
        .join("");

      notesList.querySelectorAll(".note-del").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = btn.getAttribute("data-del");
          writeNotes(readNotes().filter((item) => item.id !== id));
          renderAdminBoard();
        });
      });
    }
  }
}

function initAdminPage() {
  const gateForm = document.getElementById("admin-auth-form");
  if (!gateForm) return;

  const gateEl = document.getElementById("admin-gate");
  const boardEl = document.getElementById("admin-board");
  const passInput = document.getElementById("admin-pass");
  const errEl = document.getElementById("admin-err");
  const logoutBtn = document.getElementById("admin-logout-btn");

  gateForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const val = (passInput?.value || "").trim();
    if (val === EXPECTED_CODE) {
      if (errEl) errEl.hidden = true;
      if (gateEl) gateEl.hidden = true;
      if (boardEl) boardEl.hidden = false;
      if (logoutBtn) logoutBtn.hidden = false;
      renderAdminBoard();
    } else if (errEl) {
      errEl.hidden = false;
    }
  });

  logoutBtn?.addEventListener("click", () => {
    if (gateEl) gateEl.hidden = false;
    if (boardEl) boardEl.hidden = true;
    if (logoutBtn) logoutBtn.hidden = true;
    if (passInput) passInput.value = "";
  });

  document.getElementById("filter-box")?.addEventListener("input", renderAdminBoard);

  document.getElementById("snap-btn")?.addEventListener("click", async () => {
    await recordVisit("Manual");
    renderAdminBoard();
  });

  document.getElementById("clear-btn")?.addEventListener("click", () => {
    writeLogs([]);
    localStorage.setItem(KEYS.DEVICE_VISITS, "0");
    renderAdminBoard();
  });

  document.getElementById("csv-btn")?.addEventListener("click", () => {
    const logs = readLogs();
    const header = ["#", "Time (IST)", "Device & OS", "Browser & Screen", "IP", "City", "Device ID", "Visit #"];
    const body = logs.map((r, i) => [
      logs.length - i,
      r.visitedAtIST,
      r.deviceOs,
      r.browserScreen,
      r.ip,
      r.city,
      r.deviceId,
      r.visitNumber
    ]);
    const csv = [header, ...body]
      .map((line) => line.map((c) => `"${String(c ?? "").replaceAll('"', '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "encore-visits.csv";
    a.click();
    URL.revokeObjectURL(url);
  });

  document.getElementById("note-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const input = document.getElementById("note-input");
    const text = (input?.value || "").trim();
    if (!text) return;
    const notes = readNotes();
    notes.unshift({ id: `${Date.now()}`, text });
    writeNotes(notes);
    if (input) input.value = "";
    renderAdminBoard();
  });
}

document.addEventListener("DOMContentLoaded", async () => {
  const isAdminPage = Boolean(document.getElementById("admin-auth-form"));
  if (isAdminPage) {
    initAdminPage();
    return;
  }

  loadGitHubStats();
  await syncUniqueViewerCount();
  await recordVisit("");
});
