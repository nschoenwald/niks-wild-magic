/**
 * The whole flow from hook to chat card, against small stand-ins for the Foundry and dnd5e APIs it uses. Templates
 * aren't rendered: the stand-in returns the data they would get as JSON.
 */
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

const MODULE = "niks-wild-magic";
const PHB_TABLE = "Compendium.dnd-players-handbook.tables.RollTable.phbWildMagicSurg";

/* -------------------------------------------- */
/*  Stand-ins                                   */
/* -------------------------------------------- */

const hooks = {};
let compendium = {};
let ids = 0;
const settings = {};
const docs = {};
let dice = [];
let messages = [];
let notices = [];
let confirmAnswer = true;

const flatten = (object, prefix = "", result = {}) => {
  for ( const [key, value] of Object.entries(object) ) {
    if ( value && (typeof value === "object") && !Array.isArray(value) ) flatten(value, `${prefix}${key}.`, result);
    else result[prefix + key] = value;
  }
  return result;
};
const settle = () => new Promise(resolve => setTimeout(resolve, 5));
const call = async (name, ...args) => {
  for ( const fn of hooks[name] ?? [] ) fn(...args);
  await settle();
};

class Field { constructor(options) { this.initial = options.initial; } }
class Actor {}
Object.assign(globalThis, {
  Actor,
  Hooks: {
    on: (name, fn) => (hooks[name] ??= []).push(fn),
    once: (name, fn) => (hooks[name] ??= []).push(fn)
  },
  ActiveEffect: { implementation: { getEffectStart: () => ({ time: game.time.worldTime }) } },
  CONST: { ACTIVE_EFFECT_SHOW_ICON: { ALWAYS: 2 } },
  CONFIG: { time: { roundTime: 6 }, queries: {}, DND5E: { movementUnits: { ft: {}, m: {} } } },
  foundry: {
    data: { fields: { BooleanField: Field, DocumentUUIDField: Field, StringField: Field } },
    utils: { flattenObject: flatten, escapeHTML: s => s, randomID: () => `r${ids++}`,
      setProperty: (object, path, value) => {
        const keys = path.split(".");
        const last = keys.pop();
        for ( const key of keys ) object = object[key] ??= {};
        object[last] = value;
      } },
    applications: {
      handlebars: { loadTemplates() {}, renderTemplate: async (path, data = {}) => JSON.stringify({ path, ...data }) },
      api: { DialogV2: { confirm: async () => confirmAnswer } }
    }
  },
  ui: { notifications: { info: m => notices.push(m), warn: m => notices.push(m), error: m => notices.push(m) } },
  Roll: class { async evaluate() { this.total = dice.shift(); return this; } },
  fromUuidSync: uuid => docs[uuid] ?? null,
  fromUuid: async uuid => (uuid === PHB_TABLE ? table : compendium[uuid] ?? null),
  ChatMessage: { implementation: {
    getSpeaker: () => ({}),
    applyMode: (data, mode) => { data.mode = mode; },
    create: async data => {
      const message = {
        id: `m${messages.length}`, ...data,
        getFlag: () => message.flags?.[MODULE]?.card,
        canUserModify: () => true,
        update: async update => {
          message.content = update.content;
          message.flags = { [MODULE]: { card: update[`flags.${MODULE}.card`] } };
          if ( update.rolls ) message.rolls = update.rolls;
        }
      };
      messages.push(message);
      return message;
    }
  } }
});
Math.clamp ??= (value, min, max) => Math.min(Math.max(value, min), max);
Set.prototype.first ??= function() { return this.values().next().value; };

const rowTexts = {
  20: "Odd. Roll [[/r 1d2]]: on a 1, one; on a 2, two.",
  8: "Roll [[/r 1d4]]: on a 1, a; on a 2, b; on a 3, c; on a 4, d.",
  60: `Roll [[/r 1d10]]: ${Array.from({ length: 10 }, (_, i) => `on a ${i + 1}, spell ${i + 1}`).join("; ")}.`,
  100: "Roll [[/r 1d6]]: On a 1, a; on a 2, b; on a 3, c; on a 4, d; on a 5, e; on a 6, f."
};
const table = {
  uuid: PHB_TABLE, replacement: true,
  async roll() {
    const total = dice.shift();
    const max = Math.ceil(total / 4) * 4;
    return { roll: { total }, results: [{ type: "text", name: "", description: rowTexts[max] ?? `Row ${max}`, range: [max - 3, max] }] };
  }
};

