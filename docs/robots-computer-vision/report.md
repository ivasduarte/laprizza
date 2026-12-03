# AI09 - Robots, Computer Vision and Investment Study for LaPrizza

---

## 1. What are Robots and Computer Vision?

A robot is a programmable machine that senses its environment and acts physically on it. A **collaborative robot (cobot)** is a fixed arm that handles objects with interchangeable tools and its built to share the workspace with people, under robot safety standards such as EN ISO 10218-1 [2]. An **autonomous mobile robot (AMR)** moves objects between places on its own, finding its way with sensors such as lidar and depth cameras [3]. A real robot must not be confused with the robotic arms of the LaPrizza 3D viewer: those only animate the plan produced by the AI [1, pp.14-15] and control no equipment [1, p.4]. The study does not implement any physical robot [1, p.21].

**Computer vision** is software that extracts information from camera imagesm such as whether an ingredient is a on a pizza, wheter an oven slot is free, or where an obstacle is. In a kitchen it can check equipment and food, but cameras can also capture people. Images of identifiable people are personal data [4, art. 4(1)], and cameras over staff can turn into workplace monitoring, which may not be used to control job performance [5, art. 20(1)].

---

## 2. Restaurant tasks that may be robotized

Each pizza goes through two activities:
- **Assembly**: one employee prepares the fough and adds the BOM components.
- **Cooking**: the pizza is baked in an oven slot.

Cutting, packaging and serving are outside the scheduling model [1, pp.4, 18].

| Task | Current human work | Difficulties | Hygiene | Safety | Workspace | Variability | Supervision |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Dough handling** | Preparing the base: 20 s + 5 s per dough unit [1, p. 19] | Dough is soft and deformable | Direct food contact; equipment must be easy to clean | Pinch points | Start of the counter | Dough units vary by size [1, p. 7] | High |
| **Ingredient dispensing** | Sauce takes 10 s + 3 s per dough unit; each cheese or topping entry takes 3 s [1, p. 19] | Needs one dispenser per component | Frequent cleaning; risk of allergen cross-contact, because orders carry allergen information [1, p. 6] | Robot arm works next to staff | Along the conveyor [1, p. 15] | Personalized pizzas [1, p. 6] | Medium |
| **Oven loading** | Putting the pizza into an oven slot and taking it out; transfers count as instant in the model [1, p. 18] | Oven heat; placing pizzas precisely in multi-slot ovens [1, p. 7] | Indirect contact (peel) | Burns | Narrow space in front of the oven | Low | Medium |
| **Cutting** | Slicing the pizza after baking | Toppings shift when cut | The blade must be cleaned | Blade | Needs an extra station | Low | Low |
| **Packaging** | Boxing take-away orders | Folding boxes needs dexterity | Indirect contact | Low | Space to store boxes | Low | Low |
| **Cleaning** | Cleaning premises and equipment | Cleaning equipment is hard to automate | Cleaning is itself a hygiene control | Wet floors | Must reach under counters | High | High |
| **Table delivery** | Taking the order to the table with marker M01–M99 [1, p. 6] | Staff still load the trays | Trays are covered | Collisions; needs obstacle sensors [3] | Aisles of at least 70 cm [3] | Crowding at peak hours | Low |
 
Ingredient dispensing and table delivery are selected for the ROI studies in Section 5.

---

## 3. Suitable robot types

| Robot type | Tasks | Justification |
| --- | --- | --- |
| **Collaborative arm (cobot)**, e.g. UR5e | Dispensing, oven loading, cutting | 6 joints, 5 kg payload, 850 mm reach. Safety-rated to EN ISO 13849-1 PL d and EN ISO 10218-1, so it can work next to people [2]. Its IP54 rating [2] means it needs a cleanable cover in the food zone |
| **Autonomous mobile robot (AMR)**, e.g. Pudu BellaBot | Table delivery | No manipulation. SLAM navigation at 0.5–1.2 m/s with lidar and depth sensors, 4 trays of 10 kg each [3]. No tool touches the food |
| Dedicated machines (dispensers, dough press) | Dispensing, dough | Easy to clean, but inflexible for personalized pizzas |

**Animation versus control.** The robotic arms in the 3D viewer only animate the AI plan [1, pp.14-15], and a simulated animation is not evidence that a pizza was really prepared [1, p.4]. Controlling a real robot would need its own safety-rated controller and a CE risk assessment, which are outside the prototype.

---
## 4. Links to the architecture and resource model

map to it | Reference |
| --- | --- | --- |
| BCK13 resources | A cobot or AMR becomes a resource with an identifier, availability and capacity, mapped to its 3D object | [1, p. 7] |
| Availability changes | Robot downtime becomes a blocking interval used for replanning (AI08) | [1, pp. 8, 20] |
| AI07 assembly | A cobot changes the assembly timing rules, which means a new timing-rule version, calculated by Prolog | [1, pp. 18-20] |
| BCK17 execution | Real robot or camera events report actual times through authorized APIs | [1, p. 9] |

