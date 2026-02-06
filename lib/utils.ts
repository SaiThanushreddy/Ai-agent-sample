import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function generateId(): string {
  return Math.random().toString(36).substring(2, 15);
}

export function redactSensitiveInfo(text: string): string {
  // Redact API keys, tokens, passwords
  return text
    .replace(/sk-ant-[a-zA-Z0-9-]+/g, "sk-ant-***REDACTED***")
    .replace(/ghp_[a-zA-Z0-9]+/g, "ghp_***REDACTED***")
    .replace(/password[=:]\s*\S+/gi, "password=***REDACTED***");
}
