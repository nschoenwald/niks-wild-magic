# Nik's Wild Magic Surge

Automates the 2024 Wild Magic Sorcerer in Foundry VTT: surges after spells, Tides of Chaos, Controlled Chaos and Tamed Surge.

**Requires** Foundry VTT 14.371 or newer (V14) and D&D 5e 6.1.2 or newer.

## Features

- **Wild Magic Surge**: when a Wild Magic Sorcerer casts a Sorcerer spell with a spell slot, a d20 is rolled. On a 20 the module rolls on the surge table and shows the effect in chat. Cantrips, rituals and spells cast without a slot don't count.
- **Once per turn**: in a started combat the d20 is rolled once per turn, no matter who rolls it or who reloads.
- **Tides of Chaos**: a chat card reminds you when it is used. The next Sorcerer spell cast with a spell slot surges without a d20 and recharges it.
- **Controlled Chaos**: the module rolls twice on the table and you pick a result on the card.
- **Tamed Surge**: while it has a use left, the card has a button to choose the effect yourself. A surge then waits for your choice instead of rolling right away.
- **Undo**: takes back what the card changed: the recharge of Tides of Chaos, the use of Tamed Surge and the surge check of this turn. The spell slot stays spent.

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
| Tides of Chaos Reminder | The chat card when Tides of Chaos is used. |
| Subclass Identifiers | For homebrew subclasses: their identifiers, separated by commas. |

Features are recognized by their identifier (`tides-of-chaos`, `controlled-chaos`, `tamed-surge`), so translated items work too.

## License

MIT, see [LICENSE](LICENSE).

---

Bugs and suggestions: [GitHub issues](https://github.com/nschoenwald/niks-wild-magic/issues).

All modules by Nik, with what they do: **[nschoenwald.github.io](https://nschoenwald.github.io/)**