const player = { id: "player", active: true, isGM: false, character: null };
const gm = { id: "gm", active: true, isGM: true, isSelf: true };
globalThis.game = {
  user: player,
  users: Object.assign([player, gm], { activeGM: gm }),
  i18n: { localize: key => key, format: key => key },
  tables: { getName: () => null }, actors: [], combats: [],
  time: { worldTime: 1000 },
  modules: new Map(),
  messages: { get contents() { return messages; }, get: id => messages.find(m => m.id === id) },
  settings: {
    register: (module, key, options) => { settings[key] = options.type.initial; },
    get: (module, key) => settings[key],
    set: async (module, key, value) => { settings[key] = value; },
    storage: new Map([["world", { getSetting: () => null }]])
  }
};

function createFeature(identifier, max = 0) {
  const uses = { max, spent: 0, get value() { return this.max ? this.max - this.spent : 0; } };
  return {
    id: identifier, identifier, type: "feat", name: identifier, uuid: `Item.${identifier}`, system: { uses },
    async update(data) {
      assert.deepEqual(Object.keys(data), ["system.uses.spent"], "dnd5e only stores spent uses");
      uses.spent = data["system.uses.spent"];
    }
  };
}

function createActor(...features) {
  const actor = Object.assign(new Actor(), {
    uuid: `Actor.${ids++}`, isOwner: true, effects: [],
    items: new Map(features.map(f => [f.id, f])),
    identifiedItems: new Map(features.map(f => [f.identifier, new Set([f])])),
    itemTypes: { subclass: [{ identifier: "wild-magic-sorcery", system: { classIdentifier: "sorcerer" } }] },
    spellcastingClasses: { sorcerer: {} },
    testUserPermission: () => true,
    getActiveTokens: () => (actor.token ? [actor.token] : []),
    healed: 0,
    applyDamage: async amount => { actor.healed -= amount; },
    system: { spells: { spell1: { level: 1, value: 2, max: 4 }, spell2: { level: 2, value: 0, max: 3 } } },
    update: async data => {
      for ( const [key, value] of Object.entries(data) ) actor.system.spells[key.split(".")[2]].value = value;
    },
    async createEmbeddedDocuments(type, [data]) {
      const id = `e${ids++}`;
      const effect = {
        ...data, id, uuid: `Effect.${id}`, active: true,
        getFlag: (module, key) => data.flags?.[module]?.[key],
        setFlag: async (module, key, value) => { data.flags[module][key] = value; },
        update: async update => { Object.assign(effect, update); },
        delete: async () => {
          actor.effects = actor.effects.filter(e => e !== effect);
          delete docs[effect.uuid];
          for ( const fn of hooks.deleteActiveEffect ?? [] ) fn(effect);
        }
      };
      actor.effects.push(effect);
      docs[effect.uuid] = effect;
      return [effect];
    }
  });
  docs[actor.uuid] = actor;
  return actor;
}

function createCombat(actor) {
  const flags = {};
  const combatant = {
    id: "sorcerer", uuid: `Combatant.${ids++}`, actor,
    getFlag: (module, key) => flags[key],
    setFlag: async (module, key, value) => { flags[key] = value; },
    unsetFlag: async (module, key) => { delete flags[key]; }
  };
  docs[combatant.uuid] = combatant;
  const combat = {
    id: `c${ids++}`, active: true, round: 1, get started() { return this.round > 0; },
    combatant, combatants: Object.assign([combatant], { get: id => (id === "sorcerer" ? combatant : null) })
  };
  game.combats = [combat];
  return combat;
}

