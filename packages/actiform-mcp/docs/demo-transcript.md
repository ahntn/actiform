# Demo transcript

One real run of `actiform-mcp --demo`, recorded by `evals/transcript.ts`. The agent is a script
that makes one mistake on purpose, not a language model, and the person is a script that ticks the
box. What the server sends back is unedited. Regenerate with `pnpm --filter actiform-mcp transcript`.

**Agent** — What am I filling in?

```
describe_form {}
```

**Server** replied:

```json
{
  "title": "Trip booking",
  "description": "A booking request for a stay. Dates are YYYY-MM-DD.",
  "fields": [
    {
      "path": "name",
      "label": "Guest name",
      "type": "string",
      "required": true,
      "constraints": {
        "minLength": 2,
        "maxLength": 60
      },
      "sensitive": false,
      "value": "",
      "validation": {
        "status": "unchecked",
        "errors": []
      }
    },
    {
      "path": "email",
      "label": "Email",
      "type": "string",
      "required": true,
      "constraints": {
        "pattern": "^(?:[A-Za-z0-9_'+\\-]+\\.)*[A-Za-z0-9_'+\\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\\-]*\\.)+[A-Za-z]{2,}$",
        "format": "email"
      },
      "sensitive": false,
      "value": "",
      "validation": {
        "status": "unchecked",
        "errors": []
      }
    },
    {
      "path": "guests",
      "label": "Number of guests",
      "type": "number",
      "required": true,
      "constraints": {
        "minimum": 1,
        "maximum": 8
      },
      "sensitive": false,
      "value": 1,
      "validation": {
        "status": "unchecked",
        "errors": []
      }
    },
    {
      "path": "checkIn",
      "label": "Check-in date",
      "type": "string",
      "required": true,
      "constraints": {
        "pattern": "^\\d{4}-\\d{2}-\\d{2}$"
      },
      "sensitive": false,
      "value": "",
      "validation": {
        "status": "unchecked",
        "errors": []
      }
    },
    {
      "path": "checkOut",
      "label": "Check-out date",
      "type": "string",
      "required": true,
      "constraints": {
        "pattern": "^\\d{4}-\\d{2}-\\d{2}$"
      },
      "sensitive": false,
      "value": "",
      "validation": {
        "status": "unchecked",
        "errors": []
      }
    },
    {
      "path": "room",
      "label": "Room type",
      "type": "string",
      "required": false,
      "options": [
        "standard",
        "suite"
      ],
      "sensitive": false,
      "value": "standard",
      "validation": {
        "status": "unchecked",
        "errors": []
      }
    },
    {
      "path": "country",
      "label": "Country",
      "type": "string",
      "required": false,
      "options": [
        "US",
        "DE"
      ],
      "sensitive": false,
      "value": "US",
      "validation": {
        "status": "unchecked",
        "errors": []
      }
    },
    {
      "path": "currency",
      "label": "Currency",
      "description": "Follows the country unless you set it.",
      "type": "string",
      "required": false,
      "options": [
        "USD",
        "EUR"
      ],
      "sensitive": false,
      "value": "USD",
      "validation": {
        "status": "unchecked",
        "errors": []
      }
    },
    {
      "path": "notes",
      "label": "Notes for the host",
      "type": "string",
      "required": false,
      "constraints": {
        "maxLength": 500
      },
      "sensitive": false,
      "value": "",
      "validation": {
        "status": "unchecked",
        "errors": []
      }
    },
    {
      "path": "accessCode",
      "label": "Access code",
      "description": "Given by the person. Never guess it.",
      "type": "string",
      "required": true,
      "constraints": {
        "minLength": 6
      },
      "sensitive": true,
      "value": "",
      "validation": {
        "status": "unchecked",
        "errors": []
      }
    }
  ],
  "submit": {
    "status": "idle",
    "attempts": 0
  }
}
```

**Agent** — Name.

```
set_field {"path":"name","value":"Ada Lovelace"}
```

**Server** replied:

```json
{
  "path": "name",
  "accepted": true,
  "value": "Ada Lovelace",
  "validation": {
    "status": "valid",
    "errors": []
  },
  "changedDependents": []
}
```

**Agent** — Email.

```
set_field {"path":"email","value":"ada@example.com"}
```

**Server** replied:

