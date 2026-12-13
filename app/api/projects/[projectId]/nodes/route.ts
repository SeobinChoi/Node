import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireAuth } from "@/lib/utils/auth";
import { requireProjectView, requireProjectEdit } from "@/lib/utils/permissions";
import { createActivityLog } from "@/lib/utils/activity-log";
import { triggerNodeAssignmentNotifications } from "@/lib/utils/notifications";
import { assertWithinNodeLimit } from "@/lib/subscription";
import { snapGraphNodePosition } from "@/lib/utils/graph-grid";
import { z } from "zod";
import { NodeType, ManualStatus } from "@/types";

const CreateNodeSchema = z.object({
  submissionId: z.string().uuid().optional(),
  initialPage: z.string().min(1).max(80000).optional(),
  title: z.string().min(1).max(200),
  description: z.string().optional().nullable(),
  type: z.nativeEnum(NodeType).default(NodeType.TASK),
  manualStatus: z.nativeEnum(ManualStatus).default(ManualStatus.TODO),
  ownerId: z.string().optional().nullable(),
  ownerIds: z.array(z.string()).optional(),
  team: z.string().optional().nullable(),
  teamIds: z.array(z.string()).optional(),
  priority: z.number().int().min(1).max(5).default(3),
  dueAt: z.string().datetime().optional().nullable(),
  phase: z.string().optional().nullable(),
  parentNodeId: z.string().optional().nullable(),
  positionX: z.number().optional(),
  positionY: z.number().optional(),
});

function isForbiddenError(error: unknown) {
  return error instanceof Error && (
    error.message === "Not a member of this project" ||
    error.message.startsWith("Not authorized")
  );
}

