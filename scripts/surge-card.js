/**
 * The surge card: one chat message per cast. Its state is a flag on the message (see surge-logic.js); every step
 * changes the state and renders the content again.
 */
import { CARD_FLAG, FEATURES, MODULE_ID, TEMPLATES } from "./constants.js";
import {
  changeSpent, clearCheckedTurn, getFeature, hasCheckedThisTurn, hasUsesLeft, isSpent, markCheckedThisTurn
} from "./features.js";
import { getSetting } from "./settings.js";
import {
  applyCheck, applyOptions, applyPick, applyTamed, createState, getActions, rollsTableAutomatically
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
    const { roll, html } = await rollSurgeTable(table);
    if ( roll ) rolls.push(roll);
    options.push({ roll: roll ? rolls.length - 1 : null, total: roll?.total ?? null, html });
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
  return applyTamed(state, { roll: null, total: null, html: effect.html });
}

async function undo(state, rolls, actor) {
  if ( state.tidesRestored ) {
    const tides = getFeature(actor, FEATURES.tides);
    if ( tides && !isSpent(tides) ) await changeSpent(tides, tides.system.uses.max);
  }
  if ( state.tamed ) {
    const feature = getFeature(actor, FEATURES.tamedSurge);
    if ( feature ) await changeSpent(feature, -1);
  }
  if ( state.combatantUuid ) await clearCheckedTurn(state.combatantUuid);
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
  pick: (state, rolls, actor, index) => applyPick(state, index),
  undo
};

/* -------------------------------------------- */
/*  Messages                                    */
/* -------------------------------------------- */

function renderCard(state) {
  const options = state.options.map((option, index) => ({
    ...option, index,
    rejected: (state.status !== "choose") && (state.chosen !== index)
  }));
  return foundry.applications.handlebars.renderTemplate(TEMPLATES.card, {
    ...state, options,
    actions: getActions(state),
    tides: state.reason === "tides",
    surge: (state.reason === "tides") || (state.check?.total === 20) || state.tamed,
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
 * Post the card for a cast.
 * @param {Actor5e} actor
 * @param {object} options
 * @param {string} options.spellName
 * @param {"check"|"tides"} options.reason
 */
export async function postSurgeCard(actor, { spellName, reason }) {
  let state = createState({
    actorUuid: actor.uuid, spellName, reason,
    canTame: hasUsesLeft(getFeature(actor, FEATURES.tamedSurge)),
    tidesRestored: reason === "tides"
  });
  const rolls = [];
  if ( (reason === "check") && (getSetting("surgeCheck") === "auto") ) state = await rollCheck(state, rolls, actor);
  if ( rollsTableAutomatically(state) ) state = await rollTable(state, rolls, actor);
  return createMessage(actor, await renderCard(state), { rolls, state });
}

/** Post the reminder that the next spell surges. */
export async function postTidesReminder(actor) {
  return createMessage(actor, await foundry.applications.handlebars.renderTemplate(TEMPLATES.tides));
}

async function runStep(message, name, index) {
  if ( busy.has(message.id) ) return;
  busy.add(message.id);
  try {
    const state = message.getFlag(MODULE_ID, CARD_FLAG);
    const actor = fromUuidSync(state.actorUuid);
    if ( !actor || !getActions(state)[name] ) return;
    const rolls = [...message.rolls];
    const next = await STEPS[name](state, rolls, actor, index);
    if ( next === state ) return;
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
      runStep(message, button.dataset.wmAction, Number(button.dataset.index));
    });
  }
}
