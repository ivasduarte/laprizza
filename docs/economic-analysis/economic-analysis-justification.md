# LaPrizza – Simple economic analysis

The figures come from `economic-analysis.xlsx`. The sources (S3, F1–F16) are listed at the bottom of the sheet. Page numbers are the ones printed in the Sprint 3 document.

## 1. Business plan (Revenue – Costs – Expenses = Net result)

- **Revenue:** pizzas sold × net price per pizza. The price excludes VAT, because VAT belongs to the State (13% food, 23% drinks).
- **Costs:** ingredients and packaging, 4.32 EUR per pizza sold.
- **Expenses:** staff, rent, marketing, energy and other, plus the running costs that Sprint 3 adds (section 2).
- **Depreciation:** the investment spread over its useful life. It is not cash going out. Kitchen and fit-out take 10 years, IT equipment and software take 5.
- **Tax:** 16.5% (15% SME rate + 1.5% municipal surcharge). There is no tax in a year with a loss, and past losses reduce later taxed profits (up to 65% of each profit, art. 52 of the IRC Code, F16).
- **Net result:** revenue – costs – expenses – depreciation – tax.

## 2. Indicators

- **Cash flow:** Year 0 is the investment (–175,675 EUR). In each later year it is the net result plus depreciation, minus the replacement of IT equipment in Year 5, plus the starting cash recovered in Year 10.
- **Discount rate:** 12.2%, the minimum yearly return an investor asks for: Euribor 3.239% + bank spread 3% + risk premium 6%.
- **NPV (VPL):** the sum of all cash flows, discounted at 12.2%, because money today is worth more than money later. The result is **+17,964 EUR**, which is above 0, so the investment is accepted.
- **IRR (TIR):** the yearly return of the project. The result is **14.1%**, above the 12.2% required.
- **Payback:** the time until the cumulative cash flow becomes positive. The result is **5.6 years**.

| Version | Investment | NPV | Payback |
|---|---|---|---|
| Previous analysis (Sprints 1–2, 5 years) | 152,485 | –74,729 | more than 5 years |
| Sprints 1–2, 10 years | 152,485 | –2,863 | 6.0 years |
| Sprints 1–3, 10 years, pizza at 12.50 EUR | 175,675 | –44,353 | 7.2 years |
| Same, with starting cash recovered and past losses used | 175,675 | –33,411 | 6.9 years |
| **Same, with pizza at 13.00 EUR (current version)** | **175,675** | **+17,964** | **5.6 years** |

## 3. Why the pizza price is 13.00 EUR

The previous 12.50 EUR was an assumption with no source. The new price was compared with prices published in Portugal:

| Restaurant | Price (EUR) | Source |
|---|---|---|
| Pizzaria Napolitana, Porto (delivery) | 10.00 to 15.00 | F12 |
| Muti, Porto (Margherita, the basic pizza) | 11.00 | F13 |
| Telepizza, medium (Rainha) | 14.80 | F14 |
| Northpizza, Porto (Margherita, Diavola) | 18.00 | F15 |

13.00 EUR is inside this range. The cost of ingredients per pizza stays the same, because a higher menu price does not make them dearer.

**Main risk:** the margin is small. The NPV returns to 0 if the average price falls to 12.82 EUR, or if sales are 1.5% lower (about 1.4 pizzas per open day). With 5% fewer sales, the NPV is –41,188 EUR.

## 4. Changes needed for the 10-year horizon

- **Depreciation:** the previous version wrote everything off in 5 years. Now each group of assets has its own useful life.
- **Replacement:** IT equipment does not last 10 years, so it is bought again at the end of Year 5.
- **Starting cash:** the rent deposit and the cash reserve come back at the end of Year 10.
- **Sales:** 75% in Year 1, 90% in Year 2 and 100% from Year 3 to Year 10.

## 5. Simplifications

- Prices and costs stay the same every year (no inflation). Over 10 years this matters more: if wages rise faster than pizza prices, the real result is worse.
- The assets have no resale value at the end.
- Customers do not buy less because of the higher price.

The second is prudent, the first can go either way, and the third is optimistic.
