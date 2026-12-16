import { ConvertError } from "@/lib/errors";
import { convertUrl } from "@/lib/server/convert";

export const dynamic = "force-dynamic";

const STATUS: Record<ConvertError["code"], number> = {
  invalid_url: 400,
  blocked_address: 400,
  not_html: 422,
  empty_content: 422,
  too_large: 422,
  http_error: 502,
  fetch_failed: 502,
  timeout: 504,
};

export async function POST(request: Request) {
  let url: unknown;
  try {
    ({ url } = await request.json());
  } catch {
    return Response.json({ code: "invalid_url", error: new ConvertError("invalid_url").userMessage }, { status: 400 });
  }

  try {
    return Response.json(await convertUrl(url), { headers: { "cache-control": "no-store" } });
  } catch (e) {
    if (e instanceof ConvertError) {
      return Response.json({ code: e.code, error: e.userMessage }, { status: STATUS[e.code] });
    }
    console.error("convert failed", e);
    return Response.json({ code: "fetch_failed", error: new ConvertError("fetch_failed").userMessage }, { status: 502 });
  }
}
