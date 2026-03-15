import { readdir } from "node:fs/promises";
import { extname, join, relative, sep } from "node:path";
import type { AudioCatalog, AudioEntry } from "./audioCatalog.js";

const DEFAULT_EXTENSIONS = new Set([".mp3", ".wav", ".ogg", ".m4a", ".flac"]);

export class FileSystemAudioCatalog implements AudioCatalog {
  constructor(
    private readonly rootDirectory: string,
    private readonly supportedExtensions: ReadonlySet<string> = DEFAULT_EXTENSIONS
  ) {}

  async list(): Promise<AudioEntry[]> {
    const entries = await this.walk(this.rootDirectory);
    return entries.sort((left, right) => left.name.localeCompare(right.name));
  }

  async findByName(name: string): Promise<AudioEntry | null> {
    const normalizedName = normalizeName(name);
    const entries = await this.list();
    return entries.find((entry) => entry.name === normalizedName) ?? null;
  }

  private async walk(directory: string): Promise<AudioEntry[]> {
    const directoryEntries = await readDirectory(directory, this.rootDirectory);
    const results: AudioEntry[] = [];

    for (const directoryEntry of directoryEntries.sort((left, right) => left.name.localeCompare(right.name))) {
      const fullPath = join(directory, directoryEntry.name);

      if (directoryEntry.isDirectory()) {
        results.push(...(await this.walk(fullPath)));
        continue;
      }

      if (!directoryEntry.isFile()) {
        continue;
      }

      const extension = extname(directoryEntry.name).toLowerCase();
      if (!this.supportedExtensions.has(extension)) {
        continue;
      }

      const relativePath = relative(this.rootDirectory, fullPath);
      const displayName = normalizeName(relativePath.slice(0, relativePath.length - extension.length));
      results.push({
        name: displayName,
        path: fullPath
      });
    }

    return results;
  }
}

function normalizeName(value: string): string {
  return value.split(sep).join("/").replaceAll("\\", "/");
}

async function readDirectory(directory: string, rootDirectory: string) {
  try {
    return await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      throw new Error(`Audio directory "${rootDirectory}" was not found.`);
    }

    throw error;
  }
}
