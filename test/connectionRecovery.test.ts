import { describe, expect, mock, test } from "bun:test";
import { VoiceConnectionStatus } from "@discordjs/voice";
import { recoverOrDestroyConnection } from "../src/discord/connectionRecovery.js";

describe("recoverOrDestroyConnection", () => {
  test("keeps the session when the connection starts reconnecting", async () => {
    const onPermanentDisconnect = mock(() => undefined);
    const destroy = mock(() => undefined);
    const entersStateLike = mock(async (_connection, status) => {
      if (status === VoiceConnectionStatus.Signalling) {
        return;
      }

      throw new Error("ignored");
    });

    await recoverOrDestroyConnection(
      { destroy } as never,
      "guild",
      onPermanentDisconnect,
      entersStateLike as never
    );

    expect(onPermanentDisconnect).not.toHaveBeenCalled();
    expect(destroy).not.toHaveBeenCalled();
  });

  test("destroys the connection when reconnect does not start", async () => {
    const onPermanentDisconnect = mock(() => undefined);
    const destroy = mock(() => undefined);
    const entersStateLike = mock(async () => {
      throw new Error("failed");
    });

    await recoverOrDestroyConnection(
      { destroy } as never,
      "guild",
      onPermanentDisconnect,
      entersStateLike as never
    );

    expect(onPermanentDisconnect).toHaveBeenCalledWith("guild");
    expect(destroy).toHaveBeenCalledTimes(1);
  });
});
