import type { RESTPostAPIChatInputApplicationCommandsJSONBody } from "discord-api-types/v10";
import { SlashCommandBuilder } from "discord.js";

export function buildCommands(): RESTPostAPIChatInputApplicationCommandsJSONBody[] {
  return [
    new SlashCommandBuilder()
      .setName("join")
      .setDescription("Join your current voice channel.")
      .toJSON(),
    new SlashCommandBuilder()
      .setName("list")
      .setDescription("List available local audio tracks.")
      .toJSON(),
    new SlashCommandBuilder()
      .setName("play")
      .setDescription("Play now or queue a local audio track by name.")
      .addStringOption((option) =>
        option
          .setName("name")
          .setDescription("Audio name from /list")
          .setRequired(true)
      )
      .toJSON(),
    new SlashCommandBuilder()
      .setName("queue")
      .setDescription("Show the current track and queued tracks.")
      .toJSON(),
    new SlashCommandBuilder()
      .setName("skip")
      .setDescription("Skip the current track.")
      .toJSON(),
    new SlashCommandBuilder()
      .setName("stop")
      .setDescription("Stop playback and clear the queue.")
      .toJSON(),
    new SlashCommandBuilder()
      .setName("leave")
      .setDescription("Leave the active voice channel.")
      .toJSON()
  ];
}
