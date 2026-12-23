import { rmSync } from "node:fs";
rmSync(new URL("../dist", import.meta.url), { recursive: true, force: true });
rmSync(new URL("../dist-test", import.meta.url), { recursive: true, force: true });
