type RequestLog = {
  method: string;
  path: string;
  status: number;
  durationMs: number;
  errorCode?: string;
  errorMessage?: string;
};

export function logRequest(entry: RequestLog) {
  const level = entry.status >= 500 ? "error" : entry.status >= 400 ? "warn" : "info";
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    ...entry,
  });

  if (level === "error") {
    console.error(line);
  } else {
    console.log(line);
  }
}