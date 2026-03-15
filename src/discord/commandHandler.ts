import {
  ChannelType,
  GuildMember,
  MessageFlags,
  type ChatInputCommandInteraction,
  type Interaction
} from "discord.js";
import type { PlaybackService } from "../application/playbackService.js";
import { UserFacingError } from "../application/errors.js";

export function createInteractionHandler(playbackService: PlaybackService) {
  return async (interaction: Interaction): Promise<void> => {
    if (!interaction.isChatInputCommand()) {
      return;
    }

    try {
      switch (interaction.commandName) {
        case "join":
          await interaction.deferReply({ flags: MessageFlags.Ephemeral });
          await handleJoin(interaction, playbackService);
          return;
        case "list":
          await interaction.deferReply({ flags: MessageFlags.Ephemeral });
          await handleList(interaction, playbackService);
          return;
        case "play":
          await interaction.deferReply({ flags: MessageFlags.Ephemeral });
          await handlePlay(interaction, playbackService);
          return;
        case "stop":
          await interaction.deferReply({ flags: MessageFlags.Ephemeral });
          await handleStop(interaction, playbackService);
          return;
        case "leave":
          await interaction.deferReply({ flags: MessageFlags.Ephemeral });
          await handleLeave(interaction, playbackService);
          return;
        default:
          return;
      }
    } catch (error) {
      await replyWithError(interaction, error);
    }
  };
}

async function handleJoin(interaction: ChatInputCommandInteraction, playbackService: PlaybackService) {
  ensureGuildInteraction(interaction);
  const member = await resolveMember(interaction);
  const channel = member.voice.channel;

  if (!channel || channel.type !== ChannelType.GuildVoice) {
    throw new UserFacingError("Join a voice channel before using /join.");
  }

  await playbackService.join({
    guildId: interaction.guildId,
    channelId: channel.id,
    adapterCreator: interaction.guild.voiceAdapterCreator
  });

  await interaction.editReply({
    content: `Joined ${channel.name}.`
  });
}

async function handleList(interaction: ChatInputCommandInteraction, playbackService: PlaybackService) {
  const entries = await playbackService.listAudio();
  const content =
    entries.length === 0
      ? "No audio files were found in AUDIO_DIR."
      : `Available audio:\n${entries.map((entry) => `- \`${entry.name}\``).join("\n")}`;

  await interaction.editReply({
    content
  });
}

async function handlePlay(interaction: ChatInputCommandInteraction, playbackService: PlaybackService) {
  ensureGuildInteraction(interaction);
  const audioName = interaction.options.getString("name", true);

  await playbackService.play({
    guildId: interaction.guildId,
    requestedByChannelId: interaction.channelId,
    audioName
  });

  await interaction.editReply({
    content: `Playing \`${audioName}\`.`
  });
}

async function handleStop(interaction: ChatInputCommandInteraction, playbackService: PlaybackService) {
  ensureGuildInteraction(interaction);
  await playbackService.stop(interaction.guildId);

  await interaction.editReply({
    content: "Stopped playback."
  });
}

async function handleLeave(interaction: ChatInputCommandInteraction, playbackService: PlaybackService) {
  ensureGuildInteraction(interaction);
  await playbackService.leave(interaction.guildId);

  await interaction.editReply({
    content: "Disconnected from the voice channel."
  });
}

function ensureGuildInteraction(
  interaction: ChatInputCommandInteraction
): asserts interaction is ChatInputCommandInteraction<"cached"> {
  if (!interaction.inCachedGuild()) {
    throw new UserFacingError("This command can only be used in a server.");
  }
}

async function resolveMember(interaction: ChatInputCommandInteraction<"cached">): Promise<GuildMember> {
  if (interaction.member instanceof GuildMember) {
    return interaction.member;
  }

  return interaction.guild.members.fetch(interaction.user.id);
}

async function replyWithError(interaction: ChatInputCommandInteraction, error: unknown): Promise<void> {
  const message =
    error instanceof UserFacingError
      ? error.message
      : error instanceof Error
        ? error.message
        : "Unexpected error";

  if (interaction.deferred || interaction.replied) {
    if (interaction.deferred && !interaction.replied) {
      await interaction.editReply({ content: message });
      return;
    }

    await interaction.followUp({ content: message, flags: MessageFlags.Ephemeral });
    return;
  }

  await interaction.reply({
    content: message,
    flags: MessageFlags.Ephemeral
  });
}
