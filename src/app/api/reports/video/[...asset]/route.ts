
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { NextRequest } from "next/server";
import { getSession } from "../../../../../lib/auth/session";



const CACHE_DIR = path.join(process.cwd(), "video-cache");

type RouteContext = {
  params: Promise<{
    asset: string[];
  }>;
};

export async function GET(
  _request: NextRequest,
  context: RouteContext
) {
  try {
    // Check whether the user is logged in.
    const session = await getSession();

    if (!session) {
      return new Response("Unauthorized", { status: 401 });
    }

    const { asset } = await context.params;

    // Expected URL:
    // /api/reports/video/HASH/segment_00000.ts
    if (
      asset.length !== 2 ||
      !/^[a-f0-9]{64}$/i.test(asset[0]) ||
      !/^segment_\d+\.ts$/i.test(asset[1])
    ) {
      return new Response("Invalid video segment", {
        status: 400,
      });
    }

    const [hash, filename] = asset;

    const segmentPath = path.join(
      CACHE_DIR,
      hash,
      filename
    );

    const fileInfo = await stat(segmentPath);

    if (!fileInfo.isFile()) {
      return new Response("Video segment not found", {
        status: 404,
      });
    }

    const stream = createReadStream(segmentPath);

    return new Response(
      Readable.toWeb(stream) as ReadableStream,
      {
        status: 200,
        headers: {
          "Content-Type": "video/mp2t",
          "Content-Length": String(fileInfo.size),
          "Cache-Control": "private, max-age=3600",
        },
      }
    );
  } catch (error) {
    console.error("Video segment error:", error);

    return new Response("Unable to load video segment", {
      status: 500,
    });
  }
}
