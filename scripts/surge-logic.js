/**
 * The rules, on plain data. No Foundry access: the tests run this file in Node.
 *
 * Card state (stored on the chat message):
 *   status       "pending" (d20 not rolled) | "calm" (no surge) | "due" (surge, table not rolled) |
 *                "choose" (Controlled Chaos: two results) | "done" | "undone"
 *   reason       "check" | "tides" | "repeat" (start of a turn, no cast)
 *   check        { roll, total } | null       `roll` is an index into the message's rolls
 *   options      [{ roll, total, html, row }]  results of the table; `row`: highest number of the row in the
 *                                             Player's Handbook's table, null in others
 *   chosen       index into options | null
 *   sub          { die, roll, total, intro, html } | null   second roll that the result asks for
 *   applied      what "Apply" did, for undoing it | null
 *   canTame      Tamed Surge is available for this cast
 *   tamed        the effect was chosen with Tamed Surge
 *   usageId      chat message of the cast, to notice its refund
 *   repeatUuid   effect that repeats the surge each turn: started by this card, or the cause of a "repeat" card
 *   stopped      the repetition was ended with this card's button
 */

/** Row of the Player's Handbook's table that repeats the surge each turn. */
const REPEAT_ROW = 4;

/**
 * Did an activity's consumption spend a spell slot?
 * @param {Record<string, unknown>} actorUpdates  Flattened actor updates
 * @returns {boolean}
 */
export function spentSpellSlot(actorUpdates) {
  return Object.keys(actorUpdates ?? {}).some(key => /^system\.spells\.[^.]+\.value$/.test(key));
}

/**
 * Is a spell one of the class that has the Wild Magic subclass?
 * @param {object} data
 * @param {string} data.spellClass      Class identifier the system found for the spell, "" if none
 * @param {string} data.sourceItem      What granted the spell, "" if unknown
 * @param {string} data.wildMagicClass  Class identifier of the Wild Magic subclass
 * @param {string[]} data.casterClasses Identifiers of all spellcasting classes of the actor
 * @returns {boolean}
 */
export function isClassSpell({ spellClass, sourceItem, wildMagicClass, casterClasses }) {
  if ( spellClass ) return spellClass === wildMagicClass;
  if ( sourceItem ) return false; // Granted by something that isn't a class, e.g. a feat
  return casterClasses.every(c => c === wildMagicClass); // Not assigned: only clear with a single class
}

