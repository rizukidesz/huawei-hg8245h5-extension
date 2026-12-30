# Security

Only use the dashboard with devices and accounts you are authorized to manage. The router and provider determine permissions. Use the official interface for sign-in, logout, recovery and writes. Avoid HTTP on untrusted networks. The extension cannot authenticate a device from page text alone.

## Report privately

Use the repository's **Security → Report a vulnerability** option if available. Otherwise contact the maintainer through a private channel listed on their GitHub profile. If no private channel is available, request one without disclosing the issue publicly.

Include the reviewed commit, affected component, browser and Node versions, expected behavior and a minimal synthetic reproduction. Never send tokens, account data, hashes, device identifiers, actual local addresses, configuration files, logs, captures or screenshots of live equipment.

## Release boundary

Executable updates and remote metadata consumption are disabled. Do not release until independent provenance, review, manual rollback and the pending checks in AUDIT.md are complete. Checksums alone do not authenticate a publisher. Stop previous local services and disable old builds when investigating an incident.
