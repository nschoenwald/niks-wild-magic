/**
 * The rules, on plain data. No Foundry access: the tests run this file in Node.
 *
 * Card state (stored on the chat message):
 *   status       "pending" (d20 not rolled) | "calm" (no surge) | "due" (surge, table not rolled) |
 *                "choose" (Controlled Chaos: two results) | "done" | "undone"
 *   reason       "check" | "tides"
 *   check        { roll, total } | null       `roll` is an index into the message's rolls
 *   options      [{ roll, total, html }]      results of the table
 *   chosen       index into options | null
 *   canTame      Tamed Surge is available for this cast
 *   tamed        the effect was chosen with Tamed Surge
 */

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
export function createState({ actorUuid, spellName, reason, canTame = false, tidesRestored = false }) {
  return {
    actorUuid, spellName, reason, canTame, tidesRestored,
    status: reason === "tides" ? "due" : "pending",
    check: null, options: [], chosen: null, tamed: false, combatantUuid: null, noTable: false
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

/** Buttons of a card. */
export function getActions(state) {
  const { status } = state;
  return {
    check: status === "pending",
    table: status === "due",
    tame: state.canTame && ["pending", "calm", "due"].includes(status),
    pick: status === "choose",
    undo: (status !== "undone") && (state.tidesRestored || state.tamed || !!state.combatantUuid)
  };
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