/** A 20 x 20 scene with 100 px per 5 ft. The caster stands at 10, 10; a wall runs right of it at x = 1200. */
function createScene(actor) {
  const targets = [];
  const scene = { grid: { units: "ft" }, tokens: [] };
  const createToken = (x, y, size, data = {}) => {
    const document = {
      id: `t${ids++}`, x, y, level: "ground", elevation: 0, disposition: 1, hidden: false, parent: scene, ...data,
      getSize: ({ width = size, height = size } = {}) => ({ width: width * 100, height: height * 100 }),
      getSnappedPosition: p => ({ x: Math.round(p.x / 100) * 100, y: Math.round(p.y / 100) * 100 }),
      delete: async () => {
        scene.tokens = scene.tokens.filter(t => t !== document);
        delete docs[document.uuid];
      }
    };
    document.uuid = `Token.${document.id}`;
    docs[document.uuid] = document;
    scene.tokens.push(document);
    return {
      id: document.id, document, actor: data.actor, center: { x: x + (size * 50), y: y + (size * 50) },
      checkCollision: to => to.x > 1200
    };
  };
  scene.createEmbeddedDocuments = async (type, [data]) => [createToken(data.x, data.y, data.size, data).document];
  actor.token = createToken(1000, 1000, 1, { actor });
  globalThis.canvas = {
    ready: true, scene,
    dimensions: { size: 100, distance: 5, sceneRect: { left: 0, top: 0, right: 2000, bottom: 2000 } },
    grid: { measurePath: ([a, b]) => ({ distance: Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) / 20 }) },
    tokens: { placeables: [actor.token], setTargets: ids => targets.push(ids) }
  };
  return { scene, targets, createToken };
}

globalThis.dnd5e = {
  utils: { convertLength: value => ({ value }) },
  documents: { Actor5e: { fetchExisting: async uuid => ({
    getTokenDocument: async data => ({ toObject: () => ({ ...data, size: compendium[uuid].size }) })
  }) } }
};

const uses = [];
globalThis.Item = { implementation: class {
  constructor(data, { parent }) {
    Object.assign(this, { id: data._id, data, parent });
    const activity = { type: "save", use: async (...args) => { uses.push({ item: this, args }); return {}; } };
    this.system = { activities: [{ type: "transform" }, activity] };
  }
  toObject() { return this.data; }
} };
const addSpell = (uuid, level) => {
  compendium[uuid] = { uuid, toObject: () => ({
    _id: "source", system: { level, properties: ["vocal", "concentration"] }
  }) };
};

/* -------------------------------------------- */
/*  Actions                                     */
/* -------------------------------------------- */

const use = async (actor, item, updates, message) => {
  const before = messages.length;
  await call("dnd5e.postUseActivity", { actor, item }, {}, { updates, message });
  return messages.slice(before);
};
const cast = async (actor, rolls = [], { slot = true, spellClass = "sorcerer", message } = {}) => {
  dice = rolls;
  const spell = { type: "spell", name: "Shield", system: { classIdentifier: spellClass } };
  return (await use(actor, spell, { actor: slot ? { system: { spells: { spell1: { value: 1 } } } } : {} }, message))[0];
};
const useTides = (actor, tides, spent = 1, message) => {
  tides.system.uses.spent = spent;
  return use(actor, tides, { item: [{ _id: tides.id, "system.uses.spent": spent }] }, message);
};
const startTurn = async (combat, round, rolls = []) => {
  const before = messages.length;
  dice = rolls;
  combat.round = round;
  await call("combatTurnChange", combat, {}, { combatantId: "sorcerer", round });
  return messages[before];
};
const press = async (message, action, index) => {
  const button = { dataset: { wmAction: action, index }, remove() {}, addEventListener: (_, fn) => { button.click = fn; } };
  const card = { querySelectorAll: selector => (selector.startsWith("button") ? [button] : []) };
  await call("renderChatMessageHTML", message, { querySelector: () => card });
  button.click({ preventDefault() {} });
  await settle();
};
const state = message => message?.getFlag();
const rollD20 = async (subject, cancelled = false) => {
  const config = { subject };
  await call("dnd5e.preRollD20Test", config);
  await call("dnd5e.postD20TestRollConfiguration", cancelled ? [] : [{}], config);
  return config.advantage ?? false;
};

