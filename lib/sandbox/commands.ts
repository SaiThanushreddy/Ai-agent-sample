import { Sandbox } from "sandbox";
import { CommandResult } from "./types";

const DEFAULT_TIMEOUT_MS = 30000;
const MAX_OUTPUT_SIZE = 100000;

function truncateOutput(
  output: string,
  maxSize: number = MAX_OUTPUT_SIZE,
): string {
  if (output.length <= maxSize) return output;
  return (
    output.substring(0, maxSize) +
    `\n...[truncated, ${output.length - maxSize} more bytes]`
  );
}

function createTimeout(ms: number): Promise<never> {
  return new Promise((_, reject) => {
    setTimeout(() => reject(new Error(`Command timed out after ${ms}ms`)), ms);
  });
}

export async function runCommand(
  sandbox: Sandbox,
  cmd: string,
  args: string[] = [],
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<CommandResult> {
  try {
    const runResult = await Promise.race([
      sandbox.runCommand({ cmd, args }),
      createTimeout(timeoutMs),
    ]);

    const stdout = await Promise.race([
      runResult.stdout(),
      createTimeout(5000),
    ]);

    const stderr = await Promise.race([
      runResult.stderr(),
      createTimeout(5000),
    ]);

    return {
      success: runResult.exitCode === 0,
      exitCode: runResult.exitCode ?? -1,
      stdout: truncateOutput(stdout || ""),
      stderr: truncateOutput(stderr || ""),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Command failed";
    return {
      success: false,
      exitCode: -1,
      error: message,
      stdout: "",
      stderr: message.includes("timed out")
        ? "Command execution timed out"
        : "",
    };
  }
}

export async function runPythonCode(
  sandbox: Sandbox,
  code: string,
): Promise<CommandResult> {
  return runCommand(sandbox, "python3", ["-c", code]);
}

export async function runJavaScriptCode(
  sandbox: Sandbox,
  code: string,
): Promise<CommandResult> {
  return runCommand(sandbox, "node", ["-e", code]);
}

export async function runShellCommand(
  sandbox: Sandbox,
  command: string,
): Promise<CommandResult> {
  return runCommand(sandbox, "bash", ["-c", command]);
}
