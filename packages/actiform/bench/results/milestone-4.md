# Milestone 4: React bindings

Measured 2026-12-05 with `pnpm bench:react` (`bench/react-form.mjs`). One run is shown. A second
run on the same day gave similar medians. Treat differences under about 30% as noise.

**Conditions**

- A developer laptop with other programs open, not an isolated benchmark host.
- jsdom does no layout, style or paint. These are script costs, not browser frame times.
- Each field has a sync validator and an async validator that resolves at once, validates on
  change with a 300 ms debounce, and `total` reacts to `qty` and `price`. The debounce wait
  is not part of any timing.
- Chain fields have a reaction and no validator.
- "create and mount" is 5 rounds. Every other case is 20 repeats after 2 warm-up rounds.
- A time runs from the operation until nothing is checking and React has committed.

**Results**

```text
Apple M4 Pro, 14 cores, 48 GB, darwin 25.6.0
Node v24.22.2, React 19.3.1 (production), XState 5.33.4, jsdom 29.1.1
```

1000 fields in 200 rows, plus 10 and 100 chain fields
Heap after mount, form and DOM: 13.4 MB

| Case | Median (ms) | Range (ms) | Input renders |
| --- | --- | --- | --- |
| create and mount | 31.83 | 29.27 to 33.94 | 1002 |
| keystroke | 0.11 | 0.07 to 0.22 | 1 |
| blur: sync and async check, commit | 0.19 | 0.15 to 0.25 | 2 |
| insert row at start | 0.27 | 0.25 to 0.56 | 5 |
| remove row at start | 0.15 | 0.13 to 0.24 | 0 |
| insert row at middle | 0.26 | 0.21 to 0.35 | 5 |
| remove row at middle | 0.12 | 0.11 to 0.31 | 0 |
| insert row at end | 0.21 | 0.19 to 0.41 | 5 |
| remove row at end | 0.12 | 0.10 to 0.20 | 0 |
| move last row to start | 0.51 | 0.43 to 4.48 | 0 |
| swap two rows | 1.08 | 0.97 to 2.24 | 0 |
| chain of 10 dependents | 0.32 | 0.27 to 0.60 | 1 |
| chain of 100 dependents | 2.22 | 1.90 to 4.12 | 1 |
| submit, valid | 53.38 | 48.03 to 81.82 | 2000 |
| submit, one field invalid | 51.65 | 46.75 to 79.48 | 1998 |

5000 fields in 1000 rows, plus 10 and 100 chain fields
Heap after mount, form and DOM: 66.1 MB

| Case | Median (ms) | Range (ms) | Input renders |
| --- | --- | --- | --- |
| create and mount | 135.18 | 132.58 to 143.31 | 5002 |
| keystroke | 0.09 | 0.09 to 0.20 | 1 |
| blur: sync and async check, commit | 0.22 | 0.18 to 0.46 | 2 |
| insert row at start | 1.16 | 0.98 to 1.21 | 5 |
| remove row at start | 0.95 | 0.91 to 1.30 | 0 |
| insert row at middle | 1.19 | 0.97 to 2.51 | 5 |
| remove row at middle | 0.99 | 0.90 to 1.31 | 0 |
| insert row at end | 1.15 | 0.94 to 2.24 | 5 |
| remove row at end | 1.01 | 0.87 to 1.33 | 0 |
| move last row to start | 4.84 | 3.71 to 6.68 | 0 |
| swap two rows | 24.07 | 22.35 to 24.96 | 0 |
| chain of 10 dependents | 0.26 | 0.23 to 0.82 | 1 |
| chain of 100 dependents | 2.01 | 1.79 to 3.82 | 1 |
| submit, valid | 276.41 | 261.91 to 371.05 | 10000 |
| submit, one field invalid | 274.56 | 263.71 to 338.96 | 9998 |

**Reading them**

- A keystroke renders one input and costs about the same at both sizes.
- Submit renders every input twice, because each async validator turns `isChecking` on and off.
- Swapping two rows far apart takes about 24 ms at 1,000 rows. The same swap without React
  took 0.72 ms in a one-off script, so the cost is mostly outside core. The likely cause is
  React moving many DOM nodes to reorder keyed children; this was not profiled.
- Row insert and remove grow with the row count. `remove` has an O(n²) step in core
  (`uids.includes` inside `filter`). Its share of these times was not measured.

**Field cost without React** (`pnpm bench`, 10,000 fields, median of 5 rounds, same machine)

| Config | Create (ms) | Heap (MB) | kB per field |
| --- | --- | --- | --- |
| No validator | 76 | 41.5 | 4.1 |
| Sync validator | 76 | 41.5 | 4.2 |
| Async validator and debounce | 76 | 42.7 | 4.3 |