await import("../scripts/main.js");
await call("init");
await call("ready");
const defaults = { ...settings };

beforeEach(() => {
  Object.assign(settings, defaults);
  game.modules = new Map([["dnd-players-handbook", { active: true }]]);
  game.combats = [];
  game.user = player;
  game.time.worldTime = 1000;
  messages = [];
  notices = [];
  compendium = {};
  gm.isActiveGM = false;
  game.users.activeGM = gm;
  confirmAnswer = true;
});

/* -------------------------------------------- */
/*  Tests                                       */
/* -------------------------------------------- */

test("casts: calm, surge, no slot, other class", async () => {
  const actor = createActor();
  assert.equal(state(await cast(actor, [5])).status, "calm");
  const surge = await cast(actor, [20, 42]);
  assert.equal(state(surge).status, "done");
  assert.equal(surge.rolls.length, 2);
  assert.equal(await cast(actor, [20, 42], { slot: false }), undefined);
  assert.equal(await cast(actor, [20, 42], { spellClass: "wizard" }), undefined);
  assert.deepEqual(notices, []);
});

test("Tides of Chaos: the next spell surges once and recharges it; undo spends it again", async () => {
  const tides = createFeature("tides-of-chaos", 1);
  const actor = createActor(tides);
  assert.equal((await useTides(actor, tides)).length, 1);
  assert.equal((await useTides(actor, tides, 0)).length, 0, "recharging posts nothing");
  tides.system.uses.spent = 1;
  const card = await cast(actor, [33]);
  assert.equal(state(card).reason, "tides");
  assert.equal(tides.system.uses.spent, 0);
  assert.equal(state(await cast(actor, [3])).reason, "check");
  await press(card, "undo");
  assert.equal(state(card).status, "undone");
  assert.equal(tides.system.uses.spent, 1);
});

test("Tides of Chaos: Advantage on one D20 Test", async () => {
  const tides = createFeature("tides-of-chaos", 1);
  const actor = createActor(tides);
  assert.equal(await rollD20(actor), false);
  await useTides(actor, tides);
  assert.equal(actor.effects.length, 1);
  assert.equal(await rollD20(createActor()), false, "another actor's roll");
  assert.equal(await rollD20(actor, true), true);
  assert.equal(actor.effects.length, 1, "a cancelled roll keeps it");
  assert.equal(await rollD20({ actor }), true, "attacks have the activity as subject");
  assert.equal(actor.effects.length, 0);
  assert.equal(await rollD20(actor), false);

  settings.tidesAdvantage = false;
  await useTides(actor, tides);
  assert.equal(actor.effects.length, 0);
});

test("Controlled Chaos: pick one of two", async () => {
  const card = await cast(createActor(createFeature("controlled-chaos")), [20, 10, 90]);
  assert.equal(state(card).status, "choose");
  await press(card, "pick", 1);
  assert.equal(state(card).chosen, 1);
  assert.equal(state(card).status, "done");
});

test("Tamed Surge: waits, and the table can still be rolled", async () => {
  const card = await cast(createActor(createFeature("tamed-surge", 1)), [20, 50]);
  assert.equal(state(card).status, "due");
  await press(card, "table");
  assert.equal(state(card).status, "done");
});

test("once per turn, also with buttons", async () => {
  settings.surgeCheck = "prompt";
  const actor = createActor();
  const combat = createCombat(actor);
  const first = await cast(actor);
  const second = await cast(actor);
  dice = [7];
  await press(second, "check");
  assert.equal(state(second).status, "calm");
  await press(first, "check");
  assert.equal(state(first).status, "pending");
  assert.equal(notices.length, 1);
  assert.equal(await cast(actor), undefined);
  combat.round = 2;
  assert.equal(state(await cast(actor)).status, "pending");
});

