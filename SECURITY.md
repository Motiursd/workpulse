# Security Policy

## Supported Versions

Active security support for **WorkPulse**:

| Version | Supported | Notes |
| --- | --- | --- |
| `1.x` (current `main`) | Yes | Receives active security fixes and patches |
| `< 1.0` / legacy branches | No | Upgrade to `1.x` before reporting issues |

## Vulnerability Reporting Method

Please **do not** open public GitHub Issues or pull requests for unpatched security vulnerabilities.

Report vulnerabilities privately using one of these channels:
- **GitHub Private Vulnerability Reporting:** Use the repository's *Security -> Advisories -> Report a vulnerability* tab (preferred).
- **Direct Security Contact:** Send details to the maintainer security inbox listed in the repository profile or deployment contact notes.

Include in your report:
- Affected component/file and endpoint (e.g., workspace isolation, RBAC, auth tokens, invite flow).
- Clear reproduction steps or proof-of-concept.
- Potential impact and any suggested remediation.

## Response Timeline

- **Acknowledgement:** Within 48 hours of receipt.
- **Triage & Severity Assessment:** Within 5 business days.
- **Remediation & Patch Release:** Critical (`P0`) and High (`P1`) issues are prioritized as quickly as possible after verification; medium/low issues are scheduled in upcoming releases.

## Security Update Policy

- Fixes are validated against multi-tenant workspace isolation, RBAC checks, token handling, and regression tests before release.
- Once a patch is published, affected users are advised to rotate compromised secrets/tokens and upgrade to the latest `1.x` release.
- Credit is given to reporters who request attribution unless anonymity is preferred.

## Responsible Disclosure Process

- Give the maintainers reasonable time to investigate, patch, and coordinate a release before public disclosure.
- Do not access, modify, exfiltrate, or disrupt data belonging to other users or workspaces during testing.
- Coordinate any public write-up or advisory details after the fix is available.
