---
slug: platform-admin-setup
title: Creating the first platform administrator and restoring access
roles: [PLATFORM_ADMIN]
see: [staff-access]
---

# Creating the first platform administrator and restoring access

These commands run on the server and need access to its settings.

## Create the first platform administrator

```bash
pnpm staff:create-admin -- --email <address> --name "<name>" --locale uk
```

The command asks for a password and does not show it. Never pass a password as an argument: the command refuses it. The new administrator sets up two-step verification at the first sign-in to the staff portal.

The command works only while there is no active platform administrator. Others request access in the portal, and a platform administrator approves them.

## Restore access without a phone and recovery codes

If another platform administrator can sign in, ask them to reset your two-step verification in the portal. Otherwise run:

```bash
pnpm staff:reset-admin-2fa -- --email <address>
```

All sessions of this administrator end, and the next sign-in requires a new setup. The password stays the same. The command works only for platform administrators, and each reset is recorded in the audit log.

Have at least two platform administrators, so that one can restore the other's access.
