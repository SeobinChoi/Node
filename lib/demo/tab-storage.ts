export function readTab<T>(key: string, fallback: T): T {
  try {
    const raw = sessionStorage.getItem("node:demo:v2:" + key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function writeTab(key: string, value: unknown) {
  try {
    sessionStorage.setItem("node:demo:v2:" + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
