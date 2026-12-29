/* studio/public/app.js — Explainer Video Studio (Vanilla JS, Zero Dependencies) */
(function () {
  "use strict";

  const DRAFT_KEY = "explainer_studio_draft_v1";
  const state = {
    info: null,
    projects: [],
    currentProject: null,
    inputMode: "idea",
    aspect: "9:16",
    durationMode: "auto",
    duration: 30,
    jobs: [],
    hiddenJobIds: new Set(),
    expandedLogIds: new Set(),
    knownDoneIds: new Set(),
    pollTimer: null,
    deleteSlug: null,
    previewMode: "html",
    // External HTML player state (synced with mix.wav / voice.wav!)
    playing: false,
    playTime: 0,
    durationSec: 15,
    lastWallMs: 0,
    rafId: null,
    scrubbing: false,
    muted: false,
    usage: null,
    elapsedTimer: null,
  };

  const $ = (id) => document.getElementById(id);

  function fmtDurationMs(ms) {
    const totalSec = Math.max(0, Number(ms) || 0) / 1000;
    if (totalSec < 60) return `${totalSec.toFixed(1)}s`;
    const m = Math.floor(totalSec / 60);
    const s = Math.round(totalSec - m * 60);
    return `${m}p ${String(s).padStart(2, "0")}s`;
  }

  function fmtTokens(n) {
    const v = Number(n) || 0;
    if (v >= 1000000) return `${(v / 1000000).toFixed(2)}M`;
    if (v >= 1000) return `${(v / 1000).toFixed(1)}k`;
    return String(Math.round(v));
  }

  function summarizeQuotaBuckets(usage) {
    if (!usage || !usage.ok || !Array.isArray(usage.groups) || !usage.groups.length) return null;
    const all = usage.groups.flatMap((g) => g.buckets || []);
    const b5h = all.find((b) => b.window === "5h" || /5h|five/i.test(b.id + " " + b.name));
    const bWk = all.find((b) => b.window === "weekly" || /week/i.test(b.id + " " + b.name));
    return { b5h, bWk, all };
  }

  function renderQuota(usage) {
    state.usage = usage || null;
    const badge = $("quotaBadge");
    const txt = $("quotaText");
    if (!badge || !txt) return;
    const q = summarizeQuotaBuckets(usage);
    if (!q) {
      badge.className = "quota-badge";
      txt.textContent = "⚡ Hạn mức: chưa đọc được";
      badge.title = (usage && usage.error) ? `Không lấy được từ agy usage: ${usage.error}` : "Chưa có dữ liệu từ agy usage --json";
      return;
    }
    const parts = [];
    const tips = [];
    let minPct = 100;
    if (q.b5h && typeof q.b5h.remainingPct === "number") {
      parts.push(`5h: ${Math.round(q.b5h.remainingPct)}%`);
      minPct = Math.min(minPct, q.b5h.remainingPct);
      tips.push(`5 giờ còn ${q.b5h.remainingPct}%${q.b5h.resetTime ? ` (làm mới ${fmtDate(q.b5h.resetTime)})` : ""}`);
    }
    if (q.bWk && typeof q.bWk.remainingPct === "number") {
      parts.push(`Tuần: ${Math.round(q.bWk.remainingPct)}%`);
      minPct = Math.min(minPct, q.bWk.remainingPct);
      tips.push(`Tuần còn ${q.bWk.remainingPct}%${q.bWk.resetTime ? ` (làm mới ${fmtDate(q.bWk.resetTime)})` : ""}`);
    }
    if (!parts.length) {
      const first = q.all[0];
      if (first && typeof first.remainingPct === "number") {
        parts.push(`${Math.round(first.remainingPct)}%`);
        minPct = first.remainingPct;
      }
    }
    badge.className = `quota-badge ${minPct < 15 ? "low" : minPct < 40 ? "warn" : "ok"}`;
    txt.textContent = `⚡ Hạn mức còn: ${parts.join(" · ")}`;
    badge.title = `${tips.join(" | ")}\nLưu ý: AGY CLI trả % hạn mức còn lại (không trả số token tuyệt đối còn lại).`;
  }

  async function refreshQuota(force = false) {
    const btn = $("btnRefreshQuota");
    if (btn) btn.disabled = true;
    try {
      const data = await api(`/api/usage${force ? "?refresh=1" : ""}`);
      renderQuota(data.usage);
      if (force) toast("Đã cập nhật hạn mức AGY mới nhất.");
    } catch (err) {
      if (force) toast(`Không làm mới được hạn mức: ${err.message}`);
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function renderStageChips(stages) {
    if (!Array.isArray(stages) || !stages.length) return "";
    const icons = { pending: "○", running: "◐", done: "✓", skipped: "–", error: "✕", cancelled: "■" };
    return `<div class="stage-list">${stages.map((s) => {
      const st = s.status || "pending";
      let durText = "";
      if (st === "done" || st === "error" || st === "cancelled") {
        durText = s.durationMs ? ` ${fmtDurationMs(s.durationMs)}` : "";
      } else if (st === "running" && s.startedAt) {
        durText = ` ${fmtDurationMs(Date.now() - Date.parse(s.startedAt))}`;
      } else if (st === "skipped") {
        durText = " bỏ qua";
      }
      const liveAttr = st === "running" && s.startedAt ? ` data-stage-start="${escapeHtml(s.startedAt)}"` : "";
      return `<span class="stage-chip ${escapeHtml(st)}" title="${escapeHtml(s.label)}">${icons[st] || "·"} ${escapeHtml(s.label)}<span${liveAttr}>${escapeHtml(durText)}</span></span>`;
    }).join("")}</div>`;
  }

  function formatUsagePill(usage) {
    if (!usage || !usage.totalTokens) return "";
    const tip = `Đầu vào: ${(usage.inputTokens || 0).toLocaleString("vi-VN")} | Đầu ra: ${(usage.outputTokens || 0).toLocaleString("vi-VN")} | Suy luận: ${(usage.thinkingTokens || 0).toLocaleString("vi-VN")} | Cache: ${(usage.cacheReadTokens || 0).toLocaleString("vi-VN")}${usage.numTurns ? ` | ${usage.numTurns} lượt` : ""}`;
    return `<span class="metric-pill token" title="${escapeHtml(tip)}">🪙 ${(usage.totalTokens || 0).toLocaleString("vi-VN")} tokens (${fmtTokens(usage.inputTokens)} vào · ${fmtTokens(usage.outputTokens)} ra${usage.thinkingTokens ? ` · ${fmtTokens(usage.thinkingTokens)} nghĩ` : ""})</span>`;
  }

  function formatQuotaShort(quotaAfter) {
    const q = summarizeQuotaBuckets(quotaAfter);
    if (!q) return "";
    const bits = [];
    if (q.b5h && typeof q.b5h.remainingPct === "number") bits.push(`5h: ${Math.round(q.b5h.remainingPct)}%`);
    if (q.bWk && typeof q.bWk.remainingPct === "number") bits.push(`Tuần: ${Math.round(q.bWk.remainingPct)}%`);
    return bits.length ? `<span class="metric-pill quota" title="Hạn mức % còn lại sau lượt chạy này (AGY không trả số token tuyệt đối)">⚡ Còn lại: ${bits.join(" · ")}</span>` : "";
  }

  function syncElapsedTicker() {
    const anyRunning = state.jobs.some((j) => j.status === "running");
    if (anyRunning && !state.elapsedTimer) {
      state.elapsedTimer = setInterval(() => {
        const now = Date.now();
        document.querySelectorAll("[data-job-start]").forEach((el) => {
          const ms = now - Date.parse(el.dataset.jobStart);
          if (Number.isFinite(ms)) el.textContent = fmtDurationMs(ms);
        });
        document.querySelectorAll("[data-stage-start]").forEach((el) => {
          const ms = now - Date.parse(el.dataset.stageStart);
          if (Number.isFinite(ms)) el.textContent = ` ${fmtDurationMs(ms)}`;
        });
      }, 500);
    } else if (!anyRunning && state.elapsedTimer) {
      clearInterval(state.elapsedTimer);
      state.elapsedTimer = null;
    }
  }

  function toast(msg, ms = 3400) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.add("hidden"), ms);
  }

  function fmtBytes(b) {
    if (!b) return "0 KB";
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`;
    return `${(b / (1024 * 1024)).toFixed(1)} MB`;
  }

  function fmtTime(sec) {
    const s = Math.max(0, Number(sec) || 0);
    const m = Math.floor(s / 60);
    const r = (s - m * 60).toFixed(1).padStart(4, "0");
    return `${m}:${r}`;
  }

  function fmtDate(iso) {
    if (!iso) return "";
    try {
      return new Date(iso).toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
    } catch { return ""; }
  }

  function escapeHtml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  async function api(url, opts = {}) {
    const res = await fetch(url, {
      ...opts,
      headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }

  // --- Draft persistence ---
  function saveDraft() {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({
        title: $("inTitle").value,
        prompt: $("inPrompt").value,
        inputMode: state.inputMode,
        aspect: state.aspect,
        durationMode: state.durationMode,
        duration: state.duration,
        style: $("inStyle").value,
        preset: $("inPreset").value,
        voiceMode: $("inVoice").value,
        bgm: $("inBgm").value,
        model: $("inModel").value,
        subtitles: $("inSubtitles").checked,
      }));
    } catch {}
  }

  function loadDraft() {
    try {
      const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null");
      if (!d) return;
      if (d.title) $("inTitle").value = d.title;
      if (d.prompt) $("inPrompt").value = d.prompt;
      if (d.inputMode) setInputMode(d.inputMode);
      if (d.aspect) setAspect(d.aspect);
      if (d.durationMode === "fixed" && d.duration) setDuration(String(d.duration));
      if (typeof d.subtitles === "boolean") $("inSubtitles").checked = d.subtitles;
      for (const [id, key] of [["inStyle", "style"], ["inPreset", "preset"], ["inVoice", "voiceMode"], ["inBgm", "bgm"], ["inModel", "model"]]) {
        if (d[key] && Array.from($(id).options).some((o) => o.value === d[key])) $(id).value = d[key];
      }
    } catch {}
  }

  // --- Controls ---
  function switchTab(name) {
    document.querySelectorAll(".tab").forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.toggle("active", p.id === `tab-${name}`));
    if (name === "library") refreshLibrary();
  }

  function setInputMode(mode) {
    state.inputMode = mode === "script" ? "script" : "idea";
    document.querySelectorAll(".seg").forEach((b) => b.classList.toggle("active", b.dataset.inputMode === state.inputMode));
    $("lblPrompt").textContent = state.inputMode === "script" ? "Kịch bản của bạn" : "Ý tưởng của bạn";
    $("inPrompt").placeholder = state.inputMode === "script"
      ? "Dán từng cảnh / lời thoại bạn muốn video dựng theo..."
      : "Ví dụ: Hai học sinh đi dạo dưới sân trường giờ ra chơi, bạn nam chia quả táo đỏ cho bạn nữ và rủ ra ghế đá ôn bài...";
  }

  function setAspect(aspect) {
    state.aspect = aspect === "16:9" ? "16:9" : "9:16";
    document.querySelectorAll(".choice-card").forEach((b) => b.classList.toggle("active", b.dataset.aspect === state.aspect));
  }

  function setDuration(val) {
    if (val === "auto") {
      state.durationMode = "auto";
    } else {
      state.durationMode = "fixed";
      state.duration = Number(val) || 30;
    }
    document.querySelectorAll("#durationChips .chip").forEach((c) => c.classList.toggle("active", c.dataset.dur === String(val)));
  }

  function fillSelect(id, items, valKey = "id", lblKey = "label") {
    $(id).innerHTML = items.map((it) => `<option value="${escapeHtml(it[valKey])}">${escapeHtml(it[lblKey])}</option>`).join("");
  }

  // --- External Synchronized HTML Player (hides overlapping stage.js HUD + plays mix.wav audio!) ---
  function getIframeWin() {
    try { return $("previewIframe").contentWindow; } catch { return null; }
  }

  function updatePlayerUI() {
    const dur = Math.max(0.1, state.durationSec || 15);
    const t = Math.max(0, Math.min(dur, state.playTime));
    $("playerScrub").max = String(dur);
    if (!state.scrubbing) $("playerScrub").value = String(t);
    $("playerTime").textContent = `${fmtTime(t)} / ${fmtTime(dur)}`;
    $("btnPlayPause").textContent = state.playing ? "⏸ Dừng" : "▶ Phát";
    const hasAudio = !!(state.currentProject && state.currentProject.audioUrl);
    $("btnMute").textContent = !hasAudio ? "🔇" : state.muted ? "🔇" : "🔊";
    $("btnMute").disabled = !hasAudio;
    $("btnMute").title = !hasAudio ? "Video này chưa có file âm thanh" : state.muted ? "Bật tiếng" : "Tắt tiếng";
  }

  function seekPreviewTo(t) {
    const dur = Math.max(0.1, state.durationSec || 15);
    const clamped = Math.max(0, Math.min(dur, t));
    state.playTime = clamped;
    const win = getIframeWin();
    if (win && typeof win.seekTo === "function") {
      try { win.seekTo(clamped); } catch {}
    }
    const audio = $("previewAudio");
    if (audio && audio.src && Math.abs((audio.currentTime || 0) - clamped) > 0.12) {
      try { audio.currentTime = clamped; } catch {}
    }
    updatePlayerUI();
  }

  function stopHtmlPlayback() {
    state.playing = false;
    if (state.rafId) { cancelAnimationFrame(state.rafId); state.rafId = null; }
    const audio = $("previewAudio");
    try { audio.pause(); } catch {}
    updatePlayerUI();
  }

  function startHtmlPlayback() {
    if (!state.currentProject || state.previewMode !== "html") return;
    if (state.playTime >= state.durationSec - 0.08) seekPreviewTo(0);
    state.playing = true;
    state.lastWallMs = performance.now();

    const audio = $("previewAudio");
    const hasAudio = !!(state.currentProject.audioUrl && audio.src);
    if (hasAudio) {
      audio.muted = state.muted;
      try { audio.currentTime = state.playTime; } catch {}
      audio.play().catch(() => {});
    }

    const step = (now) => {
      if (!state.playing) return;
      let nextT = state.playTime;
      if (hasAudio && !audio.paused && !audio.ended) {
        nextT = audio.currentTime;
      } else if (hasAudio && audio.ended) {
        seekPreviewTo(0);
        stopHtmlPlayback();
        return;
      } else {
        const dt = Math.min(0.1, (now - state.lastWallMs) / 1000);
        nextT = state.playTime + dt;
        if (nextT >= state.durationSec) {
          seekPreviewTo(0);
          stopHtmlPlayback();
          return;
        }
      }
      state.lastWallMs = now;
      state.playTime = nextT;
      const win = getIframeWin();
      if (win && typeof win.seekTo === "function") {
        try { win.seekTo(nextT); } catch {}
      }
      updatePlayerUI();
      state.rafId = requestAnimationFrame(step);
    };
    if (state.rafId) cancelAnimationFrame(state.rafId);
    state.rafId = requestAnimationFrame(step);
    updatePlayerUI();
  }

  function hookIframeLoaded() {
    const iframe = $("previewIframe");
    const doc = (() => { try { return iframe.contentDocument; } catch { return null; } })();
    const win = getIframeWin();
    if (!doc || !win) return;

    // Hide stage.js built-in floating dark HUD so it NEVER clips or covers subtitles!
    if (!doc.getElementById("studio-hide-hud")) {
      const st = doc.createElement("style");
      st.id = "studio-hide-hud";
      st.textContent = "body > *:not(#explainer-stage-wrapper) { display: none !important; } html, body { background: #272849 !important; }";
      doc.head.appendChild(st);
    }

    const waitReady = (tries = 0) => {
      if (win.STAGE && win.READY) {
        win.STAGE.playing = false; // Studio external player owns playback + audio sync!
        const d = Number(win.DUR || (state.currentProject && state.currentProject.duration) || 15);
        state.durationSec = Math.max(0.5, d);
        seekPreviewTo(0);
        return;
      }
      if (tries < 60) setTimeout(() => waitReady(tries + 1), 100);
    };
    waitReady();
  }

  // --- Preview Panel ---
  function closeProjectPreview() {
    stopHtmlPlayback();
    const video = $("previewVideo");
    try { video.pause(); video.removeAttribute("src"); video.load(); } catch {}
    const audio = $("previewAudio");
    try { audio.pause(); audio.removeAttribute("src"); audio.load(); } catch {}
    $("previewIframe").src = "about:blank";
    state.currentProject = null;
    $("previewActive").classList.add("hidden");
    $("btnClosePreview").classList.add("hidden");
    $("previewEmpty").classList.remove("hidden");
    $("previewTitle").textContent = "Bản xem trước video";
    $("previewMeta").innerHTML = "";
    if ($("previewStats")) { $("previewStats").innerHTML = ""; $("previewStats").classList.add("hidden"); }
  }

  function openProjectPreview(proj, preferMode = "html") {
    if (!proj) return;
    stopHtmlPlayback();
    state.currentProject = proj;
    state.durationSec = Math.max(0.5, Number(proj.duration || 15));
    state.playTime = 0;

    $("previewEmpty").classList.add("hidden");
    $("previewActive").classList.remove("hidden");
    $("btnClosePreview").classList.remove("hidden");
    $("previewTitle").textContent = proj.title || proj.slug;

    $("previewMeta").innerHTML = [
      `<span class="tag">${escapeHtml(proj.aspect)}</span>`,
      proj.duration ? `<span class="tag">${Math.round(proj.duration)}s</span>` : "",
      proj.hasAudio ? `<span class="tag ok">Có tiếng</span>` : `<span class="tag">Chưa có tiếng</span>`,
      proj.hasMp4 ? `<span class="tag ok">Đã xuất MP4</span>` : `<span class="tag">Chưa xuất MP4</span>`,
    ].join("");

    // Render saved timing & token stats for this project (survives F5 & reopening from Library!)
    const psEl = $("previewStats");
    if (psEl) {
      const st = proj.stats || null;
      if (st && (st.totalDurationMs || (st.usage && st.usage.totalTokens) || st.lastRenderMs)) {
        const pills = [];
        if (st.totalDurationMs) pills.push(`<span class="metric-pill">⏱ Tổng tạo: ${fmtDurationMs(st.totalDurationMs)}</span>`);
        if (st.lastRenderMs) pills.push(`<span class="metric-pill">🎞 Xuất MP4: ${fmtDurationMs(st.lastRenderMs)}</span>`);
        if (st.usage && st.usage.totalTokens) pills.push(formatUsagePill(st.usage));
        if (st.quotaAfter) pills.push(formatQuotaShort(st.quotaAfter));
        psEl.innerHTML = pills.join("") + renderStageChips(st.stages);
        psEl.classList.remove("hidden");
      } else {
        psEl.innerHTML = "";
        psEl.classList.add("hidden");
      }
    }

    const shell = $("frameShell");
    shell.classList.toggle("ratio-9-16", proj.aspect === "9:16");
    shell.classList.toggle("ratio-16-9", proj.aspect !== "9:16");

    // Mount preview audio track if available
    const audio = $("previewAudio");
    if (proj.audioUrl) {
      audio.src = `${proj.audioUrl}?_r=${Date.now()}`;
      audio.load();
    } else {
      audio.removeAttribute("src");
      audio.load();
    }

    const setDl = (id, url, name) => {
      const el = $(id);
      if (url) {
        el.href = `${url}${url.includes("?") ? "&" : "?"}dl=1`;
        if (name) el.setAttribute("download", name);
        el.classList.remove("hidden");
      } else {
        el.classList.add("hidden");
      }
    };
    setDl("dlMp4", proj.mp4Url, proj.mp4Name);
    setDl("dlSrt", proj.srtUrl, proj.srtName);
    setDl("dlPoster", proj.posterUrl, `${proj.slug}-poster.webp`);

    $("btnModeMp4").classList.toggle("hidden", !proj.hasMp4);
    $("btnRenderMp4").disabled = !proj.hasHtml;
    $("btnApplyEdit").disabled = !proj.hasHtml;

    const versions = proj.versions || [];
    if (versions.length > 0) {
      $("versionWrap").classList.remove("hidden");
      $("inVersion").innerHTML = versions.map((v) =>
        `<option value="${escapeHtml(v.id)}">${escapeHtml(v.id)} · ${escapeHtml((v.note || "").slice(0, 26))}</option>`
      ).join("");
    } else {
      $("versionWrap").classList.add("hidden");
    }

    setPreviewMode(preferMode === "mp4" && proj.hasMp4 ? "mp4" : "html");
    updatePlayerUI();
  }

  function setPreviewMode(mode) {
    const p = state.currentProject;
    if (!p) return;
    stopHtmlPlayback();
    state.previewMode = mode;
    const isMp4 = mode === "mp4" && p.hasMp4;
    $("btnModeHtml").classList.toggle("active", !isMp4);
    $("btnModeMp4").classList.toggle("active", isMp4);
    $("previewIframe").classList.toggle("hidden", isMp4);
    $("htmlPlayerBar").classList.toggle("hidden", isMp4);
    $("previewVideo").classList.toggle("hidden", !isMp4);

    if (isMp4) {
      $("previewIframe").src = "about:blank";
      $("previewVideo").src = `${p.mp4Url}?t=${Date.now()}`;
      $("btnOpenNewTab").href = p.mp4Url;
    } else if (p.htmlUrl) {
      try { $("previewVideo").pause(); } catch {}
      const sep = p.htmlUrl.includes("?") ? "&" : "?";
      $("previewIframe").src = `${p.htmlUrl}${sep}_r=${Date.now()}`;
      $("btnOpenNewTab").href = p.htmlUrl;
    }
  }

  // --- Separate Jobs & Queue Card (auto-recovers on F5 + Stop/Cancel anytime!) ---
  function statusBadge(job) {
    if (job.status === "running") return `<span class="tag ok">Đang chạy</span>`;
    if (job.status === "queued") return `<span class="tag">Chờ lượt #${job.queuePosition || 1}</span>`;
    if (job.status === "done") return `<span class="tag ok">Hoàn tất</span>`;
    if (job.status === "cancelled") return `<span class="tag">Đã dừng</span>`;
    return `<span class="tag" style="background:#f9d2cd;color:#82221e;border-color:#c75a54">Lỗi</span>`;
  }

  function renderJobs() {
    const visible = state.jobs.filter((j) =>
      j.status === "running" || j.status === "queued" || !state.hiddenJobIds.has(j.id)
    );
    const hasFinished = visible.some((j) => j.status === "done" || j.status === "error" || j.status === "cancelled");
    $("btnClearFinished").classList.toggle("hidden", !hasFinished);

    const activeCount = state.jobs.filter((j) => j.status === "running" || j.status === "queued").length;
    const pill = $("queuePill");
    pill.textContent = activeCount > 0 ? `Đang chạy: ${activeCount} tác vụ` : "Sẵn sàng";
    pill.className = activeCount > 0 ? "pill pill-gold" : "pill pill-sage";
    pill.classList.remove("hidden");

    if (!visible.length) {
      $("jobsEmpty").classList.remove("hidden");
      $("jobsList").innerHTML = "";
      return;
    }
    $("jobsEmpty").classList.add("hidden");

    // Preserve each log box's scroll position across live refreshes (no jump-to-top!)
    const scrollMemo = new Map();
    $("jobsList").querySelectorAll("pre.log-box[data-log-box]").forEach((pre) => {
      const id = pre.dataset.logBox;
      const distFromBottom = pre.scrollHeight - pre.scrollTop - pre.clientHeight;
      scrollMemo.set(id, {
        scrollTop: pre.scrollTop,
        atBottom: distFromBottom <= 28,
        prevLen: pre.textContent.length,
      });
    });

    $("jobsList").innerHTML = visible.map((job) => {
      const canStop = job.status === "running" || job.status === "queued";
      const logOpen = state.expandedLogIds.has(job.id);
      const barCol = job.status === "error" ? "#b93832" : job.status === "cancelled" ? "#8c7f70" : job.status === "done" ? "#3f8d7c" : "#5fb7a5";
      return `
        <div class="job-item status-${escapeHtml(job.status)}">
          <div class="job-item-head">
            <span class="job-item-title">${escapeHtml(job.title || job.slug)}</span>
            <div class="job-item-actions">
              ${statusBadge(job)}
              ${canStop ? `<button class="btn btn-sm btn-danger" data-cancel="${escapeHtml(job.id)}" type="button">■ Dừng tiến trình</button>` : ""}
              ${job.status === "done" && job.result && job.result.project ? `<button class="btn btn-sm btn-teal" data-open-job="${escapeHtml(job.id)}" type="button">Mở xem</button>` : ""}
            </div>
          </div>
          <div class="job-step-line">
            <span>${escapeHtml(job.step || "")}</span>
            <strong>${job.progress || 0}%</strong>
          </div>
          <div class="progress-track">
            <div class="progress-bar" style="width:${job.progress || 0}%;background:${barCol}"></div>
          </div>
          <div class="job-metrics">
            <span class="metric-pill">⏱ Tổng: <strong${job.status === "running" && job.startedAt ? ` data-job-start="${escapeHtml(job.startedAt)}"` : ""}>${job.startedAt ? fmtDurationMs(job.status === "running" ? Date.now() - Date.parse(job.startedAt) : (job.totalDurationMs || 0)) : "0.0s"}</strong></span>
            ${job.usage && job.usage.totalTokens ? formatUsagePill(job.usage) : job.type === "render" ? `<span class="metric-pill">0 token (không gọi AI)</span>` : job.status === "running" ? `<span class="metric-pill">🪙 Token: đang chờ AGY...</span>` : ""}
            ${job.quotaAfter ? formatQuotaShort(job.quotaAfter) : ""}
          </div>
          ${renderStageChips(job.stages)}
          <div class="job-foot">
            <span class="muted">${fmtDate(job.updatedAt)}</span>
            <button class="link-btn" data-log="${escapeHtml(job.id)}" type="button">${logOpen ? "Ẩn nhật ký" : "Xem nhật ký kỹ thuật"}</button>
          </div>
          <pre class="log-box ${logOpen ? "" : "hidden"}" data-log-box="${escapeHtml(job.id)}">${escapeHtml((job.logs || []).join("\n"))}</pre>
        </div>
      `;
    }).join("");

    // Restore scroll position (only auto-scroll to bottom if user was already at the bottom!)
    $("jobsList").querySelectorAll("pre.log-box[data-log-box]").forEach((pre) => {
      const id = pre.dataset.logBox;
      const memo = scrollMemo.get(id);
      if (!memo) return;
      if (memo.atBottom && pre.textContent.length >= memo.prevLen) {
        pre.scrollTop = pre.scrollHeight;
      } else {
        pre.scrollTop = memo.scrollTop;
      }
    });

    $("jobsList").querySelectorAll("[data-cancel]").forEach((btn) => {
      btn.addEventListener("click", () => handleCancelJob(btn.dataset.cancel));
    });
    $("jobsList").querySelectorAll("[data-log]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.log;
        if (state.expandedLogIds.has(id)) state.expandedLogIds.delete(id);
        else state.expandedLogIds.add(id);
        renderJobs();
      });
    });
    $("jobsList").querySelectorAll("[data-open-job]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const j = state.jobs.find((x) => x.id === btn.dataset.openJob);
        if (j && j.result && j.result.project) {
          openProjectPreview(j.result.project, j.type === "render" ? "mp4" : "html");
        }
      });
    });
  }

  async function refreshJobs({ notifyDone = true } = {}) {
    try {
      const data = await api("/api/jobs");
      const list = data.jobs || [];
      for (const j of list) {
        if (j.status === "done" && !state.knownDoneIds.has(j.id)) {
          state.knownDoneIds.add(j.id);
          if (notifyDone) {
            if (j.result && j.result.project) {
              openProjectPreview(j.result.project, j.type === "render" ? "mp4" : "html");
            }
            toast(j.type === "render" ? "Xuất MP4 hoàn tất! Bấm Tải MP4 để lưu." : "Xong rồi! Đã mở bản xem trước HTML.");
            refreshLibrary();
          }
        } else if (j.status === "error" && !state.knownDoneIds.has(j.id)) {
          state.knownDoneIds.add(j.id);
          state.expandedLogIds.add(j.id);
          if (notifyDone) {
            toast(`Lỗi: ${j.error || "Xem nhật ký kỹ thuật."}`, 5000);
            refreshLibrary();
          }
        } else if (j.status === "cancelled" && !state.knownDoneIds.has(j.id)) {
          state.knownDoneIds.add(j.id);
          if (notifyDone) refreshLibrary();
        }
      }
      state.jobs = list;
      renderJobs();
      syncElapsedTicker();

      // Keep topbar quota pill synced when an AI job completes
      const newestQuota = list.find((j) => j.quotaAfter && j.quotaAfter.ok);
      if (newestQuota && (!state.usage || (newestQuota.quotaAfter.fetchedAt || "") > (state.usage.fetchedAt || ""))) {
        renderQuota(newestQuota.quotaAfter);
      }

      // Dynamic poll speed: fast (1.4s) when jobs running/queued, gentle (4s) when idle
      const anyActive = list.some((j) => j.status === "running" || j.status === "queued");
      const targetMs = anyActive ? 1400 : 4000;
      if (state._pollMs !== targetMs) {
        clearInterval(state.pollTimer);
        state._pollMs = targetMs;
        state.pollTimer = setInterval(() => refreshJobs({ notifyDone: true }), targetMs);
      }
    } catch {}
  }

  async function handleCancelJob(jobId) {
    try {
      await api(`/api/jobs/${jobId}/cancel`, { method: "POST" });
      toast("Đã dừng tiến trình hoàn toàn.");
      await refreshJobs({ notifyDone: false });
      await refreshLibrary();
    } catch (err) {
      toast(err.message, 4000);
    }
  }

  // --- Library ---
  async function refreshLibrary() {
    try {
      const { projects } = await api("/api/projects");
      state.projects = projects || [];
      $("libCount").textContent = String(state.projects.length);
      renderLibrary();
      if (state.currentProject) {
        const updated = state.projects.find((p) => p.slug === state.currentProject.slug);
        if (updated) state.currentProject = updated;
      }
    } catch (err) {
      toast(`Không tải được thư viện: ${err.message}`);
    }
  }

  function renderLibrary() {
    const q = ($("libSearch").value || "").trim().toLowerCase();
    const list = state.projects.filter((p) =>
      !q || (p.title || "").toLowerCase().includes(q) || p.slug.toLowerCase().includes(q)
    );
    const grid = $("libraryGrid");
    if (!list.length) {
      grid.innerHTML = `<div class="empty-stage" style="grid-column:1/-1"><div class="empty-illu">📂</div><h3>Chưa có dự án nào</h3><p>Hãy chuyển sang tab <strong>1. Tạo video mới</strong> để dựng video đầu tiên nhé.</p></div>`;
      return;
    }
    grid.innerHTML = list.map((p) => `
      <article class="proj-card">
        <div class="proj-thumb">
          ${p.posterUrl ? `<img src="${escapeHtml(p.posterUrl)}" alt="${escapeHtml(p.title)}" loading="lazy" />` : `<div class="thumb-fallback">${p.aspect === "9:16" ? "📱" : "🖥️"}</div>`}
        </div>
        <div class="proj-body">
          <h3>${escapeHtml(p.title)}</h3>
          <div class="proj-tags">
            <span class="tag">${escapeHtml(p.aspect)}</span>
            ${p.duration ? `<span class="tag">${Math.round(p.duration)}s</span>` : ""}
            <span class="tag">${fmtBytes(p.sizeBytes)}</span>
            ${p.hasHtml ? `<span class="tag ok">HTML</span>` : ""}
            ${p.hasMp4 ? `<span class="tag ok">MP4</span>` : ""}
            ${p.hasAudio ? `<span class="tag ok">Tiếng</span>` : ""}
            ${p.stats && p.stats.totalDurationMs ? `<span class="tag">⏱ ${fmtDurationMs(p.stats.totalDurationMs)}</span>` : ""}
            ${p.stats && p.stats.usage && p.stats.usage.totalTokens ? `<span class="tag">🪙 ${fmtTokens(p.stats.usage.totalTokens)}</span>` : ""}
            ${p.busyJobId ? `<span class="tag" style="background:#f3af45;color:#38282b">Đang chạy...</span>` : ""}
          </div>
          <small class="muted">${fmtDate(p.updatedAt)}${p.versions && p.versions.length ? ` · ${p.versions.length} bản sao lưu` : ""}</small>
          <div class="proj-actions">
            ${p.hasHtml || p.hasMp4 ? `<button class="btn btn-sm btn-teal" data-open="${escapeHtml(p.slug)}" type="button">Xem &amp; Sửa</button>` : ""}
            ${p.mp4Url ? `<a class="btn btn-sm btn-cream" href="${escapeHtml(p.mp4Url)}?dl=1" download="${escapeHtml(p.mp4Name || "")}">Tải MP4</a>` : ""}
            ${p.busyJobId
              ? `<button class="btn btn-sm btn-gold" data-stop-proj="${escapeHtml(p.busyJobId)}" type="button">■ Dừng</button>`
              : `<button class="btn btn-sm btn-danger" data-del="${escapeHtml(p.slug)}" data-title="${escapeHtml(p.title)}" type="button">Xoá</button>`}
          </div>
        </div>
      </article>
    `).join("");

    grid.querySelectorAll("[data-open]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = state.projects.find((x) => x.slug === btn.dataset.open);
        if (!p) return;
        switchTab("create");
        openProjectPreview(p, p.hasHtml ? "html" : "mp4");
        $("previewTitle").scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });

    grid.querySelectorAll("[data-stop-proj]").forEach((btn) => {
      btn.addEventListener("click", () => handleCancelJob(btn.dataset.stopProj));
    });

    grid.querySelectorAll("[data-del]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.deleteSlug = btn.dataset.del;
        $("delProjectName").textContent = btn.dataset.title || btn.dataset.del;
        $("modalDelete").classList.remove("hidden");
      });
    });
  }

  // --- Share Wi-Fi modal ---
  function openShareModal() {
    const info = state.info;
    const urls = [];
    if (info && Array.isArray(info.lanUrls)) {
      for (const u of info.lanUrls) urls.push({ label: `Wi-Fi / LAN (${u.iface})`, url: u.url });
    }
    urls.push({ label: "Trên chính máy này", url: (info && info.localhostUrl) || location.origin });

    $("lanUrlList").innerHTML = urls.map((item) => `
      <div class="lan-item">
        <div>
          <small class="muted" style="display:block">${escapeHtml(item.label)}</small>
          <code>${escapeHtml(item.url)}</code>
        </div>
        <button class="btn btn-sm btn-gold" data-copy="${escapeHtml(item.url)}" type="button">Copy link</button>
      </div>
    `).join("");

    $("lanUrlList").querySelectorAll("[data-copy]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(btn.dataset.copy);
          toast(`Đã copy: ${btn.dataset.copy}`);
        } catch {
          toast("Không copy tự động được, bạn bôi đen copy giúp nhé.");
        }
      });
    });
    if (info && info.port && $("lanPortHint")) $("lanPortHint").textContent = String(info.port);
    $("modalShare").classList.remove("hidden");
  }

  // --- Actions ---
  async function handleGenerate() {
    const prompt = $("inPrompt").value.trim();
    if (prompt.length < 5) {
      toast("Hãy nhập ý tưởng hoặc kịch bản ngắn (ít nhất 5 ký tự) nhé.");
      $("inPrompt").focus();
      return;
    }
    saveDraft();
    try {
      await api("/api/jobs/create", {
        method: "POST",
        body: JSON.stringify({
          title: $("inTitle").value.trim(),
          prompt,
          inputMode: state.inputMode,
          style: $("inStyle").value,
          preset: $("inPreset").value,
          aspect: state.aspect,
          durationMode: state.durationMode,
          duration: state.duration,
          voiceMode: $("inVoice").value,
          bgm: $("inBgm").value,
          model: $("inModel").value,
          subtitles: $("inSubtitles").checked,
        }),
      });
      toast("Đã gửi tác vụ vào Tiến trình & Hàng đợi!");
      await refreshJobs({ notifyDone: false });
      $("jobsCard").scrollIntoView({ behavior: "smooth", block: "nearest" });
    } catch (err) {
      toast(err.message, 4500);
    }
  }

  async function handleEdit() {
    const p = state.currentProject;
    const prompt = $("inEditPrompt").value.trim();
    if (!p || !p.hasHtml) return toast("Chưa chọn video HTML để sửa.");
    if (prompt.length < 3) return toast("Hãy nhập điều bạn muốn sửa.");
    try {
      await api("/api/jobs/edit", {
        method: "POST",
        body: JSON.stringify({ slug: p.slug, prompt, model: $("inModel").value }),
      });
      $("inEditPrompt").value = "";
      toast("Đã gửi yêu cầu sửa vào Tiến trình!");
      await refreshJobs({ notifyDone: false });
    } catch (err) {
      toast(err.message, 4500);
    }
  }

  async function handleRender() {
    const p = state.currentProject;
    if (!p || !p.hasHtml) return toast("Chưa có bản xem trước HTML để xuất MP4.");
    try {
      await api("/api/jobs/render", {
        method: "POST",
        body: JSON.stringify({ slug: p.slug, quality: $("inQuality").value }),
      });
      toast("Đã bắt đầu xuất MP4! Theo dõi ở thẻ Tiến trình.");
      await refreshJobs({ notifyDone: false });
    } catch (err) {
      toast(err.message, 4500);
    }
  }

  async function handleRestore() {
    const p = state.currentProject;
    const versionId = $("inVersion").value;
    if (!p || !versionId) return;
    try {
      const data = await api(`/api/projects/${p.slug}/restore`, {
        method: "POST",
        body: JSON.stringify({ versionId }),
      });
      openProjectPreview(data.project, "html");
      toast(`Đã khôi phục bản ${versionId}`);
    } catch (err) {
      toast(err.message, 4500);
    }
  }

  async function handleConfirmDelete() {
    const slug = state.deleteSlug;
    if (!slug) return;
    const scope = (document.querySelector('input[name="delScope"]:checked') || {}).value || "out";
    try {
      await api(`/api/projects/${slug}?scope=${encodeURIComponent(scope)}`, { method: "DELETE" });
      $("modalDelete").classList.add("hidden");
      if (state.currentProject && state.currentProject.slug === slug) {
        if (scope === "all") closeProjectPreview();
        else {
          const fresh = await api(`/api/projects/${slug}`).catch(() => null);
          if (fresh && fresh.project) openProjectPreview(fresh.project, "html");
        }
      }
      toast(scope === "all" ? "Đã xoá hoàn toàn project." : "Đã xoá file MP4 xuất ra.");
      refreshLibrary();
    } catch (err) {
      toast(err.message, 4500);
    }
  }

  // --- Wire events ---
  async function init() {
    document.querySelectorAll(".tab").forEach((b) => b.addEventListener("click", () => switchTab(b.dataset.tab)));
    document.querySelectorAll(".seg").forEach((b) => b.addEventListener("click", () => { setInputMode(b.dataset.inputMode); saveDraft(); }));
    document.querySelectorAll(".choice-card").forEach((b) => b.addEventListener("click", () => { setAspect(b.dataset.aspect); saveDraft(); }));
    document.querySelectorAll("#durationChips .chip").forEach((c) => c.addEventListener("click", () => { setDuration(c.dataset.dur); saveDraft(); }));
    document.querySelectorAll(".q-chip").forEach((c) => c.addEventListener("click", () => { $("inEditPrompt").value = c.dataset.q; $("inEditPrompt").focus(); }));
    document.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", () => $(b.dataset.close).classList.add("hidden")));

    ["inTitle", "inPrompt", "inStyle", "inPreset", "inVoice", "inBgm", "inModel", "inSubtitles"].forEach((id) => {
      $(id).addEventListener("input", saveDraft);
      $(id).addEventListener("change", saveDraft);
    });

    $("btnClearDraft").addEventListener("click", () => {
      $("inTitle").value = "";
      $("inPrompt").value = "";
      localStorage.removeItem(DRAFT_KEY);
      toast("Đã xoá nháp.");
    });
    $("btnGenerate").addEventListener("click", handleGenerate);
    $("btnApplyEdit").addEventListener("click", handleEdit);
    $("inEditPrompt").addEventListener("keydown", (e) => { if (e.key === "Enter") handleEdit(); });
    $("btnRenderMp4").addEventListener("click", handleRender);
    $("btnRestoreVer").addEventListener("click", handleRestore);
    $("btnClosePreview").addEventListener("click", closeProjectPreview);
    $("btnModeHtml").addEventListener("click", () => setPreviewMode("html"));
    $("btnModeMp4").addEventListener("click", () => setPreviewMode("mp4"));
    $("btnReloadPreview").addEventListener("click", () => setPreviewMode(state.previewMode));
    $("previewIframe").addEventListener("load", hookIframeLoaded);

    // External HTML player controls
    $("btnPlayPause").addEventListener("click", () => {
      if (state.playing) stopHtmlPlayback();
      else startHtmlPlayback();
    });
    $("playerScrub").addEventListener("pointerdown", () => { state.scrubbing = true; });
    $("playerScrub").addEventListener("pointerup", () => { state.scrubbing = false; });
    $("playerScrub").addEventListener("input", (e) => {
      seekPreviewTo(Number(e.target.value));
    });
    $("btnMute").addEventListener("click", () => {
      state.muted = !state.muted;
      $("previewAudio").muted = state.muted;
      updatePlayerUI();
    });

    $("btnClearFinished").addEventListener("click", () => {
      for (const j of state.jobs) {
        if (j.status === "done" || j.status === "error" || j.status === "cancelled") state.hiddenJobIds.add(j.id);
      }
      renderJobs();
    });

    $("btnShareLan").addEventListener("click", openShareModal);
    if ($("btnRefreshQuota")) $("btnRefreshQuota").addEventListener("click", () => refreshQuota(true));
    $("btnRefreshLib").addEventListener("click", refreshLibrary);
    $("libSearch").addEventListener("input", renderLibrary);
    $("btnConfirmDelete").addEventListener("click", handleConfirmDelete);

    try {
      const info = await api("/api/info");
      state.info = info;
      renderQuota(info.usage);
      const firstStyle = (info.styles || [])[0];
      if (firstStyle && $("itemsHeading")) {
        const cntTxt = firstStyle.itemCount ? `${firstStyle.itemCount} item · ` : "";
        $("itemsHeading").textContent = `Kho hình vẽ sẵn (${cntTxt}${firstStyle.name})`;
      }
      if (firstStyle && $("itemsOpenLink")) {
        $("itemsOpenLink").href = `/styles/${firstStyle.id}/items/xem-item.html`;
      }
      fillSelect("inStyle", info.styles.map((s) => ({ id: s.id, label: `${s.name}` })));
      fillSelect("inPreset", info.presets);
      fillSelect("inVoice", info.voices);
      fillSelect("inBgm", info.bgms);
      fillSelect("inModel", info.models);
      if (info.models.some((m) => m.id === "gemini-helium-medium")) $("inModel").value = "gemini-helium-medium";
      loadDraft();
    } catch (err) {
      toast(`Không kết nối được server: ${err.message}`, 5000);
    }

    await refreshLibrary();
    // Load existing jobs silently so F5 restores running/queued tasks without re-popping old toasts!
    await refreshJobs({ notifyDone: false });
    state.jobs.forEach((j) => {
      if (j.status === "done" || j.status === "error" || j.status === "cancelled") state.knownDoneIds.add(j.id);
    });
  }

  init();
})();
