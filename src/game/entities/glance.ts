import { Entity } from '../core/entity.ts';

/** Nothing to touch: while people are near it, the camera looks down far enough to show the floor at y. For holes with a floor, which look deadly otherwise. */
export class Glance extends Entity<{ x: number; y: number; w: number; until?: string }> {}
