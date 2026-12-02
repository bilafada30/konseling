export function developmentOrigins(env) {
  const origins = [env.APP_ORIGIN, ...(env.ALLOWED_ORIGINS?.split(",") ?? [])];
  return [
    ...new Set(
      origins.flatMap((value) => {
        if (!value?.trim()) return [];
        try {
          const url = new URL(value.trim());
          return (url.protocol === "http:" || url.protocol === "https:") &&
            !url.username &&
            !url.password &&
            url.pathname === "/" &&
            !url.search &&
            !url.hash
            ? [url.hostname]
            : [];
        } catch {
          return [];
        }
      }),
    ),
  ];
}