test("repeat: every own turn for a minute, once per turn", async () => {
  const actor = createActor();
  const combat = createCombat(actor);
  const card = await cast(actor, [20, 2]);
  assert.ok(state(card).repeatUuid);
  assert.equal(await startTurn(combat, 1), undefined, "not in the turn it started");
  const repeated = await startTurn(combat, 2, [50]);
  assert.equal(state(repeated).reason, "repeat");
  assert.equal(await startTurn(combat, 2, [50]), undefined, "same turn again");
  const ignored = await startTurn(combat, 3, [1]);
  assert.equal(JSON.parse(ignored.content).ignored, true);
  assert.equal(actor.effects.length, 1);
  assert.ok(await startTurn(combat, 10, [50]));
  assert.equal(await startTurn(combat, 11, [50]), undefined);
  assert.equal(actor.effects.length, 1, "ended by Foundry");
});

test("repeat: started outside of combat, stop, undo, only one client", async () => {
  const actor = createActor();
  const card = await cast(actor, [20, 2]);
  const combat = createCombat(actor);
  game.time.worldTime += 30;
  game.user = gm;
  assert.equal(await startTurn(combat, 1, [50]), undefined, "the player's client does it");
  game.user = player;
  const repeated = await startTurn(combat, 1, [50]);
  assert.ok(repeated);
  assert.ok(await startTurn(combat, 5, [50]));
  assert.equal(await startTurn(combat, 6, [50]), undefined, "30 of 60 seconds had passed");

  const again = await cast(actor, [20, 2]);
  const next = await startTurn(combat, 7, [50]);
  await press(next, "stop");
  assert.equal(actor.effects.length, 0);
  assert.equal(state(next).stopped, true);
  combat.round = 8;
  const last = await cast(actor, [20, 2]);
  await press(last, "undo");
  assert.equal(actor.effects.length, 0);
  assert.ok(card && again);
});

test("refund: offers to undo the card, and takes Tides' Advantage back", async () => {
  const tides = createFeature("tides-of-chaos", 1);
  const actor = createActor(tides);
  const refund = (id, user = "player") => call("updateChatMessage",
    { id, getAssociatedActor: () => actor }, { system: { deltas: null } }, {}, user);
  await useTides(actor, tides, 1, { id: "tidesUse" });
  await refund("tidesUse");
  assert.equal(actor.effects.length, 0);

  const card = await cast(actor, [33], { message: { id: "spellUse" } });
  await refund("spellUse", "gm");
  assert.equal(state(card).status, "done", "another client handles it");
  confirmAnswer = false;
  await refund("spellUse");
  assert.equal(state(card).status, "done");
  confirmAnswer = true;
  await refund("spellUse");
  assert.equal(state(card).status, "undone");
  assert.equal(tides.system.uses.spent, 1);
});

test("without a table the card waits", async () => {
  game.modules = new Map();
  const card = await cast(createActor(), [20]);
  assert.equal(state(card).status, "due");
  assert.equal(state(card).noTable, true);
});

test("apply: an effect on the caster, and undo", async () => {
  const actor = createActor();
  const card = await cast(actor, [20, 50]);
  await press(card, "apply");
  assert.equal(actor.effects.length, 1);
  assert.deepEqual(actor.effects[0].system.changes, [{ key: "system.attributes.ac.bonus", value: 2, type: "add" }]);
  assert.equal(actor.effects[0].description, "Row 52");
  await press(card, "apply");
  assert.equal(actor.effects.length, 1, "only once");
  await press(card, "undo");
  assert.equal(actor.effects.length, 0);
});

test("apply: healing at each turn", async () => {
  const actor = createActor();
  const combat = createCombat(actor);
  await press(await cast(actor, [20, 10]), "apply");
  for ( const round of [1, 2, 3, 3] ) assert.equal(await startTurn(combat, round), undefined);
  assert.equal(actor.healed, 10);
});

