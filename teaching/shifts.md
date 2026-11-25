# Shifts (Phase 3)

Each **attendant** works on their own **shift** record. If two people pump fuel on the same machine at once, they each have a separate open shift.

### Opening a shift
- Pick the employee (must be assigned to the station).
- Record **opening M-Pesa till balance** (and optional cash).

### Machine assignment
- Link the shift to one or more **pump machines**.
- At most **two attendants** can be on the same machine at the same time (enforced in the database).

### Nozzle allocation
- After the machine is assigned, allocate **nozzles** with an **opening meter reading** (litres).
- Only one active attendant per nozzle unless you **handover** (see below).

### Handover
- End one attendant’s nozzle assignment with a **handover reading**.
- Start the next attendant’s shift on the same nozzle at that same reading.
- Receiving shift must already be **open** on the same station.

Shift closing, submission, and reconciliation come in later phases.