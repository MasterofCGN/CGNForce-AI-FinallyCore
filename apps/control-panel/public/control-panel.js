(() => {
  "use strict";

  const TOKEN_KEY = "cgn.accessToken";
  const API_BASE_KEY = "cgn.apiBaseUrl";
  const APP_VERSION = document.querySelector('meta[name="application-version"]')?.content || "0.6.3";
  const RELEASES_API = "https://api.github.com/repos/MasterofCGN/CGNForce-AI-FinallyCore/releases";
  let latestUpdateUrl = "";
  let deferredInstallPrompt = null;
  const modules = [
    { slug: "cgn-ai-center", name: "CGN AI Center", symbol: "⌘", color: "var(--cyan)" },
    { slug: "artifact-hub", name: "Artifact Hub", symbol: "◈", color: "var(--gold)" },
    { slug: "tool-broker", name: "CGN Tool Broker", symbol: "⌘", color: "var(--cyan)" },
    { slug: "cgnflow-auto-gen", name: "CGNFlow Auto Gen", symbol: "▶", color: "var(--blue)" },
    { slug: "cgnmeta-auto-bot", name: "CGNMeta Auto Bot", symbol: "↗", color: "var(--magenta)" },
    { slug: "cgnreel-auto-bot", name: "CGNReel Auto Bot", symbol: "▣", color: "var(--cyan)" },
    { slug: "cgn-multiphone-manager", name: "CGN Multiphone Manager", symbol: "▣", color: "var(--blue)" },
    { slug: "cgnpettransform", name: "CGN PetTransform", symbol: "✂", color: "var(--magenta)" },
    { slug: "ai-image-studio", name: "AI Image Studio", symbol: "✦", color: "var(--gold)" },
    { slug: "feline-universe", name: "Feline Universe", symbol: "✳", color: "var(--gold)" },
    { slug: "media-qc-checker", name: "Media QC Checker", symbol: "✓", color: "var(--blue)" },
    { slug: "publish-telemetry", name: "Publish Telemetry", symbol: "⌁", color: "var(--magenta)" },
    { slug: "grooming-bridge", name: "Grooming Bridge", symbol: "⌘", color: "var(--cyan)" }
  ];

  const studioWorkspaces = [
    { id:"cgnmeta", name:"CGNMeta", subtitle:"Affiliate Commerce Studio", description:"จัดการสินค้า แคมเปญ และลิงก์ Affiliate ผ่าน Partner API ที่ได้รับอนุญาต", tasks:[{type:"cgnmeta.sync_products",label:"ซิงก์ข้อมูลสินค้า"},{type:"cgnmeta.create_affiliate_links",label:"สร้าง Affiliate Links"},{type:"cgnmeta.draft_campaign",label:"ร่างแคมเปญ"}], accent:"#ff69c8", icon:"<svg viewBox='0 0 24 24' aria-hidden='true'><path d='M3 8h18l-1.5 12h-15z'/><path d='M8 8a4 4 0 0 1 8 0M8 13h8M10 17h4'/></svg>", tags:["Product Sync","Campaign Draft","Affiliate Links"], detail:"วางแผนแคมเปญ ตรวจข้อมูลสินค้า และเตรียมโพสต์สำหรับช่องทาง Affiliate" },
    { id:"cgnflow", name:"CGNFlow", subtitle:"AI Film & Production Studio", description:"พัฒนาแนวคิด บทภาพยนตร์ ฉาก และงานผลิตวิดีโอแบบเป็นขั้นตอน", tasks:[{type:"cgnflow.create_film",label:"สร้างงานภาพยนตร์"}], accent:"#65dff5", icon:"<svg viewBox='0 0 24 24' aria-hidden='true'><rect x='3' y='5' width='18' height='14' rx='2'/><path d='m10 9 5 3-5 3zM7 2v3m10-3v3M7 19v3m10-3v3'/></svg>", tags:["Story & Script","Scene Planning","Film Render"], detail:"ออกแบบเรื่องราว สร้าง Scene Plan และส่งงานผลิตไปยัง media worker" },
    { id:"cgnreel", name:"CGNReel", subtitle:"Short-form Video Studio", description:"จัดเตรียมคลิปสั้น แนวตั้ง คำบรรยาย และคิวเผยแพร่", tasks:[{type:"cgnreel.render_reel",label:"เรนเดอร์คลิปสั้น"}], accent:"#9d8cff", icon:"<svg viewBox='0 0 24 24' aria-hidden='true'><rect x='6' y='2' width='12' height='20' rx='3'/><path d='M10 6h4m-4 12h4m-1-8 3 2-3 2z'/></svg>", tags:["Vertical Video","Captions","Publish Approval"], detail:"วางแผนคลิปสั้น ปรับรูปแบบแนวตั้ง และตรวจอนุมัติก่อนเผยแพร่จริง" },
    { id:"feline-universe", name:"Feline Universe", subtitle:"Character & Story Universe", description:"สร้าง Character Bible วางตอน และจัดการความต่อเนื่องของจักรวาลเรื่องราว", tasks:[{type:"feline.create_episode",label:"สร้างตอนใหม่"}], accent:"#f2c56a", icon:"<svg viewBox='0 0 24 24' aria-hidden='true'><path d='m4 10 1-6 5 4h4l5-4 1 6v5a8 8 0 0 1-16 0z'/><path d='M9 13h.01M15 13h.01M10 17q2 2 4 0'/></svg>", tags:["Character Bible","Episode Planning","Story Continuity"], detail:"ดูแลตัวละคร โครงเรื่องรายตอน และแนวทางภาพเพื่อรักษาความต่อเนื่องของเรื่อง" },
    { id:"ai-image-studio", name:"AI Image Studio", subtitle:"Image Generation Workspace", description:"เตรียม prompt และส่งงานสร้างภาพผ่าน AI Job Queue โดยใช้ provider และ worker ที่ได้รับอนุมัติ", tasks:[{type:"ai_image.generate",label:"สร้างภาพจาก Prompt"},{type:"ai_image.edit",label:"แก้ไขภาพจากต้นฉบับ"}], accent:"#e7b86d", icon:"✦", tags:["Prompt Builder","Image Generation","Image Editing"], detail:"ออกแบบ Prompt ระบุอัตราส่วนและข้อกำหนดภาพ จากนั้นส่งงานเข้าคิว AI Center เพื่อให้ Worker ที่เปิดใช้งานประมวลผล" },
    { id:"cgnpettransform", name:"CGN PetTransform", subtitle:"Pet Media Transformation", description:"เตรียมงานแปลงภาพสัตว์เลี้ยงและคลิป โดยส่งงานผ่าน AI Job Queue", tasks:[{type:"pet_transform.image",label:"แปลงภาพสัตว์เลี้ยง"}], accent:"#ed86b8", icon:"🐾", tags:["Pet Photo","Video Transform","Style Presets"], detail:"เลือกประเภทสื่อ ใส่ prompt และ preset เพื่อสร้างงานแปลงภาพหรือวิดีโอ โดยต้องมี Worker ที่รองรับ job type นี้" }
  ];
  let selectedStudio = "cgnflow";
  function renderCreativeStudios() {
    const grid = $("#studio-grid");
    if (!grid) return;
    grid.innerHTML = studioWorkspaces.map((studio) => `
      <button class="studio-card" type="button" data-studio="${studio.id}" aria-pressed="${studio.id === selectedStudio}" style="--studio-accent:${studio.accent}">
        <span class="studio-card-icon">${studio.icon}</span>
        <h3>${studio.name}</h3><p>${studio.subtitle}</p>
        <div class="studio-card-foot"><span>OPEN WORKSPACE</span><b>↗</b></div>
      </button>`).join("");
    selectStudio(selectedStudio);
  }
  function selectStudio(id) {
    const studio = studioWorkspaces.find((item) => item.id === id);
    if (!studio) return;
    selectedStudio = id;
    $(".studio-card").forEach((card) => card.setAttribute("aria-pressed", String(card.dataset.studio === id)));
    $("#studio-detail-mark").innerHTML = studio.icon;
    $("#studio-detail-mark").style.color = studio.accent;
    $("#studio-detail-mark").style.borderColor = studio.accent;
    $("#studio-detail-kicker").textContent = studio.subtitle.toUpperCase();
    $("#studio-detail-title").textContent = studio.name + " Studio";
    $("#studio-detail-description").textContent = studio.detail;
    $("#studio-capabilities").innerHTML = studio.tags.map((tag) => `<span>${escapeHtml(tag)}</span>`).join("");
    const taskSelect = $("#studio-task-select");
    taskSelect.innerHTML = studio.tasks.map((task) => `<option value="${escapeHtml(task.type)}">${escapeHtml(task.label)}</option>`).join("");
    taskSelect.dataset.studio = studio.id;
  }

  function studioPayloadTemplate(jobType) {
    const templates = {
      "cgnmeta.sync_products": {keyword:"",page:1,limit:30},
      "cgnmeta.create_affiliate_links": {approved:false,approval_id:"",campaign_id:"",product_ids:[]},
      "cgnmeta.draft_campaign": {platform:"facebook",tone:"helpful",products:[{name:"",price:"",url:""}]},
      "cgnflow.create_film": {brief:"",scenes:[{prompt:"",duration_seconds:5,narration:""}]},
      "cgnreel.render_reel": {source_video:"incoming/source.mp4",start_seconds:0,duration_seconds:20,platform:"reels",topic:""},
      "feline.create_episode": {title:"",brief:"",characters:[{id:"character-1",name:"",description:"",visual_traits:[]}],scenes:[{prompt:"",duration_seconds:5}]},
      "ai_image.generate": {prompt:"",negative_prompt:"",aspect_ratio:"1:1",output_format:"png",count:1},
      "ai_image.edit": {source_media_path:"incoming/source.png",prompt:"",output_format:"png"},
      "pet_transform.image": {source_media_path:"incoming/pet.png",pet_type:"cat",style:"cinematic_portrait",prompt:"",output_format:"png"},
    };
    return JSON.stringify(templates[jobType] || {}, null, 2);
  }

  async function startStudioJob() {
    const studio = studioWorkspaces.find((item) => item.id === selectedStudio);
    if (!studio) return;
    if (!token()) { openModal("connect-modal"); return; }
    try {
      if (!state.projects.length) await loadProjects();
      if (!state.projects.length) throw new Error("ไม่พบโปรเจกต์ใน Registry — สร้างโปรเจกต์ก่อนส่งงาน");
      const projectSelect = $("#job-project");
      const previousProject = projectSelect.value;
      projectSelect.value = "";
      if (previousProject && state.projects.some((project) => project.id === previousProject || project.slug === previousProject)) projectSelect.value = previousProject;
      if (!projectSelect.value && projectSelect.options.length > 1) projectSelect.selectedIndex = 1;
      const jobType = $("#studio-task-select").value;
      $("#job-type").value = jobType;
      $("#job-entity").value = "";
      $("#job-platform").value = studio.id === "cgnreel" ? "reels" : (studio.id === "cgnmeta" ? "facebook" : "internal");
      $("#job-slot").value = "studio-" + studio.id + "-" + new Date().toISOString().slice(0, 10);
      $("#job-payload").value = studioPayloadTemplate(jobType);
      $("#job-form-message").textContent = "แก้ไข Payload ให้เป็นข้อมูลจริงก่อนส่งงาน · Entity ID ต้องไม่ซ้ำใน Slot เดียวกัน";
      $("#job-form-message").className = "form-message";
      openModal("job-modal");
    } catch (error) { showToast(error.message || "เปิดงาน Studio ไม่สำเร็จ", "error"); }
  }

  const workflowModules = [
    { slug: "cgn-ai-center", name: "CGN AI Center", group: "Orchestration", description: "API gateway, auth, job queue และ webhook callbacks", steps: ["รับคำสั่ง", "ตรวจสอบ/จัดคิว", "ส่งต่อ worker"], path: "apps/cgn-ai-center" },
    { slug: "artifact-hub", name: "Artifact Hub", group: "Storage", description: "ลงทะเบียน asset แบบ versioned พร้อม SHA-256 และ metadata", steps: ["รับ metadata", "กำหนด version", "ค้นหา asset"], path: "apps/artifact-hub" },
    { slug: "tool-broker", name: "CGN Tool Broker", group: "Tool Runtime", description: "เครื่องมือ deterministic แบบ allowlist พร้อม audit และ isolated internal network", steps: ["Authenticate", "Validate schema", "Execute allowlisted operation"], path: "apps/tool-broker" },
    { slug: "cgnflow-auto-gen", name: "CGNFlow Auto Gen", group: "Media workflow", description: "สร้างวิดีโอแนวตั้งและงาน film studio", steps: ["AI Scripting", "Scene Gen", "Vertical Render"], path: "workers/cgnflow-auto-gen" },
    { slug: "cgnmeta-auto-bot", name: "CGNMeta Auto Bot", group: "Affiliate workflow", description: "โครง worker สำหรับ affiliate publishing", steps: ["Commission", "Social post", "Product linking"], path: "workers/cgnmeta-auto-bot" },
    { slug: "cgnreel-auto-bot", name: "CGNReel Auto Bot", group: "Media workflow", description: "สร้าง short-form reel และวิดีโอแนวตั้ง", steps: ["Create video", "Cut & effects", "Batch reel"], path: "workers/cgnreel-auto-bot" },
    { slug: "cgn-multiphone-manager", name: "CGN Multiphone Manager", group: "Device workflow", description: "จัดการหลายอุปกรณ์และ screen mirroring", steps: ["Device manager", "Screen mirror", "Screen mirror"], path: null },
    { slug: "cgnpettransform", name: "CGN PetTransform", group: "Media workflow", description: "แนวคิด workflow สำหรับตัดต่อและแปลงคลิป", steps: ["Media transform", "Clip transform", "Auto clip cutting"], path: null },
    { slug: "ai-image-studio", name: "AI Image Studio", group: "Image workflow", description: "แนวคิด workflow สำหรับสร้างและปรับภาพอาหาร", steps: ["Select", "AI generation", "Culinary rendering"], path: null },
    { slug: "publish-telemetry", name: "Publish Telemetry", group: "Publishing operations", description: "ติดตามสถานะ job และผล callback จากคิว AI Center; ยังไม่รายงานยอดเข้าถึงหรือ conversion จากแพลตฟอร์มภายนอก", steps: ["Job status", "Callback audit", "Platform metrics integration"], path: null },
    { slug: "grooming-bridge", name: "Grooming Bridge", group: "Partner integration", description: "พื้นที่เตรียมเชื่อมต่อระบบร้าน Grooming ผ่าน API ที่ได้รับอนุญาต; ยังไม่ส่งข้อมูลไปยังระบบคู่ค้า", steps: ["Connection profile", "Consent & mapping", "Partner API integration"], path: null },
    { slug: "feline-universe", name: "Feline Universe", group: "Story workflow", description: "Character bible, episode planning and story continuity workspace", steps: ["Character Bible", "Episode Planning", "Continuity Review"], path: null }
  ];

  const state = {
    projects: [],
    jobs: [],
    artifacts: [],
    jobFilter: "",
    currentPage: "overview",
    health: null,
    busy: false,
    liveRefreshing: false,
    liveRefreshPending: false,
    dashboardInitialized: false,
    workforceAgents: [],
    workforceIdentity: null,
    workforceRunId: sessionStorage.getItem("cgn.workforceRunId") || null,
    workforceRun: null,
    workforcePollTimer: null,
    workforceLoading: false,
    settingsLoading: false,
    multiPhoneDevices: [],
    multiPhoneBusy: false
  };
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
  const formatDate = (value) => {
    if (!value) return "—";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("th-TH", { dateStyle: "short", timeStyle: "short" });
  };
  const safeHttpUrl = (value) => {
    try {
      const url = new URL(String(value));
      return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
    } catch {
      return null;
    }
  };
  const token = () => sessionStorage.getItem(TOKEN_KEY) || "";
  const normalizeApiBase = (value) => {
    try {
      const url = new URL(value);
      if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) return "";
      return url.origin + url.pathname.replace(/\/+$/, "");
    } catch { return ""; }
  };
  const apiBase = () => normalizeApiBase(localStorage.getItem(API_BASE_KEY) || window.CGN_API_BASE_URL || "");

  function showToast(message, kind = "") {
    const toast = document.createElement("div");
    toast.className = `toast ${kind}`.trim();
    toast.textContent = message;
    $("#toast-region").append(toast);
    window.setTimeout(() => toast.remove(), 4200);
  }

  async function api(path, options = {}) {
    const headers = new Headers(options.headers || {});
    if (options.body && !headers.has("content-type")) headers.set("content-type", "application/json");
    if (token()) headers.set("authorization", `Bearer ${token()}`);
    const base = apiBase();
    const endpoint = base ? base + path : path;
    const method = String(options.method || "GET").toUpperCase();
    const attempts = method === "GET" ? 2 : 1;
    let lastError;
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      try {
        const response = await fetch(endpoint, { ...options, headers, signal: options.signal || AbortSignal.timeout(12000), cache: options.cache || "no-store" });
        const contentType = response.headers.get("content-type") || "";
        const data = contentType.includes("application/json") ? await response.json() : null;
        if (!response.ok) {
          const message = data?.error || `Request failed (${response.status})`;
          if (response.status === 401) setConnected(false);
          if (method === "GET" && attempt + 1 < attempts && response.status >= 500) {
            await new Promise((resolve) => window.setTimeout(resolve, 350 * (attempt + 1)));
            continue;
          }
          throw new Error(message);
        }
        return data;
      } catch (error) {
        lastError = error;
        if (attempt + 1 >= attempts || (error instanceof Error && error.name !== "AbortError" && error.name !== "TimeoutError" && !/fetch|network|load failed/i.test(error.message))) throw error;
        await new Promise((resolve) => window.setTimeout(resolve, 350 * (attempt + 1)));
      }
    }
    throw lastError || new Error("API request failed");
  }

  function setConnected(connected, message = "") {
    const status = $("#gateway-status");
    const light = $("#gateway-indicator");
    const authLabel = $("#auth-label");
    const bannerTitle = $("#banner-title");
    const bannerText = $("#banner-text");
    const telemetry = $("#telemetry-light");
    if (connected) {
      status.textContent = "เชื่อมต่อแล้ว";
      authLabel.textContent = "API เชื่อมต่อแล้ว";
      light.className = "status-light good";
      telemetry.className = "status-light good";
      bannerTitle.textContent = "CGN AI Center พร้อมรับคำสั่ง";
      bannerText.textContent = message || "เชื่อมต่อ API Gateway แล้ว — กำลังโหลดข้อมูลโปรเจกต์และ job queue";
    } else {
      status.textContent = message || (token() ? "Token ใช้งานไม่ได้" : "ยังไม่เชื่อมต่อ");
      authLabel.textContent = token() ? "Token ไม่ถูกต้อง" : "เชื่อมต่อ API";
      light.className = "status-light bad";
      telemetry.className = "status-light bad";
      bannerTitle.textContent = token() ? "เชื่อมต่อไม่สำเร็จ" : "เชื่อมต่อ CGN AI Center";
      bannerText.textContent = message || "ตั้งค่า Supabase access token เพื่อโหลดสถานะจริงและจัดการงาน";
      $("#metric-health").innerHTML = "—<small> / 2</small>";
      $("#metric-health-note").textContent = "Awaiting connection";
      $("#metric-projects").innerHTML = "—<small> modules</small>";
      $("#metric-project-note").textContent = "Connect to load";
      $("#metric-jobs").innerHTML = "—<small> running</small>";
      $("#metric-jobs-note").textContent = "Awaiting connection";
    }
  }

  async function loadHealth() {
    try {
      const result = await api("/health");
      state.health = result;
      const ready = result?.status === "ok" && result?.database === "ok";
      $("#metric-health").innerHTML = `${ready ? "2" : "1"}<small> / 2</small>`;
      $("#metric-health-note").textContent = ready ? "API + Supabase ready" : "Database unavailable";
      if (!token()) {
        $("#gateway-status").textContent = ready ? "API พร้อม · ต้องยืนยันตัวตน" : "ฐานข้อมูลไม่พร้อม";
        $("#gateway-indicator").className = `status-light ${ready ? "good" : "bad"}`;
        $("#telemetry-light").className = `status-light ${ready ? "good" : "bad"}`;
        $("#banner-title").textContent = ready ? "CGN API พร้อมเชื่อมต่อ" : "รอ Supabase database";
        $("#banner-text").textContent = ready
          ? "API ออนไลน์แล้ว — ใส่ access token เพื่อดู registry และจัดการ jobs"
          : "ตรวจสอบ SUPABASE_URL, migration และสถานะฐานข้อมูล";
      }
    } catch (error) {
      state.health = null;
      $("#gateway-status").textContent = "API offline";
      $("#gateway-indicator").className = "status-light bad";
      $("#telemetry-light").className = "status-light bad";
      $("#banner-title").textContent = "ยังติดต่อ API Gateway ไม่ได้";
      $("#banner-text").textContent = error.message || "ตรวจสอบ URL และการ deploy ของ CGN AI Center";
      $("#metric-health").innerHTML = "0<small> / 2</small>";
      $("#metric-health-note").textContent = "API unreachable";
    }
  }

  function renderModuleSidebar() {
    $("#sidebar-modules").innerHTML = modules.map((module) => `
      <button class="nav-item" data-page="${module.slug === "tool-broker" ? "tools" : (["cgnflow-auto-gen","cgnmeta-auto-bot","cgnreel-auto-bot","feline-universe"].includes(module.slug) ? "creative" : "projects")}" title="${escapeHtml(module.name)}">
        <span class="nav-icon">${module.symbol}</span><span>${escapeHtml(module.name)}</span><i class="module-status"></i>
      </button>`).join("");
  }

  function renderWorkflowModules() {
    const container = $("#workflow-module-grid");
    if (!container) return;
    container.innerHTML = workflowModules.map((module) => {
      const project = state.projects.find((item) => item.slug === module.slug);
      const inRepository = Boolean(module.path);
      const registryStatus = project ? `Registry: ${project.status}` : "Not registered in Supabase";
      const implementationStatus = inRepository ? `Repository: ${module.path}` : "Planned · no implementation in repository";
      return `<article class="workflow-module-card panel">
        <div class="workflow-card-head"><span class="section-kicker">${escapeHtml(module.group)}</span><i class="module-status ${project?.status === "active" ? "active" : ""}" title="${escapeHtml(registryStatus)}"></i></div>
        <h3>${escapeHtml(module.name)}</h3>
        <p>${escapeHtml(module.description)}</p>
        <div class="workflow-steps">${module.steps.map((step, index) =>
          `<span>${escapeHtml(step)}${index < module.steps.length - 1 ? "<b>→</b>" : ""}</span>`
        ).join("")}</div>
        <div class="workflow-module-status"><span>${escapeHtml(implementationStatus)}</span><span>${escapeHtml(registryStatus)}</span></div>
      </article>`;
    }).join("");
  }

  function projectInfo(project) {
    const known = modules.find((module) => module.slug === project.slug);
    return known || { name: project.name || project.slug, symbol: "◇", color: "var(--blue)" };
  }

  function renderProjectCards(container, list) {
    if (!list.length) {
      container.innerHTML = `<div class="empty-state"><span class="empty-glyph">⌬</span><strong>ยังไม่มีข้อมูลโปรเจกต์</strong><span>ตรวจสอบ seed.sql และการเชื่อมต่อฐานข้อมูล</span></div>`;
      return;
    }
    container.innerHTML = list.map((project) => {
      const info = projectInfo(project);
      const status = escapeHtml(project.status || "active");
      return `<article class="project-card">
        <div class="project-card-top"><span class="module-badge" style="--module-color:${info.color}">${info.symbol}</span><span class="status-pill ${status}">${status}</span></div>
        <h3>${escapeHtml(info.name)}</h3><p>${escapeHtml(project.slug)}</p>
        <div class="project-card-footer"><span>PROJECT MODULE</span><span>${escapeHtml(project.id || "REGISTRY")}</span></div>
      </article>`;
    }).join("");
  }

  function renderOverviewModules() {
    const list = state.projects.length ? state.projects.slice(0, 8) : modules.slice(0, 8);
    $("#overview-modules").innerHTML = list.map((entry) => {
      const info = projectInfo(entry);
      const status = state.projects.length ? entry.status : "awaiting sync";
      return `<div class="module-card">
        <span class="module-badge" style="--module-color:${info.color}">${info.symbol}</span>
        <span class="module-copy"><strong>${escapeHtml(info.name)}</strong><small>${escapeHtml(entry.slug)}</small></span>
        <i class="module-status ${status === "active" ? "active" : ""}" title="${escapeHtml(status)}"></i>
      </div>`;
    }).join("");
  }

  function renderProjects() {
    $("#project-count").textContent = `${state.projects.length} MODULES`;
    renderProjectCards($("#projects-grid"), state.projects);
    renderOverviewModules();
    renderWorkflowModules();
  }

  function statusPill(status) {
    const value = escapeHtml(status || "unknown");
    return `<span class="status-pill ${value}">${value.replaceAll("_", " ")}</span>`;
  }

  function renderJobsTable(container, jobs) {
    if (!jobs.length) {
      container.innerHTML = `<div class="empty-state"><span class="empty-glyph">⇄</span><strong>ยังไม่มีงานใน Queue</strong><span>สร้าง job ใหม่ หรือเปลี่ยนตัวกรอง</span></div>`;
      return;
    }
    container.innerHTML = `<table><thead><tr><th>JOB ID</th><th>PROJECT / TYPE</th><th>STATUS</th><th>IDEMPOTENCY KEY</th><th>CREATED</th></tr></thead><tbody>
      ${jobs.map((job) => {
        const project = Array.isArray(job.projects) ? job.projects[0] : job.projects;
        return `<tr><td class="mono" title="${escapeHtml(job.id)}"><button class="text-button job-details-button" type="button" data-job-details="${escapeHtml(job.id)}">${escapeHtml(job.id?.slice(0, 8))}…</button></td>
          <td><strong>${escapeHtml(project?.slug || job.project_id?.slice(0, 8) || "—")}</strong><br><span class="table-muted">${escapeHtml(job.job_type)}</span></td>
          <td>${statusPill(job.status)}</td><td class="mono">${escapeHtml(job.idempotency_key)}</td><td class="table-muted">${formatDate(job.created_at)}</td></tr>`;
      }).join("")}
    </tbody></table>`;
  }

  function renderJobs() {
    const running = state.jobs.filter((job) => job.status === "running" || job.status === "queued").length;
    $("#metric-jobs").innerHTML = `${running}<small> running</small>`;
    $("#metric-jobs-note").textContent = `${state.jobs.length} recent jobs`;
    const filtered = state.jobFilter ? state.jobs.filter((job) => job.status === state.jobFilter) : state.jobs;
    renderJobsTable($("#jobs-table"), filtered);
    renderJobEvents();
    renderActivityStream();
    renderQueueSnapshot();
    if (!state.jobs.length) {
      $("#overview-jobs").innerHTML = `<div class="empty-state compact"><span class="empty-glyph">⇄</span><span>ยังไม่มีงานประมวลผล</span></div>`;
      return;
    }
    const latest = state.jobs.slice(0, 3);
    $("#overview-jobs").innerHTML = `<div class="table-wrap"><table><thead><tr><th>JOB</th><th>TYPE</th><th>STATUS</th><th>CREATED</th></tr></thead><tbody>${latest.map((job) =>
      `<tr><td class="mono">${escapeHtml(job.id?.slice(0, 8))}…</td><td>${escapeHtml(job.job_type)}</td><td>${statusPill(job.status)}</td><td class="table-muted">${formatDate(job.created_at)}</td></tr>`
    ).join("")}</tbody></table></div>`;
  }

  function renderQueueSnapshot() {
    const grid = $("#queue-snapshot-grid");
    const alerts = $("#queue-snapshot-alerts");
    if (!grid || !alerts) return;
    const counts = { queued: 0, running: 0, succeeded: 0, failed: 0, dead_letter: 0 };
    const stale = [];
    const now = Date.now();
    for (const job of state.jobs) {
      if (Object.hasOwn(counts, job.status)) counts[job.status] += 1;
      if (job.status === "running") {
        const updated = Date.parse(job.updated_at || job.created_at || "");
        if (Number.isFinite(updated) && now - updated > 900000) stale.push(job);
      }
    }
    const cards = [
      ["QUEUED", counts.queued, "Waiting for worker", counts.queued > 25 ? "warn" : "neutral"],
      ["RUNNING", counts.running, "Active executions", "active"],
      ["SUCCEEDED", counts.succeeded, "Completed in latest 50", "good"],
      ["FAILED", counts.failed, "Failed executions", counts.failed ? "warn" : "good"],
      ["DEAD LETTER", counts.dead_letter, "Requires operator review", counts.dead_letter ? "bad" : "good"]
    ];
    grid.replaceChildren();
    for (const [label, value, note, stateName] of cards) {
      const card = document.createElement("article"); card.className = "queue-snapshot-card";
      const title = document.createElement("span"); title.textContent = label;
      const amount = document.createElement("strong"); amount.textContent = String(value);
      const detail = document.createElement("small"); detail.textContent = note;
      const dot = document.createElement("i"); dot.className = "queue-snapshot-dot " + stateName;
      card.append(title, amount, detail, dot); grid.append(card);
    }
    $("#queue-snapshot-updated").textContent = "LATEST " + state.jobs.length + " · " + new Date().toLocaleTimeString();
    alerts.replaceChildren();
    const issues = [];
    if (counts.dead_letter) issues.push({ level: "critical", message: counts.dead_letter + " dead-letter jobs need inspection" });
    if (counts.failed) issues.push({ level: "warning", message: counts.failed + " failed jobs in the latest result window" });
    if (counts.queued > 25) issues.push({ level: "warning", message: "Queue backlog exceeds 25 jobs in the latest result window" });
    if (stale.length) issues.push({ level: "critical", message: stale.length + " running jobs have not updated for more than 15 minutes" });
    if (!issues.length) { const ok = document.createElement("span"); ok.className = "queue-snapshot-ok"; ok.textContent = "ไม่พบเงื่อนไขผิดปกติในรายการล่าสุด"; alerts.append(ok); }
    else for (const issue of issues) { const row = document.createElement("p"); row.className = "queue-snapshot-alert " + issue.level; row.textContent = issue.message; alerts.append(row); }
  }
  function renderJobEvents() {
    const container = $("#cgn-log-rows");
    if (!state.jobs.length) {
      container.innerHTML = `<div class="empty-state compact">ยังไม่มีเหตุการณ์จาก job ในระบบ</div>`;
      return;
    }
    container.innerHTML = state.jobs.slice(0, 4).map((job) => {
      const eventClass = job.status === "failed" || job.status === "dead_letter" ? "error"
        : job.status === "succeeded" ? "success" : "waiting";
      const eventTime = new Date(job.updated_at || job.created_at);
      const time = Number.isNaN(eventTime.getTime()) ? "—" : eventTime.toLocaleTimeString("en-GB");
      return `<article class="cgn-log-row ${eventClass}"><time>${time}</time><b>${escapeHtml(job.status)}</b><div><strong>${escapeHtml(job.id?.slice(0, 8) || "JOB")}</strong><span>${escapeHtml(job.job_type || "งานประมวลผล")}</span></div></article>`;
    }).join("");
  }

  function renderActivityStream() {
    const container = $("#activity-stream");
    if (!state.jobs.length) {
      container.innerHTML = `<div class="empty-state compact">ยังไม่มีงานในระบบ</div>`;
      return;
    }
    const dots = { failed: "magenta-dot", dead_letter: "magenta-dot", succeeded: "cyan-dot", queued: "gold-dot", running: "gold-dot" };
    container.innerHTML = state.jobs.slice(0, 4).map((job) =>
      `<div class="activity-item"><span class="activity-dot ${dots[job.status] || "cyan-dot"}"></span><div><strong>${escapeHtml(job.job_type || "Job")}: ${escapeHtml(job.status)}</strong><small>${escapeHtml(job.id?.slice(0, 12) || "")}</small></div><time>${escapeHtml(formatDate(job.updated_at || job.created_at))}</time></div>`
    ).join("");
  }

  function renderArtifacts() {
    const container = $("#artifacts-table");
    if (!state.artifacts.length) {
      container.innerHTML = `<div class="empty-state"><span class="empty-glyph">◈</span><strong>ไม่พบ Artifact</strong><span>ลองค้นหาด้วย key อื่น หรือเพิ่ม metadata filter</span></div>`;
      return;
    }
    container.innerHTML = `<table><thead><tr><th>ARTIFACT KEY</th><th>TYPE</th><th>VERSION</th><th>SHA-256</th><th>STORAGE</th></tr></thead><tbody>${state.artifacts.map((artifact) => {
      const storageUrl = safeHttpUrl(artifact.storage_url);
      return `<tr><td class="mono">${escapeHtml(artifact.key)}</td><td>${escapeHtml(artifact.artifact_type)}</td><td class="mono">v${escapeHtml(artifact.version)}</td><td class="mono">${escapeHtml(artifact.sha256?.slice(0, 12))}…</td><td>${storageUrl ? `<a class="text-button" href="${escapeHtml(storageUrl)}" target="_blank" rel="noopener noreferrer">เปิดไฟล์ ↗</a>` : `<span class="table-muted">URL ไม่รองรับ</span>`}</td></tr>`;
    }).join("")}</tbody></table>`;
  }

  const mediaObjectUrls = new Set();

  function clearJobMediaUrls() {
    for (const objectUrl of mediaObjectUrls) URL.revokeObjectURL(objectUrl);
    mediaObjectUrls.clear();
  }

  function appendJobMedia(container, result) {
    if (!result || typeof result !== "object") return;
    const candidates = [];
    for (const key of ["media_urls", "scene_image_urls"]) {
      if (Array.isArray(result[key])) {
        result[key].forEach((url, index) => candidates.push({ label: key === "scene_image_urls" ? `Scene image ${index + 1}` : `Generated image ${index + 1}`, url, kind: "image" }));
      }
    }
    if (typeof result.media_url === "string") candidates.push({ label: "Generated or edited image", url: result.media_url, kind: "image" });
    if (typeof result.video_url === "string") candidates.push({ label: "Rendered video", url: result.video_url, kind: "video" });
    if (!candidates.length) return;

    const heading = document.createElement("h3");
    heading.textContent = "Generated media";
    container.append(heading);
    const grid = document.createElement("div");
    grid.className = "job-media-grid";
    for (const item of candidates) {
      let target;
      try {
        target = new URL(item.url, location.origin);
      } catch {
        continue;
      }
      if (target.origin !== location.origin || !target.pathname.startsWith("/api/v1/media/")) continue;
      const card = document.createElement("article");
      card.className = "job-media-card";
      const title = document.createElement("strong");
      title.textContent = item.label;
      const actions = document.createElement("div");
      actions.className = "job-media-actions";
      const preview = document.createElement("button");
      preview.type = "button";
      preview.className = "secondary-button";
      preview.textContent = item.kind === "video" ? "เล่นวิดีโอ" : "ดูภาพ";
      const download = document.createElement("button");
      download.type = "button";
      download.className = "text-button";
      download.textContent = "ดาวน์โหลด";
      const loadAsset = async (asDownload) => {
        preview.disabled = true;
        download.disabled = true;
        try {
          const response = await fetch(target.href, {
            headers: { authorization: `Bearer ${token()}` },
            signal: AbortSignal.timeout(30000),
            cache: "no-store",
            redirect: "error"
          });
          if (!response.ok) throw new Error(`Media request failed (HTTP ${response.status})`);
          const blob = await response.blob();
          if (!blob.size || blob.size > 250000000) throw new Error("Media file size is invalid");
          const objectUrl = URL.createObjectURL(blob);
          mediaObjectUrls.add(objectUrl);
          if (asDownload) {
            const anchor = document.createElement("a");
            anchor.href = objectUrl;
            anchor.download = target.pathname.split("/").pop() || "cgn-media";
            anchor.click();
          } else {
            const media = document.createElement(item.kind === "video" ? "video" : "img");
            media.className = "job-media-preview";
            if (item.kind === "video") {
              media.controls = true;
              media.preload = "metadata";
            } else {
              media.alt = item.label;
            }
            media.src = objectUrl;
            card.append(media);
          }
        } catch (error) {
          showToast(error instanceof Error ? error.message : "Could not load media", "error");
        } finally {
          preview.disabled = false;
          download.disabled = false;
        }
      };
      preview.addEventListener("click", () => loadAsset(false));
      download.addEventListener("click", () => loadAsset(true));
      actions.append(preview, download);
      card.append(title, actions);
      grid.append(card);
    }
    if (grid.childElementCount) container.append(grid);
  }

  async function loadJobDetails(id) {
    try {
      const job = await api(`/api/v1/jobs/${encodeURIComponent(id)}`);
      const container = $("#job-details-content");
      clearJobMediaUrls();
      container.replaceChildren();
      const details = [
        ["Job ID", job.id],
        ["Status", job.status],
        ["Type", job.job_type],
        ["Created", formatDate(job.created_at)],
        ["Updated", formatDate(job.updated_at)],
        ["Retry count", job.retry_count],
        ["Error", job.error_message || "—"]
      ];
      const list = document.createElement("dl");
      list.className = "job-detail-list";
      for (const [label, value] of details) {
        const term = document.createElement("dt");
        term.textContent = label;
        const description = document.createElement("dd");
        description.textContent = String(value ?? "—");
        list.append(term, description);
      }
      container.append(list);
      if (job.status === "failed" || job.status === "dead_letter") {
        const retry = document.createElement("button");
        retry.type = "button";
        retry.className = "button button-primary job-retry-button";
        const retryLimitReached = Number(job.retry_count || 0) >= 10;
        retry.disabled = retryLimitReached;
        retry.textContent = retryLimitReached ? "Retry limit reached" : "Retry job";
        if (retryLimitReached) retry.title = "10 manual retries have been used; inspect the job before further action";
        retry.addEventListener("click", async () => {
          retry.disabled = true;
          retry.textContent = "Queueing…";
          try {
            const result = await api(`/api/v1/jobs/${encodeURIComponent(job.id)}/retry`, { method: "POST", body: JSON.stringify({}) });
            showToast("Job queued for retry · attempt " + result.retry_count, "success");
            await loadJobs();
            await loadJobDetails(job.id);
          } catch (error) {
            showToast(error instanceof Error ? error.message : "Could not retry job", "error");
            retry.disabled = false;
            retry.textContent = "Retry job";
          }
        });
        container.append(retry);
      }
      appendJobMedia(container, job.result);
      for (const [label, value] of [["Payload", job.payload], ["Result", job.result]]) {
        const heading = document.createElement("h3");
        heading.textContent = label;
        const pre = document.createElement("pre");
        pre.textContent = value == null ? "—" : JSON.stringify(value, null, 2);
        container.append(heading, pre);
      }
      openModal("job-details-modal");
    } catch (error) {
      showToast(error.message, "error");
    }
  }

  async function loadProjects() {
    const data = await api("/api/v1/projects");
    state.projects = data.projects || [];
    $("#metric-projects").innerHTML = `${state.projects.length}<small> modules</small>`;
    $("#metric-project-note").textContent = "Live project registry";
    renderProjects();
    const select = $("#job-project");
    const previous = select.value;
    const options = state.projects.map((project) =>
      `<option value="${escapeHtml(project.slug)}">${escapeHtml(project.name || project.slug)}</option>`
    ).join("");
    select.innerHTML = `<option value="">เลือกโปรเจกต์</option>${options}`;
    if (state.projects.some((project) => project.slug === previous)) select.value = previous;
    const artifactSelect = $("#artifact-project");
    const previousArtifact = artifactSelect.value;
    artifactSelect.innerHTML = `<option value="">เลือกโปรเจกต์</option>${state.projects.map((project) =>
      `<option value="${escapeHtml(project.id)}">${escapeHtml(project.name || project.slug)}</option>`
    ).join("")}`;
    if (state.projects.some((project) => project.id === previousArtifact)) artifactSelect.value = previousArtifact;
    renderWorkflowModules();
  }

  async function loadJobs() {
    const query = new URLSearchParams({ limit: "50" });
    if (state.jobFilter) query.set("status", state.jobFilter);
    const data = await api(`/api/v1/jobs?${query}`);
    state.jobs = data.jobs || [];
    $("#jobs-updated").textContent = `UPDATED ${new Date().toLocaleTimeString()}`;
    renderJobs();
  }

  async function loadDashboard() {
    if (!token()) {
      renderOverviewModules();
      return;
    }
    try {
      await Promise.all([loadProjects(), loadJobs()]);
      setConnected(true, "ข้อมูล project registry และ job queue ซิงก์จาก API แล้ว");
      void loadNotifications().catch(() => {});
    } catch (error) {
      setConnected(false, error.message);
      showToast(error.message, "error");
    }
  }

  async function refreshLiveMonitor() {
    if (document.hidden || state.liveRefreshing || !["overview", "jobs"].includes(state.currentPage)) return;
    state.liveRefreshing = true;
    try {
      await loadHealth();
      if (document.hidden) return;
      if (token()) await loadJobs();
      $("#live-monitor-updated").textContent = `SYNC ${new Date().toLocaleTimeString("en-GB")}`;
    } catch {
      $("#live-monitor-updated").textContent = "SYNC RETRY";
    } finally {
      state.liveRefreshing = false;
      if (state.liveRefreshPending && !document.hidden) {
        state.liveRefreshPending = false;
        void refreshLiveMonitor();
      }
    }
  }

  async function searchArtifacts() {
    const query = new URLSearchParams({ limit: "50" });
    const key = $("#artifact-key").value.trim();
    const metadata = $("#artifact-metadata").value.trim();
    if (key) query.set("key", key);
    if (metadata) {
      try {
        const value = JSON.parse(metadata);
        if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error();
      } catch {
        showToast("metadata ต้องเป็น JSON object ที่ถูกต้อง", "error");
        return;
      }
      query.set("metadata", metadata);
    }
    try {
      const data = await api(`/api/v1/artifacts?${query}`);
      state.artifacts = data.artifacts || [];
      renderArtifacts();
      navigate("artifacts");
    } catch (error) {
      showToast(error.message, "error");
      if (!token()) openModal("connect-modal");
    }
  }


  const workforceTerminalStates = new Set(["succeeded", "failed", "cancelled"]);

  async function loadWorkforce() {
    if (!token()) {
      openModal("connect-modal");
      return;
    }
    if (state.workforceLoading) return;
    state.workforceLoading = true;
    $("#workforce-agent-count").textContent = "กำลังโหลด…";
    $("#workforce-agents").textContent = "กำลังอ่าน Specialist Registry…";
    try {
      const results = await Promise.all([
        api("/api/v1/workforce/me"),
        api("/api/v1/agents"),
        api("/api/v1/workforce/status")
      ]);
      state.workforceIdentity = results[0];
      state.workforceAgents = Array.isArray(results[1].items) ? results[1].items : [];
      const runtime = results[2];
      $("#workforce-role").textContent = "ROLE · " + String(state.workforceIdentity.role || "viewer").toUpperCase();
      $("#workforce-runtime-title").textContent = runtime.inference_ready
        ? "AI Runtime พร้อมประมวลผล"
        : "Registry เชื่อมต่อแล้ว · AI Runtime ยังไม่พร้อม";
      const blockers = Array.isArray(runtime.activation_blockers) ? runtime.activation_blockers : [];
      const activationLabel = runtime.activation_state === "ready" ? "ACTIVATION READY" : "ACTIVATION BLOCKED · " + blockers.length + " GATES";
      $("#workforce-runtime-note").textContent =
        activationLabel +
        " · Worker " + (runtime.worker_enabled ? (runtime.worker_online ? "ONLINE" : "ENABLED · OFFLINE") : "OFF") +
        " · Provider " + (runtime.provider_configured ? "CONFIGURED" : "MISSING") +
        " · Data approval " + (runtime.provider_data_approved ? "APPROVED" : "PENDING") +
        " · Queue " + (runtime.queue?.queued ?? 0) + " queued / " + (runtime.queue?.running ?? 0) + " running / " + (runtime.queue?.dead_letter ?? 0) + " dead-letter" +
        " · Priority high " + (runtime.queue?.high_priority_queued ?? 0) + " / low " + (runtime.queue?.low_priority_queued ?? 0) + " / max " + (runtime.queue?.highest_queued_priority ?? "—") +
        " · Aged queue " + (runtime.queue?.queued_over_15m ?? 0) + " / oldest " + Math.floor((runtime.queue?.oldest_queued_age_seconds ?? 0) / 60) + "m" +
        " · 24h runs " + (runtime.usage_24h?.runs ?? 0) + " · tokens " + (runtime.usage_24h?.prompt_tokens ?? 0) + "/" + (runtime.usage_24h?.completion_tokens ?? 0) +
        " · Domain workers " + (runtime.domain_workers_online ?? 0) + "/" + (runtime.domain_workers_total ?? 4) + " online" +
        " · Active agents " + runtime.active_agents + "/" + runtime.total_agents +
        (blockers.length ? " · Blockers: " + blockers.join(", ") : "");
      $("#workforce-agent-count").textContent = runtime.active_agents + " ACTIVE · " +
        state.workforceAgents.length + " / " + runtime.total_agents + " ROLES";
      $("#workforce-submit").disabled = !state.workforceIdentity.can_run;
      const enableAllButton = $("#workforce-enable-all");
      if (enableAllButton) {
        enableAllButton.hidden = !state.workforceIdentity.can_manage || state.workforceAgents.every((agent) => agent.status === "archived" || (agent.status === "active" && agent.is_enabled === true));
      }
      $("#workforce-form-message").textContent = state.workforceIdentity.can_run
        ? ""
        : "บัญชีนี้ดูสถานะได้ แต่ไม่มีสิทธิ์ส่งงาน (ต้องเป็น owner/admin/editor)";
      renderWorkforceAgents();
      if (state.workforceRunId && !state.workforceRun) void refreshWorkforceRun(state.workforceRunId);
    } catch (error) {
      $("#workforce-runtime-title").textContent = "โหลด AI Workforce ไม่สำเร็จ";
      $("#workforce-runtime-note").textContent = error.message;
      $("#workforce-role").textContent = "ACCESS / OFFLINE";
      $("#workforce-agent-count").textContent = "ไม่สามารถโหลดได้";
      $("#workforce-agents").textContent = error.message;
      $("#workforce-submit").disabled = true;
      $("#workforce-form-message").textContent = "ตรวจสอบ access token, app_metadata.role และสถานะ Artifact Hub";
    } finally {
      state.workforceLoading = false;
    }
  }

  async function loadMirinStatus() {
    const stateNode = $("#mirin-policy-state");
    if (!token()) {
      stateNode.textContent = "ต้องเชื่อมต่อ API";
      $("#mirin-command-message").textContent = "เชื่อมต่อ Access Token ก่อนใช้งาน MIRIN";
      return;
    }
    try {
      const result = await api("/api/mirin/status");
      const queue = result.queue || {};
      $("#mirin-metrics").innerHTML = [
        [result.catalog_total ?? 0, "Agent ทั้งหมด"],
        [result.enabled_agents ?? 0, "เปิดใช้งาน"],
        [queue.queued ?? 0, "Queued"],
        [queue.high_priority_queued ?? 0, "High priority"],
        [queue.low_priority_queued ?? 0, "Low priority"],
        [queue.highest_queued_priority ?? "—", "Highest priority"],
        [queue.queued_over_15m ?? 0, "Queued >15m"],
        [Math.floor((queue.oldest_queued_age_seconds ?? 0) / 60), "Oldest queue min"],
        [queue.dead_letter ?? 0, "Dead letter"]
      ].map(([value, label]) => '<div><strong>' + escapeHtml(value) + '</strong><span>' + escapeHtml(label) + '</span></div>').join("");
      stateNode.textContent = result.execution_ready ? "RUNTIME CONFIGURED" : "RUNTIME GATED";
      stateNode.title = "Policy " + result.policy_version + " · " + result.orchestration;
      $("#mirin-command-message").textContent = "MIRIN Governance เชื่อมต่อแล้ว · " + result.core_governance_profiles.length + " core profiles";
      void loadMirinApprovals();
    } catch (error) {
      stateNode.textContent = "API ยังไม่พร้อม";
      $("#mirin-command-message").textContent = error.message + " · ตรวจสอบว่า API Base URL ชี้ไปยัง Artifact Hub";
    }
  }

  async function submitMirinCommand(event) {
    event.preventDefault();
    const submit = $("#mirin-submit");
    const task = $("#mirin-task").value.trim();
    if (task.length < 8) return;
    const tags = $("#mirin-tags").value.split(",").map((item) => item.trim()).filter(Boolean).slice(0, 24);
    const payload = {
      task,
      tags,
      max_agents: Number($("#mirin-max-agents").value)
    };
    if ($("#mirin-assess-action").checked) {
      payload.action = {
        action_type: $("#mirin-action-type").value.trim(),
        target: $("#mirin-action-target").value.trim(),
        environment: $("#mirin-environment").value,
        payload: {}
      };
    }
    submit.disabled = true;
    $("#mirin-command-message").textContent = "กำลังประเมินคำสั่งและจัดอันดับ Specialist…";
    $("#mirin-command-result").innerHTML = '<div class="empty-state compact">MIRIN กำลังวิเคราะห์…</div>';
    try {
      const result = await api("/api/mirin/command", { method: "POST", body: JSON.stringify(payload) });
      const risk = result.risk_assessment;
      const riskMarkup = risk
        ? '<div class="mirin-risk-summary"><strong>' + escapeHtml(risk.riskTier) + ' · ' + escapeHtml(risk.decision) + '</strong><span>Digest: ' + escapeHtml(risk.actionDigest) + '</span><p>' + risk.reasons.map(escapeHtml).join(" · ") + '</p></div>'
        : '<div class="mirin-risk-summary"><strong>L1 · PLANNING</strong><span>ไม่มี Action side-effect แนบมากับคำสั่ง</span></div>';
      const cards = result.candidates.map((agent, index) =>
        '<article class="mirin-agent-row"><span class="mirin-agent-rank">' + String(index + 1).padStart(2, "0") + '</span><div><strong>' + escapeHtml(agent.name) + '</strong><small>' + escapeHtml(agent.slug) + ' · ' + escapeHtml(agent.discipline) + '</small><p>' + agent.reasons.map(escapeHtml).join(" · ") + '</p></div><span class="workforce-agent-state ' + (agent.enabled ? "is-active" : "") + '">' + (agent.enabled ? "ENABLED" : "DISABLED") + '</span></article>'
      ).join("");
      $("#mirin-command-result").innerHTML = riskMarkup +
        '<div class="mirin-result-heading"><strong>ทีมที่ MIRIN แนะนำ</strong><span>' + result.enabled_candidates + ' / ' + result.candidates.length + ' เปิดใช้งาน</span></div>' +
        (cards || '<div class="empty-state compact">ไม่พบ Specialist ที่ตรงกับคำสั่ง</div>') +
        '<p class="security-note">โหมด Planning เท่านั้น · ' + escapeHtml(result.next_step) + '</p>';
      $("#mirin-command-message").textContent = result.policy_blocked ? "คำสั่งถูกบล็อกโดย Governance" : result.approval_required ? "ต้องได้รับอนุมัติก่อนดำเนินการ" : "วิเคราะห์เสร็จแล้ว · ยังไม่มีการส่งงานหรือเปลี่ยนสถานะระบบ";
      if (result.approval_required && payload.action) {
        const request = { action_type: payload.action.action_type, target: payload.action.target, environment: payload.action.environment, payload: payload.action.payload };
        const approval = await api("/api/mirin/approvals", { method: "POST", body: JSON.stringify(request) });
        $("#mirin-command-message").textContent = "Approval Request " + approval.approval.status + " · Digest-bound · รอผู้ดูแลคนอื่นพิจารณา";
        void loadMirinApprovals();
      }
    } catch (error) {
      $("#mirin-command-message").textContent = error.message;
      $("#mirin-command-result").textContent = "MIRIN ไม่สามารถประเมินคำสั่งได้";
      showToast(error.message, "error");
    } finally {
      submit.disabled = false;
    }
  }

  async function loadMirinApprovals() {
    const container = $("#mirin-approvals");
    if (!container) return;
    if (!token()) {
      container.innerHTML = '<div class="empty-state compact">เชื่อมต่อ Access Token ก่อนดู Approval Queue</div>';
      return;
    }
    try {
      const result = await api("/api/mirin/approvals");
      const approvals = Array.isArray(result.approvals) ? result.approvals : [];
      if (!approvals.length) {
        container.innerHTML = '<div class="empty-state compact">ไม่มีรายการอนุมัติ</div>';
        return;
      }
      container.innerHTML = approvals.map((item) => {
        const pending = item.status === "pending";
        const digest = String(item.action_digest || "");
        return '<article class="mirin-approval-row"><div class="mirin-approval-main"><div><strong>' +
          escapeHtml(item.action_type) + '</strong><small>' + escapeHtml(item.target) + ' · ' +
          escapeHtml(item.environment) + ' · ' + escapeHtml(item.risk_tier) + '</small></div>' +
          '<span class="status-pill ' + escapeHtml(item.status) + '">' + escapeHtml(item.status) + '</span></div>' +
          '<div class="mirin-approval-meta"><span>ผู้ร้องขอ: ' + escapeHtml(item.requester_email) +
          '</span><span>หมดอายุ: ' + escapeHtml(formatDate(item.expires_at)) + '</span></div>' +
          '<code class="mirin-approval-digest">' + escapeHtml(digest) + '</code>' +
          '<details class="mirin-approval-payload"><summary>ตรวจสอบ Payload ที่ผูกกับ Digest</summary><pre>' +
          escapeHtml(JSON.stringify(item.payload ?? {}, null, 2)) + '</pre></details>' +
          (item.review_note ? '<p class="security-note">' + escapeHtml(item.review_note) + '</p>' : '') +
          (pending ? '<div class="mirin-approval-actions"><button type="button" class="secondary-button" data-mirin-approval="' +
            escapeHtml(item.id) + '" data-digest="' + escapeHtml(digest) + '" data-decision="rejected">ปฏิเสธ</button>' +
            '<button type="button" class="primary-button" data-mirin-approval="' + escapeHtml(item.id) +
            '" data-digest="' + escapeHtml(digest) + '" data-decision="approved">อนุมัติ</button></div>' : '') +
          '</article>';
      }).join("");
    } catch (error) {
      container.innerHTML = '<div class="empty-state compact">' + escapeHtml(error.message) +
        ' · ต้องใช้สิทธิ์ Owner/Admin</div>';
    }
  }

  async function decideMirinApproval(button) {
    const id = button.dataset.mirinApproval;
    const digest = button.dataset.digest;
    const decision = button.dataset.decision;
    if (!id || !digest || !["approved", "rejected"].includes(decision)) return;
    if (!window.confirm((decision === "approved" ? "ยืนยันอนุมัติ" : "ยืนยันปฏิเสธ") +
        " รายการนี้? การอนุมัติไม่สั่งรัน Action อัตโนมัติ")) return;
    const note = window.prompt("หมายเหตุการพิจารณา (ไม่บังคับ)", "") ?? null;
    if (note === null) return;
    button.disabled = true;
    try {
      await api("/api/mirin/approvals/" + encodeURIComponent(id) + "/decision", {
        method: "POST",
        body: JSON.stringify({ action_digest: digest, decision, note })
      });
      showToast(decision === "approved" ? "บันทึกการอนุมัติแล้ว · ยังไม่สั่งรันงาน" : "บันทึกการปฏิเสธแล้ว");
      await loadMirinApprovals();
    } catch (error) {
      showToast(error.message, "error");
      button.disabled = false;
    }
  }

  function renderWorkforceAgents() {
    const container = $("#workforce-agents");
    if (!state.workforceAgents.length) {
      container.innerHTML = '<div class="empty-state panel">ไม่พบ Specialist ในฐานข้อมูล ตรวจสอบ Artifact Hub migration</div>';
      return;
    }
    container.innerHTML = state.workforceAgents.map((agent, index) => {
      const enabled = agent.status === "active" && agent.is_enabled === true;
      const stateLabel = enabled ? "ACTIVE · ENABLED" : (agent.status === "archived" ? "ARCHIVED" : "READY · DISABLED");
      const competencies = Array.isArray(agent.competencies)
        ? agent.competencies.slice(0, 4).map((item) => '<span>' + escapeHtml(item) + '</span>').join("")
        : "";
      const action = state.workforceIdentity && state.workforceIdentity.can_manage
        ? '<button class="workforce-toggle ' + (enabled ? "danger-outline" : "") + '" type="button" data-agent-toggle="' + escapeHtml(agent.slug) + '" data-enabled="' + (enabled ? "true" : "false") + '">' + (enabled ? "ปิดใช้งาน" : "เปิดใช้งาน") + '</button>'
        : "";
      return '<article class="workforce-agent-card panel">' +
        '<div class="workforce-agent-head"><span class="workforce-agent-index">' + String(index + 1).padStart(2, "0") + '</span>' +
        '<span class="workforce-agent-state ' + (enabled ? "is-active" : "") + '">' + stateLabel + '</span></div>' +
        '<h3>' + escapeHtml(agent.name) + '</h3>' +
        '<span class="workforce-discipline">' + escapeHtml(agent.discipline) + '</span>' +
        '<p>' + escapeHtml(agent.mission || "Distinguished specialist role manifest") + '</p>' +
        '<div class="workforce-competencies">' + competencies + '</div>' +
        '<div class="workforce-agent-footer"><small>v' + escapeHtml(agent.version) + ' · ' + escapeHtml(agent.seniority) + '</small>' + action + '</div></article>';
    }).join("");
  }

  async function toggleWorkforceAgent(slug, enabled) {
    if (!state.workforceIdentity || !state.workforceIdentity.can_manage) {
      showToast("ต้องมีสิทธิ์ owner/admin เพื่อเปิดหรือปิด Specialist", "error");
      return;
    }
    const action = enabled ? "disable" : "enable";
    const button = document.querySelector('[data-agent-toggle="' + CSS.escape(slug) + '"]');
    if (button) button.disabled = true;
    try {
      await api("/api/v1/agents/" + encodeURIComponent(slug) + "/" + action, { method: "POST", body: "{}" });
      showToast(slug + " · " + (enabled ? "ปิด" : "เปิด") + "การใช้งานแล้ว");
      await loadWorkforce();
    } catch (error) {
      showToast(error.message, "error");
      if (button) button.disabled = false;
    }
  }

  async function enableAllWorkforceAgents() {
    if (!state.workforceIdentity || !state.workforceIdentity.can_manage) {
      showToast("ต้องมีสิทธิ์ owner/admin เพื่อเปิด Specialist ทั้งหมด", "error");
      return;
    }
    const confirmed = window.confirm("เปิดใช้งาน Specialist ทั้งหมดใน Registry หรือไม่? ระบบจะตรวจ Provider, data approval และ Worker heartbeat ก่อนเปลี่ยนสถานะ");
    if (!confirmed) return;
    const button = $("#workforce-enable-all");
    if (button) button.disabled = true;
    try {
      const result = await api("/api/v1/agents/enable-all-approved", { method: "POST", body: "{}" });
      showToast("เปิดใช้งาน Specialist สำเร็จ " + result.enabled_count + " รายการ");
      await loadWorkforce();
    } catch (error) {
      showToast(error.message || "เปิด Specialist ทั้งหมดไม่สำเร็จ", "error");
    } finally {
      if (button) button.disabled = false;
    }
  }

  function renderWorkforceRun(run, steps) {
    state.workforceRun = run;
    const status = String(run.status || "unknown");
    $("#workforce-run-state").textContent = status.toUpperCase();
    $("#workforce-cancel-run").disabled = workforceTerminalStates.has(status);
    if (!steps.length) {
      $("#workforce-run-status").innerHTML = '<div class="empty-state compact">ยังไม่มีขั้นตอนใน Workflow</div>';
      return;
    }
    let html = '<div class="workforce-run-meta"><span>WORKFLOW ' + escapeHtml(run.id || state.workforceRunId) + '</span><span>' +
      escapeHtml(run.planned_agents || steps.length) + ' SPECIALISTS</span></div><div class="workforce-step-list">';
    for (const step of steps) {
      const stepState = String(step.status || "queued");
      const output = step.result && typeof step.result.content === "string" ? step.result.content.slice(0, 18000) : "";
      html += '<article class="workforce-step"><span class="workforce-step-number">' + (Number(step.step_index) + 1) +
        '</span><div class="workforce-step-content"><div class="workforce-step-heading"><strong>' + escapeHtml(step.agent_slug) +
        '</strong><span class="workforce-step-state state-' + escapeHtml(stepState) + '">' + escapeHtml(stepState.replaceAll("_", " ")) +
        '</span></div><small>Attempt ' + escapeHtml(step.attempts ?? 0) + ' / ' + escapeHtml(step.max_attempts ?? 3) +
        ' · ' + escapeHtml(step.provider_model || "รอ Provider") + '</small>';
      if (step.error_message) html += '<p class="workforce-step-error">' + escapeHtml(step.error_message) + '</p>';
      if (output) html += '<details class="workforce-result"><summary>ดูผลลัพธ์จาก Specialist</summary><pre>' + escapeHtml(output) + '</pre></details>';
      html += '</div></article>';
    }
    html += '</div>';
    $("#workforce-run-status").innerHTML = html;
  }

  async function refreshWorkforceRun(id) {
    if (!id) return;
    try {
      const payload = await api("/api/v1/workforce/runs/" + encodeURIComponent(id));
      renderWorkforceRun(payload.workforce_run, payload.steps || []);
      if (workforceTerminalStates.has(payload.workforce_run.status)) {
        if (state.workforcePollTimer) window.clearTimeout(state.workforcePollTimer);
        state.workforcePollTimer = null;
        showToast("Workflow " + payload.workforce_run.status, payload.workforce_run.status === "succeeded" ? "" : "error");
        return;
      }
      state.workforcePollTimer = window.setTimeout(() => refreshWorkforceRun(id), 3000);
    } catch (error) {
      $("#workforce-run-state").textContent = "SYNC ERROR";
      $("#workforce-run-status").insertAdjacentHTML("beforeend", '<p class="workforce-step-error">' + escapeHtml(error.message) + '</p>');
      state.workforcePollTimer = window.setTimeout(() => refreshWorkforceRun(id), 6000);
    }
  }

  async function createWorkforceRun(event) {
    event.preventDefault();
    if (!token()) {
      openModal("connect-modal");
      return;
    }
    if (!state.workforceIdentity || !state.workforceIdentity.can_run) {
      showToast("บัญชีนี้ไม่มีสิทธิ์ส่งงาน AI Workforce", "error");
      return;
    }
    let context;
    try {
      context = JSON.parse($("#workforce-context").value || "{}");
      if (typeof context !== "object" || context === null || Array.isArray(context)) throw new Error();
    } catch {
      $("#workforce-form-message").textContent = "Context ต้องเป็น JSON object ที่ถูกต้อง";
      $("#workforce-form-message").className = "form-message error";
      return;
    }
    const task = $("#workforce-task").value.trim();
    if (task.length < 8 || task.length > 20000) {
      $("#workforce-form-message").textContent = "Task ต้องมีความยาว 8–20,000 ตัวอักษร";
      $("#workforce-form-message").className = "form-message error";
      return;
    }
    const submit = $("#workforce-submit");
    submit.disabled = true;
    $("#workforce-form-message").textContent = "กำลังตรวจสอบสิทธิ์และจัดคิว Specialist…";
    $("#workforce-form-message").className = "form-message";
    try {
      const tags = $("#workforce-tags").value.split(",").map((tag) => tag.trim()).filter(Boolean).slice(0, 24);
      const response = await api("/api/v1/workforce/runs", {
        method: "POST",
        body: JSON.stringify({
          task,
          context,
          tags,
          max_agents: Number($("#workforce-max-agents").value),
          priority: Number($("#workforce-priority").value),
          idempotency_key: "command-deck:" + crypto.randomUUID()
        })
      });
      state.workforceRunId = response.workforce_run_id;
      sessionStorage.setItem("cgn.workforceRunId", state.workforceRunId);
      if (state.workforcePollTimer) window.clearTimeout(state.workforcePollTimer);
      $("#workforce-form-message").textContent = "จัดคิว Workflow แล้ว · " + response.workforce_run_id;
      renderWorkforceRun(
        { id: response.workforce_run_id, status: response.status, planned_agents: response.planned_agents },
        (response.steps || []).map((step) => ({
          ...step,
          status: "queued",
          attempts: 0,
          max_attempts: 3
        }))
      );
      void refreshWorkforceRun(response.workforce_run_id);
      showToast("ส่งงานเข้า AI Workforce · " + response.planned_agents + " Specialists");
    } catch (error) {
      $("#workforce-form-message").textContent = error.message;
      $("#workforce-form-message").className = "form-message error";
      showToast(error.message, "error");
    } finally {
      submit.disabled = !state.workforceIdentity || !state.workforceIdentity.can_run;
    }
  }

  async function cancelWorkforceRun() {
    if (!state.workforceRunId || !state.workforceRun || workforceTerminalStates.has(state.workforceRun.status)) return;
    const button = $("#workforce-cancel-run");
    button.disabled = true;
    try {
      await api("/api/v1/workforce/runs/" + encodeURIComponent(state.workforceRunId) + "/cancel", {
        method: "POST",
        body: "{}"
      });
      showToast("ส่งคำขอยกเลิก Workflow แล้ว");
      await refreshWorkforceRun(state.workforceRunId);
    } catch (error) {
      button.disabled = false;
      showToast(error.message, "error");
    }
  }


  const hostToolConfig = {
    multiphone: { port: 3030, urlId: "multiphone-url", tokenId: "multiphone-token", statusId: "multiphone-status", outputId: "multiphone-output" },
    resource: { port: 3031, urlId: "resource-url", tokenId: "resource-token", statusId: "resource-status", outputId: "resource-output" },
    "media-qc": { port: 3032, urlId: "media-qc-url", tokenId: "media-qc-token", statusId: "media-qc-status", outputId: "media-qc-output" }
  };

  function hostToolCredentials(name) {
    const config = hostToolConfig[name];
    const base = normalizeApiBase($( "#" + config.urlId).value.trim());
    const credential = $( "#" + config.tokenId).value.trim();
    if (!base || (!base.startsWith("https://") && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(base))) {
      throw new Error("ต้องใช้ HTTPS URL (อนุญาต HTTP เฉพาะ localhost สำหรับทดสอบบนเครื่องเดียวกัน)");
    }
    if (new URL(base).port && Number(new URL(base).port) !== config.port) {
      throw new Error("Port ต้องเป็น " + config.port + " ตามบริการที่เลือก");
    }
    if (credential.length < 32) throw new Error("Access Token ต้องมีอย่างน้อย 32 ตัวอักษร");
    sessionStorage.setItem("cgn.host." + name + ".url", base);
    sessionStorage.setItem("cgn.host." + name + ".token", credential);
    return { base, credential, config };
  }

  async function hostToolRequest(name, path, options = {}) {
    const { base, credential } = hostToolCredentials(name);
    const response = await fetch(base + path, {
      ...options,
      headers: { ...(options.headers || {}), authorization: "Bearer " + credential, ...(options.body ? { "content-type": "application/json" } : {}) },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(12000)
    });
    const type = response.headers.get("content-type") || "";
    const payload = type.includes("application/json") ? await response.json() : null;
    if (!response.ok) throw new Error(payload?.message || payload?.error || ("Host service HTTP " + response.status));
    return payload;
  }

  function renderHostToolResult(name, payload) {
    const config = hostToolConfig[name];
    $("#" + config.statusId).textContent = "CONNECTED";
    $("#" + config.statusId).className = "status-pill active";
    $("#" + config.outputId).textContent = JSON.stringify(payload, null, 2);
  }

  function renderHostToolError(name, error) {
    const config = hostToolConfig[name];
    $("#" + config.statusId).textContent = "ERROR";
    $("#" + config.statusId).className = "status-pill error";
    $("#" + config.outputId).textContent = error.message || "ไม่สามารถเชื่อมต่อ Host Service";
    showToast(error.message || "Host Service unavailable", "error");
  }

  async function refreshMultiPhone() {
    try {
      const payload = await hostToolRequest("multiphone", "/api/devices");
      renderHostToolResult("multiphone", payload);
    } catch (error) { renderHostToolError("multiphone", error); }
  }

  async function refreshSystemResources() {
    try {
      const payload = await hostToolRequest("resource", "/api/metrics");
      renderHostToolResult("resource", payload);
    } catch (error) { renderHostToolError("resource", error); }
  }

  async function runMediaQualityCheck() {
    const filePath = $("#media-qc-path").value.trim();
    if (!filePath) { showToast("ระบุ Media file path ก่อนตรวจสอบ", "error"); return; }
    try {
      const payload = await hostToolRequest("media-qc", "/api/qc", {
        method: "POST",
        body: JSON.stringify({ filePath, policy: {} })
      });
      renderHostToolResult("media-qc", payload);
    } catch (error) { renderHostToolError("media-qc", error); }
  }

  function restoreHostToolSettings() {
    for (const [name, config] of Object.entries(hostToolConfig)) {
      const url = sessionStorage.getItem("cgn.host." + name + ".url");
      const credential = sessionStorage.getItem("cgn.host." + name + ".token");
      if (url) $("#" + config.urlId).value = url;
      if (credential) $("#" + config.tokenId).value = credential;
    }
  }

  const MULTIPHONE_ENDPOINT_KEY = "cgn.multiphone.endpoint";
  const MULTIPHONE_TOKEN_KEY = "cgn.multiphone.token";
  function multiPhoneEndpoint() {
    const raw = $("#multiphone-endpoint")?.value.trim() || localStorage.getItem(MULTIPHONE_ENDPOINT_KEY) || "http://127.0.0.1:3030";
    try {
      const url = new URL(raw);
      if (url.protocol !== "http:" || !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) || url.username || url.password || url.search || url.hash) return "";
      return url.origin;
    } catch { return ""; }
  }
  async function multiPhoneRequest(path, options = {}) {
    const endpoint = multiPhoneEndpoint();
    const accessToken = sessionStorage.getItem(MULTIPHONE_TOKEN_KEY) || "";
    if (!endpoint || accessToken.length < 32) throw new Error("กำหนด Local Agent URL และ Access Token ที่ถูกต้องก่อน");
    const headers = new Headers(options.headers || {});
    headers.set("authorization", "Bearer " + accessToken);
    if (options.body) headers.set("content-type", "application/json");
    const response = await fetch(endpoint + path, { ...options, headers, cache: "no-store", signal: AbortSignal.timeout(12000) });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.message || payload.error || "Local Agent request failed (" + response.status + ")");
    return payload;
  }
  async function connectMultiPhone() {
    const endpoint = multiPhoneEndpoint();
    const accessToken = $("#multiphone-token").value.trim();
    if (!endpoint || accessToken.length < 32) throw new Error("Agent ต้องเป็น localhost และ Token ต้องยาวอย่างน้อย 32 ตัวอักษร");
    localStorage.setItem(MULTIPHONE_ENDPOINT_KEY, endpoint);
    sessionStorage.setItem(MULTIPHONE_TOKEN_KEY, accessToken);
    $("#multiphone-endpoint").value = endpoint;
    $("#multiphone-token").value = "";
    await refreshMultiPhoneDevices();
  }
  async function refreshMultiPhoneDevices() {
    if (state.multiPhoneBusy) return;
    state.multiPhoneBusy = true;
    const status = $("#multiphone-status");
    const container = $("#multiphone-devices");
    try {
      const healthResponse = await fetch(multiPhoneEndpoint() + "/health", { cache: "no-store", signal: AbortSignal.timeout(5000) });
      if (!healthResponse.ok) throw new Error("Local Agent health check failed (" + healthResponse.status + ")");
      const health = await healthResponse.json();
      if (!health.authenticated) throw new Error("Local Agent ยังไม่ได้ตั้งค่า Authentication");
      const result = await multiPhoneRequest("/api/devices");
      state.multiPhoneDevices = result.devices || [];
      status.textContent = "CONNECTED · " + state.multiPhoneDevices.length + " DEVICE(S)";
      $("#multiphone-summary").textContent = "ADB: " + (health.adbConfigured ? "Available" : "Missing") + " · scrcpy: " + (health.scrcpyConfigured ? "Available" : "Missing") + " · Active mirrors: " + health.activeMirrors;
      container.replaceChildren();
      if (!state.multiPhoneDevices.length) {
        const empty = document.createElement("div"); empty.className = "empty-state"; empty.textContent = "ไม่พบอุปกรณ์ — ตรวจ USB debugging และ ADB authorization"; container.append(empty);
      }
      for (const device of state.multiPhoneDevices) {
        const card = document.createElement("article"); card.className = "multiphone-device-card";
        const title = document.createElement("h3"); title.textContent = device.model || device.serial;
        const serial = document.createElement("code"); serial.textContent = device.serial;
        const line = document.createElement("p"); line.textContent = "State: " + device.state + (device.product ? " · Product: " + device.product : "");
        const actions = document.createElement("div"); actions.className = "multiphone-device-actions";
        const mirrorState = device.state === "device" ? await multiPhoneRequest("/api/devices/" + encodeURIComponent(device.serial) + "/mirror") : { running: false };
        const mirror = document.createElement("button"); mirror.type = "button"; mirror.className = "secondary-button"; mirror.dataset.multiphoneMirror = device.serial; mirror.dataset.action = mirrorState.running ? "stop" : "start"; mirror.textContent = mirrorState.running ? "ปิด Screen Mirror" : "เปิด Screen Mirror"; mirror.disabled = device.state !== "device" || (!health.scrcpyConfigured && !mirrorState.running);
        const detail = document.createElement("button"); detail.type = "button"; detail.className = "text-button"; detail.dataset.multiphoneDetail = device.serial; detail.textContent = "Device details"; detail.disabled = device.state !== "device";
        actions.append(mirror, detail); card.append(title, serial, line, actions); container.append(card);
      }
    } catch (error) {
      status.textContent = "DISCONNECTED"; $("#multiphone-summary").textContent = error.message || "เชื่อมต่อ Local Agent ไม่สำเร็จ";
      container.replaceChildren(); const empty = document.createElement("div"); empty.className = "empty-state"; empty.textContent = "ตรวจ Agent, Token, ADB และ CORS allowlist"; container.append(empty); throw error;
    } finally { state.multiPhoneBusy = false; }
  }
  async function toggleMultiPhoneMirror(serial, action) {
    await multiPhoneRequest("/api/devices/" + encodeURIComponent(serial) + "/mirror", { method: "POST", body: JSON.stringify({ action }) });
    showToast(action === "start" ? "ส่งคำสั่งเปิด Screen Mirror แล้ว" : "ส่งคำสั่งปิด Screen Mirror แล้ว");
    await refreshMultiPhoneDevices();
  }
  async function showMultiPhoneDetails(serial) {
    const detail = await multiPhoneRequest("/api/devices/" + encodeURIComponent(serial));
    showToast([detail.manufacturer, detail.model, "Android " + detail.androidVersion, "SDK " + detail.sdk, "Battery " + detail.batteryPercent + "%"].filter(Boolean).join(" · "));
  }

  async function refreshCloudServiceHealth() {
    const grid = $("#cloud-health-grid");
    const status = $("#cloud-health-status");
    const opsGrid = $("#ops-metric-grid");
    const opsStatus = $("#ops-health-status");
    const alerts = $("#ops-alerts");
    if (!token()) {
      status.textContent = "AUTH REQUIRED";
      opsStatus.textContent = "AUTH REQUIRED";
      for (const target of [grid, opsGrid, alerts]) {
        target.replaceChildren();
        const note = document.createElement("div");
        note.className = "empty-state";
        note.textContent = "ตั้งค่า API Access Token เพื่ออ่านสถานะ Cloud และ AI Workforce";
        target.append(note);
      }
      return;
    }
    status.textContent = "CHECKING";
    opsStatus.textContent = "CHECKING";
    const [apiResult, workersResult, workforceResult, n8nResult] = await Promise.allSettled([
      api("/health"),
      api("/api/v1/workers/health"),
      api("/api/v1/workforce/status"),
      api("/api/v1/integrations/n8n/health")
    ]);
    grid.replaceChildren();
    let healthy = 0;
    let total = 0;
    const addCloud = (name, stateText, ok, detail) => {
      total += 1;
      if (ok) healthy += 1;
      const card = document.createElement("article");
      card.className = "cloud-health-card";
      const heading = document.createElement("div");
      heading.className = "cloud-health-heading";
      const title = document.createElement("strong");
      title.textContent = name;
      const state = document.createElement("span");
      state.className = ok ? "cloud-health-pill is-online" : "cloud-health-pill is-offline";
      state.textContent = stateText;
      heading.append(title, state);
      const note = document.createElement("small");
      note.textContent = detail;
      card.append(heading, note);
      grid.append(card);
    };
    if (apiResult.status === "fulfilled") {
      const value = apiResult.value;
      addCloud("CGN AI Center API", value.status === "ok" ? "ONLINE" : "DEGRADED", value.status === "ok", "Health endpoint");
      addCloud("Supabase Database", value.database === "ok" ? "ONLINE" : "UNAVAILABLE", value.database === "ok", "Supabase projects query");
    } else {
      addCloud("CGN AI Center API", "UNREACHABLE", false, apiResult.reason?.message || "API request failed");
      addCloud("Supabase Database", "UNKNOWN", false, "Cannot verify without API");
    }
    if (n8nResult.status === "fulfilled") {
      const value = n8nResult.value;
      addCloud("n8n Workflow", String(value.status || "unknown").toUpperCase().replaceAll("_", " "), Boolean(value.healthy), value.configured ? (value.http_status ? "HTTP " + value.http_status : "n8n health endpoint") : "N8N_WEBHOOK_URL not configured");
    } else {
      addCloud("n8n Workflow", "UNKNOWN", false, n8nResult.reason?.message || "n8n health request failed");
    }
    if (workersResult.status === "fulfilled") {
      const value = workersResult.value;
      for (const worker of value.workers || []) {
        addCloud(worker.name, String(worker.status || "unknown").toUpperCase().replaceAll("_", " "), Boolean(worker.healthy), worker.configured ? (worker.http_status ? "HTTP " + worker.http_status : worker.status) : "Worker URL not configured");
      }
    } else {
      addCloud("Domain Workers", "UNKNOWN", false, workersResult.reason?.message || "Worker health request failed");
    }
    status.textContent = healthy + " / " + total + " HEALTHY";
    opsGrid.replaceChildren();
    const notices = [];
    const addMetric = (labelText, value, note, stateName = "neutral") => {
      const card = document.createElement("article");
      card.className = "ops-metric-card";
      const label = document.createElement("span");
      label.className = "ops-metric-label";
      label.textContent = labelText;
      const amount = document.createElement("strong");
      amount.className = "ops-metric-value";
      amount.textContent = String(value);
      const detail = document.createElement("small");
      detail.textContent = note;
      const state = document.createElement("i");
      state.className = "ops-state-dot " + stateName;
      card.append(label, amount, detail, state);
      opsGrid.append(card);
    };
    if (workforceResult.status !== "fulfilled") {
      opsStatus.textContent = "RUNTIME UNAVAILABLE";
      addMetric("AI WORKFORCE", "UNKNOWN", workforceResult.reason?.message || "Runtime API unavailable", "bad");
      notices.push({ level: "critical", text: "อ่านสถานะ AI Workforce ไม่สำเร็จ" });
    } else {
      const runtime = workforceResult.value;
      const queue = runtime.queue || {};
      const usage = runtime.usage_24h || {};
      const workers = Array.isArray(runtime.domain_workers) ? runtime.domain_workers : [];
      const heartbeat = runtime.heartbeat || {};
      const active = Number(runtime.active_agents || 0);
      const totalAgents = Number(runtime.total_agents || 0);
      const queued = Number(queue.queued || 0);
      const running = Number(queue.running || 0);
      const dead = Number(queue.dead_letter || 0);
      const failed = Number(queue.failed || 0);
      const workerReady = Boolean(runtime.worker_enabled && runtime.worker_online);
      const providerReady = Boolean(runtime.provider_configured);
      const approvalReady = Boolean(runtime.provider_data_approved);
      const inferenceReady = Boolean(runtime.inference_ready);
      addMetric("AI AGENTS", active + " / " + totalAgents, "Enabled specialist profiles", active > 0 ? "good" : "warn");
      addMetric("WORKER RUNTIME", workerReady ? "ONLINE" : runtime.worker_enabled ? "OFFLINE" : "DISABLED", runtime.worker_enabled ? (runtime.worker_online ? "Heartbeat detected" : "No recent heartbeat") : "Worker disabled by configuration", workerReady ? "good" : "bad");
      addMetric("HEARTBEAT FLEET", Number(heartbeat.online_workers || 0) + " ONLINE", Number(heartbeat.stale_workers || 0) + " stale · threshold " + Number(heartbeat.threshold_seconds || 45) + "s", Number(heartbeat.stale_workers || 0) > 0 || !runtime.worker_online ? "warn" : "good");
      addMetric("AI PROVIDER", providerReady ? "CONFIGURED" : "MISSING", runtime.provider_fallback_configured ? "Primary + approved fallback configured" : "Primary provider only; no fallback configured", providerReady ? "good" : "warn");
      addMetric("DATA APPROVAL", approvalReady ? "APPROVED" : "PENDING", "External provider data-use gate", approvalReady ? "good" : "warn");
      addMetric("INFERENCE GATE", inferenceReady ? "READY" : "BLOCKED", "Worker + provider + approval", inferenceReady ? "good" : "bad");
      addMetric("QUEUE · QUEUED", queued, "Waiting for execution", queued > 50 ? "warn" : "neutral");
      addMetric("QUEUE · RUNNING", running, "Currently executing", "neutral");
      addMetric("DEAD LETTER", dead, "Retry budget exhausted", dead > 0 ? "bad" : "good");
      addMetric("FAILED RUNS", failed, "Terminal execution failures", failed > 0 ? "warn" : "good");
      addMetric("DOMAIN WORKERS", (runtime.domain_workers_online || 0) + " / " + (runtime.domain_workers_total || workers.length), "Healthy worker endpoints", (runtime.domain_workers_online || 0) === (runtime.domain_workers_total || workers.length) ? "good" : "warn");
      addMetric("RUNS · 24 HOURS", Number(usage.runs || 0), Number(usage.unsuccessful || 0) + " unsuccessful", "neutral");
      addMetric("TOKENS · 24 HOURS", Number(usage.prompt_tokens || 0) + Number(usage.completion_tokens || 0), "Prompt + completion tokens", "neutral");
      if (!runtime.worker_enabled) notices.push({ level: "warning", text: "AI Agent Worker ถูกปิดด้วย configuration" });
      else if (!runtime.worker_online) notices.push({ level: "critical", text: "AI Agent Worker เปิดอยู่แต่ไม่พบ heartbeat ล่าสุด" });
      if (Number(heartbeat.stale_workers || 0) > 0) notices.push({ level: "warning", text: "พบ AI worker heartbeat stale " + heartbeat.stale_workers + " ตัว (เกิน " + Number(heartbeat.threshold_seconds || 45) + " วินาที)" });
      if (!providerReady) notices.push({ level: "warning", text: "ยังไม่ได้ตั้งค่า AI Provider" });
      if (!approvalReady) notices.push({ level: "warning", text: "Data-use approval ยังไม่อนุมัติ จึงไม่เปิด inference" });
      if (dead > 0) notices.push({ level: "critical", text: "พบ Dead Letter " + dead + " งาน ต้องตรวจสอบก่อน retry" });
      if (failed > 0) notices.push({ level: "warning", text: "พบงานล้มเหลว " + failed + " รายการ" });
      if (queued > 50) notices.push({ level: "warning", text: "Queue backlog สูง: " + queued + " queued jobs" });
      for (const worker of workers) {
        if (worker.status === "offline" || worker.status === "degraded") notices.push({ level: "critical", text: worker.slug + " · " + worker.status });
        else if (worker.status === "not_configured") notices.push({ level: "info", text: worker.slug + " ยังไม่ได้ตั้งค่า endpoint" });
      }
      opsStatus.textContent = inferenceReady ? "RUNTIME READY" : "ACTION REQUIRED";
    }
    alerts.replaceChildren();
    const heading = document.createElement("strong");
    heading.textContent = "Operations Alerts · " + notices.length;
    alerts.append(heading);
    if (!notices.length) {
      const ok = document.createElement("span");
      ok.textContent = "ไม่พบเงื่อนไขแจ้งเตือนจากข้อมูลล่าสุด";
      alerts.append(ok);
    } else {
      for (const item of notices) {
        const line = document.createElement("div");
        line.className = "ops-alert-item " + item.level;
        const level = document.createElement("b");
        level.textContent = item.level.toUpperCase();
        const message = document.createElement("span");
        message.textContent = item.text;
        line.append(level, message);
        alerts.append(line);
      }
    }
  }


  function formatBytes(value) {
    if (!Number.isFinite(value) || value < 0) return "Unavailable";
    const units = ["B", "KB", "MB", "GB", "TB"]; let amount = value; let index = 0;
    while (amount >= 1024 && index < units.length - 1) { amount /= 1024; index += 1; }
    return amount.toFixed(index === 0 ? 0 : 1) + " " + units[index];
  }
  function monitorMetric(title, value, percent, detail) {
    const card = document.createElement("article"); card.className = "system-metric-card";
    const label = document.createElement("span"); label.className = "system-metric-label"; label.textContent = title;
    const amount = document.createElement("strong"); amount.className = "system-metric-value"; amount.textContent = value;
    const note = document.createElement("small"); note.textContent = detail;
    card.append(label, amount);
    if (Number.isFinite(percent)) { const track = document.createElement("div"); track.className = "system-metric-track"; const bar = document.createElement("span"); bar.style.width = Math.max(0, Math.min(100, percent)) + "%"; track.append(bar); card.append(track); }
    card.append(note); return card;
  }
  async function refreshSystemMonitor() {
    await refreshCloudServiceHealth();
    const status = $("#system-monitor-status"); const metrics = $("#system-metrics");
    if (!sessionStorage.getItem(MULTIPHONE_TOKEN_KEY) || !multiPhoneEndpoint()) { status.textContent = "DISCONNECTED"; $("#system-monitor-message").textContent = "ต้องเชื่อมต่อ MultiPhone Local Agent ก่อน"; metrics.replaceChildren(); const empty = document.createElement("div"); empty.className = "empty-state"; empty.textContent = "ไม่มีข้อมูล Host — เชื่อมต่อ Agent เพื่อเริ่มตรวจสอบ"; metrics.append(empty); return; }
    status.textContent = "CHECKING";
    try {
      const data = await multiPhoneRequest("/api/system");
      metrics.replaceChildren();
      metrics.append(
        monitorMetric("CPU LOAD", data.host.loadAverage ? data.host.loadAverage.map(v => v.toFixed(2)).join(" / ") : "N/A", null, data.host.cpuCount + " logical cores · " + data.host.cpuModel),
        monitorMetric("MEMORY", formatBytes(data.memory.usedBytes) + " / " + formatBytes(data.memory.totalBytes), data.memory.usedPercent, data.memory.usedPercent + "% used · " + formatBytes(data.memory.freeBytes) + " free"),
        monitorMetric("DISK", data.disk ? formatBytes(data.disk.usedBytes) + " / " + formatBytes(data.disk.totalBytes) : "N/A", data.disk?.usedPercent, data.disk ? data.disk.usedPercent + "% used · " + formatBytes(data.disk.freeBytes) + " free" : "Filesystem statistics unavailable"),
        monitorMetric("HOST UPTIME", Math.floor(data.host.uptimeSeconds / 3600) + "h " + Math.floor(data.host.uptimeSeconds % 3600 / 60) + "m", null, data.host.platform + " · " + data.host.architecture),
        monitorMetric("ACTIVE MIRRORS", data.services.activeMirrors + " / " + data.services.maxMirrors, data.services.activeMirrors / data.services.maxMirrors * 100, "scrcpy sessions on this host"),
        monitorMetric("AGENT PROCESS", Math.floor(data.host.processUptimeSeconds / 60) + " min", null, "Node.js process uptime")
      );
      const details = $("#system-host-details"); details.replaceChildren();
      const fields = [["Hostname", data.host.hostname], ["Platform", data.host.platform + " " + data.host.release], ["Architecture", data.host.architecture], ["CPU", data.host.cpuModel], ["Logical cores", data.host.cpuCount], ["Observed at", new Date(data.observedAt).toLocaleString()]];
      for (const [labelText, value] of fields) { const row = document.createElement("div"); const dt = document.createElement("dt"); dt.textContent = labelText; const dd = document.createElement("dd"); dd.textContent = String(value ?? "Unavailable"); row.append(dt, dd); details.append(row); }
      status.textContent = "ONLINE"; $("#system-monitor-message").textContent = "ข้อมูลจาก " + data.host.hostname + " · อัปเดต " + new Date(data.observedAt).toLocaleTimeString();
    } catch (error) { status.textContent = "ERROR"; $("#system-monitor-message").textContent = error.message || "ไม่สามารถอ่านข้อมูล Host"; throw error; }
  }

  async function loadNotifications() {
    const status = $("#notifications-status");
    const list = $("#notification-list");
    if (!token()) {
      status.textContent = "LOCKED";
      list.textContent = "เชื่อมต่อบัญชีเพื่อโหลดการแจ้งเตือน";
      return;
    }
    status.textContent = "LOADING";
    try {
      const data = await api("/api/notifications?limit=50");
      const items = Array.isArray(data.items) ? data.items : [];
      const unread = Number(data.unread_count) || 0;
      $("#notifications-unread").textContent = unread + " UNREAD";
      $("#notification-count").textContent = unread > 99 ? "99+" : String(unread);
      list.replaceChildren();
      if (!items.length) {
        const empty = document.createElement("div");
        empty.className = "empty-state";
        empty.textContent = "ยังไม่มีการแจ้งเตือนใหม่";
        list.append(empty);
      }
      for (const item of items) {
        const article = document.createElement("article");
        article.className = "notification-item" + (item.read_at ? " is-read" : " is-unread");
        const marker = document.createElement("span");
        marker.className = "notification-marker notification-" + String(item.category || "info");
        marker.setAttribute("aria-hidden", "true");
        const content = document.createElement("div");
        content.className = "notification-content";
        const title = document.createElement("strong");
        title.textContent = String(item.title || "Notification");
        const message = document.createElement("p");
        message.textContent = String(item.message || "");
        const time = document.createElement("time");
        const date = new Date(item.created_at);
        time.dateTime = Number.isNaN(date.getTime()) ? "" : date.toISOString();
        time.textContent = Number.isNaN(date.getTime()) ? "Unknown time" : date.toLocaleString();
        content.append(title, message, time);
        article.append(marker, content);
        if (!item.read_at) {
          const read = document.createElement("button");
          read.type = "button";
          read.className = "notification-read-button";
          read.dataset.notificationRead = String(item.id);
          read.textContent = "Mark read";
          read.setAttribute("aria-label", "Mark as read: " + String(item.title || "notification"));
          article.append(read);
        }
        list.append(article);
      }
      status.textContent = "ONLINE";
    } catch (error) {
      status.textContent = "ERROR";
      list.textContent = error.message || "ไม่สามารถโหลดการแจ้งเตือนได้";
      throw error;
    }
  }

  async function markNotificationRead(id) {
    await api("/api/notifications/" + encodeURIComponent(id) + "/read", { method: "POST", body: "{}" });
    await loadNotifications();
  }

  async function markAllNotificationsRead() {
    const result = await api("/api/notifications/read-all", { method: "POST", body: "{}" });
    showToast("ทำเครื่องหมายอ่านแล้ว " + Number(result.updated || 0) + " รายการ");
    await loadNotifications();
  }

  async function submitToolBroker(event) {
    event.preventDefault();
    const button = $("#tool-broker-submit");
    const status = $("#tool-broker-status");
    const message = $("#tool-broker-message");
    const output = $("#tool-broker-output");
    const resultState = $("#tool-broker-result-state");
    if (!token()) { openModal("connect-modal"); return; }
    const tool = $("#tool-broker-action").value;
    const value = $("#tool-broker-input").value;
    if (!value.trim()) { message.textContent = "กรุณาป้อนข้อมูลก่อนเรียกใช้เครื่องมือ"; return; }
    const input = tool === "url.parse" ? { url: value.trim() } : { text: value };
    button.disabled = true;
    status.textContent = "RUNNING";
    resultState.textContent = "RUNNING";
    message.textContent = "กำลังส่งคำขอไปยัง Tool Broker ภายใน…";
    output.textContent = "กำลังประมวลผล";
    try {
      const result = await api("/api/tools/execute", { method: "POST", body: JSON.stringify({ tool, input }) });
      output.textContent = JSON.stringify(result, null, 2);
      status.textContent = "ONLINE";
      resultState.textContent = "SUCCEEDED";
      message.textContent = "ทำงานสำเร็จ · Request ID: " + String(result.request_id || "unavailable");
      showToast("Tool Broker ทำงานสำเร็จ");
    } catch (error) {
      status.textContent = "ERROR";
      resultState.textContent = "FAILED";
      message.textContent = error.message || "Tool Broker request failed";
      output.textContent = "คำขอไม่สำเร็จ — ตรวจสอบสถานะ API และ Tool Broker";
      showToast(message.textContent, "error");
    } finally {
      button.disabled = false;
    }
  }

  function navigate(page) {
    state.currentPage = page;
    $$(".page-section").forEach((section) => section.classList.toggle("active", section.id === `page-${page}`));
    $$(".main-nav .nav-item, .module-nav .nav-item, .help-link").forEach((button) => {
      button.classList.toggle("active", button.dataset.page === page);
    });
    const labels = { programs: "ศูนย์รวมโปรแกรม", overview: "ภาพรวมระบบ", creative: "Creative Studios", workflow: "Workflow & Skill Tree", projects: "โปรเจกต์", jobs: "งานประมวลผล", artifacts: "Artifact Vault", workforce: "AI Workforce", guide: "คู่มืออัปโหลดไฟล์", devices: "MultiPhone Manager", monitor: "System Monitor", tools: "Tool Broker", notifications: "Notification Center", settings: "Settings & Connections" };
    $("#breadcrumb-current").textContent = labels[page] || page;
    if (page === "projects" && token()) loadProjects().catch((error) => showToast(error.message, "error"));
    if (page === "jobs" && token()) loadJobs().catch((error) => showToast(error.message, "error"));
    if (page === "workforce") { void loadWorkforce(); void loadMirinStatus(); }
    if (page === "notifications") void loadNotifications().catch((error) => showToast(error.message, "error"));
    if (page === "settings") void loadSettings();
    if (page === "devices") { $("#multiphone-endpoint").value = localStorage.getItem(MULTIPHONE_ENDPOINT_KEY) || "http://127.0.0.1:3030"; if (sessionStorage.getItem(MULTIPHONE_TOKEN_KEY)) void refreshMultiPhoneDevices().catch(() => {}); }
    if (page === "monitor") void refreshSystemMonitor().catch((error) => showToast(error.message, "error"));
  }

  async function loadSettings() {
    const endpoint = apiBase() || "Same-origin / Desktop local proxy";
    $("#settings-api-endpoint").textContent = endpoint;
    if (!token()) {
      $("#settings-auth-state").textContent = "NOT CONNECTED";
      $("#settings-identity").textContent = "ยังไม่เชื่อมต่อ";
      $("#settings-role").textContent = "—";
      $("#settings-runtime-state").textContent = "LOCKED";
      $("#settings-worker-state").textContent = "รอ Access Token";
      $("#settings-provider-state").textContent = "รอ Access Token";
      $("#settings-approval-state").textContent = "รอ Access Token";
      $("#settings-agent-count").textContent = "—";
      $("#settings-runtime-note").textContent = "ตั้งค่า API Base URL และ Supabase user access token เพื่ออ่านสถานะจริง";
      return;
    }
    if (state.settingsLoading) return;
    state.settingsLoading = true;
    $("#settings-runtime-note").textContent = "กำลังตรวจสอบ Identity และ AI Runtime…";
    try {
      const [identityResult, runtimeResult, domainHealthResult] = await Promise.allSettled([
        api("/api/v1/workforce/me"),
        api("/api/v1/workforce/status"),
        api("/api/v1/workers/health")
      ]);
      if (identityResult.status !== "fulfilled") throw identityResult.reason;
      if (runtimeResult.status !== "fulfilled") throw runtimeResult.reason;
      const identity = identityResult.value;
      const runtime = runtimeResult.value;
      const domainHealth = domainHealthResult.status === "fulfilled" ? domainHealthResult.value : null;
      $("#settings-auth-state").textContent = "CONNECTED";
      $("#settings-identity").textContent = identity.email || identity.id || "Verified user";
      $("#settings-role").textContent = identity.role || "viewer";
      const ready = Boolean(runtime.inference_ready);
      $("#settings-runtime-state").textContent = ready ? "READY" : "GATED";
      const domainReady = domainHealth?.healthy_count ?? 0;
      const domainTotal = domainHealth?.configured_count ?? 0;
      $("#settings-worker-state").textContent = (runtime.worker_enabled ? "SPECIALIST ENABLED" : "SPECIALIST DISABLED") +
        " · DOMAIN " + domainReady + "/" + domainTotal;

      $("#settings-provider-state").textContent = (runtime.provider_configured ? "CONFIGURED" : "MISSING") + (runtime.provider_fallback_configured ? " · FALLBACK READY" : " · NO FALLBACK");
      $("#settings-approval-state").textContent = runtime.provider_data_approved ? "APPROVED" : "PENDING";
      $("#settings-agent-count").textContent = String(runtime.active_agents ?? 0) + " / " + String(runtime.total_agents ?? 0);
      $("#settings-runtime-note").textContent = (ready
        ? "AI Runtime พร้อมรับงานตามสิทธิ์และนโยบายที่ตั้งค่าไว้"
        : "Runtime ยังถูก Gate: ตรวจสอบ Worker, Provider credentials และ Data approval ฝั่ง Server") +
        (domainHealth ? " · Domain workers: " + domainHealth.healthy_count + "/" + domainHealth.configured_count + " healthy" : " · ไม่สามารถอ่าน Domain worker health ได้");
    } catch (error) {
      $("#settings-auth-state").textContent = "AUTH ERROR";
      $("#settings-runtime-state").textContent = "UNAVAILABLE";
      $("#settings-runtime-note").textContent = error.message || "ไม่สามารถตรวจสอบ Runtime ได้";
      showToast("ตรวจสอบ Settings ไม่สำเร็จ: " + (error.message || "API unavailable"), "error");
    } finally {
      state.settingsLoading = false;
    }
  }

  function openModal(id) {
    const modal = document.getElementById(id);
    if (id === "connect-modal") $("#api-base-url").value = localStorage.getItem(API_BASE_KEY) || "";
    modal.hidden = false;
    const input = modal.querySelector("input");
    if (input) window.setTimeout(() => input.focus(), 20);
  }

  function closeModal(modal) {
    modal.hidden = true;
  }

  function updateClock() {
    $("#local-time").textContent = new Date().toLocaleTimeString("en-GB", { hour12: false });
  }

  function setTokenFromInput() {
    const value = $("#api-token").value.trim();
    const baseValue = $("#api-base-url").value.trim();
    if (baseValue) {
      const normalized = normalizeApiBase(baseValue);
      if (!normalized) { showToast("API Base URL ต้องเป็น HTTP/HTTPS URL ที่ไม่มีข้อมูลเข้าสู่ระบบ, query หรือ fragment", "error"); return; }
      localStorage.setItem(API_BASE_KEY, normalized);
    } else { localStorage.removeItem(API_BASE_KEY); }
    if (!value) {
      showToast("กรุณาใส่ access token ก่อน", "error");
      return;
    }
    sessionStorage.setItem(TOKEN_KEY, value);
    $("#api-token").value = "";
    closeModal($("#connect-modal"));
    loadDashboard();
  }

  async function uploadJobSourceImage(event) {
    const file = event.currentTarget.files?.[0];
    const status = $("#job-source-image-status");
    if (!file) return;
    const isImage = file.type === "image/png" && /\.png$/i.test(file.name);
    const isVideo = file.type === "video/mp4" && /\.mp4$/i.test(file.name);
    if ((!isImage && !isVideo) || file.size < 100 || file.size > 100_000_000) {
      status.textContent = "รองรับไฟล์ PNG หรือ MP4 ขนาด 100 bytes ถึง 100 MB";
      status.className = "form-message error";
      event.currentTarget.value = "";
      return;
    }
    const input = event.currentTarget;
    const jobType = $("#job-type").value.trim();
    if ((isImage && jobType !== "ai_image.edit" && jobType !== "pet_transform.image") || (isVideo && jobType !== "cgnreel.render_reel")) {
      status.textContent = "เลือกประเภทงานให้ตรงกับไฟล์: PNG สำหรับ Image Edit/PetTransform หรือ MP4 สำหรับ CGNReel";
      status.className = "form-message error";
      input.value = "";
      return;
    }
    input.disabled = true;
    status.textContent = "กำลังอัปโหลดสื่อต้นฉบับอย่างปลอดภัย…";
    status.className = "form-message";
    try {
      const stored = await api("/api/v1/media/upload", {
        method: "POST",
        headers: { "content-type": "application/octet-stream" },
        body: file
      });
      let payload;
      try {
        payload = JSON.parse($("#job-payload").value || "{}");
      } catch {
        throw new Error("Payload ต้องเป็น JSON object ก่อนแนบภาพต้นฉบับ");
      }
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new Error("Payload ต้องเป็น JSON object");
      if (isImage) payload.source_media_path = stored.source_media_path;
      if (isVideo) payload.source_video = stored.source_video_path;
      $("#job-payload").value = JSON.stringify(payload, null, 2);
      status.textContent = `อัปโหลดสำเร็จ · ${stored.size_bytes} bytes · แนบกับ Payload แล้ว`;
      status.className = "form-message success";
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : "อัปโหลดสื่อไม่สำเร็จ";
      status.className = "form-message error";
    } finally {
      input.disabled = false;
    }
  }

  async function createJob(event) {
    event.preventDefault();
    if (!token()) {
      openModal("connect-modal");
      return;
    }
    const projectSlug = $("#job-project").value;
    const entityId = $("#job-entity").value.trim();
    const platform = $("#job-platform").value;
    const slot = $("#job-slot").value.trim();
    const jobType = $("#job-type").value.trim();
    const idempotencyKey = `${projectSlug}:${jobType}:${entityId}:${platform}:${slot}`;
    let payload;
    try {
      payload = JSON.parse($("#job-payload").value || "{}");
      if (typeof payload !== "object" || payload === null || Array.isArray(payload)) throw new Error();
    } catch {
      $("#job-form-message").textContent = "Payload ต้องเป็น JSON object ที่ถูกต้อง";
      $("#job-form-message").className = "form-message error";
      return;
    }
    const submit = $("#job-form button[type=submit]");
    submit.disabled = true;
    $("#job-form-message").textContent = "กำลังส่งงาน…";
    $("#job-form-message").className = "form-message";
    try {
      const result = await api("/api/v1/jobs", {
        method: "POST",
        body: JSON.stringify({
          project_slug: projectSlug,
          job_type: $("#job-type").value.trim(),
          idempotency_key: idempotencyKey,
          payload
        })
      });
      $("#job-form-message").textContent = `รับงานแล้ว: ${result.job_id} (${result.status})`;
      showToast(`ส่งงานเข้า Queue แล้ว · ${result.job_id.slice(0, 8)}`);
      await loadJobs();
      window.setTimeout(() => closeModal($("#job-modal")), 900);
      $("#job-form").reset();
      $("#job-payload").value = "{}";
    } catch (error) {
      $("#job-form-message").textContent = error.message;
      $("#job-form-message").className = "form-message error";
    } finally {
      submit.disabled = false;
    }
  }

  async function createArtifact(event) {
    event.preventDefault();
    const form = $("#artifact-form");
    const submit = form.querySelector("button[type=submit]");
    const message = $("#artifact-form-message");
    let metadata;
    try {
      metadata = JSON.parse($("#artifact-register-metadata").value || "{}");
      if (typeof metadata !== "object" || metadata === null || Array.isArray(metadata)) throw new Error();
    } catch {
      message.textContent = "Metadata ต้องเป็น JSON object ที่ถูกต้อง";
      message.className = "form-message error";
      return;
    }
    submit.disabled = true;
    message.textContent = "กำลังลงทะเบียน version…";
    message.className = "form-message";
    try {
      const artifact = await api("/api/v1/artifacts", {
        method: "POST",
        body: JSON.stringify({
          project_id: $("#artifact-project").value,
          artifact_type: $("#artifact-type").value,
          key: $("#artifact-register-key").value.trim(),
          storage_url: $("#artifact-storage-url").value.trim(),
          sha256: $("#artifact-sha256").value.trim(),
          metadata
        })
      });
      $("#artifact-key").value = artifact.key;
      $("#artifact-metadata").value = "";
      form.reset();
      message.textContent = `ลงทะเบียนแล้ว · version ${artifact.version}`;
      showToast(`Artifact ${artifact.key} · v${artifact.version} บันทึกแล้ว`);
      await searchArtifacts();
      window.setTimeout(() => closeModal($("#artifact-modal")), 700);
    } catch (error) {
      message.textContent = error.message;
      message.className = "form-message error";
    } finally {
      submit.disabled = false;
    }
  }

  function updateConnectionProgress() {
    const items = $("[data-connection-step]");
    const complete = items.filter((item) => item.checked).length;
    const progress = $("#connection-progress");
    const bar = $("#connection-progress-bar");
    if (progress) progress.textContent = complete + " / " + items.length + " ขั้นตอน";
    if (bar) bar.style.width = (items.length ? complete / items.length * 100 : 0) + "%";
  }


  function compareVersions(left, right) {
    const parse = (value) => String(value || "").replace(/^v/i, "").split(/[.+-]/).slice(0, 3).map((part) => Number.parseInt(part, 10) || 0);
    const a = parse(left);
    const b = parse(right);
    for (let index = 0; index < 3; index += 1) {
      if ((a[index] || 0) > (b[index] || 0)) return 1;
      if ((a[index] || 0) < (b[index] || 0)) return -1;
    }
    return 0;
  }

  function platformAsset(release) {
    const assets = Array.isArray(release?.assets) ? release.assets : [];
    const android = /Android/i.test(navigator.userAgent) || window.Capacitor?.getPlatform?.() === "android";
    const asset = assets.find((item) => android ? /\.apk$/i.test(item.name) : /\.exe$/i.test(item.name));
    return asset?.browser_download_url || release?.html_url || "";
  }

  async function openUpdateUrl(url) {
    const safeUrl = safeHttpUrl(url);
    if (!safeUrl) throw new Error("ลิงก์ดาวน์โหลดไม่ถูกต้อง");
    const browser = window.Capacitor?.Plugins?.Browser;
    if (browser?.open) {
      await browser.open({ url: safeUrl });
      return;
    }
    const opened = window.open(safeUrl, "_blank", "noopener,noreferrer");
    if (!opened) window.location.assign(safeUrl);
  }

  function renderReleaseHistory(releases) {
    const list = $("#version-history-list");
    if (!list) return;
    if (!Array.isArray(releases) || releases.length === 0) {
      list.innerHTML = '<p class="settings-help">ยังไม่มี GitHub Release ที่เผยแพร่ ประวัติจะปรากฏเมื่อมีการเผยแพร่เวอร์ชัน</p>';
      return;
    }
    list.innerHTML = releases.slice(0, 10).map((release) => {
      const date = release.published_at ? formatDate(release.published_at) : "ไม่ระบุวันที่";
      const notes = String(release.body || "ไม่มีรายละเอียดการเปลี่ยนแปลง").trim();
      const summary = notes.length > 420 ? notes.slice(0, 420) + "…" : notes;
      const releaseUrl = safeHttpUrl(release.html_url) || "#";
      return '<article class="version-history-item"><div class="version-history-top"><strong>' +
        escapeHtml(release.tag_name || release.name || "Release") + '</strong><time>' + escapeHtml(date) +
        '</time></div><p>' + escapeHtml(summary) + '</p><a href="' + escapeHtml(releaseUrl) +
        '" target="_blank" rel="noopener noreferrer">รายละเอียดและไฟล์ ↗</a></article>';
    }).join("");
  }

  async function checkForUpdates() {
    const button = $("#check-updates-button");
    const install = $("#install-update-button");
    const status = $("#update-state");
    const message = $("#update-message");
    button.disabled = true;
    install.disabled = true;
    latestUpdateUrl = "";
    status.textContent = "กำลังตรวจสอบ";
    message.textContent = "กำลังติดต่อ GitHub Releases…";
    try {
      const response = await fetch(RELEASES_API + "?per_page=10", {
        headers: { Accept: "application/vnd.github+json" },
        cache: "no-store",
        signal: AbortSignal.timeout(15000)
      });
      if (!response.ok) throw new Error("GitHub Releases ตอบกลับ HTTP " + response.status);
      const releases = await response.json();
      const stable = releases.filter((release) => !release.draft && !release.prerelease && release.tag_name);
      renderReleaseHistory(stable);
      const latest = stable[0];
      $("#installed-version").textContent = "v" + APP_VERSION;
      if (!latest) {
        status.textContent = "ไม่พบ Release";
        $("#latest-version").textContent = "ยังไม่มี Release";
        message.textContent = "Repository ยังไม่มี Release ที่เผยแพร่ จึงยังไม่มีตัวติดตั้งให้อัปเดต";
        return;
      }
      const latestVersion = String(latest.tag_name).replace(/^v/i, "");
      $("#latest-version").textContent = latest.tag_name;
      $("#latest-release-date").textContent = latest.published_at
        ? "เผยแพร่ " + formatDate(latest.published_at) : "วันที่เผยแพร่ไม่ระบุ";
      const updateUrl = platformAsset(latest);
      const comparison = compareVersions(latestVersion, APP_VERSION);
      if (comparison > 0) {
        latestUpdateUrl = updateUrl;
        install.disabled = !updateUrl;
        status.textContent = "มีเวอร์ชันใหม่";
        const platform = /Android/i.test(navigator.userAgent) ? "Android APK" : "Windows EXE";
        message.textContent = updateUrl
          ? "พบ " + latest.tag_name + " สำหรับ " + platform + " — กดดาวน์โหลดอัปเดตเพื่อติดตั้ง"
          : "พบเวอร์ชันใหม่ แต่ Release ยังไม่มีไฟล์ติดตั้งสำหรับอุปกรณ์นี้";
      } else {
        status.textContent = comparison === 0 ? "เป็นเวอร์ชันล่าสุด" : "ติดตั้งใหม่กว่า Release";
        message.textContent = comparison === 0
          ? "โปรแกรมเป็นเวอร์ชันล่าสุดแล้ว"
          : "เวอร์ชันที่ติดตั้งใหม่กว่า Release ล่าสุดในช่อง Stable";
      }
    } catch (error) {
      status.textContent = "ตรวจสอบไม่สำเร็จ";
      message.textContent = (error.message || "ไม่สามารถตรวจสอบ Release ได้") + " — ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง";
      showToast("ตรวจสอบอัปเดตไม่สำเร็จ", "error");
    } finally {
      button.disabled = false;
    }
  }

  async function promptInstallApp() {
    const button = $("#install-app-button");
    if (!deferredInstallPrompt) {
      showToast("หากไม่พบหน้าติดตั้ง ให้เปิดเมนูเบราว์เซอร์แล้วเลือก Add to Home screen", "info");
      return;
    }
    const promptEvent = deferredInstallPrompt;
    deferredInstallPrompt = null;
    button.hidden = true;
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    if (choice?.outcome === "accepted") showToast("เริ่มติดตั้ง CGNForce AI FinallyCore แล้ว");
    else showToast("ยกเลิกการติดตั้งแอป");
  }

  function setupInstallExperience() {
    const button = $("#install-app-button");
    const standalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
    if (standalone) button.hidden = true;
    else {
      window.addEventListener("beforeinstallprompt", (event) => {
        event.preventDefault();
        deferredInstallPrompt = event;
        button.hidden = false;
      });
      window.addEventListener("appinstalled", () => {
        deferredInstallPrompt = null;
        button.hidden = true;
        showToast("ติดตั้ง CGNForce AI FinallyCore สำเร็จ");
      });
    }
    if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
      window.addEventListener("load", () => {
        navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch((error) => console.warn("PWA service worker registration failed", error));
      }, { once: true });
    }
  }

  function bindEvents() {
    document.addEventListener("click", (event) => {
      const program = event.target.closest("[data-open-page]");
      if (program) {
        if (program.dataset.openStudio) selectStudio(program.dataset.openStudio);
        navigate(program.dataset.openPage);
      }

      const studioButton = event.target.closest("[data-studio]");
      if (studioButton && studioButton.id !== "studio-create-job") selectStudio(studioButton.dataset.studio);
      if (event.target.closest("#studio-create-job")) void startStudioJob();
      const nav = event.target.closest("[data-page]");
      if (nav) navigate(nav.dataset.page);
      const go = event.target.closest("[data-go]");
      if (go) navigate(go.dataset.go);
      if (event.target.closest("#connect-button, #header-connect, #banner-connect")) {
        openModal("connect-modal");
      }
      if (event.target.closest("#settings-button")) navigate("settings");
      if (event.target.closest("#settings-change-api, #wizard-connect-api")) openModal("connect-modal");
      if (event.target.closest("#wizard-verify")) {
        void loadHealth().then(() => {
          if (state.health?.status === "ok" && state.health?.database === "ok") {
            $("#connection-wizard-note").textContent = "API และ Database ตอบสนองแล้ว — ตรวจสอบตัวตนด้วย Access Token ต่อได้";
            showToast("API และ Database พร้อม");
          } else {
            $("#connection-wizard-note").textContent = "ยังไม่ผ่าน Health Check: ตรวจ URL, Supabase และ Server Logs";
            showToast("Health Check ยังไม่ผ่าน", "error");
          }
          updateConnectionProgress();
        });
      }
      if (event.target.closest("#system-monitor-refresh")) void refreshSystemMonitor().catch((error) => showToast(error.message, "error"));
      if (event.target.closest("#notifications-refresh")) void loadNotifications().catch((error) => showToast(error.message, "error"));
      if (event.target.closest("#notifications-read-all")) void markAllNotificationsRead().catch((error) => showToast(error.message, "error"));
      const notificationRead = event.target.closest("[data-notification-read]");
      if (notificationRead) void markNotificationRead(notificationRead.dataset.notificationRead).catch((error) => showToast(error.message, "error"));
      if (event.target.closest("#multiphone-connect")) void connectMultiPhone().catch((error) => showToast(error.message, "error"));
      if (event.target.closest("#multiphone-refresh")) void refreshMultiPhoneDevices().catch((error) => showToast(error.message, "error"));
      if (event.target.closest("#multiphone-disconnect")) { sessionStorage.removeItem(MULTIPHONE_TOKEN_KEY); state.multiPhoneDevices = []; $("#multiphone-status").textContent = "DISCONNECTED"; $("#multiphone-summary").textContent = "ตัดการเชื่อมต่อแล้ว"; $("#multiphone-devices").replaceChildren(); }
      const mirrorButton = event.target.closest("[data-multiphone-mirror]");
      if (mirrorButton) { const serial = mirrorButton.dataset.multiphoneMirror; void toggleMultiPhoneMirror(serial, mirrorButton.dataset.action || "start").catch((error) => showToast(error.message, "error")); }
      const detailButton = event.target.closest("[data-multiphone-detail]");
      if (detailButton) void showMultiPhoneDetails(detailButton.dataset.multiphoneDetail).catch((error) => showToast(error.message, "error"));

      if (event.target.closest("#settings-refresh-button")) void loadSettings();
      if (event.target.closest("#check-updates-button")) void checkForUpdates();
      if (event.target.closest("#install-app-button")) void promptInstallApp();
      if (event.target.closest("#install-update-button")) void openUpdateUrl(latestUpdateUrl).catch((error) => showToast(error.message || "เปิดหน้าดาวน์โหลดไม่สำเร็จ", "error"));
      if (event.target.closest("#settings-disconnect")) {
        sessionStorage.removeItem(TOKEN_KEY);
        state.workforceIdentity = null;
        state.workforceAgents = [];
        if (state.workforcePollTimer) window.clearTimeout(state.workforcePollTimer);
        state.workforcePollTimer = null;
        state.workforceRunId = null;
        sessionStorage.removeItem("cgn.workforceRunId");
        setConnected(false);
        void loadSettings();
        showToast("ล้าง Access Token และ Session แล้ว");
      }
      if (event.target.closest("#new-job-button, #jobs-new-button")) {
        if (!token()) return openModal("connect-modal");
        if (!state.projects.length) loadProjects().then(() => openModal("job-modal")).catch((error) => showToast(error.message, "error"));
        else openModal("job-modal");
      }
      const close = event.target.closest("[data-close-modal]");
      if (close) closeModal(close.closest(".modal-backdrop"));
      if (event.target.classList.contains("modal-backdrop")) closeModal(event.target);
      const jobDetails = event.target.closest("[data-job-details]");
      if (jobDetails) {
        loadJobDetails(jobDetails.dataset.jobDetails);
      }
      if (event.target.closest("#artifact-register-button")) {
        if (!token()) return openModal("connect-modal");
        if (!state.projects.length) {
          loadProjects().then(() => openModal("artifact-modal")).catch((error) => showToast(error.message, "error"));
        } else openModal("artifact-modal");
      }
      const approvalButton = event.target.closest("[data-mirin-approval]");
      if (approvalButton) void decideMirinApproval(approvalButton);
      const agentToggle = event.target.closest("[data-agent-toggle]");
      if (agentToggle) void toggleWorkforceAgent(agentToggle.dataset.agentToggle, agentToggle.dataset.enabled === "true");
      if (event.target.closest("#workforce-enable-all")) void enableAllWorkforceAgents();
    });

    $("[data-connection-step]").forEach((input) => {
      const key = "cgn.connectionStep." + input.dataset.connectionStep;
      input.checked = localStorage.getItem(key) === "true";
      input.addEventListener("change", () => {
        localStorage.setItem(key, String(input.checked));
        updateConnectionProgress();
      });
    });
    $("#save-token-button").addEventListener("click", setTokenFromInput);
    $("#api-token").addEventListener("keydown", (event) => {
      if (event.key === "Enter") setTokenFromInput();
    });
    $("#disconnect-button").addEventListener("click", () => {
      sessionStorage.removeItem(TOKEN_KEY);
      $("#api-token").value = "";
      closeModal($("#connect-modal"));
      setConnected(false);
      state.projects = [];
      state.jobs = [];
      state.workforceIdentity = null;
      state.workforceAgents = [];
      if (state.workforcePollTimer) window.clearTimeout(state.workforcePollTimer);
      state.workforcePollTimer = null;
      sessionStorage.removeItem("cgn.workforceRunId");
      state.workforceRunId = null;
      state.workforceRun = null;
      $("#workforce-agents").textContent = "เชื่อมต่อ Supabase เพื่อดู Specialist Registry";
      $("#workforce-role").textContent = "ยังไม่ยืนยันสิทธิ์";
      $("#workforce-submit").disabled = true;
      renderProjects();
      renderJobs();
      showToast("ล้าง access token จาก session แล้ว");
    });
    $("#multiphone-refresh").addEventListener("click", refreshMultiPhone);
    $("#resource-refresh").addEventListener("click", refreshSystemResources);
    $("#media-qc-run").addEventListener("click", runMediaQualityCheck);
    restoreHostToolSettings();
    $("#refresh-button").addEventListener("click", () => {
      loadHealth().then(loadDashboard);
    });
    $("#reload-projects").addEventListener("click", () => loadProjects().catch((error) => showToast(error.message, "error")));
    $("#job-filters").addEventListener("click", (event) => {
      const button = event.target.closest("[data-status]");
      if (!button) return;
      state.jobFilter = button.dataset.status;
      $$("#job-filters .filter-tab").forEach((tab) => tab.classList.toggle("active", tab === button));
      loadJobs().catch((error) => showToast(error.message, "error"));
    });
    $("#artifact-search-submit").addEventListener("click", searchArtifacts);
    $("#artifact-key").addEventListener("keydown", (event) => {
      if (event.key === "Enter") searchArtifacts();
    });
    $("#job-source-image")?.addEventListener("change", uploadJobSourceImage);
    $("#job-form").addEventListener("submit", createJob);
    $("#artifact-form").addEventListener("submit", createArtifact);
    $("#workforce-form").addEventListener("submit", createWorkforceRun);
    $("#workforce-refresh").addEventListener("click", () => { void loadWorkforce(); void loadMirinStatus(); });
    $("#mirin-command-form").addEventListener("submit", submitMirinCommand);
    $("#tool-broker-form")?.addEventListener("submit", submitToolBroker);
    $("#mirin-approvals-refresh")?.addEventListener("click", () => void loadMirinApprovals());
    $("#workforce-cancel-run").addEventListener("click", () => void cancelWorkforceRun());
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") $$(".modal-backdrop:not([hidden])").forEach(closeModal);
    });
  }

  renderModuleSidebar();
  renderCreativeStudios();
  renderOverviewModules();
  renderWorkflowModules();
  bindEvents();
  setupInstallExperience();
  updateConnectionProgress();
  updateClock();
  window.setInterval(updateClock, 1000);
  async function initializeDashboard() {
    if (document.hidden || state.dashboardInitialized) return;
    state.dashboardInitialized = true;
    await loadHealth();
    if (document.hidden) {
      state.dashboardInitialized = false;
      return;
    }
    await loadDashboard();
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return;
    if (!state.dashboardInitialized) {
      void initializeDashboard();
    } else if (state.liveRefreshing) {
      state.liveRefreshPending = true;
    } else {
      void refreshLiveMonitor();
    }
  });
  window.setInterval(refreshLiveMonitor, 5000);
  window.setInterval(() => { if (state.currentPage === "monitor" && !document.hidden) void refreshSystemMonitor().catch(() => {}); }, 15000);
  void initializeDashboard();
})();