/** Split the subclass identifier setting ("a, b") into a list. */
export function parseIdentifiers(value) {
  return String(value ?? "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
}

/**
 * Key of the current turn, or null outside of a started combat. Uses the acting combatant instead of the turn
 * number, which shifts when combatants are added or removed.
 */
export function turnKey({ round, actingId }) {
  return round > 0 ? `${round}.${actingId ?? "none"}` : null;
}

/** State of a new card. */
export function createState({ actorUuid, spellName, reason, canTame = false, tidesRestored = false,
  usageId = null, repeatUuid = null }) {
  return {
    actorUuid, spellName, reason, canTame, tidesRestored, usageId, repeatUuid,
    status: reason === "check" ? "pending" : "due",
    check: null, options: [], chosen: null, tamed: false, combatantUuid: null, noTable: false,
    stopped: false, sub: null, applied: null
  };
}

/** Apply the d20. */
export function applyCheck(state, { roll, total }) {
  return { ...state, check: { roll, total }, status: total === 20 ? "due" : "calm" };
}

/** Apply the table results: one, or two with Controlled Chaos. The same result twice needs no choice. */
export function applyOptions(state, options) {
  const choose = (options.length > 1) && options.some(o => o.html !== options[0].html);
  return { ...state, options, noTable: false, status: choose ? "choose" : "done", chosen: choose ? null : 0 };
}

export function applyPick(state, index) {
  return state.options[index] ? { ...state, chosen: index, status: "done" } : state;
}

export function applyTamed(state, option) {
  return { ...state, options: [option], chosen: 0, tamed: true, canTame: false, noTable: false, status: "done" };
}

/** A due surge rolls on the table by itself, unless Tamed Surge offers a choice first. */
export function rollsTableAutomatically(state) {
  return (state.status === "due") && !state.canTame;
}

export const getFinalOption = state => (state.status === "done" ? state.options[state.chosen] ?? null : null);

/** Key of the final result: the row, or "row.result" after a second roll. Null in unknown tables. */
export function getEffectKey(state) {
  const row = getFinalOption(state)?.row;
  if ( !row ) return null;
  return state.sub ? `${row}.${state.sub.total}` : `${row}`;
}

/**
 * Buttons of a card.
 * @param {object} state
 * @param {Record<string, object>} [effects]  Results that can be applied, by effect key
 */
export function getActions(state, effects = {}) {
  const { status } = state;
  return {
    check: status === "pending",
    table: status === "due",
    tame: state.canTame && ["pending", "calm", "due"].includes(status),
    pick: status === "choose",
    apply: !state.applied && ((getEffectKey(state) ?? "") in effects),
    stop: (state.reason === "repeat") && !state.stopped,
    undo: (status !== "undone") && (!!state.applied || ((state.reason !== "repeat")
      && (state.tidesRestored || state.tamed || !!state.combatantUuid || !!state.repeatUuid)))
  };
}

/** Does the final result of a card start a surge at each turn? "repeat" cards ignore that result. */
export function startsRepeat(state) {
  return (state.reason !== "repeat") && !state.repeatUuid && (getFinalOption(state)?.row === REPEAT_ROW);
}

export function isIgnored(state) {
  return (state.reason === "repeat") && (getFinalOption(state)?.row === REPEAT_ROW);
}

/** Rounds and seconds of the minute in which a surge repeats. */
const REPEAT_ROUNDS = 10;
const REPEAT_SECONDS = 60;

/**
 * What to do at the start of a turn of an actor with a repeating surge.
 * @param {object} repeat  Data of the effect
 * @param {string|null} repeat.combatId  Combat in which it started
 * @param {number} repeat.startRound
 * @param {number} repeat.lastRound      Last round with a surge in that combat, or the round before the first one
 * @param {number} repeat.startTime      World time
 * @param {{combatId: string, round: number, worldTime: number}} now
 * @returns {"roll"|"skip"|"end"}  "skip": this turn was handled already, e.g. the GM went back a turn.
 *   "end": the minute is over. Foundry ends the effect
 */
export function getRepeatStep(repeat, now) {
  if ( repeat.combatId !== now.combatId ) {
    return (now.worldTime - repeat.startTime) >= REPEAT_SECONDS ? "end" : "roll";
  }
  if ( now.round <= repeat.lastRound ) return "skip";
  return (now.round - repeat.startRound) >= REPEAT_ROUNDS ? "end" : "roll";
}

/** Data of a new repeating surge. On the actor's own turn, the next turn is the first with a surge. */
export function createRepeat({ combatId = null, round = 0, isActing = false, worldTime }) {
  return { combatId, startRound: round, lastRound: isActing ? round : round - 1, startTime: worldTime };
}

/**
 * Find a second roll in a result: "[[/r 1d4]] …: on a 1, …; on a 2, …". Only complete lists count, everything else
 * stays plain text.
 * @returns {{die: number, intro: string, outcomes: string[]}|null}  `intro`: the text before the sentence with the die
 */
export function parseSubRoll(html) {
  const text = html.trim().replace(/^<p>([\s\S]*)<\/p>$/, "$1");
  const die = /\[\[\/r(?:oll)? 1d(\d+)\]\]/.exec(text);
  if ( !die ) return null;
  const marks = [...text.matchAll(/\bon an? (\d+), /gi)];
  const faces = Number(die[1]);
  if ( (marks.length !== faces) || marks.some((m, i) => Number(m[1]) !== i + 1) || (marks[0].index < die.index) ) {
    return null;
  }
  const outcomes = marks.map((m, i) => {
    const outcome = text.slice(m.index + m[0].length, marks[i + 1]?.index).trim().replace(/[;,]$/, "");
    return outcome.charAt(0).toUpperCase() + outcome.slice(1);
  });
  const sentence = text.lastIndexOf(". ", die.index);
  return { die: faces, intro: sentence < 0 ? "" : text.slice(0, sentence + 1), outcomes };
}

/** Key of the lowest-level spell slot that isn't full, or null. */
export function getLowestSpentSlot(spells) {
  return Object.entries(spells ?? {})
    .filter(([, slot]) => (slot.max > 0) && (slot.value < slot.max))
    .sort(([, a], [, b]) => a.level - b.level)[0]?.[0] ?? null;
}

/** Does a spell use up a result that waits for the next spell with a saving throw or with damage? */
export function usesUp(nextSpell, activity) {
  if ( nextSpell === "save" ) return !!activity.save;
  return (nextSpell === "damage") && !!activity.damage?.parts?.length;
}

/** Duration data of an effect. The system doesn't count the turn in which "targetStart" and "targetEnd" were set. */
export function getDuration(lasts) {
  switch ( lasts ) {
    case "minute": return { value: 1, units: "minutes" };
    case "hour": return { value: 1, units: "hours" };
    case "day": return { value: 24, units: "hours" };
    case "startNext": return { value: null, expiry: "targetStart" };
    case "endNext": return { value: null, expiry: "targetEnd" };
    default: return { value: null };
  }
}

/** Results Tamed Surge may choose: all but the table's final row. */
export function withoutFinalRow(results) {
  const last = Math.max(...results.map(r => r.range[1]));
  return results.filter(r => r.range[1] !== last).sort((a, b) => a.range[0] - b.range[0]);
}

/** Replace enrichers with their label, for lists that show plain text. */
export function stripEnrichers(text) {
  return text
    .replace(/(?:@\w+|&Reference)\[([^\]]*)\](?:\{([^}]*)\})?/gi, (_, target, label) => label ?? target)
    .replace(/\[\[(?:\/\w+\s+)?([^\]]*)\]\](?:\{([^}]*)\})?/g,
      (_, formula, label) => label ?? formula.replace(/\s+type=(\w+)/, " $1"))
    .replace(/\s+/g, " ")
    .trim();
}