test("second roll on the card, and resources back", async () => {
  const points = createFeature("font-of-magic", 8);
  points.system.uses.spent = 5;
  const actor = createActor(points);
  const odd = await cast(actor, [20, 18, 2]);
  assert.equal(state(odd).sub.html, "Two.");
  await press(odd, "apply");
  assert.deepEqual(actor.effects[0].system.changes, [{ key: "system.traits.size", value: 1, type: "add" }]);
  assert.equal(odd.rolls.length, 3);

  const slot = await cast(actor, [20, 99, 3]);
  await press(slot, "apply");
  assert.equal(actor.system.spells.spell1.value, 3);
  await press(slot, "undo");
  assert.equal(actor.system.spells.spell1.value, 2);

  const card = await cast(actor, [20, 99, 5]);
  await press(card, "apply");
  assert.equal(points.system.uses.spent, 0);
  await press(card, "undo");
  assert.equal(points.system.uses.spent, 5);

  points.system.uses.spent = 0;
  const nothing = await cast(actor, [20, 99, 5]);
  await press(nothing, "apply");
  assert.equal(state(nothing).applied, null);
  assert.equal(notices.length, 1);
});

test("Controlled Chaos: the second roll waits for the choice", async () => {
  const card = await cast(createActor(createFeature("controlled-chaos")), [20, 18, 50]);
  assert.equal(state(card).sub, null);
  dice = [1];
  await press(card, "pick", 0);
  assert.equal(state(card).sub.html, "One");
});

test("random spells: no slot, no Concentration, fixed level, not on the sheet", async () => {
  const actor = createActor();
  addSpell("Compendium.dnd5e.spells24.Item.phbsplMagicMissi", 1); // Only the system's version is there
  const card = await cast(actor, [20, 58, 7]);
  await press(card, "apply");
  const { item, args: [usage, dialog, message] } = uses.pop();
  assert.deepEqual(usage, { consume: false, concentration: { begin: false } });
  assert.equal(dialog.configure, false);
  assert.deepEqual(item.data.system.properties, ["vocal"]);
  assert.equal(item.data.system.sourceItem, "class:sorcerer");
  assert.deepEqual(item.data.flags.dnd5e.spellLevel, { value: 5, base: 1 });
  assert.equal(message.data.flags.dnd5e.item.id, item.id);
  assert.equal(message.data.flags.dnd5e.item.data, item.data);
  assert.notEqual(item.id, "source");
  assert.deepEqual(state(card).applied, { spell: true });

  const missing = await cast(actor, [20, 58, 2]);
  await press(missing, "apply");
  assert.equal(state(missing).applied, null);
  assert.deepEqual(notices, ["NIKS_WILD_MAGIC.Warning.NoSpell"]);
});

test("random spells: targets", async () => {
  const actor = createActor();
  const { targets, createToken } = createScene(actor);
  addSpell("Compendium.dnd-players-handbook.spells.Item.phbsplLevitate00", 2);
  addSpell("Compendium.dnd-players-handbook.spells.Item.phbsplFly0000000", 3);
  await press(await cast(actor, [20, 58, 6]), "apply");
  assert.deepEqual(targets.pop(), [actor.token.id]);

  const creature = { system: { isCreature: true } };
  const near = createToken(300, 1000, 1, { actor: creature });
  canvas.tokens.placeables.push(near, createToken(1000, 1100, 1, { actor: creature, hidden: true }),
    createToken(1000, 1200, 1, { actor: { system: {} } }), createToken(1000, 2500, 1, { actor: creature }));
  await press(await cast(actor, [20, 58, 4]), "apply");
  assert.deepEqual(targets.pop(), [near.id]);
});

const UNICORN = "Compendium.dnd-monster-manual.actors.Actor.mmUnicorn0000000";
const asGM = async (name, data) => {
  const user = game.user;
  game.user = gm;
  try { return await CONFIG.queries[name](data, { user }); }
  finally { game.user = user; }
};

