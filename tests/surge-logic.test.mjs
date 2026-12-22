import assert from "node:assert/strict";
import { test } from "node:test";
import * as L from "../scripts/surge-logic.js";

const start = (data = {}) => L.createState({ actorUuid: "Actor.a", spellName: "Shield", reason: "check", ...data });
const result = (html, total = 1) => ({ roll: 0, total, html });

test("a slot is spent only when the actor's slot value changes", () => {
  assert.equal(L.spentSpellSlot({ "system.spells.spell1.value": 2 }), true);
  assert.equal(L.spentSpellSlot({ "system.spells.pact.value": 0 }), true);
  assert.equal(L.spentSpellSlot({ "system.attributes.hp.value": 2 }), false);
  assert.equal(L.spentSpellSlot({}), false);
  assert.equal(L.spentSpellSlot(undefined), false);
});

test("class spells", () => {
  const check = data => L.isClassSpell({
    spellClass: "", sourceItem: "", wildMagicClass: "sorcerer", casterClasses: ["sorcerer"], ...data });
  assert.equal(check({ spellClass: "sorcerer" }), true);
  assert.equal(check({ spellClass: "wizard" }), false);
  assert.equal(check({ sourceItem: "feat:magic-initiate" }), false);
  assert.equal(check({}), true);
  assert.equal(check({ casterClasses: ["sorcerer", "wizard"] }), false);
});

test("subclass identifiers", () => {
  assert.deepEqual(L.parseIdentifiers(" Wild-Magic-Sorcery, wild-magic,, "), ["wild-magic-sorcery", "wild-magic"]);
  assert.deepEqual(L.parseIdentifiers(""), []);
});

test("turn key", () => {
  assert.equal(L.turnKey({ round: 0, actingId: "x" }), null);
  assert.notEqual(L.turnKey({ round: 1, actingId: "x" }), L.turnKey({ round: 1, actingId: "y" }));
  assert.notEqual(L.turnKey({ round: 1, actingId: "x" }), L.turnKey({ round: 2, actingId: "x" }));
});

test("only a 20 surges", () => {
  assert.equal(L.applyCheck(start(), { roll: 0, total: 19 }).status, "calm");
  const surge = L.applyCheck(start(), { roll: 0, total: 20 });
  assert.equal(surge.status, "due");
  assert.equal(L.rollsTableAutomatically(surge), true);
});

test("Tides of Chaos surges without a check", () => {
  const state = start({ reason: "tides", tidesRestored: true });
  assert.equal(L.rollsTableAutomatically(state), true);
  assert.equal(L.getActions(state).undo, true);
});

test("Tamed Surge waits for a choice", () => {
  const state = L.applyCheck(start({ canTame: true }), { roll: 0, total: 20 });
  assert.equal(L.rollsTableAutomatically(state), false);
  assert.equal(L.getActions(state).tame, true);
  assert.equal(L.getActions(state).table, true);
  const done = L.applyTamed(state, result("x"));
  assert.equal(done.status, "done");
  assert.deepEqual(L.getActions(done), { check: false, table: false, tame: false, pick: false, apply: false, stop: false, undo: true });
});

test("Controlled Chaos needs a choice only between different results", () => {
  const state = start({ reason: "tides" });
  const two = L.applyOptions(state, [result("a"), result("b")]);
  assert.equal(two.status, "choose");
  assert.equal(L.applyPick(two, 1).chosen, 1);
  assert.equal(L.applyPick(two, 5), two);
  assert.equal(L.applyOptions(state, [result("a"), result("a")]).status, "done");
  assert.equal(L.applyOptions(state, [result("a")]).chosen, 0);
});

test("an undone card has no buttons", () => {
  const actions = L.getActions({ ...start({ tidesRestored: true, canTame: true }), status: "undone" });
  assert.ok(Object.values(actions).every(a => !a));
});

