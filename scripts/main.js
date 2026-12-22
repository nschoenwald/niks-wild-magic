/**
 * Nik's Wild Magic Surge: Wild Magic Surge and Tides of Chaos of the 2024 Wild Magic Sorcerer.
 */
import { FEATURES, MODULE_ID, TEMPLATES } from "./constants.js";
import {
  didSpendItemUses, didSpendSlot, getWildMagicSubclass, hasCheckedThisTurn, isWildMagicSpell, restoreTides
} from "./features.js";
import { getSetting, migrateSettings, registerSettings } from "./settings.js";
import { onRenderChatMessage, postSurgeCard, postTidesReminder } from "./surge-card.js";
import { getTableUuid } from "./surge-table.js";

Hooks.once("init", () => {
  registerSettings();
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

  await migrateSettings();
  if ( game.user.isActiveGM && !getTableUuid() ) {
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
  const subclass = getWildMagicSubclass(actor);
  if ( !subclass ) return;

  if ( !isSpell ) {
    if ( getSetting("tidesReminder") && didSpendItemUses(item, results) ) await postTidesReminder(actor);
    return;
  }

  if ( !didSpendSlot(results) ) return;
  if ( getSetting("classSpellsOnly") && !isWildMagicSpell(item, actor, subclass) ) return;

  // The cast itself recharges Tides of Chaos, and the surge needs no d20
  if ( await restoreTides(actor) ) return postSurgeCard(actor, { spellName: item.name, reason: "tides" });
  if ( hasCheckedThisTurn(actor) ) return;
  return postSurgeCard(actor, { spellName: item.name, reason: "check" });
}
