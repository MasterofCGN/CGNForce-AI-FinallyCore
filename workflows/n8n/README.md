# n8n starter workflow

Import `cgn-job-loop.json` in n8n, then configure the CGN AI Center base URL and
webhook secret in n8n credentials/environment variables. Do not put credentials
in exported workflow JSON.

The template receives an AI Center job, forwards it to a configured worker
webhook, and expects that worker to post a signed callback to the AI Center.
Add a LINE notification node after the callback only if LINE notifications are
enabled in the API environment.


## CGN operations workflows

Import `cgn-operations.json` as a workflow bundle. It contains three inactive workflows:

- **CGN | 01 | Service health** checks n8n, AI Center and Artifact Hub every five minutes when published. The manual trigger supports an initial check. Service hostnames must resolve from the n8n container.
- **CGN | 02 | Work item routing** accepts work items from another workflow and returns validation and routing decisions for the CGNTeam agent owners. It does not invoke agents.
- **CGN | 03 | Artifact metadata** accepts metadata from another workflow and returns normalized names, slugs, tags and validation results. It does not upload files.

The last two workflows are callable subworkflows. Connect them to the real source and destination when those integrations are available. The health workflow reports each service independently in its execution output. Check connectivity from n8n before publishing it. No external account credentials are included in the bundle.

For a self-hosted n8n server, import with `n8n import:workflow --input=cgn-operations.json`. Review imported drafts in the editor and publish only the workflows intended to run.
