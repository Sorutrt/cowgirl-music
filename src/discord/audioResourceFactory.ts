import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import type { Readable } from "node:stream";
import { StreamType, createAudioResource } from "@discordjs/voice";
import ffmpegPath from "ffmpeg-static";
import { logError, logInfo } from "../logging.js";

type SpawnLike = (
  command: string,
  args: string[],
  options: { windowsHide: boolean }
) => ChildProcessWithoutNullStreams;

type CreateAudioResourceLike = typeof createAudioResource;

export function createLocalFileAudioResource(
  filePath: string,
  dependencies: {
    spawnLike?: SpawnLike;
    createAudioResourceLike?: CreateAudioResourceLike;
    ffmpegExecutable?: string | null;
  } = {}
) {
  const spawnLike = dependencies.spawnLike ?? (spawn as SpawnLike);
  const createAudioResourceLike = dependencies.createAudioResourceLike ?? createAudioResource;
  const ffmpegExecutable =
    "ffmpegExecutable" in dependencies ? dependencies.ffmpegExecutable : ffmpegPath;

  if (!ffmpegExecutable) {
    throw new Error("ffmpeg-static did not resolve to an executable path.");
  }

  logInfo("audio", "spawning ffmpeg", {
    filePath,
    ffmpegExecutable
  });

  const process = spawnLike(ffmpegExecutable, buildFfmpegArgs(filePath), {
    windowsHide: true
  });
  const stdout = process.stdout as Readable;
  const stderrChunks: Buffer[] = [];

  process.stderr.on("data", (chunk: Buffer | string) => {
    stderrChunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  });

  process.once("spawn", () => {
    logInfo("audio", "ffmpeg spawned", {
      filePath,
      pid: process.pid
    });
  });

  process.once("error", (error) => {
    logError("audio", "ffmpeg process error", {
      filePath,
      message: error.message
    });
  });

  process.once("close", (code) => {
    const stderr = Buffer.concat(stderrChunks).toString().trim();
    logInfo("audio", "ffmpeg process closed", {
      filePath,
      code,
      stderr: stderr || null
    });

    if (code && code !== 0 && "destroy" in stdout && typeof stdout.destroy === "function") {
      stdout.destroy(new Error(stderr || `ffmpeg exited with code ${code}.`));
    }
  });

  return createAudioResourceLike(stdout, { inputType: StreamType.OggOpus });
}

function buildFfmpegArgs(filePath: string): string[] {
  return [
    "-hide_banner",
    "-loglevel",
    "warning",
    "-analyzeduration",
    "0",
    "-i",
    filePath,
    "-af",
    "loudnorm=I=-16:LRA=11:TP=-1.5",
    "-acodec",
    "libopus",
    "-f",
    "ogg",
    "-ar",
    "48000",
    "-ac",
    "2",
    "pipe:1"
  ];
}
