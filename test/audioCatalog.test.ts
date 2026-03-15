import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { FileSystemAudioCatalog } from "../src/audio/fileSystemAudioCatalog.js";

describe("FileSystemAudioCatalog", () => {
  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), "cowgirl-music-audio-"));
    await mkdir(join(directory, "nested"));
    await writeFile(join(directory, "greeting.mp3"), "demo");
    await writeFile(join(directory, "nested", "alert.wav"), "demo");
    await writeFile(join(directory, "ignore.txt"), "demo");
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  test("lists supported audio files recursively", async () => {
    const catalog = new FileSystemAudioCatalog(directory);

    await expect(catalog.list()).resolves.toEqual([
      {
        name: "greeting",
        path: join(directory, "greeting.mp3")
      },
      {
        name: "nested/alert",
        path: join(directory, "nested", "alert.wav")
      }
    ]);
  });

  test("finds an entry by display name", async () => {
    const catalog = new FileSystemAudioCatalog(directory);

    await expect(catalog.findByName("nested/alert")).resolves.toEqual({
      name: "nested/alert",
      path: join(directory, "nested", "alert.wav")
    });
  });

  test("returns null when a name is unknown", async () => {
    const catalog = new FileSystemAudioCatalog(directory);

    await expect(catalog.findByName("missing")).resolves.toBeNull();
  });

  test("throws a readable error when the audio directory is missing", async () => {
    const missingDirectory = join(directory, "missing");
    const catalog = new FileSystemAudioCatalog(missingDirectory);

    await expect(catalog.list()).rejects.toThrow(
      `Audio directory "${missingDirectory}" was not found.`
    );
  });
});