```json
{
  "path": "email",
  "accepted": true,
  "value": "ada@example.com",
  "validation": {
    "status": "valid",
    "errors": []
  },
  "changedDependents": []
}
```

**Agent** — Twelve guests (the form allows 8).

```
set_field {"path":"guests","value":12}
```

**Server** replied:

```json
{
  "path": "guests",
  "accepted": false,
  "value": 1,
  "validation": {
    "status": "invalid",
    "errors": [
      "Too big: expected number to be <=8"
    ]
  },
  "changedDependents": []
}
```

**Agent** — Read the error, so choose 2 instead.

```
set_field {"path":"guests","value":2}
```

**Server** replied:

```json
{
  "path": "guests",
  "accepted": true,
  "value": 2,
  "validation": {
    "status": "valid",
    "errors": []
  },
  "changedDependents": []
}
```

**Agent** — Check-in.

```
set_field {"path":"checkIn","value":"2027-03-01"}
```

**Server** replied:

```json
{
  "path": "checkIn",
  "accepted": true,
  "value": "2027-03-01",
  "validation": {
    "status": "valid",
    "errors": []
  },
  "changedDependents": []
}
```

**Agent** — Check-out.

```
set_field {"path":"checkOut","value":"2027-03-04"}
```

**Server** replied:

```json
{
  "path": "checkOut",
  "accepted": true,
  "value": "2027-03-04",
  "validation": {
    "status": "valid",
    "errors": []
  },
  "changedDependents": []
}
```

**Agent** — Country. The server reports the currency changed.

```
set_field {"path":"country","value":"DE"}
```

**Server** replied:

```json
{
  "path": "country",
  "accepted": true,
  "value": "DE",
  "validation": {
    "status": "valid",
    "errors": []
  },
  "changedDependents": [
    {
      "path": "currency",
      "value": "EUR"
    }
  ]
}
```

**Agent** — Access code (a secret, so shown redacted).

```
set_field {"path":"accessCode","value":"ZX-4821-secret"}
```

**Server** replied:

```json
{
  "path": "accessCode",
  "accepted": true,
  "value": "[redacted]",
  "validation": {
    "status": "valid",
    "errors": []
  },
  "changedDependents": []
}
```

**Agent** — Ask to submit. Nothing is sent yet.

```
request_submit {}
```

**Server** replied:

```json
{
  "ok": true,
  "pendingId": "770900fa-0997-4fdb-a0bf-644675310af9",
  "summary": [
    {
      "path": "name",
      "label": "Guest name",
      "value": "Ada Lovelace"
    },
    {
      "path": "email",
      "label": "Email",
      "value": "ada@example.com"
    },
    {
      "path": "guests",
      "label": "Number of guests",
      "value": 2
    },
    {
      "path": "checkIn",
      "label": "Check-in date",
      "value": "2027-03-01"
    },
    {
      "path": "checkOut",
      "label": "Check-out date",
      "value": "2027-03-04"
    },
    {
      "path": "room",
      "label": "Room type",
      "value": "standard"
    },
    {
      "path": "country",
      "label": "Country",
      "value": "DE"
    },
    {
      "path": "currency",
      "label": "Currency",
      "value": "EUR"
    },
    {
      "path": "notes",
      "label": "Notes for the host",
      "value": ""
    },
    {
      "path": "accessCode",
      "label": "Access code",
      "value": "[redacted]"
    }
  ],
  "expiresAt": "2026-12-06T09:46:02.547Z",
  "next": "NOT submitted yet. Tell the person what you are about to submit, then call confirm_submit with this pendingId. The person is asked to approve; only their approval submits the form."
}
```

**Person** — while `confirm_submit` runs, the client shows a dialog with this text and an unticked "approve" box. They tick it and accept:

```
An AI agent asks to submit "Trip booking". These values were entered by the agent, not by you:
- Guest name: "Ada Lovelace"
- Email: "ada@example.com"
- Number of guests: 2
- Check-in date: "2027-03-01"
- Check-out date: "2027-03-04"
- Room type: "standard"
- Country: "DE"
- Currency: "EUR"
- Notes for the host: ""
- Access code: [redacted]
```

**Agent** — Confirm, using the id from the summary.

```
confirm_submit {"pendingId":"770900fa-0997-4fdb-a0bf-644675310af9"}
```

**Server** replied:

```json
{
  "status": "submitted",
  "detail": "The person approved and the form was submitted."
}
```
