const scriptURL = "https://google.com";

let qaSpecs = {
  "56mL": { sampleSize: 20, minVol: 56, maxVol: 60, visualPcs: 20, dailyQuota: 40 },
  "28mL": { sampleSize: 16, minVol: 27.5, maxVol: 30.5, visualPcs: 16, dailyQuota: 32 },
  "14mL": { sampleSize: 16, minVol: 13.8, maxVol: 15.3, visualPcs: 16, dailyQuota: 32 },
  "10mL": { sampleSize: 16, minVol: 9.3, maxVol: 11.5, visualPcs: 16, dailyQuota: 32 },
  "5mL": { sampleSize: 16, minVol: 4.8, maxVol: 6, visualPcs: 16, dailyQuota: 32 },
  "3mL": { sampleSize: 16, minVol: 3, maxVol: 3.8, visualPcs: 16, dailyQuota: 32 }
};
let batchSummary = {};
let initialParamsApplied = false;

const STATION_MODE = (document.body.getAttribute("data-station") || "FILLING").toUpperCase();

function getCurrentWindowLabel() {
  const sgNow = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Singapore" }));
  const mins = sgNow.getHours() * 60 + sgNow.getMinutes();
  const hh = String(sgNow.getHours()).padStart(2, "0");
  const mm = String(sgNow.getMinutes()).padStart(2, "0");

  if (mins >= 480 && mins < 720) return "Morning Window (08:00-12:00)";
  if (mins >= 780 && mins < 1020) return "Afternoon Window (13:00-17:00)";
  if (mins >= 1050 && mins < 1170) return "Overtime / Line Clearance Watch (17:30-19:30)";
  return "Off-Hours / Late Watch (" + hh + ":" + mm + " SGT)";
}

function updateShiftBanner() {
  const shiftEl = document.getElementById("shift-display");
  if (!shiftEl) return;
  shiftEl.textContent = "";
  shiftEl.appendChild(document.createTextNode("Active Window: "));
  const strong = document.createElement("strong");
  strong.textContent = getCurrentWindowLabel();
  shiftEl.appendChild(strong);
}

function renderSampleGrid(targetCount) {
  const container = document.getElementById("sample-inputs-container");
  if (!container) return;

  const existingValues = Array.from(container.querySelectorAll(".sample-box")).map(function (b) { return b.value; });
  container.textContent = "";
  document.getElementById("sample-target-label").textContent = targetCount;
  document.getElementById("total-count").textContent = targetCount;

  for (let i = 1; i <= targetCount; i++) {
    const inp = document.createElement("input");
    inp.type = "number";
    inp.step = "0.01";
    inp.inputMode = "decimal";
    inp.placeholder = "#" + i;
    inp.className = "sample-box";
    inp.required = true;
    if (existingValues[i - 1] !== undefined) {
      inp.value = existingValues[i - 1];
    }
    inp.addEventListener("input", recalculateVolumeStats);
    container.appendChild(inp);
  }
  recalculateVolumeStats();
}

function recalculateVolumeStats() {
  const sku = document.getElementById("sku-select").value;
  const spec = qaSpecs[sku];
  const boxes = document.querySelectorAll(".sample-box");
  let sum = 0;
  let cnt = 0;
  let oosCount = 0;

  boxes.forEach(function (box) {
    box.classList.remove("oos-input", "pass-input");
    if (box.value !== "") {
      const val = parseFloat(box.value);
      if (!isNaN(val)) {
        sum += val;
        cnt++;
        if (spec) {
          if (val < spec.minVol || val > spec.maxVol) {
            box.classList.add("oos-input");
            oosCount++;
          } else {
            box.classList.add("pass-input");
          }
        }
      }
    }
  });

  const enteredEl = document.getElementById("entered-count");
  if (enteredEl) enteredEl.textContent = cnt;

  const avg = cnt > 0 ? (sum / cnt) : 0;
  const avgEl = document.getElementById("live-avg");
  if (avgEl) avgEl.textContent = cnt > 0 ? avg.toFixed(2) : "--";

  const bStatus = document.getElementById("bottle-check-status");
  if (!bStatus) return;

  if (!spec) {
    bStatus.textContent = "Select pack size";
    bStatus.style.color = "#64748b";
  } else if (cnt === 0) {
    bStatus.textContent = "--";
    bStatus.style.color = "#1e293b";
  } else if (oosCount > 0 || avg < spec.minVol || avg > spec.maxVol) {
    bStatus.textContent = oosCount > 0 ? "FAIL (" + oosCount + " OOS)" : "FAIL (Avg OOS)";
    bStatus.style.color = "#dc2626";
  } else {
    bStatus.textContent = "PASS (All in spec)";
    bStatus.style.color = "#16a34a";
  }
}

