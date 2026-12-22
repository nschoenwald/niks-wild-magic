/**
 * Advantage from Tides of Chaos: an effect on the actor that the next D20 Test uses up.
 */
import { MODULE_ID, TIDES_EFFECT_FLAG } from "./constants.js";
import { getSetting } from "./settings.js";

/** Effects already used up whose deletion hasn't arrived yet. */
const used = new Set();

function findEffect(actor) {
  return actor?.effects?.find(e => e.active && e.getFlag(MODULE_ID, TIDES_EFFECT_FLAG) && !used.has(e.id)) ?? null;
}

/**
 * @param {Actor5e} actor
 * @param {Item5e} tides
 * @param {string} [usageId]  Chat message of the use, to notice its refund
 */
export async function grantTidesAdvantage(actor, tides, usageId) {
  if ( !getSetting("tidesAdvantage") || findEffect(actor) ) return;
  await actor.createEmbeddedDocuments("ActiveEffect", [{
    name: game.i18n.localize("NIKS_WILD_MAGIC.Effect.Tides"),
    img: tides.img,
    origin: tides.uuid,
    duration: { value: null, expiry: "longRest" },
    showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS,
    flags: { [MODULE_ID]: { [TIDES_EFFECT_FLAG]: { usageId: usageId ?? null } } }
  }]);
}

/** Remove the Advantage of a use of Tides of Chaos that was refunded. */
export async function refundTidesAdvantage(actor, usageId) {
  const effect = findEffect(actor);
  if ( effect?.getFlag(MODULE_ID, TIDES_EFFECT_FLAG).usageId === usageId ) await effect.delete();
}

/** The actor of a roll: the subject is an actor, or an activity for attacks. */
const getRollActor = config => (config.subject instanceof Actor ? config.subject : config.subject?.actor);

export function registerTidesAdvantage() {
  Hooks.on("dnd5e.preRollD20Test", config => {
    // Combined with Disadvantage by the system, and shown as the default button of the roll dialog
    if ( findEffect(getRollActor(config)) ) config.advantage = true;
  });

  // After the dialog and before the roll. A closed dialog has no rolls: the Advantage stays.
  Hooks.on("dnd5e.postD20TestRollConfiguration", (rolls, config) => {
    if ( !rolls.length ) return;
    const effect = findEffect(getRollActor(config));
    if ( !effect ) return;
    used.add(effect.id);
    effect.delete().catch(err => console.error(`${MODULE_ID} | Could not remove the Tides of Chaos effect`, err));
  });
}
