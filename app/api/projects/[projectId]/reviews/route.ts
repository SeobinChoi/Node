import { createHash } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { requireAuth } from "@/lib/utils/auth";
import {
  canViewProject,
  canEditProject,
  isProjectAdmin,
} from "@/lib/utils/permissions";

type Context = { params: Promise<{ projectId: string }> };
const input = z.object({
  nodeId: z.string().min(1),
  base: z.string().nullable(),
  hash: z.string().length(64),
  mode: z.enum(["draft", "restore", "approve"]),
  reason: z.string().trim().min(1).max(180),
  target: z.string().optional(),
});
const snapshot = z.object({
  title: z.string(),
  status: z.string(),
  due: z.string().nullable(),
  hash: z.string(),
});
const entry = z.object({
  selected: snapshot,
  before: snapshot.nullable(),
  reason: z.string(),
  mode: z.enum(["draft", "restore", "approve"]),
  from: z.string().nullable(),
  version: z.number(),
});
const action = "REVIEW_VERSION";
const error = (message: string, status: number) =>
  Response.json({ error: message }, { status });
const conflict = () =>
  error("업무 또는 이력이 변경되었습니다. 다시 조회하세요.", 409);
const selector = {
  id: true,
  userId: true,
  createdAt: true,
  details: true,
  user: { select: { name: true } },
} as const;
function summary(node: {
  title: string;
  manualStatus: string;
  dueAt: Date | null;
  description: string | null;
  page: { contentMarkdown: string } | null;
}) {
  const meta = {
    title: node.title,
    status: node.manualStatus,
    due: node.dueAt?.toISOString() ?? null,
  };
  return {
    ...meta,
    hash: createHash("sha256")
      .update(
        JSON.stringify([meta, node.description, node.page?.contentMarkdown]),
      )
      .digest("hex"),
  };
}
async function access(context: Context) {
  const user = await requireAuth().catch(() => null);
  if (!user?.id) return error("로그인이 필요합니다.", 401);
  const { projectId } = await context.params;
  if (!(await canViewProject(projectId, user.id)))
    return error("접근할 수 없습니다.", 403);
  return {
    projectId,
    userId: user.id,
    edit: await canEditProject(projectId, user.id),
    admin: await isProjectAdmin(projectId, user.id),
  };
}
export async function GET(req: Request, ctx: Context) {
  const scope = await access(ctx);
  if (scope instanceof Response) return scope;
  const { projectId, edit, admin } = scope;
  const params = new URL(req.url).searchParams;
  const id = params.get("nodeId");
  const items = await prisma.node.findMany({
    where: { projectId, type: "TASK" },
    select: { id: true, title: true },
    orderBy: { updatedAt: "desc" },
  });
  if (!items.length && !id)
    return Response.json({ items, edit, admin, history: [] });
  const node = await prisma.node.findFirst({
    where: { projectId, type: "TASK", id: id ?? items[0].id },
    include: { page: { select: { contentMarkdown: true } } },
  });
  if (!node) return error("업무가 없습니다.", 404);
  const current = summary(node);
  const logs = await prisma.activityLog.findMany({
    where: { projectId, action, entityType: "NODE", entityId: node.id },
    select: selector,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 30,
  });
  const history = logs.map((l) => ({
    id: l.id,
    at: l.createdAt,
    author: l.user.name || l.userId,
    ...entry.parse(l.details),
  }));
  if (params.has("export")) {
    const v = history[0];
    if (
      !v ||
      v.mode !== "approve" ||
      v.selected.hash !== current.hash ||
      params.get("export") !== v.id
    )
      return conflict();
    return Response.json(
      { projectId, nodeId: node.id, review: v },
      {
        headers: {
          "Content-Disposition":
            "attachment; filename=review-v" + v.version + ".json",
          "Cache-Control": "private, no-store",
        },
      },
    );
  }
  return Response.json(
    { items, edit, admin, history, current, nodeId: node.id },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
export async function POST(req: Request, ctx: Context) {
  const scope = await access(ctx);
  if (scope instanceof Response) return scope;
  const { projectId, userId, edit, admin } = scope;
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return error("업무·버전·사유를 확인하세요.", 400);
  const { mode, nodeId, reason, base, hash, target } = parsed.data;
  if (!edit || (mode === "approve" && !admin))
    return error("권한이 없습니다.", 403);
  return prisma.$transaction(async (tx) => {
    // Serialize competing decisions. PostgreSQL's transaction start timestamp can precede a prior writer.
    await tx.$queryRaw`SELECT id FROM nodes WHERE id=${nodeId} AND "projectId"=${projectId} FOR UPDATE`;
    const node = await tx.node.findFirst({
      where: { id: nodeId, projectId, type: "TASK" },
      include: { page: { select: { contentMarkdown: true } } },
    });
    if (!node) return error("업무가 없습니다.", 404);
    const current = summary(node);
    const where = { projectId, entityType: "NODE", entityId: nodeId, action };
    const latest = await tx.activityLog.findFirst({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    if ((latest?.id ?? null) !== base || current.hash !== hash)
      return conflict();
    const prior = latest ? entry.parse(latest.details) : null;
    let selected = current;
    if (mode === "restore") {
      const old =
        target &&
        (await tx.activityLog.findFirst({ where: { ...where, id: target } }));
      if (!old) return error("복원할 이력이 없습니다.", 404);
      selected = entry.parse(old.details).selected;
    }
    if (
      mode === "approve" &&
      (!prior ||
        prior.mode === "approve" ||
        prior.selected.hash !== current.hash)
    )
      return conflict();
    const details = {
      mode,
      reason,
      from: mode === "restore" ? (target ?? null) : base,
      selected,
      before: prior?.selected ?? null,
      version: (prior?.version ?? 0) + 1,
    };
    const written = await tx.activityLog.create({
      data: {
        ...where,
        orgId: node.orgId,
        userId,
        details,
        createdAt: new Date(
          Math.max(Date.now(), (latest?.createdAt.getTime() ?? 0) + 1),
        ),
      },
      select: { id: true },
    });
    return Response.json(written, { status: 201 });
  });
}
