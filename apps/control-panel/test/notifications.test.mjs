import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const database = readFileSync(new URL("../../artifact-hub/src/db.ts", import.meta.url), "utf8");
const server = readFileSync(new URL("../../artifact-hub/src/server.ts", import.meta.url), "utf8");
const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
const javascript = readFileSync(new URL("../public/control-panel.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../public/cgn-ui-v2.css", import.meta.url), "utf8");
const agentWorker = readFileSync(new URL("../../artifact-hub/src/agent-worker.ts", import.meta.url), "utf8");

describe("Persistent Notification Center", () => {
  it("creates a user-scoped inbox with expiry and unread indexes", () => {
    expect(database).toContain("CREATE TABLE IF NOT EXISTS user_notifications");
    expect(database).toContain("user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE");
    expect(database).toContain("expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '90 days')");
    expect(database).toContain("user_notifications_unread_idx");
  });

  it("exposes authenticated list, individual-read and read-all APIs scoped to the current user", () => {
    expect(server).toContain('app.get("/api/notifications", auth');
    expect(server).toContain('app.post("/api/notifications/read-all", auth');
    expect(server).toContain('app.post("/api/notifications/:id/read", auth');
    expect(server).toContain("WHERE user_id=$1 AND expires_at > now()");
    expect(server).toContain("WHERE id=$1 AND user_id=$2 AND expires_at > now()");
    expect(server).toContain("Math.max(1, Math.min(100");
  });

  it("emits private notifications for workforce queue and MIRIN approval events", () => {
    expect(server).toContain("async function createUserNotification(");
    expect(server).toContain('"AI Workforce run queued"');
    expect(server).toContain('"MIRIN approval requested"');
    expect(server).toContain("workforce_run_id: workforceRunId");
    expect(agentWorker).toContain("AI Workforce run completed");
    expect(agentWorker).toContain("AI Workforce run failed");
    expect(agentWorker).toContain("A worker lease expired after the retry limit");
  });

  it("renders the Notification Center with safe text nodes and read controls", () => {
    expect(html).toContain('data-page="notifications"');
    expect(html).toContain('id="page-notifications"');
    expect(html).toContain('id="notification-list"');
    expect(javascript).toContain('api("/api/notifications?limit=50")');
    expect(javascript).toContain('api("/api/notifications/read-all"');
    expect(javascript).toContain("message.textContent = String(item.message || \"\")");
    expect(javascript).toContain("read.dataset.notificationRead = String(item.id)");
    expect(css).toContain(".notification-item");
  });
});
