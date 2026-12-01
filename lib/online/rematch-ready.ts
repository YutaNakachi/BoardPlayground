import type { RoomInfo } from "./types";

export function isRoundId(value: unknown): value is string {
  return typeof value === "string" &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
}

export function rematchReadiness(room: RoomInfo) {
  const guests = room.players.filter((player) => player.seatIndex !== room.hostSeat);
  const ready = room.rematchReadySeats ?? [];
  const readyCount = guests.filter((guest) => ready.includes(guest.seatIndex)).length;
  return {
    readyCount,
    guestCount: room.maxPlayers - 1,
    allReady: room.hostSeat != null &&
      guests.length === room.maxPlayers - 1 &&
      readyCount === guests.length,
  };
}
