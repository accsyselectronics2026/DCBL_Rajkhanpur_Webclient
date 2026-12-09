"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Hls from "hls.js";

function PlaybackContent() {
  const params = useSearchParams();

  const videoRef = useRef<HTMLVideoElement>(null);

  const [playbackError, setPlaybackError] = useState("");
  const [selectedVideoIndex, setSelectedVideoIndex] = useState(0);

  // Read all video paths passed from the Reports page
  const videoPaths = (() => {
    const rawVideos = params.get("videos");

    if (rawVideos) {
      try {
        const parsed = JSON.parse(rawVideos);

        if (Array.isArray(parsed)) {
          return parsed.filter(
            (item): item is string =>
              typeof item === "string" && item.toLowerCase().endsWith(".mp4"),
          );
        }
      } catch (error) {
        console.error("Invalid video list:", error);
      }
    }

    // Backward compatibility with the old single-video URL
    const singleVideo = params.get("video");

    return singleVideo ? [singleVideo] : [];
  })();

  const selectedVideoPath = videoPaths[selectedVideoIndex] || "";

  const videoUrl = selectedVideoPath
    ? `/api/reports/video?path=${encodeURIComponent(selectedVideoPath)}`
    : "";

  // Reset selected video when a new record is opened
  useEffect(() => {
    setSelectedVideoIndex(0);
  }, [params]);

  // HLS playback
  useEffect(() => {
    const videoElement = videoRef.current;

    if (!videoUrl || !videoElement) return;

    setPlaybackError("");

    // Chrome, Edge and other browsers supported by HLS.js
    if (Hls.isSupported()) {
      const hls = new Hls();

      hls.loadSource(videoUrl);
      hls.attachMedia(videoElement);

      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        videoElement.play().catch((error) => {
          console.log("Autoplay prevented:", error);
        });
      });

      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) {
          console.error("HLS playback error:", data);
          setPlaybackError("Unable to play this video.");
        }
      });

      return () => {
        hls.destroy();
      };
    }

    // Safari native HLS support
    if (videoElement.canPlayType("application/vnd.apple.mpegurl")) {
      videoElement.src = videoUrl;

      videoElement.play().catch((error) => {
        console.log("Autoplay prevented:", error);
      });

      return () => {
        videoElement.removeAttribute("src");
        videoElement.load();
      };
    }

    setPlaybackError("Your browser does not support HLS playback.");
  }, [videoUrl]);

  // Only the four requested details
  const details = [
    ["Loader No.", params.get("loader")],
    ["Wagon No.", params.get("wagon")],
    ["Box No.", params.get("box")],
    ["Material", params.get("material")],
  ];

  // Fullscreen
  async function openFullscreen() {
    const videoElement = videoRef.current;

    if (!videoElement) return;

    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await videoElement.requestFullscreen();
      }
    } catch (error) {
      console.error("Fullscreen error:", error);
      setPlaybackError("Unable to open fullscreen mode.");
    }
  }

  return (
    <div className="fixed inset-0 overflow-hidden bg-gray-100 p-3 md:p-4 text-gray-900">
      <div className="max-w-6xl h-full mx-auto bg-white rounded-lg shadow p-4 flex flex-col gap-3 overflow-hidden">
        {/* Page Title */}
        <h1 className="text-xl font-bold shrink-0">Video Playback</h1>

        {/* Record Details */}
        <section className="border border-gray-300 rounded-lg p-3 shrink-0">
          <h2 className="font-semibold text-base mb-3">Record Details</h2>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {details.map(([label, value]) => (
              <div key={label}>
                <p className="text-sm text-gray-500">{label}</p>
                <p className="font-semibold break-words">{value || "-"}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Video Selection */}
        <section className="space-y-2 shrink-0">
          <h2 className="font-semibold text-base">Available Videos</h2>

          {videoPaths.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {videoPaths.map((_, index) => (
                <button
                  key={index}
                  type="button"
                  onClick={() => {
                    setPlaybackError("");
                    setSelectedVideoIndex(index);
                  }}
                  className={`px-4 py-2 rounded-md text-sm font-semibold transition ${
                    selectedVideoIndex === index
                      ? "bg-purple-700 text-white"
                      : "bg-purple-100 text-purple-700 hover:bg-purple-200"
                  }`}
                >
                  Video {index + 1}
                </button>
              ))}
            </div>
          ) : (
            <p className="text-red-600">No videos available.</p>
          )}
        </section>

        {/* Video Player - Takes Remaining Available Space */}
        <section className="flex-1 min-h-0 flex flex-col gap-2">
          <div className="flex items-center justify-between shrink-0">
            <h2 className="font-semibold text-base">
              Video {selectedVideoIndex + 1}
            </h2>

            <button
              type="button"
              onClick={openFullscreen}
              disabled={!videoUrl}
              className="px-4 py-2 rounded-md bg-gray-800 text-white hover:bg-gray-700 disabled:opacity-50 text-sm"
            >
              Full Screen
            </button>
          </div>

          {videoUrl ? (
            <div className="flex-1 min-h-0 bg-black rounded-lg overflow-hidden flex items-center justify-center">
              <video
                key={videoUrl}
                ref={videoRef}
                controls
                autoPlay
                playsInline
                className="w-full h-full object-contain"
              >
                Your browser does not support video playback.
              </video>
            </div>
          ) : (
            <p className="text-red-600">Video URL not available.</p>
          )}

          {playbackError && (
            <p className="text-red-600 text-sm shrink-0">{playbackError}</p>
          )}
        </section>
      </div>
    </div>
  );
}

export default function PlaybackPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          Loading video player...
        </div>
      }
    >
      <PlaybackContent />
    </Suspense>
  );
}
