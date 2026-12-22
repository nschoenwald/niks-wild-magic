/**
 * The surge card: one chat message per cast. Its state is a flag on the message (see surge-logic.js); every step
 * changes the state and renders the content again.
 */
import { CARD_FLAG, FEATURES, MODULE_ID, TEMPLATES } from "./constants.js";
import {
  changeSpent, clearCheckedTurn, getFeature, hasCheckedThisTurn, hasUsesLeft, isSpent, markCheckedThisTurn
} from "./features.js";
import { endRepeat, startRepeat } from "./repeat-surge.js";
import { getSetting } from "./settings.js";
import { applySurge, getDefinition, revertSurge, SURGE_EFFECTS } from "./surge-effects.js";
import {
  applyCheck, applyOptions, applyPick, applyTamed, createState, getActions, getFinalOption, isIgnored,
  parseSubRoll, rollsTableAutomatically, startsRepeat
} from "./surge-logic.js";
import { chooseSurgeEffect, getSurgeTable, rollSurgeTable } from "./surge-table.js";

/** Messages with a step in progress, against double clicks. */
const busy = new Set();

/* -------------------------------------------- */
/*  Steps                                       */
/* -------------------------------------------- */

/** Each step takes the state and the message's rolls (new rolls are added to the array) and returns the new state. */

async function rollCheck(state, rolls, actor) {
  const combatantUuid = await markCheckedThisTurn(actor);
  const roll = await new Roll("1d20").evaluate();
  rolls.push(roll);
  return applyCheck({ ...state, combatantUuid }, { roll: rolls.length - 1, total: roll.total });
}

async function rollTable(state, rolls, actor) {
  const table = await getSurgeTable();
  if ( !table ) return { ...state, noTable: true };
  const options = [];
  const count = getFeature(actor, FEATURES.controlledChaos) ? 2 : 1;
  for ( let i = 0; i < count; i++ ) {
    const { roll, html, row } = await rollSurgeTable(table);
    if ( roll ) rolls.push(roll);
    options.push({ roll: roll ? rolls.length - 1 : null, total: roll?.total ?? null, html, row });
  }
  return applyOptions(state, options);
}

async function tame(state, rolls, actor) {
  const feature = getFeature(actor, FEATURES.tamedSurge);
  if ( !hasUsesLeft(feature) ) {
    ui.notifications.warn("NIKS_WILD_MAGIC.Warning.TamedSpent", { localize: true });
    return { ...state, canTame: false };
  }
  const table = await getSurgeTable();
  if ( !table ) return { ...state, noTable: true };
  const effect = await chooseSurgeEffect(table);
  if ( !effect ) return state;
  await changeSpent(feature, 1);
  return applyTamed(state, { roll: null, total: null, ...effect });
}

async function apply(state, rolls, actor, { message }) {
  const applied = await applySurge(state, actor, message.id);
  return applied ? { ...state, applied } : state;
}

async function undo(state, rolls, actor) {
  if ( state.applied ) await revertSurge(state.applied, actor);
  if ( state.tidesRestored ) {
    const tides = getFeature(actor, FEATURES.tides);
    if ( tides && !isSpent(tides) ) await changeSpent(tides, tides.system.uses.max);
  }
  if ( state.tamed ) {
    const feature = getFeature(actor, FEATURES.tamedSurge);
    if ( feature ) await changeSpent(feature, -1);
  }
  if ( state.combatantUuid ) await clearCheckedTurn(state.combatantUuid);
  if ( state.repeatUuid && (state.reason !== "repeat") ) await endRepeat(state.repeatUuid);
  return { ...state, status: "undone" };
}

const STEPS = {
  async check(state, rolls, actor) {
    if ( hasCheckedThisTurn(actor) ) {
      ui.notifications.warn("NIKS_WILD_MAGIC.Warning.AlreadyChecked", { localize: true });
      return state;
    }
    state = await rollCheck(state, rolls, actor);
    return rollsTableAutomatically(state) ? rollTable(state, rolls, actor) : state;
  },
  table: rollTable,
  tame,
  pick: (state, rolls, actor, { index }) => applyPick(state, index),
  apply,
  async stop(state) {
    await endRepeat(state.repeatUuid);
    return { ...state, stopped: true };
  },
  undo
};

/** Do what the final result needs: its second roll, and starting a surge at each turn. */
async function settle(state, rolls, actor) {
  const subRoll = !state.sub && parseSubRoll(getFinalOption(state)?.html ?? "");
  if ( subRoll ) {
    const { die, intro, outcomes } = subRoll;
    const roll = await new Roll(`1d${die}`).evaluate();
    rolls.push(roll);
    state = { ...state, sub: { die, intro, roll: rolls.length - 1, total: roll.total, html: outcomes[roll.total - 1] } };
  }
  if ( !startsRepeat(state) || !getSetting("repeatSurge") ) return state;
  return { ...state, repeatUuid: await startRepeat(actor) };
}

/* -------------------------------------------- */
/*  Messages                                    */
/* -------------------------------------------- */

