# How it works

## How a check works

1. **Claims.** The model copies every factual claim out of the text, word for word. A claim that isn’t in the text is dropped.
2. **Evidence.** Full-text search finds the passages in your sources that fit each claim best.
3. **Verdict.** The model compares the claim with those passages and names the words that decide it.
4. **Quote.** Proof looks for these words in the source. If they aren’t there, the claim is unsupported, whatever the model said.

## What the verdicts mean

| Verdict | Meaning |
|---|---|
| Proven | A source says the same thing |
| Disputed | A source says something else |
| Unsupported | No source settles it |

Proven means that your source says so, not that it’s true. And a model can misread a passage, so read the quote when a lot depends on it.

## Sources

A source is a text or a public web page. Pages are read once, and again when you ask. Pages that need JavaScript or a login don’t work, so paste their text. Private network addresses are refused.

When you remove a source, earlier checks keep their quotes.

## Where things are stored

One SQLite database holds everything. On your own server it’s `data.db` in `DATA_DIR`. To back it up, copy it while the server is stopped, or run `sqlite3 data.db ".backup copy.db"` at any time. On Workers it’s a D1 database.
