import { tool } from "ai";
import { z } from "zod";
import { Sandbox } from "sandbox";
import {
  runCommand,
  runPythonCode,
  runJavaScriptCode,
  runShellCommand,
} from "./commands";

function isValidUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return ["http:", "https:"].includes(parsed.protocol);
  } catch {
    return false;
  }
}

function sanitizePath(path: string): string | null {
  if (path.includes("..") || /[;&|`$(){}[\]<>!#*?]/.test(path)) {
    return null;
  }
  if (!/^[a-zA-Z0-9/_.\-]+$/.test(path)) {
    return null;
  }
  return path;
}

function isValidPackageName(name: string): boolean {
  return /^[a-zA-Z0-9][a-zA-Z0-9._-]*(\[.*\])?([<>=!~]+[a-zA-Z0-9.*]+)?$/.test(
    name,
  );
}

function hasPrintStatement(code: string): boolean {
  const withoutStrings = code
    .replace(/'''[\s\S]*?'''/g, '""')
    .replace(/"""[\s\S]*?"""/g, '""')
    .replace(/'[^']*'/g, '""')
    .replace(/"[^"]*"/g, '""')

    .replace(/#.*$/gm, "");

  return /\bprint\s*\(/.test(withoutStrings);
}

function hasConsoleLog(code: string): boolean {
  const withoutStrings = code
    .replace(/`[^`]*`/g, '""')
    .replace(/'[^']*'/g, '""')
    .replace(/"[^"]*"/g, '""')
    .replace(/\/\/.*$/gm, "")
    .replace(/\/\*[\s\S]*?\*\//g, "");

  return /\bconsole\s*\.\s*log\s*\(/.test(withoutStrings);
}

export function createAgentTools(sandbox: Sandbox) {
  return {
    executePython: tool({
      description: `Execute Python 3.13 code in a Vercel Sandbox.
        THIS IS NOT A REPL - NO OUTPUT UNLESS YOU USE print().
        Every value you want to see MUST be wrapped in print().`,
      parameters: z.object({
        code: z
          .string()
          .max(50000)
          .describe("Python code to execute. MUST use print() for output."),
      }),
      execute: async ({ code }) => {
        if (!hasPrintStatement(code)) {
          return {
            success: false,
            output:
              "ERROR: You MUST include print() to see output. This is NOT a REPL.",
            error: "No print() statement detected",
          };
        }

        const result = await runPythonCode(sandbox, code);
        return {
          success: result.success,
          output: result.stdout || result.stderr,
          error: result.stderr || undefined,
          exitCode: result.exitCode,
        };
      },
    }),

    executeJavaScript: tool({
      description: `Execute JavaScript code using Node.js. Use console.log() for output.`,
      parameters: z.object({
        code: z
          .string()
          .max(50000)
          .describe("JavaScript code. MUST use console.log() for output."),
      }),
      execute: async ({ code }) => {
        if (!hasConsoleLog(code)) {
          return {
            success: false,
            output: "ERROR: Use console.log() to see output.",
            error: "No console.log() detected",
          };
        }

        const result = await runJavaScriptCode(sandbox, code);
        return {
          success: result.success,
          output: result.stdout || result.stderr,
          error: result.stderr || undefined,
          exitCode: result.exitCode,
        };
      },
    }),

    executeShell: tool({
      description: `Execute a bash shell command in the sandbox.`,
      parameters: z.object({
        command: z.string().max(10000).describe("Bash command to execute"),
      }),
      execute: async ({ command }) => {
        const result = await runShellCommand(sandbox, command);
        return {
          success: result.success,
          output: result.stdout || result.stderr,
          error: result.stderr || undefined,
          exitCode: result.exitCode,
        };
      },
    }),

    installPythonPackage: tool({
      description: `Install Python packages using pip.`,
      parameters: z.object({
        packages: z
          .array(z.string().max(100))
          .max(10)
          .describe("Package names to install"),
      }),
      execute: async ({ packages }) => {
        const invalidPackages = packages.filter((p) => !isValidPackageName(p));
        if (invalidPackages.length > 0) {
          return {
            success: false,
            output: "",
            error: `Invalid package names: ${invalidPackages.join(", ")}`,
          };
        }

        const result = await runCommand(sandbox, "pip", [
          "install",
          "--",
          ...packages,
        ]);
        return {
          success: result.success,
          output: result.stdout,
          error: result.stderr || undefined,
        };
      },
    }),

    fetchUrl: tool({
      description: `Fetch content from a URL using curl.`,
      parameters: z.object({
        url: z.string().max(2000).describe("URL to fetch"),
      }),
      execute: async ({ url }) => {
        if (!isValidUrl(url)) {
          return {
            success: false,
            content: "",
            error: "Invalid URL. Must be a valid http:// or https:// URL.",
          };
        }

        const result = await runCommand(sandbox, "curl", [
          "-s",
          "-L",
          "--max-time",
          "10",
          url,
        ]);
        return {
          success: result.success,
          content: result.stdout,
          error: result.stderr || undefined,
        };
      },
    }),

    listDirectory: tool({
      description: `List files in a directory.`,
      parameters: z.object({
        path: z.string().max(500).default("/").describe("Directory path"),
      }),
      execute: async ({ path }) => {
        const safePath = sanitizePath(path);
        if (safePath === null) {
          return {
            success: false,
            files: "",
            error: "Invalid path. Path contains disallowed characters.",
          };
        }

        const result = await runCommand(sandbox, "ls", ["-la", safePath]);
        return {
          success: result.success,
          files: result.stdout,
          error: result.stderr || undefined,
        };
      },
    }),

    readFile: tool({
      description: `Read contents of a file.`,
      parameters: z.object({
        path: z.string().max(500).describe("File path to read"),
      }),
      execute: async ({ path }) => {
        const safePath = sanitizePath(path);
        if (safePath === null) {
          return {
            success: false,
            content: "",
            error: "Invalid path. Path contains disallowed characters.",
          };
        }

        const result = await runCommand(sandbox, "cat", [safePath]);
        return {
          success: result.success,
          content: result.stdout,
          error: result.stderr || undefined,
        };
      },
    }),

    writeFile: tool({
      description: `Write content to a file.`,
      parameters: z.object({
        path: z.string().max(500).describe("File path"),
        content: z.string().max(100000).describe("Content to write"),
      }),
      execute: async ({ path, content }) => {
        const safePath = sanitizePath(path);
        if (safePath === null) {
          return {
            success: false,
            error: "Invalid path. Path contains disallowed characters.",
          };
        }

        const pythonCode = `
import sys
path = ${JSON.stringify(safePath)}
content = ${JSON.stringify(content)}
with open(path, 'w') as f:
    f.write(content)
print(f"Written {len(content)} bytes to {path}")
`;
        const result = await runPythonCode(sandbox, pythonCode);
        return {
          success: result.success,
          output: result.stdout,
          error: result.stderr || undefined,
        };
      },
    }),
  };
}

export interface ToolCallDisplay {
  id: string;
  name: string;
  args: Record<string, unknown>;
  result?: unknown;
  status: "pending" | "running" | "success" | "error";
}

export function extractToolCalls(steps: unknown[]): ToolCallDisplay[] {
  const calls: ToolCallDisplay[] = [];

  for (const step of steps) {
    const s = step as {
      toolCalls?: Array<{
        toolCallId?: string;
        toolName?: string;
        args?: Record<string, unknown>;
      }>;
      toolResults?: Array<{
        toolCallId?: string;
        result?: unknown;
      }>;
    };

    if (s.toolCalls) {
      for (const tc of s.toolCalls) {
        const matchingResult = s.toolResults?.find(
          (r) => r.toolCallId === tc.toolCallId,
        );

        calls.push({
          id: tc.toolCallId || Math.random().toString(36).substring(7),
          name: tc.toolName || "unknown",
          args: tc.args || {},
          result: matchingResult?.result,
          status: matchingResult?.result ? "success" : "pending",
        });
      }
    }
  }

  return calls;
}
