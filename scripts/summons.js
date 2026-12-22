/**
 * Creatures that a surge brings in. The user who presses the button picks the space on their own canvas; the GM's
 * client creates the token, so the creature is the GM's. An effect on the caster stands for its minute: when it
 * expires or is deleted (also by Undo), the GM's client removes the token.
 */
import { CARD_FLAG, MODULE_ID, SUMMON_EFFECT_FLAG } from "./constants.js";
import { getCasterToken, getRandomSpace } from "./surge-scene.js";

const QUERY = `${MODULE_ID}.summon`;

/** Works out the creature for a card's state. Set by registerSummons, as the definitions import this file. */
let getCreature;

const warn = key => {
  ui.notifications.warn(`NIKS_WILD_MAGIC.Warning.${key}`, { localize: true });
  return null;
};

/** Create the token. Runs on a GM's client. Everything but the space comes from the card, not from the request. */
async function createCreature({ messageId, casterUuid, x, y }, { user }) {
  const message = game.messages.get(messageId);
  const state = message?.getFlag(MODULE_ID, CARD_FLAG);
  const actor = state && fromUuidSync(state.actorUuid);
  const caster = fromUuidSync(casterUuid);
  const creature = state && getCreature(state);
  if ( !game.user.isGM || !creature || state.applied || (caster?.actor?.uuid !== actor?.uuid)
    || !actor.testUserPermission(user, "OWNER") || !message.canUserModify(user, "update") ) {
    throw new Error("Invalid request for a creature");
  }

  let source = null;
  for ( const uuid of creature.uuids ) source ??= await fromUuid(uuid);
  if ( !source ) return null;
  const summoned = await dnd5e.documents.Actor5e.fetchExisting(source.uuid);
  const scene = caster.parent;
  const token = await summoned.getTokenDocument({
    x, y, elevation: caster.elevation, level: caster.level, disposition: caster.disposition, actorLink: false
  }, { parent: scene });
  const [created] = await scene.createEmbeddedDocuments("Token", [token.toObject()], { dnd5e: { autoRollNPCHP: "no" } });
  return created?.uuid ?? null;
}

/**
 * @param {Actor5e} actor
 * @param {{uuids: string[], size: number}} creature
 * @param {string} messageId  The surge card
 * @returns {Promise<{effectUuid: string, creature: true}|null>}
 */
export async function summonCreature(actor, creature, messageId) {
  const gm = game.user.isGM ? game.user : game.users.activeGM;
  if ( !gm ) return warn("NoGM");
  const caster = getCasterToken(actor);
  if ( !caster ) return warn("NoToken");
  const space = getRandomSpace(caster, creature.size);
  if ( !space ) return warn("NoSpace");

  const request = { messageId, casterUuid: caster.document.uuid, ...space };
  const tokenUuid = gm === game.user
    ? await createCreature(request, { user: gm })
    : await gm.query(QUERY, request);
  if ( !tokenUuid ) return warn("NoCreature");

  const [effect] = await actor.createEmbeddedDocuments("ActiveEffect", [{
    name: game.i18n.localize("NIKS_WILD_MAGIC.Effect.Creature"),
    img: "icons/svg/pawprint.svg",
    duration: { value: 1, units: "minutes" },
    showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS,
    flags: { [MODULE_ID]: { [SUMMON_EFFECT_FLAG]: tokenUuid } }
  }]);
  return { effectUuid: effect.uuid, creature: true };
}

/** @param {(state: object) => {uuids: string[], size: number}|undefined} lookup */
export function registerSummons(lookup) {
  getCreature = lookup;
  CONFIG.queries[QUERY] = createCreature;

  const getToken = effect => effect.getFlag(MODULE_ID, SUMMON_EFFECT_FLAG);
  Hooks.on("updateActiveEffect", (effect, changed) => {
    if ( game.user.isActiveGM && changed.duration?.expired && getToken(effect) ) effect.delete();
  });
  Hooks.on("deleteActiveEffect", effect => {
    const uuid = getToken(effect);
    if ( uuid && game.user.isActiveGM ) fromUuidSync(uuid)?.delete();
  });
}
