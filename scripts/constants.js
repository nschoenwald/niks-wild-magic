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

/** Item identifiers of the features. They stay English in every language. */
export const FEATURES = {
  tides: "tides-of-chaos",
  controlledChaos: "controlled-chaos",
  tamedSurge: "tamed-surge"
};

/** The Player's Handbook's table, used while no other table is chosen. */
export const PHB_MODULE = "dnd-players-handbook";
export const PHB_TABLE = "Compendium.dnd-players-handbook.tables.RollTable.phbWildMagicSurg";
