import { FEATURES, MODULE_ID, TURN_FLAG } from "./constants.js";
import { isClassSpell, spentSpellSlot, turnKey } from "./surge-logic.js";
import { getSubclassIdentifiers } from "./settings.js";

/* -------------------------------------------- */
/*  Items                                       */
/* -------------------------------------------- */

/** The actor's Wild Magic subclass item, if any. */
export function getWildMagicSubclass(actor) {
  const identifiers = getSubclassIdentifiers();
  return actor.itemTypes?.subclass?.find(i => identifiers.includes(i.identifier)) ?? null;
}

/** A feature by identifier. While an activity is used, the map also holds its clone: return the real item. */
export function getFeature(actor, identifier) {
  const item = actor.identifiedItems?.get(identifier, { type: "feat" })?.first();
  return item ? (actor.items.get(item.id) ?? null) : null;
}

/** Has a feature with limited uses none left? */
export function isSpent(item) {
  const uses = item?.system.uses;
  return !!uses?.max && (uses.value <= 0);
}

export function hasUsesLeft(item) {
  const uses = item?.system.uses;
  return !!uses?.max && (uses.value > 0);
}

/** Change a feature's spent uses: dnd5e stores only `spent` and works out `value` from it. */
export async function changeSpent(item, delta) {
  const { max, spent } = item.system.uses;
  await item.update({ "system.uses.spent": Math.clamp(spent + delta, 0, max) });
}

/** Give back all uses of Tides of Chaos if it is spent. */
export async function restoreTides(actor) {
  const tides = getFeature(actor, FEATURES.tides);
  if ( !isSpent(tides) ) return false;
  await tides.update({ "system.uses.spent": 0 });
  return true;
}

/* -------------------------------------------- */
/*  Activity use                                */
/* -------------------------------------------- */

/** Did this use of an activity spend a spell slot? */
export function didSpendSlot(results) {
  return spentSpellSlot(foundry.utils.flattenObject(results?.updates?.actor ?? {}));
}

/** Did this use of an activity spend uses of its own item? False when it restored them. */
export function didSpendItemUses(item, results) {
  const update = results?.updates?.item?.find(u => u._id === item.id);
  return !!update && (foundry.utils.flattenObject(update)["system.uses.spent"] > 0);
}

/** Is a spell one of the class with the Wild Magic subclass? */
export function isWildMagicSpell(spell, actor, subclass) {
  return isClassSpell({
    spellClass: spell.system.classIdentifier ?? "",
    sourceItem: spell.system.sourceItem ?? "",
    wildMagicClass: subclass.system.classIdentifier,
    casterClasses: Object.keys(actor.spellcastingClasses ?? {})
  });
}

/* -------------------------------------------- */
/*  Once per turn                               */
/* -------------------------------------------- */

/** The actor's combatant in a started combat and the key of the current turn. */
export function getTurn(actor) {
  for ( const combat of game.combats ) {
    if ( !combat.active || !combat.started ) continue;
    const combatant = combat.combatants.find(c => c.actor?.uuid === actor.uuid);
    if ( combatant ) return { combat, combatant, key: turnKey({ round: combat.round, actingId: combat.combatant?.id }) };
  }
  return null;
}

/** Is it the actor's turn? */
export function isActing(actor) {
  const turn = getTurn(actor);
  return !!turn && (turn.combat.combatant?.id === turn.combatant.id);
}

export function hasCheckedThisTurn(actor) {
  const turn = getTurn(actor);
  return !!turn && (turn.combatant.getFlag(MODULE_ID, TURN_FLAG) === turn.key);
}

/**
 * Remember the d20 of this turn on the combatant, so it holds for every user and after a reload.
 * @returns {Promise<string|null>}  UUID of the combatant
 */
export async function markCheckedThisTurn(actor) {
  const turn = getTurn(actor);
  if ( !turn ) return null;
  await turn.combatant.setFlag(MODULE_ID, TURN_FLAG, turn.key);
  return turn.combatant.uuid;
}

export async function clearCheckedTurn(combatantUuid) {
  await fromUuidSync(combatantUuid)?.unsetFlag(MODULE_ID, TURN_FLAG);
}
