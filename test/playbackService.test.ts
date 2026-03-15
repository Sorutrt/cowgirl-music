import { describe, expect, mock, test } from "bun:test";
import { PlaybackService } from "../src/application/playbackService.js";
import type { AudioCatalog, AudioEntry } from "../src/audio/audioCatalog.js";
import type { VoiceGateway } from "../src/discord/voiceGateway.js";

const entry: AudioEntry = {
  name: "greeting",
  path: "C:\\audio\\greeting.mp3"
};

function createCatalog(overrides?: Partial<AudioCatalog>): AudioCatalog {
  return {
    list: async () => [entry],
    findByName: async (name: string) => (name === entry.name ? entry : null),
    ...overrides
  };
}

function createGateway(overrides?: Partial<VoiceGateway>): VoiceGateway {
  return {
    hasSession: () => true,
    join: async () => undefined,
    play: async () => undefined,
    stop: async () => undefined,
    leave: async () => undefined,
    ...overrides
  };
}

describe("PlaybackService", () => {
  test("lists available audio entries", async () => {
    const service = new PlaybackService(createCatalog(), createGateway());

    await expect(service.listAudio()).resolves.toEqual([entry]);
  });

  test("rejects play when no voice session exists", async () => {
    const service = new PlaybackService(
      createCatalog(),
      createGateway({ hasSession: () => false })
    );

    await expect(
      service.play({
        guildId: "guild",
        requestedByChannelId: "voice",
        audioName: "greeting"
      })
    ).rejects.toThrow("Join a voice channel first with /join.");
  });

  test("rejects play when audio is unknown", async () => {
    const service = new PlaybackService(
      createCatalog({ findByName: async () => null }),
      createGateway()
    );

    await expect(
      service.play({
        guildId: "guild",
        requestedByChannelId: "voice",
        audioName: "missing"
      })
    ).rejects.toThrow('Audio "missing" was not found.');
  });

  test("plays known audio through the voice gateway", async () => {
    const play = mock(async () => undefined);
    const service = new PlaybackService(createCatalog(), createGateway({ play }));

    await service.play({
      guildId: "guild",
      requestedByChannelId: "voice",
      audioName: "greeting"
    });

    expect(play).toHaveBeenCalledWith("guild", entry.path);
  });

  test("joins a voice channel through the gateway", async () => {
    const join = mock(async () => undefined);
    const service = new PlaybackService(createCatalog(), createGateway({ join }));

    await service.join({
      guildId: "guild",
      channelId: "voice",
      adapterCreator: Symbol("adapter") as never
    });

    expect(join).toHaveBeenCalledTimes(1);
  });

  test("stops and leaves through the gateway", async () => {
    const stop = mock(async () => undefined);
    const leave = mock(async () => undefined);
    const service = new PlaybackService(createCatalog(), createGateway({ stop, leave }));

    await service.stop("guild");
    await service.leave("guild");

    expect(stop).toHaveBeenCalledWith("guild");
    expect(leave).toHaveBeenCalledWith("guild");
  });
});
