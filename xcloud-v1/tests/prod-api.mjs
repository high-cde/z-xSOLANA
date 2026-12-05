import { siwsLogin } from "./siws-login.mjs";
const a = await siwsLogin(), b = await siwsLogin();
console.log("A", a.address, "B", b.address);
process.argv[2] = "https://x-zdos.it/xcloud/api"; process.argv[3] = a.cookie; process.argv[4] = b.cookie;
const t = await import("./api-test.mjs");
const r = await t.run();
await t.cleanup(r.W);
