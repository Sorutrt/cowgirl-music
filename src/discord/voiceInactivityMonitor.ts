import type { VoiceState } from "discord.js";
import { logError, logInfo } from "../logging.js";

interface VoiceMemberLike {
  user: {
    bot: boolean;
  };
}

interface VoiceChannelLike {
  id: string;
  members: {
    values(): IterableIterator<VoiceMemberLike>;
  };
}

type VoiceStateLike = Pick<VoiceState, "channel" | "channelId" | "guild">;

interface VoiceSessionLookup {
  hasSession(guildId: string): boolean;
  getSessionChannelId(guildId: string): string | null;
}

interface TimerScheduler {
  setTimeout(callback: () => void, timeoutMs: number): ReturnType<typeof setTimeout>;
  clearTimeout(handle: ReturnType<typeof setTimeout>): void;
}

interface VoiceInactivityMonitorOptions {
  inactivityMs?: number;
  leave: (guildId: string) => Promise<void>;
  scheduler?: TimerScheduler;
  voiceSessions: VoiceSessionLookup;
}

const defaultScheduler: TimerScheduler = {
  setTimeout: (callback, timeoutMs) => setTimeout(callback, timeoutMs),
  clearTimeout: (handle) => clearTimeout(handle)
};

export function createVoiceInactivityMonitor({
  inactivityMs = 60_000,
  leave,
  scheduler = defaultScheduler,
  voiceSessions
}: VoiceInactivityMonitorOptions) {
  const pendingLeaves = new Map<string, ReturnType<typeof setTimeout>>();

  const clearPendingLeave = (guildId: string) => {
    const handle = pendingLeaves.get(guildId);
    if (!handle) {
      return;
    }

    scheduler.clearTimeout(handle);
    pendingLeaves.delete(guildId);
  };

  const handleVoiceStateUpdate = (oldState: VoiceStateLike, newState: VoiceStateLike): void => {
    const guildId = newState.guild.id;
    const sessionChannelId = voiceSessions.getSessionChannelId(guildId);

    if (!voiceSessions.hasSession(guildId) || !sessionChannelId) {
      clearPendingLeave(guildId);
      return;
    }

    if (oldState.channelId !== sessionChannelId && newState.channelId !== sessionChannelId) {
      return;
    }

    const channel = resolveChannel(sessionChannelId, oldState, newState);
    if (!channel) {
      return;
    }

    if (hasNonBotMember(channel)) {
      clearPendingLeave(guildId);
      return;
    }

    if (pendingLeaves.has(guildId)) {
      return;
    }

    logInfo("voice", "scheduling inactivity leave", {
      guildId,
      channelId: sessionChannelId,
      inactivityMs
    });

    const handle = scheduler.setTimeout(() => {
      pendingLeaves.delete(guildId);

      if (
        !voiceSessions.hasSession(guildId) ||
        voiceSessions.getSessionChannelId(guildId) !== sessionChannelId ||
        hasNonBotMember(channel)
      ) {
        return;
      }

      logInfo("voice", "leaving inactive voice channel", {
        guildId,
        channelId: sessionChannelId
      });

      void leave(guildId).catch((error) => {
        logError("voice", "failed to leave inactive voice channel", {
          guildId,
          channelId: sessionChannelId,
          error: error instanceof Error ? error.stack ?? error.message : String(error)
        });
      });
    }, inactivityMs);

    pendingLeaves.set(guildId, handle);
  };

  return {
    dispose: () => {
      for (const guildId of pendingLeaves.keys()) {
        clearPendingLeave(guildId);
      }
    },
    handleVoiceStateUpdate
  };
}

function resolveChannel(
  channelId: string,
  oldState: VoiceStateLike,
  newState: VoiceStateLike
): VoiceChannelLike | null {
  const candidates: unknown[] = [
    newState.channel?.id === channelId ? newState.channel : undefined,
    oldState.channel?.id === channelId ? oldState.channel : undefined,
    newState.guild.channels.cache.get(channelId),
    oldState.guild.channels.cache.get(channelId)
  ];

  for (const candidate of candidates) {
    if (isVoiceChannelLike(candidate)) {
      return candidate;
    }
  }

  return null;
}

function hasNonBotMember(channel: VoiceChannelLike): boolean {
  for (const member of channel.members.values()) {
    if (!member.user.bot) {
      return true;
    }
  }

  return false;
}

function isVoiceChannelLike(channel: unknown): channel is VoiceChannelLike {
  if (!channel || typeof channel !== "object") {
    return false;
  }

  const candidate = channel as {
    id?: unknown;
    members?: {
      values?: unknown;
    };
  };

  return typeof candidate.id === "string" && typeof candidate.members?.values === "function";
}
