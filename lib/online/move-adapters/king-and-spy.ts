import { initialKingAndSpyPublicState } from "@/lib/play/king-and-spy/state";
import { kingRoleSeatFromOptions } from "@/lib/play/king-and-spy/online-options";
import type { MoveAdapter } from "../move-types";

export const kingAndSpyAdapter: MoveAdapter = {
  create({ gameOptions }) {
    return initialKingAndSpyPublicState(kingRoleSeatFromOptions(gameOptions));
  },
};
