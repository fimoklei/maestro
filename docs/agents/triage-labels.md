# Triage Labels

The skills speak in terms of two category roles and five state roles. This repo uses the same strings as labels. Every triaged issue carries one of each.

| Category label | Meaning                         |
| -------------- | ------------------------------- |
| `bug`          | Something is broken             |
| `enhancement`  | New feature or improvement      |

| State label        | Meaning                                  |
| ------------------ | ---------------------------------------- |
| `needs-triage`     | Maintainer needs to evaluate this issue  |
| `needs-info`       | Waiting on reporter for more information |
| `ready-for-agent`  | Fully specified, ready for an AFK agent  |
| `ready-for-human`  | Requires human implementation            |
| `wontfix`          | Will not be actioned                     |

One label stands outside these roles:

| Label      | Meaning                                                                                  |
| ---------- | ---------------------------------------------------------------------------------------- |
| `learning` | An approved change to the way of working, followed until it is kept, adjusted or reverted |

A `learning` issue states the problem and its cause, the change, the behaviour expected afterwards, and when to judge it.

When a skill mentions a role (e.g. "apply the AFK-ready triage label"), use the label above.
