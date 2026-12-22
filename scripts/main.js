/**
 * Nik's Wild Magic Surge: Wild Magic Surge and Tides of Chaos of the 2024 Wild Magic Sorcerer.
 */
import { FEATURES, MODULE_ID, TEMPLATES } from "./constants.js";
import {
  didSpendItemUses, didSpendSlot, getWildMagicSubclass, hasCheckedThisTurn, isWildMagicSpell, restoreTides
} from "./features.js";
import { registerRepeatSurge } from "./repeat-surge.js";
import { getSetting, migrateSettings, registerSettings } from "./settings.js";
import { offerUndo, onRenderChatMessage, postSurgeCard, postTidesReminder } from "./surge-card.js";
import { endNextSpellEffects, getDefinition } from "./surge-effects.js";
import { registerSummons } from "./summons.js";
import { getTableUuid } from "./surge-table.js";
import { grantTidesAdvantage, refundTidesAdvantage, registerTidesAdvantage } from "./tides-advantage.js";

Hooks.once("init", () => {
  registerSettings();
  registerSummons(state => getDefinition(state)?.creature);
  foundry.applications.handlebars.loadTemplates(Object.values(TEMPLATES));
  Hooks.on("renderChatMessageHTML", onRenderChatMessage);
});

Hooks.once("ready", async () => {
  // Fires only on the client that used the activity
  Hooks.on("dnd5e.postUseActivity", (activity, usageConfig, results) => {
    onUseActivity(activity, results).catch(err => {
      console.error(`${MODULE_ID} | Could not handle the use of "${activity.item?.name}"`, err);
      ui.notifications.error("NIKS_WILD_MAGIC.Warning.Failed", { localize: true });
    });
  });

  registerTidesAdvantage();
  registerRepeatSurge((actor, repeatUuid) => postSurgeCard(actor, { reason: "repeat", repeatUuid }));
  Hooks.on("updateChatMessage", (message, changed, options, userId) => {
    if ( (userId === game.user.id) && (changed.system?.deltas === null) ) onRefund(message);
  });

  await migrateSettings();
  if ( game.user.isActiveGM && !getTableUuid() && game.actors.some(getWildMagicSubclass) ) {
    ui.notifications.warn("NIKS_WILD_MAGIC.Warning.NoTable", { localize: true });
  }
});

/**
 * @param {Activity} activity  Activity of a clone of the item, on the real actor
 * @param {ActivityUsageResults} results
 */
async function onUseActivity(activity, results) {
  const { actor, item } = activity;
  if ( !actor || !item ) return;
  const isSpell = item.type === "spell";
  if ( !isSpell && (item.identifier !== FEATURES.tides) ) return;
  if ( isSpell ) await endNextSpellEffects(actor, activity);
  const subclass = getWildMagicSubclass(actor);
  if ( !subclass ) return;

  const usageId = results.message?.id ?? null;
  if ( !isSpell ) {
    if ( !didSpendItemUses(item, results) ) return;
    await grantTidesAdvantage(actor, item, usageId);
    if ( getSetting("tidesReminder") ) await postTidesReminder(actor);
    return;
  }

  if ( !didSpendSlot(results) ) return;
  if ( getSetting("classSpellsOnly") && !isWildMagicSpell(item, actor, subclass) ) return;

  // The cast itself recharges Tides of Chaos, and the surge needs no d20
  if ( await restoreTides(actor) ) return postSurgeCard(actor, { spellName: item.name, reason: "tides", usageId });
  if ( hasCheckedThisTurn(actor) ) return;
  return postSurgeCard(actor, { spellName: item.name, reason: "check", usageId });
}

/** The system's Refund button was used on a usage card: it empties the card's consumption. */
async function onRefund(message) {
  const actor = message.getAssociatedActor?.();
  try {
    if ( actor ) await refundTidesAdvantage(actor, message.id);
    await offerUndo(message.id);
  } catch ( err ) {
    console.error(`${MODULE_ID} | Could not handle a refund`, err);
  }
}
