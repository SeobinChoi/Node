import { expect, it } from "vitest";
import { GET, POST } from "@/app/api/demo/artifacts/route";

it("retires both sides of the anonymous artifact service", async () => {
  for (const handler of [GET, POST]) {
    const response = handler();
    expect(response.status).toBe(410);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).not.toHaveProperty("artifacts");
  }
});
