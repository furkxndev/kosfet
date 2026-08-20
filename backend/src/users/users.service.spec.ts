import {
  XP_PER_LEVEL_STEP,
  calculateLevel,
  levelProgress,
  xpForLevel,
} from './users.service';

/**
 * The XP curve is triangular: reaching level `n` costs
 * `50 * n * (n - 1) / 2` XP in total. `calculateLevel` is its inverse, so the
 * two must agree exactly at every boundary — an off-by-one here would either
 * hand out a free level or strand a player one XP short of one.
 */
describe('XP and level curve', () => {
  describe('xpForLevel', () => {
    it('starts level 1 at zero XP', () => {
      expect(xpForLevel(1)).toBe(0);
    });

    it('follows the triangular curve', () => {
      expect(xpForLevel(2)).toBe(50);
      expect(xpForLevel(3)).toBe(150);
      expect(xpForLevel(4)).toBe(300);
      expect(xpForLevel(10)).toBe(2250);
    });

    it('charges one more step for each level gained', () => {
      for (let level = 1; level < 50; level += 1) {
        const cost = xpForLevel(level + 1) - xpForLevel(level);
        expect(cost).toBe(XP_PER_LEVEL_STEP * level);
      }
    });

    it('clamps nonsense input to level 1 instead of returning NaN', () => {
      expect(xpForLevel(0)).toBe(0);
      expect(xpForLevel(-5)).toBe(0);
      expect(xpForLevel(Number.NaN)).toBe(0);
    });
  });

  describe('calculateLevel', () => {
    it('never drops below level 1', () => {
      expect(calculateLevel(0)).toBe(1);
      expect(calculateLevel(-100)).toBe(1);
      expect(calculateLevel(Number.NaN)).toBe(1);
    });

    it('levels up exactly on the boundary, not one XP early', () => {
      expect(calculateLevel(49)).toBe(1);
      expect(calculateLevel(50)).toBe(2);
      expect(calculateLevel(149)).toBe(2);
      expect(calculateLevel(150)).toBe(3);
    });

    it('inverts xpForLevel for every level up to 100', () => {
      for (let level = 1; level <= 100; level += 1) {
        const floor = xpForLevel(level);
        expect(calculateLevel(floor)).toBe(level);
        if (level > 1) {
          expect(calculateLevel(floor - 1)).toBe(level - 1);
        }
      }
    });
  });

  describe('levelProgress', () => {
    it('reports a fresh account as level 1 with nothing banked', () => {
      expect(levelProgress(0)).toEqual({
        level: 1,
        xpIntoLevel: 0,
        xpToNextLevel: 50,
      });
    });

    it('splits XP into the part inside the level and the part still owed', () => {
      // Level 3 spans 150..300.
      expect(levelProgress(200)).toEqual({
        level: 3,
        xpIntoLevel: 50,
        xpToNextLevel: 100,
      });
    });

    it('keeps the two halves consistent with the curve', () => {
      for (const xp of [0, 1, 49, 50, 151, 999, 12_345]) {
        const { level, xpIntoLevel, xpToNextLevel } = levelProgress(xp);
        expect(xpIntoLevel).toBeGreaterThanOrEqual(0);
        expect(xpIntoLevel).toBe(xp - xpForLevel(level));
        expect(xpIntoLevel + xpToNextLevel).toBe(
          xpForLevel(level + 1) - xpForLevel(level),
        );
      }
    });

    it('treats negative or broken XP as zero rather than propagating it', () => {
      expect(levelProgress(-10)).toEqual(levelProgress(0));
      expect(levelProgress(Number.NaN)).toEqual(levelProgress(0));
    });
  });
});
