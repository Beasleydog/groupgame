/** What a player is asking for during one tick. Every device is turned into this. */
export interface Input {
  left: boolean; right: boolean;
  /** Held. */
  jump: boolean; action: boolean;
  /** Went down this tick. */
  jumpPressed: boolean; actionPressed: boolean;
  /** How much of full speed left or right means, 0 to 1. All of it if it is left out, as with keys. */
  pace?: number;
}
export const NO_INPUT: Readonly<Input> = Object.freeze({
  left: false, right: false, jump: false, action: false, jumpPressed: false, actionPressed: false,
});
export const dirOf = (i: Input) => (i.right ? 1 : 0) - (i.left ? 1 : 0);
