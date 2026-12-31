import { listDocuments } from "@/lib/api/documents";

/** Whether the material can be read now, for the page's poller: 204, or the API's failure. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const result = await listDocuments(id, {}, 1);
  return new Response(null, { status: result.ok ? 204 : result.status || 503 });
}
