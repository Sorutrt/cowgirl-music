import { PassThrough } from "node:stream";
import { describe, expect, mock, test } from "bun:test";
import { StreamType } from "@discordjs/voice";
import { createLocalFileAudioResource } from "../src/discord/audioResourceFactory.js";

describe("createLocalFileAudioResource", () => {
  test("spawns ffmpeg-static and creates an ogg opus resource", () => {
    const stdout = new PassThrough();
    const stderr = new PassThrough();
    const once = mock(() => undefined);
    const createAudioResourceLike = mock(() => ({}) as never);
    const spawnLike = mock(() => ({
      stdout,
      stderr,
      once
    }) as never);

    createLocalFileAudioResource("C:\\audio\\greeting.mp3", {
      spawnLike,
      createAudioResourceLike,
      ffmpegExecutable: "C:\\ffmpeg\\ffmpeg.exe"
    });

    expect(spawnLike).toHaveBeenCalledWith(
      "C:\\ffmpeg\\ffmpeg.exe",
      expect.arrayContaining([
        "-i",
        "C:\\audio\\greeting.mp3",
        "-af",
        "loudnorm=I=-16:LRA=11:TP=-1.5",
        "-acodec",
        "libopus"
      ]),
      { windowsHide: true }
    );
    expect(createAudioResourceLike).toHaveBeenCalledWith(stdout, {
      inputType: StreamType.OggOpus
    });
  });

  test("fails when ffmpeg-static is unavailable", () => {
    expect(() =>
      createLocalFileAudioResource("C:\\audio\\greeting.mp3", {
        ffmpegExecutable: null
      })
    ).toThrow("ffmpeg-static did not resolve to an executable path.");
  });
});
