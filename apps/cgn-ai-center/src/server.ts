import "dotenv/config";
import { createClient } from "@supabase/supabase-js";
import { createApp } from "./app.js";

const required = [
  "SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "CGN_WEBHOOK_SECRET",
  "N8N_WEBHOOK_URL",
  "N8N_WEBHOOK_SECRET"
] as const;

for (const name of required) {
  if (!process.env[name]) throw new Error(`Missing required environment variable: ${name}`);
}
const internalAuthSecret = process.env.CGN_INTERNAL_AUTH_SECRET ?? "";
if (internalAuthSecret && (internalAuthSecret.length < 32 || internalAuthSecret.startsWith("CHANGE_ME"))) {
  throw new Error("CGN_INTERNAL_AUTH_SECRET must be a private random value of at least 32 characters");
}

const supabaseUrl = process.env.SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false }
});

const app = createApp({
  supabase,
  webhookSecret: process.env.CGN_WEBHOOK_SECRET!,
  n8nWebhookUrl: process.env.N8N_WEBHOOK_URL!,
  n8nWebhookSecret: process.env.N8N_WEBHOOK_SECRET!,
  cloudWorkers: {
    signature: process.env.CGN_WORKER_SIGNATURE ?? "",
    urls: {
      meta: process.env.CGN_META_WORKER_URL,
      flow: process.env.CGN_FLOW_WORKER_URL,
      reel: process.env.CGN_REEL_WORKER_URL,
      feline: process.env.FELINE_UNIVERSE_WORKER_URL
    }
  },
  lineChannelAccessToken: process.env.LINE_CHANNEL_ACCESS_TOKEN,
  lineUserId: process.env.LINE_USER_ID,
  bearerToken: process.env.CGN_API_BEARER_TOKEN,
  artifactHubUrl: process.env.ARTIFACT_HUB_URL,
  internalAuthSecret: process.env.CGN_INTERNAL_AUTH_SECRET
});

const port = Number(process.env.PORT ?? 3000);
await app.listen({ host: "0.0.0.0", port });
