import { MODULE_ID, PHB_MODULE, PHB_TABLE, TEMPLATES } from "./constants.js";
import { getSetting } from "./settings.js";
import { stripEnrichers, withoutFinalRow } from "./surge-logic.js";

/** UUID of the table in use: the chosen one, else the Player's Handbook's. */
export function getTableUuid() {
  return getSetting("surgeTable") || (game.modules.get(PHB_MODULE)?.active ? PHB_TABLE : null);
}

/** @returns {Promise<RollTable|null>} */
export async function getSurgeTable() {
  const uuid = getTableUuid();
  if ( !uuid ) return null;
  try {
    return await fromUuid(uuid);
  } catch ( err ) {
    console.warn(`${MODULE_ID} | Could not load the surge table ${uuid}`, err);
    return null;
  }
}

/**
 * A result as HTML with its enrichers left in, so the chat message makes them clickable for each user. Immediate
 * rolls ([[1d4]]) are evaluated here: left in, they would roll again every time the message is displayed.
 */
async function toStoredHTML(result) {
  let html = getResultHTML(result);
  for ( const [expression] of html.matchAll(/\[\[(?!\/).*?\]{2,3}(?:\{[^}]+\})?/g) ) {
    const rolled = await foundry.applications.ux.TextEditor.implementation.enrichHTML(expression, {
      documents: false, secrets: false, links: false, rolls: true, custom: false
    });
    html = html.replace(expression, () => rolled);
  }
  return html;
}

function getResultHTML(result) {
  const name = result.name ? foundry.utils.escapeHTML(result.name) : "";
  const title = (result.type === "document") && result.documentUuid
    ? `@UUID[${result.documentUuid}]{${name}}`
    : name && `<strong>${name}</strong>`;
  return [title, result.description].filter(Boolean).join(" ");
}

/** Highest number of a row, for the Player's Handbook's table and copies of it. Null in other tables. */
function getRow(table, result) {
  return [table.uuid, table._stats?.compendiumSource].includes(PHB_TABLE) ? result.range[1] : null;
}

/**
 * Roll on the table once.
 * @returns {Promise<{roll: Roll|null, html: string, row: number|null}>}
 */
export async function rollSurgeTable(table) {
  const { roll, results } = await table.roll();
  if ( !results.length ) return { roll: null, html: game.i18n.localize("NIKS_WILD_MAGIC.Card.NoResult"), row: null };

  // Tables without replacement: mark the result as drawn, where the user may
  if ( !table.replacement && !table.pack && table.isOwner ) await table.draw({ roll, results, displayChat: false });
  return {
    roll,
    html: (await Promise.all(results.map(toStoredHTML))).join("<br>"),
    row: getRow(table, results[0])
  };
}

/**
 * Let the user choose a result for Tamed Surge.
 * @returns {Promise<{html: string, row: number|null}|null>}
 */
export async function chooseSurgeEffect(table) {
  const results = withoutFinalRow(table.results.contents);
  const toText = html => stripEnrichers(new DOMParser().parseFromString(html, "text/html").body.textContent);
  const content = await foundry.applications.handlebars.renderTemplate(TEMPLATES.choose, {
    options: results.map((r, index) => ({
      index,
      checked: index === 0,
      range: r.range[0] === r.range[1] ? `${r.range[0]}` : `${r.range[0]}–${r.range[1]}`,
      text: toText(getResultHTML(r))
    }))
  });
  const chosen = await foundry.applications.api.DialogV2.prompt({
    window: { title: "NIKS_WILD_MAGIC.Choose.Title", icon: "fa-solid fa-hand-sparkles" },
    position: { width: 560 },
    classes: ["niks-wild-magic-choose"],
    content,
    rejectClose: false,
    ok: {
      label: "NIKS_WILD_MAGIC.Choose.Confirm",
      callback: (event, button) => button.form.elements.effect.value
    }
  });
  const result = results[chosen];
  return result ? { html: await toStoredHTML(result), row: getRow(table, result) } : null;
}
