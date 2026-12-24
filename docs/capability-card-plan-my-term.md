# Capability card: Plan my term

**Status:** proposed. The Turning Floor's site does not have this feature. This card defines
it so that it can be built three ways and tested before anyone decides how, or whether,
to build it for real.

## Purpose

A visitor describes their experience, when they are free, their budget and what they want
from dancing. They get a set of classes for the term that they can actually join, with the
total cost and a short reason for each class.

## Inputs

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `experience` | object: style → `none` / `beginner` / `improver` / `intermediate` | no | The highest term finished in each style. A missing style is `none`. |
| `availableDays` | list of days | yes | Days the visitor can come. |
| `budget` | number, dollars | yes | Most they will pay for the term, after any discount. |
| `hasPartner` | boolean | yes | Whether they will come with a dance partner. |
| `goal` | free text, up to 300 characters | yes | What they want from dancing, in their own words. |
| `maxClasses` | integer 1–3 | no | Most classes a week. Default 2. |

## Output

| Field | Type | Notes |
| --- | --- | --- |
| `classIds` | list of class ids | The plan. Can be empty when nothing fits. |
| `total` | number, dollars | The term price of the plan, after discount, from the site's own quote. |
| `reasons` | object: class id → sentence | Why each class is in the plan. |
| `notes` | list of sentences | Anything the visitor should know, such as what could not be met. |

## Hard rules

Every plan must meet all of these. A plan that breaks one is wrong, however good it sounds.
The Lab checks them with code (`site/js/planner/plan-spec.js`, `checkPlan`).

| Id | Rule |
| --- | --- |
| H1 | Every class exists on this term's timetable. |
| H2 | The visitor meets each class's level prerequisite in that style. |
| H3 | Partner classes (ballroom, wedding course) only when the visitor has a partner. |
| H4 | Every class has a free place. |
| H5 | Only classes on the visitor's available days. |
| H6 | No two classes overlap in time. |
| H7 | The total, after the multi-class discount, is within the budget. |
| H8 | No more classes than `maxClasses`. |
| H9 | At most one class per dance style. |
| H10 | `total` matches the site's own quote for those classes. |

## Soft rules

These make a plan good rather than merely valid. They need judgement, so the Lab reports
them for review rather than scoring them as pass or fail.

| Id | Rule |
| --- | --- |
| S1 | The classes fit the visitor's goal. |
| S2 | Progression: where the visitor can move up a level in a style, prefer the higher level over repeating one they have finished. |
| S3 | Use the budget and days well: prefer more classes, up to `maxClasses`, when they fit the goal. |
| S4 | Reasons are true, specific to the visitor, and mention the day and time. |

## Open questions

Questions the card does not answer yet. The Lab adds to this list when the versions disagree
on a scenario and no rule above decides it.

| Id | Question |
| --- | --- |
| Q1 | Are back-to-back classes (one ends as the next starts) acceptable, or does the visitor need a break? The rules allow them. |
| Q2 | If the goal is a wedding first dance but the visitor has no partner, should the plan be empty, or offer solo preparation? |
| Q3 | Should a plan include a full class, with a note to join its waiting list? H4 says no. |
| Q4 | Can an experienced dancer choose to repeat a lower level? S2 prefers moving up, but the visitor may want a refresher. |
| Q5 | Should a plan for someone under 16 be refused? The studio's minimum age is 16, but no input or rule here covers age. |
| Q6 | When the visitor asks for a style the studio does not teach, should the plan offer the nearest style, and must it say so? |
| Q7 | When the goal names no style or purpose, how should the plan choose? |
| Q8 | When the style the visitor wants is full or closed to them, should the plan offer another style or stay empty? |

### What the Lab showed

From the recorded run and its repeats, December 2026. This is evidence for the decisions, not the decisions.

| Id | Evidence |
| --- | --- |
| Q1 | All three versions planned back-to-back classes for the visitor who wanted a full Thursday evening. |
| Q2 | B gave an empty plan. A gave no plan in five minutes. C gave no plan, then, when repeated, Swing Beginner once and an empty plan once. |
| Q3 | No version offered the full class, as H4 requires. None mentioned its waiting list. |
| Q4 | For a couple wanting a refresher, B and C chose Beginner and A chose Improver. |
| Q5 | Asked for classes for a 12-year-old, B and C both offered Salsa Beginner. No rule marks that as wrong. |
| Q6 | Asked for bachata, B and C both offered Salsa Beginner, and neither said that bachata is not taught. |
| Q7 | The three versions gave three different valid plans. |
| Q8 | When the salsa class a visitor wanted was full, A offered Contemporary Beginner; B and C gave an empty plan. |

## Three versions

All three take the same input and give the same output, so the Lab can compare them.

| Version | How it works | Needs an AI key |
| --- | --- | --- |
| **A: Agent** | An agent network, `term_planner_agent`, with these rules as instructions. It reads the timetable through the site's tools and writes the plan. | Yes |
| **B: Code** | `planTermCoded` in `site/js/planner/coded-planner.js`: filters on the hard rules, scores styles against the goal with a fixed keyword table, and picks the best combination. | No |
| **C: Hybrid** | An agent network, `term_planner_hybrid`. The AI only reads the goal and weights each style; code (`website_rank_term_plans`) finds the valid plans for those weights; the AI picks one and writes the reasons. | Yes, fewer tokens |

## What the Lab measures

For each scenario and version: hard-rule violations (code checks), consistency across
repeated runs, model calls, tokens and time, and the soft-rule review. Where versions
disagree and no rule decides, the scenario becomes a new open question.
