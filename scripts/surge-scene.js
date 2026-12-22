/** Where the caster stands, and who or what is around them. Works on the scene this user is viewing. */

/** Range of the table's random targets and spaces, in feet. */
const RANGE = 60;

/** Random positions to try before giving up. */
const ATTEMPTS = 500;

/** The actor's token on the viewed scene, or null. */
export const getCasterToken = actor => (canvas.ready ? actor.getActiveTokens()[0] ?? null : null);

/** The range in the scene's units. */
function getRange() {
  const { units } = canvas.scene.grid;
  if ( !(units in CONFIG.DND5E.movementUnits) ) return RANGE;
  return dnd5e.utils.convertLength(RANGE, "ft", { to: units, legacy: false }).value;
}

const isInRange = (from, to) => canvas.grid.measurePath([from, to]).distance <= getRange();

/** A random other creature in range that isn't hidden, or null. */
export function getRandomCreature(caster) {
  const creatures = canvas.tokens.placeables.filter(token => (token !== caster) && !token.document.hidden
    && (token.document.level === caster.document.level) && token.actor?.system.isCreature
    && isInRange(caster.center, token.center));
  return creatures[Math.floor(Math.random() * creatures.length)] ?? null;
}

/**
 * A random free space in range that no wall separates from the caster.
 * @param {Token} caster
 * @param {number} size   Width and height of the new token in grid spaces
 * @returns {{x: number, y: number}|null}
 */
export function getRandomSpace(caster, size) {
  const { document } = caster;
  const { width, height } = document.getSize({ width: size, height: size });
  const radius = (getRange() / canvas.dimensions.distance) * canvas.dimensions.size;
  const { sceneRect } = canvas.dimensions;
  const occupied = canvas.scene.tokens.filter(t => t.level === document.level)
    .map(t => ({ x: t.x, y: t.y, ...t.getSize() }));

  for ( let i = 0; i < ATTEMPTS; i++ ) {
    const { x, y } = document.getSnappedPosition({
      x: caster.center.x + ((Math.random() * 2) - 1) * radius - (width / 2),
      y: caster.center.y + ((Math.random() * 2) - 1) * radius - (height / 2),
      width: size, height: size
    });
    if ( (x < sceneRect.left) || (y < sceneRect.top) || (x + width > sceneRect.right) || (y + height > sceneRect.bottom) ) {
      continue;
    }
    // One pixel of tolerance: neighbours share an edge
    if ( occupied.some(t => (x < t.x + t.width - 1) && (t.x < x + width - 1)
      && (y < t.y + t.height - 1) && (t.y < y + height - 1)) ) continue;
    const center = { x: x + (width / 2), y: y + (height / 2) };
    if ( isInRange(caster.center, center) && !caster.checkCollision(center) ) return { x, y };
  }
  return null;
}
