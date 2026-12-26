#!/usr/bin/env node
process.env.KNIP_DISABLE_RAW_TRANSFER = "1";
await import("../node_modules/knip/bin/knip.js");