---

## 5. ROI studies

### 5.1 Common method

- **ROI**: ROI<sub>T</sub> = 100 · (Σ B<sub>t</sub> − I) / I [1, p. 21]
  - *I*: one-off investment (purchase, installation, tooling, integration, training).
  - *B<sub>t</sub>*: annual cash savings actually realized, minus operating costs (maintenance, energy, cleaning).
- **Payback**: I / B<sub>t</sub> when B<sub>t</sub> > 0. Reported as "not achieved" if B<sub>t</sub> ≤ 0 or if it exceeds the horizon.
- **Horizon**: 5 years, the BellaBot service life [3].
- **Currency**: EUR, excluding VAT.
- **Discounting**: none. The formula is undiscouted and the horizon is short.
- **No double counting**: training is counted only in *I*; maintenance, energy and cleaning only in operating costs.
- **Freed staf time vs cash**: freed hours become cash only if paid hours are cut. The ROI uses the cash share (E4). Valuing all freed hours is shown on a separate line, marked "not cash".

**Estimates.** Values with no source are labelled estimates E1-E11, as AI09 allows [1, p.21]. Where three values are given, they are optimistic / baseline / pessimistic.

| ID | Estimate | Values |
| --- | --- | --- |
| E1 | Opening days per year | 360 |
| E2 | A: pizzas per day; B: table deliveries per day | A: 300 / 200 / 120; B: 120 / 80 / 50 |
| E3 | Staff minutes saved per delivery (B) | 1.5 / 1.0 / 0.5 |
| E4 | Share of freed hours that becomes cash | 100% / 50% / 25% |
| E5 | Annual maintenance, as a % of hardware cost | A: 2 / 5 / 8%; B: 3 / 6 / 10% |
| E6 | A: tooling + integration (dispensers, cover, safety) | cell total €36,506 / +100% of arm price / +150% |
| E7 | A: extra cleaning per day | 0.25 / 0.25 / 0.5 h |
| E8 | Training hours; B: delivery and mapping cost | A: 32 h; B: 8 h; B delivery: €500 / €1,000 / €2,000 |
| E9 | Employer cost per worked hour | €8.37 = minimum wage €920 × 14 payments, + 23.75% employer social security, ÷ (40 h × 52 [5, art. 203] − 22 days × 8 h of holidays [5, art. 238]) = €15,939 ÷ 1,904 h |
| E10 | Purchase prices (public listings, Dec 2026, USD converted at 1.0957) | Cobot arm: €19,500 (unused unit) / €30,019 / €33,326; BellaBot: €13,234 / €13,234 / €14,511 |
| E11 | Electricity price (non-household) | €0.13/kWh |

### 5.2 Robot A: cobot for ingredient dispensing (UR5e)
 
**Baseline.** Today an employee assembles each pizza [1, p. 18]. The cobot would take over the sauce and toppings, while the employee keeps preparing the dough. The time freed per pizza comes from the AI07 rules [1, p. 19]:
- baseline (2 dough units, 3 entries): 16 s + 9 s = **25 s**
- optimistic (3 dough units, 4 entries): 31 s
- pessimistic (1 dough unit, 2 entries): 19 s
 
| Item | How it is calculated | Optimistic | Baseline | Pessimistic | Basis |
| --- | --- | --- | --- | --- | --- |
| Arm (+ control box) | Purchase price | €19,500 | €30,019 | €33,326 | E10 |
| Tooling + integration | Cell total − arm / arm × 1 / arm × 1.5 | €17,006 | €30,019 | €49,989 | E6 |
| Training | 32 h × €8.37 | €268 | €268 | €268 | E8, E9 |
| **Investment I** | Sum of the three lines above | **€36,774** | **€60,306** | **€83,583** | |
| Freed hours per year | pizzas × seconds × 360 ÷ 3,600 | 930 h | 500 h | 228 h | E1, E2 |
| Value of freed hours | hours × €8.37 | €7,784 | €4,185 | €1,908 | E9 |
| Realized cash | value × E4 (100% / 50% / 25%) | €7,784 | €2,092 | €477 | E4 |
| Maintenance | (arm + tooling) × E5 (2% / 5% / 8%) | €730 | €3,002 | €6,665 | E5 |
| Energy | kW × 12 h × 360 × €0.13 (0.2 kW typical; 0.57 kW max in pessimistic [2]) | €112 | €112 | €320 | E11 |
| Cleaning labour | h/day × 360 × €8.37 | €753 | €753 | €1,507 | E7 |
| **Annual net benefit B<sub>t</sub>** | cash − (maintenance + energy + cleaning) | **€6,189** | **−€1,775** | **−€8,015** | |
| **ROI<sub>5</sub> (cash)** | 100 × (5 × B<sub>t</sub> − I) ÷ I | **−15.9%** | **−114.7%** | **−147.9%** | |
| Payback | I ÷ B<sub>t</sub> | 5.9 y (not achieved within 5 y) | Not achieved | Not achieved | |
| ROI<sub>5</sub> valuing all freed hours (not cash) | same formula, using the full value instead of the realized cash | −15.9% | −97.4% | −139.4% | |
 
