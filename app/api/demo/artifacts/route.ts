// No public read or write path, including old clients. Retain pre-existing data untouched.
export const dynamic = "force-dynamic";
export function GET() {
  return Response.json({ error: "공개 저장소는 종료되었습니다. 새로고침 후 현재 탭에 저장하세요." }, {
    status: 410, headers: { "Cache-Control": "no-store" },
  });
}
export const POST = GET;