function syncPlannedPacks() {
  const checked = Array.from(document.querySelectorAll(".pack-chk:checked")).map(function (c) { return c.value; });
  const activeSelect = document.getElementById("active-pack-now");
  const badge = document.getElementById("pack-tier-badge");
  const prevVal = activeSelect.value;

  activeSelect.textContent = "";
  if (checked.length === 0) {
    const emptyOpt = document.createElement("option");
    emptyOpt.value = "";
    emptyOpt.textContent = "Tick planned country pack(s) above first";
    activeSelect.appendChild(emptyOpt);
    badge.style.display = "none";
    return;
  }

  if (checked.length > 1) {
    const defOpt = document.createElement("option");
    defOpt.value = "";
    defOpt.textContent = "-- Select Which Pack You Are Sampling Now --";
    activeSelect.appendChild(defOpt);
  }

  checked.forEach(function (p) {
    const opt = document.createElement("option");
    opt.value = p;
    opt.textContent = p;
    activeSelect.appendChild(opt);
  });

  if (checked.length === 1) {
    activeSelect.value = checked[0];
  } else if (checked.indexOf(prevVal) !== -1) {
    activeSelect.value = prevVal;
  }

  badge.style.display = "inline-block";
  if (checked.length === 1) {
    badge.style.background = "#e0f2fe";
    badge.style.color = "#0369a1";
    badge.textContent = "1-Pack Batch (" + checked[0] + ") - High Watch";
  } else {
    badge.style.background = "#fee2e2";
    badge.style.color = "#991b1b";
    badge.textContent = checked.length + "-Pack Batch (" + checked.join(", ") + ") - MULTI-PACK PRIORITY WATCH";
  }
}

function renderDailySummaryTable() {
  const container = document.getElementById("daily-summary-container");
  if (!container) return;

  const batches = Object.keys(batchSummary);
  container.textContent = "";

  if (batches.length === 0) {
    const small = document.createElement("small");
    small.textContent = "No batches logged yet for today.";
    container.appendChild(small);
    return;
  }

  const wrapper = document.createElement("div");
  wrapper.className = "table-scroll";

  const table = document.createElement("table");
  const thead = document.createElement("thead");
  const headRow = document.createElement("tr");
  ["Batch & SKU", "Packs Done / Plan", "Visual Pcs", "Routine Windows"].forEach(function (h) {
    const th = document.createElement("th");
    th.textContent = h;
    headRow.appendChild(th);
  });
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");
  batches.forEach(function (bNo) {
    const info = batchSummary[bNo];
    const doneStr = (info.inspectedPacks && info.inspectedPacks.length > 0) ? info.inspectedPacks.join(", ") : "None";
    const winList = (info.routineWindows && info.routineWindows.length > 0) ? info.routineWindows : ["None"];

    const tr = document.createElement("tr");
    tr.className = "batch-row";

    const td1 = document.createElement("td");
    const bStrong = document.createElement("strong");
    bStrong.textContent = bNo;
    td1.appendChild(bStrong);
    td1.appendChild(document.createElement("br"));
    td1.appendChild(document.createTextNode(info.packSize || ""));
    td1.appendChild(document.createElement("br"));
    const tierSmall = document.createElement("small");
    tierSmall.textContent = info.packTier || "";
    td1.appendChild(tierSmall);

    const td2 = document.createElement("td");
    const doneLabel = document.createElement("strong");
    doneLabel.textContent = "Done: ";
    td2.appendChild(doneLabel);
    td2.appendChild(document.createTextNode(doneStr));
    td2.appendChild(document.createElement("br"));
    const planLabel = document.createElement("strong");
    planLabel.textContent = "Plan: ";
    td2.appendChild(planLabel);
    td2.appendChild(document.createTextNode(info.plannedPacks || ""));

    const td3 = document.createElement("td");
    td3.textContent = (info.totalVisualPcs || 0) + " pcs";
    if (info.resampleCount > 0) {
      td3.appendChild(document.createElement("br"));
      const resSpan = document.createElement("span");
      resSpan.style.color = "#d97706";
      resSpan.textContent = "Resamples: " + info.resampleCount;
      td3.appendChild(resSpan);
    }

    const td4 = document.createElement("td");
    winList.forEach(function (w, idx) {
      if (idx > 0) td4.appendChild(document.createElement("br"));
      td4.appendChild(document.createTextNode(w));
    });

    tr.appendChild(td1);
    tr.appendChild(td2);
    tr.appendChild(td3);
    tr.appendChild(td4);

    tr.addEventListener("click", function () {
      const batchInput = document.getElementById("batch_no");
      batchInput.value = bNo;
      batchInput.dispatchEvent(new Event("blur"));
      batchInput.scrollIntoView({ behavior: "smooth", block: "center" });
    });
    tbody.appendChild(tr);
  });

  table.appendChild(tbody);
  wrapper.appendChild(table);
  container.appendChild(wrapper);
}

