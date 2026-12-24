# ACAAN rules

The built-in rules follow the routine's own description (Asi Wind, *Repertoire*,
"A.W.A.C.A.A.N.", pp. 20-27). `pos` is the card's stack position, `num` the named number.

| Case | Break at | Taking the cards out |
| --- | --- | --- |
| `num` = `pos` | 0 | no shift |
| `num` < `pos` | `pos - num` | below 26: box in the right hand; above 26: box goes to the left hand |
| `num` > `pos` | `52 - (num - pos)` | the same |

- **Slide card.** It ends up at the bottom, which costs one card when the position is low
  and the number high. The book gives rough limits. Moving a real deck shows that it matters
  whenever `num - pos` is 26 or more, except for number 52. The answer is then
  `51 - (num - pos)`; without the slide card the normal one is right, so both are accepted.
- **Exactly 26.** The book doesn't say which handling to use, so both are accepted.

The tests shift a deck for all 2,704 combinations and check that the card lands on its number.
The book's presentation, sleights and alternatives, such as counting from the bottom, are left out.

## Changing the rules

Go to **Admin → ACAAN**. The editor tests as you type; nothing reaches users until
you press **Publish**, which stays disabled until

- every formula is valid,
- all 2,704 combinations (52 cards × 52 numbers) have an answer, and
- you have written where the rules come from.

"Load the book's rules" brings back the built-in ones. Write options and notes as
`English | Español` to translate them.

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

## In the code

The built-in rules are `DEFAULT_ACAAN` in `src/data/acaan.ts` and `AcaanConfig.book` in
`ios/MagicTrainer/Core/Acaan.swift`. The demo uses them too, so anyone can see them.
Rules published from the admin panel are only visible to active accounts.