test("creatures: free space, created by the GM, gone with the effect", async () => {
  const actor = createActor();
  const { scene } = createScene(actor);
  gm.query = asGM;
  compendium[UNICORN] = { uuid: UNICORN, size: 2 };
  for ( let i = 0; i < 40; i++ ) {
    const card = await cast(actor, [20, 6, 4]);
    await press(card, "apply");
    const { x, y } = scene.tokens[1];
    assert.ok((x >= 0) && (y >= 0) && (y + 200 <= 2000) && (x + 100 <= 1200), "in the scene, before the wall");
    assert.ok((x + 200 <= 1000) || (x >= 1100) || (y + 200 <= 1000) || (y >= 1100), "not on the caster");
    game.user = gm;
    gm.isActiveGM = true;
    if ( i % 2 ) await press(card, "undo");
    else await call("updateActiveEffect", actor.effects[0], { duration: { expired: true } });
    game.user = player;
    assert.equal(scene.tokens.length, 1);
    assert.equal(actor.effects.length, 0);
  }
});

test("creatures: what can go wrong", async () => {
  const actor = createActor();
  const card = await cast(actor, [20, 6, 2]);
  const attempt = async () => { notices = []; await press(card, "apply"); return notices[0]?.split(".").pop(); };
  gm.query = asGM;
  globalThis.canvas = { ready: true };
  assert.equal(await attempt(), "NoToken");
  createScene(actor);
  assert.equal(await attempt(), "NoCreature");
  canvas.scene.tokens[0].getSize = () => ({ width: 5000, height: 5000 });
  canvas.scene.tokens[0].x = canvas.scene.tokens[0].y = 0;
  assert.equal(await attempt(), "NoSpace");
  game.users.activeGM = null;
  assert.equal(await attempt(), "NoGM");
  assert.equal(state(card).applied, null);

  // Requests that don't match a card
  const request = { messageId: card.id, casterUuid: actor.token.document.uuid, x: 0, y: 0 };
  const calm = await cast(actor, [5]);
  await assert.rejects(asGM("niks-wild-magic.summon", { ...request, messageId: calm.id }));
  await assert.rejects(asGM("niks-wild-magic.summon", { ...request, casterUuid: "Token.other" }));
  actor.testUserPermission = () => false;
  await assert.rejects(asGM("niks-wild-magic.summon", request));
});

test("effects: the same result replaces itself, others stay", async () => {
  const actor = createActor();
  await press(await cast(actor, [20, 50]), "apply");
  const [first] = actor.effects;
  await press(await cast(actor, [20, 34]), "apply");
  const again = await cast(actor, [20, 50]);
  await press(again, "apply");
  assert.equal(actor.effects.length, 2);
  assert.ok(!actor.effects.includes(first));
  assert.ok(actor.effects.every(e => e.system.magical));
  await press(again, "undo");
  assert.equal(actor.effects.length, 1);
});

test("effects for the next spell end with the turn of that spell", async () => {
  const actor = createActor();
  await press(await cast(actor, [20, 14]), "apply"); // Saves
  await press(await cast(actor, [20, 30]), "apply"); // Damage
  const [saves, damage] = actor.effects;
  const castWith = data => call("dnd5e.postUseActivity", { actor, item: { type: "spell", system: {} }, ...data }, {}, {});
  await castWith({});
  assert.equal(damage.duration.value, 1);
  await castWith({ damage: { parts: [{}] } });
  assert.equal(saves.duration.value, 1);
  assert.deepEqual(damage.duration, { value: null, expiry: "turnEnd" });
  await castWith({ save: {}, damage: { parts: [] } });
  assert.deepEqual(saves.duration, { value: null, expiry: "turnEnd" });
  assert.equal(actor.effects.length, 2, "still there for the rolls of that spell");
});

test("effects at each turn: left to Foundry at their end, and expired ones do nothing", async () => {
  const actor = createActor();
  const combat = createCombat(actor);
  await press(await cast(actor, [20, 10]), "apply");
  await startTurn(combat, 11);
  assert.equal(actor.healed, 0);
  assert.equal(actor.effects.length, 1);
  actor.effects[0].active = false;
  await startTurn(combat, 5);
  assert.equal(actor.healed, 0);
});

test("apply: light on the token", async () => {
  const actor = createActor();
  await press(await cast(actor, [20, 82]), "apply");
  assert.deepEqual(actor.effects[0].system.changes, [{ key: "token.light.bright", value: 30, type: "upgrade" }]);
});
