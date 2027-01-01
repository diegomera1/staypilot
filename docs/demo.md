# Local walkthrough

Use `bin/demo` and visit the local URL. Use a fresh demonstration database for the exact initial calendar. Older databases retain previous changes, and holds expire after 15 minutes.

| Step | Action | Verify |
| --- | --- | --- |
| 1 | Click an empty night, select a guest and expand the price details. | The quote shows the local dates, nightly prices, total and 30% deposit. |
| 2 | Create the hold. In a second session try the same room and date. | The room is blocked. The HTTP race test covers simultaneous submission. |
| 3 | Record a simulated deposit, then open the receipt. | The booking changes to confirmed and the balance decreases once. |
| 4 | Return to the booking and cancel before arrival. | The calendar releases the space. The amount to refund appears separately. |
| 5 | As manager, refund the deposit. Reopen the receipt. | The refund appears once, the balance is zero, and printing waits for fresh data. |
| 6 | Open Activity and switch to a front desk account in the second property. | Calendar and commands change. The manager-only audit view disappears. |

![Nightly quote](images/quote.png)

![Reservation hold](images/hold.png)

![Non-fiscal receipt](images/receipt.png)

[Spanish mobile view](images/mobile.png)
