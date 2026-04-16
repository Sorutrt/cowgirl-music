import { describe, expect, mock, test } from "bun:test";
import { createVoiceInactivityMonitor } from "../src/discord/voiceInactivityMonitor.js";

type TimeoutCallback = () => void;

class FakeScheduler {
  private nextId = 1;
  private readonly timers = new Map<number, TimeoutCallback>();

  setTimeout(callback: TimeoutCallback, _timeoutMs: number): ReturnType<typeof setTimeout> {
    const id = this.nextId++;
    this.timers.set(id, callback);

    return id as never;
  }

  clearTimeout(handle: ReturnType<typeof setTimeout>): void {
    this.timers.delete(handle as never);
  }

  runAll(): void {
    for (const [id, callback] of [...this.timers]) {
      this.timers.delete(id);
      callback();
    }
  }
}

function createVoiceState(
  guildId: string,
  channelId: string | null,
  members: Array<{ bot: boolean }>
) {
  const channel = channelId
    ? {
        id: channelId,
        members: new Map(
          members.map((member, index) => [
            String(index),
            {
              user: member
            }
          ])
        )
      }
    : null;

  return {
    guild: {
      id: guildId,
      channels: {
        cache: {
          get: (id: string) => (id === channelId ? channel : undefined)
        }
      }
    },
    channel,
    channelId
  };
}

describe("createVoiceInactivityMonitor", () => {
  test("leaves after the bot is alone in the session channel for the inactivity period", () => {
    const scheduler = new FakeScheduler();
    const leave = mock(async () => undefined);
    const monitor = createVoiceInactivityMonitor({
      inactivityMs: 60_000,
      leave,
      scheduler,
      voiceSessions: {
        hasSession: () => true,
        getSessionChannelId: () => "voice"
      }
    });

    monitor.handleVoiceStateUpdate(
      createVoiceState("guild", "voice", [{ bot: true }]) as never,
      createVoiceState("guild", null, []) as never
    );

    expect(leave).not.toHaveBeenCalled();

    scheduler.runAll();

    expect(leave).toHaveBeenCalledWith("guild");
  });

  test("cancels the pending leave when a non-bot member joins before the timeout", () => {
    const scheduler = new FakeScheduler();
    const leave = mock(async () => undefined);
    const monitor = createVoiceInactivityMonitor({
      inactivityMs: 60_000,
      leave,
      scheduler,
      voiceSessions: {
        hasSession: () => true,
        getSessionChannelId: () => "voice"
      }
    });

    monitor.handleVoiceStateUpdate(
      createVoiceState("guild", "voice", [{ bot: true }]) as never,
      createVoiceState("guild", null, []) as never
    );
    monitor.handleVoiceStateUpdate(
      createVoiceState("guild", null, []) as never,
      createVoiceState("guild", "voice", [{ bot: true }, { bot: false }]) as never
    );

    scheduler.runAll();

    expect(leave).not.toHaveBeenCalled();
  });
});
