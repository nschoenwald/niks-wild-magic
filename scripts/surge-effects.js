/**
 * What the "Apply" button does for the rows of the Player's Handbook's table: an effect on the caster, a resource back,
 * a random spell or a creature. Rows are keyed by their highest number, results of a second roll as "row.result". Mechanics only: the texts
 * come from the table.
 */
import { MODULE_ID, REPEAT_EFFECT_FLAG } from "./constants.js";
import { getFeature, isActing } from "./features.js";
import { castRandomSpell } from "./random-spell.js";
import { createRepeatData } from "./repeat-surge.js";
import { getDuration, getEffectKey, getFinalOption, getLowestSpentSlot } from "./surge-logic.js";
import { summonCreature } from "./summons.js";

const monster = (id, size = 1) => ({ uuids: [`Compendium.dnd-monster-manual.actors.Actor.${id}`], size });
const unicorn = monster("mmUnicorn0000000", 2);
unicorn.uuids.push("Compendium.dnd5e.actors24.Actor.mmUnicorn0000000"); // The only one in the SRD

const change = (key, value) => ({ key, value, type: "add" });

/** `lasts`: "minute" | "hour" | "startNext" | "endNext" (turn). Entries with only a name are reminders. */
export const SURGE_EFFECTS = {
  12: { name: "Regeneration", img: "regen", lasts: "minute", heal: 5 },
  16: { name: "SaveDisadvantage", img: "downgrade", lasts: "minute" },
  24: { name: "BonusActionSpells", img: "lightning", lasts: "minute" },
  32: { name: "MaximumDamage", img: "explosion", lasts: "minute" },
  36: { name: "Resistance", img: "shield", lasts: "minute", changes: [change("system.traits.dr.value", "ALL")] },
  40: {
    name: "PottedPlant", img: "oak", lasts: "startNext", statuses: ["incapacitated"],
    changes: [change("system.traits.dv.value", "ALL")]
  },
  44: { name: "Teleport", img: "teleport", lasts: "minute" },
  48: { name: "Invisible", img: "invisible", lasts: "minute", statuses: ["invisible"] },
  52: { name: "SpectralShield", img: "mage-shield", lasts: "minute", changes: [change("system.attributes.ac.bonus", 2)] },
  64: { name: "BurningTouch", img: "fire", lasts: "minute" },
  68: { name: "Reincarnation", img: "angel", lasts: "hour" },
  72: { name: "Frightened", img: "terror", lasts: "endNext", statuses: ["frightened"] },
  84: { name: "Radiance", img: "sun", lasts: "minute" },
  96: {
    name: "PiercingVulnerability", img: "target", lasts: "minute",
    changes: [change("system.traits.dv.value", "piercing")]
  },
  "8.1": { creature: monster("mmModronDuodrone") },
  "8.2": { creature: monster("mmFlumph00000000") },
  "8.3": { creature: monster("mmModronMonodron") },
  "8.4": { creature: unicorn },
  "20.6": { name: "ThirdEye", img: "eye", lasts: "minute", changes: [change("system.skills.prc.roll.mode", 1)] },
  "60.1": { spell: "phbsplConfusion0" },
  "60.2": { spell: "phbsplFireball00" },
  "60.3": { spell: "phbsplFogCloud00" },
  "60.4": { spell: "phbsplFly0000000", target: "randomCreature" },
  "60.5": { spell: "phbsplGrease0000" },
  "60.6": { spell: "phbsplLevitate00", target: "self" },
  "60.7": { spell: "phbsplMagicMissi", level: 5 },
  "60.8": { spell: "phbsplMirrorImag", target: "self" },
  "60.9": { spell: "phbsplPolymorph0", target: "self" },
  "60.10": { spell: "phbsplSeeInvisib", target: "self" },
  "100.3": { restore: "slot" },
  "100.5": { restore: "points" }
};

export const getDefinition = state => SURGE_EFFECTS[getEffectKey(state)];

/**
 * Apply the final result of a card.
 * @returns {Promise<object|null>}  What was done, for undoing it. Null if nothing was; the user has been told why.
 */
export async function applySurge(state, actor, messageId) {
  const definition = getDefinition(state);
  if ( !definition ) return null;
  if ( definition.spell ) return castRandomSpell(actor, definition);
  if ( definition.creature ) return summonCreature(actor, definition.creature, messageId);
  if ( definition.restore === "slot" ) return restoreSlot(actor);
  if ( definition.restore === "points" ) return restorePoints(actor);

  const { name, img, lasts, statuses = [], changes = [], heal } = definition;
  const data = {
    name: game.i18n.localize(`NIKS_WILD_MAGIC.Effect.${name}`),
    img: `icons/svg/${img}.svg`,
    description: state.sub?.html ?? getFinalOption(state).html,
    duration: getDuration(lasts, isActing(actor)),
    showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS,
    statuses,
    system: { changes }
  };
  if ( heal ) data.flags = { [MODULE_ID]: { [REPEAT_EFFECT_FLAG]: { kind: "heal", amount: heal, ...createRepeatData(actor) } } };
  const [effect] = await actor.createEmbeddedDocuments("ActiveEffect", [data]);
  return effect ? { effectUuid: effect.uuid } : null;
}

export async function revertSurge(applied, actor) {
  if ( applied.effectUuid ) await fromUuidSync(applied.effectUuid)?.delete();
  if ( applied.slot ) {
    const value = actor.system.spells[applied.slot]?.value ?? 0;
    await actor.update({ [`system.spells.${applied.slot}.value`]: Math.max(value - 1, 0) });
  }
  if ( applied.points ) {
    const item = getFeature(actor, "font-of-magic");
    if ( !item ) return;
    const { max, spent } = item.system.uses;
    await item.update({ "system.uses.spent": Math.min(spent + applied.points, max) });
  }
}

function nothingToRestore() {
  ui.notifications.info("NIKS_WILD_MAGIC.Warning.NothingToRestore", { localize: true });
  return null;
}

async function restoreSlot(actor) {
  const slot = getLowestSpentSlot(actor.system.spells);
  if ( !slot ) return nothingToRestore();
  await actor.update({ [`system.spells.${slot}.value`]: actor.system.spells[slot].value + 1 });
  return { slot };
}

async function restorePoints(actor) {
  const item = getFeature(actor, "font-of-magic");
  const points = item?.system.uses.spent;
  if ( !points ) return nothingToRestore();
  await item.update({ "system.uses.spent": 0 });
  return { points };
}
