import type { ComponentType } from "react";
import { HasamiShogiGame } from "@/components/play/HasamiShogiGame";
import { BackgammonGame } from "@/components/play/BackgammonGame";
import { CheckersGame } from "@/components/play/CheckersGame";
import { ChessGame } from "@/components/play/ChessGame";
import { BrandubhGame } from "@/components/play/BrandubhGame";
import { ChineseCheckersGame } from "@/components/play/ChineseCheckersGame";
import { ChronoSplitGame } from "@/components/play/ChronoSplitGame";
import { DejarikGame } from "@/components/play/DejarikGame";
import { DominoesGame } from "@/components/play/DominoesGame";
import { DotsAndBoxesGame } from "@/components/play/DotsAndBoxesGame";
import { FiveFormsGame } from "@/components/play/FiveFormsGame";
import { FoxHoundsGame } from "@/components/play/FoxHoundsGame";
import { GomokuGame } from "@/components/play/GomokuGame";
import { GivenFourGame } from "@/components/play/GivenFourGame";
import { GravityFourGame } from "@/components/play/GravityFourGame";
import { HexGame } from "@/components/play/HexGame";
import { JiraiGlicoGame } from "@/components/play/JiraiGlicoGame";
import { KingAndSpyGame } from "@/components/play/KingAndSpyGame";
import { LimitedElementGame } from "@/components/play/LimitedElementGame";
import { KlondikeGame } from "@/components/play/KlondikeGame";
import { LudoGame } from "@/components/play/LudoGame";
import { MahjongSolitaireGame } from "@/components/play/MahjongSolitaireGame";
import { MancalaGame } from "@/components/play/MancalaGame";
import { MiniShogiGame } from "@/components/play/MiniShogiGame";
import { MonkMemoryGame } from "@/components/play/MonkMemoryGame";
import { NumberReadGame } from "@/components/play/NumberReadGame";
import { NebulaLinkGame } from "@/components/play/NebulaLinkGame";
import { NineMensMorrisGame } from "@/components/play/NineMensMorrisGame";
import { NimGame } from "@/components/play/NimGame";
import { OverheatChickenGame } from "@/components/play/OverheatChickenGame";
import { CoinSmugglingGame } from "@/components/play/CoinSmugglingGame";
import { DeclareRaceGame } from "@/components/play/DeclareRaceGame";
import { ReversiGame } from "@/components/play/ReversiGame";
import { SenkaiSenkiGame } from "@/components/play/SenkaiSenkiGame";
import { ShogiGame } from "@/components/play/ShogiGame";
import { SlidePuzzleGame } from "@/components/play/SlidePuzzleGame";
import { SpiderGame } from "@/components/play/SpiderGame";
import { StarTradeGame } from "@/components/play/StarTradeGame";
import { ThreeFieldsGame } from "@/components/play/ThreeFieldsGame";
import { TicTacToeGame } from "@/components/play/TicTacToeGame";

export const playComponents: Record<string, ComponentType> = {
  "number-read": NumberReadGame,
  "monk-memory": MonkMemoryGame,
  "hasami-shogi": HasamiShogiGame,
  "star-trade": StarTradeGame,
  "nebula-link": NebulaLinkGame,
  "senkai-senki": SenkaiSenkiGame,
  "chrono-split": ChronoSplitGame,
  reversi: ReversiGame,
  mancala: MancalaGame,
  gomoku: GomokuGame,
  checkers: CheckersGame,
  "brandubh": BrandubhGame,
  "nine-mens-morris": NineMensMorrisGame,
  "tic-tac-toe": TicTacToeGame,
  "gravity-four": GravityFourGame,
  "given-four": GivenFourGame,
  "dots-and-boxes": DotsAndBoxesGame,
  nim: NimGame,
  hex: HexGame,
  "fox-hounds": FoxHoundsGame,
  "five-forms": FiveFormsGame,
  dejarik: DejarikGame,
  "king-and-spy": KingAndSpyGame,
  "limited-element": LimitedElementGame,
  "overheat-chicken": OverheatChickenGame,
  "coin-smuggling": CoinSmugglingGame,
  "declare-race": DeclareRaceGame,
  "three-fields": ThreeFieldsGame,
  "jirai-glico": JiraiGlicoGame,
  dominoes: DominoesGame,
  "chinese-checkers": ChineseCheckersGame,
  ludo: LudoGame,
  backgammon: BackgammonGame,
  chess: ChessGame,
  shogi: ShogiGame,
  "mini-shogi": MiniShogiGame,
  klondike: KlondikeGame,
  spider: SpiderGame,
  "mahjong-solitaire": MahjongSolitaireGame,
  "slide-puzzle": SlidePuzzleGame,
};