// POST /api/projects/[projectId]/nodes - Create new node
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ projectId: string }> }
) {
  try {
    const user = await requireAuth();
    const { projectId } = await params;

    await requireProjectEdit(projectId, user.id);

    const body = await request.json();
    const validated = CreateNodeSchema.parse(body);

    // If ownerIds/ownerId provided, verify they are project members
    if (validated.ownerIds) {
      for (const oid of validated.ownerIds) {
        await requireProjectView(projectId, oid);
      }
    } else if (validated.ownerId && validated.ownerId !== "unassigned") {
      await requireProjectView(projectId, validated.ownerId);
    }

    // Get project to get orgId
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: { orgId: true },
    });

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    // Scope retries to one project and author. A reused key cannot replace a previous submission.
    const stableId = validated.submissionId
      ? "submission_" + createHash("sha256").update(JSON.stringify([projectId,user.id,validated.submissionId])).digest("hex").slice(0,40)
      : undefined;
    const digest = stableId ? createHash("sha256").update(JSON.stringify(validated)).digest("hex") : undefined;
    const replay = async () => {
      if(!stableId) return;
      const existing=await prisma.node.findFirst({where:{id:stableId,projectId},select:{id:true}});
      if(!existing)return;
      const log=await prisma.activityLog.findFirst({where:{projectId,entityId:stableId,userId:user.id,action:"CREATE_NODE"},select:{details:true}});
      return (log?.details as {digest?:string}|null)?.digest===digest
        ? NextResponse.json({id:existing.id,replayed:true})
        : NextResponse.json({error:"This submission key already identifies another version."},{status:409});
    };
    const previous=await replay();
    if(previous)return previous;

    // Check if organization has reached node limit
    try {
      await assertWithinNodeLimit(project.orgId);
    } catch (error) {
      return NextResponse.json(
        {
          error: "LIMIT_REACHED",
          message: error instanceof Error ? error.message : "Node limit reached",
          limit: 20,
        },
        { status: 403 }
      );
    }

    const ownerId = (validated.ownerId && validated.ownerId !== "unassigned") ? validated.ownerId : null;
    const teamId = (validated.team && validated.team !== "none") ? validated.team : null;

    if (validated.parentNodeId) {
      const parentNode = await prisma.node.findFirst({
        where: {
          id: validated.parentNodeId,
          projectId,
        },
        select: { id: true },
      });

      if (!parentNode) {
        return NextResponse.json({ error: "Parent node not found" }, { status: 400 });
      }
    }

    const initialPosition = snapGraphNodePosition(
      {
        x: validated.positionX ?? Math.random() * 800,
        y: validated.positionY ?? Math.random() * 600,
      },
      { isChild: Boolean(validated.parentNodeId) }
    );

    // Use transaction to create node and increment nodeCount atomically
    const node = await prisma.$transaction(async (tx) => {
      const newNode = await tx.node.create({
        data: {
          id: stableId,
          orgId: project.orgId,
          projectId,
          title: validated.title,
          description: validated.description,
          type: validated.type,
          manualStatus: validated.manualStatus,
          ownerId,
          teamId,
          priority: validated.priority,
          dueAt: validated.dueAt ? new Date(validated.dueAt) : null,
          phase: validated.phase,
          parentNodeId: validated.parentNodeId || null,
          positionX: initialPosition.x,
          positionY: initialPosition.y,
          nodeTeams: {
            create: (validated.teamIds || (teamId ? [teamId] : [])).map(tid => ({ teamId: tid }))
          },
          nodeOwners: {
            create: (validated.ownerIds || (ownerId ? [ownerId] : [])).map(oid => ({ userId: oid }))
          }
        },
        include: {
          owner: { select: { name: true } },
          team: { select: { name: true } },
          nodeTeams: { include: { team: { select: { id: true, name: true } } } },
          nodeOwners: { include: { user: { select: { id: true, name: true } } } },
        },
      });

      // Increment organization nodeCount
      await tx.organization.update({
        where: { id: project.orgId },
        data: { nodeCount: { increment: 1 } },
      });

      if(validated.initialPage) {
        await tx.nodePage.create({data:{orgId:project.orgId, projectId, nodeId:newNode.id,
          updatedByUserId:user.id, contentMarkdown:validated.initialPage}});
      }
      await createActivityLog({
        orgId:project.orgId, projectId, userId:user.id, action:"CREATE_NODE",
        entityType:"NODE",entityId:newNode.id,
        details:{title:newNode.title,type:newNode.type,...(digest?{digest}:{}),hasPage:!!validated.initialPage},
      },tx);
      return newNode;
    }).catch(async error=>{
      if(stableId && error?.code==="P2002"){
        const retry=await replay();
        if(retry)return retry;
      }
      throw error;
    });
    if(node instanceof NextResponse)return node;

    // Trigger assignment notifications
    await triggerNodeAssignmentNotifications({
      nodeId: node.id,
      orgId: node.orgId,
      title: node.title,
      ownerIds: validated.ownerIds || (ownerId ? [ownerId] : []),
      teamIds: validated.teamIds || (teamId ? [teamId] : []),
      isNew: true,
    });

    return NextResponse.json(
      {
        id: node.id,
        orgId: node.orgId,
        projectId: node.projectId,
        title: node.title,
        description: node.description,
        type: node.type,
        manualStatus: node.manualStatus,
        ownerName: node.owner?.name || null,
        parentNodeId: node.parentNodeId,
        teamId: node.teamId,
        teamName: node.team?.name || null,
        teams: node.nodeTeams.map((nt) => ({ id: nt.team.id, name: nt.team.name })),
        owners: node.nodeOwners.map((no) => ({ id: no.user.id, name: no.user.name })),
        priority: node.priority,
        dueAt: node.dueAt?.toISOString() || null,
        phase: node.phase,
        positionX: node.positionX,
        positionY: node.positionY,
        commentCount: 0,
        attachmentCount: 0,
        childCount: 0,
        createdAt: node.createdAt.toISOString(),
        updatedAt: node.updatedAt.toISOString(),
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid input", details: error.flatten() }, { status: 400 });
    }

    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (isForbiddenError(error)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    console.error("POST /api/projects/[projectId]/nodes error:", error);

    return NextResponse.json({ error: "Failed to create node" }, { status: 500 });
  }
}
