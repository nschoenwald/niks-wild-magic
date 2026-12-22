# Changelog

## [14.3.0] - 2026-12-22
### Added
- **Larger Size**: The result that makes you grow now really changes your size, and the token grows with it.
- **Bright Light**: The result that makes you radiate light now lights up your token.
- **More Reminders**: Apply to Caster now also works for the trip to the Astral Plane and for the minor effects such as blue skin or a feather beard, each with its own duration.

### Changed
- **Next Spell**: The reminders for Disadvantage on saves and for maximum damage end with the turn in which you cast that spell, instead of staying for the whole minute.
- **Magical Effects**: Effects of a surge now count as magical, so antimagic suppresses them.
- **Frightened**: The effect now shows that it lasts until the end of your next turn.

### Fixed
- When a surge each turn or the healing each turn ran out, other effects ending on the same turn could stay active.
- Getting the same result twice no longer adds up, e.g. to +4 AC.

## [14.2.0] - 2026-12-22
### Added
- **Apply to Caster**: A button on the surge card puts the result on the caster: effects with their duration (e.g. resistance to all damage, +2 AC, invisible, 5 Hit Points each turn), a reminder for results without rules, or the lowest expended spell slot or the Sorcery Points back. Undo takes it back. Works with the Player's Handbook table and copies of it.
- **Random Spells**: A button on the card casts the rolled spell right away, without a spell slot, Concentration or another surge. Targets like "yourself" or "a random creature" are chosen automatically.
- **Summoned Creatures**: A button on the card places the rolled creature on a random free space near the caster. It is under the GM's control and disappears after 1 minute. Needs a connected GM and the Monster Manual module.
- **Second Rolls**: If a result asks for another die, it is rolled on the card, and only the outcome that applies is shown.
- **Tides of Chaos: Advantage**: After using Tides of Chaos, the next attack roll, ability check or saving throw gets Advantage automatically. An effect on the character shows it until it is used. Can be turned off.
- **Surge Each Turn**: When the table says to roll again each turn, a new card appears at the start of each of the character's turns for a minute, with a button to stop. Can be turned off.
- **Refunds**: Refunding a spell on its chat card offers to undo its surge as well. Refunding Tides of Chaos takes its Advantage back.

### Changed
- The warning about a missing surge table only appears at the start if a character has the Wild Magic subclass.

## [14.1.0] - 2026-12-22
### Added
- **Controlled Chaos**: The surge table is rolled twice and you pick a result on the card.
- **Tamed Surge**: While it has a use left, you can choose the effect of a surge from a list instead of rolling.
- **Undo**: A button on the card takes back the recharge of Tides of Chaos, the use of Tamed Surge and this turn's surge check.
- **Surge Check setting**: Roll the d20 automatically, or ask with a button on the card.
- **Card Visibility setting**: Everyone, GM and caster, GM only, or the caster's chat mode. Replaces "Whisper Surge Rolls to GM", which still showed the result to the caster.
- **Tides of Chaos Reminder setting**: Turns the card shown when Tides of Chaos is used on or off.
- **German translation**.

### Changed
- **Surge Table**: The module no longer contains a table. It uses the one from the official Player's Handbook module, or any roll table you choose in the settings, also from a compendium. **Without the Player's Handbook module you have to choose a table.** Links, damage and healing in the results can be clicked.
- **Sorcerer Spells Only**: Now on by default, as in the 2024 rules. The old "Strict Sorcerer Spell Check" had no effect.
- **Tides of Chaos** is recognized by its identifier, so translated items work. The setting for its name is gone.
- **Chat Cards**: New look that fits the light and dark themes. The dice can be clicked for details.
- Requires Foundry VTT 14.371 and D&D 5e 6.1.2.

### Fixed
- The Wild Magic Sorcerer of the 2024 Player's Handbook is now recognized without changing a setting.
- Tides of Chaos is really recharged by the next spell. Before, every following spell surged until a Long Rest.
- Rituals, at-will spells, spells from items and other casts without a spell slot no longer cause surges.
- Recharging Tides of Chaos by hand no longer posts the "Advantage" card.
- The surge check counts once per turn for everyone, also after a reload or when the GM casts for a player, and no longer before the combat has started.

## [14.0.2] - 2026-11-21
### Changed
- **Performance**: The glow on a surge's critical roll no longer repaints the chat card on every frame. It looks the same.