function applyUrlParams() {
  if (initialParamsApplied) return;
  initialParamsApplied = true;
  const params = new URLSearchParams(window.location.search);
  const sku = params.get("sku");
  const pack = params.get("pack");

  if (sku && qaSpecs[sku]) {
    const skuSelect = document.getElementById("sku-select");
    skuSelect.value = sku;
    skuSelect.dispatchEvent(new Event("change"));
  }
  if (pack) {
    const targetPacks = pack.split(",").map(function (s) { return s.trim().toUpperCase(); });
    document.querySelectorAll(".pack-chk").forEach(function (chk) {
      if (targetPacks.indexOf(chk.value) !== -1) {
        chk.checked = true;
      }
    });
    syncPlannedPacks();
  }
}

function populateAppData(data) {
if (data.specs && Object.keys(data.specs).length > 0) {
Object.keys(data.specs).forEach(function (pack) {
const serverSpec = data.specs[pack];
const fallbackCount = (qaSpecs[pack] && qaSpecs[pack].sampleSize) || serverSpec.visualPcs || 16;
qaSpecs[pack] = {
sampleSize: fallbackCount,
minVol: Number(serverSpec.minVol),
maxVol: Number(serverSpec.maxVol),
visualPcs: Number(serverSpec.visualPcs),
dailyQuota: Number(serverSpec.dailyQuota)
};
});
}
batchSummary = data.batchSummary || {};
const skuSelect = document.getElementById("sku-select");
const currentSku = skuSelect.value;
skuSelect.textContent = "";
const defaultOpt = document.createElement("option");
defaultOpt.value = "";
defaultOpt.textContent = "-- Select Pack Size --";
skuSelect.appendChild(defaultOpt);
Object.keys(qaSpecs).forEach(function (pack) {
const opt = document.createElement("option");
opt.value = pack;
opt.textContent =
STATION_MODE === "FILLING"
? pack + " (" + Number(qaSpecs[pack].minVol).toFixed(2) + " - " + Number(qaSpecs[pack].maxVol).toFixed(2) + " mL | " + qaSpecs[pack].sampleSize + " Samples)"
: pack + " (Visual: " + qaSpecs[pack].visualPcs + " pcs | Quota: " + qaSpecs[pack].dailyQuota + " pcs)";
skuSelect.appendChild(opt);
});
if (currentSku && qaSpecs[currentSku]) {
skuSelect.value = currentSku;
}
renderDailySummaryTable();
applyUrlParams();
}
function loadServerData() {
fetch(scriptURL)
.then(function (res) { return res.json(); })
.then(function (data) { populateAppData(data); })
.catch(function (err) {
const container = document.getElementById("daily-summary-container");
if (container) {
container.textContent = "";
const errMsg = document.createElement("small");
errMsg.style.color = "#dc2626";
errMsg.textContent = "Unable to load daily summary from server.";
container.appendChild(errMsg);
}
console.error(err);
});
}
function handleSubmissionResponse(data, formEl) {
const banner = document.getElementById("status-banner");
banner.style.display = "block";
if (data.result === "duplicate") {
banner.style.background = "#fef3c7";
banner.style.color = "#92400e";
banner.textContent = data.message;
} else if (data.result === "success") {
const pass = data.status === "PASS";
banner.style.background = pass ? "#d4edda" : "#f8d7da";
banner.style.color = pass ? "#155724" : "#721c24";
banner.textContent = data.watchTier + " " + data.stage + ": " + data.status + " | " + data.window + " | " + data.detail;
formEl.reset();
syncPlannedPacks();
if (STATION_MODE === "FILLING") {
renderSampleGrid(16);
const volDisplay = document.getElementById("vol-spec-display");
if (volDisplay) {
volDisplay.textContent = "QA Volume Spec Range: ";
const st = document.createElement("strong");
st.textContent = "Select pack size above";
volDisplay.appendChild(st);
}
} else {
const warn = document.getElementById("extra-sample-warn");
if (warn) warn.style.display = "none";
}
document.getElementById("batch-sync-note").style.display = "none";
loadServerData();
} else {
banner.style.background = "#f8d7da";
banner.style.color = "#721c24";
banner.textContent = data.message || "Submission error.";
}
}
document.addEventListener("DOMContentLoaded", function () {
updateShiftBanner();
setInterval(updateShiftBanner, 60000);
if (STATION_MODE === "FILLING") {
renderSampleGrid(16);
}
loadServerData();
document.getElementById("refresh-summary-btn").addEventListener("click", loadServerData);
document.querySelectorAll(".pack-chk").forEach(function (chk) {
chk.addEventListener("change", syncPlannedPacks);
});
document.getElementById("batch_no").addEventListener("blur", function (e) {
const b = e.target.value.trim().toUpperCase();
e.target.value = b;
const note = document.getElementById("batch-sync-note");
if (batchSummary[b]) {
const info = batchSummary[b];
document.getElementById("sku-select").value = info.packSize;
document.getElementById("sku-select").dispatchEvent(new Event("change"));
const plannedArr = String(info.plannedPacks).split(",").map(function (s) { return s.trim(); });
document.querySelectorAll(".pack-chk").forEach(function (chk) {
chk.checked = plannedArr.indexOf(chk.value) !== -1;
});
syncPlannedPacks();
note.style.display = "block";
note.textContent = "";
const strong = document.createElement("strong");
strong.textContent = "Today's Batch Sync: ";
note.appendChild(strong);
note.appendChild(document.createTextNode(
info.packTier + " (" + info.plannedPacks + ") | Packs Sampled So Far: " +
(info.inspectedPacks.join(", ") || "None") + " | Routine Logs: " +
(info.routineWindows.join(", ") || "None")
));
} else {
note.style.display = "none";
}
});
document.getElementById("sku-select").addEventListener("change", function (e) {
const spec = qaSpecs[e.target.value];
if (STATION_MODE === "FILLING") {
const volDisplay = document.getElementById("vol-spec-display");
volDisplay.textContent = "QA Volume Spec Range (Each Bottle & Avg): ";
const strong = document.createElement("strong");
strong.textContent = spec
? Number(spec.minVol).toFixed(2) + " - " + Number(spec.maxVol).toFixed(2) + " mL"
: "Select pack size above";
volDisplay.appendChild(strong);
renderSampleGrid(spec ? spec.sampleSize : 16);
} else {
document.getElementById("req-visual-pcs").textContent = spec ? spec.visualPcs : "--";
document.getElementById("daily-visual-quota").textContent = spec ? spec.dailyQuota : "--";
if (spec) {
document.getElementById("actual_visual_pcs").value = spec.visualPcs;
}
}
});
const actualVisualInput = document.getElementById("actual_visual_pcs");
if (actualVisualInput) {
actualVisualInput.addEventListener("input", function (e) {
const spec = qaSpecs[document.getElementById("sku-select").value];
const warn = document.getElementById("extra-sample-warn");
if (spec && Number(e.target.value) > spec.visualPcs) {
warn.style.display = "block";
document.getElementById("check_type").value = "Resample Investigation";
} else {
warn.style.display = "none";
}
});
}
document.getElementById("ipqc-form").addEventListener("submit", function (e) {
e.preventDefault();
const checkedPacks = Array.from(document.querySelectorAll(".pack-chk:checked")).map(function (c) { return c.value; });
if (checkedPacks.length === 0) {
alert("Please tick at least 1 Country Pack planned for this batch.");
return;
}
const btn = document.getElementById("submit-btn");
const banner = document.getElementById("status-banner");
btn.disabled = true;
const formData = new FormData(e.target);
formData.append("planned_packs_csv", checkedPacks.join(", "));
if (STATION_MODE === "FILLING") {
const samples = Array.from(document.querySelectorAll(".sample-box")).map(function (b) { return b.value; });
formData.append("samples_csv", samples.join(","));
}
fetch(scriptURL, { method: "POST", body: formData })
.then(function (res) { return res.json(); })
.then(function (data) {
handleSubmissionResponse(data, e.target);
})
.catch(function (err) {
banner.style.display = "block";
banner.style.background = "#f8d7da";
banner.style.color = "#721c24";
banner.textContent = "Network error: check Web App URL and deployment permissions.";
console.error(err);
})
.finally(function () {
btn.disabled = false;
});
});
});
