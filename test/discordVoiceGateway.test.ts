import { describe, expect, mock, test } from "bun:test";
import { AudioPlayerStatus, VoiceConnectionStatus } from "@discordjs/voice";
import { DiscordVoiceGateway } from "../src/discord/discordVoiceGateway.js";

describe("DiscordVoiceGateway", () => {
  test("registers a session immediately on join", async () => {
    const subscribe = mock(() => undefined);
    const connection = {
      subscribe,
      on: mock(() => undefined)
    };
    const player = {
      on: mock(() => undefined),
      stop: mock(() => undefined)
    };
    const gateway = new DiscordVoiceGateway({
      joinVoiceChannelLike: () => connection as never,
      createAudioPlayerLike: () => player as never,
      entersStateLike: async () => undefined
    });

    await gateway.join({
      guildId: "guild",
      channelId: "voice",
      adapterCreator: Symbol("adapter") as never
    });

    expect(gateway.hasSession("guild")).toBe(true);
    expect(gateway.getSessionChannelId("guild")).toBe("voice");
    expect(subscribe).toHaveBeenCalledWith(player);
  });

  test("waits for ready during play", async () => {
    const player = {
      on: mock(() => undefined),
      stop: mock(() => undefined),
      play: mock(() => undefined)
    };
    const connection = {
      subscribe: mock(() => undefined),
      on: mock(() => undefined)
    };
    const entersStateLike = mock(async () => undefined);
    const gateway = new DiscordVoiceGateway({
      joinVoiceChannelLike: () => connection as never,
      createAudioPlayerLike: () => player as never,
      entersStateLike,
      createFileResourceLike: () => ({}) as never
    });

    await gateway.join({
      guildId: "guild",
      channelId: "voice",
      adapterCreator: Symbol("adapter") as never
    });
    await gateway.play("guild", "C:\\audio\\greeting.mp3");

    expect(entersStateLike).toHaveBeenCalledWith(
      connection,
      VoiceConnectionStatus.Ready,
      20_000
    );
    expect(entersStateLike).toHaveBeenCalledWith(
      player,
      AudioPlayerStatus.Playing,
      10_000
    );
  });

  test("notifies playback finished listeners when the player becomes idle", async () => {
    let idleHandler: (() => Promise<void>) | undefined;
    const player = {
      on: mock((event: string, listener: () => Promise<void>) => {
        if (event === AudioPlayerStatus.Idle) {
          idleHandler = listener;
        }
      }),
      stop: mock(() => undefined),
      play: mock(() => undefined)
    };
    const connection = {
      subscribe: mock(() => undefined),
      on: mock(() => undefined)
    };
    const gateway = new DiscordVoiceGateway({
      joinVoiceChannelLike: () => connection as never,
      createAudioPlayerLike: () => player as never,
      entersStateLike: async () => undefined,
      createFileResourceLike: () => ({}) as never
    });
    const listener = mock(async () => undefined);

    gateway.onPlaybackFinished(listener);
    await gateway.join({
      guildId: "guild",
      channelId: "voice",
      adapterCreator: Symbol("adapter") as never
    });

    expect(idleHandler).toBeDefined();

    await idleHandler?.();

    expect(listener).toHaveBeenCalledWith("guild");
  });
});
