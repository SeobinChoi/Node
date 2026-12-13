import { expect, it, vi } from "vitest";
vi.mock("@/lib/db/prisma", () => {
  throw new Error("The retired public route must not initialize a database client.");
});
it("cannot return old artifacts or save a new one", async () => {
  const { GET, POST } = await import("@/app/api/demo/artifacts/route");
  for (const handler of [GET, POST]) {
    const result = await handler().json();
    expect(Object.keys(result)).toEqual(["error"]);
  }
});
