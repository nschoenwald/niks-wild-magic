/**
 * What happens at the start of each of an actor's turns for a minute: another roll on the table, or healing. Both are
 * effects on the actor whose flag is checked at each turn.
 */
import { MODULE_ID, REPEAT_EFFECT_FLAG } from "./constants.js";
import { getTurn, isActing } from "./features.js";
import { createRepeat, getRepeatStep } from "./surge-logic.js";

const getRepeat = effect => effect.getFlag(MODULE_ID, REPEAT_EFFECT_FLAG);

/** Flag data for an effect that starts now. */
export function createRepeatData(actor) {
  const turn = getTurn(actor);
  return createRepeat({
    combatId: turn?.combat.id,
    round: turn?.combat.round,
    isActing: isActing(actor),
    worldTime: game.time.worldTime
  });
}

/** @returns {Promise<string>}  UUID of the effect */
export async function startRepeat(actor) {
  await actor.effects.find(e => getRepeat(e)?.kind === "surge")?.delete(); // A new minute replaces the old one
  const [effect] = await actor.createEmbeddedDocuments("ActiveEffect", [{
    name: game.i18n.localize("NIKS_WILD_MAGIC.Effect.Repeat"),
    img: "icons/svg/explosion.svg",
    duration: { value: 1, units: "minutes" },
    showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS,
    flags: { [MODULE_ID]: { [REPEAT_EFFECT_FLAG]: { kind: "surge", ...createRepeatData(actor) } } }
  }]);
  return effect.uuid;
}

export async function endRepeat(uuid) {
  await fromUuidSync(uuid)?.delete();
}

/**
 * The one client that acts: a connected player who owns the actor, so the buttons on the card work for them,
 * else the GM.
 */
function getResponsibleUser(actor) {
  const owners = game.users.filter(u => u.active && !u.isGM && actor.testUserPermission(u, "OWNER"))
    .sort((a, b) => a.id.localeCompare(b.id));
  return owners.find(u => u.character?.uuid === actor.uuid) ?? owners[0] ?? game.users.activeGM;
}

async function handleEffect(effect, actor, now, surge) {
  const repeat = getRepeat(effect);
  // Never delete the effect at its end: the GM's client marks it as expired at the same moment, together with others,
  // and that update fails as a whole when one of the effects is gone
  if ( getRepeatStep(repeat, now) !== "roll" ) return;

  // From the first turn in a combat on, that combat's rounds count
  const elapsed = Math.floor((now.worldTime - repeat.startTime) / CONFIG.time.roundTime);
  const startRound = repeat.combatId === now.combatId ? repeat.startRound : now.round - elapsed;
  await effect.setFlag(MODULE_ID, REPEAT_EFFECT_FLAG, {
    ...repeat, combatId: now.combatId, startRound, lastRound: now.round
  });
  if ( repeat.kind === "heal" ) await actor.applyDamage(-repeat.amount);
  else await surge(actor, effect.uuid);
}

/** @param {(actor: Actor5e, repeatUuid: string) => Promise<void>} surge  Posts the card */
export function registerRepeatSurge(surge) {
  Hooks.on("combatTurnChange", async (combat, previous, current) => {
    const actor = combat.combatants.get(current.combatantId)?.actor;
    const effects = actor?.effects.filter(e => e.active && getRepeat(e)) ?? [];
    if ( !effects.length || (getResponsibleUser(actor)?.id !== game.user.id) ) return;
    const now = { combatId: combat.id, round: current.round, worldTime: game.time.worldTime };
    for ( const effect of effects ) {
      try {
        await handleEffect(effect, actor, now, surge);
      } catch ( err ) {
        console.error(`${MODULE_ID} | Could not handle the start of a turn`, err);
      }
    }
  });
}
