#!/usr/bin/env node
import { createReadStream } from "node:fs";
import { check, InvalidInputError } from "./core/engine.js";
import { analyze, AnalyzerInputError } from "./analyzer/engine.js";
import { evaluateAnalyzerInput, EvaluationInputError, EVALUATION_VERSION } from "./evaluation.js";

const DEFAULT_MAX_INPUT_BYTES = 256 * 1024 * 1024;
const USAGE = "Usage: intentpilot <check|analyze|evaluate> --input FILE [--max-input-bytes N]";

type ReadResult =
  | { ok: true; data: unknown }
  | { ok: false; error: "io" | "json" | "size" };

function writeStderr(message: string): void {
  process.stderr.write(message + "\n");
}

function writeStdout(value: object): void {
  process.stdout.write(JSON.stringify(value) + "\n");
}

function fail(error: "INVALID_INPUT" | "IO_OR_INTERNAL", exitCode: 2 | 3): void {
  writeStdout({ error });
  process.exitCode = exitCode;
}

async function readInputFile(filePath: string, maxBytes: number): Promise<ReadResult> {
  const chunks: Buffer[] = [];
  let total = 0;
  try {
    const stream = createReadStream(filePath);
    for await (const chunk of stream) {
      const buffer = chunk as Buffer;
      total += buffer.length;
      if (total > maxBytes) {
        stream.destroy();
        return { ok: false, error: "size" };
      }
      chunks.push(buffer);
    }
    const raw = Buffer.concat(chunks, total).toString("utf8");
    try {
      return { ok: true, data: JSON.parse(raw) as unknown };
    } catch {
      return { ok: false, error: "json" };
    }
  } catch {
    return { ok: false, error: "io" };
  }
}

interface CliOptions {
  command: "check" | "analyze" | "evaluate";
  input: string;
  maxInputBytes: number;
}

function parseOptions(args: string[]): CliOptions | "help" {
  if (args.includes("--help") || args.includes("-h")) return "help";
  const command = args[0];
  if (command !== "check" && command !== "analyze" && command !== "evaluate") throw new Error("unknown command");
  let input: string | undefined;
  let maxInputBytes = DEFAULT_MAX_INPUT_BYTES;
  for (let index = 1; index < args.length; index++) {
    const argument = args[index]!;
    if (argument === "--input" && input === undefined) {
      const value = args[index + 1];
      if (!value) throw new Error("missing input");
      input = value;
      index++;
    } else if (argument === "--max-input-bytes") {
      const value = args[index + 1];
      const parsed = value === undefined ? Number.NaN : Number(value);
      if (!Number.isSafeInteger(parsed) || parsed <= 0) throw new Error("invalid size");
      maxInputBytes = parsed;
      index++;
    } else {
      throw new Error("unknown argument");
    }
  }
  if (!input) throw new Error("missing input");
  return { command, input, maxInputBytes };
}

async function main(): Promise<void> {
  let options: CliOptions | "help";
  try {
    options = parseOptions(process.argv.slice(2));
  } catch {
    writeStderr(USAGE);
    process.exitCode = 2;
    return;
  }
  if (options === "help") {
    writeStderr(USAGE);
    return;
  }

  const result = await readInputFile(options.input, options.maxInputBytes);
  if (!result.ok) {
    if (result.error === "io") fail("IO_OR_INTERNAL", 2);
    else fail("INVALID_INPUT", 3);
    return;
  }

  try {
    let output: object;
    if (options.command === "check") output = check(result.data);
    else if (options.command === "analyze") output = analyze(result.data);
    else output = { v: EVALUATION_VERSION, ...evaluateAnalyzerInput(result.data) };
    writeStdout(output);
  } catch (error) {
    if (error instanceof InvalidInputError || error instanceof AnalyzerInputError || error instanceof EvaluationInputError) fail("INVALID_INPUT", 3);
    else fail("IO_OR_INTERNAL", 2);
  }
}

void main().catch(() => fail("IO_OR_INTERNAL", 2));
