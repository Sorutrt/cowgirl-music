import { describe, expect, mock, test } from "bun:test";
import { ChannelType, MessageFlags } from "discord.js";
import { createInteractionHandler } from "../src/discord/commandHandler.js";

function createPlaybackService(overrides: Record<string, unknown> = {}) {
  return {
    join: async () => undefined,
    listAudio: async () => [],
    play: async () => ({
      audio: {
        name: "greeting",
        path: "C:\\audio\\greeting.mp3"
      },
      queuePosition: null,
      startedImmediately: true
    }),
    getQueue: () => ({
      current: null,
      pending: []
    }),
    skip: async () => undefined,
    stop: async () => undefined,
    leave: async () => undefined,
    ...overrides
  };
}

function createInteraction(commandName: string, overrides: Record<string, unknown> = {}) {
  const events: string[] = [];
  const interaction = {
    commandName,
    deferred: false,
    replied: false,
    guildId: "guild",
    channelId: "text",
    guild: {
      voiceAdapterCreator: Symbol("adapter"),
      members: {
        fetch: async () => ({
          voice: {
            channel: {
              id: "voice",
              name: "General",
              type: ChannelType.GuildVoice
            }
          }
        })
      }
    },
    member: {
      voice: {
        channel: {
          id: "voice",
          name: "General",
          type: ChannelType.GuildVoice
        }
      }
    },
    user: { id: "user" },
    options: {
      getString: () => "greeting"
    },
    isChatInputCommand: () => true,
    inGuild: () => true,
    inCachedGuild: () => true,
    deferReply: async (options: { flags: MessageFlags }) => {
      events.push(`defer:${options.flags}`);
      interaction.deferred = true;
    },
    editReply: async (options: { content: string }) => {
      events.push(`edit:${options.content}`);
      interaction.replied = true;
    },
    followUp: async (options: { content: string }) => {
      events.push(`follow:${options.content}`);
    },
    reply: async (options: { content: string }) => {
      events.push(`reply:${options.content}`);
      interaction.replied = true;
    },
    ...overrides
  };

  return { events, interaction };
}

describe("createInteractionHandler", () => {
  test("defers join interactions before doing voice work", async () => {
    const events: string[] = [];
    const handler = createInteractionHandler({
      join: async () => {
        events.push("join");
      },
      listAudio: async () => [],
      play: async () => ({
        audio: {
          name: "greeting",
          path: "C:\\audio\\greeting.mp3"
        },
        queuePosition: null,
        startedImmediately: true
      }),
      getQueue: () => ({
        current: null,
        pending: []
      }),
      skip: async () => undefined,
      stop: async () => undefined,
      leave: async () => undefined
    } as never);

    const interaction = {
      commandName: "join",
      deferred: false,
      replied: false,
      guildId: "guild",
      guild: {
        voiceAdapterCreator: Symbol("adapter"),
        members: {
          fetch: async () => ({
            voice: {
              channel: {
                id: "voice",
                name: "General",
                type: ChannelType.GuildVoice
              }
            }
          })
        }
      },
      user: { id: "user" },
      isChatInputCommand: () => true,
      inGuild: () => true,
      inCachedGuild: () => true,
      deferReply: async (options: { flags: MessageFlags }) => {
        events.push(`defer:${options.flags}`);
        interaction.deferred = true;
      },
      editReply: async () => {
        events.push("edit");
      }
    };

    await handler(interaction as never);

    expect(events).toEqual([
      `defer:${MessageFlags.Ephemeral}`,
      "join",
      "edit"
    ]);
  });

  test("fetches the guild when join is received from an uncached guild", async () => {
    const adapterCreator = Symbol("adapter");
    const fetchedGuild = {
      voiceAdapterCreator: adapterCreator,
      members: {
        fetch: mock(async () => ({
          voice: {
            channel: {
              id: "voice",
              name: "General",
              type: ChannelType.GuildVoice
            }
          }
        }))
      }
    };
    const fetchGuild = mock(async () => fetchedGuild);
    const join = mock(async () => undefined);
    const handler = createInteractionHandler(
      createPlaybackService({
        join
      }) as never
    );
    const { events, interaction } = createInteraction("join", {
      client: {
        guilds: {
          fetch: fetchGuild
        }
      },
      guild: null,
      member: {},
      inCachedGuild: () => false
    });

    await handler(interaction as never);

    expect(fetchGuild).toHaveBeenCalledWith("guild");
    expect(fetchedGuild.members.fetch).toHaveBeenCalledWith("user");
    expect(join).toHaveBeenCalledWith({
      guildId: "guild",
      channelId: "voice",
      adapterCreator
    });
    expect(events).toEqual([
      `defer:${MessageFlags.Ephemeral}`,
      "edit:Joined General."
    ]);
  });

  test("replies with a playing message when playback starts immediately", async () => {
    const handler = createInteractionHandler(createPlaybackService() as never);
    const { events, interaction } = createInteraction("play");

    await handler(interaction as never);

    expect(events).toEqual([
      `defer:${MessageFlags.Ephemeral}`,
      "edit:Playing `greeting`."
    ]);
  });

  test("replies with a queued message when the track is appended", async () => {
    const handler = createInteractionHandler(
      createPlaybackService({
        play: async () => ({
          audio: {
            name: "greeting",
            path: "C:\\audio\\greeting.mp3"
          },
          queuePosition: 2,
          startedImmediately: false
        })
      }) as never
    );
    const { events, interaction } = createInteraction("play");

    await handler(interaction as never);

    expect(events).toEqual([
      `defer:${MessageFlags.Ephemeral}`,
      "edit:Queued `greeting` at position 2."
    ]);
  });

  test("shows the current track and pending queue", async () => {
    const handler = createInteractionHandler(
      createPlaybackService({
        getQueue: () => ({
          current: {
            name: "greeting",
            path: "C:\\audio\\greeting.mp3"
          },
          pending: [
            {
              name: "farewell",
              path: "C:\\audio\\farewell.mp3"
            }
          ]
        })
      }) as never
    );
    const { events, interaction } = createInteraction("queue");

    await handler(interaction as never);

    expect(events).toEqual([
      `defer:${MessageFlags.Ephemeral}`,
      "edit:Current: `greeting`\nUp next:\n1. `farewell`"
    ]);
  });

  test("defers skip interactions before stopping playback", async () => {
    const events: string[] = [];
    const handler = createInteractionHandler(
      createPlaybackService({
        skip: async () => {
          events.push("skip");
        }
      }) as never
    );
    const { interaction } = createInteraction("skip", {
      deferReply: async (options: { flags: MessageFlags }) => {
        events.push(`defer:${options.flags}`);
        interaction.deferred = true;
      },
      editReply: async (options: { content: string }) => {
        events.push(`edit:${options.content}`);
        interaction.replied = true;
      }
    });

    await handler(interaction as never);

    expect(events).toEqual([
      `defer:${MessageFlags.Ephemeral}`,
      "skip",
      "edit:Skipped the current track."
    ]);
  });

  test("lists a friendly message when the queue is empty", async () => {
    const handler = createInteractionHandler(createPlaybackService() as never);
    const { events, interaction } = createInteraction("queue");

    await handler(interaction as never);

    expect(events).toEqual([
      `defer:${MessageFlags.Ephemeral}`,
      "edit:The queue is empty."
    ]);
  });
});
