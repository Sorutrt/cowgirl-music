import { describe, expect, test } from "bun:test";
import { resolveBotConfig } from "../src/config.js";

describe("resolveBotConfig", () => {
  test("returns parsed config when env is valid", () => {
    const config = resolveBotConfig({
      DISCORD_TOKEN: "token",
      DISCORD_CLIENT_ID: "client",
      DISCORD_GUILD_ID: "guild",
      AUDIO_DIR: "C:\\audio"
    });

    expect(config).toEqual({
      token: "token",
      clientId: "client",
      guildId: "guild",
      audioDir: "C:\\audio"
    });
  });

  test("throws when required env values are missing", () => {
    expect(() =>
      resolveBotConfig({
        DISCORD_TOKEN: "token",
        DISCORD_CLIENT_ID: "",
        DISCORD_GUILD_ID: "guild",
        AUDIO_DIR: ""
      })
    ).toThrow("Missing required environment variables: DISCORD_CLIENT_ID, AUDIO_DIR");
  });
});
