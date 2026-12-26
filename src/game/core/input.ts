/** What a player is asking for during one tick. Every device is turned into this. */
export interface Input {
  left: boolean; right: boolean;
  /** Held. */
  jump: boolean; action: boolean;
  /** Went down this tick. */
  jumpPressed: boolean; actionPressed: boolean;
}
export const NO_INPUT: Readonly<Input> = Object.freeze({
  left: false, right: false, jump: false, action: false, jumpPressed: false, actionPressed: false,
});
export const dirOf = (i: Input) => (i.right ? 1 : 0) - (i.left ? 1 : 0);
