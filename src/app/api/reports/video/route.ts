
import { mkdir, stat, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { spawn, type ChildProcess } from "node:child_process";
import { createHash } from "node:crypto";
import { NextRequest } from "next/server";
import { getSession } from "../../../../lib/auth/session";

// Remote VideoFiles directory mounted on this Ubuntu server.
const VIDEO_MOUNT_ROOT =
  process.env.VIDEO_MOUNT_ROOT || "/mnt/video-server";

// HLS cache inside the Next.js project.
const CACHE_DIR = path.join(process.cwd(), "video-cache");

type ConversionJob = {
  process: ChildProcess;
  ready: Promise<void>;
  isReady: boolean;
  error: Error | null;
};

const activeJobs = new Map<string, ConversionJob>();

// Extract everything after VideoFiles from the database path.
function extractVideoPath(rawPath: string): string {
  let candidates: string[] = [];

  try {
    const parsed: unknown = JSON.parse(rawPath);

    if (Array.isArray(parsed)) {
      candidates = parsed.filter(
        (item): item is string => typeof item === "string"
      );
    }
  } catch {
    candidates = [rawPath];
  }

  if (candidates.length === 0) {
    candidates = [rawPath];
  }

  for (const candidate of candidates) {
    const normalized = candidate.replace(/\\/g, "/");

    const match = normalized.match(
      /(?:^|\/)VideoFiles\/(.+\.mp4)$/i
    );

    if (match) {
      const relativePath = path.posix.normalize(match[1]);

      if (
        relativePath === "." ||
        relativePath === ".." ||
        relativePath.startsWith("../") ||
        path.posix.isAbsolute(relativePath)
      ) {
        continue;
      }

      return relativePath;
    }
  }

  throw new Error("No valid VideoFiles MP4 path found");
}

// Start FFmpeg HLS conversion.
function startHlsConversion(
  inputPath: string,
  outputDir: string
): ConversionJob {
  const playlistPath = path.join(outputDir, "index.m3u8");
  const firstSegment = path.join(outputDir, "segment_00000.ts");

  let resolveReady!: () => void;
  let rejectReady!: (error: Error) => void;

  const ready = new Promise<void>((resolve, reject) => {
    resolveReady = resolve;
    rejectReady = reject;
  });

  const ffmpeg = spawn(
    "ffmpeg",
    [
      "-y",
      "-i",
      inputPath,
      "-map",
      "0:v:0",
      "-map",
      "0:a?",
      "-c:v",
      "libx264",
      "-preset",
      "ultrafast",
      "-tune",
      "zerolatency",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      "-f",
      "hls",
      "-hls_time",
      "2",
      "-hls_list_size",
      "0",
      "-hls_playlist_type",
      "event",
      "-hls_flags",
      "independent_segments",
      "-hls_segment_filename",
      path.join(outputDir, "segment_%05d.ts"),
      playlistPath,
    ],
    { windowsHide: true }
  );

  const job: ConversionJob = {
    process: ffmpeg,
    ready,
    isReady: false,
    error: null,
  };

  let errorOutput = "";
  let settled = false;

  const checkInterval = setInterval(async () => {
    if (job.isReady || job.error) return;

    try {
      const [playlistInfo, segmentInfo] = await Promise.all([
        stat(playlistPath),
        stat(firstSegment),
      ]);

      if (playlistInfo.size > 0 && segmentInfo.size > 0) {
        job.isReady = true;
        settled = true;
        clearInterval(checkInterval);
        clearTimeout(timeout);
        resolveReady();
      }
    } catch {
      // FFmpeg is still generating the first segment.
    }
  }, 300);

  const timeout = setTimeout(() => {
    if (!job.isReady && !job.error) {
      job.error = new Error("FFmpeg timed out while generating HLS");

      clearInterval(checkInterval);

      if (!settled) {
        settled = true;
        rejectReady(job.error);
      }

      ffmpeg.kill();
    }
  }, 120000);

  ffmpeg.stderr.on("data", (data) => {
    errorOutput += data.toString();

    if (errorOutput.length > 10000) {
      errorOutput = errorOutput.slice(-10000);
    }
  });

  ffmpeg.on("error", (error) => {
    job.error = error;

    clearInterval(checkInterval);
    clearTimeout(timeout);

    if (!settled) {
      settled = true;
      rejectReady(error);
    }
  });

  ffmpeg.on("close", (code) => {
    clearInterval(checkInterval);
    clearTimeout(timeout);

    if (code !== 0) {
      const error = new Error(
        `FFmpeg exited with code ${code}: ${errorOutput}`
      );

      job.error = error;

      if (!settled) {
        settled = true;
        rejectReady(error);
      }

      console.error("HLS conversion failed:", error);
    }

    if (activeJobs.get(outputDir) === job) {
      activeJobs.delete(outputDir);
    }
  });

  return job;
}

// Main video API.
export async function GET(request: NextRequest) {
  try {
    // Authentication.
    const session = await getSession();

    if (!session) {
      return new Response("Unauthorized", { status: 401 });
    }

    // Get original video path from request.
    const rawVideoPath =
      request.nextUrl.searchParams.get("path");

    if (!rawVideoPath) {
      return new Response("Video path is required", {
        status: 400,
      });
    }

    // Extract everything after VideoFiles/.
    const relativePath = extractVideoPath(rawVideoPath);

    // Construct actual path using mounted Ubuntu directory.
    const videoRoot = path.resolve(VIDEO_MOUNT_ROOT);

    const originalPath = path.resolve(
      videoRoot,
      relativePath
    );

    // Security: prevent access outside mounted directory.
    const relativeCheck = path.relative(
      videoRoot,
      originalPath
    );

    if (
      !relativeCheck ||
      relativeCheck === ".." ||
      relativeCheck.startsWith(`..${path.sep}`) ||
      path.isAbsolute(relativeCheck)
    ) {
      return new Response("Invalid video path", {
        status: 403,
      });
    }

    console.log("VIDEO PATH DEBUG:", {
      receivedPath: rawVideoPath,
      relativePath,
      videoRoot,
      originalPath,
    });

    // Check original video.
    const originalInfo = await stat(originalPath);

    if (!originalInfo.isFile()) {
      return new Response("Video not found", {
        status: 404,
      });
    }

    // Ignore videos smaller than 1 MB.
    if (originalInfo.size < 1024 * 1024) {
      return new Response("Video is too small to play", {
        status: 404,
      });
    }

    // Check whether the video contains a video stream.
    const probe = spawn("ffprobe", [
      "-v",
      "error",
      "-select_streams",
      "v:0",
      "-show_entries",
      "stream=codec_type",
      "-of",
      "csv=p=0",
      originalPath,
    ]);

    const hasVideoStream = await new Promise<boolean>(
      (resolve, reject) => {
        let output = "";

        probe.stdout.on("data", (data) => {
          output += data.toString();
        });

        probe.on("error", reject);

        probe.on("close", (code) => {
          resolve(
            code === 0 && output.trim() === "video"
          );
        });
      }
    );

    if (!hasVideoStream) {
      return new Response(
        "Recording is invalid or contains no video stream.",
        { status: 422 }
      );
    }

    // Generate unique cache folder.
    const hash = createHash("sha256")
      .update(originalPath)
      .digest("hex");

    const outputDir = path.join(CACHE_DIR, hash);
    const playlistPath = path.join(outputDir, "index.m3u8");

    await mkdir(CACHE_DIR, { recursive: true });

    // Check whether a completed cache already exists.
    let cacheIsComplete = false;

    try {
      const playlist = await readFile(
        playlistPath,
        "utf8"
      );

      const playlistInfo = await stat(playlistPath);

      cacheIsComplete =
        playlist.includes("#EXT-X-ENDLIST") &&
        playlistInfo.mtimeMs >= originalInfo.mtimeMs;
    } catch {
      // No completed cache exists.
    }

    // Convert video if cache is missing or outdated.
    if (!cacheIsComplete) {
      let job = activeJobs.get(outputDir);

      if (!job) {
        await rm(outputDir, {
          recursive: true,
          force: true,
        });

        await mkdir(outputDir, { recursive: true });

        job = startHlsConversion(
          originalPath,
          outputDir
        );

        activeJobs.set(outputDir, job);
      }

      await job.ready;

      if (job.error) {
        throw job.error;
      }
    }

    // Read generated HLS playlist.
    let playlist = await readFile(
      playlistPath,
      "utf8"
    );

    // Route HLS segments through authenticated API.
    playlist = playlist.replace(
      /^(segment_\d+\.ts)$/gm,
      `/api/reports/video/${hash}/$1`
    );

    return new Response(playlist, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.apple.mpegurl",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("HLS video error:", error);

    return new Response(
      error instanceof Error
        ? error.message
        : String(error),
      { status: 500 }
    );
  }
}
