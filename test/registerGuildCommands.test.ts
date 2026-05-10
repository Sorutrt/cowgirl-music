import { describe, expect, test } from "bun:test";
import { Routes } from "discord.js";
import { registerGuildCommands } from "../src/discord/registerGuildCommands.js";

describe("registerGuildCommands", () => {
  test("registers commands for every configured guild", async () => {
    const calls: Array<{ route: string; body: unknown }> = [];
    const commands = [{ name: "play" }];

    await registerGuildCommands({
      rest: {
        put: async (route, options) => {
          calls.push({ route, body: options.body });
        }
      },
      clientId: "client",
      guildIds: ["guild-a", "guild-b"],
      commands
    });

    expect(calls).toEqual([
      {
        route: Routes.applicationGuildCommands("client", "guild-a"),
        body: commands
      },
      {
        route: Routes.applicationGuildCommands("client", "guild-b"),
        body: commands
      }
    ]);
  });
});