**Worked example (baseline):**
1. I = 30,019 + 30,019 + 268 = **€60,306**.
2. Freed hours = 200 pizzas × 25 s × 360 days ÷ 3,600 = **500 h**, worth 500 × 8.37 = **€4,185**.
3. Realized cash = 50% of that = **€2,092**.
4. Operating costs = maintenance 60,038 × 5% = €3,002, plus energy 0.2 × 12 × 360 × 0.13 = €112, plus cleaning 0.25 × 360 × 8.37 = €753, for a total of **€3,867**.
5. B<sub>t</sub> = 2,092 − 3,867 = **−€1,775**.
6. ROI<sub>5</sub> = 100 × (5 × (−1,775) − 60,306) ÷ 60,306 = **−114.7%**.
 
**Conclusion:** not viable. The cobot frees only seconds per pizza, and maintaining food equipment cancels out the savings.

### 5.3 Robot B: table-delivery AMR (Pudu BellaBot)

**Baseline.** Today staff carry each order to its table marker [1, p. 6] and walk back. With the robot, staff only load the trays at the pass.
 
| Item | How it is calculated | Optimistic | Baseline | Pessimistic | Basis |
| --- | --- | --- | --- | --- | --- |
| Purchase | Purchase price | €13,234 | €13,234 | €14,511 | E10 |
| Delivery, installation, mapping | Estimate | €500 | €1,000 | €2,000 | E8 |
| Training | 8 h × €8.37 | €67 | €67 | €67 | E8, E9 |
| **Investment I** | Sum of the three lines above | **€13,801** | **€14,301** | **€16,578** | |
| Freed hours per year | deliveries × minutes × 360 ÷ 60 | 1,080 h | 480 h | 150 h | E1–E3 |
| Value of freed hours | hours × €8.37 | €9,040 | €4,018 | €1,255 | E9 |
| Realized cash | value × E4 (100% / 50% / 25%) | €9,040 | €2,009 | €314 | E4 |
| Maintenance | price × E5 (3% / 6% / 10%) | €397 | €794 | €1,451 | E5 |
| Energy | 0.753 kWh per charge (25.6 Ah × 29.4 V [3]) × charges/day (1 / 1 / 2) × 360 × €0.13 | €35 | €35 | €70 | E11 |
| **Annual net benefit B<sub>t</sub>** | cash − (maintenance + energy) | **€8,608** | **€1,180** | **−€1,208** | |
| **ROI<sub>5</sub> (cash)** | 100 × (5 × B<sub>t</sub> − I) ÷ I | **+211.9%** | **−58.7%** | **−136.4%** | |
| Payback | I ÷ B<sub>t</sub> | **1.6 y** | 12.1 y (not achieved) | Not achieved | |
| ROI<sub>5</sub> valuing all freed hours (not cash) | same formula, using the full value instead of the realized cash | +211.9% | +11.5% | −108.0% | |
 
**Worked example (baseline):**
1. I = 13,234 + 1,000 + 67 = **€14,301**.
2. Freed hours = 80 deliveries × 1 min × 360 days ÷ 60 = **480 h**, worth 480 × 8.37 = **€4,018**.
3. Realized cash = 50% of that = **€2,009**.
4. Operating costs = maintenance 13,234 × 6% = €794, plus energy 0.753 × 360 × 0.13 = €35, for a total of **€829**.
5. B<sub>t</sub> = 2,009 − 829 = **€1,180**.
6. ROI<sub>5</sub> = 100 × (5 × 1,180 − 14,301) ÷ 14,301 = **−58.7%**.
7. Payback = 14,301 ÷ 1,180 = **12.1 years**.
 
**Conclusion:** viable only if the freed time is turned into cash (fewer paid hours). It is recommended only as a measured pilot.
 
---

## 6. Computer vision and privacy

| ID | Application | Sensors | Integration point |
| --- | --- | --- | --- |
| CV1 | Check the placed components against the order snapshot (allergens) | Overhead camera framed on the conveyor | Order snapshot [1, p. 6]; progress events (BCK17) [1, p. 9] |
| CV2 | Detect bake completion and oven-slot occupancy | Camera at the oven mouth | Actual cooking end (BCK17); a blocked slot triggers replanning [1, pp. 8, 20] |
| CV3 | AMR navigation | Lidar and depth sensors [3] | Destination taken from the delivery marker [1, p. 6] |

