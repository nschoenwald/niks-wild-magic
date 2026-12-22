/**
 * Cast a spell the character doesn't have: from a copy that only exists in memory, without spell slot, components and
 * Concentration. The chat card keeps the item's data, so its buttons work without the item on the sheet.
 */
import { SPELL_PACKS } from "./constants.js";
import { getWildMagicSubclass } from "./features.js";
import { getCasterToken, getRandomCreature } from "./surge-scene.js";

/** The first of the documents that exists and that this user may see. */
async function findSpell(id) {
  for ( const pack of SPELL_PACKS ) {
    const spell = await fromUuid(`Compendium.${pack}.Item.${id}`).catch(() => null);
    if ( spell ) return spell;
  }
  return null;
}

/** Data of the copy that is cast. */
function getSpellData(spell, actor, level) {
  const data = spell.toObject();
  const classIdentifier = getWildMagicSubclass(actor)?.system.classIdentifier;
  data._id = foundry.utils.randomID();
  data._stats = { ...data._stats, compendiumSource: spell.uuid };
  data.system.method = "spell";
  data.system.properties = data.system.properties.filter(p => p !== "concentration");
  if ( classIdentifier ) data.system.sourceItem = `class:${classIdentifier}`; // For the save DC
  // Cast at a higher level, the way spell scrolls do it: independent of the character's slots
  if ( level ) foundry.utils.setProperty(data, "flags.dnd5e.spellLevel", { value: level, base: data.system.level });
  return data;
}

/** Mark who the spell is cast on. Nobody if there is no token or no creature around. */
function setTarget(target, actor) {
  const caster = getCasterToken(actor);
  if ( !caster ) return;
  const token = target === "self" ? caster : getRandomCreature(caster);
  canvas.tokens.setTargets(token ? [token.id] : []);
  if ( !token ) ui.notifications.info("NIKS_WILD_MAGIC.Warning.NoCreatureInRange", { localize: true });
}

/**
 * @param {Actor5e} actor
 * @param {object} options
 * @param {string} options.spell                 Id of the spell in the compendiums
 * @param {number} [options.level]               Cast at this level
 * @param {"self"|"randomCreature"} [options.target]
 * @returns {Promise<{spell: true}|null>}
 */
export async function castRandomSpell(actor, { spell: id, level, target }) {
  const spell = await findSpell(id);
  if ( !spell ) {
    ui.notifications.warn("NIKS_WILD_MAGIC.Warning.NoSpell", { localize: true });
    return null;
  }
  if ( target ) setTarget(target, actor);

  const data = getSpellData(spell, actor, level);
  const item = new Item.implementation(data, { parent: actor });
  const activity = item.system.activities.find(a => a.type !== "transform");
  const results = await activity.use(
    { consume: false, concentration: { begin: false } },
    { configure: false },
    { data: { flags: { dnd5e: { item: { id: item.id, data: item.toObject() } } } } }
  );
  return results ? { spell: true } : null;
}
