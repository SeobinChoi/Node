import { test, expect } from "@playwright/test";
import { prisma } from "@/lib/db/prisma";
import { apiFor, seedWorkspace, cleanupWorkspace } from "./_helpers";

test.skip(
  process.env.RUN_DB_E2E !== "1" ||
    !/^http:\/\/127\.0\.0\.1:/.test(process.env.E2E_BASE_URL ?? "") ||
    new URL(process.env.DATABASE_URL || "file:///").hostname !== "127.0.0.1",
  "Disposable local workspace only",
);
test("atomic retry, access, approval, version conflicts, restore and revocation", async () => {
  const w = await seedWorkspace("e2e-summary");
  const { projectId, orgId } = w;
  const admin = await apiFor(w.user);
  const id = crypto.randomUUID();
  const other = { id, email: id + "@node.local", name: "Reviewer" };
  const client = await apiFor(other);
  const path = "/api/projects/" + projectId;
  const reviews = path + "/reviews";
  try {
    await prisma.user.create({ data: other });
    await prisma.orgMember.create({
      data: { orgId, userId: id, role: "MEMBER", status: "ACTIVE" },
    });
    expect((await client.get(reviews)).status()).toBe(403);
    const member = await prisma.projectMember.create({
      data: { projectId, orgId, userId: id, role: "VIEWER" },
    });
    const data = {
      title: "안내문 작성",
      initialPage: "모의 본문",
      submissionId: crypto.randomUUID(),
    };
    expect((await client.post(path + "/nodes", { data })).status()).toBe(403);
    await prisma.projectMember.update({
      where: { id: member.id },
      data: { role: "EDITOR" },
    });
    const responses = await Promise.all([
      client.post(path + "/nodes", { data }),
      client.post(path + "/nodes", { data }),
    ]);
    expect(responses.map((r) => r.status()).sort()).toEqual([200, 201]);
    const ids = await Promise.all(
      responses.map(async (r) => (await r.json()).id),
    );
    expect(ids[0]).toBe(ids[1]);
    const nodeId = ids[0];
    expect(
      (
        await client.post(path + "/nodes", {
          data: { ...data, title: "다른 업무" },
        })
      ).status(),
    ).toBe(409);
    expect(await prisma.node.count({ where: { projectId } })).toBe(1);
    expect(
      (await prisma.nodePage.findUnique({ where: { nodeId } }))
        ?.contentMarkdown,
    ).toBe(data.initialPage);
    expect(
      await prisma.activityLog.count({
        where: { projectId, entityId: nodeId },
      }),
    ).toBe(1);
    const get = async () =>
      (await admin.get(reviews + "?nodeId=" + nodeId)).json();
    const start = await get();
    const draft = {
      nodeId,
      base: null,
      hash: start.current.hash,
      reason: "모의 검토",
      mode: "draft",
    };
    expect((await client.post(reviews, { data: draft })).status()).toBe(201);
    expect((await admin.post(reviews, { data: draft })).status()).toBe(409);
    const base = (await get()).history[0].id;
    const approval = { ...draft, mode: "approve", base };
    expect((await client.post(reviews, { data: approval })).status()).toBe(403);
    const exportUrl = reviews + "?nodeId=" + nodeId + "&export=";
    expect((await admin.get(exportUrl + base)).status()).toBe(409);
    expect((await admin.post(reviews, { data: approval })).status()).toBe(201);
    const approved = (await get()).history[0].id;
    expect((await admin.get(exportUrl + approved)).status()).toBe(200);
    await prisma.nodePage.update({
      where: { nodeId },
      data: { contentMarkdown: "수정된 본문" },
    });
    expect((await admin.get(exportUrl + approved)).status()).toBe(409);
    const hash = (await get()).current.hash;
    expect(
      (
        await client.post(reviews, {
          data: {
            ...draft,
            hash,
            base: approved,
            mode: "restore",
            target: base,
          },
        })
      ).status(),
    ).toBe(201);
    const after = await get();
    expect(after.history.map((h: { version: number }) => h.version)).toEqual([
      3, 2, 1,
    ]);
    expect(JSON.stringify(after)).not.toContain("모의 본문");
    expect(
      (
        await admin.post(reviews, {
          data: { ...approval, hash, base: after.history[0].id },
        })
      ).status(),
    ).toBe(409);
    await prisma.projectMember.update({
      where: { id: member.id },
      data: { role: "VIEWER" },
    });
    expect((await client.get(reviews)).status()).toBe(200);
    expect((await client.post(reviews, { data: draft })).status()).toBe(403);
    await prisma.projectMember.delete({ where: { id: member.id } });
    expect((await client.get(reviews)).status()).toBe(403);
  } finally {
    await Promise.all([admin.dispose(), client.dispose()]);
    await cleanupWorkspace(orgId, [id, w.user.id]);
  }
});
