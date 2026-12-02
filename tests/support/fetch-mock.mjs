// Only loaded by Playwright's test servers; production uses the native Google endpoint.
const nativeFetch = globalThis.fetch.bind(globalThis);
globalThis.fetch = (input, options) => {
  const url =
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.href
        : input.url;
  if (url === "https://script.google.com/macros/s/local-test/exec")
    return nativeFetch("http://127.0.0.1:54329/apps-script", options);
  return nativeFetch(input, options);
};