test("Tamed Surge can't choose the final row", () => {
  const rows = [[97, 100], [5, 8], [1, 4]].map(range => ({ range }));
  assert.deepEqual(L.withoutFinalRow(rows).map(r => r.range[0]), [1, 5]);
});

test("enrichers become plain text", () => {
  assert.equal(L.stripEnrichers("Take [[/damage 4d10 type=lightning]] damage, &Reference[Prone]."),
    "Take 4d10 lightning damage, Prone.");
  assert.equal(L.stripEnrichers("Heal [[/healing 2d10]]{2d10} from @UUID[Item.x]{Potion}"), "Heal 2d10 from Potion");
});

test("repeating surge: when it rolls, skips and ends", () => {
  const own = L.createRepeat({ combatId: "c", round: 3, isActing: true, worldTime: 0 });
  const step = (repeat, round, data = {}) => L.getRepeatStep(repeat, { combatId: "c", round, worldTime: 0, ...data });
  assert.deepEqual([3, 4, 12, 13].map(r => step(own, r)), ["skip", "roll", "roll", "end"]);
  const reaction = L.createRepeat({ combatId: "c", round: 3, worldTime: 0 });
  assert.deepEqual([2, 3, 12, 13].map(r => step(reaction, r)), ["skip", "roll", "roll", "end"]);
  assert.equal(step(own, 1, { combatId: "other", worldTime: 59 }), "roll");
  assert.equal(step(own, 1, { combatId: "other", worldTime: 60 }), "end");
});

test("second rolls are read from complete lists only", () => {
  const parse = L.parseSubRoll;
  assert.deepEqual(parse("Something happens. Roll [[/r 1d3]] for it: on a 1, red; on a 2, green, or so, on a 3, blue. The end."), {
    die: 3, intro: "Something happens.", outcomes: ["Red", "Green, or so", "Blue. The end."]
  });
  assert.equal(parse("<p>Roll [[/r 1d2]]: On a 1, a; on an 2, b.</p>").intro, "");
  assert.equal(parse("Roll [[/r 1d3]]: on a 1, a; on a 2, b."), null, "incomplete");
  assert.equal(parse("Poisoned for [[/r 1d4]] hours."), null);
  assert.equal(parse("Nothing to roll."), null);
});

test("effect keys and the Apply button", () => {
  const done = { ...start(), status: "done", chosen: 0, options: [{ ...result("a"), row: 20 }] };
  assert.equal(L.getEffectKey(done), "20");
  assert.equal(L.getEffectKey({ ...done, sub: { total: 6 } }), "20.6");
  assert.equal(L.getEffectKey({ ...done, options: [{ ...result("a"), row: null }] }), null);
  assert.equal(L.getEffectKey({ ...done, status: "undone" }), null);
  assert.equal(L.getActions(done, { 20: {} }).apply, true);
  assert.equal(L.getActions(done, { 24: {} }).apply, false);
  assert.equal(L.getActions({ ...done, applied: {} }, { 20: {} }).apply, false);
  assert.equal(L.getActions({ ...done, reason: "repeat", applied: {} }, {}).undo, true);
});

test("lowest spent slot, and durations", () => {
  assert.equal(L.getLowestSpentSlot({
    spell1: { level: 1, value: 4, max: 4 }, spell3: { level: 3, value: 0, max: 3 },
    pact: { level: 2, value: 1, max: 2 }, spell9: { level: 9, value: 0, max: 0 }
  }), "pact");
  assert.equal(L.getLowestSpentSlot({}), null);
  assert.deepEqual(L.getDuration("endNext"), { value: null, expiry: "targetEnd" });
  assert.deepEqual(L.getDuration(undefined), { value: null });
  assert.equal(L.usesUp("save", { save: {} }), true);
  assert.equal(L.usesUp("save", { damage: { parts: [{}] } }), false);
  assert.equal(L.usesUp("damage", { damage: { parts: [{}] } }), true);
  assert.equal(L.usesUp("damage", { save: {}, damage: { parts: [] } }), false);
  assert.equal(L.usesUp(undefined, { save: {} }), false);
});
