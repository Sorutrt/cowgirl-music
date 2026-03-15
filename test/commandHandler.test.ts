import { describe, expect, test } from "bun:test";
import { ChannelType, MessageFlags } from "discord.js";
import { createInteractionHandler } from "../src/discord/commandHandler.js";

describe("createInteractionHandler", () => {
  test("defers join interactions before doing voice work", async () => {
    const events: string[] = [];
    const handler = createInteractionHandler({
      join: async () => {
        events.push("join");
      },
      listAudio: async () => [],
      play: async () => undefined,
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
});
