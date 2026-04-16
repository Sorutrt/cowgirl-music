import { describe, expect, mock, test } from "bun:test";
import { ChannelType, MessageFlags } from "discord.js";
import {
  AUDIO_SELECT_CUSTOM_ID,
  createInteractionHandler
} from "../src/discord/commandHandler.js";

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
    isStringSelectMenu: () => false,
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

function createSelectMenuInteraction(values: string[], overrides: Record<string, unknown> = {}) {
  const events: string[] = [];
  const interaction = {
    customId: AUDIO_SELECT_CUSTOM_ID,
    values,
    deferred: false,
    replied: false,
    guildId: "guild",
    channelId: "text",
    user: { id: "user" },
    isChatInputCommand: () => false,
    isStringSelectMenu: () => true,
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
      isStringSelectMenu: () => false,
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

  test("shows a dropdown menu when audio entries are available", async () => {
    const replies: Array<{ content: string; components?: unknown[] }> = [];
    const handler = createInteractionHandler(
      createPlaybackService({
        listAudio: async () => [
          {
            name: "greeting",
            path: "C:\\audio\\greeting.mp3"
          },
          {
            name: "nested/alert",
            path: "C:\\audio\\nested\\alert.wav"
          }
        ]
      }) as never
    );
    const { events, interaction } = createInteraction("list", {
      editReply: async (options: { content: string; components?: unknown[] }) => {
        replies.push(options);
        events.push(`edit:${options.content}`);
        interaction.replied = true;
      }
    });

    await handler(interaction as never);

    expect(events).toEqual([
      `defer:${MessageFlags.Ephemeral}`,
      "edit:Choose audio to play."
    ]);
    expect(replies).toHaveLength(1);

    const reply = replies[0]!;
    const row = (reply.components ?? [])[0]!;
    const rowJson = (row as { toJSON: () => { components: unknown[] } }).toJSON();
    const menu = (rowJson.components as Array<{
      custom_id: string;
      options: Array<{ label: string; value: string }>;
      placeholder: string;
    }>)[0]!;

    expect(menu).toMatchObject({
      custom_id: AUDIO_SELECT_CUSTOM_ID,
      placeholder: "Select audio"
    });
    expect(menu.options).toEqual([
      {
        label: "greeting",
        value: "greeting"
      },
      {
        label: "nested/alert",
        value: "nested/alert"
      }
    ]);
  });

  test("plays the selected dropdown audio", async () => {
    const play = mock(async ({ audioName }: { audioName: string }) => ({
      audio: {
        name: audioName,
        path: `C:\\audio\\${audioName}.mp3`
      },
      queuePosition: null,
      startedImmediately: true
    }));
    const handler = createInteractionHandler(
      createPlaybackService({
        play
      }) as never
    );
    const { events, interaction } = createSelectMenuInteraction(["nested/alert"]);

    await handler(interaction as never);

    expect(play).toHaveBeenCalledWith({
      guildId: "guild",
      requestedByChannelId: "text",
      audioName: "nested/alert"
    });
    expect(events).toEqual([
      `defer:${MessageFlags.Ephemeral}`,
      "edit:Playing `nested/alert`."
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
