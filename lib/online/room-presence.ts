import { PLAYER_TOKEN_HEADER } from "./player-token-header";

export async function manageSeat(
  roomId: string, token: string, roundId: string, action: "release" | "takeover", seat: number
): Promise<boolean> {
  try {
    const response = await fetch(`/api/rooms/${roomId}/seat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", [PLAYER_TOKEN_HEADER]: token },
      body: JSON.stringify({ roundId, action, seat }),
    });
    return response.ok;
  } catch {
    return false;
  }
}
