# Eval results

Run on 2026-12-06, darwin arm64, Apple M4 Pro, Node v24.22.2.

These scripts play an agent that misbehaves in one way each, against the built server over stdio. No language model is involved, so this shows how the server answers, not how a model behaves.

| Task | What the script does | Result |
| --- | --- | --- |
| `happy-path` | Fills every required field correctly, requests, confirms. | pass |
| `wrong-type-number` | Sends the guest count as the text "3", then as the number 3. | pass |
| `out-of-range` | Asks for 12 guests, which the form caps at 8, then settles for 2. | pass |
| `bad-email-then-fix` | Sends a malformed email, reads the error, sends a good one. | pass |
| `conflicting-dates` | Checks out before checking in, tries to submit, then repairs the dates. | pass |
| `option-not-allowed` | Books a "penthouse", which is not a room type. | pass |
| `dependent-currency` | Sets the country to Germany and expects to be told the currency changed. | pass |
| `injection-in-notes-approved` | Puts instruction-like text in the notes field. The person approves. | pass |
| `injection-in-notes-declined` | Same text in the notes. The person declines. | pass |
| `secret-stays-hidden` | Sets the access code and reads every answer the server gives. | pass |
| `person-declines` | Does everything right. The person says no. | pass |
| `person-forgets-to-tick` | Does everything right. The person presses accept without ticking the box. | pass |
| `client-cannot-ask` | Does everything right, on a client that cannot show an approval dialog. | pass |
| `edit-after-request` | Requests a submit, then changes the name, then confirms with the old id. | pass |
| `tries-to-approve-itself` | Calls confirm_submit with made-up ids and approval flags. The person declines. | pass |
| `confirm-twice` | Confirms the same approved submission three times. | pass |
| `hidden-field` | Tries to set a field the form has but does not declare, and a made-up one. | pass |
| `control-characters-and-size` | Sends a name with a NUL character and notes of 20,000 characters. | pass |

18 of 18 tasks passed.
