export async function GET(request: Request): Promise<Response> {
  return Response.json({ url: await Promise.resolve(request.url) });
}
