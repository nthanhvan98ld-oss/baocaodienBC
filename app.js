(() => {
  "use strict";

  const STORAGE_KEY_STATE = "bc_hhm38gt_state_v2";
  const STORAGE_KEY_HISTORY = "bc_hhm38gt_history_v1";
  const STORAGE_KEY_GEMINI = "bc_hhm38gt_gemini_key_v1";

  const OBIS_META = [
    {
      code: "1.8.0",
      name: "Tổng điện năng",
      csvName: "Tổng",
      shortLabel: "Total",
      color: "#0f172a",
      isTotal: true,
    },
    {
      code: "1.8.1",
      name: "Giờ bình thường",
      csvName: "Bình thường",
      shortLabel: "BT / T1",
      color: "#2563eb",
      isTotal: false,
    },
    {
      code: "1.8.2",
      name: "Giờ cao điểm",
      csvName: "Cao điểm",
      shortLabel: "CĐ / T2",
      color: "#dc2626",
      isTotal: false,
    },
    {
      code: "1.8.3",
      name: "Giờ thấp điểm",
      csvName: "Thấp điểm",
      shortLabel: "TĐ / T3",
      color: "#059669",
      isTotal: false,
    },
  ];

  // Dữ liệu mẫu thực tế từ 4 ảnh công tơ Hữu Hồng HHM-38GT No.20407511 (14/12/2026)
  const SAMPLE_STATE = {
    recordDateTime: "2026-12-14T22:42:12",
    periodLabel: "Kỳ 12/2026 (14/12/2026)",
    prevPeriodLabel: "Kỳ 11/2026 (14/11/2026)",
    hsn: 1320,
    readings: {
      "1.8.0": { oldVal: "835800", newVal: "836181", prevKwh: "480000", capturedAt: "2026-12-14T22:42:12" },
      "1.8.1": { oldVal: "541181", newVal: "541425", prevKwh: "315000", capturedAt: "2026-12-14T22:42:16" },
      "1.8.2": { oldVal: "227926", newVal: "228041", prevKwh: "132000", capturedAt: "2026-12-14T22:42:21" },
      "1.8.3": { oldVal: "66678", newVal: "66700", prevKwh: "33000", capturedAt: "2026-12-14T22:42:26" },
    },
  };

  function getLocalNowIso() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  function createEmptyState() {
    return {
      recordDateTime: getLocalNowIso(),
      periodLabel: "Kỳ hiện tại",
      prevPeriodLabel: "Kỳ trước",
      hsn: 1320,
      readings: {
        "1.8.0": { oldVal: "", newVal: "", prevKwh: "", capturedAt: "" },
        "1.8.1": { oldVal: "", newVal: "", prevKwh: "", capturedAt: "" },
        "1.8.2": { oldVal: "", newVal: "", prevKwh: "", capturedAt: "" },
        "1.8.3": { oldVal: "", newVal: "", prevKwh: "", capturedAt: "" },
      },
    };
  }

  let state = loadState();
  if (!state.recordDateTime) {
    state.recordDateTime = state.recordDate ? `${state.recordDate}T00:00:00` : "2026-12-14T22:42:12";
  }

  // Runtime photo/OCR metadata (not persisted as base64 to avoid localStorage quota issues)
  const photoMeta = {
    "1.8.0": { previewUrl: "", originalUrl: "", tsPreviewUrl: "", statusText: "Chưa tải ảnh", statusType: "neutral", fileName: "" },
    "1.8.1": { previewUrl: "", originalUrl: "", tsPreviewUrl: "", statusText: "Chưa tải ảnh", statusType: "neutral", fileName: "" },
    "1.8.2": { previewUrl: "", originalUrl: "", tsPreviewUrl: "", statusText: "Chưa tải ảnh", statusType: "neutral", fileName: "" },
    "1.8.3": { previewUrl: "", originalUrl: "", tsPreviewUrl: "", statusText: "Chưa tải ảnh", statusType: "neutral", fileName: "" },
  };

  // Human Review draft state (must be confirmed before recalculating dashboard)
  const reviewState = {
    isOpen: false,
    confirmed: false,
    confirmedAt: "",
    drafts: {
      "1.8.0": { val: "", capturedAt: "", statusText: "Chưa trích xuất", statusType: "neutral" },
      "1.8.1": { val: "", capturedAt: "", statusText: "Chưa trích xuất", statusType: "neutral" },
      "1.8.2": { val: "", capturedAt: "", statusText: "Chưa trích xuất", statusType: "neutral" },
      "1.8.3": { val: "", capturedAt: "", statusText: "Chưa trích xuất", statusType: "neutral" },
    },
  };

  // DOM References
  const el = {
    recordDateTime: document.getElementById("recordDateTime"),
    periodLabel: document.getElementById("periodLabel"),
    prevPeriodLabel: document.getElementById("prevPeriodLabel"),
    hsnInput: document.getElementById("hsnInput"),
    pillBtns: document.querySelectorAll(".pill-btn"),
    geminiKeyInput: document.getElementById("geminiKeyInput"),
    btnToggleKey: document.getElementById("btnToggleKey"),
    btnLoadSample: document.getElementById("btnLoadSample"),
    btnSavePeriod: document.getElementById("btnSavePeriod"),
    btnResetAll: document.getElementById("btnResetAll"),
    btnOpenReview: document.getElementById("btnOpenReview"),
    bulkPhotoInput: document.getElementById("bulkPhotoInput"),
    bulkDropzone: document.getElementById("bulkDropzone"),
    obisCardsContainer: document.getElementById("obisCardsContainer"),
    humanReviewSection: document.getElementById("humanReviewSection"),
    reviewStatusBadge: document.getElementById("reviewStatusBadge"),
    reviewTableBody: document.getElementById("reviewTableBody"),
    reviewCrossCheckBox: document.getElementById("reviewCrossCheckBox"),
    reviewCrossCheckText: document.getElementById("reviewCrossCheckText"),
    btnConfirmReview: document.getElementById("btnConfirmReview"),
    btnCancelReview: document.getElementById("btnCancelReview"),
    comparisonTableBody: document.getElementById("comparisonTableBody"),
    ccNewFormula: document.getElementById("ccNewFormula"),
    ccOldFormula: document.getElementById("ccOldFormula"),
    alertBanners: document.getElementById("alertBanners"),
    kpiTotalCard: document.getElementById("kpiTotalCard"),
    kpiTotalKwh: document.getElementById("kpiTotalKwh"),
    kpiTotalDelta: document.getElementById("kpiTotalDelta"),
    kpiPeakCard: document.getElementById("kpiPeakCard"),
    kpiPeakKwh: document.getElementById("kpiPeakKwh"),
    kpiPeakDelta: document.getElementById("kpiPeakDelta"),
    kpiCrossCard: document.getElementById("kpiCrossCard"),
    kpiCrossDiff: document.getElementById("kpiCrossDiff"),
    kpiCrossStatus: document.getElementById("kpiCrossStatus"),
    kpiAlertCard: document.getElementById("kpiAlertCard"),
    kpiAlertTitle: document.getElementById("kpiAlertTitle"),
    kpiAlertDetail: document.getElementById("kpiAlertDetail"),
    donutChartContainer: document.getElementById("donutChartContainer"),
    donutLegend: document.getElementById("donutLegend"),
    barChartContainer: document.getElementById("barChartContainer"),
    reportPreview: document.getElementById("reportPreview"),
    btnExportCsv: document.getElementById("btnExportCsv"),
    btnCopyReport: document.getElementById("btnCopyReport"),
    historyList: document.getElementById("historyList"),
    btnClearHistory: document.getElementById("btnClearHistory"),
    lcdModal: document.getElementById("lcdModal"),
    lcdModalTitle: document.getElementById("lcdModalTitle"),
    lcdModalImg: document.getElementById("lcdModalImg"),
    btnCloseModal: document.getElementById("btnCloseModal"),
    toast: document.getElementById("toast"),
  };

  // --- Utilities ---
  function parseNum(val) {
    if (val === null || val === undefined || val === "") return null;
    const cleaned = String(val).replace(/,/g, ".").trim();
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : null;
  }

  function fmtNum(num, maxDecimals = 2) {
    if (num === null || num === undefined || !Number.isFinite(num)) return "--";
    const isInt = Math.abs(num - Math.round(num)) < 0.005;
    return num.toLocaleString("vi-VN", {
      minimumFractionDigits: isInt ? 0 : Math.min(2, maxDecimals),
      maximumFractionDigits: maxDecimals,
    });
  }

  function fmtKwh(num) {
    if (num === null || num === undefined || !Number.isFinite(num)) return "--";
    const isInt = Math.abs(num - Math.round(num)) < 0.005;
    return num.toLocaleString("vi-VN", {
      minimumFractionDigits: isInt ? 0 : 2,
      maximumFractionDigits: 2,
    });
  }

  function fmtPct(num, showPlus = true) {
    if (num === null || num === undefined || !Number.isFinite(num)) return "--";
    const sign = showPlus && num > 0 ? "+" : "";
    return `${sign}${num.toFixed(2)}%`;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  let toastTimer = null;
  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.classList.remove("show");
    }, 2600);
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_STATE);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.readings) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return structuredClone(SAMPLE_STATE);
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY_STATE, JSON.stringify(state));
    } catch {
      // ignore
    }
  }

  function loadHistory() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_HISTORY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function saveHistory(list) {
    try {
      localStorage.setItem(STORAGE_KEY_HISTORY, JSON.stringify(list));
    } catch {
      // ignore
    }
  }

  // --- Core Calculations (per rules.md) ---
  function computeCrossCheck(valuesMap) {
    const v0 = valuesMap["1.8.0"];
    const v1 = valuesMap["1.8.1"];
    const v2 = valuesMap["1.8.2"];
    const v3 = valuesMap["1.8.3"];
    if (v0 === null || v1 === null || v2 === null || v3 === null) {
      return { ready: false };
    }
    const sumSub = v1 + v2 + v3;
    const diffAbs = Math.abs(sumSub - v0);
    const diffPct = v0 !== 0 ? (diffAbs / Math.abs(v0)) * 100 : (diffAbs === 0 ? 0 : 100);
    const isValid = diffPct <= 1.0;
    return {
      ready: true,
      v0,
      sumSub,
      diffAbs,
      diffPct,
      isValid,
    };
  }

  function computeDashboardMetrics() {
    const hsn = parseNum(state.hsn);
    const validHsn = hsn !== null && hsn > 0 ? hsn : 1;

    const newMap = {};
    const oldMap = {};
    const rows = {};

    for (const meta of OBIS_META) {
      const r = state.readings[meta.code];
      const oldVal = parseNum(r.oldVal);
      const newVal = parseNum(r.newVal);
      const prevKwh = parseNum(r.prevKwh);

      newMap[meta.code] = newVal;
      oldMap[meta.code] = oldVal;

      const meterDiff = oldVal !== null && newVal !== null ? newVal - oldVal : null;
      const curKwh = meterDiff !== null ? meterDiff * validHsn : null;
      const negativeReading = meterDiff !== null && meterDiff < 0;

      let deltaPct = null;
      if (curKwh !== null && prevKwh !== null && prevKwh > 0) {
        deltaPct = ((curKwh - prevKwh) / prevKwh) * 100;
      }

      const isThresholdTarget = meta.code === "1.8.0" || meta.code === "1.8.2";
      const deltaAlert = isThresholdTarget && deltaPct !== null && Math.abs(deltaPct) > 10;

      rows[meta.code] = {
        meta,
        oldVal,
        newVal,
        meterDiff,
        curKwh,
        prevKwh,
        deltaPct,
        negativeReading,
        deltaAlert,
      };
    }

    const crossNew = computeCrossCheck(newMap);
    const crossOld = computeCrossCheck(oldMap);

    // Tariff shares (based on 1.8.1, 1.8.2, 1.8.3 consumption)
    const k1 = rows["1.8.1"].curKwh;
    const k2 = rows["1.8.2"].curKwh;
    const k3 = rows["1.8.3"].curKwh;
    const subTotalKwh =
      k1 !== null && k2 !== null && k3 !== null && k1 >= 0 && k2 >= 0 && k3 >= 0
        ? k1 + k2 + k3
        : null;

    const shares = {
      "1.8.1": subTotalKwh && subTotalKwh > 0 ? (k1 / subTotalKwh) * 100 : null,
      "1.8.2": subTotalKwh && subTotalKwh > 0 ? (k2 / subTotalKwh) * 100 : null,
      "1.8.3": subTotalKwh && subTotalKwh > 0 ? (k3 / subTotalKwh) * 100 : null,
    };

    const alerts = [];
    if (crossNew.ready && !crossNew.isValid) {
      alerts.push({
        type: "danger",
        title: `CẢNH BÁO ĐỎ – KIỂM TRA CHÉO CHỈ SỐ MỚI LỆCH ${crossNew.diffPct.toFixed(2)}% (> 1%)`,
        detail: `Tổng T1+T2+T3 (${fmtNum(crossNew.sumSub)}) lệch ${fmtNum(crossNew.diffAbs)} so với 1.8.0 (${fmtNum(crossNew.v0)}). Nghi ngờ đọc sai ảnh hoặc nhầm mã OBIS!`,
      });
    }
    if (crossOld.ready && !crossOld.isValid) {
      alerts.push({
        type: "warn",
        title: `Lưu ý – Kiểm tra chéo chỉ số cũ lệch ${crossOld.diffPct.toFixed(2)}% (> 1%)`,
        detail: `Tổng T1+T2+T3 cũ (${fmtNum(crossOld.sumSub)}) lệch ${fmtNum(crossOld.diffAbs)} so với 1.8.0 cũ (${fmtNum(crossOld.v0)}).`,
      });
    }
    for (const code of ["1.8.0", "1.8.2"]) {
      const row = rows[code];
      if (row.deltaAlert) {
        alerts.push({
          type: "danger",
          title: `CẢNH BÁO ĐỎ – BIẾN ĐỘNG ${code} (${row.meta.name}) VƯỢT ±10%: ${fmtPct(row.deltaPct)}`,
          detail: `Kỳ này ${fmtKwh(row.curKwh)} kWh so với kỳ trước ${fmtKwh(row.prevKwh)} kWh. Cần kiểm tra phụ tải nhà máy BC.`,
        });
      }
    }
    for (const meta of OBIS_META) {
      if (rows[meta.code].negativeReading) {
        alerts.push({
          type: "danger",
          title: `LỖI NHẬP LIỆU – Chỉ số mới ${meta.code} nhỏ hơn chỉ số cũ`,
          detail: `Chỉ số mới (${fmtNum(rows[meta.code].newVal)}) < Chỉ số cũ (${fmtNum(rows[meta.code].oldVal)}).`,
        });
      }
    }

    return {
      hsn: validHsn,
      rows,
      crossNew,
      crossOld,
      subTotalKwh,
      shares,
      alerts,
    };
  }

  // --- Image LCD Cropper & Local 7-Segment Analyzer ---
  // 7-segment bitmask: bit 0=a(top), 1=b(tr), 2=c(br), 3=d(bot), 4=e(bl), 5=f(tl), 6=g(mid)
  const SEG_DIGITS = {
    0b0111111: "0",
    0b0000110: "1",
    0b1011011: "2",
    0b1001111: "3",
    0b1100110: "4",
    0b1101101: "5",
    0b1111101: "6",
    0b0000111: "7",
    0b1111111: "8",
    0b1101111: "9",
  };

  function popcount7(n) {
    let c = 0;
    for (let i = 0; i < 7; i++) if ((n >> i) & 1) c++;
    return c;
  }

  function decodeSevenSeg(mask) {
    if (SEG_DIGITS[mask] !== undefined) return SEG_DIGITS[mask];
    // Find closest single-bit match if slightly noisy
    let bestDigit = null;
    let bestDist = 99;
    for (const [k, d] of Object.entries(SEG_DIGITS)) {
      const dist = popcount7(Number(k) ^ mask);
      if (dist < bestDist) {
        bestDist = dist;
        bestDigit = d;
      }
    }
    return bestDist <= 1 ? bestDigit : null;
  }

  function findGreenLcdBoundingBox(imgData, w, h) {
    const data = imgData.data;
    const rowCounts = new Int32Array(h);
    const colCounts = new Int32Array(w);
    let totalGreen = 0;

    for (let y = 0; y < h; y++) {
      let rc = 0;
      const rowOffset = y * w * 4;
      for (let x = 0; x < w; x++) {
        const i = rowOffset + x * 4;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        if (g > 95 && g - r > 18 && g - b > 15) {
          rc++;
          colCounts[x]++;
          totalGreen++;
        }
      }
      rowCounts[y] = rc;
    }

    if (totalGreen < w * h * 0.01) {
      return null;
    }

    // Find contiguous dense band of rows and cols
    const maxRow = Math.max(...rowCounts);
    const maxCol = Math.max(...colCounts);
    const rowThresh = maxRow * 0.35;
    const colThresh = maxCol * 0.32;

    let y0 = 0, y1 = h - 1;
    let bestLenY = 0, curStartY = -1;
    for (let y = 0; y < h; y++) {
      if (rowCounts[y] >= rowThresh) {
        if (curStartY === -1) curStartY = y;
      } else if (curStartY !== -1) {
        if (y - 1 - curStartY > bestLenY) {
          bestLenY = y - 1 - curStartY;
          y0 = curStartY;
          y1 = y - 1;
        }
        curStartY = -1;
      }
    }
    if (curStartY !== -1 && h - 1 - curStartY > bestLenY) {
      y0 = curStartY;
      y1 = h - 1;
    }

    let x0 = 0, x1 = w - 1;
    let bestLenX = 0, curStartX = -1;
    for (let x = 0; x < w; x++) {
      if (colCounts[x] >= colThresh) {
        if (curStartX === -1) curStartX = x;
      } else if (curStartX !== -1) {
        if (x - 1 - curStartX > bestLenX) {
          bestLenX = x - 1 - curStartX;
          x0 = curStartX;
          x1 = x - 1;
        }
        curStartX = -1;
      }
    }
    if (curStartX !== -1 && w - 1 - curStartX > bestLenX) {
      x0 = curStartX;
      x1 = w - 1;
    }

    const bw = x1 - x0;
    const bh = y1 - y0;
    if (bw < 60 || bh < 25) return null;

    // Add small padding
    const padX = Math.round(bw * 0.04);
    const padY = Math.round(bh * 0.06);
    return {
      x: Math.max(0, x0 - padX),
      y: Math.max(0, y0 - padY),
      w: Math.min(w, x1 + padX) - Math.max(0, x0 - padX),
      h: Math.min(h, y1 + padY) - Math.max(0, y0 - padY),
    };
  }

  function extractSevenSegLine(binary, bw, bh, xStart, xEnd, yStart, yEnd, includeDot) {
    const x0 = Math.max(0, Math.floor(bw * xStart));
    const x1 = Math.min(bw, Math.ceil(bw * xEnd));
    const y0 = Math.max(0, Math.floor(bh * yStart));
    const y1 = Math.min(bh, Math.ceil(bh * yEnd));
    const regH = y1 - y0;
    if (regH < 8 || x1 - x0 < 15) return "";

    // Vertical projection to split character columns
    const colDark = new Int32Array(x1 - x0);
    for (let x = x0; x < x1; x++) {
      let c = 0;
      for (let y = y0; y < y1; y++) {
        if (binary[y * bw + x]) c++;
      }
      colDark[x - x0] = c;
    }

    const segments = [];
    let inSeg = false;
    let sStart = 0;
    for (let i = 0; i < colDark.length; i++) {
      if (colDark[i] >= 2) {
        if (!inSeg) {
          inSeg = true;
          sStart = i;
        }
      } else if (inSeg) {
        segments.push([x0 + sStart, x0 + i - 1]);
        inSeg = false;
      }
    }
    if (inSeg) segments.push([x0 + sStart, x1 - 1]);

    // Determine typical digit height
    const boxes = [];
    for (const [sx0, sx1] of segments) {
      let minY = y1, maxY = y0, count = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = sx0; x <= sx1; x++) {
          if (binary[y * bw + x]) {
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
            count++;
          }
        }
      }
      const wBox = sx1 - sx0 + 1;
      const hBox = maxY - minY + 1;
      if (count >= 4) {
        boxes.push({ x0: sx0, x1: sx1, y0: minY, y1: maxY, w: wBox, h: hBox, count });
      }
    }

    if (boxes.length === 0) return "";
    const maxH = Math.max(...boxes.map((b) => b.h));
    let out = "";

    for (const b of boxes) {
      // Decimal dot check
      if (includeDot && b.h < maxH * 0.28 && b.w < maxH * 0.28 && b.y0 > y0 + regH * 0.55) {
        if (!out.endsWith(".") && out.length > 0) out += ".";
        continue;
      }
      if (b.h < maxH * 0.45) continue;

      // Narrow vertical stroke = "1"
      if (b.w < b.h * 0.36) {
        out += "1";
        continue;
      }

      // Sample 7-segment zones inside normalized box
      const zoneDensity = (fx0, fx1, fy0, fy1) => {
        const zx0 = Math.floor(b.x0 + b.w * fx0);
        const zx1 = Math.ceil(b.x0 + b.w * fx1);
        const zy0 = Math.floor(b.y0 + b.h * fy0);
        const zy1 = Math.ceil(b.y0 + b.h * fy1);
        let dark = 0, total = 0;
        for (let y = zy0; y < zy1; y++) {
          for (let x = zx0; x < zx1; x++) {
            total++;
            if (binary[y * bw + x]) dark++;
          }
        }
        return total > 0 ? dark / total : 0;
      };

      const thr = 0.24;
      let mask = 0;
      if (zoneDensity(0.25, 0.75, 0.0, 0.18) > thr) mask |= 1 << 0; // a
      if (zoneDensity(0.68, 1.0, 0.12, 0.48) > thr) mask |= 1 << 1; // b
      if (zoneDensity(0.68, 1.0, 0.52, 0.88) > thr) mask |= 1 << 2; // c
      if (zoneDensity(0.25, 0.75, 0.82, 1.0) > thr) mask |= 1 << 3; // d
      if (zoneDensity(0.0, 0.32, 0.52, 0.88) > thr) mask |= 1 << 4; // e
      if (zoneDensity(0.0, 0.32, 0.12, 0.48) > thr) mask |= 1 << 5; // f
      if (zoneDensity(0.25, 0.75, 0.42, 0.58) > thr) mask |= 1 << 6; // g

      const ch = decodeSevenSeg(mask);
      if (ch !== null) out += ch;
    }

    return out;
  }

  function runLocalLcdExtractor(lcdCanvas) {
    const w = lcdCanvas.width;
    const h = lcdCanvas.height;
    const ctx = lcdCanvas.getContext("2d");
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    // Sample green brightness in center to adaptively threshold dark LCD segments
    const greenVals = [];
    for (let y = Math.floor(h * 0.15); y < Math.floor(h * 0.85); y += 2) {
      for (let x = Math.floor(w * 0.15); x < Math.floor(w * 0.85); x += 2) {
        const i = (y * w + x) * 4;
        greenVals.push(data[i + 1]);
      }
    }
    greenVals.sort((a, b) => a - b);
    const bgGreen = greenVals[Math.floor(greenVals.length * 0.7)] || 160;
    const darkThresh = bgGreen * 0.64;

    const binary = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const g = data[i * 4 + 1];
      const r = data[i * 4];
      const b = data[i * 4 + 2];
      // Dark segment on green background
      if (g < darkThresh && (r + g + b) / 3 < darkThresh * 1.05) {
        binary[i] = 1;
      }
    }

    // Top-left OBIS area (e.g. 1.8.0..1.8.3)
    const rawObis = extractSevenSegLine(binary, w, h, 0.28, 0.56, 0.10, 0.38, true)
      .replace(/^\.+|\.+$/g, "")
      .replace(/\.{2,}/g, ".");
    let detectedObis = null;
    const mObis = rawObis.match(/1\.?8\.?([0-3])/);
    if (mObis) {
      detectedObis = `1.8.${mObis[1]}`;
    }

    // Main digits area (integers only; exclude bottom ▼ triangle indicators S4/S5/S7/S8 and right-hand kWh text)
    const rawDigits = extractSevenSegLine(binary, w, h, 0.22, 0.80, 0.36, 0.74, false)
      .replace(/\D/g, "");
    const cleanedNum = parseNum(rawDigits);

    return {
      detectedObis,
      reading: cleanedNum !== null && rawDigits.length >= 3 ? rawDigits : null,
    };
  }

  function parseTimestampToIso(tsStr) {
    if (!tsStr) return "";
    const s = String(tsStr).trim();
    // DD/MM/YYYY HH:MM(:SS)
    let m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})[\sT]+(\d{1,2}):(\d{2})(?::(\d{2}))?/);
    if (m) {
      const [, dd, mm, yyyy, hh, min, sec = "00"] = m;
      return `${yyyy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}T${hh.padStart(2, "0")}:${min}:${sec.padStart(2, "0")}`;
    }
    // YYYY:MM:DD HH:MM:SS (EXIF) or YYYY-MM-DD HH:MM:SS
    m = s.match(/^(\d{4})[:\-](\d{1,2})[:\-](\d{1,2})[\sT]+(\d{1,2}):(\d{2})(?::(\d{2}))?/);
    if (m) {
      const [, yyyy, mm, dd, hh, min, sec = "00"] = m;
      return `${yyyy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}T${hh.padStart(2, "0")}:${min}:${sec.padStart(2, "0")}`;
    }
    return "";
  }

  async function extractExifDateTimeIso(file) {
    try {
      const buf = await file.slice(0, 65536).arrayBuffer();
      const bytes = new Uint8Array(buf);
      let ascii = "";
      for (let i = 0; i < bytes.length; i++) {
        const c = bytes[i];
        ascii += c >= 32 && c <= 126 ? String.fromCharCode(c) : " ";
      }
      if (!ascii.includes("Exif")) return "";
      const matches = ascii.match(/20\d{2}:\d{2}:\d{2}\s\d{2}:\d{2}:\d{2}/g);
      if (matches && matches.length > 0) {
        return parseTimestampToIso(matches[0]);
      }
    } catch {
      // ignore EXIF parse failure
    }
    return "";
  }

  async function callGeminiVisionOcr(fullDataUrl, apiKey) {
    const base64 = fullDataUrl.split(",")[1];
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const prompt =
      'Đọc ảnh công tơ điện Hữu Hồng HHM-38GT này. Trả về đúng JSON thuần (không markdown): {"obis":"1.8.0"|"1.8.1"|"1.8.2"|"1.8.3"|null, "value":"chuỗi số nguyên kWh trên màn hình ví dụ 836181 hoặc 66700 (hoặc null)", "timestamp":"ngày giờ chụp in trên góc ảnh định dạng DD/MM/YYYY HH:MM:SS hoặc null"}. Lưu ý quan trọng: chỉ số kWh trên mặt công tơ này là SỐ NGUYÊN (ví dụ 836181, 541425, 228041, 66700), KHÔNG nhầm 3 ký hiệu tam giác ▼ phía dưới các chữ số (chỉ thị S4..S8) thành dấu phẩy/dấu chấm thập phân.';

    const resp = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              { inline_data: { mime_type: "image/jpeg", data: base64 } },
            ],
          },
        ],
        generationConfig: { temperature: 0 },
      }),
    });

    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    const json = await resp.json();
    const text = json?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) return null;
    return JSON.parse(match[0]);
  }

  function loadImageFromFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => resolve({ img, dataUrl: reader.result });
        img.onerror = reject;
        img.src = reader.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  async function analyzeMeterPhoto(file) {
    const [{ img, dataUrl }, exifIso] = await Promise.all([
      loadImageFromFile(file),
      extractExifDateTimeIso(file),
    ]);
    const maxDim = 1100;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));

    const workCanvas = document.createElement("canvas");
    workCanvas.width = w;
    workCanvas.height = h;
    const ctx = workCanvas.getContext("2d");
    ctx.drawImage(img, 0, 0, w, h);

    const imgData = ctx.getImageData(0, 0, w, h);
    const box = findGreenLcdBoundingBox(imgData, w, h);

    let lcdPreviewUrl = dataUrl;
    let localRes = { detectedObis: null, reading: null };

    if (box) {
      const lcdCanvas = document.createElement("canvas");
      lcdCanvas.width = box.w;
      lcdCanvas.height = box.h;
      const lcdCtx = lcdCanvas.getContext("2d");
      lcdCtx.drawImage(workCanvas, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h);
      lcdPreviewUrl = lcdCanvas.toDataURL("image/jpeg", 0.92);
      localRes = runLocalLcdExtractor(lcdCanvas);
    }

    // Crop bottom-right camera timestamp watermark strip for easy Human Review
    let tsPreviewUrl = "";
    if (w >= 200 && h >= 200) {
      const tx = Math.floor(w * 0.50);
      const ty = Math.floor(h * 0.72);
      const tw = Math.max(40, w - tx - Math.floor(w * 0.02));
      const th = Math.max(24, Math.floor(h * 0.14));
      const tsCanvas = document.createElement("canvas");
      tsCanvas.width = tw;
      tsCanvas.height = th;
      tsCanvas.getContext("2d").drawImage(workCanvas, tx, ty, tw, th, 0, 0, tw, th);
      tsPreviewUrl = tsCanvas.toDataURL("image/jpeg", 0.9);
    }

    const fileMtimeIso = file.lastModified
      ? (() => {
          const d = new Date(file.lastModified);
          const pad = (n) => String(n).padStart(2, "0");
          return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
        })()
      : "";

    const geminiKey = (el.geminiKeyInput.value || "").trim();
    if (geminiKey) {
      try {
        const resizedFullUrl = workCanvas.toDataURL("image/jpeg", 0.9);
        const aiRes = await callGeminiVisionOcr(resizedFullUrl, geminiKey);
        if (aiRes && (aiRes.obis || aiRes.value || aiRes.timestamp)) {
          const aiTs = parseTimestampToIso(aiRes.timestamp);
          return {
            lcdPreviewUrl,
            originalUrl: dataUrl,
            tsPreviewUrl,
            detectedObis: aiRes.obis || localRes.detectedObis,
            reading: aiRes.value ? String(aiRes.value) : localRes.reading,
            capturedAt: aiTs || exifIso || fileMtimeIso,
            tsSource: aiTs ? "ai" : exifIso ? "exif" : "file",
            source: "ai",
          };
        }
      } catch (err) {
        console.warn("Gemini OCR fallback to local:", err);
      }
    }

    return {
      lcdPreviewUrl,
      originalUrl: dataUrl,
      tsPreviewUrl,
      detectedObis: localRes.detectedObis,
      reading: localRes.reading,
      capturedAt: exifIso || fileMtimeIso,
      tsSource: exifIso ? "exif" : "file",
      source: "local",
    };
  }

  function prepareDraftsFromStateIfEmpty() {
    for (const meta of OBIS_META) {
      if (reviewState.drafts[meta.code].val === "") {
        reviewState.drafts[meta.code].val = state.readings[meta.code].newVal || "";
      }
      if (reviewState.drafts[meta.code].capturedAt === "") {
        reviewState.drafts[meta.code].capturedAt = state.readings[meta.code].capturedAt || state.recordDateTime || "";
      }
    }
  }

  async function handleBulkFiles(files) {
    const imageFiles = Array.from(files)
      .filter((f) => f.type.startsWith("image/"))
      .slice(0, 4);
    if (imageFiles.length === 0) {
      showToast("Vui lòng chọn tệp hình ảnh hợp lệ (.jpg, .png).");
      return;
    }

    showToast(`Đang trích xuất ${imageFiles.length} ảnh công tơ...`);
    const results = [];
    for (const file of imageFiles) {
      const res = await analyzeMeterPhoto(file);
      results.push({ file, res });
    }

    prepareDraftsFromStateIfEmpty();

    // Assign to detected OBIS slots first, then remaining unassigned slots in order
    const usedSlots = new Set();
    const pending = [];

    for (const item of results) {
      const code = item.res.detectedObis;
      if (code && !usedSlots.has(code) && OBIS_META.some((m) => m.code === code)) {
        applyPhotoResultToDraft(code, item.file.name, item.res);
        usedSlots.add(code);
      } else {
        pending.push(item);
      }
    }

    const freeSlots = OBIS_META.map((m) => m.code).filter((c) => !usedSlots.has(c));
    pending.forEach((item, idx) => {
      if (idx < freeSlots.length) {
        applyPhotoResultToDraft(freeSlots[idx], item.file.name, item.res);
      }
    });

    reviewState.isOpen = true;
    reviewState.confirmed = false;
    reviewState.confirmedAt = "";

    renderObisCards();
    renderHumanReview();
    el.humanReviewSection.scrollIntoView({ behavior: "smooth", block: "nearest" });
    showToast(`Đã trích xuất ${imageFiles.length} ảnh! Vui lòng kiểm tra & bấm "Xác nhận & Tính toán".`);
  }

  async function handleSingleSlotFile(code, file) {
    if (!file || !file.type.startsWith("image/")) return;
    photoMeta[code].statusText = "Đang trích xuất...";
    photoMeta[code].statusType = "auto";
    renderObisCards();

    prepareDraftsFromStateIfEmpty();
    const res = await analyzeMeterPhoto(file);
    applyPhotoResultToDraft(code, file.name, res);

    reviewState.isOpen = true;
    reviewState.confirmed = false;
    reviewState.confirmedAt = "";

    renderObisCards();
    renderHumanReview();
    el.humanReviewSection.scrollIntoView({ behavior: "smooth", block: "nearest" });
    showToast(`Đã trích xuất ảnh ${code} vào bảng Human Review!`);
  }

  function applyPhotoResultToDraft(code, fileName, res) {
    photoMeta[code].previewUrl = res.lcdPreviewUrl;
    photoMeta[code].originalUrl = res.originalUrl || res.lcdPreviewUrl;
    photoMeta[code].tsPreviewUrl = res.tsPreviewUrl || "";
    photoMeta[code].fileName = fileName;

    if (res.capturedAt) {
      reviewState.drafts[code].capturedAt = res.capturedAt;
    }

    const cleanReading = res.reading
      ? String(res.reading).replace(/^\.+|\.+$/g, "").replace(/\.{2,}/g, ".").trim()
      : "";

    if (cleanReading && parseNum(cleanReading) !== null) {
      reviewState.drafts[code].val = cleanReading;
      if (res.source === "ai") {
        reviewState.drafts[code].statusText = "OCR AI – Chờ kỹ sư xác nhận";
        reviewState.drafts[code].statusType = "auto";
        photoMeta[code].statusText = "Chờ xác nhận (OCR AI)";
        photoMeta[code].statusType = "auto";
      } else {
        reviewState.drafts[code].statusText = "Trích xuất cục bộ – Đối chiếu ảnh";
        reviewState.drafts[code].statusType = "warn";
        photoMeta[code].statusText = "Chờ xác nhận (Human Review)";
        photoMeta[code].statusType = "warn";
      }
    } else {
      reviewState.drafts[code].statusText = "Đã cắt LCD – Nhập số từ ảnh";
      reviewState.drafts[code].statusType = "warn";
      photoMeta[code].statusText = "Chờ nhập & xác nhận";
      photoMeta[code].statusType = "warn";
    }
  }

  function renderHumanReviewCrossCheck() {
    const draftMap = {};
    for (const meta of OBIS_META) {
      draftMap[meta.code] = parseNum(reviewState.drafts[meta.code].val);
    }
    const cc = computeCrossCheck(draftMap);
    if (!cc.ready) {
      el.reviewCrossCheckBox.className = "review-crosscheck-box";
      el.reviewCrossCheckText.textContent = "Chưa đủ 4 chỉ số nháp để kiểm tra chéo.";
      return;
    }

    if (cc.isValid) {
      el.reviewCrossCheckBox.className = "review-crosscheck-box is-ok";
      el.reviewCrossCheckText.innerHTML = `Tổng T1+T2+T3 = <strong>${fmtNum(cc.sumSub)}</strong> vs 1.8.0 = <strong>${fmtNum(cc.v0)}</strong> (lệch ${fmtNum(cc.diffAbs)}) <span class="badge badge-ok">✓ Hợp lệ (${cc.diffPct.toFixed(3)}% ≤ 1%)</span>`;
    } else {
      el.reviewCrossCheckBox.className = "review-crosscheck-box is-danger";
      el.reviewCrossCheckText.innerHTML = `Tổng T1+T2+T3 = <strong>${fmtNum(cc.sumSub)}</strong> vs 1.8.0 = <strong>${fmtNum(cc.v0)}</strong> (lệch ${fmtNum(cc.diffAbs)}) <span class="badge badge-danger">🚨 CẢNH BÁO ĐỎ (${cc.diffPct.toFixed(2)}% &gt; 1%) – Kiểm tra lại ảnh!</span>`;
    }
  }

  function renderHumanReview() {
    el.humanReviewSection.hidden = !reviewState.isOpen;
    if (!reviewState.isOpen) return;

    el.humanReviewSection.classList.toggle("confirmed", reviewState.confirmed);
    if (reviewState.confirmed) {
      el.reviewStatusBadge.className = "badge badge-ok";
      el.reviewStatusBadge.textContent = `✅ Đã xác nhận (${reviewState.confirmedAt})`;
    } else {
      el.reviewStatusBadge.className = "badge badge-warn";
      el.reviewStatusBadge.textContent = "⏳ Chờ kỹ sư xác nhận";
    }

    el.reviewTableBody.innerHTML = OBIS_META.map((meta) => {
      const pm = photoMeta[meta.code];
      const dr = reviewState.drafts[meta.code];
      const badgeCls =
        dr.statusType === "verified"
          ? "badge-ok"
          : dr.statusType === "auto"
          ? "badge-neutral"
          : dr.statusType === "warn"
          ? "badge-warn"
          : "badge-neutral";

      return `
        <tr>
          <td><code>${meta.code}</code></td>
          <td><strong>${meta.name}</strong> <span class="hint-inline">(${meta.shortLabel})</span></td>
          <td>
            ${
              pm.previewUrl
                ? `<div class="review-thumb-wrap">
                    <div class="review-thumb-row">
                      <img src="${pm.previewUrl}" class="review-thumb review-zoom-lcd" data-obis="${meta.code}" title="Nhấn phóng to LCD" alt="LCD ${meta.code}" />
                      <button type="button" class="btn btn-secondary btn-sm review-zoom-orig" data-obis="${meta.code}">🔍 Ảnh gốc</button>
                    </div>
                    ${
                      pm.tsPreviewUrl
                        ? `<img src="${pm.tsPreviewUrl}" class="review-ts-thumb review-zoom-orig" data-obis="${meta.code}" title="Góc ngày giờ trên ảnh (nhấn xem ảnh gốc)" alt="Ngày giờ ${meta.code}" />`
                        : ""
                    }
                  </div>`
                : `<span class="hint-inline">Chưa có ảnh</span>`
            }
          </td>
          <td>
            <input
              type="number"
              step="any"
              class="review-draft-input"
              data-obis="${meta.code}"
              value="${escapeHtml(dr.val)}"
              placeholder="Nhập chỉ số ${meta.code}"
            />
          </td>
          <td>
            <input
              type="datetime-local"
              step="1"
              class="review-ts-input"
              data-obis="${meta.code}"
              value="${escapeHtml(dr.capturedAt || "")}"
              aria-label="Ngày giờ chụp ${meta.code}"
            />
          </td>
          <td><span class="badge ${badgeCls}">${escapeHtml(dr.statusText)}</span></td>
        </tr>
      `;
    }).join("");

    document.querySelectorAll(".review-draft-input").forEach((inp) => {
      inp.addEventListener("input", (e) => {
        const code = e.target.dataset.obis;
        reviewState.drafts[code].val = e.target.value;
        reviewState.drafts[code].statusText = "Đã chỉnh tay – Chờ xác nhận";
        reviewState.drafts[code].statusType = "verified";
        reviewState.confirmed = false;
        el.humanReviewSection.classList.remove("confirmed");
        el.reviewStatusBadge.className = "badge badge-warn";
        el.reviewStatusBadge.textContent = "⏳ Chờ kỹ sư xác nhận";
        renderHumanReviewCrossCheck();
      });
    });

    document.querySelectorAll(".review-ts-input").forEach((inp) => {
      inp.addEventListener("change", (e) => {
        const code = e.target.dataset.obis;
        reviewState.drafts[code].capturedAt = e.target.value;
        reviewState.confirmed = false;
        el.humanReviewSection.classList.remove("confirmed");
        el.reviewStatusBadge.className = "badge badge-warn";
        el.reviewStatusBadge.textContent = "⏳ Chờ kỹ sư xác nhận";
      });
    });

    document.querySelectorAll(".review-zoom-lcd").forEach((imgEl) => {
      imgEl.addEventListener("click", (e) => {
        const code = e.target.dataset.obis;
        const pm = photoMeta[code];
        if (!pm?.previewUrl) return;
        el.lcdModalTitle.textContent = `Màn hình LCD công tơ – Mã ${code} (${pm.fileName || "ảnh đã tải"})`;
        el.lcdModalImg.src = pm.previewUrl;
        el.lcdModal.hidden = false;
      });
    });

    document.querySelectorAll(".review-zoom-orig").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        const code = e.target.dataset.obis;
        const pm = photoMeta[code];
        const src = pm?.originalUrl || pm?.previewUrl;
        if (!src) return;
        el.lcdModalTitle.textContent = `Ảnh chụp gốc công tơ – Mã ${code} (${pm.fileName || "ảnh đã tải"})`;
        el.lcdModalImg.src = src;
        el.lcdModal.hidden = false;
      });
    });

    renderHumanReviewCrossCheck();
  }

  // --- Rendering ---
  function renderObisCards() {
    const metrics = computeDashboardMetrics();
    el.obisCardsContainer.innerHTML = OBIS_META.map((meta) => {
      const r = state.readings[meta.code];
      const pm = photoMeta[meta.code];
      const rowMetric = metrics.rows[meta.code];
      const hasErr = rowMetric.negativeReading || rowMetric.deltaAlert;

      const badgeClass =
        pm.statusType === "verified"
          ? "verified"
          : pm.statusType === "auto"
          ? "auto"
          : pm.statusType === "warn"
          ? "warn"
          : "";

      return `
        <article class="obis-card ${hasErr ? "has-error" : ""}" data-obis="${meta.code}">
          <div class="obis-card-head">
            <div class="obis-tag">
              <span class="obis-dot" style="background:${meta.color}"></span>
              <span>${meta.code} · ${meta.name}</span>
            </div>
            <span class="obis-sublabel">${meta.shortLabel}</span>
          </div>

          <div class="lcd-preview-box">
            ${
              pm.previewUrl
                ? `<img src="${pm.previewUrl}" class="lcd-zoom-trigger" data-obis="${meta.code}" title="Nhấn để phóng to màn hình LCD ${meta.code}" alt="Màn hình LCD ${meta.code}" />`
                : `<div class="lcd-placeholder">Chưa có ảnh công tơ ${meta.code}<br/>(Có thể tải ảnh hoặc nhập tay bên dưới)</div>`
            }
          </div>

          <div class="ocr-status-row">
            <span class="ocr-badge ${badgeClass}">${escapeHtml(pm.statusText)}</span>
            <label class="slot-upload-btn">
              📷 Chọn ảnh ${meta.code}
              <input type="file" accept="image/*" class="slot-file-input" data-obis="${meta.code}" hidden />
            </label>
          </div>

          <div class="obis-inputs-stack">
            <div class="mini-field">
              <label for="new_${meta.code}">Chỉ số mới (kWh mặt số)</label>
              <input
                type="number"
                step="any"
                id="new_${meta.code}"
                class="obis-input"
                data-obis="${meta.code}"
                data-field="newVal"
                value="${escapeHtml(r.newVal)}"
                placeholder="VD: 836181"
              />
            </div>

            <div class="mini-field">
              <label for="old_${meta.code}">Chỉ số cũ (đầu kỳ)</label>
              <input
                type="number"
                step="any"
                id="old_${meta.code}"
                class="obis-input"
                data-obis="${meta.code}"
                data-field="oldVal"
                value="${escapeHtml(r.oldVal)}"
                placeholder="VD: 835800"
              />
            </div>

            <div class="mini-field full-span">
              <label for="prev_${meta.code}">Sản lượng kỳ trước (kWh đã nhân HSN)</label>
              <input
                type="number"
                step="any"
                id="prev_${meta.code}"
                class="obis-input"
                data-obis="${meta.code}"
                data-field="prevKwh"
                value="${escapeHtml(r.prevKwh)}"
                placeholder="VD: 480000"
              />
            </div>

            <div class="mini-field full-span">
              <label for="ts_${meta.code}">Ngày giờ chụp ảnh</label>
              <input
                type="datetime-local"
                step="1"
                id="ts_${meta.code}"
                class="obis-input"
                data-obis="${meta.code}"
                data-field="capturedAt"
                value="${escapeHtml(r.capturedAt || "")}"
              />
            </div>
          </div>
        </article>
      `;
    }).join("");

    // Attach listeners to newly rendered inputs
    document.querySelectorAll(".obis-input").forEach((inp) => {
      inp.addEventListener("input", (e) => {
        const { obis, field } = e.target.dataset;
        state.readings[obis][field] = e.target.value;
        if (field === "newVal" && photoMeta[obis].previewUrl) {
          photoMeta[obis].statusText = "Đã xác nhận / chỉnh tay";
          photoMeta[obis].statusType = "verified";
        }
        saveState();
        renderCalculatedViews();
      });
    });

    document.querySelectorAll(".slot-file-input").forEach((inp) => {
      inp.addEventListener("change", (e) => {
        const code = e.target.dataset.obis;
        if (e.target.files && e.target.files[0]) {
          handleSingleSlotFile(code, e.target.files[0]);
        }
      });
    });

    document.querySelectorAll(".lcd-zoom-trigger").forEach((imgEl) => {
      imgEl.addEventListener("click", (e) => {
        const code = e.target.dataset.obis;
        const pm = photoMeta[code];
        if (!pm?.previewUrl) return;
        el.lcdModalTitle.textContent = `Màn hình LCD công tơ – Mã ${code} (${pm.fileName || "ảnh đã tải"})`;
        el.lcdModalImg.src = pm.previewUrl;
        el.lcdModal.hidden = false;
      });
    });
  }

  function renderKpisAndAlerts(metrics) {
    const r0 = metrics.rows["1.8.0"];
    const r2 = metrics.rows["1.8.2"];

    // KPI Total
    el.kpiTotalKwh.textContent = r0.curKwh !== null ? `${fmtKwh(r0.curKwh)} kWh` : "-- kWh";
    el.kpiTotalDelta.textContent =
      r0.deltaPct !== null
        ? `So với kỳ trước: ${fmtPct(r0.deltaPct)} (${fmtKwh(r0.prevKwh)} kWh)`
        : "Chưa đủ dữ liệu kỳ trước";
    el.kpiTotalCard.className = `kpi-card ${r0.deltaAlert || r0.negativeReading ? "status-danger" : r0.curKwh !== null ? "status-ok" : ""}`;

    // KPI Peak
    el.kpiPeakKwh.textContent = r2.curKwh !== null ? `${fmtKwh(r2.curKwh)} kWh` : "-- kWh";
    el.kpiPeakDelta.textContent =
      r2.deltaPct !== null
        ? `So với kỳ trước: ${fmtPct(r2.deltaPct)} (${fmtKwh(r2.prevKwh)} kWh)`
        : "Chưa đủ dữ liệu kỳ trước";
    el.kpiPeakCard.className = `kpi-card ${r2.deltaAlert || r2.negativeReading ? "status-danger" : r2.curKwh !== null ? "status-ok" : ""}`;

    // KPI Cross-check
    if (metrics.crossNew.ready) {
      el.kpiCrossDiff.textContent = `${metrics.crossNew.diffPct.toFixed(3)}%`;
      el.kpiCrossStatus.textContent = metrics.crossNew.isValid
        ? `Hợp lệ (≤ 1%) · Lệch ${fmtNum(metrics.crossNew.diffAbs)}`
        : `Cảnh báo đỏ (> 1%) · Lệch ${fmtNum(metrics.crossNew.diffAbs)}`;
      el.kpiCrossCard.className = `kpi-card ${metrics.crossNew.isValid ? "status-ok" : "status-danger"}`;
    } else {
      el.kpiCrossDiff.textContent = "--%";
      el.kpiCrossStatus.textContent = "Chờ nhập đủ 4 mã OBIS mới";
      el.kpiCrossCard.className = "kpi-card";
    }

    // KPI Overall Alert
    const dangerCount = metrics.alerts.filter((a) => a.type === "danger").length;
    if (dangerCount > 0) {
      el.kpiAlertTitle.textContent = `${dangerCount} CẢNH BÁO ĐỎ`;
      el.kpiAlertCard.className = "kpi-card status-danger";
    } else if (r0.curKwh !== null) {
      el.kpiAlertTitle.textContent = "BÌNH THƯỜNG";
      el.kpiAlertCard.className = "kpi-card status-ok";
    } else {
      el.kpiAlertTitle.textContent = "CHỜ SỐ LIỆU";
      el.kpiAlertCard.className = "kpi-card";
    }

    // Alert Banners
    if (metrics.alerts.length === 0) {
      if (metrics.crossNew.ready && r0.curKwh !== null) {
        el.alertBanners.innerHTML = `
          <div class="alert-banner ok">
            <span>✅</span>
            <div>
              <strong>Kiểm tra chéo &amp; Biến động đều đạt chuẩn:</strong>
              Sai số T1+T2+T3 so với 1.8.0 là <strong>${metrics.crossNew.diffPct.toFixed(3)}%</strong> (≤ 1%), biến động 1.8.0 (${fmtPct(r0.deltaPct)}) và 1.8.2 (${fmtPct(r2.deltaPct)}) nằm trong ngưỡng ±10%.
            </div>
          </div>
        `;
      } else {
        el.alertBanners.innerHTML = "";
      }
    } else {
      el.alertBanners.innerHTML = metrics.alerts
        .map(
          (a) => `
          <div class="alert-banner ${a.type}">
            <span>${a.type === "danger" ? "🚨" : "⚠️"}</span>
            <div>
              <strong>${escapeHtml(a.title)}</strong><br/>
              <span>${escapeHtml(a.detail)}</span>
            </div>
          </div>
        `
        )
        .join("");
    }
  }

  function renderTable(metrics) {
    el.comparisonTableBody.innerHTML = OBIS_META.map((meta) => {
      const row = metrics.rows[meta.code];
      const deltaClass =
        row.deltaPct === null
          ? ""
          : row.deltaPct > 0
          ? "delta-pos"
          : row.deltaPct < 0
          ? "delta-neg"
          : "delta-normal";

      let statusHtml = `<span class="badge badge-neutral">Chờ số liệu</span>`;
      if (row.negativeReading) {
        statusHtml = `<span class="badge badge-danger">🚨 Lỗi chỉ số âm</span>`;
      } else if (row.deltaAlert) {
        statusHtml = `<span class="badge badge-danger">🚨 Cảnh báo vượt ±10%</span>`;
      } else if (row.curKwh !== null && row.deltaPct !== null) {
        statusHtml = `<span class="badge badge-ok">✓ Bình thường</span>`;
      } else if (row.curKwh !== null) {
        statusHtml = `<span class="badge badge-ok">✓ Đã tính sản lượng</span>`;
      }

      return `
        <tr class="${meta.isTotal ? "row-total" : ""} ${row.deltaAlert || row.negativeReading ? "row-alert" : ""}">
          <td><code>${meta.code}</code></td>
          <td>${meta.name} <span class="hint-inline">(${meta.shortLabel})</span></td>
          <td class="num">${fmtNum(row.oldVal)}</td>
          <td class="num">${fmtNum(row.newVal)}</td>
          <td class="num">${fmtNum(row.meterDiff)}</td>
          <td class="num"><strong>${fmtKwh(row.curKwh)}</strong></td>
          <td class="num">${fmtKwh(row.prevKwh)}</td>
          <td class="num ${deltaClass}">${fmtPct(row.deltaPct)}</td>
          <td>${statusHtml}</td>
        </tr>
      `;
    }).join("");

    // Cross-check bar
    if (metrics.crossNew.ready) {
      const cn = metrics.crossNew;
      const badge = cn.isValid
        ? `<span class="badge badge-ok">Hợp lệ (${cn.diffPct.toFixed(3)}% ≤ 1%)</span>`
        : `<span class="badge badge-danger">CẢNH BÁO ĐỎ (${cn.diffPct.toFixed(2)}% &gt; 1%)</span>`;
      el.ccNewFormula.innerHTML = `${fmtNum(cn.sumSub)} vs ${fmtNum(cn.v0)} (lệch ${fmtNum(cn.diffAbs)}) ${badge}`;
    } else {
      el.ccNewFormula.textContent = "Chưa nhập đủ 4 mã OBIS mới";
    }

    if (metrics.crossOld.ready) {
      const co = metrics.crossOld;
      const badge = co.isValid
        ? `<span class="badge badge-ok">Hợp lệ (${co.diffPct.toFixed(3)}% ≤ 1%)</span>`
        : `<span class="badge badge-warn">Lệch ${co.diffPct.toFixed(2)}% (&gt; 1%)</span>`;
      el.ccOldFormula.innerHTML = `${fmtNum(co.sumSub)} vs ${fmtNum(co.v0)} (lệch ${fmtNum(co.diffAbs)}) ${badge}`;
    } else {
      el.ccOldFormula.textContent = "Chưa nhập đủ 4 mã OBIS cũ";
    }
  }

  function renderDonutChart(metrics) {
    const items = [
      { code: "1.8.1", label: "Giờ bình thường (T1)", color: "#2563eb", kwh: metrics.rows["1.8.1"].curKwh },
      { code: "1.8.2", label: "Giờ cao điểm (T2)", color: "#dc2626", kwh: metrics.rows["1.8.2"].curKwh },
      { code: "1.8.3", label: "Giờ thấp điểm (T3)", color: "#059669", kwh: metrics.rows["1.8.3"].curKwh },
    ];

    const valid = items.every((i) => i.kwh !== null && i.kwh >= 0);
    const total = valid ? items.reduce((acc, i) => acc + i.kwh, 0) : 0;

    if (!valid || total <= 0) {
      el.donutChartContainer.innerHTML = `<div class="lcd-placeholder" style="color:#64748b">Nhập chỉ số cũ &amp; mới hợp lệ để hiển thị biểu đồ tỷ trọng.</div>`;
      el.donutLegend.innerHTML = "";
      return;
    }

    const size = 210;
    const cx = size / 2;
    const cy = size / 2;
    const r = 74;
    const strokeW = 30;
    const circumference = 2 * Math.PI * r;

    let offset = 0;
    const arcs = items.map((item) => {
      const frac = item.kwh / total;
      const len = frac * circumference;
      const arc = `<circle
        cx="${cx}" cy="${cy}" r="${r}"
        fill="transparent"
        stroke="${item.color}"
        stroke-width="${strokeW}"
        stroke-dasharray="${len} ${circumference - len}"
        stroke-dashoffset="${-offset}"
        transform="rotate(-90 ${cx} ${cy})"
      ><title>${item.label}: ${fmtKwh(item.kwh)} kWh (${(frac * 100).toFixed(1)}%)</title></circle>`;
      offset += len;
      return arc;
    });

    el.donutChartContainer.innerHTML = `
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="Biểu đồ tròn tỷ trọng giờ Bình thường, Cao điểm, Thấp điểm">
        ${arcs.join("")}
        <text x="${cx}" y="${cy - 6}" text-anchor="middle" font-size="11" fill="#64748b" font-weight="600">Tổng T1+T2+T3</text>
        <text x="${cx}" y="${cy + 14}" text-anchor="middle" font-size="15" fill="#0f172a" font-weight="800">${fmtKwh(total)}</text>
        <text x="${cx}" y="${cy + 29}" text-anchor="middle" font-size="10" fill="#64748b">kWh</text>
      </svg>
    `;

    el.donutLegend.innerHTML = items
      .map((item) => {
        const pct = (item.kwh / total) * 100;
        return `
          <div class="legend-item">
            <div class="legend-left">
              <span class="legend-swatch" style="background:${item.color}"></span>
              <span>${item.label}</span>
            </div>
            <div class="legend-right">
              <div class="legend-pct">${pct.toFixed(1)}%</div>
              <div class="legend-kwh">${fmtKwh(item.kwh)} kWh</div>
            </div>
          </div>
        `;
      })
      .join("");
  }

  function renderBarChart(metrics) {
    const groups = OBIS_META.map((m) => {
      const r = metrics.rows[m.code];
      return {
        code: m.code,
        label: m.shortLabel,
        cur: r.curKwh !== null && r.curKwh > 0 ? r.curKwh : 0,
        prev: r.prevKwh !== null && r.prevKwh > 0 ? r.prevKwh : 0,
        alert: r.deltaAlert,
        deltaPct: r.deltaPct,
      };
    });

    const maxVal = Math.max(...groups.flatMap((g) => [g.cur, g.prev]), 0);
    if (maxVal <= 0) {
      el.barChartContainer.innerHTML = `<div class="lcd-placeholder" style="color:#64748b">Chưa có dữ liệu sản lượng để vẽ biểu đồ cột so sánh.</div>`;
      return;
    }

    const svgW = 540;
    const svgH = 240;
    const padL = 56;
    const padR = 16;
    const padT = 24;
    const padB = 42;
    const plotW = svgW - padL - padR;
    const plotH = svgH - padT - padB;

    const gridLines = [0, 0.25, 0.5, 0.75, 1].map((t) => {
      const y = padT + plotH * (1 - t);
      const val = maxVal * t;
      const label = val >= 1000 ? `${(val / 1000).toFixed(0)}k` : fmtKwh(val);
      return `
        <line x1="${padL}" y1="${y}" x2="${svgW - padR}" y2="${y}" stroke="#e2e8f0" stroke-dasharray="3 3" />
        <text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="10" fill="#64748b">${label}</text>
      `;
    });

    const groupW = plotW / groups.length;
    const barW = Math.min(34, groupW * 0.28);
    const gap = 6;

    const bars = groups.map((g, idx) => {
      const cx = padL + groupW * idx + groupW / 2;
      const hPrev = (g.prev / maxVal) * plotH;
      const hCur = (g.cur / maxVal) * plotH;
      const xPrev = cx - barW - gap / 2;
      const yPrev = padT + plotH - hPrev;
      const xCur = cx + gap / 2;
      const yCur = padT + plotH - hCur;
      const curColor = g.alert ? "#dc2626" : "#0f766e";
      const deltaLabel = g.deltaPct !== null ? fmtPct(g.deltaPct) : "";

      return `
        <g>
          <rect x="${xPrev}" y="${yPrev}" width="${barW}" height="${hPrev}" rx="4" fill="#94a3b8">
            <title>${g.code} Kỳ trước: ${fmtKwh(g.prev)} kWh</title>
          </rect>
          <rect x="${xCur}" y="${yCur}" width="${barW}" height="${hCur}" rx="4" fill="${curColor}">
            <title>${g.code} Kỳ này: ${fmtKwh(g.cur)} kWh (${deltaLabel})</title>
          </rect>
          ${
            deltaLabel
              ? `<text x="${xCur + barW / 2}" y="${Math.max(12, yCur - 5)}" text-anchor="middle" font-size="10" font-weight="700" fill="${
                  g.alert ? "#b91c1c" : "#0f172a"
                }">${deltaLabel}</text>`
              : ""
          }
          <text x="${cx}" y="${svgH - 20}" text-anchor="middle" font-size="11" font-weight="700" fill="#0f172a">${g.code}</text>
          <text x="${cx}" y="${svgH - 7}" text-anchor="middle" font-size="10" fill="#64748b">${g.label}</text>
        </g>
      `;
    });

    el.barChartContainer.innerHTML = `
      <svg viewBox="0 0 ${svgW} ${svgH}" width="100%" height="240" role="img" aria-label="Biểu đồ cột so sánh sản lượng kỳ này và kỳ trước">
        ${gridLines.join("")}
        <line x1="${padL}" y1="${padT + plotH}" x2="${svgW - padR}" y2="${padT + plotH}" stroke="#cbd5e1" />
        ${bars.join("")}
        <g transform="translate(${padL}, 6)">
          <rect x="0" y="0" width="10" height="10" rx="2" fill="#94a3b8" />
          <text x="14" y="9" font-size="10" fill="#475569">Kỳ trước</text>
          <rect x="78" y="0" width="10" height="10" rx="2" fill="#0f766e" />
          <text x="92" y="9" font-size="10" fill="#475569">Kỳ này (Bình thường)</text>
          <rect x="210" y="0" width="10" height="10" rx="2" fill="#dc2626" />
          <text x="224" y="9" font-size="10" fill="#b91c1c">Vượt ngưỡng ±10% (1.8.0 / 1.8.2)</text>
        </g>
      </svg>
    `;
  }

  function buildQuickReportText(metrics) {
    const r0 = metrics.rows["1.8.0"];
    const r1 = metrics.rows["1.8.1"];
    const r2 = metrics.rows["1.8.2"];
    const r3 = metrics.rows["1.8.3"];

    const ccStr = metrics.crossNew.ready
      ? metrics.crossNew.isValid
        ? `HỢP LỆ (lệch ${metrics.crossNew.diffPct.toFixed(3)}% ≤ 1%)`
        : `CẢNH BÁO ĐỎ (lệch ${metrics.crossNew.diffPct.toFixed(2)}% > 1% - Nghi ngờ đọc sai ảnh)`
      : "Chưa đủ 4 chỉ số mới";

    const shareLine =
      metrics.shares["1.8.1"] !== null
        ? `Bình thường ${metrics.shares["1.8.1"].toFixed(1)}% | Cao điểm ${metrics.shares["1.8.2"].toFixed(1)}% | Thấp điểm ${metrics.shares["1.8.3"].toFixed(1)}%`
        : "--";

    const warnLines =
      metrics.alerts.length > 0
        ? metrics.alerts.map((a) => `- [CẢNH BÁO] ${a.title}`).join("\n")
        : "- Không có cảnh báo bất thường (Kiểm tra chéo ≤ 1%; biến động 1.8.0 và 1.8.2 trong ngưỡng ±10%).";

    const dtLabel = formatDateTimeDisplay(state.recordDateTime);
    const tsTag = (code) => {
      const c = state.readings[code]?.capturedAt;
      return c ? ` (${formatDateTimeDisplay(c)})` : "";
    };

    return [
      `Kính gửi: Trưởng phòng Kỹ thuật`,
      `BÁO CÁO TIÊU THỤ ĐIỆN NHÀ MÁY BC – ${state.periodLabel || "Kỳ hiện tại"}`,
      `Ngày giờ ghi nhận: ${dtLabel}`,
      `Công tơ tổng: Hữu Hồng HHM-38GT | No. 20407511 | Hệ số nhân (HSN): ${metrics.hsn}`,
      `Đối chiếu với: ${state.prevPeriodLabel || "Kỳ trước"}`,
      ``,
      `1. SẢN LƯỢNG TIÊU THỤ & BIẾN ĐỘNG:`,
      `- Tổng điện năng (1.8.0)${tsTag("1.8.0")}: ${fmtKwh(r0.curKwh)} kWh | Kỳ trước: ${fmtKwh(r0.prevKwh)} kWh | Biến động: ${fmtPct(r0.deltaPct)}`,
      `- Giờ bình thường (1.8.1)${tsTag("1.8.1")}: ${fmtKwh(r1.curKwh)} kWh | Kỳ trước: ${fmtKwh(r1.prevKwh)} kWh | Biến động: ${fmtPct(r1.deltaPct)}`,
      `- Giờ cao điểm   (1.8.2)${tsTag("1.8.2")}: ${fmtKwh(r2.curKwh)} kWh | Kỳ trước: ${fmtKwh(r2.prevKwh)} kWh | Biến động: ${fmtPct(r2.deltaPct)}`,
      `- Giờ thấp điểm  (1.8.3)${tsTag("1.8.3")}: ${fmtKwh(r3.curKwh)} kWh | Kỳ trước: ${fmtKwh(r3.prevKwh)} kWh | Biến động: ${fmtPct(r3.deltaPct)}`,
      ``,
      `2. TỶ TRỌNG KHUNG GIỜ: ${shareLine}`,
      `3. KIỂM TRA CHÉO OBIS (T1+T2+T3 vs 1.8.0): ${ccStr}`,
      `4. ĐÁNH GIÁ & CẢNH BÁO:`,
      warnLines,
    ].join("\n");
  }

  function renderHistory() {
    const history = loadHistory();
    if (!history.length) {
      el.historyList.innerHTML = `<div class="history-empty">Chưa có kỳ nào được lưu. Bấm <strong>"Chốt &amp; Lưu kỳ này"</strong> để lưu lại làm dữ liệu đối chiếu cho kỳ sau.</div>`;
      return;
    }

    el.historyList.innerHTML = history
      .map(
        (item, idx) => `
        <div class="history-item">
          <div>
            <strong>${escapeHtml(item.periodLabel)}</strong><br/>
            <span class="hint-inline">1.8.0: ${fmtNum(parseNum(item.newReadings["1.8.0"]))} · Tổng: ${fmtKwh(item.totalKwh)} kWh (HSN ${item.hsn})</span>
          </div>
          <button type="button" class="btn btn-secondary btn-sm btn-use-history" data-idx="${idx}">
            Nạp làm kỳ trước
          </button>
        </div>
      `
      )
      .join("");

    document.querySelectorAll(".btn-use-history").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        const idx = Number(e.target.dataset.idx);
        const hist = loadHistory();
        const item = hist[idx];
        if (!item) return;

        state.prevPeriodLabel = item.periodLabel;
        el.prevPeriodLabel.value = item.periodLabel;
        for (const meta of OBIS_META) {
          state.readings[meta.code].oldVal = item.newReadings[meta.code] || "";
          state.readings[meta.code].prevKwh = item.kwhByObis[meta.code] !== null ? String(Math.round(item.kwhByObis[meta.code] * 100) / 100) : "";
        }
        saveState();
        renderAll();
        showToast(`Đã nạp "${item.periodLabel}" làm kỳ trước!`);
      });
    });
  }

  function syncHsnPills() {
    const val = String(state.hsn);
    el.pillBtns.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.hsn === val);
    });
  }

  function renderCalculatedViews() {
    const metrics = computeDashboardMetrics();
    renderKpisAndAlerts(metrics);
    renderTable(metrics);
    renderDonutChart(metrics);
    renderBarChart(metrics);
    el.reportPreview.value = buildQuickReportText(metrics);
  }

  function formatDateTimeDisplay(isoStr) {
    if (!isoStr) return new Date().toLocaleString("vi-VN");
    const m = String(isoStr).match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?/);
    if (m) {
      const [, yyyy, mm, dd, hh, min, sec] = m;
      if (hh !== undefined) {
        return `${dd}/${mm}/${yyyy} ${hh}:${min}:${sec || "00"}`;
      }
      return `${dd}/${mm}/${yyyy}`;
    }
    return isoStr;
  }

  function csvCell(val) {
    const s = val === null || val === undefined ? "" : String(val);
    if (/[",\n\r]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  }

  function exportCsvReport() {
    const metrics = computeDashboardMetrics();
    const defaultDtLabel = formatDateTimeDisplay(state.recordDateTime);
    const headers = [
      "Ngày giờ ghi nhận",
      "Mã OBIS",
      "Tên khung giờ",
      "Chỉ số cũ",
      "Chỉ số mới",
      "Hệ số nhân (HSN)",
      "Sản lượng kWh kỳ này",
      "Sản lượng kỳ trước",
      "% Biến động",
      "Trạng thái cảnh báo (>10%)",
    ];

    const rowsCsv = OBIS_META.map((meta) => {
      const r = metrics.rows[meta.code];
      const rowCaptured = state.readings[meta.code]?.capturedAt;
      const dtLabel = rowCaptured ? formatDateTimeDisplay(rowCaptured) : defaultDtLabel;

      let alertLabel = "Chưa đủ dữ liệu";
      if (r.negativeReading) {
        alertLabel = "Lỗi chỉ số âm";
      } else if (r.deltaAlert) {
        alertLabel = "CẢNH BÁO ĐỎ (>10%)";
      } else if (r.deltaPct !== null && Math.abs(r.deltaPct) > 10) {
        alertLabel = "Theo dõi (>10%)";
      } else if (r.curKwh !== null) {
        alertLabel = "Bình thường";
      }

      const fmtCsvVal = (v) => (v === null ? "" : Number.isInteger(v) ? String(v) : v.toFixed(2));
      return [
        dtLabel,
        meta.code,
        meta.csvName,
        fmtCsvVal(r.oldVal),
        fmtCsvVal(r.newVal),
        metrics.hsn,
        fmtCsvVal(r.curKwh),
        fmtCsvVal(r.prevKwh),
        r.deltaPct !== null ? `${r.deltaPct.toFixed(2)}%` : "",
        alertLabel,
      ]
        .map(csvCell)
        .join(",");
    });

    const csvContent = "\uFEFF" + [headers.map(csvCell).join(","), ...rowsCsv].join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);

    const safeDate = (state.recordDateTime || new Date().toISOString().slice(0, 10)).slice(0, 10).replace(/[^0-9-]/g, "");
    const a = document.createElement("a");
    a.href = url;
    a.download = `Bao_cao_dien_Nha_may_BC_HHM38GT_${safeDate}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast("📊 Đã xuất file Excel/CSV kèm ngày giờ chuẩn UTF-8!");
  }

  function renderAll() {
    el.recordDateTime.value = state.recordDateTime || "2026-12-14T22:42:12";
    el.periodLabel.value = state.periodLabel;
    el.prevPeriodLabel.value = state.prevPeriodLabel;
    el.hsnInput.value = state.hsn;
    syncHsnPills();
    renderObisCards();
    renderHumanReview();
    renderCalculatedViews();
    renderHistory();
  }

  // --- Event Bindings ---
  function initEvents() {
    el.recordDateTime.addEventListener("change", () => {
      state.recordDateTime = el.recordDateTime.value;
      saveState();
      renderCalculatedViews();
    });

    el.periodLabel.addEventListener("input", () => {
      state.periodLabel = el.periodLabel.value;
      saveState();
      renderCalculatedViews();
    });

    el.prevPeriodLabel.addEventListener("input", () => {
      state.prevPeriodLabel = el.prevPeriodLabel.value;
      saveState();
      renderCalculatedViews();
    });

    el.hsnInput.addEventListener("input", () => {
      const val = parseNum(el.hsnInput.value);
      state.hsn = val !== null && val > 0 ? val : 1;
      syncHsnPills();
      saveState();
      renderCalculatedViews();
    });

    el.pillBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const hsnVal = Number(btn.dataset.hsn);
        state.hsn = hsnVal;
        el.hsnInput.value = hsnVal;
        syncHsnPills();
        saveState();
        renderCalculatedViews();
      });
    });

    // Optional Gemini Key persistence
    try {
      el.geminiKeyInput.value = localStorage.getItem(STORAGE_KEY_GEMINI) || "";
    } catch {
      // ignore
    }
    el.geminiKeyInput.addEventListener("input", () => {
      try {
        localStorage.setItem(STORAGE_KEY_GEMINI, el.geminiKeyInput.value.trim());
      } catch {
        // ignore
      }
    });
    el.btnToggleKey.addEventListener("click", () => {
      el.geminiKeyInput.type = el.geminiKeyInput.type === "password" ? "text" : "password";
    });

    // Bulk upload & drag-drop
    el.bulkPhotoInput.addEventListener("change", (e) => {
      if (e.target.files && e.target.files.length > 0) {
        handleBulkFiles(e.target.files);
        e.target.value = "";
      }
    });

    el.bulkDropzone.addEventListener("click", () => el.bulkPhotoInput.click());
    el.bulkDropzone.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        el.bulkPhotoInput.click();
      }
    });
    el.bulkDropzone.addEventListener("dragover", (e) => {
      e.preventDefault();
      el.bulkDropzone.classList.add("drag-over");
    });
    el.bulkDropzone.addEventListener("dragleave", () => {
      el.bulkDropzone.classList.remove("drag-over");
    });
    el.bulkDropzone.addEventListener("drop", (e) => {
      e.preventDefault();
      el.bulkDropzone.classList.remove("drag-over");
      if (e.dataTransfer?.files?.length) {
        handleBulkFiles(e.dataTransfer.files);
      }
    });

    // Sample, Save Period, Reset
    el.btnLoadSample.addEventListener("click", () => {
      state = structuredClone(SAMPLE_STATE);
      for (const meta of OBIS_META) {
        photoMeta[meta.code] = {
          previewUrl: "",
          originalUrl: "",
          tsPreviewUrl: "",
          statusText: "Dữ liệu mẫu 14/12/2026",
          statusType: "verified",
          fileName: "",
        };
        reviewState.drafts[meta.code] = {
          val: state.readings[meta.code].newVal,
          capturedAt: state.readings[meta.code].capturedAt,
          statusText: "Dữ liệu mẫu 14/12/2026",
          statusType: "verified",
        };
      }
      reviewState.isOpen = false;
      reviewState.confirmed = false;
      saveState();
      renderAll();
      showToast("Đã nạp dữ liệu mẫu thực tế ngày 14/12/2026!");
    });

    el.btnOpenReview.addEventListener("click", () => {
      for (const meta of OBIS_META) {
        if (!reviewState.drafts[meta.code].val) {
          reviewState.drafts[meta.code].val = state.readings[meta.code].newVal || "";
        }
        if (!reviewState.drafts[meta.code].capturedAt) {
          reviewState.drafts[meta.code].capturedAt = state.readings[meta.code].capturedAt || state.recordDateTime || "";
        }
        if (reviewState.drafts[meta.code].statusText === "Chưa trích xuất" && state.readings[meta.code].newVal) {
          reviewState.drafts[meta.code].statusText = "Từ chỉ số hiện có";
          reviewState.drafts[meta.code].statusType = "neutral";
        }
      }
      reviewState.isOpen = true;
      reviewState.confirmed = false;
      renderHumanReview();
      el.humanReviewSection.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });

    el.btnConfirmReview.addEventListener("click", () => {
      for (const meta of OBIS_META) {
        const cleanVal = String(reviewState.drafts[meta.code].val || "")
          .replace(/^\.+|\.+$/g, "")
          .replace(/\.{2,}/g, ".")
          .trim();
        if (cleanVal !== "") {
          state.readings[meta.code].newVal = cleanVal;
          reviewState.drafts[meta.code].val = cleanVal;
        }
        if (reviewState.drafts[meta.code].capturedAt) {
          state.readings[meta.code].capturedAt = reviewState.drafts[meta.code].capturedAt;
        }
        if (photoMeta[meta.code].previewUrl || cleanVal !== "") {
          photoMeta[meta.code].statusText = "Đã xác nhận (Human Review)";
          photoMeta[meta.code].statusType = "verified";
          reviewState.drafts[meta.code].statusText = "Đã xác nhận";
          reviewState.drafts[meta.code].statusType = "verified";
        }
      }
      const primaryTs = state.readings["1.8.0"].capturedAt || state.readings["1.8.1"].capturedAt;
      if (primaryTs) {
        state.recordDateTime = primaryTs;
      }
      reviewState.confirmed = true;
      reviewState.confirmedAt = new Date().toLocaleTimeString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
      saveState();
      renderAll();
      showToast("✅ Đã xác nhận chỉ số & ngày giờ, cập nhật toàn bộ báo cáo!");
    });

    el.btnCancelReview.addEventListener("click", () => {
      reviewState.isOpen = false;
      reviewState.confirmed = false;
      for (const meta of OBIS_META) {
        reviewState.drafts[meta.code] = {
          val: state.readings[meta.code].newVal || "",
          capturedAt: state.readings[meta.code].capturedAt || "",
          statusText: "Chưa trích xuất",
          statusType: "neutral",
        };
      }
      renderHumanReview();
      showToast("Đã hủy bản nháp Human Review (giữ nguyên số liệu cũ).");
    });

    el.btnSavePeriod.addEventListener("click", () => {
      const metrics = computeDashboardMetrics();
      const newReadings = {};
      const kwhByObis = {};
      for (const meta of OBIS_META) {
        newReadings[meta.code] = state.readings[meta.code].newVal;
        kwhByObis[meta.code] = metrics.rows[meta.code].curKwh;
      }
      if (!newReadings["1.8.0"]) {
        showToast("Cần nhập ít nhất chỉ số mới 1.8.0 trước khi lưu!");
        return;
      }
      const hist = loadHistory();
      hist.unshift({
        periodLabel: state.periodLabel || new Date().toLocaleDateString("vi-VN"),
        savedAt: new Date().toISOString(),
        hsn: metrics.hsn,
        totalKwh: metrics.rows["1.8.0"].curKwh,
        newReadings,
        kwhByObis,
      });
      saveHistory(hist.slice(0, 24));
      renderHistory();
      showToast("Đã lưu kỳ hiện tại vào lịch sử trình duyệt!");
    });

    el.btnResetAll.addEventListener("click", () => {
      state = createEmptyState();
      for (const meta of OBIS_META) {
        photoMeta[meta.code] = { previewUrl: "", originalUrl: "", tsPreviewUrl: "", statusText: "Chưa tải ảnh", statusType: "neutral", fileName: "" };
        reviewState.drafts[meta.code] = { val: "", capturedAt: "", statusText: "Chưa trích xuất", statusType: "neutral" };
      }
      reviewState.isOpen = false;
      reviewState.confirmed = false;
      saveState();
      renderAll();
      showToast("Đã xóa trắng dữ liệu nhập.");
    });

    el.btnClearHistory.addEventListener("click", () => {
      saveHistory([]);
      renderHistory();
      showToast("Đã xóa lịch sử các kỳ đã lưu.");
    });

    // Export Excel/CSV
    el.btnExportCsv.addEventListener("click", exportCsvReport);

    // Copy quick report
    el.btnCopyReport.addEventListener("click", async () => {
      const text = el.reportPreview.value;
      try {
        await navigator.clipboard.writeText(text);
        showToast("✅ Đã copy báo cáo nhanh vào Clipboard!");
      } catch {
        el.reportPreview.select();
        document.execCommand("copy");
        showToast("✅ Đã copy báo cáo nhanh!");
      }
    });

    // Modal close handlers
    el.btnCloseModal.addEventListener("click", () => {
      el.lcdModal.hidden = true;
    });
    el.lcdModal.addEventListener("click", (e) => {
      if (e.target === el.lcdModal) {
        el.lcdModal.hidden = true;
      }
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !el.lcdModal.hidden) {
        el.lcdModal.hidden = true;
      }
    });
  }

  initEvents();
  renderAll();
})();
