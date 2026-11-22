# Screen flow

The six steps and what moves between them. Back (the arrow or the phone's back gesture) always returns to the previous screen through browser history.

```mermaid
flowchart TD
  Start(["Start"])
  Review["Review items"]
  People["Who's splitting?"]
  Assign["Who had what?"]
  TaxTip["Tax & tip"]
  Summary["Who owes what"]
  Left{{"the screen you left off on"}}

  Start -->|"Take photo / Upload<br/>or Enter items by hand"| Review
  Review -->|"Add another receipt<br/>(photo, upload or by hand)"| Review
  Review -->|"Continue<br/>(every receipt has items,<br/>every item has a price)"| People
  People -->|"Continue<br/>(at least one person)"| Assign
  Assign -->|Continue| TaxTip
  TaxTip -->|See who owes what| Summary
  Summary -.->|"Fix<br/>(unassigned items)"| Assign
  Summary -->|"Done<br/>(saved, draft cleared)"| Start
  Start -->|"Open a saved split"| Summary
  Start -.->|"Continue draft"| Left
```

If a scan fails, you stay where you were (Start, or Review when adding a receipt) and see a message explaining why.

| Screen | Blocks Continue when | Saves |
| --- | --- | --- |
| Review | a receipt with no items, any item without a price, or a scan still running | draft |
| People | no people | draft |
| Assign | never (unassigned items get a warning) | draft |
| Tax & tip | never | draft |
| Summary | — | "Save split" downloads a file and adds to recent. "Done" adds to recent and clears the draft |

The draft (current split + step) is saved to the browser on every change, so a refresh or closed tab comes back as "Continue…" on Start. Starting a new scan while a draft has items asks before replacing it.
