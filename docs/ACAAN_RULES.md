# ACAAN rules: what is missing and how to add it

**The app does not contain the break calculation or the deck-handling decision of
Asi Wind's ACAAN.** The project brief requires both to come from the original
instructions, and those were not supplied. Nothing has been guessed:

| Stage | Status |
| --- | --- |
| 1. Position of the card in the Mnemonica | Works |
| 2. Where to obtain the break | Locked until a rule is published |
| 3. How to take the deck | Locked until options and rules are published |

## Adding the rules

Go to **Admin → ACAAN**. The editor tests as you type; nothing reaches users until
you press **Publish**, which stays disabled until

- every formula is valid,
- all 2,704 combinations (52 cards × 52 numbers) have an answer, and
- you have written where the rules come from.

"Insert a sample" fills in meaningless arithmetic that shows the format. It is not
the routine.

### Break rules

Read from top to bottom; the first whose condition is true decides.

- **When**: a condition. Empty means "always", so put a rule with an empty condition last.
- **Break is**: a formula giving a whole number from 0 to 52 (0 = no break). Write
  several separated by `;` to accept any of them. The first is shown as the solution.

### Handling options and rules

List every way of taking the deck the routine uses, then say when each is right.
A rule can accept more than one option.

### Names you can use

| Name | Meaning |
| --- | --- |
| `pos` | stack position of the card, 1–52 |
| `num` | the random number, 1–52 |
| `brk` | break found in stage 2 (handling rules only) |
| `deck` | 52 |
| `value` | 1 (ace) to 13 (king) |
| `suit` | 1 spades, 2 hearts, 3 diamonds, 4 clubs |
| `red` | 1 for hearts and diamonds, otherwise 0 |

Operators: `+ - * / %`, `== != < <= > >=`, `and or not`, `condition ? a : b`,
parentheses, and `mod(a, n)`, `abs`, `min`, `max`, `floor`, `ceil`, `round`.
`mod` never returns a negative number, so `mod(x, 52)` goes round the deck (0–51).

## Putting them in the code instead

Edit `DEFAULT_ACAAN` in `src/data/acaan.ts`. The demo uses those defaults too, so
rules placed there are visible to anyone; rules published from the admin panel are
only visible to active accounts.
