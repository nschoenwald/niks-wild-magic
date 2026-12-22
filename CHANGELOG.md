# Changelog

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
