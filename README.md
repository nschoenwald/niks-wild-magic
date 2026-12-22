# Nik's Wild Magic Surge

Automates the 2024 Wild Magic Sorcerer in Foundry VTT: surges after spells, Tides of Chaos, Controlled Chaos and Tamed Surge.

**Requires** Foundry VTT 14.371 or newer (V14) and D&D 5e 6.1.2 or newer.

## Features

- **Wild Magic Surge**: when a Wild Magic Sorcerer casts a Sorcerer spell with a spell slot, a d20 is rolled. On a 20 the module rolls on the surge table and shows the effect in chat. Cantrips, rituals and spells cast without a slot don't count.
- **Once per turn**: in a started combat the d20 is rolled once per turn, no matter who rolls it or who reloads.
- **Tides of Chaos**: the next attack roll, ability check or saving throw gets Advantage. An effect on the character shows it until then; a cancelled roll dialog doesn't use it up. The next Sorcerer spell cast with a spell slot surges without a d20 and recharges it.
- **Controlled Chaos**: the module rolls twice on the table and you pick a result on the card.
- **Tamed Surge**: while it has a use left, the card has a button to choose the effect yourself. A surge then waits for your choice instead of rolling right away.
- **Surge each turn**: if the result says to roll again each turn, a new card appears at the start of each of the character's turns for a minute. Stop it with the button on the card or by deleting the effect on the character. Works with the Player's Handbook table and copies of it.
- **Second rolls**: if a result asks for another die (e.g. which random spell is cast), it is rolled on the card, and only the outcome that applies is shown.
- **Apply to Caster**: a button on the card puts the result on the caster:
  - effects with their duration and rules: resistance to all damage, the spectral shield, invisible, frightened, the potted plant, vulnerability to piercing damage, the eye on the forehead, growing by one size (with the token, unless its size is locked or the system's automatic token size is off), the bright light on the token, and 5 Hit Points at the start of each turn in combat. The same result again replaces the old effect
  - reminders with the text of the result, for those the rules of the system can't cover (e.g. spells as Bonus Actions). Those for your next spell (Disadvantage on saves, maximum damage) end with the turn in which you cast that spell
  - the lowest expended spell slot or all Sorcery Points back

  Works with the Player's Handbook table and copies of it. Teleports and effects on other creatures are still up to you.
- **Random spells**: the button casts the rolled spell right away, without a spell slot, Concentration or another surge. The spell isn't added to the character sheet. For spells cast on the caster or on a random creature within 60 feet, the target is chosen for you. Undo doesn't take back what the spell did.
- **Summoned creatures**: the button places the rolled creature on a random free space within 60 feet, not behind a wall. The GM controls it. It disappears after 1 minute, together with an effect on the caster: delete the effect to remove the creature earlier. This needs a connected GM, the caster's token on the scene and the Monster Manual module (the Unicorn also works without it).
- **Undo**: takes back what the card changed: what was applied, the recharge of Tides of Chaos, the use of Tamed Surge, the surge each turn and the surge check of this turn. If you refund the spell on the system's chat card, the module offers to undo its surge as well.

The buttons work for the GM and for the player who cast the spell.

## The surge table

The module contains no table. It uses the **Wild Magic Surge** table of the official Player's Handbook module if that is active. For another one, drop a roll table from the world or a compendium on the **Surge Table** setting. Links and rolls in its results (e.g. `[[/damage 4d10 type=lightning]]`) can be clicked in chat.

## Settings

| Setting | What it does |
|---|---|
| Surge Table | The table for surges. Empty: the Player's Handbook's. |
| Surge Check | Roll the d20 automatically (default) or ask with a button. |
| Card Visibility | Everyone (default), GM and caster, GM only, or the caster's chat mode. With GM only, other players still see that something was rolled privately. |
| Sorcerer Spells Only | On (default): only spells of the class with the Wild Magic subclass count. |
| Tides of Chaos: Advantage | On (default): the next D20 Test after Tides of Chaos gets Advantage. |
| Surge Each Turn | On (default): repeats the surge each turn when the result says so. |
| Tides of Chaos Reminder | The chat card when Tides of Chaos is used. |
| Subclass Identifiers | For homebrew subclasses: their identifiers, separated by commas. |

**Initiative** gets the Advantage of Tides of Chaos only when it is rolled with the roll dialog from the character sheet, not from the combat tracker.

Features are recognized by their identifier (`tides-of-chaos`, `controlled-chaos`, `tamed-surge`), so translated items work too.

## License

MIT, see [LICENSE](LICENSE).

---

Bugs and suggestions: [GitHub issues](https://github.com/nschoenwald/niks-wild-magic/issues).

All modules by Nik, with what they do: **[nschoenwald.github.io](https://nschoenwald.github.io/)**
