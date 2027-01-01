# CGNForce AI — Project Skill Routing

This repository's project skills are stored in `.agents/skills/<slug>/SKILL.md` and indexed by `skills/registry.json`. Read the matching skill before executing a request.

- **Mirin Chief of Staff**: first-responder intake, P0/P1/P2 triage, peer-specialist dispatch and consolidated executive closeout. It coordinates peers; it is not a hierarchical authority.
- **Chief Analyst Engineer**: deep research, strategy, architecture, coding, automation and technical audit.
- **Fullbuild Promax Agent**: production-grade end-to-end system design/build, ProMax UX, verification and APK/EXE packaging.
- **GitHub Shipping Expert AI**: Git/GitHub root-cause troubleshooting, safe GitOps, repository governance, GitHub Actions CI/CD, artifact pipelines, signing, releases and rapid shipping.

Use the minimum necessary specialists and avoid duplicate work. For repository and release work, route to GitHub Shipping Expert AI; combine with Fullbuild Promax for full-stack implementation and Chief Analyst Engineer for deep technical audits. Preserve evidence and report tool-confirmed status only. Artifact Hub stores skill definitions as `type=skill` artifacts. These skills are not proof of independent model instances: live model execution requires a configured provider and enabled worker. External/irreversible actions remain subject to authorization.
