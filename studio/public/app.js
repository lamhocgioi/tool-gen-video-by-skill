/* studio/public/app.js — Explainer Video Studio (Vanilla JS, Zero Dependencies) */
(function () {
  "use strict";

  const DRAFT_KEY = "explainer_studio_draft_v1";
  const SHOW_REPORTS_KEY = "explainer_studio_show_reports_v1";
  const state = {
    info: null,
    projects: [],
    currentProject: null,
    scriptSlug: null,
    scriptData: null,
    aspect: "16:9",
    durationMode: "auto",
    duration: 30,
    jobs: [],
    hiddenJobIds: new Set(),
    expandedLogIds: new Set(),
    knownDoneIds: new Set(),
    knownWaitingIds: new Set(),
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
    // Tab 4: Text -> MP3 state
    voices: [],
    ttsVoiceMode: "builtin",
    ttsRefId: null,
    ttsRefUploading: false,
    ttsHistory: [],
    ttsCurrentResult: null,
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
      const tokText = s.tokens ? ` · ${fmtTokens(s.tokens)} tok` : "";
      const liveAttr = st === "running" && s.startedAt ? ` data-stage-start="${escapeHtml(s.startedAt)}"` : "";
      return `<span class="stage-chip ${escapeHtml(st)}" title="${escapeHtml(s.label)}">${icons[st] || "·"} ${escapeHtml(s.label)}<span${liveAttr}>${escapeHtml(durText)}</span>${escapeHtml(tokText)}</span>`;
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
        loaiVideo: $("inLoaiVideo").value,
        aspect: state.aspect,
        durationMode: state.durationMode,
        duration: state.duration,
        style: $("inStyle").value,
        preset: $("inPreset").value,
        voiceMode: $("inVoice").value,
        bgm: $("inBgm").value,
        modelScript: $("inModelScript").value,
        modelBuild: $("inModelBuild").value,
        approvalMode: $("inApprovalMode") ? $("inApprovalMode").value : "auto",
        subtitles: $("inSubtitles").checked,
        aiReview: $("inAiReview") ? $("inAiReview").checked : true,
        autoRender: $("inAutoRender") ? $("inAutoRender").checked : false,
      }));
    } catch {}
  }

  function syncApprovalModeUi() {
    const mode = ($("inApprovalMode") && $("inApprovalMode").value) || "auto";
    const autoRender = !!($("inAutoRender") && $("inAutoRender").checked);
    const aiReview = $("inAiReview") ? $("inAiReview").checked : true;
    const revStep = aiReview ? " → AI xem lại hình" : "";
    const tail = autoRender ? "Xuất MP4" : "Xem trước HTML";
    const btn = $("btnGenerate");
    const hint = $("generateHint");
    if (btn) {
      btn.textContent = mode === "manual"
        ? "📝 Bước 1: Viết kịch bản để tôi duyệt"
        : "🚀 Tạo video tự động";
    }
    if (hint) {
      hint.innerHTML = mode === "manual"
        ? `Quy trình thủ công: <strong>Viết kịch bản → Bạn duyệt/sửa → Giọng đọc → Dựng hình → Kiểm tra${revStep} → Trộn âm → ${tail}</strong>.`
        : `Quy trình tự động: <strong>Viết kịch bản → Tự duyệt → Giọng đọc → Dựng hình → Kiểm tra${revStep} → Trộn âm → ${tail}</strong>.`;
    }
  }

  function applyShowReports(show) {
    const on = !!show;
    document.body.classList.toggle("show-qa-reports", on);
    if ($("inShowReports")) $("inShowReports").checked = on;
    try { localStorage.setItem(SHOW_REPORTS_KEY, on ? "1" : "0"); } catch {}
  }

  function loadDraft() {
    try {
      const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null");
      if (!d) return;
      if (d.title) $("inTitle").value = d.title;
      if (d.prompt) $("inPrompt").value = d.prompt;
      if (d.loaiVideo) $("inLoaiVideo").value = d.loaiVideo;
      if (d.aspect) setAspect(d.aspect);
      if (d.durationMode === "fixed" && d.duration) setDuration(String(d.duration));
      if (typeof d.subtitles === "boolean") $("inSubtitles").checked = d.subtitles;
      if ($("inAiReview") && typeof d.aiReview === "boolean") $("inAiReview").checked = d.aiReview;
      if ($("inAutoRender") && typeof d.autoRender === "boolean") $("inAutoRender").checked = d.autoRender;
      if ($("inApprovalMode") && (d.approvalMode === "manual" || d.approvalMode === "auto")) {
        $("inApprovalMode").value = d.approvalMode;
      }
      for (const [id, key] of [
        ["inStyle", "style"], ["inPreset", "preset"], ["inVoice", "voiceMode"],
        ["inBgm", "bgm"], ["inModelScript", "modelScript"], ["inModelBuild", "modelBuild"],
      ]) {
        if (d[key] && $(id) && Array.from($(id).options).some((o) => o.value === d[key])) $(id).value = d[key];
      }
      syncApprovalModeUi();
    } catch {}
  }

  // --- Controls ---
  function switchTab(name) {
    document.querySelectorAll(".tab").forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.toggle("active", p.id === `tab-${name}`));
    if (name === "library") refreshLibrary();
    if (name === "tts") {
      if (!state.voices.length) loadVoices();
      loadTtsHistory();
    }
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

    // Clone to other aspect button (Bước 7.5)
    const btnClone = $("btnCloneAspect");
    if (btnClone) {
      const canClone = !!(proj.hasKichBan && proj.hasThoiGian);
      btnClone.classList.toggle("hidden", !canClone);
      btnClone.textContent = proj.aspect === "9:16" ? "🖥 Tạo thêm bản ngang" : "📱 Tạo thêm bản dọc";
    }
    const btnScr = $("btnOpenScript");
    if (btnScr) btnScr.classList.toggle("hidden", !proj.hasKichBan);

    // Visual QA review panel (Bước 7.4)
    renderQaPanel(proj);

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

  function renderQaPanel(proj) {
    const panel = $("qaPanel");
    if (!panel) return;
    const sheets = proj.qaSheets || [];
    const cd = proj.chamDiem || null;
    if (!sheets.length && !cd) {
      panel.classList.add("hidden");
      return;
    }
    panel.classList.remove("hidden");
    const tag = $("qaStatusTag");
    if (!cd || cd.daKiemTra === false || cd.trangThai === "chua-kiem-tra") {
      tag.textContent = "Chưa kiểm tra";
      tag.style.cssText = "background:#fde9bd;color:#5b3f0e;border-color:#c99230";
    } else if (cd.kieu === "ai-1-anh") {
      tag.textContent = cd.datTatCa ? "AI đã xem & đạt" : `AI đã xem · còn ${(cd.cuMay || []).filter((m) => !m.dat).length} lưu ý`;
      tag.style.cssText = cd.datTatCa
        ? "background:#dce9de;color:#244a34;border-color:#6b957c"
        : "background:#fde9bd;color:#5b3f0e;border-color:#c99230";
    } else if (cd.kieu === "readcheck") {
      tag.textContent = cd.datTatCa ? "Đạt (readcheck · 0 token)" : "Có lưu ý (readcheck)";
      tag.style.cssText = cd.datTatCa
        ? "background:#dce9de;color:#244a34;border-color:#6b957c"
        : "background:#f9d2cd;color:#82221e;border-color:#c75a54";
    } else if (cd.datTatCa) {
      tag.textContent = `Đạt tất cả (vòng ${cd.vong || 1}/3)`;
      tag.style.cssText = "background:#dce9de;color:#244a34;border-color:#6b957c";
    } else {
      const failN = (cd.cuMay || []).filter((m) => !m.dat || (m.loi && m.loi.length)).length;
      tag.textContent = `Còn ${failN} cú lỗi (sau vòng ${cd.vong || 1}/3)`;
      tag.style.cssText = "background:#f9d2cd;color:#82221e;border-color:#c75a54";
    }
    $("qaSummary").textContent = (cd && cd.nhanXet) || "Đã chụp ảnh kiểm tra 2 frame mỗi cú máy.";
    $("qaSheetsGrid").innerHTML = sheets.map((s) => `
      <a class="qa-sheet-thumb" href="${escapeHtml(s.url)}?t=${Date.now()}" target="_blank" rel="noopener">
        <img src="${escapeHtml(s.url)}?t=${Date.now()}" alt="${escapeHtml(s.name)}" loading="lazy" />
        <span>${escapeHtml(s.name)} ↗</span>
      </a>
    `).join("");
    $("qaShotsBreakdown").innerHTML = (cd && Array.isArray(cd.cuMay) ? cd.cuMay : []).map((m) => {
      const fail = !m.dat || (m.loi && m.loi.length);
      return `<div class="qa-shot-item ${fail ? "fail" : ""}"><strong>${escapeHtml(m.ma)}</strong>: ${fail ? escapeHtml((m.loi || ["Chưa đạt"]).join("; ")) : "✓ Đạt"}</div>`;
    }).join("");
  }

  // --- Script Approval Editor (Bước 3 — Mobile Friendly!) ---
  const ANGLE_LABELS = [
    ["toan", "Toàn cảnh"],
    ["trung", "Trung cảnh"],
    ["can-nua-nguoi", "Cận nửa người"],
    ["can-hai-nguoi", "Cận hai người"],
    ["qua-vai", "Qua vai"],
    ["can-tay", "Cận bàn tay"],
    ["tu-tren-xuong", "Từ trên xuống"],
    ["sat-dat", "Sát mặt đất"],
    ["can-do-vat", "Cận đồ vật"],
    ["can-mat", "Cận mặt (tối đa 1 lần)"],
  ];

  async function openScriptEditor(slug) {
    try {
      const data = await api(`/api/projects/${slug}/kich-ban`);
      state.scriptSlug = slug;
      state.scriptData = JSON.parse(JSON.stringify(data.kichBan));
      $("scriptCard").classList.remove("hidden");
      renderScriptEditor();
      $("scriptCard").scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (err) {
      toast(`Không mở được kịch bản: ${err.message}`, 4000);
    }
  }

  function closeScriptEditor() {
    state.scriptSlug = null;
    state.scriptData = null;
    $("scriptCard").classList.add("hidden");
  }

  function renderScriptEditor() {
    const kb = state.scriptData;
    if (!kb) return;
    $("kbTitle").value = kb.ten || "";
    $("kbLoai").value = kb.loaiVideo || "khoi-dong";
    $("kbBaiHoc").value = kb.tenBaiHoc || "";
    $("scriptSubtitle").textContent = `${kb.khungHinh || "16:9"} · ~${kb.thoiLuongMucTieu || 30}s · ${(kb.cuMay || []).length} cú máy · ${(kb.loiThoai || []).length} câu thoại`;

    const dc = kb.daoCu || { daCo: [], conThieu: [] };
    $("kbDaoCuInfo").innerHTML = [
      `<strong>Đạo cụ:</strong>`,
      ...(dc.daCo || []).map((x) => `<span class="tag ok">${escapeHtml(x)}</span>`),
      ...(dc.conThieu || []).map((x) => `<span class="tag" style="background:#f9d2cd;color:#82221e">Thiếu: ${escapeHtml(x)}</span>`),
    ].join("");

    const cueMap = new Map((kb.loiThoai || []).map((c) => [c.ma, c]));
    $("kbShotsList").innerHTML = (kb.cuMay || []).map((m, idx) => {
      const cuesHtml = (m.cauThoai || []).map((cid) => {
        const c = cueMap.get(cid) || { ma: cid, nguoiNoi: "nam", noiDung: "" };
        return `
          <div class="kb-cue-row" data-cid="${escapeHtml(cid)}">
            <select data-cf="nguoiNoi">
              <option value="nam" ${c.nguoiNoi === "nam" ? "selected" : ""}>Nam</option>
              <option value="nu" ${c.nguoiNoi === "nu" ? "selected" : ""}>Nữ</option>
            </select>
            <input type="text" data-cf="noiDung" value="${escapeHtml(c.noiDung)}" placeholder="Lời thoại ngắn gọn..." />
            <button class="btn btn-sm btn-danger" data-del-cue="${escapeHtml(cid)}" data-shot-idx="${idx}" type="button" title="Xoá câu">✕</button>
          </div>`;
      }).join("");
      return `
        <div class="kb-shot" data-shot-idx="${idx}">
          <div class="kb-shot-head">
            <strong>${escapeHtml(m.ma)}</strong>
            <select data-sf="gocMay">
              ${ANGLE_LABELS.map(([v, l]) => `<option value="${v}" ${m.gocMay === v ? "selected" : ""}>${l}</option>`).join("")}
            </select>
            <input type="text" data-sf="diaDiem" value="${escapeHtml(m.diaDiem || "")}" placeholder="Địa điểm" />
            <input type="number" step="0.2" min="0.8" max="20" data-sf="thoiLuongToiThieu" value="${escapeHtml(m.thoiLuongToiThieu ?? 2.5)}" style="max-width:74px" title="Giây tối thiểu" />
            <button class="btn btn-sm btn-cream" data-move-up="${idx}" type="button" ${idx === 0 ? "disabled" : ""}>↑</button>
            <button class="btn btn-sm btn-cream" data-move-dn="${idx}" type="button" ${idx === kb.cuMay.length - 1 ? "disabled" : ""}>↓</button>
            <button class="btn btn-sm btn-danger" data-del-shot="${idx}" type="button">✕</button>
          </div>
          <div class="kb-shot-grid">
            <label class="field-mini"><span>Hành động</span><textarea data-sf="hanhDong">${escapeHtml(m.hanhDong || "")}</textarea></label>
            <label class="field-mini"><span>Thấy gì</span><textarea data-sf="thayGi">${escapeHtml(m.thayGi || "")}</textarea></label>
            <label class="field-mini"><span>Chạm vào vật gì</span><input type="text" data-sf="tuongTac" value="${escapeHtml(m.tuongTac || "")}" /></label>
            <label class="field-mini"><span>Máy di chuyển</span><input type="text" data-sf="mayDiChuyen" value="${escapeHtml(m.mayDiChuyen || "")}" /></label>
          </div>
          <div class="kb-cues">
            ${cuesHtml || `<small class="muted">Cú máy hành động (không có lời thoại).</small>`}
            <div><button class="link-btn" data-add-cue="${idx}" type="button">+ Thêm câu thoại</button></div>
          </div>
        </div>`;
    }).join("");

    // Bind live mutations so state stays synced across add/del/move
    $("kbShotsList").querySelectorAll(".kb-shot").forEach((el) => {
      const idx = Number(el.dataset.shotIdx);
      el.querySelectorAll("[data-sf]").forEach((inp) => {
        inp.addEventListener("input", () => {
          const f = inp.dataset.sf;
          state.scriptData.cuMay[idx][f] = f === "thoiLuongToiThieu" ? Number(inp.value || 2.0) : inp.value;
        });
      });
      el.querySelectorAll(".kb-cue-row").forEach((row) => {
        const cid = row.dataset.cid;
        const cueObj = state.scriptData.loiThoai.find((c) => c.ma === cid);
        if (!cueObj) return;
        row.querySelectorAll("[data-cf]").forEach((inp) => {
          inp.addEventListener("input", () => { cueObj[inp.dataset.cf] = inp.value; });
          inp.addEventListener("change", () => { cueObj[inp.dataset.cf] = inp.value; });
        });
      });
    });
    $("kbShotsList").querySelectorAll("[data-move-up]").forEach((b) => b.addEventListener("click", () => {
      const i = Number(b.dataset.moveUp);
      if (i <= 0) return;
      const arr = state.scriptData.cuMay;
      [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]];
      renderScriptEditor();
    }));
    $("kbShotsList").querySelectorAll("[data-move-dn]").forEach((b) => b.addEventListener("click", () => {
      const i = Number(b.dataset.moveDn);
      const arr = state.scriptData.cuMay;
      if (i >= arr.length - 1) return;
      [arr[i], arr[i + 1]] = [arr[i + 1], arr[i]];
      renderScriptEditor();
    }));
    $("kbShotsList").querySelectorAll("[data-del-shot]").forEach((b) => b.addEventListener("click", () => {
      const i = Number(b.dataset.delShot);
      const removed = state.scriptData.cuMay.splice(i, 1)[0];
      if (removed && removed.cauThoai) {
        const rmSet = new Set(removed.cauThoai);
        state.scriptData.loiThoai = state.scriptData.loiThoai.filter((c) => !rmSet.has(c.ma));
      }
      renderScriptEditor();
    }));
    $("kbShotsList").querySelectorAll("[data-add-cue]").forEach((b) => b.addEventListener("click", () => {
      const i = Number(b.dataset.addCue);
      const newId = `c${Date.now().toString(36).slice(-4)}`;
      state.scriptData.loiThoai.push({ ma: newId, nguoiNoi: "nam", noiDung: "Câu thoại mới." });
      state.scriptData.cuMay[i].cauThoai = [...(state.scriptData.cuMay[i].cauThoai || []), newId];
      renderScriptEditor();
    }));
    $("kbShotsList").querySelectorAll("[data-del-cue]").forEach((b) => b.addEventListener("click", () => {
      const cid = b.dataset.delCue;
      const si = Number(b.dataset.shotIdx);
      state.scriptData.cuMay[si].cauThoai = (state.scriptData.cuMay[si].cauThoai || []).filter((x) => x !== cid);
      state.scriptData.loiThoai = state.scriptData.loiThoai.filter((c) => c.ma !== cid);
      renderScriptEditor();
    }));
  }

  function syncScriptHeaderFields() {
    if (!state.scriptData) return;
    state.scriptData.ten = $("kbTitle").value.trim();
    state.scriptData.loaiVideo = $("kbLoai").value;
    state.scriptData.tenBaiHoc = $("kbBaiHoc").value.trim();
  }

  async function saveScript({ silent = false } = {}) {
    if (!state.scriptSlug || !state.scriptData) return false;
    syncScriptHeaderFields();
    try {
      await api(`/api/projects/${state.scriptSlug}/kich-ban`, {
        method: "PUT",
        body: JSON.stringify({ kichBan: state.scriptData }),
      });
      if (!silent) toast("Đã lưu kịch bản!");
      refreshLibrary();
      return true;
    } catch (err) {
      toast(`Chưa lưu được: ${err.message}`, 5000);
      return false;
    }
  }

  async function handleRewriteScript() {
    if (!state.scriptSlug) return;
    const saved = await saveScript({ silent: true });
    if (!saved) return;
    try {
      await api(`/api/projects/${state.scriptSlug}/kich-ban/rewrite`, {
        method: "POST",
        body: JSON.stringify({ feedback: $("kbFeedback").value.trim(), modelScript: $("inModelScript").value }),
      });
      $("kbFeedback").value = "";
      toast("AGY đang viết lại kịch bản theo góp ý...");
      await refreshJobs({ notifyDone: false });
    } catch (err) {
      toast(err.message, 4500);
    }
  }

  async function handleApproveScript() {
    if (!state.scriptSlug) return;
    const saved = await saveScript({ silent: true });
    if (!saved) return;
    const slug = state.scriptSlug;
    try {
      await api(`/api/projects/${slug}/approve`, {
        method: "POST",
        body: JSON.stringify({
          modelBuild: $("inModelBuild").value,
          quality: $("inQuality").value,
          aiReview: $("inAiReview") ? $("inAiReview").checked : true,
          autoRender: !!($("inAutoRender") && $("inAutoRender").checked),
        }),
      });
      const autoRender = !!($("inAutoRender") && $("inAutoRender").checked);
      toast(autoRender
        ? "Đã duyệt kịch bản! Bắt đầu dựng hình → kiểm tra tự động → Xuất MP4."
        : "Đã duyệt kịch bản! Bắt đầu dựng hình để bạn xem trước HTML.");
      await refreshJobs({ notifyDone: false });
      $("jobsCard").scrollIntoView({ behavior: "smooth", block: "nearest" });
    } catch (err) {
      toast(err.message, 5000);
    }
  }

  // --- Separate Jobs & Queue Card (auto-recovers on F5 + Stop/Cancel + Retry from step!) ---
  function statusBadge(job) {
    if (job.status === "running") return `<span class="tag ok">Đang chạy</span>`;
    if (job.status === "waiting_approval") return `<span class="tag" style="background:#f3af45;color:#38282b;border-color:#c99230">Chờ duyệt</span>`;
    if (job.status === "queued") return `<span class="tag">Chờ lượt #${job.queuePosition || 1}</span>`;
    if (job.status === "done") return `<span class="tag ok">Hoàn tất</span>`;
    if (job.status === "cancelled") return `<span class="tag">Đã dừng</span>`;
    return `<span class="tag" style="background:#f9d2cd;color:#82221e;border-color:#c75a54">Lỗi</span>`;
  }

  function renderJobs() {
    const visible = state.jobs.filter((j) =>
      j.status === "running" || j.status === "queued" || j.status === "waiting_approval" || (!j.dismissedAt && !state.hiddenJobIds.has(j.id))
    );
    const hasFinished = visible.some((j) => j.status === "done" || j.status === "error" || j.status === "cancelled");
    $("btnClearFinished").classList.toggle("hidden", !hasFinished);
    $("jobsCard").classList.toggle("is-empty", visible.length === 0);

    const activeCount = state.jobs.filter((j) => j.status === "running" || j.status === "queued").length;
    const waitCount = state.jobs.filter((j) => j.status === "waiting_approval").length;
    const pill = $("queuePill");
    pill.textContent = activeCount > 0 ? `Đang chạy: ${activeCount}` : waitCount > 0 ? `Chờ duyệt: ${waitCount}` : "Sẵn sàng";
    pill.className = activeCount > 0 || waitCount > 0 ? "pill pill-gold" : "pill pill-sage";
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
      const canRetry = job.status === "error" || job.status === "cancelled";
      const canDismiss = job.status === "done" || job.status === "error" || job.status === "cancelled";
      const isWait = job.status === "waiting_approval";
      const logOpen = state.expandedLogIds.has(job.id);
      const barCol = job.status === "error" ? "#b93832" : job.status === "cancelled" ? "#8c7f70" : isWait ? "#e8b455" : job.status === "done" ? "#3f8d7c" : "#5fb7a5";
      const remErrs = (job.remainingErrors || []).length
        ? `<div class="qa-shot-item fail" style="margin-top:6px">Cảnh báo kiểm tra (${job.remainingErrors.length}): ${escapeHtml(job.remainingErrors.slice(0, 5).join(" | "))}${job.remainingErrors.length > 5 ? ` (+${job.remainingErrors.length - 5} cảnh báo khác)` : ""}</div>`
        : "";
      return `
        <div class="job-item status-${escapeHtml(job.status)}">
          <div class="job-item-head">
            <span class="job-item-title">${escapeHtml(job.title || job.slug)}</span>
            <div class="job-item-actions">
              ${statusBadge(job)}
              ${isWait ? `<button class="btn btn-sm btn-primary" data-review-script="${escapeHtml(job.slug)}" type="button">Duyệt kịch bản</button>` : ""}
              ${canRetry ? `<button class="btn btn-sm btn-gold" data-retry="${escapeHtml(job.id)}" data-from="${escapeHtml(job.failedStage || "")}" type="button">↻ Chạy lại từ bước ${escapeHtml(job.failedStage || "đầu")}</button>` : ""}
              ${canStop ? `<button class="btn btn-sm btn-danger" data-cancel="${escapeHtml(job.id)}" type="button">■ Dừng tiến trình</button>` : ""}
              ${job.status === "done" && job.result && job.result.project ? `<button class="btn btn-sm btn-teal" data-open-job="${escapeHtml(job.id)}" type="button">Mở xem</button>` : ""}
              ${canDismiss ? `<button class="btn-dismiss" data-dismiss="${escapeHtml(job.id)}" type="button" title="Ẩn khỏi danh sách (dự án vẫn giữ trong Thư viện)">✕</button>` : ""}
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
          </div>
          ${renderStageChips(job.stages)}
          ${remErrs}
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
    $("jobsList").querySelectorAll("[data-dismiss]").forEach((btn) => {
      btn.addEventListener("click", () => handleDismissJob(btn.dataset.dismiss));
    });
    $("jobsList").querySelectorAll("[data-review-script]").forEach((btn) => {
      btn.addEventListener("click", () => openScriptEditor(btn.dataset.reviewScript));
    });
    $("jobsList").querySelectorAll("[data-retry]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          await api(`/api/jobs/${btn.dataset.retry}/retry`, {
            method: "POST",
            body: JSON.stringify({
              fromStep: btn.dataset.from || undefined,
              modelBuild: $("inModelBuild").value,
              quality: $("inQuality").value,
            }),
          });
          toast(`Đang chạy lại từ bước ${btn.dataset.from || "đầu"}...`);
          await refreshJobs({ notifyDone: false });
        } catch (err) { toast(err.message, 4500); }
      });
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
        if (j && j.type === "tts" && j.result && j.result.tts) {
          switchTab("tts");
          showTtsResult(j.result.tts, true);
        } else if (j && j.result && j.result.project) {
          openProjectPreview(j.result.project, j.result.project.hasMp4 ? "mp4" : "html");
        }
      });
    });
    renderTtsJobCard();
  }

  async function refreshJobs({ notifyDone = true } = {}) {
    try {
      const data = await api("/api/jobs");
      const list = data.jobs || [];
      for (const j of list) {
        if (j.status === "waiting_approval" && !state.knownWaitingIds.has(j.id)) {
          state.knownWaitingIds.add(j.id);
          if (notifyDone) {
            toast("Kịch bản đã viết xong! Mời bạn xem và duyệt.");
            openScriptEditor(j.slug);
            refreshLibrary();
          }
        } else if (j.status === "done" && !state.knownDoneIds.has(j.id)) {
          state.knownDoneIds.add(j.id);
          if (notifyDone) {
            if (j.type === "tts" && j.result && j.result.tts) {
              showTtsResult(j.result.tts, false);
              loadTtsHistory();
              toast(`Đã tạo xong file MP3: ${j.result.tts.title}!`);
            } else {
              if (j.result && j.result.project) {
                if (j.slug === state.scriptSlug) closeScriptEditor();
                openProjectPreview(j.result.project, j.result.project.hasMp4 ? "mp4" : "html");
              }
              const hasMp4 = !!(j.result && j.result.project && j.result.project.hasMp4);
              toast(j.type === "render" ? "Xuất MP4 hoàn tất! Bấm Tải MP4 để lưu." : hasMp4 ? "Hoàn tất video MP4!" : "Bản xem trước HTML đã sẵn sàng! Xem/sửa rồi bấm Xuất MP4.");
              refreshLibrary();
            }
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

      const newestQuota = list.find((j) => j.quotaAfter && j.quotaAfter.ok);
      if (newestQuota && (!state.usage || (newestQuota.quotaAfter.fetchedAt || "") > (state.usage.fetchedAt || ""))) {
        renderQuota(newestQuota.quotaAfter);
      }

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

  async function handleDismissJob(jobId) {
    state.hiddenJobIds.add(jobId);
    renderJobs();
    try {
      await api(`/api/jobs/${jobId}/dismiss`, { method: "POST" });
      state.hiddenJobIds.delete(jobId);
      await refreshJobs({ notifyDone: false });
    } catch (err) {
      state.hiddenJobIds.delete(jobId);
      renderJobs();
      toast("Cần khởi động lại node studio/server.mjs để lưu trạng thái ẩn vĩnh viễn.", 4500);
    }
  }

  async function handleClearFinishedJobs() {
    const ids = state.jobs
      .filter((j) => j.status === "done" || j.status === "error" || j.status === "cancelled")
      .map((j) => j.id);
    ids.forEach((id) => state.hiddenJobIds.add(id));
    renderJobs();
    try {
      await api("/api/jobs/clear-finished", { method: "POST" });
      ids.forEach((id) => state.hiddenJobIds.delete(id));
      toast("Đã dọn danh sách tác vụ (dự án vẫn giữ nguyên trong Thư viện).");
      await refreshJobs({ notifyDone: false });
    } catch (err) {
      ids.forEach((id) => state.hiddenJobIds.delete(id));
      renderJobs();
      toast("Cần khởi động lại node studio/server.mjs để lưu trạng thái ẩn vĩnh viễn.", 4500);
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
            ${p.jobStatus === "waiting_approval" && p.hasKichBan ? `<button class="btn btn-sm btn-primary" data-review-proj="${escapeHtml(p.slug)}" type="button">Duyệt kịch bản</button>` : ""}
            ${p.hasHtml || p.hasMp4 ? `<button class="btn btn-sm btn-teal" data-open="${escapeHtml(p.slug)}" type="button">Xem &amp; Sửa</button>` : ""}
            ${p.mp4Url ? `<a class="btn btn-sm btn-cream" href="${escapeHtml(p.mp4Url)}?dl=1" download="${escapeHtml(p.mp4Name || "")}">Tải MP4</a>` : ""}
            ${p.busyJobId
              ? `<button class="btn btn-sm btn-gold" data-stop-proj="${escapeHtml(p.busyJobId)}" type="button">■ Dừng</button>`
              : `<button class="btn btn-sm btn-danger" data-del="${escapeHtml(p.slug)}" data-title="${escapeHtml(p.title)}" type="button">Xoá</button>`}
          </div>
        </div>
      </article>
    `).join("");

    grid.querySelectorAll("[data-review-proj]").forEach((btn) => {
      btn.addEventListener("click", () => {
        switchTab("create");
        openScriptEditor(btn.dataset.reviewProj);
      });
    });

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
      toast("Hãy nhập ý tưởng ngắn (ít nhất 5 ký tự) nhé.");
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
          loaiVideo: $("inLoaiVideo").value,
          style: $("inStyle").value,
          preset: $("inPreset").value,
          aspect: state.aspect,
          durationMode: state.durationMode,
          duration: state.duration,
          voiceMode: $("inVoice").value,
          bgm: $("inBgm").value,
          modelScript: $("inModelScript").value,
          modelBuild: $("inModelBuild").value,
          quality: $("inQuality").value,
          subtitles: $("inSubtitles").checked,
          aiReview: $("inAiReview") ? $("inAiReview").checked : true,
          autoApprove: ($("inApprovalMode") ? $("inApprovalMode").value : "auto") !== "manual",
          autoRender: !!($("inAutoRender") && $("inAutoRender").checked),
        }),
      });
      const isAuto = ($("inApprovalMode") ? $("inApprovalMode").value : "auto") !== "manual";
      const autoRender = !!($("inAutoRender") && $("inAutoRender").checked);
      toast(isAuto
        ? (autoRender ? "Đã gửi tạo video tự động (chạy thẳng tới MP4)!" : "Đã gửi tạo video tự động (dừng ở bản xem trước HTML)!")
        : "Đã gửi bước 1: AGY đang viết kịch bản để bạn duyệt!");
      await refreshJobs({ notifyDone: false });
      $("jobsCard").scrollIntoView({ behavior: "smooth", block: "nearest" });
    } catch (err) {
      toast(err.message, 4500);
    }
  }

  async function handleCloneAspect() {
    const p = state.currentProject;
    if (!p || !p.hasKichBan || !p.hasThoiGian) return toast("Cần project có kich-ban.json và thoi-gian.json.");
    const targetAspect = p.aspect === "9:16" ? "16:9" : "9:16";
    try {
      await api(`/api/projects/${p.slug}/clone-aspect`, {
        method: "POST",
        body: JSON.stringify({
          targetAspect,
          modelBuild: $("inModelBuild").value,
          quality: $("inQuality").value,
          aiReview: $("inAiReview") ? $("inAiReview").checked : true,
          autoRender: !!($("inAutoRender") && $("inAutoRender").checked),
        }),
      });
      toast(`Đang tạo bản ${targetAspect} mới (dùng lại kịch bản & giọng đọc)!`);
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
        body: JSON.stringify({
          slug: p.slug,
          prompt,
          modelBuild: $("inModelBuild").value,
          aiReview: $("inAiReview") ? $("inAiReview").checked : true,
        }),
      });
      $("inEditPrompt").value = "";
      toast("Đã gửi yêu cầu sửa & kiểm tra hình vào Tiến trình!");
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

  // --- Tab 4: Text -> MP3 (OmniVoice) ---
  function updateTtsTextStats() {
    const el = $("ttsText");
    const st = $("ttsTextStats");
    if (!el || !st) return;
    const raw = el.value.trim();
    const chars = raw.length;
    const words = raw ? raw.split(/\s+/).length : 0;
    const speed = Number(($("ttsSpeed") && $("ttsSpeed").value) || 1) || 1;
    const estSec = words ? Math.max(1, Math.round(words / (3.6 * speed))) : 0;
    const chunks = raw ? Math.max(1, Math.ceil(chars / 200)) : 0;
    st.textContent = `${chars.toLocaleString("vi-VN")} ký tự · ${words.toLocaleString("vi-VN")} từ${chunks ? ` · ~${chunks} đoạn · ước tính ~${estSec} giây` : " · ước tính ~0 giây"}`;
  }

  function setTtsVoiceMode(mode) {
    state.ttsVoiceMode = mode === "upload" ? "upload" : "builtin";
    document.querySelectorAll("[data-tts-mode]").forEach((b) => {
      b.classList.toggle("active", b.dataset.ttsMode === state.ttsVoiceMode);
    });
    if ($("ttsBuiltinPanel")) $("ttsBuiltinPanel").classList.toggle("hidden", state.ttsVoiceMode !== "builtin");
    if ($("ttsUploadPanel")) $("ttsUploadPanel").classList.toggle("hidden", state.ttsVoiceMode !== "upload");
  }

  function syncSelectedBuiltinVoice() {
    const sel = $("ttsVoiceSelect");
    if (!sel) return;
    const v = state.voices.find((x) => x.id === sel.value) || state.voices[0];
    if (!v) {
      if ($("ttsVoiceMeta")) $("ttsVoiceMeta").textContent = "Chưa có giọng mẫu trong studio/voices/.";
      if ($("ttsVoicePreview")) $("ttsVoicePreview").removeAttribute("src");
      if ($("ttsBuiltinTranscript")) $("ttsBuiltinTranscript").value = "";
      return;
    }
    if ($("ttsVoiceMeta")) {
      $("ttsVoiceMeta").textContent = `Thời lượng mẫu: ${v.duration ? `${v.duration.toFixed(1)}s` : "?"} · 24 kHz mono WAV`;
    }
    const audio = $("ttsVoicePreview");
    if (audio && audio.getAttribute("src") !== v.previewUrl) {
      audio.src = v.previewUrl;
    }
    if ($("ttsBuiltinTranscript")) $("ttsBuiltinTranscript").value = v.transcript || "";
  }

  async function loadVoices() {
    try {
      const data = await api("/api/voices");
      state.voices = data.voices || [];
      const sel = $("ttsVoiceSelect");
      if (!sel) return;
      const prev = sel.value;
      fillSelect("ttsVoiceSelect", state.voices.map((v) => ({
        id: v.id,
        label: `${v.label}${v.duration ? ` (${v.duration.toFixed(1)}s)` : ""}`,
      })));
      if (prev && state.voices.some((v) => v.id === prev)) sel.value = prev;
      syncSelectedBuiltinVoice();
    } catch (err) {
      toast(`Không tải được danh sách giọng: ${err.message}`, 4500);
    }
  }

  async function handleSaveVoiceTranscript() {
    const sel = $("ttsVoiceSelect");
    const vid = sel ? sel.value : "";
    const txt = ($("ttsBuiltinTranscript") ? $("ttsBuiltinTranscript").value : "").trim();
    if (!vid) return;
    if (!txt) return toast("Transcript không được để trống.");
    try {
      const data = await api(`/api/voices/${encodeURIComponent(vid)}/transcript`, {
        method: "PUT",
        body: JSON.stringify({ transcript: txt }),
      });
      const idx = state.voices.findIndex((x) => x.id === vid);
      if (idx >= 0 && data.voice) state.voices[idx] = data.voice;
      toast("Đã lưu transcript cho giọng mẫu!");
    } catch (err) {
      toast(err.message, 4500);
    }
  }

  async function handleUploadRefFile(file) {
    if (!file) return;
    const statusEl = $("ttsUploadStatus");
    const wrap = $("ttsUploadPreviewWrap");
    if (file.size > 20 * 1024 * 1024) {
      toast("File quá lớn (tối đa 20 MB).", 4500);
      return;
    }
    state.ttsRefUploading = true;
    state.ttsRefId = null;
    if ($("btnTtsGenerate")) $("btnTtsGenerate").disabled = true;
    if (wrap) wrap.classList.add("hidden");
    if (statusEl) {
      statusEl.classList.remove("hidden");
      statusEl.textContent = `Đang tải "${file.name}", cắt 7 giây và nhận diện lời nói bằng Whisper cục bộ...`;
    }
    try {
      const res = await fetch(`/api/tts/upload-ref?name=${encodeURIComponent(file.name)}`, {
        method: "POST",
        headers: { "Content-Type": "application/octet-stream" },
        body: file,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
      state.ttsRefId = data.refId;
      if (statusEl) statusEl.classList.add("hidden");
      if (wrap) wrap.classList.remove("hidden");
      if ($("ttsUploadInfo")) {
        const fb = data.usedFallback
          ? " · (đoạn 1–8s bị lặng, đã tự chọn đoạn nói rõ hơn)"
          : "";
        $("ttsUploadInfo").textContent = `Đã cắt: ${Number(data.startSec || 0).toFixed(1)}s → ${Number(data.endSec || 0).toFixed(1)}s (${Number(data.duration || 0).toFixed(1)}s / gốc ${Number(data.sourceDuration || 0).toFixed(1)}s)${fb}`;
      }
      if ($("ttsUploadPreview")) $("ttsUploadPreview").src = `${data.previewUrl}?t=${Date.now()}`;
      if ($("ttsUploadTranscript")) $("ttsUploadTranscript").value = data.transcript || "";
      toast("Đã cắt giọng mẫu 7 giây & nhận diện transcript!");
    } catch (err) {
      if (statusEl) statusEl.textContent = `Lỗi: ${err.message}`;
      toast(`Tải giọng mẫu thất bại: ${err.message}`, 5000);
    } finally {
      state.ttsRefUploading = false;
      if ($("btnTtsGenerate")) $("btnTtsGenerate").disabled = false;
    }
  }

  function showTtsResult(rec, autoPlay = false) {
    if (!rec) return;
    state.ttsCurrentResult = rec;
    const card = $("ttsResultCard");
    if (!card) return;
    card.classList.remove("hidden");
    $("ttsResultTitle").textContent = rec.title || "File MP3";
    $("ttsResultMeta").innerHTML = [
      rec.voiceLabel ? `<span class="tag">${escapeHtml(rec.voiceLabel)}</span>` : "",
      rec.duration ? `<span class="tag ok">${Number(rec.duration).toFixed(1)}s</span>` : "",
      rec.sizeBytes ? `<span class="tag">${fmtBytes(rec.sizeBytes)}</span>` : "",
      rec.speed && Math.abs(rec.speed - 1) >= 0.02 ? `<span class="tag">${rec.speed}x</span>` : "",
      rec.chunks ? `<span class="tag">${rec.chunks} đoạn</span>` : "",
    ].filter(Boolean).join("");
    const audio = $("ttsResultAudio");
    audio.src = rec.url;
    if (autoPlay) audio.play().catch(() => {});
    const dl = $("btnTtsDownload");
    dl.href = `${rec.url}?dl=1`;
    dl.download = rec.fileName || "audio.mp3";
  }

  function renderTtsJobCard() {
    const emptyEl = $("ttsJobEmpty");
    const listEl = $("ttsJobList");
    if (!emptyEl || !listEl) return;
    const ttsJobs = state.jobs.filter((j) =>
      j.type === "tts" && (j.status === "running" || j.status === "queued" || (!j.dismissedAt && !state.hiddenJobIds.has(j.id)))
    ).slice(0, 5);
    if (!ttsJobs.length) {
      emptyEl.classList.remove("hidden");
      listEl.innerHTML = "";
      return;
    }
    emptyEl.classList.add("hidden");
    listEl.innerHTML = ttsJobs.map((job) => {
      const canStop = job.status === "running" || job.status === "queued";
      const canDismiss = job.status === "done" || job.status === "error" || job.status === "cancelled";
      const barCol = job.status === "error" ? "#b93832" : job.status === "cancelled" ? "#8c7f70" : job.status === "done" ? "#3f8d7c" : "#5fb7a5";
      return `
        <div class="job-item status-${escapeHtml(job.status)}">
          <div class="job-item-head">
            <span class="job-item-title">${escapeHtml(job.title || "MP3")}</span>
            <div class="job-item-actions">
              ${statusBadge(job)}
              ${canStop ? `<button class="btn btn-sm btn-danger" data-tts-cancel="${escapeHtml(job.id)}" type="button">■ Dừng</button>` : ""}
              ${job.status === "done" && job.result && job.result.tts ? `<button class="btn btn-sm btn-teal" data-tts-open="${escapeHtml(job.id)}" type="button">Nghe</button>` : ""}
              ${canDismiss ? `<button class="btn-dismiss" data-tts-dismiss="${escapeHtml(job.id)}" type="button" title="Ẩn khỏi danh sách">✕</button>` : ""}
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
            <span class="metric-pill">⏱ <strong${job.status === "running" && job.startedAt ? ` data-job-start="${escapeHtml(job.startedAt)}"` : ""}>${job.startedAt ? fmtDurationMs(job.status === "running" ? Date.now() - Date.parse(job.startedAt) : (job.totalDurationMs || 0)) : "0.0s"}</strong></span>
            ${job.status === "running" ? `<span class="metric-pill">OmniVoice · cục bộ</span>` : ""}
          </div>
        </div>
      `;
    }).join("");

    listEl.querySelectorAll("[data-tts-cancel]").forEach((b) => b.addEventListener("click", () => handleCancelJob(b.dataset.ttsCancel)));
    listEl.querySelectorAll("[data-tts-dismiss]").forEach((b) => b.addEventListener("click", () => handleDismissJob(b.dataset.ttsDismiss)));
    listEl.querySelectorAll("[data-tts-open]").forEach((b) => b.addEventListener("click", () => {
      const j = state.jobs.find((x) => x.id === b.dataset.ttsOpen);
      if (j && j.result && j.result.tts) showTtsResult(j.result.tts, true);
    }));
  }

  async function handleTtsGenerate() {
    if (state.ttsRefUploading) return toast("Chờ cắt xong file giọng mẫu đã nhé!");
    const text = ($("ttsText") ? $("ttsText").value : "").trim();
    if (!text) return toast("Hãy nhập nội dung cần chuyển thành MP3.");
    const body = {
      title: ($("ttsTitle") ? $("ttsTitle").value : "").trim(),
      text,
      voiceMode: state.ttsVoiceMode,
      speed: Number(($("ttsSpeed") && $("ttsSpeed").value) || 1),
      gapSentence: Number(($("ttsGapSentence") && $("ttsGapSentence").value) || 0.28),
      gapParagraph: Number(($("ttsGapParagraph") && $("ttsGapParagraph").value) || 0.55),
    };
    if (state.ttsVoiceMode === "upload") {
      if (!state.ttsRefId) return toast("Hãy tải một file giọng mẫu lên trước.");
      const refTr = ($("ttsUploadTranscript") ? $("ttsUploadTranscript").value : "").trim();
      if (!refTr) return toast("Hãy nhập nội dung chữ khớp với đoạn audio mẫu 7s.");
      body.refId = state.ttsRefId;
      body.refTranscript = refTr;
    } else {
      const vid = $("ttsVoiceSelect") ? $("ttsVoiceSelect").value : "";
      if (!vid) return toast("Chưa chọn giọng đọc mẫu.");
      body.voiceId = vid;
    }
    try {
      await api("/api/tts/generate", { method: "POST", body: JSON.stringify(body) });
      toast("Đã xếp hàng chuyển đổi văn bản sang MP3!");
      await refreshJobs({ notifyDone: false });
      $("ttsJobCard").scrollIntoView({ behavior: "smooth", block: "nearest" });
    } catch (err) {
      toast(err.message, 5000);
    }
  }

  async function loadTtsHistory() {
    const listEl = $("ttsHistoryList");
    if (!listEl) return;
    try {
      const data = await api("/api/tts/history");
      state.ttsHistory = data.items || [];
      if (!state.ttsHistory.length) {
        listEl.innerHTML = `<div class="jobs-empty">Chưa có file MP3 nào được tạo.</div>`;
        return;
      }
      listEl.innerHTML = state.ttsHistory.map((it) => `
        <div class="tts-hist-item">
          <div class="tts-hist-head">
            <span class="tts-hist-title">${escapeHtml(it.title || it.fileName)}</span>
            <span class="muted" style="font-size:11.5px">${fmtDate(it.createdAt)}</span>
          </div>
          <div class="tts-hist-snippet">${escapeHtml(it.textSnippet || "")}</div>
          <div class="tts-hist-meta">
            <span>${escapeHtml(it.voiceLabel || "")}</span>
            <span>· ${Number(it.duration || 0).toFixed(1)}s</span>
            <span>· ${fmtBytes(it.sizeBytes)}</span>
            ${it.speed && Math.abs(it.speed - 1) >= 0.02 ? `<span>· ${it.speed}x</span>` : ""}
          </div>
          <div class="tts-hist-actions">
            <button class="btn btn-sm btn-teal" data-hist-play="${escapeHtml(it.id)}" type="button">▶ Nghe</button>
            <a class="btn btn-sm btn-cream" href="${escapeHtml(it.url)}?dl=1" download="${escapeHtml(it.fileName)}">⬇ Tải MP3</a>
            <button class="btn btn-sm btn-danger" data-hist-del="${escapeHtml(it.id)}" type="button">Xoá</button>
          </div>
        </div>
      `).join("");
      listEl.querySelectorAll("[data-hist-play]").forEach((b) => b.addEventListener("click", () => {
        const rec = state.ttsHistory.find((x) => x.id === b.dataset.histPlay);
        if (rec) showTtsResult(rec, true);
      }));
      listEl.querySelectorAll("[data-hist-del]").forEach((b) => b.addEventListener("click", async () => {
        const id = b.dataset.histDel;
        try {
          await api(`/api/tts/history/${encodeURIComponent(id)}`, { method: "DELETE" });
          if (state.ttsCurrentResult && state.ttsCurrentResult.id === id) {
            $("ttsResultAudio").pause();
            $("ttsResultCard").classList.add("hidden");
            state.ttsCurrentResult = null;
          }
          toast("Đã xoá file MP3.");
          loadTtsHistory();
        } catch (err) { toast(err.message, 4500); }
      }));
    } catch (err) {
      listEl.innerHTML = `<div class="jobs-empty">Không tải được lịch sử: ${escapeHtml(err.message)}</div>`;
    }
  }

  // --- Wire events ---
  async function init() {
    document.querySelectorAll(".tab").forEach((b) => b.addEventListener("click", () => switchTab(b.dataset.tab)));
    document.querySelectorAll(".choice-card").forEach((b) => b.addEventListener("click", () => { setAspect(b.dataset.aspect); saveDraft(); }));
    document.querySelectorAll("#durationChips .chip").forEach((c) => c.addEventListener("click", () => { setDuration(c.dataset.dur); saveDraft(); }));
    document.querySelectorAll(".q-chip").forEach((c) => c.addEventListener("click", () => { $("inEditPrompt").value = c.dataset.q; $("inEditPrompt").focus(); }));
    document.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", () => $(b.dataset.close).classList.add("hidden")));

    ["inTitle", "inPrompt", "inLoaiVideo", "inStyle", "inPreset", "inVoice", "inBgm", "inModelScript", "inModelBuild", "inApprovalMode", "inSubtitles", "inAiReview", "inAutoRender"].forEach((id) => {
      if (!$(id)) return;
      $(id).addEventListener("input", () => { saveDraft(); if (id === "inApprovalMode" || id === "inAutoRender" || id === "inAiReview") syncApprovalModeUi(); });
      $(id).addEventListener("change", () => { saveDraft(); if (id === "inApprovalMode" || id === "inAutoRender" || id === "inAiReview") syncApprovalModeUi(); });
    });

    // Ẩn nút & toàn bộ báo cáo lỗi kiểm tra hình trên giao diện (log đầy đủ vẫn ghi vào projects/<slug>/studio-log.txt)
    applyShowReports(false);
    if ($("inShowReports")) {
      $("inShowReports").addEventListener("change", (e) => applyShowReports(e.target.checked));
    }
    syncApprovalModeUi();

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
    $("btnCloneAspect").addEventListener("click", handleCloneAspect);
    $("btnOpenScript").addEventListener("click", () => { if (state.currentProject) openScriptEditor(state.currentProject.slug); });
    $("btnCloseScript").addEventListener("click", closeScriptEditor);
    $("btnKbSave").addEventListener("click", () => saveScript());
    $("btnKbRewrite").addEventListener("click", handleRewriteScript);
    $("btnKbApprove").addEventListener("click", handleApproveScript);
    $("btnAddShot").addEventListener("click", () => {
      if (!state.scriptData) return;
      const idx = (state.scriptData.cuMay || []).length + 1;
      const prev = state.scriptData.cuMay[idx - 2];
      const nextAngle = prev && prev.gocMay === "toan" ? "trung" : "toan";
      state.scriptData.cuMay.push({
        ma: `m${Date.now().toString(36).slice(-3)}`,
        gocMay: nextAngle,
        diaDiem: prev ? prev.diaDiem : "lopHoc",
        thayGi: "Mô tả khung hình...",
        hanhDong: "Hành động chính...",
        tuongTac: "không có",
        mayDiChuyen: "Đứng yên",
        cauThoai: [],
        thoiLuongToiThieu: 2.5,
      });
      renderScriptEditor();
    });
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

    $("btnClearFinished").addEventListener("click", handleClearFinishedJobs);

    $("btnShareLan").addEventListener("click", openShareModal);
    if ($("btnRefreshQuota")) $("btnRefreshQuota").addEventListener("click", () => refreshQuota(true));
    $("btnRefreshLib").addEventListener("click", refreshLibrary);
    $("libSearch").addEventListener("input", renderLibrary);
    $("btnConfirmDelete").addEventListener("click", handleConfirmDelete);

    // Tab 4: Text -> MP3 listeners
    document.querySelectorAll("[data-tts-mode]").forEach((b) => {
      b.addEventListener("click", () => setTtsVoiceMode(b.dataset.ttsMode));
    });
    if ($("ttsText")) $("ttsText").addEventListener("input", updateTtsTextStats);
    if ($("ttsSpeed")) $("ttsSpeed").addEventListener("change", updateTtsTextStats);
    if ($("btnTtsClear")) {
      $("btnTtsClear").addEventListener("click", () => {
        if ($("ttsTitle")) $("ttsTitle").value = "";
        if ($("ttsText")) $("ttsText").value = "";
        updateTtsTextStats();
      });
    }
    if ($("ttsVoiceSelect")) $("ttsVoiceSelect").addEventListener("change", syncSelectedBuiltinVoice);
    if ($("btnSaveVoiceTxt")) $("btnSaveVoiceTxt").addEventListener("click", handleSaveVoiceTranscript);
    if ($("ttsRefFile")) {
      $("ttsRefFile").addEventListener("change", (e) => {
        const f = e.target.files && e.target.files[0];
        if (f) handleUploadRefFile(f);
      });
    }
    if ($("btnTtsGenerate")) $("btnTtsGenerate").addEventListener("click", handleTtsGenerate);
    if ($("btnTtsRefreshHist")) $("btnTtsRefreshHist").addEventListener("click", loadTtsHistory);
    updateTtsTextStats();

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
      fillSelect("inModelScript", info.models);
      fillSelect("inModelBuild", info.models);
      for (const id of ["inModelScript", "inModelBuild"]) {
        if (info.models.some((m) => m.id === "gemini-helium-medium")) $(id).value = "gemini-helium-medium";
      }
      loadDraft();
    } catch (err) {
      toast(`Không kết nối được server: ${err.message}`, 5000);
    }

    await refreshLibrary();
    // Load existing jobs silently so F5 restores running/queued/waiting_approval tasks without re-popping old toasts!
    await refreshJobs({ notifyDone: false });
    state.jobs.forEach((j) => {
      if (j.status === "done" || j.status === "error" || j.status === "cancelled") state.knownDoneIds.add(j.id);
      if (j.status === "waiting_approval") state.knownWaitingIds.add(j.id);
    });
  }

  init();
})();
