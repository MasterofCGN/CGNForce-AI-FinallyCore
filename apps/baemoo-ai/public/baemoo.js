(() => {
  "use strict";

  const TOKEN_KEY = "cgn.accessToken";
  const API_BASE_KEY = "cgn.apiBaseUrl";
  const state = { conversationId: null, messages: [], sending: false, runtimeReady: false };
  const $ = (selector) => document.querySelector(selector);
  const token = () => sessionStorage.getItem(TOKEN_KEY) || "";
  const apiBase = () => {
    const value = localStorage.getItem(API_BASE_KEY) || window.CGN_API_BASE_URL || "";
    if (!value.trim()) return "";
    try {
      const url = new URL(value);
      if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return "";
      return url.origin;
    } catch {
      return "";
    }
  };
  const escapeText = (value) => String(value ?? "");

  async function api(path, options = {}) {
    const { timeoutMs = 15000, ...requestOptions } = options;
    const headers = new Headers(requestOptions.headers || {});
    if (token()) headers.set("authorization", "Bearer " + token());
    if (requestOptions.body && !headers.has("content-type")) headers.set("content-type", "application/json");
    const base = apiBase();
    const endpoint = base ? new URL(path, base + "/").toString() : path;
    const response = await fetch(endpoint, { ...requestOptions, headers, signal: AbortSignal.timeout(timeoutMs) });
    const contentType = response.headers.get("content-type") || "";
    const payload = contentType.includes("application/json") ? await response.json() : await response.text();
    if (!response.ok) {
      const message = payload && typeof payload === "object" ? payload.error : null;
      throw new Error(message || "API request failed with HTTP " + response.status);
    }
    return payload;
  }

  function showStatus(message, isError = false) {
    const node = $("#chatStatus");
    if (!node) return;
    node.textContent = message;
    node.classList.toggle("error", isError);
  }

  function setConnectionState(connected, label) {
    $("#accountStatus").textContent = label || (connected ? "CONNECTED" : "NOT CONNECTED");
    $("#accountStatus").classList.toggle("connected", connected);
    $("#chatInput").disabled = !connected || !state.runtimeReady || state.sending;
    $("#sendMessage").disabled = !connected || !state.runtimeReady || state.sending;
    if (!connected) showStatus("เชื่อมต่อบัญชี CGN ก่อนเริ่มสนทนา");
    else if (!state.runtimeReady) showStatus("บัญชีเชื่อมต่อแล้ว แต่ AI Runtime ยังไม่พร้อมหรือยังไม่ผ่านการอนุมัติ");
    else showStatus("BaeMoo AI พร้อมสนทนา");
  }

  function renderMessages() {
    const container = $("#chatMessages");
    container.replaceChildren();
    if (!state.messages.length) {
      const empty = document.createElement("div");
      empty.className = "chat-empty";
      empty.textContent = "เริ่มบทสนทนาใหม่กับ BaeMoo AI ได้เลย";
      container.append(empty);
      return;
    }
    for (const message of state.messages) {
      const bubble = document.createElement("article");
      bubble.className = "message " + (message.role === "assistant" ? "assistant" : "user");
      const role = document.createElement("small");
      role.textContent = message.role === "assistant" ? "BAEMOO AI" : "YOU";
      const body = document.createElement("p");
      body.textContent = escapeText(message.content);
      bubble.append(role, body);
      if (message.provider_model) {
        const meta = document.createElement("small");
        meta.className = "message-meta";
        meta.textContent = message.provider_model;
        bubble.append(meta);
      }
      container.append(bubble);
    }
    container.scrollTop = container.scrollHeight;
  }

  function renderConversations(items) {
    const list = $("#conversationList");
    list.replaceChildren();
    if (!items.length) {
      const empty = document.createElement("p");
      empty.textContent = "ยังไม่มีประวัติการสนทนา";
      list.append(empty);
      return;
    }
    for (const item of items) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "conversation-item";
      button.dataset.conversationId = item.id;
      const title = document.createElement("strong");
      title.textContent = item.title || "New conversation";
      const meta = document.createElement("small");
      meta.textContent = String(item.message_count || 0) + " messages";
      button.append(title, meta);
      list.append(button);
    }
  }

  async function loadConversations() {
    if (!token()) return renderConversations([]);
    const payload = await api("/api/v1/baemoo/conversations");
    renderConversations(payload.conversations || []);
  }

  async function loadMessages(conversationId) {
    const payload = await api("/api/v1/baemoo/conversations/" + encodeURIComponent(conversationId) + "/messages");
    state.conversationId = conversationId;
    state.messages = payload.messages || [];
    renderMessages();
    document.querySelectorAll("[data-tab]").forEach((button) => button.classList.toggle("active", button.dataset.tab === "chat"));
    document.querySelectorAll(".page").forEach((page) => page.classList.toggle("active", page.id === "chat"));
    $("#title").textContent = "แชทกับ BaeMoo";
  }

  async function createConversation() {
    const payload = await api("/api/v1/baemoo/conversations", {
      method: "POST",
      body: JSON.stringify({ title: "New conversation" })
    });
    state.conversationId = payload.conversation.id;
    state.messages = [];
    renderMessages();
    await loadConversations();
  }

  async function sendMessage() {
    if (state.sending) return;
    if (!token()) {
      showStatus("กรุณาเชื่อมต่อบัญชีในเมนูบัญชีผู้ใช้", true);
      return;
    }
    if (!state.runtimeReady) {
      showStatus("AI Runtime ยังไม่พร้อม ตรวจสอบ Settings และ Provider ก่อน", true);
      return;
    }
    const input = $("#chatInput");
    const message = input.value.trim();
    if (!message) return;
    state.sending = true;
    input.value = "";
    if (!state.conversationId) {
      try {
        await createConversation();
      } catch (error) {
        state.sending = false;
        input.value = message;
        setConnectionState(Boolean(token()), "API ERROR");
        showStatus(error.message, true);
        return;
      }
    }
    state.messages.push({ role: "user", content: message });
    renderMessages();
    setConnectionState(true, "SENDING");
    try {
      const payload = await api("/api/v1/baemoo/conversations/" + encodeURIComponent(state.conversationId) + "/messages", {
        method: "POST",
        body: JSON.stringify({ message }),
        timeoutMs: 210000
      });
      state.messages.push(payload.assistant_message);
      renderMessages();
      await loadConversations();
      showStatus("ตอบกลับแล้ว · " + (payload.assistant_message.provider_model || "configured model"));
    } catch (error) {
      const failure = document.createElement("p");
      failure.className = "chat-error";
      failure.textContent = error.message;
      $("#chatMessages").append(failure);
      showStatus(error.message, true);
    } finally {
      state.sending = false;
      setConnectionState(Boolean(token()));
      input.focus();
    }
  }

  async function loadRuntime() {
    if (!token()) {
      state.runtimeReady = false;
      $("#runtimeState").textContent = "NOT CONNECTED";
      $("#runtimeDetails").textContent = "เข้าสู่ระบบเพื่ออ่านสถานะ Runtime";
      setConnectionState(false);
      return;
    }
    try {
      const runtime = await api("/api/v1/workforce/status");
      state.runtimeReady = Boolean(runtime.inference_ready);
      $("#runtimeState").textContent = state.runtimeReady ? "READY" : "GATED";
      $("#runtimeDetails").textContent =
        "Worker " + (runtime.worker_enabled ? "ON" : "OFF") +
        " · Provider " + (runtime.provider_configured ? "CONFIGURED" : "MISSING") +
        " · Data approval " + (runtime.provider_data_approved ? "APPROVED" : "PENDING");
      setConnectionState(true);
    } catch (error) {
      state.runtimeReady = false;
      $("#runtimeState").textContent = "UNAVAILABLE";
      $("#runtimeDetails").textContent = error.message;
      setConnectionState(Boolean(token()), "API ERROR");
    }
  }

  async function connectAccount() {
    const urlValue = $("#baemooApiUrl").value.trim();
    const accessToken = $("#baemooToken").value.trim();
    if (urlValue) {
      try {
        const url = new URL(urlValue);
        if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new Error();
        localStorage.setItem(API_BASE_KEY, url.origin);
      } catch {
        showStatus("API Base URL ต้องเป็น HTTP/HTTPS URL ที่ถูกต้องและไม่มี credential", true);
        return;
      }
    } else {
      localStorage.removeItem(API_BASE_KEY);
    }
    if (accessToken) sessionStorage.setItem(TOKEN_KEY, accessToken);
    if (!token()) {
      showStatus("กรุณาใส่ Supabase user access token", true);
      return;
    }
    try {
      const identity = await api("/api/v1/workforce/me");
      $("#accountIdentity").textContent = identity.email + " · " + identity.role;
      $("#baemooToken").value = "";
      await loadRuntime();
      await loadConversations();
      showStatus("เชื่อมต่อบัญชี CGN สำเร็จ");
    } catch (error) {
      sessionStorage.removeItem(TOKEN_KEY);
      setConnectionState(false, "AUTH FAILED");
      showStatus(error.message, true);
    }
  }

  function disconnectAccount() {
    sessionStorage.removeItem(TOKEN_KEY);
    state.conversationId = null;
    state.messages = [];
    state.runtimeReady = false;
    renderMessages();
    renderConversations([]);
    $("#accountIdentity").textContent = "ยังไม่เชื่อมต่อ";
    setConnectionState(false);
    $("#runtimeState").textContent = "NOT CONNECTED";
    $("#runtimeDetails").textContent = "เข้าสู่ระบบเพื่ออ่านสถานะ Runtime";
  }

  function switchTab(tab) {
    const tabs = ["chat", "history", "models", "datasets", "monitor", "skills", "plugins", "settings", "account"];
    const titles = ["แชทกับ BaeMoo", "ประวัติการสนทนา", "จัดการโมเดล", "ชุดข้อมูล Coding", "Model Monitor", "Skills", "Plugins", "ปรับแต่งระบบ", "บัญชีผู้ใช้"];
    const index = tabs.indexOf(tab);
    if (index < 0) return;
    document.querySelectorAll("[data-tab]").forEach((button) => button.classList.toggle("active", button.dataset.tab === tab));
    document.querySelectorAll(".page").forEach((page) => page.classList.toggle("active", page.id === tab));
    $("#title").textContent = titles[index];
    if (tab === "history") loadConversations().catch((error) => showStatus(error.message, true));
    if (tab === "monitor") loadRuntime();
  }

  document.querySelectorAll("[data-tab]").forEach((button) => {
    button.addEventListener("click", () => switchTab(button.dataset.tab));
  });
  $("#sendMessage").addEventListener("click", sendMessage);
  $("#runtimeRefresh").addEventListener("click", () => void loadRuntime());
  $("#chatInput").addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendMessage();
    }
  });
  $("#newConversation").addEventListener("click", async () => {
    if (!token()) return switchTab("account");
    try {
      await createConversation();
      switchTab("chat");
    } catch (error) {
      showStatus(error.message, true);
    }
  });
  $("#conversationList").addEventListener("click", (event) => {
    const button = event.target.closest("[data-conversation-id]");
    if (button) loadMessages(button.dataset.conversationId).catch((error) => showStatus(error.message, true));
  });
  $("#baemooConnect").addEventListener("click", connectAccount);
  $("#baemooDisconnect").addEventListener("click", disconnectAccount);
  $("#save").addEventListener("click", () => {
    const settings = {
      name: $("#assistantName").value,
      language: $("#language").value,
      tone: $("#tone").value,
      prompt: $("#systemPrompt").value
    };
    localStorage.setItem("baemoo.settings", JSON.stringify(settings));
    $("#saved").textContent = "บันทึกค่าตั้งต้นในเบราว์เซอร์นี้แล้ว";
  });
  $("#modelFile").addEventListener("change", (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const models = JSON.parse(localStorage.getItem("baemoo.models") || "[]");
    models.push({ name: file.name, size: (file.size / 1048576).toFixed(2) + " MB" });
    localStorage.setItem("baemoo.models", JSON.stringify(models));
    $("#modelInfo").textContent = "บันทึก metadata เท่านั้น: " + file.name + " — weights ไม่ได้ถูกอัปโหลด";
    $("#modelsList").textContent = models.map((model) => model.name + " · " + model.size).join("\n");
  });
  $("#datasetFile").addEventListener("change", (event) => {
    const file = event.target.files?.[0];
    if (file) $("#datasetInfo").textContent = file.name + " · " + (file.size / 1048576).toFixed(2) + " MB — ยังไม่ได้อัปโหลดหรือฝึก";
  });

  $("#baemooApiUrl").value = localStorage.getItem(API_BASE_KEY) || "";
  if (token()) {
    api("/api/v1/workforce/me").then(async (identity) => {
      $("#accountIdentity").textContent = identity.email + " · " + identity.role;
      await loadRuntime();
      await loadConversations();
    }).catch(() => disconnectAccount());
  } else {
    setConnectionState(false);
  }
  $("#modelsList").textContent = JSON.parse(localStorage.getItem("baemoo.models") || "[]")
    .map((model) => model.name + " · " + model.size).join("\n") || "ยังไม่มีรายการโมเดลในเครื่อง";
})();