import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";

function appForRole(role?: string, bearerToken?: string) {
  const getUser = vi.fn().mockResolvedValue({
    data: { user: { id: "user-1", email: "user@example.com", app_metadata: { role }, user_metadata: { role: "owner" } } },
    error: null
  });
  const app = createApp({
    supabase: { auth: { getUser } } as never,
    webhookSecret: "test-webhook-secret",
    n8nWebhookUrl: "http://localhost:5678/webhook/test",
    n8nWebhookSecret: "test-n8n-secret",
    bearerToken
  });
  return { app, getUser };
}

describe("direct write authorization", () => {
  for (const path of ["/api/v1/jobs", "/api/v1/artifacts"]) {
    it.each([undefined, "viewer", "unknown"])("rejects role %s for " + path, async (role) => {
      const { app } = appForRole(role);
      try {
        const response = await app.inject({ method: "POST", url: path, headers: { authorization: "Bearer user-token" }, payload: {} });
        expect(response.statusCode).toBe(403);
      } finally {
        await app.close();
      }
    });

    it.each(["owner", "admin", "editor"])("allows role %s to reach validation for " + path, async (role) => {
      const { app } = appForRole(role);
      try {
        const response = await app.inject({ method: "POST", url: path, headers: { authorization: "Bearer user-token" }, payload: {} });
        expect(response.statusCode).toBe(400);
      } finally {
        await app.close();
      }
    });

    it("preserves trusted service bearer access for " + path, async () => {
      const { app, getUser } = appForRole(undefined, "service-token");
      try {
        const response = await app.inject({ method: "POST", url: path, headers: { authorization: "Bearer service-token" }, payload: {} });
        expect(response.statusCode).toBe(400);
        expect(getUser).not.toHaveBeenCalled();
      } finally {
        await app.close();
      }
    });
  }
});