### 6.1 Privacy risks

Images of identifiable people are personal data [4, art. 4(1)]. Customer contacts and dietary profiles must not be exposed in the viewer [1, p.10].

| Aspect | Customers | Employees | Bystanders |
| --- | --- | --- | --- |
| Identifiable images | Faces captured by the AMR (CV3) | Hands and faces at the assembly line (CV1/CV2) | People seen through doors or windows |
| Workplace monitoring | – | Remote surveillance may not be used to control performance [5, art. 20(1)] | – |
| Unintended capture | Customers near the pass | Staff walking past | Couriers and visitors |
| Retention | Footage kept "just in case" | Long archives enable profiling | – |
| Access and sharing | Staff browsing footage or sending it to others | Footage used in disputes | – |
| External processing | A cloud vision provider is a processor [4, art. 28], and transfers outside the EU need a legal basis [4, art. 44] | Same | Same |

### 6.2 Safeguards

- **Avoid identifiable capture:** cameras framed on equipment (conveyor, oven); no face recognition; no audio.
- **Minimisation:** process on the device and keep only events (component OK/missing, slot free/busy), not images [4, art. 5(1)(c)].
- **Limited retention:** if recording is unavoidable, keep footage for a short, fixed period (proposed: 30 days) [4, art. 5(1)(e)].
- **Purpose limitation:** never used to evaluate employees [5, art. 20(1)].
- **Restricted access:** viewing limited to authorized roles and audited (AA08/AA09) [1, pp.13-14].
- **DPIA:** carry out a data protection impact assessment before deploying CV3 in the dining room [4, art. 35(3)(c)].

### 6.3 For legal or specialist review

1. Whether CNPD authorization is still required for workplace cameras [5, art. 21(1)], adn the specific Portuguese video-surveillance rules (Lei 58/2019).
2. Whether CV1 and CV2 count as a "remote surveillence" of workers, since staff hands apppear in the images.
3. Whether any analysis of staff behaviour would fall under the prohibitions of the EU AI Act.
4. The CE marking and risk assessment of a real robot cell.

### 6.4 Coordination with the GDP stories

---

## 7. Limitations

- **Estimates:** volumes, time savings, cash share, maintenance, prices and costs are estimates (E1-E11) and must be recalculated with real data.
- **Prices:** the BellaBot prices are US prices converted to EUR.
- **Labour cost:** based on the minimum wage, which is a conservative choice.
- **Not legal advice:** the points in 6.3 need confirmation.

---

## 8. Conclusion

Of the tasks studied, ingredient dispensing and table delivery are the most realistic to automate at LaPrizza. Dough handling and cleaning remain human tasks, because of their variability and the need to check hygiene.
 
The dispensing cobot (Robot A) does not pay back at the restaurant's volume in any scenario. Its ROI<sub>5</sub> lies between −15.9% and −147.9%, because it frees only seconds per pizza [1, p. 19] while the food equipment still needs maintenance and cleaning. The delivery robot (Robot B) ranges from +211.9% to −136.4%. The deciding factor is whether the freed staff time becomes cash, so it should be tried first as a measured pilot.
 
Computer vision is most useful when it watches equipment rather than people. It should keep events instead of images and must never be used to evaluate employees [5, art. 20(1)]. If any camera is implemented, these findings must be reflected in GDP04 and GDP05 [1, pp. 28-29].

---

## 9. Use of generative AI

| Tool | Used for | How the output was checked | How it was incorporated |
| --- | --- | --- | --- |
| Claude | Drafting the structure and searching sources | Compared with the Sprint 3 requirements and the cited sources; ROI values recalculated by hand from the formulas in Section 5 | Text was reviewed and rewritten accordingly |

---

## 10. Sources consulted

References in the text use the numbers below, followed by the page (project document, as printed in its footer) or the article (legislation).
 
- [1] *LEI-ISEP 5th Semester Integrative Project – PART V – Sprint 3 – User Stories*, v1.0, 2026/27.
- [2] Universal Robots, *UR5e technical specification*. https://www.universal-robots.com/manuals/latest/en/datasheets/ur5e/ (datasheet PDF with power and IP54: https://universal-robots.com/media/1807465/ur5e_e-series_datasheets_web.pdf)
- [3] Pudu Robotics Academy, *BellaBot – Specifications*. https://academy.pudutech.com/en/docs/chan-pin-jie-shao
- [4] Regulation (EU) 2016/679 (GDPR). https://eur-lex.europa.eu/eli/reg/2016/679/oj
- [5] Código do Trabalho (Lei n.º 7/2009), arts. 20, 21, 203, 238.