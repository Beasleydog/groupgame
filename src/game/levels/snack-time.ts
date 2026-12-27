import { PUZZLES, breather, ceilingWalk, checkpoint, defineLevel, exit, hat, hatMail, hatsOff, humanStairs, run, start, thicket } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Four things to eat, what each of them does to you, and what that is good for to everybody else. */
export const snackTime = defineLevel({
  id: 'snack-time', name: 'Snack Time', hint: 'Action eats. It wears off when it wants to.',
  theme: THEMES.candy, ability: 'grab',
  rooms: () => [
    start(),
    run('gap ledge stomper stomper'),
    checkpoint(),
    PUZZLES.goBack(),
    checkpoint(),
    PUZZLES.peaRun(),
    checkpoint(),
    run('spitter gap perch stomper'),
    checkpoint(),
    hatsOff(),
    hat('fire', 0),
    humanStairs({ toss: true, bush: true }),
    checkpoint(),
    breather(),
    PUZZLES.overhead(),
    checkpoint(),
    ceilingWalk(),
    checkpoint(),
    run('stomper gap gap popper'),
    checkpoint(),
    PUZZLES.breakIn(),
    checkpoint(),
    thicket(),
    hatsOff(),
    hatMail(),
    checkpoint(),
    PUZZLES.banquet(),
    checkpoint(),
    exit(),
  ],
});
