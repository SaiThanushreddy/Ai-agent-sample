import { Sandbox } from "sandbox";

const activeSandboxes = new Map<string, Sandbox>();

export async function createSandbox(): Promise<{
  sandbox: Sandbox;
  sandboxId: string;
}> {
  if (!process.env.VERCEL_OIDC_TOKEN) {
    throw new Error(
      "VERCEL_OIDC_TOKEN is required. Run: vercel link && vercel env pull",
    );
  }

  const sandbox = await Sandbox.create({
    runtime: "python3.13",
  });

  const sandboxId = Math.random().toString(36).substring(2, 15);
  activeSandboxes.set(sandboxId, sandbox);

  return { sandbox, sandboxId };
}

export function getSandbox(sandboxId: string): Sandbox | undefined {
  return activeSandboxes.get(sandboxId);
}

export async function stopSandbox(sandboxId: string): Promise<boolean> {
  const sandbox = activeSandboxes.get(sandboxId);
  if (!sandbox) return false;

  try {
    await sandbox.stop();
    activeSandboxes.delete(sandboxId);
    return true;
  } catch {
    activeSandboxes.delete(sandboxId);
    return false;
  }
}
