import { describe, expect, mock, test } from "bun:test";
import { PlaybackService } from "../src/application/playbackService.js";
import type { AudioCatalog, AudioEntry } from "../src/audio/audioCatalog.js";
import type { PlaybackFinishedListener, VoiceGateway } from "../src/discord/voiceGateway.js";

const greeting: AudioEntry = {
  name: "greeting",
  path: "C:\\audio\\greeting.mp3"
};

const farewell: AudioEntry = {
  name: "farewell",
  path: "C:\\audio\\farewell.mp3"
};

function createCatalog(
  entries: AudioEntry[] = [greeting, farewell],
  overrides?: Partial<AudioCatalog>
): AudioCatalog {
  const byName = new Map(entries.map((entry) => [entry.name, entry]));

  return {
    list: async () => entries,
    findByName: async (name: string) => byName.get(name) ?? null,
    ...overrides
  };
}

type GatewayMock = VoiceGateway & {
  emitPlaybackFinished(guildId: string): Promise<void>;
};

function createGateway(overrides?: Partial<VoiceGateway>): GatewayMock {
  let playbackFinishedListener: PlaybackFinishedListener | undefined;

  return {
    hasSession: () => true,
    getSessionChannelId: () => "voice",
    join: async () => undefined,
    play: async () => undefined,
    stop: async () => undefined,
    leave: async () => undefined,
    onPlaybackFinished: (listener) => {
      playbackFinishedListener = listener;

      return () => {
        if (playbackFinishedListener === listener) {
          playbackFinishedListener = undefined;
        }
      };
    },
    emitPlaybackFinished: async (guildId: string) => {
      await playbackFinishedListener?.(guildId);
    },
    ...overrides
  };
}

describe("PlaybackService", () => {
  test("lists available audio entries", async () => {
    const service = new PlaybackService(createCatalog(), createGateway());

    await expect(service.listAudio()).resolves.toEqual([greeting, farewell]);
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
      createCatalog([], { findByName: async () => null }),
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

  test("starts playback immediately when the guild is idle", async () => {
    const play = mock(async () => undefined);
    const service = new PlaybackService(createCatalog(), createGateway({ play }));

    await expect(
      service.play({
        guildId: "guild",
        requestedByChannelId: "voice",
        audioName: "greeting"
      })
    ).resolves.toEqual({
      audio: greeting,
      queuePosition: null,
      startedImmediately: true
    });
    expect(play).toHaveBeenCalledWith("guild", greeting.path);
    expect(service.getQueue("guild")).toEqual({
      current: greeting,
      pending: []
    });
  });

  test("queues the next track and advances when playback finishes", async () => {
    const play = mock(async () => undefined);
    const gateway = createGateway({ play });
    const service = new PlaybackService(createCatalog(), gateway);

    await service.play({
      guildId: "guild",
      requestedByChannelId: "voice",
      audioName: "greeting"
    });

    await expect(
      service.play({
        guildId: "guild",
        requestedByChannelId: "voice",
        audioName: "farewell"
      })
    ).resolves.toEqual({
      audio: farewell,
      queuePosition: 1,
      startedImmediately: false
    });
    expect(play).toHaveBeenCalledTimes(1);
    expect(service.getQueue("guild")).toEqual({
      current: greeting,
      pending: [farewell]
    });

    await gateway.emitPlaybackFinished("guild");

    expect(play).toHaveBeenCalledTimes(2);
    expect(play).toHaveBeenLastCalledWith("guild", farewell.path);
    expect(service.getQueue("guild")).toEqual({
      current: farewell,
      pending: []
    });
  });

  test("skip stops the current track and advances to the queued one", async () => {
    const play = mock(async () => undefined);
    const stop = mock(async () => undefined);
    const gateway = createGateway({ play, stop });
    const service = new PlaybackService(createCatalog(), gateway);

    await service.play({
      guildId: "guild",
      requestedByChannelId: "voice",
      audioName: "greeting"
    });
    await service.play({
      guildId: "guild",
      requestedByChannelId: "voice",
      audioName: "farewell"
    });

    await service.skip("guild");
    expect(stop).toHaveBeenCalledWith("guild");

    await gateway.emitPlaybackFinished("guild");

    expect(play).toHaveBeenCalledTimes(2);
    expect(play).toHaveBeenLastCalledWith("guild", farewell.path);
    expect(service.getQueue("guild")).toEqual({
      current: farewell,
      pending: []
    });
  });

  test("rejects skip when nothing is currently playing", async () => {
    const service = new PlaybackService(createCatalog(), createGateway());

    await expect(service.skip("guild")).rejects.toThrow("Nothing is currently playing.");
  });

  test("stop clears the current track and pending queue", async () => {
    const play = mock(async () => undefined);
    const stop = mock(async () => undefined);
    const gateway = createGateway({ play, stop });
    const service = new PlaybackService(createCatalog(), gateway);

    await service.play({
      guildId: "guild",
      requestedByChannelId: "voice",
      audioName: "greeting"
    });
    await service.play({
      guildId: "guild",
      requestedByChannelId: "voice",
      audioName: "farewell"
    });

    await service.stop("guild");

    expect(stop).toHaveBeenCalledWith("guild");
    expect(service.getQueue("guild")).toEqual({
      current: null,
      pending: []
    });

    await gateway.emitPlaybackFinished("guild");

    expect(play).toHaveBeenCalledTimes(1);
  });
});
