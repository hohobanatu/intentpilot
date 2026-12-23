#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { check, InvalidInputError } from "./core/engine.js";
import { analyze } from "./analyzer/engine.js";

function writeStderr(msg: string): void {
  process.stderr.write(msg + "\n");
}

function writeStdout(json: object): void {
  process.stdout.write(JSON.stringify(json) + "\n");
}

function readInputFile(filePath: string): { ok: true; data: unknown } | { ok: false; error: "io" | "json" } {
  let raw: string;
  try {
    raw = readFileSync(filePath, "utf-8");
  } catch {
    return { ok: false, error: "io" };
  }
  try {
    return { ok: true, data: JSON.parse(raw) };
  } catch {
    return { ok: false, error: "json" };
  }
}

function main(): void {
  const args = process.argv.slice(2);

  if (args.length < 1) {
    writeStderr("Usage: intentpilot <check|analyze> --input FILE");
    process.exit(2);
  }

  const command = args[0];
  const inputFlagIndex = args.indexOf("--input");
  if (inputFlagIndex === -1 || inputFlagIndex + 1 >= args.length) {
    writeStderr("Missing --input FILE argument");
    process.exit(2);
  }
  const filePath = args[inputFlagIndex + 1]!;

  const result = readInputFile(filePath);
  if (!result.ok) {
    if (result.error === "io") {
      writeStdout({ error: "IO_OR_INTERNAL" });
      process.exit(2);
    } else {
      writeStdout({ error: "INVALID_INPUT" });
      process.exit(3);
    }
  }

  if (command === "check") {
    try {
      const output = check(result.data);
      writeStdout(output);
      process.exit(0);
    } catch (err) {
      if (err instanceof InvalidInputError) {
        writeStdout({ error: "INVALID_INPUT" });
        process.exit(3);
      }
      writeStdout({ error: "IO_OR_INTERNAL" });
      process.exit(2);
    }
  } else if (command === "analyze") {
    try {
      const output = analyze(result.data);
      writeStdout(output);
      process.exit(0);
    } catch {
      writeStdout({ error: "INVALID_INPUT" });
      process.exit(3);
    }
  } else {
    writeStderr(`Unknown command: ${command}`);
    process.exit(2);
  }
}

main();