function renderCard(state) {
  const options = state.options.map((option, index) => ({
    ...option, index,
    sub: state.chosen === index ? state.sub : null,
    rejected: (state.status !== "choose") && (state.chosen !== index)
  }));
  const { spell, creature } = getDefinition(state) ?? {};
  return foundry.applications.handlebars.renderTemplate(TEMPLATES.card, {
    ...state, options,
    actions: getActions(state, SURGE_EFFECTS),
    applyAs: { spell: !!spell, creature: !!creature },
    tides: state.reason === "tides",
    repeat: state.reason === "repeat",
    repeats: !!state.repeatUuid && (state.reason !== "repeat"),
    ignored: isIgnored(state),
    surge: (state.reason !== "check") || (state.check?.total === 20) || state.tamed,
    calm: state.status === "calm",
    undone: state.status === "undone"
  });
}

function createMessage(actor, content, { rolls = [], state } = {}) {
  const data = { speaker: ChatMessage.implementation.getSpeaker({ actor }), content, rolls };
  if ( state ) data.flags = { [MODULE_ID]: { [CARD_FLAG]: state } };
  const visibility = getSetting("visibility");
  ChatMessage.implementation.applyMode(data, visibility === "user" ? undefined : visibility);
  return ChatMessage.implementation.create(data);
}

/**
 * Post the card for a cast, or for a surge at the start of a turn.
 * @param {Actor5e} actor
 * @param {object} options
 * @param {"check"|"tides"|"repeat"} options.reason
 * @param {string} [options.spellName]
 * @param {string} [options.usageId]     Chat message of the cast
 * @param {string} [options.repeatUuid]  Effect behind a "repeat" surge
 */
export async function postSurgeCard(actor, { reason, spellName = "", usageId = null, repeatUuid = null }) {
  let state = createState({
    actorUuid: actor.uuid, spellName, reason, usageId, repeatUuid,
    canTame: (reason !== "repeat") && hasUsesLeft(getFeature(actor, FEATURES.tamedSurge)),
    tidesRestored: reason === "tides"
  });
  const rolls = [];
  if ( (reason === "check") && (getSetting("surgeCheck") === "auto") ) state = await rollCheck(state, rolls, actor);
  if ( rollsTableAutomatically(state) ) state = await rollTable(state, rolls, actor);
  state = await settle(state, rolls, actor);
  return createMessage(actor, await renderCard(state), { rolls, state });
}

/** Post the reminder that the next spell surges. */
export async function postTidesReminder(actor) {
  return createMessage(actor, await foundry.applications.handlebars.renderTemplate(TEMPLATES.tides, {
    automatic: getSetting("tidesAdvantage")
  }));
}

async function runStep(message, name, { index, force = false } = {}) {
  if ( busy.has(message.id) ) return;
  busy.add(message.id);
  try {
    const state = message.getFlag(MODULE_ID, CARD_FLAG);
    const actor = fromUuidSync(state.actorUuid);
    if ( !actor || (!force && !getActions(state, SURGE_EFFECTS)[name]) ) return;
    const rolls = [...message.rolls];
    let next = await STEPS[name](state, rolls, actor, { index, message });
    if ( next === state ) return;
    next = await settle(next, rolls, actor);
    const update = { content: await renderCard(next), [`flags.${MODULE_ID}.${CARD_FLAG}`]: next };
    if ( rolls.length > message.rolls.length ) update.rolls = rolls;
    await message.update(update);
  } catch ( err ) {
    console.error(`${MODULE_ID} | Step "${name}" failed`, err);
    ui.notifications.error("NIKS_WILD_MAGIC.Warning.Failed", { localize: true });
  } finally {
    busy.delete(message.id);
  }
}

/** Offer to undo the surge of a cast whose spell slot was refunded. */
export async function offerUndo(usageId) {
  const message = game.messages.contents.findLast(m => m.getFlag(MODULE_ID, CARD_FLAG)?.usageId === usageId);
  const state = message?.getFlag(MODULE_ID, CARD_FLAG);
  if ( !state || (state.status === "undone") || !message.canUserModify(game.user, "update") ) return;
  const confirmed = await foundry.applications.api.DialogV2.confirm({
    window: { title: "NIKS_WILD_MAGIC.Refund.Title", icon: "fa-solid fa-rotate-left" },
    content: `<p>${game.i18n.format("NIKS_WILD_MAGIC.Refund.Hint", {
      spell: foundry.utils.escapeHTML(state.spellName)
    })}</p>`,
    rejectClose: false
  });
  if ( confirmed ) await runStep(message, "undo", { force: true });
}

/** Show the dice as clickable results and hook up the buttons for those who may use them. */
export function onRenderChatMessage(message, html) {
  const state = message.getFlag(MODULE_ID, CARD_FLAG);
  const card = state && html.querySelector(".niks-wild-magic-card");
  if ( !card ) return;

  for ( const el of card.querySelectorAll("[data-wm-roll]") ) {
    const roll = message.rolls[el.dataset.wmRoll];
    if ( roll ) el.replaceWith(roll.toAnchor());
  }

  const actor = fromUuidSync(state.actorUuid);
  const allowed = !!actor?.isOwner && message.canUserModify(game.user, "update");
  for ( const button of card.querySelectorAll("button[data-wm-action]") ) {
    if ( !allowed ) button.remove();
    else button.addEventListener("click", event => {
      event.preventDefault();
      runStep(message, button.dataset.wmAction, { index: Number(button.dataset.index) });
    });
  }
}
