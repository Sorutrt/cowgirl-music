export function logInfo(scope: string, message: string, details?: Record<string, unknown>): void {
  writeLog("INFO", scope, message, details);
}

export function logError(scope: string, message: string, details?: Record<string, unknown>): void {
  writeLog("ERROR", scope, message, details);
}

function writeLog(
  level: "INFO" | "ERROR",
  scope: string,
  message: string,
  details?: Record<string, unknown>
): void {
  const timestamp = new Date().toISOString();
  const suffix = details ? ` ${JSON.stringify(details)}` : "";
  const line = `[${timestamp}] [${level}] [${scope}] ${message}${suffix}`;

  if (level === "ERROR") {
    console.error(line);
    return;
  }

  console.log(line);
}
