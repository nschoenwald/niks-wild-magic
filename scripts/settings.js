import { MODULE_ID } from "./constants.js";
import { parseIdentifiers } from "./surge-logic.js";

export function registerSettings() {
  const { BooleanField, DocumentUUIDField, StringField } = foundry.data.fields;
  const register = (key, type, data = {}) => game.settings.register(MODULE_ID, key, {
    name: `NIKS_WILD_MAGIC.Settings.${key}.Name`,
    hint: `NIKS_WILD_MAGIC.Settings.${key}.Hint`,
    scope: "world", config: true, type, ...data
  });
  const choices = (key, values) => Object.fromEntries(
    values.map(v => [v, `NIKS_WILD_MAGIC.Settings.${key}.Choices.${v}`]));

  register("surgeTable", new DocumentUUIDField({ type: "RollTable", required: false, nullable: true, initial: null }));
  register("surgeCheck", new StringField({
    required: true, blank: false, initial: "auto", choices: choices("surgeCheck", ["auto", "prompt"])
  }));
  register("visibility", new StringField({
    required: true, blank: false, initial: "public", choices: choices("visibility", ["public", "gm", "blind", "user"])
  }));
  register("classSpellsOnly", new BooleanField({ initial: true }));
  register("tidesAdvantage", new BooleanField({ initial: true }));
  register("repeatSurge", new BooleanField({ initial: true }));
  register("tidesReminder", new BooleanField({ initial: true }));
  register("subclassIdentifier", new StringField({ required: true, initial: "wild-magic-sorcery, wild-magic" }));
}

export const getSetting = key => game.settings.get(MODULE_ID, key);

export const getSubclassIdentifiers = () => parseIdentifiers(getSetting("subclassIdentifier"));

/**
 * Take over the settings of versions before 14.1.0 once, then delete them.
 */
export async function migrateSettings() {
  if ( !game.users.activeGM?.isSelf ) return;
  const stored = key => game.settings.storage.get("world").getSetting(`${MODULE_ID}.${key}`);
  const parse = doc => {
    try { return JSON.parse(doc.value); } catch { return doc.value; }
  };
  const obsolete = [];

  const whisper = stored("whisperSurgeRolls");
  if ( whisper ) {
    if ( parse(whisper) === true ) await game.settings.set(MODULE_ID, "visibility", "blind");
    obsolete.push(whisper);
  }

  const tableName = stored("customTableName");
  if ( tableName ) {
    const name = parse(tableName);
    const table = name ? game.tables.getName(name) : null;
    if ( table ) await game.settings.set(MODULE_ID, "surgeTable", table.uuid);
    obsolete.push(tableName);
  }

  // The old default, which never matched the 2024 subclass, was stored with every save of the settings window.
  const subclass = stored("subclassIdentifier");
  if ( subclass && (parse(subclass) === "wild-magic") ) obsolete.push(subclass);

  obsolete.push(...["tidesFeatureName", "checkSourceClass"].map(stored).filter(Boolean));
  for ( const doc of obsolete ) await doc.delete();
  if ( obsolete.length ) console.log(`${MODULE_ID} | Took over the settings of an earlier version`);
}
