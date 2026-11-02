# User guide

Bill Split reads a restaurant receipt from a photo, lets you tap who had what, and tells everyone what they owe, with tax and tip shared fairly.

<img src="images/walkthrough.gif" alt="A full split: scan a receipt, review items, add people, tap who had what, pick a tip, see who owes what" width="300">

*The whole flow in about 30 seconds. The receipt and names are made up.*

## Set up (once)

You need [uv](https://docs.astral.sh/uv/) and Node 20.19+ (or 22.12+) on the laptop.

```sh
make install
```

## Start it

```sh
make serve
```

It prints two addresses:

```
  Bill Split on this computer:  http://localhost:8000
  On your phone (same Wi-Fi):   http://192.168.1.23:8000
```

Open the **"On your phone"** address in your phone's browser. The first time, macOS may ask whether Python can accept incoming connections: click **Allow**.

**Make it feel like an app.** In Safari, tap Share → **Add to Home Screen**. In Chrome on Android, tap ⋮ → **Add to Home screen**. It opens full-screen with the Bill Split icon.

The first `make serve` needs internet: it downloads the OCR models (a few MB) once. After that it works offline.

The laptop has to stay on with `make serve` running while you use it. Stop it with Ctrl+C.

**Only run it on a network you trust.** The server has no login, so anyone on the same Wi-Fi can open it. That's fine at home; don't leave it running on café or office Wi-Fi.

## Split a bill

### 1. Scan

<img src="images/01-start.png" alt="Start screen with Take photo, Upload an image and Enter items by hand" width="260">


- **Take photo** opens the camera. **Upload an image** picks one you already took.
- **For the best read:**
  - Lay the receipt flat.
  - Use even light, with no shadow from your phone.
  - Fit the whole receipt in the frame.
  - Hold the phone straight above it.
  - A slight tilt is fine.
- Reading takes a few seconds.
- **Enter items by hand** skips the scan when a receipt won't read at all.

### 2. Review items

<img src="images/02-review.png" alt="Review screen: six items found, a green banner saying they match the receipt subtotal" width="260">


The scanner gets most lines right, but this screen is where you catch what it missed.

- **The banner at the top is your check.**
  - Green "Items match the receipt subtotal" means every item was found.
  - Orange says how much is missing or extra. Look for a skipped or misread line.
  - Orange "Check the tax" means the items match the subtotal, but subtotal + tax (+ tip) doesn't equal the printed total. Usually the tax was misread.
- **Orange rows** need a look:
  - "Couldn't read the price" means type it in. You can't continue until every item has a price.
  - "Hard to read" means the scanner wasn't sure. Compare it with the paper.
- Tap any name, quantity or price to fix it. Use **×** to remove a line and **Add item** for one it missed.
- **From the receipt** shows the subtotal, tax, tip and total it found. Fix the tax here if it's wrong, because that's what gets split.
- **What the scanner read** (at the bottom) shows the raw text. It's useful when something looks off.
- **Rescan** goes back to try another photo.

### 3. Who's splitting?

<img src="images/03-people.png" alt="People screen listing Me, Alex, Sam and Jordan" width="260">


- "Me" is already there. Type a name and tap **Add** for each person.
- Names from past splits show as one-tap suggestions.
- Tap a name to rename it, or **×** to remove it. Their items become unassigned.

### 4. Who had what?

<img src="images/04-assign.png" alt="Assign screen: three margaritas split by unit to Me, Alex and Jordan, with running subtotals at the top" width="260">


- Tap the avatars under each item to say who had it. If several people are picked, they split it evenly. **All** picks everyone.
- Items with nobody yet have an orange border. The bar at the bottom counts how many are left.
- **Split by unit** appears on lines with a quantity over 1. Use it when, say, three margaritas went to three different people. Each unit gets its own row of avatars. **Assign as one item** switches back.
- The running subtotals at the top update as you tap.

You can continue with items unassigned. The Summary shows them separately so nothing is lost.

### 5. Tax & tip

<img src="images/05-tax-tip.png" alt="Tax and tip screen: 20% before tax selected, total $104.07" width="260">


- **Tax** comes from the receipt. Change it here if needed.
- **Tip**, four ways:
  - **% before tax**: the usual choice. Pick 15/18/20/22 or type a custom %.
  - **% after tax**: the percentage includes tax.
  - **Fixed amount**: a dollar figure.
  - **On receipt**: use the tip or auto-gratuity printed on the receipt. This is picked automatically when one was found.
- Tax and tip are shared **in proportion to what each person ordered**. If your food was 35% of the bill, you pay 35% of the tax and tip.

### 6. Who owes what

<img src="images/06-summary.png" alt="Summary: Me $36.41, Alex $34.15, Sam $12.57, with Me's items expanded" width="260">


- Each person's total, with items, tax and tip underneath. Tap a person to see their item-by-item breakdown. Shared items show as "· ½", "· ⅓" and so on.
- "Everyone's shares add up to the bill exactly" confirms the totals match to the cent. Any leftover pennies from rounding go to the people with the largest fractions.
- If items are still unassigned, an orange banner shows the amount. Tap **Fix** to go back.
- Tap the name or date at the top to change them, which is handy for finding it later.
- **Copy as text** copies a short summary to paste into the group chat:
  ```
  Luna Taqueria · Oct 30, 2026
  Me: $36.41
  Alex: $34.15
  Sam: $12.57
  Jordan: $20.94
  Total $104.07 (tax $7.17, tip $16.15)
  ```
- **Save split** downloads a `.split.json` file and keeps a copy in this browser.
- **Done** keeps a copy in this browser and returns to the start.

## Saved splits

- **Saved in this browser**: the Start screen lists your last 20. Tap one to reopen it, or use the trash icon to delete it.
- **Files**: **Open a saved file (.json)** loads a file you saved, on any device. Use files to move a split from phone to laptop or keep it long term. Clearing browser data erases the in-browser list.
- **Work in progress**: if you refresh, close the tab or the phone kills the browser mid-split, the Start screen offers **Continue "…"** to pick up where you were.

The receipt photo is never saved, on the phone or the laptop.

## Troubleshooting

| Problem | Try |
| --- | --- |
| Phone says it can't reach the server | Check the laptop is running `make serve` and both are on the same Wi-Fi. Use the exact "On your phone" address, including `:8000`. Allow Python in the macOS firewall: System Settings → Network → Firewall → Options. |
| The address changed | Your router gave the laptop a new IP. Use the new address `make serve` prints and re-add it to the home screen. |
| Items missing or wrong | Fix them on Review, guided by the banner. A better photo (flat, bright, straight) helps most. |
| A receipt always parses badly | Copy **What the scanner read** and keep the photo. The parser can be taught that layout; see [backend docs](architecture/backend.md#tests). |
| "Couldn't copy on this device" | Some browsers block copying on plain-http pages. Take a screenshot of the Summary instead. |
| Saved list is empty | It's per browser. Splits saved on another device, in a private tab or before clearing site data aren't there. Open the `.json` file instead. |

## Good to know

- US receipts only: dollar amounts and US labels like Subtotal, Tax, Tip and Gratuity.
- One receipt at a time. It doesn't track running balances between people.
- Discounts and coupons on the receipt come through as negative items, and they reduce the share of whoever they're assigned to.
