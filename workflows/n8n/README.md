# n8n starter workflow

Import `cgn-job-loop.json` in n8n, then configure the CGN AI Center base URL and
webhook secret in n8n credentials/environment variables. Do not put credentials
in exported workflow JSON.

The template receives an AI Center job at `/webhook/cgn-job`, forwards it to the configured `CGN_WORKER_WEBHOOK_URL`, and expects that worker to post a signed callback to the AI Center. Configure `CGN_WORKER_WEBHOOK_URL` and `CGN_WORKER_SIGNATURE` in the private `.env` file before activating the workflow. The endpoint must be a real, reachable worker that validates the dispatch signature and posts the callback to `/api/v1/webhooks/job-callback` using the configured callback signing contract. The repository worker packages are adapters and do not automatically provide a hosted HTTP endpoint. Add a LINE notification node after the callback only if LINE notifications are enabled in the API environment.


## CGN operations workflows

Import `cgn-operations.json` as a workflow bundle. It contains three inactive workflows:

- **CGN | 01 | Service health** checks n8n, AI Center and Artifact Hub every five minutes when published. The manual trigger supports an initial check. Service hostnames must resolve from the n8n container.
- **CGN | 02 | Work item routing** accepts work items from another workflow and returns validation and routing decisions for the CGNTeam agent owners. It does not invoke agents.
- **CGN | 03 | Artifact metadata** accepts metadata from another workflow and returns normalized names, slugs, tags and validation results. It does not upload files.

The last two workflows are callable subworkflows. Connect them to the real source and destination when those integrations are available. The health workflow reports each service independently in its execution output. Check connectivity from n8n before publishing it. No external account credentials are included in the bundle.

For a self-hosted n8n server, import with `n8n import:workflow --input=cgn-operations.json`. Review imported drafts in the editor and publish only the workflows intended to run.

## n8n Cloud

Use `cgn-cloud-dispatch.json` for n8n Cloud. The local starter uses Docker-only hostnames and environment variables. Follow [the cloud setup guide](../../docs/SUPABASE_N8N_CLOUD_TH.md) to configure the HTTPS gateway and publish the workflow.


## Supabase Free Edge Relay

Import `cgn-free-edge-relay.json` only when using the Supabase Free Edge Function. This is separate from the AI Center cloud-dispatch workflow. The webhook must have Raw Body enabled; the Code node forwards the original bytes and signature unchanged to the Supabase dispatch endpoint. Publish the workflow and set its Production URL as the Supabase Function secret `CGN_FREE_EDGE_N8N_WEBHOOK_URL`. Never add the Supabase service-role key to n8n.
