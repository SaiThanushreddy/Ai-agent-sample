import { generateText } from "ai";
import { anthropic } from "@ai-sdk/anthropic";
import {
  createSandbox,
  stopSandbox,
  createAgentTools,
  extractToolCalls,
} from "@/lib/sandbox";
import { z } from "zod";

export const maxDuration = 60;

const MessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().max(50000),
});

const RequestSchema = z.object({
  messages: z.array(MessageSchema).min(1).max(100),
});

const SYSTEM_PROMPT = `You are a coding agent running inside a Vercel Sandbox - an isolated Linux environment.

## Available Tools

- **executePython**: Run Python 3.13 code. MUST use print() for output.
- **executeJavaScript**: Run Node.js code. MUST use console.log() for output.
- **executeShell**: Run bash commands.
- **installPythonPackage**: Install pip packages.
- **fetchUrl**: Fetch content from URLs.
- **listDirectory**: List files in a directory.
- **readFile**: Read file contents.
- **writeFile**: Write files.

## Important Rules

1. ALWAYS use print()  - bare expressions produce NO output
2. ALWAYS use console.log() in JavaScript
3. Install packages before importing them
4. Break complex tasks into steps
5. Explain what you're doing

You have full access to a sandboxed Linux environment. Be helpful!`;

export async function POST(req: Request) {
  let sandboxId: string | null = null;

  try {
    const body = await req.json();
    const parseResult = RequestSchema.safeParse(body);

    if (!parseResult.success) {
      return Response.json(
        {
          success: false,
          error: "Invalid request format",
          response: "Invalid message format. Please try again.",
          toolCalls: [],
        },
        { status: 400 },
      );
    }

    const { messages } = parseResult.data;

    const { sandbox, sandboxId: id } = await createSandbox();
    sandboxId = id;

    const tools = createAgentTools(sandbox);

    const result = await generateText({
      model: anthropic("claude-sonnet-4-20250514"),
      system: SYSTEM_PROMPT,
      messages: messages.map((m) => ({
        role: m.role,
        content: m.content,
      })),
      tools,
      maxSteps: 10,
    });

    const toolCalls = extractToolCalls(result.steps);

    await stopSandbox(sandboxId);

    return Response.json({
      success: true,
      response: result.text,
      toolCalls,
      sandboxId,
    });
  } catch (error) {
    if (sandboxId) {
      await stopSandbox(sandboxId);
    }

    const safeErrorMessage =
      error instanceof Error && error.message.includes("VERCEL_OIDC_TOKEN")
        ? "Server configuration error"
        : "An error occurred while processing your request";

    return Response.json(
      {
        success: false,
        error: safeErrorMessage,
        response: "An error occurred. Please try again.",
        toolCalls: [],
      },
      { status: 500 },
    );
  }
}
