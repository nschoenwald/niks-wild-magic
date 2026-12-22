export const MODULE_ID = "niks-wild-magic";

/** Chat message flag that holds the state of a surge card. */
export const CARD_FLAG = "card";

/** Combatant flag with the turn in which the surge d20 was last rolled. */
export const TURN_FLAG = "checkedTurn";

export const TEMPLATES = {
  card: `modules/${MODULE_ID}/templates/surge-card.hbs`,
  tides: `modules/${MODULE_ID}/templates/tides-card.hbs`,
  choose: `modules/${MODULE_ID}/templates/choose-effect.hbs`
};

/** Actor effect flags: Advantage from Tides of Chaos, and what happens at the start of each turn. */
export const TIDES_EFFECT_FLAG = "tidesAdvantage";
export const REPEAT_EFFECT_FLAG = "repeatSurge";

/** Actor effect flag of applied results: `key` of the result, `nextSpell` ("save" | "damage") if a spell uses it up. */
export const SURGE_EFFECT_FLAG = "surgeEffect";

/** Actor effect flag: UUID of the token that disappears with the effect. */
export const SUMMON_EFFECT_FLAG = "summon";

/** Item identifiers of the features. They stay English in every language. */
export const FEATURES = {
  tides: "tides-of-chaos",
  controlledChaos: "controlled-chaos",
  tamedSurge: "tamed-surge"
};

/** Where to look for spells, best first. The ids are the same in both. */
export const SPELL_PACKS = ["dnd-players-handbook.spells", "dnd5e.spells24"];

/** The Player's Handbook's table, used while no other table is chosen. */
export const PHB_MODULE = "dnd-players-handbook";
export const PHB_TABLE = "Compendium.dnd-players-handbook.tables.RollTable.phbWildMagicSurg";
