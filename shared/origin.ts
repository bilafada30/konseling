function configuredOrigin(value?: string): string | null {
  if (!value?.trim()) return null;
  try {
    const url = new URL(value.trim());
    return (url.protocol === "http:" || url.protocol === "https:") &&
      url.pathname === "/" &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash
      ? url.origin
      : null;
  } catch {
    return null;
  }
}

export function hasSameOrigin(
  request: Request,
  appOrigin?: string,
  allowedOrigins?: string,
): boolean {
  const origin = request.headers.get("origin");
  if (!origin || origin === "null") return false;
  const url = new URL(request.url);
  const candidates = [
    url.origin,
    configuredOrigin(appOrigin),
    ...(allowedOrigins?.split(",").map((value) => configuredOrigin(value)) ??
      []),
  ];
  return candidates.some(
    (candidate) => candidate !== null && candidate === origin,
  );
}
