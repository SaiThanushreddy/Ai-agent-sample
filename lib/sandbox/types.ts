export interface CommandResult {
  success: boolean;
  exitCode?: number;
  stdout?: string;
  stderr?: string;
  error?: string;
}

export interface SandboxConfig {
  timeoutMs?: number;
}

export interface AgentConfig {
  model?: string;
  maxSteps?: number;
}

export interface TaskLog {
  type: "info" | "error" | "command" | "output";
  message: string;
  timestamp: Date;
}
